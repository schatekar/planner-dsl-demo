// Turning words into DSL with Claude: the capture (a description of the house,
// and optionally a sketch photo) and changes to an idea. The same code runs in
// the capture server (server/capture.mjs) and, for the browser-only demo, in the
// page with a key the person types in. The engine (`call`) checks every answer.

import { layoutsText } from "./layouts.js?v=41b32c64";
import { request as materialsRequest } from "./materials.js?v=41b32c64";
import { leftOut, leftOutMessage } from "./said.js?v=41b32c64";
import { askAbout, floorPictures, lookAgain, penAgain, secondLook } from "./look.js?v=41b32c64";
import { doorsByPen, stairsByPen, withGaps } from "./ink.js?v=41b32c64";

export class CaptureError extends Error {}

// Haiku for every request (decided 2026-12-15). It has no server-side refusal
// fallback, so no `fallbacks`; a refusal is handled below.
const MODEL = "claude-haiku-5-5";
const REPAIRS = 2;
// Photos of the house sent at once.
const MAX_PHOTOS = 6;

// What the first description never needs (`systemText` says to leave it out): the
// application's own lines, the plot on its map, and how things look. Left out of
// the reference sent with it, which is shorter and quicker to read for it.
export const NOT_FIRST = ["tag-counters", "numbers", "issued", "number", "alias", "council", "application", "applicant", "issue", "revision-note",
  "issued-sheet", "submit", "versions-issued", "survey-source", "pre-app", "precedent", "ownership", "biodiversity", "agricultural-holding",
  "flood-zone", "conservation-area", "listed-building", "protected-land", "article-4", "told", "ground-levels", "trees", "other-land", "adjoining",
  "photos", "location-roads", "document", "neighbour-house", "neighbour-size", "tree", "blue-land", "levels", "location-map", "location-site",
  "section", "levels-note", "for-application", "applications", "application-set", "set-for", "set-work", "together", "suggested-by", "suggester value", "work-name value", "issued-for value", "look", "look-floor", "look-walls", "look-ceiling", "look-units", "look-worktops", "look-lamps",
  "look-light", "accept", "retain", "area-name value", "look-place value", "map-read value", "material-read value", "retainable value",
  "told-for value", "told-note value", "tree-stem value", "uprn-note value"];
export const firstReference = (reference) => {
  const out = new Set(NOT_FIRST);
  return reference.split(/^(?=#{2,3} )/m).filter((s) => !out.has(/^### (.+)/.exec(s)?.[1])).join("")
    // What is left out is not named in the lists either, and a link is only its words here.
    .replace(/, \[[^\]]+\]\(#([^)]+)\)/g, (s, to) => (out.has(to) ? "" : s)).replace(/\[([^\]]+)\]\(#[^)]+\)/g, "$1");
};

// A question for the homeowner, in the same shape whoever asks it, so the page can
// show it beside the drawing: what it is about, what was drawn meanwhile, and the
// answers to pick from. The engine puts it with its own (`questions`, `asked`).
const ASK = {
  type: "object",
  properties: {
    question: { type: "string", description: "One short plain question." },
    why: { type: "string", description: "What it changes on the drawing, in one short sentence." },
    room: { type: "string", description: "The room it is about, as in the file, e.g. ground.kitchen; empty for the whole house." },
    about: { type: "string", enum: ["room", "wall", "door", "window", "stair", "roof", "outside", "other"] },
    answer: { type: "string", enum: ["pick", "number", "text"] },
    choices: { type: "array", items: { type: "string" }, description: "For pick: the answers to choose from, in plain words." },
    assumed: { type: "string", description: "What the file says until they answer, in plain words; empty if nothing." },
  },
  required: ["question", "why", "room", "about", "answer", "choices", "assumed"],
  additionalProperties: false,
};
const ASK_RULES = `Each question is one thing only, in plain words, with why it matters to the drawing, the room it is about as the file names it (\`ground.kitchen\`), and what you wrote meanwhile. Give \`pick\` with the choices wherever there are only a few possible answers ("3.5 m", "3.7 m"), \`number\` for a size, \`text\` for the rest.`;
/** A question of our own, in that shape: what the reading of a sketch left open. */
export const asking = (q) => {
  const more = typeof q === "string" ? { question: q } : q;
  const yesNo = /(?:^|[.?!] )(?:Is|Are) [^.?!]*\?$/.test(more.question) && !/, or /.test(more.question);
  return { why: "It could not be made out for certain on the sketch.", room: "", about: "other", answer: yesNo ? "pick" : "text", choices: yesNo ? ["Yes", "No"] : [], assumed: /Is it right\?$/.test(more.question) ? "Yes" : "", ...more };
};
// What the pen check asks about, as the file names its room.
const penAsks = (trace, p) => {
  const room = (trace.floors ?? []).find((f) => f.floor === p.floor)?.rooms.find((r) => r.id === p.room)?.name;
  return { question: p.ask, room: room ? `${p.floor}.${room}` : "", about: { door: "door", twice: "door", gap: "door", open: "door", bay: "window", stairs: "stair" }[p.kind] ?? "wall", assumed: { bare: "Yes", door: "Yes", twice: "Yes", line: "No", joined: "No", faint: "No", gap: "No" }[p.kind] ?? "" };
};

// Stable, so it is cached across requests: instructions, grammar, examples.
const systemText = (REFERENCE, EXAMPLE_GAPS) => `You help a homeowner get planning drawings of their house. They describe the house as it is now, in their own words and sometimes with a photo of a rough sketch with handwritten dimensions. You write that description in a small planning language (the DSL). A separate engine checks the DSL, works out what is still needed, asks the homeowner for it, and draws the plans. You never draw and never decide what is missing; you record what they told you, and how sure they are of it.

Recording rules:
- Record only what the person said or what the sketch shows. Never invent or estimate a measurement, a choice or a position. Anything they did not give is written \`?\`. A file full of \`?\` is a good file if that is all they know: the engine turns each \`?\` into a question.
- How sure they are, for each number: stated plainly or written on the sketch: write the number. Hedged ("about", "roughly", "around", "I think", "maybe", "approx", "~", "-ish"): write the number then \`about\`, e.g. \`3800 about\`. Never write \`assumed\`; it is for the engine.
- A sketch figure you cannot read clearly: \`?\`, and say so in \`clarify\`.
- Convert to whole millimetres: 3.8 m -> 3800; 380 cm -> 3800; 12 ft -> 3658; 12'6" -> 3810. Keep the hedge if there was one.
- Write the top lines \`dsl 0.2\` and \`project "<a short name: what they call it, else the address, else 'My house'>"\`, \`address\` only if they gave one, \`front-faces\` only if they said which way the front faces. Then a \`site\` block and an \`existing\` block. No \`council\`, \`application\`, \`applicant\`, \`issue\` or \`survey-source\`; the app asks for those separately.
- What they want to build: if they describe it concretely (what it is, where, and at least one size), write it as \`scheme proposal based-on existing { ... }\`, with the same \`?\` and \`about\` rules. A change they describe to that design (for example after pre-application advice) is a \`revision\` of it, holding only what changes: a new thing written bare, an existing one as \`change <thing> { ... }\` with only the properties that change (a kitchen made bigger is \`storey ground { change room kitchen { ... } }\`), a removed one as \`remove <thing>\` where it is (e.g. \`remove porch\`, or \`remove window on wall A\` in its room). No tags. A vague wish ("maybe a loft one day") goes in \`not_captured\` instead.
- Include a statement whenever they mentioned the thing at all, with \`?\` for the parts they did not give. A property left out is the same as \`?\`, so write only the properties they gave. "A two-storey semi with a hipped roof" gives \`house semi-detached\` in \`site\`, a \`storey\` for each floor, and \`main-roof hip\`. Don't add things they never mentioned, except that every house has a \`footprint\` (write \`footprint { width ?; depth ? }\` if no overall size was given).
- Rooms: one \`room\` per room they mention, inside its floor's \`storey\`, with a short lower-case name (\`room kitchen\`, \`room bedroom-2\`). A bedroom keeps the number they gave it; one they give no number goes by their word for it (\`room main-bedroom\`, \`room smallest-bedroom\`), never by a number of your own. \`width\` is always left to right and \`depth\` front to back, as seen from the street, for a room, a \`part\` and an extension, whichever wall it stands on. Give width, depth and where it is only when they said them. Never write tags (\`as R1\`); the engine numbers rooms, doors and windows itself.
- Everything stands on a wall, a distance from a wall that meets it: \`on wall A; from wall D 0\`. Every wall has one name in the whole house. A, B, C and D are the house's own outside walls: A left, B rear, C right, D front (as seen from the street), on every floor. Any other wall is named by the room or extension that makes it, inside that thing, by the side of it the wall is: \`walls { right E; rear F }\`. Take the next unused capital letter each time (E, F, G ...); never give a name twice, on any floor (a wall upstairs is another wall: it takes a new letter), and never name a side that lies against a wall there already (the hall's left side against the house's left wall is wall A: no name for it; a room that fills the space up to another room's named wall has that wall as its side). Everything else that touches the wall uses its name. On a front or rear wall \`from wall A\` is from the left end and \`from wall C\` from the right end (or from the named wall at that end); on a left or right wall \`from wall D\` is from the front end and \`from wall B\` from the rear end. "Along" with no end said is from the left end, or from the front end of a side wall. There is no other way to say where a thing is.
  - A room in a corner of the house: front left \`on wall A; from wall D 0\`, front right \`on wall C; from wall D 0\`, back left \`on wall A; from wall B 0\`, back right \`on wall C; from wall B 0\`. One across the whole back is \`on wall B; from wall A 0\`, across the whole front \`on wall D; from wall A 0\`. At the back or front but not said where along it: leave out \`from wall\`. Given by its distance from the house's left side: \`on wall A; from wall D 0; out 3300\`.
  - A room next to another stands on the wall between them, which the room written first names. A hall in the front left corner with the living room to its right and the kitchen behind: \`room hall { on wall A; from wall D 0; walls { right E; rear F } }\`, then \`room living { on wall E; from wall D 0 }\` (the far side of the hall's right wall, level with the front) and \`room kitchen { on wall F; from wall A 0 }\` (behind the hall, level with the left wall). Write a room before the rooms that stand on its walls. If two rooms already have a side on both walls, add whose is meant: \`on wall F beside ground.living\`. How a room is placed does not change its walls' names: a kitchen across the whole back is still \`on wall B; from wall A 0\`, and its door from the hall is \`door on wall F\`, the wall between them. Name a wall in a room whose size and place they gave, so the wall can be found: for a bathroom in the back right corner beside a bedroom with no size, name it in the bathroom, \`walls { left K }\`.
  - A window, door or opening names its wall in its header, by the wall's name: \`window on wall B { width 1200; from wall A 500 }\`, and the door from the living room to the hall above is \`door on wall E { ... }\` inside either room. A wall of the room that has no name yet gets one in the room's \`walls { }\` first. If they did not say which wall, \`window on wall ?\`. A door they say is between two rooms is never on \`wall ?\`: it is on the wall the two share, named by the one written first (living front left and hall front right: \`walls { right E }\` in the living room, \`door on wall E\`). Leave out \`from wall\` when they did not say how far along it is.
  - A stair: leave out \`on wall\` when they did not say which side it is on.
  - An L-shaped room has a \`part\`, which stands on a wall of the room, or on the wall of the room it comes forward behind: \`room kitchen { on wall B; from wall A 0; part { width 2000; depth 1500; on wall F; from wall A 0 } }\` where F is the hall's rear wall. A part names a wall only where something else has to stand on it, and never one that carries on a wall with a name already. A size they give the room, with no word of which piece it is, is the room's own \`width\` or \`depth\`; the \`part\` gets only a size they give that piece, else \`?\`.
  - A conservatory, porch or rear extension has no \`on wall\`: its side of the house is known. Say only \`from wall A 0\` (from the left wall of the house itself, not of a side extension: further left is a negative distance) or \`from wall C 0\` (from its right), and only if they said where along.
- An extension, conservatory, garage or dormer names its own walls the same way, always, also where one runs on in line with a wall of the house (A, B, C and D are never a wall of an extension; only its side against the house is the house's wall), e.g. \`rear-extension { ...; walls { left K; rear L; right M } }\` (its front is the house's wall B) and \`side-extension left { ...; walls { left K; front L; rear M } }\` (its right is the house's wall A). A room in it stands on those: \`on wall K; from wall L 0\`. A room in a dormer: \`dormer rear { ...; walls { rear N } }\`, then \`on wall A; from wall N 0\`. What they use such a part for ("we use the conservatory as a dining room", "the garden room is an office") is a room in it. A part "on the left" (or right) of a wall starts at that end: \`from wall A 0\`. A side extension says how far it stops short of the boundary: "leaving 1 m" is \`side-extension left { storeys 1; side-space { gap 1000 } }\`, and "right up to the boundary" is \`side-space { gap 0 }\`. An extension of more than one storey is \`storeys 2\`, with its upper rooms in the upper \`storey\`.
- A drive, path or patio they describe is \`hard-surface front\` (or \`side\`, \`rear\`) \`{ width ...; depth ...; surface porous }\`: \`porous\` for gravel or permeable paving, \`drains-to-garden\` when the rain runs into a lawn or border, \`impermeable\` for ordinary concrete, tarmac or block paving with no drainage, \`?\` if they did not say.
- A roof whose ridge runs from the front of the house to the back (a bungalow with its gable or hip facing the street) gets \`ridge-runs front-to-back\` inside \`main-roof\`, e.g. \`main-roof gable { eaves ?; ridge ?; ridge-runs front-to-back }\`. Its side slopes are \`main-left\` and \`main-right\` for rooflights. If they say it runs side to side, \`ridge-runs side-to-side\`; if they do not say, leave it out: the engine asks where it matters.
- If they say whether the back part of the house is original (a Victorian back addition) or was added later, write \`built with-house\` or \`built later\` inside its \`rear-extension\`. Leave it out if they don't say.
- When the house was built, if they said (a year or a decade, e.g. "1930s semi"): \`built 1935\` in \`site\` (a decade's middle year). A chimney stack is \`chimney left\` (or right) in \`existing\`, a line for each if they say there are several (a second one on the same side has a name after it: \`chimney left second\`); a chimney breast they describe is a fitting in its room, \`fixture chimney-breast { size ? x ?; on wall ? }\`. If they say there is no chimney stack or no chimney breast, write \`has chimney no\` or \`has chimney-breast no\` in \`existing\`. Say nothing otherwise: the engine asks.
- Windows and doors only when they described them, with \`?\` for anything not given.
- Fittings (bath, shower, wc, basin; kitchen: worktop, sink, hob, dishwasher, oven, fridge, island) only when they described or drew them, inside their room, e.g. \`fixture sink { size 1000 x 600; on wall B; from wall A 800 }\` (its size is along the wall x out from it). An L-shaped or C-shaped kitchen is one worktop on each wall, each starting in the corner they share: \`fixture worktop { size 3000 x 600; on wall B; from wall C 0 }\` and \`fixture worktop worktop-2 { size 2400 x 600; on wall C; from wall B 0 }\`.
- Neighbours: a party wall or a side boundary only when they said which side is attached or open. Next door's house number or name, whenever they gave it, goes in that side as \`neighbour "5"\`, with what they said about that house inside it: \`side right { party-wall; neighbour "5" { roof hip } }\`. The left and right sides are as seen from the street, facing the front of the house. A gap they give to a fence or boundary goes in that side's \`boundary\`: "about 3 m to the fence on the right" is \`side right { boundary { front 3000 about } }\`. A single distance is the front one unless they said where; never copy it to the rear, and use \`gap\` (both ends) only when they said it is the same all along.
- Follow the reference exactly: a thing is its header line, then its properties in braces, each property on its own line or separated by \`;\`. \`?\` may stand for any number, text, date or captured choice, but not for names or paths.
- \`not_captured\`: things they told you that the DSL has no place for, in plain words, one per item. \`clarify\`: what only they can settle: the sketch and their words disagree, a figure or a word cannot be read, or what they said could mean two things. Most important for the plan first. Never ask for a size, height, position or choice they simply did not give: a \`?\` in the file already gets it asked. A sketch is not to scale: proportions that differ from a size they gave are no reason to ask. A figure written along a line is the length of that line, wall to wall: where it fits what they said, use it, and where you still ask, make that the first choice. Both may be empty. ${ASK_RULES}

Common layouts, as said and as written (the rooms only; made-up houses). Say where every room is that they placed in words, whether or not they gave its size:

${layoutsText}

The DSL reference (its "The example house" section is a complete file for a made-up house, every value known):

${REFERENCE}

A file with gaps, for another made-up house (\`?\` where the owner did not know):

${EXAMPLE_GAPS}`;

const SCHEMA = {
  type: "object",
  properties: {
    dsl: { type: "string", description: "The whole DSL file." },
    not_captured: { type: "array", items: { type: "string" } },
    clarify: { type: "array", items: ASK },
  },
  required: ["dsl", "not_captured", "clarify"],
  additionalProperties: false,
};



// ---------------------------------------------------------------- changes
// Who lives there and next door, and where: never needed to change a design, so
// never sent with one.
export const withoutPeople = (src) => src.split("\n").filter((l) => !/^\s*(project|address|applicant|adjoining)\b/.test(l)).join("\n");

// Trying an idea: the person says what they would change ("make the extension
// a metre shorter", "what about a gable instead of the hip?"). The model writes
// only the idea's revision block; the engine checks it, puts it in place, and
// compares the versions itself.
const changeText = (REFERENCE) => `You help a homeowner try design ideas for their house, written in a small planning language (the DSL). The file holds the house as it is (\`existing\`), the design (\`scheme\`), and revisions that each build on one version and hold only what they change. The homeowner is looking at one revision (an idea) and asks for a change. You rewrite that revision's block so it makes the change, and nothing else. A separate engine checks it, draws it and compares it with the version it builds on.

Rules:
- Return only the revision's block, starting with its first line exactly as given (\`revision <id> based-on <base> {\`), and keep its \`title\`.
- The block holds only what differs from the version it builds on: new things, changed things and removed things. Nothing is restated.
- When the block is \`existing { ... }\`, the homeowner is putting right what was understood of the house as it is, often answering a question. Return the whole \`existing\` block with that put right and every other line as it was: no \`change\` or \`remove\` in it, no title.
- New: write it bare, as anywhere else (\`porch { width 2000; depth 1200 }\`). A bare thing that already exists is a mistake.
- Changed: \`change <thing> { ... }\` with only the properties that change; the rest keep their value. Reach a room through its storey: \`storey ground { change room kitchen { width 4200 } }\`. A bare window, door or fitting inside a changed room is new.
- Removed: \`remove\` where the thing is: in the block \`remove rear-extension\` (or side-extension, porch, dormer rear, garage, chimney left); the rooms in it go with it; in a storey \`remove room study\`; in a room \`remove window on wall A\`, \`remove door on wall B garden\`, \`remove fixture basin\`, \`remove stair\`. A window that an extension is built over needs no \`remove\`: the engine blocks it up. No more rooflights: \`change rooflights rear-extension { count 0 }\`.
- A wall holds one unnamed window, one unnamed door and one unnamed opening; another one on the same wall needs a short name after the wall: \`window on wall B garden { width 1200 }\`. Use that name to change or remove it.
- Everything stands on a wall, a distance from a wall that meets it: \`on wall D; from wall A 380\`. Every wall has one name in the whole house: A left, B rear, C right, D front are the house's own; every other wall has the name given in the \`walls { }\` of the room or extension that makes it, and the house file shows them. A new room or extension names the walls it makes, with letters not used yet, and never one that is there already. On a front or rear wall \`from wall A\` is from the left end, \`from wall C\` from the right end; on a left or right wall \`from wall D\` is from the front end, \`from wall B\` from the rear end. There is no other way to say where a thing is. \`change\` and \`remove\` name a window's or door's wall.
- When an extension's size changes, change the rooms in it by the same amount, so they still fit inside it.
- Keep whatever the block already changed unless the request undoes it.
- Use the names already in the file. Never write tags (\`as W3\`, \`remove W2\`): the engine numbers rooms, windows and doors itself. Never invent a measurement the homeowner did not give or imply: "a bit shorter" with no figure is \`?\` and a question in \`clarify\`; "a metre shorter" is a figure worked out from the current one.
- For example, a design option on the house as it is:
  \`\`\`
  scheme option-b based-on existing {
    title "Shorter extension, no porch"
    change rear-extension { depth 3000 }
    remove porch
    storey ground {
      change room kitchen {
        width 4200
        window on wall B garden { width 1200; from wall A 600 }
      }
    }
  }
  \`\`\`
- They may ask while looking at the design in 3D. Then you are told where they stand, which wall each of their hands is on, and what they have picked, all worked out by the engine: trust it. "This", "it" and "here" mean what they picked, else the wall they face. "On the left" and "on the right" mean their own left and right hand: use the wall given for that hand, whatever its letter. If "this" could be several things and nothing is picked, leave the block as it is and ask which in \`clarify\`.
- How a room looks inside is a \`look\` in the block: its floor, walls, ceiling, kitchen units, worktops, lamps, and the light the house is seen in. It is for the 3D views only and changes no drawing. Write only what they asked for, in their own words for the colour or material ("navy", "oak boards", "white marble"), for the room they name or stand in, or \`house\` if they mean every room: \`look ground.kitchen { units "navy"; lamps pendant }\`. Where the block has a \`look\` for that room already, change that one. "A darker kitchen" with no colour given is a question in \`clarify\`.
- What the outside is made of or painted (brick, render, roof tiles, window frames, the front door) is a \`material\` line, never a \`look\`: it is part of the design and goes to the council.
- Furniture is in the \`look\` of its room too, and also in the 3D views only. Every room is shown with example furniture, so name only what they want added, moved, coloured or taken out: \`look ground.living { furniture sofa on wall D at window "grey"; furniture no television }\`. Give the wall and the window only where they say so, by that wall's name, or by its side of the room, \`left\`, \`right\`, \`front\` or \`rear\` ("the back wall" of a room is \`rear\`: \`B\` is the back of the house); the engine finds the exact place and size, so say in \`not_captured\` any size or distance they gave for it. "No furniture" is \`furniture none\`. A piece that is not in the reference's list goes in \`not_captured\`. Fitted things (a kitchen worktop, a bath, a basin) are fixtures in the design, not furniture.
- A \`look\` cannot say curtains, wallpaper patterns or one wall painted differently from the rest: put those in \`not_captured\` and do the rest.
- Follow the reference exactly.
- \`clarify\`: what you need them to settle. Never ask what the file or the engine already says. ${ASK_RULES} \`not_captured\`: anything they asked for that the DSL cannot say.

The DSL reference:

${REFERENCE}`;

const CHANGE_SCHEMA = {
  type: "object",
  properties: {
    block: { type: "string", description: "The revision's whole block." },
    not_captured: { type: "array", items: { type: "string" } },
    clarify: { type: "array", items: ASK },
  },
  required: ["block", "not_captured", "clarify"],
  additionalProperties: false,
};

// ---------------------------------------------------------------- sketches
// A photo of a hand-drawn plan is traced, not written as DSL: the model says
// only what it sees, as boxes in the photo's pixels, and the engine turns the
// trace into the house file (lining up walls, scaling, placing doors) the same
// way every time, listing what it had to assume.
const TRACE_TEXT = `You trace a photo of a homeowner's rough hand-drawn plan of their house. Report what is drawn, as boxes in the photo's pixel coordinates; a separate program turns your trace into scaled drawings, so never convert anything to metres yourself.

Coordinates: pixels of the image as given (its size is stated with it), x to the right, y down. A box is [x0, y0, x1, y1] with x0 < x1 and y0 < y1. Put each room's edges on the middle of its drawn wall lines, and give rooms that share a wall the same coordinate for it, so the rooms of a floor fit together like the drawing.

First look, then trace. Fill in \`notes\` before anything else, in short lines, in this order:
1. Which way does the writing read, and so where are the feet of the letters? Reads left to right as normal: the feet are towards the bottom of the photo. Reads upwards (first letter lowest): towards the right. Reads downwards (first letter highest): towards the left. Upside down: towards the top. People nearly always draw the front of the house on the side the feet are towards.
2. Every way in from outside on the ground floor: which edge of the photo it is on, one leaf or two, and which room it is in. The front door is a single door or gap in the hall's outside wall, or a porch round it. A pair of doors, or a door from the kitchen or dining room, goes to the garden, at the back. A gap into any room but the hall (or its porch) is not the front door, even when it is the only one you see: look again at the hall's own outside walls. Then the front edge. If a clear front door, porch or bay is on another side than the writing says, it wins. But look twice first: go back along the side the feet are towards for a small box standing out from the hall (a porch, often with a gap at its end and another into the hall). Where a gap could be a crossed line or an inner door, trust the writing.
3. Each floor's rooms, going round the four corners and then the middle. Every space closed off by dark lines is a room, with or without a word in it: small unlabelled ones at a corner are the easiest to miss. The lines of the staircase (its sides, its landing square) are not walls: the stairs stand inside the hall, and the hall is one room that takes in the stairs and all the floor round them, up to the next real wall. Every home has a kitchen and a bathroom: when no label says kitchen, an unlabelled room at the back of the ground floor is it; when none says bathroom, a small or narrow unlabelled room beside the bedrooms is it, not a cupboard. Never make a second room (a passage, lobby or cupboard) out of the space beside, in front of or behind the stairs.
4. The stairs, end by end: is there a plain square, treads fanning out from a corner, a step or two sticking out sideways, or a second flight alongside, so that the treads are in two sets with a strip or line between them? If any of these, they turn. A staircase nearly as wide as it is long is two flights side by side. Then the arrow: find its plain end, without the head. That is the bottom step. Say which way the line sets off from there, up to its first bend. The head shows where it ends, which on two flights side by side is back towards where it began.
5. Go round every wall of every room, on both floors, and list its gaps: which two rooms each joins. A door is only ever between two rooms that touch along that wall. Every room has at least one; upstairs each opens onto the landing. A kitchen, garden room or extension at the back nearly always has a way out. Every gap on this list goes into \`doors\`.
6. Go along the outside of every outside wall and list whatever bulges out past it: a curve, a slanted or a square box. Round the front door it is the porch; anywhere else on the front it is a bay of the room behind it, however shallow.
7. Each written size: which room's floor the writing stands on, and which of that room's walls it is beside.

If you are shown problems with your trace, look again at the things they name. Correct what you misread, but never leave out, move or reshape something that is drawn only to make a problem go away: a cramped sketch stays cramped. A room that is an L keeps both its rectangles (box and more), each with its edges on drawn walls.

What to report:
- front: the edge of the photo the front of the house (the street side) faces, from your notes, and the reason in a few words ("front door and bay on that side"). With no front door, porch or bay to go by, give the edge the feet of the letters are towards. Say "unknown" only when there is no writing either.
- floors: one per drawn floor, named by its label (Ground, First, ...). An unlabelled floor with the front door and kitchen is the ground floor.
- rooms: every enclosed space, labelled or not, including a porch, hall, landing, passage, cupboard or WC. label: the words written in it exactly, or "" if none. name: a short lower-case hyphenated name: from the label ("Bed 1" and "B1" give bedroom-1, "B3" bedroom-3, "Bath" and "Bthrm" bathroom, "Lndg" landing, "Kitchen + dining" gives kitchen-dining, "Family bath" gives bathroom), or for an unlabelled space your best reading of what it is from its size, place and doors (a small space outside the front wall with the front door is a porch; the space with the stairs on the ground floor is the hall, on the floor above the landing). why: for an unlabelled space, a short reason; otherwise "". box: the room's largest rectangle. more: further rectangles when the room is not a rectangle (an L, or a wall that steps), else [].
- doors: each door drawn (a gap in a wall, usually with a swing arc). from and to: the ids of the rooms either side, or "outside". into: the id of the room its arc swings into, or "outside". leaves: 2 for a pair of doors, else 1. hinge: the open door is drawn as a straight line standing out from one end of the gap, and the arc runs from its tip to the other end; give which end of the gap the straight line stands on, by the edge of the photo it is towards ("left" or "right" for a gap in a wall that runs across the photo, "top" or "bottom" for one in a wall that runs up it). "unknown" for a pair, or where no arc is drawn. box: around the gap and its arc.
- windows: only those drawn (a thin box, double or triple line in an outside wall): the room's id and the window's box.
- stairs: the box around the whole staircase: all the treads, any square landing, and any steps that go off sideways or alongside. A circle with lines from its middle like spokes, inside a room, is a spiral stair, also where the room's name is written over it: a compass stands outside the walls. The id of the room they are in. up_toward: the edge of the photo the first steps climb towards. An arrow starts at the bottom step, where "up" is written, and its head is at the top; on stairs that turn, it is the first leg of the arrow that counts, from its plain end to its first bend, not the head. On stairs that turn, that is always towards the end with the turn (the plain square, or the fan of slanted treads). With no arrow, the bottom is the end nearer the front door. shape: look at both ends before you decide. "straight": one plain run of level treads with nothing else at either end. "quarter-landing": a run with an empty square at its end, the arrow or a step or two going off sideways from it. "winders": the same, but the square, its corners still sharp, has slanting lines fanning out from one corner. "half-landing": two runs side by side going opposite ways, with an empty strip across the end of both. "curved": the outside of the turn is a round line with no corner, and the treads fan out between it and a smaller arc inside. A straight run often leads into it, and it is still "curved", never "winders". "spiral": a circle of treads round a post; its arrow only goes round, so give as up_toward the edge opposite the front (people step on from the front door). The turn is often only a small square with one or two short steps, easy to take for a cupboard or part of the run. "unknown" if you cannot tell.
- bays: a bump out from a wall: the room's id, shape (curved, angled or square) and the box of the bump only.
- figures: every measurement written on the sketch, exactly as written, with the id of the room it measures, direction: "across" if it measures a length across the page (along x), "up" if it measures a length up the page (along y), and box: around the writing. A size written beside a wall measures that wall's length: beside a wall running across the page it is "across", beside a wall running up the page it is "up", whichever way the writing itself reads. On a turned page, judge this from the drawing as it lies in the photo, not from the writing.
- faint: lines that look rubbed out or much lighter than the rest of the drawing, each with a box around it and a few words on why. Trace the rooms as if those lines were not there; the homeowner is asked about each, so list only real lines that may or may not be walls. Not a gap in a wall (that is a door drawn as a gap, or an opening), not a crossed-out word (read the word left standing), not a wall that is simply not drawn, and not a pencil line that is only a little lighter than the others.
- unreadable: writing or symbols you could see but not make out, in a few plain words each (for example "a word in the small room by the stairs"). Leave out things that are simply not drawn, such as windows or stair arrows: the program makes its own assumptions for those.

Ids: g1, g2 ... for the ground floor, f1, f2 ... for the first floor, s1 ... for the second, l1 ... for a loft.`;

// ---------------------------------------------------------------- what the house has
// After capture: the homeowner's words read against the engine's list of what
// houses of this age and form usually have. The model marks only what the words
// settle, quoting them; the engine keeps a mark only if the quote is really in
// the words, and asks the rest itself.
const COMPONENTS_TEXT = `You read a homeowner's description of their UK house against a list of things houses like theirs often have that planning drawings show (a back addition, an old conservatory, a converted loft). For each item on the list that the description settles, say whether the house has it, and quote the homeowner's exact words that settle it.

Rules:
- Only what the words say or plainly imply: "the kitchen is in the narrow bit at the back" settles rear-projection (yes); "we'll knock down the old lean-to conservatory" settles conservatory (yes); "the loft has never been done" settles loft-converted (no). A house's age or type is never enough by itself: that is what the questions are for.
- The quote is copied exactly from the description, a few words long, and is the part that settles it.
- Leave out every item the description does not settle. An empty list is a good answer.
- Use only ids from the list, and only items whose state is not "drawn already", "said: yes", "said: no" or "asked elsewhere".`;
const COMPONENTS_SCHEMA = {
  type: "object",
  properties: {
    found: {
      type: "array",
      items: {
        type: "object",
        properties: { id: { type: "string" }, present: { type: "boolean" }, quote: { type: "string" } },
        required: ["id", "present", "quote"],
        additionalProperties: false,
      },
    },
  },
  required: ["found"],
  additionalProperties: false,
};
const squash = (t) => t.toLowerCase().replace(/[\u2018\u2019]/g, "'").replace(/\s+/g, " ").trim();

/** The marks to keep: ids on the list still open, quotes really in the words.
 * Deterministic, so the eval checks it without the model. */
export function keepFound(found, components, text) {
  const open = new Set(components.filter((c) => ["Open", "WaitsOnAge", "NotAsked"].includes(c.state)).map((c) => c.id));
  const words = squash(text || "");
  const seen = new Set();
  return (found || []).filter((f) => {
    const ok = open.has(f.id) && !seen.has(f.id) && f.quote && squash(f.quote).length >= 3 && words.includes(squash(f.quote));
    if (ok) seen.add(f.id);
    return ok;
  });
}

const BOX = { type: "array", items: { type: "number" } };
const obj = (properties) => ({ type: "object", properties, required: Object.keys(properties), additionalProperties: false });
const list = (properties) => ({ type: "array", items: obj(properties) });
const str = { type: "string" };
const TRACE_SCHEMA = obj({
  notes: str, // first, so the model looks before it traces
  front: obj({ edge: { type: "string", enum: ["left", "right", "top", "bottom", "unknown"] }, why: str }),
  floors: {
    type: "array",
    items: obj({
      floor: { type: "string", enum: ["ground", "first", "second", "loft"] },
      rooms: list({ id: str, label: str, name: str, why: str, box: BOX, more: { type: "array", items: BOX } }),
      doors: list({ from: str, to: str, into: str, leaves: { type: "integer" }, hinge: { type: "string", enum: ["left", "right", "top", "bottom", "unknown"] }, box: BOX }),
      windows: list({ room: str, box: BOX }),
      stairs: list({ room: str, box: BOX, up_toward: { type: "string", enum: ["left", "right", "top", "bottom", "unknown"] }, shape: { type: "string", enum: ["straight", "quarter-landing", "winders", "half-landing", "curved", "spiral", "unknown"] } }),
      bays: list({ room: str, shape: { type: "string", enum: ["curved", "angled", "square", "unknown"] }, box: BOX }),
      figures: list({ text: str, room: str, direction: { type: "string", enum: ["across", "up"] }, box: BOX }),
      faint: list({ box: BOX, why: str }),
    }),
  },
  unreadable: { type: "array", items: str },
});

/** The words for one more go after the second look. */
export const stillWrong = (problems) => `The program turned your trace into a plan and found these problems:\n${problems.map((p) => `- ${p}`).join("\n")}\n\nThey usually mean a box is off or something drawn was missed. A red dashed box on the marked picture is such a place. Look at the pictures again and return the whole trace, corrected. Where the sketch really is drawn that way, keep it.`;

/** Whether another look at a sketch is kept over the best so far. One that finds more of
 * the rooms the homeowner named is, and one that loses a room is not. Else the second look
 * (`sawMore`) is kept even where a cramped sketch still has problems, and any other must
 * do no worse. */
export function reads(next, best, sawMore) {
  const lost = (x) => (x.r.unfound ?? []).length;
  if (lost(next) !== lost(best)) return lost(next) < lost(best);
  return sawMore || next.look.length <= best.look.length;
}

/** Anthropic: the SDK's class. newClient: makes the client (credentials).
 * reference: the DSL reference (docs/reference.md); example: a made-up file
 * with gaps (web/starter.pdsl). words: what to say when the key is refused or
 * missing. */
export function makeLLM({ Anthropic, newClient, reference, example, words }) {
  const SYSTEM = systemText(firstReference(reference), example);
  const CHANGE_SYSTEM = changeText(reference);
  let client = null;
  // When the council is known, what the engine knows of its rules goes in a second
  // cached system block, made by the engine from the same profiles its checks use.
  // The model uses it only to know which details matter (and to ask about them in
  // `clarify`), never to fill in a value.
  const KNOWLEDGE_INTRO = `The homeowner's council is known. Below is what the engine knows about its rules. Use it only to know which details matter most: if the description touches one of them (a gap to a side boundary, a height, a loft), record it exactly as given and, where it is missing or vague, say so in \`clarify\`. Never use it to fill in, round or estimate a value, and never write a value the homeowner did not give.\n\n`;

  /** The system blocks: the fixed instructions, then the council's rules if known. */
  function systemBlocks(call, council, application) {
    const blocks = [{ type: "text", text: SYSTEM, cache_control: { type: "ephemeral" } }];
    if (council && /^[a-z][a-z0-9-]*$/.test(council)) {
      const k = call({ cmd: "knowledge", council, application: application || "", date: new Date().toISOString().slice(0, 10) });
      if (k.ok) blocks.push({ type: "text", text: KNOWLEDGE_INTRO + k.knowledge, cache_control: { type: "ephemeral" } });
    }
    return blocks;
  }

  /** text: what they said; image: optional {media_type, data (base64)}; council
   * and application: optional, when known; call: the engine. */
  async function capture({ text, image, council, application }, call) {
    if (!text?.trim() && !image) throw new CaptureError("Tell us something about the house, or add a photo of a sketch.");
    const out = image ? await captureSketch({ text, image, council, application }, call) : await captureWords({ text, council, application }, call);
    return withComponents(out, text, call);
  }

  /** The captured file, with what the words settle of the list written in as
   * `has` lines (through the engine's own answers). The rest the app asks. */
  async function withComponents(out, text, call) {
    out.components = [];
    if (!text?.trim()) return out;
    const listed = call({ cmd: "components", src: out.src });
    if (!listed.ok) return out;
    const msg = await ask(
      [{ role: "user", content: `${listed.pack}\n\nThe homeowner's description:\n\n${text.trim()}` }],
      [{ type: "text", text: COMPONENTS_TEXT, cache_control: { type: "ephemeral" } }],
      COMPONENTS_SCHEMA,
    );
    if (out.stats) count(out.stats, msg);
    let found = [];
    try { found = JSON.parse(msg.content.filter((b) => b.type === "text").map((b) => b.text).join("")).found; } catch { return out; }
    for (const f of keepFound(found, listed.components, text)) {
      const r = call({ cmd: "answer", src: out.src, id: `expect.${f.id}`, values: [f.present ? "yes" : "no"] });
      if (r.ok) { out.src = r.src; out.components.push(f); }
    }
    return out;
  }

  /** A sketch: traced by the model, turned into the file by the engine. Words
   * that came with it are captured as usual and the sketch's rooms go into
   * that file. */
  async function captureSketch({ text, image, council, application }, call) {
    const stats = { model: MODEL, calls: 0, input: 0, output: 0, cache_read: 0 };
    const size = image.width && image.height ? `The image is ${image.width} x ${image.height} pixels.` : "";
    const said = text?.trim() ? `\n\nWhat the homeowner wrote with it (use it only to read the sketch):\n\n${text.trim()}` : "";
    const traced = ask(
      [{ role: "user", content: [
        { type: "image", source: { type: "base64", media_type: image.media_type, data: image.data } },
        { type: "text", text: `Trace this sketch. ${size}${said}` },
      ] }],
      [{ type: "text", text: TRACE_TEXT, cache_control: { type: "ephemeral" } }],
      TRACE_SCHEMA,
    );
    const worded = text?.trim() ? captureWords({ text, council, application }, call) : Promise.resolve(null);
    const [msg, base] = await Promise.all([traced, worded]);
    count(stats, msg);
    if (base) for (const k of ["calls", "input", "output", "cache_read"]) stats[k] += base.stats[k];
    const read = (m) => {
      if (m.stop_reason === "refusal") throw new CaptureError("The language model declined this sketch. Try another photo.");
      try { return JSON.parse(m.content.filter((b) => b.type === "text").map((b) => b.text).join("")); }
      catch { throw new CaptureError("The sketch could not be read. Try a clearer photo, taken from straight above."); }
    };
    // A page can hold the photo's pen against the trace and draw the pictures; the
    // capture server has no canvas, and goes by the words alone.
    const canvas = typeof document !== "undefined";
    const quietly = async (f, other) => { try { return canvas ? await f() : other; } catch { return other; } };
    const convert = async (traced) => {
      const gaps = [], pen = await quietly(() => penAgain(image, traced, gaps), []);
      const trace = withGaps(traced, gaps);
      const r = call({ cmd: "sketch", trace, ...(base ? { src: base.src } : {}) });
      if (!r.ok) throw new CaptureError((r.errors ?? []).map((e) => e.message).join(" ") || "The sketch could not be turned into a plan.");
      const faults = layoutFaults(call, r.src);
      return { trace, r, faults, pen, look: [...faults.map((f) => f.message), ...lookAgain(trace, r), ...pen.map((p) => p.look)] };
    };
    let best = await convert(read(msg));
    // A second look, always: each floor cut out, turned upright, enlarged and
    // coloured in with the trace, so that what was missed shows as bare pen
    // (measured in docs/research/sketch-prompt). Then once more if something
    // still does not agree.
    const again = [
      { role: "user", content: [{ type: "image", source: { type: "base64", media_type: image.media_type, data: image.data } }, { type: "text", text: `Trace this sketch. ${size}${said}` }] },
      { role: "assistant", content: msg.content },
    ];
    for (let go = 2, last = best; go <= 3; go++) {
      if (go > 2 && !last.look.length) break;
      const pictures = await quietly(() => floorPictures(image, last.trace, last.pen), []);
      if (!pictures.length && !last.look.length) break;
      again.push({ role: "user", content: [
        ...pictures.map((p) => ({ type: "image", source: { type: "base64", media_type: p.media_type, data: p.data } })),
        { type: "text", text: go === 2 && pictures.length ? secondLook(last.look) : stillWrong(last.look) },
      ] });
      let next;
      try {
        const m = await ask(again, [{ type: "text", text: TRACE_TEXT, cache_control: { type: "ephemeral" } }], TRACE_SCHEMA);
        count(stats, m);
        again.push({ role: "assistant", content: m.content });
        next = await convert(read(m));
      } catch (e) {
        // The reading so far still stands; only a refused key or no connection ends it.
        if (e instanceof CaptureError && e.message.startsWith("The sketch")) break;
        throw e;
      }
      if (reads(next, best, go === 2 && pictures.length > 0)) best = next;
      last = next;
      if (!canvas) break;
    }
    // What the pen settles and it still has wrong is put right here: said, not asked. Stairs
    // go up to the landing they turn at; a gap left out is drawn as a door, and a door put
    // twice at one gap is drawn once.
    for (const byPen of [stairsByPen, doorsByPen]) {
      const right = byPen(best.trace, best.pen);
      if (!right) continue;
      const filled = await convert(right.trace);
      if (filled.look.length < best.look.length) best = { ...filled, said: [...(best.said ?? []), ...right.said] };
    }
    if (best.said) best.r.assumed = [...(best.r.assumed ?? []), ...best.said];
    // What still does not add up is shown on the drawing itself, as a finding.
    const { trace, r } = best;
    const src = r.src.endsWith("\n") ? r.src : r.src + "\n";
    return {
      src,
      not_captured: base?.not_captured ?? [],
      clarify: [...(base?.clarify ?? []), ...[...r.unsure, ...askAbout(trace, r), ...best.pen.map((p) => penAsks(trace, p))].map(asking)],
      sketch: { assumed: r.assumed, faint: r.faint, base: base?.src ?? null, walls: [], trace, width: image.width, height: image.height },
      problems: engineErrors(call, src),
      stats,
    };
  }

  function count(stats, msg) {
    stats.calls++;
    stats.input += (msg.usage.input_tokens || 0) + (msg.usage.cache_creation_input_tokens || 0);
    stats.cache_read += msg.usage.cache_read_input_tokens || 0;
    stats.output += msg.usage.output_tokens || 0;
  }

  async function captureWords({ text, council, application }, call) {
    const system = systemBlocks(call, council, application);
    const content = [{ type: "text", text: `The homeowner's description of their house as it is now:\n\n${text.trim()}` }];
    const messages = [{ role: "user", content }];

    let out = null;
    let problems = [];
    let missing = [];
    // What the run cost, for the capture eval: model calls and tokens.
    const stats = { model: MODEL, calls: 0, input: 0, output: 0, cache_read: 0 };
    for (let attempt = 0; attempt <= REPAIRS; attempt++) {
      const msg = await ask(messages, system);
      count(stats, msg);
      out = parse(msg);
      problems = engineErrors(call, out.dsl);
      missing = leftOut(text, { ...out, clarify: out.clarify.flatMap((q) => [q.question, ...(q.choices ?? []), q.assumed]) });
      if (!problems.length && !missing.length) break;
      if (attempt === REPAIRS) break;
      messages.push({ role: "assistant", content: msg.content });
      messages.push({
        role: "user",
        content: [problems.length && `The engine could not read these lines:\n${problems.map((p) => `- line ${p.line}: ${p.message}${p.fix ? ` (${p.fix})` : ""}`).join("\n")}\n\nFix those lines to follow the grammar, without changing any value the homeowner gave or adding values they did not give. Return the whole file again.`, leftOutMessage(missing)].filter(Boolean).join("\n\n"),
      });
    }
    return { src: out.dsl.endsWith("\n") ? out.dsl : out.dsl + "\n", not_captured: [...out.not_captured, ...new Set(missing.map((s) => s.sentence))], clarify: out.clarify, problems, stats };
  }

  async function ask(messages, system, schema = SCHEMA) {
    try {
      client ??= newClient();
      const stream = client.messages.stream({
        model: MODEL,
        max_tokens: 64000,
        thinking: { type: "adaptive" },
        output_config: { effort: "high", format: { type: "json_schema", schema } },
        system,
        messages,
      });
      return await stream.finalMessage();
    } catch (e) {
      // Signed in since? The next request builds a fresh client.
      client = null;
      if (e instanceof Anthropic.AuthenticationError) throw new CaptureError(words.refused);
      if (e instanceof Anthropic.RateLimitError) throw new CaptureError("Too many requests just now. Try again in a minute.");
      if (e instanceof Anthropic.APIError) throw new CaptureError(`The language model returned an error (${e.status}). Try again.`);
      if (/credentials|apiKey|authToken/i.test(String(e?.message))) throw new CaptureError(words.none);
      throw e;
    }
  }

  function parse(msg) {
    if (msg.stop_reason === "refusal") throw new CaptureError("The language model declined this description. Try rewording it.");
    if (msg.stop_reason === "max_tokens") throw new CaptureError("The description was too long to write out in one go. Try describing one floor at a time.");
    const text = msg.content.filter((b) => b.type === "text").map((b) => b.text).join("");
    try {
      const out = JSON.parse(text);
      if (typeof out.dsl !== "string") throw new Error("no dsl");
      return { dsl: out.dsl, not_captured: out.not_captured ?? [], clarify: out.clarify ?? [] };
    } catch {
      throw new CaptureError("The language model's answer could not be read. Try again.");
    }
  }

  /** What makes a house from a sketch impossible, from the engine's preview (which
   * fills the gaps with typical values): errors about the layout itself, not
   * about what is still unknown. */
  function layoutFaults(call, src) {
    const r = call({ cmd: "preview", src, stage: "existing", date: new Date().toISOString().slice(0, 10) });
    const skip = new Set(["gaps", "header", "site", "request", "syntax"]);
    // Practicality checks are warnings (an old house may really be built that
    // way), but on a fresh trace they usually mean a box is misread, so the
    // model sees them too and keeps what the sketch really shows.
    const practical = new Set(["stair-fit", "stair-foot", "stair-top", "stair-winders", "stair-headroom", "door-onto-stair",
      "door-swing", "window-into-room", "door-to-nowhere", "door-opens-into", "over-nothing", "over-boundary", "roof-into-roof", "roof-into-dormer"]);
    return (r.ok ? r.problems : r.errors ?? []).filter((d) => !skip.has(d.rule) && (d.severity === "error" || (d.severity === "warning" && practical.has(d.rule))));
  }

  /** Lines the engine cannot read. Gaps and drawing problems are fine at this point. */
  function engineErrors(call, src) {
    // The errors the questions do not cover. One that only says something is
    // missing (the council, a side of the plot, a floor) is a question the app
    // asks the person next, not a mistake for the model to fix.
    const r = call({ cmd: "questions", src });
    if (!r.result) return (r.errors ?? r.diagnostics ?? []).filter((d) => d.severity === "error");
    return (r.result.errors ?? []).filter((d) => d.severity === "error");
  }

  /** Warnings that the model wrote a later design the old way: a thing restated
   * instead of `change`d, a half-done rename.
   * Only those on the block's own lines, so the rest of the file is not blamed. */
  const OLD_FORMS = new Set(["restated", "stale-number"]);
  function oldForms(call, src, block) {
    const r = call({ cmd: "check", src });
    const lines = new Set(block.split("\n").map((l) => l.trim()).filter(Boolean));
    const text = src.split("\n");
    return (r.diagnostics ?? []).filter((d) => OLD_FORMS.has(d.rule) && d.line && lines.has((text[d.line - 1] ?? "").trim()));
  }

  /** src: the whole file; stage: the idea (a revision) to change; request: what
   * the person asked; at: where they stand in the 3D view and what they clicked,
   * for the engine to name (standing.rs); before: what was asked before it and
   * the questions it raised; call: the engine. Returns the new file. */
  async function change({ src, stage, request, at, before }, call) {
    if (!request?.trim()) throw new CaptureError("Say what you would like to change.");
    const now = call({ cmd: "version-block", src, stage });
    if (!now.ok) throw new CaptureError("Start an idea first, then say what to change in it.");
    const where = at && typeof at === "object" ? call({ cmd: "standing", src, stage, eye: at.eye, look: at.look, point: at.point, on: at.on, down: at.down }) : null;
    const seen = where?.ok && where.words ? `\n\nWhere they are in the 3D view, from the engine:\n\n${where.words}` : "";
    const line = (x) => String(x ?? "").replace(/\s+/g, " ").trim().slice(0, 1000);
    const earlier = (Array.isArray(before) ? before.slice(-4) : []).map((b) => `They asked: ${line(b?.request)}\nYou asked back: ${(Array.isArray(b?.questions) ? b.questions : []).slice(0, 6).map(line).join(" ")}`).join("\n");
    const talk = earlier ? `\n\nSaid already, the block above holding what was done about it:\n\n${earlier}\n\nWhat they say now answers that.` : "";
    const system = [{ type: "text", text: CHANGE_SYSTEM, cache_control: { type: "ephemeral" } }];
    const messages = [{
      role: "user",
      content: `The whole file:\n\n${withoutPeople(src)}\n\nThe idea to change (rewrite this block):\n\n${now.block}${seen}${talk}\n\nWhat the homeowner asks:\n\n${request.trim()}`,
    }];
    let next = null, out = null, problems = [];
    for (let attempt = 0; attempt <= REPAIRS; attempt++) {
      const msg = await ask(messages, system, CHANGE_SCHEMA);
      const text = msg.content.filter((b) => b.type === "text").map((b) => b.text).join("");
      if (msg.stop_reason === "refusal") throw new CaptureError("The language model declined this change. Try rewording it.");
      try { out = JSON.parse(text); } catch { throw new CaptureError("The language model's answer could not be read. Try again."); }
      const put = call({ cmd: "set-version", src, stage, block: out.block || "" });
      problems = put.ok ? [...engineErrors(call, put.src), ...oldForms(call, put.src, out.block || "")] : (put.errors || []);
      // A look for a room that is not there would show nowhere, and nobody would know.
      if (put.ok && !problems.length) {
        const lost = (s) => (call({ cmd: "looks", src: s, stage }).notes || []).filter((n) => /no (room|wall) of that name|say which room/.test(n));
        const had = lost(src);
        problems = lost(put.src).filter((n) => !had.includes(n)).map((message) => ({ message }));
      }
      next = put.ok ? put.src : null;
      if (next && !problems.length) break;
      if (attempt === REPAIRS) break;
      messages.push({ role: "assistant", content: msg.content });
      messages.push({ role: "user", content: `The engine could not use that:\n${problems.map((p) => `- ${p.line ? `line ${p.line}: ` : ""}${p.message}${p.fix ? ` (${p.fix})` : ""}`).join("\n")}\n\nFix it and return the whole block again.` });
    }
    if (!next || problems.length) {
      // The engine's own reason, where there is one in plain words.
      const why = next && (problems[0]?.said || problems[0]?.message);
      throw new CaptureError(`We could not make that change${why ? `: ${why.replace(/[.\s]+$/, "")}` : ""}. Try saying it another way, or with a figure.`);
    }
    return { src: next, clarify: out.clarify ?? [], not_captured: out.not_captured ?? [] };
  }
  // Explaining an option's route and flag: the engine decided both; the model
  // only puts them in plain words, from the council's knowledge (a cached block)
  // and, when it needs one check's meaning and source, the `explain_check` tool.
  const EXPLAIN_TEXT = `You explain planning findings to a homeowner in plain, friendly English. A deterministic engine has already worked out, for one design of their house, two separate answers: the route (whether a planning application is needed) and the flag (red, amber or green: whether the design meets the rules it is judged by on that route). You never change either, never give your own verdict, and never invent a rule, figure or source.

How to answer:
- Answer the question they asked, briefly: under about 150 words, a few short sentences or a short list. Mention other findings only if they bear on the question.
- Use the design's findings as given, and the knowledge below for what each check means. When you need a check's exact words or source, call explain_check with the check's rule name (the findings list them).
- When you quote a source, quote it exactly and name it.
- If the knowledge does not cover something, say so plainly and suggest asking the council or a planning professional.
- Never suggest a figure of your own (a gap, a height, a margin); use only the engine's figures and the knowledge's.
- Never use the word "architect": say "a planning professional", or "a structural engineer" for structure.
- Say "likely" where the engine says likely. The engine's answers are a best reading, not a decision; a professional can confirm them.`;
  const EXPLAIN_TOOL = {
    name: "explain_check",
    description: "One planning check by its rule name (e.g. side-space, rear-depth, obscure-glazing): what it means in plain words, the source's own words where held, what it judges (route, condition or policy) and links to the source.",
    input_schema: { type: "object", properties: { rule: { type: "string", description: "The check's rule name, as in the findings." } }, required: ["rule"], additionalProperties: false },
  };

  /** question: what they asked; option: the engine's options entry for one
   * design; council and application: when known. Returns { text, stats }. */
  async function explain({ question, option, council, application }, call) {
    if (!question?.trim()) throw new CaptureError("Ask a question about this design.");
    const stats = { model: MODEL, calls: 0, input: 0, output: 0, cache_read: 0 };
    const system = [{ type: "text", text: EXPLAIN_TEXT, cache_control: { type: "ephemeral" } }];
    const k = call({ cmd: "knowledge", council: council || "", application: application || "", date: new Date().toISOString().slice(0, 10) });
    if (k.ok) system.push({ type: "text", text: k.knowledge, cache_control: { type: "ephemeral" } });
    const facts = {
      design: option.title || option.id,
      route: option.route,
      flag: option.flag,
      problems: option.top || [],
    };
    const messages = [{ role: "user", content: `The engine's findings for this design:\n\n${JSON.stringify(facts, null, 1)}\n\nThe homeowner asks: ${question.trim()}` }];
    client ??= newClient();
    for (let turn = 0; turn < 5; turn++) {
      let msg;
      try {
        msg = await client.messages.create({ model: MODEL, max_tokens: 8000, thinking: { type: "adaptive" }, output_config: { effort: "medium" }, system, tools: [EXPLAIN_TOOL], messages });
      } catch (e) {
        client = null;
        if (e instanceof Anthropic.AuthenticationError) throw new CaptureError(words.refused);
        throw e;
      }
      count(stats, msg);
      if (msg.stop_reason === "refusal") throw new CaptureError("The language model declined to answer that. Try asking another way.");
      messages.push({ role: "assistant", content: msg.content });
      const uses = msg.content.filter((b) => b.type === "tool_use");
      if (msg.stop_reason !== "tool_use" || !uses.length) {
        return { text: msg.content.filter((b) => b.type === "text").map((b) => b.text).join("").trim(), stats };
      }
      messages.push({ role: "user", content: uses.map((u) => {
        const r = typeof u.input?.rule === "string" ? call({ cmd: "explain", council: council || "", rule: u.input.rule }) : { ok: false, error: "give a rule name" };
        return { type: "tool_result", tool_use_id: u.id, content: JSON.stringify(r), is_error: !r.ok };
      }) });
    }
    throw new CaptureError("That took too many steps to answer. Try a narrower question.");
  }

  /** images: photos of the outside of the house, [{media_type, data}]; about: which
   * house in them is theirs, if they said. Returns { read, stats }: each part's
   * material and colour, for the engine to write in. */
  async function materials({ images, about }) {
    if (!Array.isArray(images) || !images.length) throw new CaptureError("Add a photo of the outside of the house first.");
    if (images.length > MAX_PHOTOS) throw new CaptureError(`That is too many photos: send ${MAX_PHOTOS} at most.`);
    if (images.some((i) => !/^image\/(png|jpeg|gif|webp)$/.test(i?.media_type || "") || typeof i.data !== "string")) throw new CaptureError("The photos must be PNG, JPEG, GIF or WebP images.");
    const which = String(about ?? "").replace(/\s+/g, " ").trim().slice(0, 200);
    const stats = { model: MODEL, calls: 0, input: 0, output: 0, cache_read: 0 };
    let msg;
    try {
      client ??= newClient();
      msg = await client.messages.create(materialsRequest(images, which || "the house these photos are of"));
    } catch (e) {
      client = null;
      if (e instanceof Anthropic.AuthenticationError) throw new CaptureError(words.refused);
      if (e instanceof Anthropic.RateLimitError) throw new CaptureError("Too many requests just now. Try again in a minute.");
      if (e instanceof Anthropic.APIError) throw new CaptureError(`The language model returned an error (${e.status}). Try again.`);
      if (/credentials|apiKey|authToken/i.test(String(e?.message))) throw new CaptureError(words.none);
      throw e;
    }
    count(stats, msg);
    const use = msg.content.find((b) => b.type === "tool_use");
    if (!use) throw new CaptureError("We could not read the materials from those photos. Try clearer ones, or type them.");
    const { facts, ...read } = use.input;
    return { read, stats };
  }

  return { capture, change, explain, materials, systemBlocks, engineErrors, withComponents };
}
