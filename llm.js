// Turning words into DSL with Claude: the capture (a description of the house,
// and optionally a sketch photo) and changes to an idea. The same code runs in
// the capture server (server/capture.mjs) and, for the browser-only demo, in the
// page with a key the person types in. The engine (`call`) checks every answer.

export class CaptureError extends Error {}

// Haiku for every request (decided 2026-12-15). It has no server-side refusal
// fallback, so no `fallbacks`; a refusal is handled below.
const MODEL = "claude-haiku-5-5";
const REPAIRS = 2;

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
- Rooms: one \`room\` per room they mention, inside its floor's \`storey\`, with a short lower-case name (\`room kitchen\`, \`room bedroom-2\`). \`width\` is always left to right and \`depth\` front to back, as seen from the street, for a room, a \`part\` and an extension, whichever wall it stands on. Give width, depth and where it is only when they said them. Never write tags (\`as R1\`); the engine numbers rooms, doors and windows itself.
- Everything stands on a wall, a distance from a wall that meets it: \`on wall A; from wall D 0\`. Every wall has one name in the whole house. A, B, C and D are the house's own outside walls: A left, B rear, C right, D front (as seen from the street), on every floor. Any other wall is named by the room or extension that makes it, inside that thing, by the side of it the wall is: \`walls { right E; rear F }\`. Take the next unused capital letter each time (E, F, G ...); never give a name twice, on any floor (a wall upstairs is another wall: it takes a new letter), and never name a side that lies against a wall there already (the hall's left side against the house's left wall is wall A: no name for it; a room that fills the space up to another room's named wall has that wall as its side). Everything else that touches the wall uses its name. On a front or rear wall \`from wall A\` is from the left end and \`from wall C\` from the right end (or from the named wall at that end); on a left or right wall \`from wall D\` is from the front end and \`from wall B\` from the rear end. "Along" with no end said is from the left end, or from the front end of a side wall. There is no other way to say where a thing is.
  - A room in a corner of the house: front left \`on wall A; from wall D 0\`, front right \`on wall C; from wall D 0\`, back left \`on wall A; from wall B 0\`, back right \`on wall C; from wall B 0\`. One across the whole back is \`on wall B; from wall A 0\`, across the whole front \`on wall D; from wall A 0\`. At the back or front but not said where along it: leave out \`from wall\`. Given by its distance from the house's left side: \`on wall A; from wall D 0; out 3300\`.
  - A room next to another stands on the wall between them, which the room written first names. A hall in the front left corner with the living room to its right and the kitchen behind: \`room hall { on wall A; from wall D 0; walls { right E; rear F } }\`, then \`room living { on wall E; from wall D 0 }\` (the far side of the hall's right wall, level with the front) and \`room kitchen { on wall F; from wall A 0 }\` (behind the hall, level with the left wall). Write a room before the rooms that stand on its walls. If two rooms already have a side on both walls, add whose is meant: \`on wall F beside ground.living\`. How a room is placed does not change its walls' names: a kitchen across the whole back is still \`on wall B; from wall A 0\`, and its door from the hall is \`door on wall F\`, the wall between them. Name a wall in a room whose size and place they gave, so the wall can be found: for a bathroom in the back right corner beside a bedroom with no size, name it in the bathroom, \`walls { left K }\`.
  - A window, door or opening names its wall in its header, by the wall's name: \`window on wall B { width 1200; from wall A 500 }\`, and the door from the living room to the hall above is \`door on wall E { ... }\` inside either room. A wall of the room that has no name yet gets one in the room's \`walls { }\` first. If they did not say which wall, \`window on wall ?\`. Leave out \`from wall\` when they did not say how far along it is.
  - A stair: leave out \`on wall\` when they did not say which side it is on.
  - An L-shaped room has a \`part\`, which stands on a wall of the room and names the walls it adds: \`room kitchen { ...; walls { rear G }; part { width 2000; depth 1500; on wall G; from wall A 0; walls { rear H; right I } } }\`.
  - A conservatory, porch or rear extension has no \`on wall\`: its side of the house is known. Say only \`from wall A 0\` (from the left wall of the house itself, not of a side extension: further left is a negative distance) or \`from wall C 0\` (from its right), and only if they said where along.
- An extension, conservatory, garage or dormer names its own walls the same way, always, also where one runs on in line with a wall of the house (A, B, C and D are never a wall of an extension; only its side against the house is the house's wall), e.g. \`rear-extension { ...; walls { left K; rear L; right M } }\` (its front is the house's wall B) and \`side-extension left { ...; walls { left K; front L; rear M } }\` (its right is the house's wall A). A room in it stands on those: \`on wall K; from wall L 0\`. A room in a dormer: \`dormer rear { ...; walls { rear N } }\`, then \`on wall A; from wall N 0\`. What they use such a part for ("we use the conservatory as a dining room", "the garden room is an office") is a room in it. A part "on the left" (or right) of a wall starts at that end: \`from wall A 0\`. An extension of more than one storey is \`storeys 2\`, with its upper rooms in the upper \`storey\`.
- A drive, path or patio they describe is \`hard-surface front\` (or \`side\`, \`rear\`) \`{ width ...; depth ...; surface porous }\`: \`porous\` for gravel or permeable paving, \`drains-to-garden\` when the rain runs into a lawn or border, \`impermeable\` for ordinary concrete, tarmac or block paving with no drainage, \`?\` if they did not say.
- A roof whose ridge runs from the front of the house to the back (a bungalow with its gable or hip facing the street) gets \`ridge-runs front-to-back\` inside \`main-roof\`, e.g. \`main-roof gable { eaves ?; ridge ?; ridge-runs front-to-back }\`. Its side slopes are \`main-left\` and \`main-right\` for rooflights. Leave it out for the usual ridge running side to side.
- If they say whether the back part of the house is original (a Victorian back addition) or was added later, write \`built with-house\` or \`built later\` inside its \`rear-extension\`. Leave it out if they don't say.
- When the house was built, if they said (a year or a decade, e.g. "1930s semi"): \`built 1935\` in \`site\` (a decade's middle year). A chimney stack is \`chimney left\` (or right) in \`existing\`; a chimney breast they describe is a fitting in its room, \`fixture chimney-breast { size ? x ?; on wall ? }\`. If they say there is no chimney stack or no chimney breast, write \`has chimney no\` or \`has chimney-breast no\` in \`existing\`. Say nothing otherwise: the engine asks.
- Windows and doors only when they described them, with \`?\` for anything not given.
- Fittings (bath, shower, wc, basin; kitchen: worktop, sink, hob, dishwasher, oven, fridge, island) only when they described or drew them, inside their room, e.g. \`fixture sink { size 1000 x 600; on wall B; from wall A 800 }\` (its size is along the wall x out from it). An L-shaped or C-shaped kitchen is one worktop on each wall, each starting in the corner they share: \`fixture worktop { size 3000 x 600; on wall B; from wall C 0 }\` and \`fixture worktop worktop-2 { size 2400 x 600; on wall C; from wall B 0 }\`.
- Neighbours: a party wall or a side boundary only when they said which side is attached or open. Next door's house number or name, whenever they gave it, goes in that side as \`neighbour "5"\`, with what they said about that house inside it: \`side right { party-wall; neighbour "5" { roof hip } }\`. The left and right sides are as seen from the street, facing the front of the house. A gap they give to a fence or boundary goes in that side's \`boundary\`: "about 3 m to the fence on the right" is \`side right { boundary { front 3000 about } }\`. A single distance is the front one unless they said where; never copy it to the rear, and use \`gap\` (both ends) only when they said it is the same all along.
- Follow the reference exactly: a thing is its header line, then its properties in braces, each property on its own line or separated by \`;\`. \`?\` may stand for any number, text, date or captured choice, but not for names or paths.
- \`not_captured\`: things they told you that the DSL has no place for, in plain words, one per item. \`clarify\`: anything ambiguous or contradictory you need them to settle, as a short plain question each. Both may be empty.

The DSL reference (its "The example house" section is a complete file for a made-up house, every value known):

${REFERENCE}

A file with gaps, for another made-up house (\`?\` where the owner did not know):

${EXAMPLE_GAPS}`;

const SCHEMA = {
  type: "object",
  properties: {
    dsl: { type: "string", description: "The whole DSL file." },
    not_captured: { type: "array", items: { type: "string" } },
    clarify: { type: "array", items: { type: "string" } },
  },
  required: ["dsl", "not_captured", "clarify"],
  additionalProperties: false,
};



// ---------------------------------------------------------------- changes
// Trying an idea: the person says what they would change ("make the extension
// a metre shorter", "what about a gable instead of the hip?"). The model writes
// only the idea's revision block; the engine checks it, puts it in place, and
// compares the versions itself.
const changeText = (REFERENCE) => `You help a homeowner try design ideas for their house, written in a small planning language (the DSL). The file holds the house as it is (\`existing\`), the design (\`scheme\`), and revisions that each build on one version and hold only what they change. The homeowner is looking at one revision (an idea) and asks for a change. You rewrite that revision's block so it makes the change, and nothing else. A separate engine checks it, draws it and compares it with the version it builds on.

Rules:
- Return only the revision's block, starting with its first line exactly as given (\`revision <id> based-on <base> {\`), and keep its \`title\`.
- The block holds only what differs from the version it builds on: new things, changed things and removed things. Nothing is restated.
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
- Follow the reference exactly.
- \`clarify\`: what you need them to settle, as short plain questions. \`not_captured\`: anything they asked for that the DSL cannot say.

The DSL reference:

${REFERENCE}`;

const CHANGE_SCHEMA = {
  type: "object",
  properties: {
    block: { type: "string", description: "The revision's whole block." },
    not_captured: { type: "array", items: { type: "string" } },
    clarify: { type: "array", items: { type: "string" } },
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

What to report:
- front: which edge of the page the front of the house (the street side) faces, and the reason in a few words ("porch and bay on that side"). The page is often turned: read the writing to see which way up it was drawn, then look for the front door, a porch, a bay window, a drive or the words "front" or "road". Say "unknown" only when nothing points either way.
- floors: one per drawn floor, named by its label (Ground, First, ...). An unlabelled floor with the front door and kitchen is the ground floor.
- rooms: every enclosed space, labelled or not, including a porch, hall, landing, passage, cupboard or WC. label: the words written in it exactly, or "" if none. name: a short lower-case hyphenated name: from the label ("Bed 1" gives bedroom-1, "Kitchen + dining" gives kitchen-dining, "Family bath" gives bathroom), or for an unlabelled space your best reading of what it is from its size, place and doors (a small space outside the front wall with the front door is a porch; the space with the stairs on the ground floor is the hall, on the floor above the landing). why: for an unlabelled space, a short reason; otherwise "". box: the room's largest rectangle. more: further rectangles when the room is not a rectangle (an L, or a wall that steps), else [].
- doors: each door drawn (a gap in a wall, usually with a swing arc). from and to: the ids of the rooms either side, or "outside". into: the id of the room its arc swings into, or "outside". leaves: 2 for a pair of doors, else 1. box: around the gap and its arc.
- windows: only those drawn (a thin box, double or triple line in an outside wall): the room's id and the window's box.
- stairs: the box around all the treads and any landing, the id of the room they are in, up_toward: the page edge an arrow or "up" shows the first steps climb towards, else "unknown", and shape: "straight", "quarter-landing" (an L with a square landing at the corner), "winders" (an L whose corner treads fan out like a slice of cake), "half-landing" (two flights side by side, going opposite ways, with a landing across both), "spiral", or "unknown".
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
  front: obj({ edge: { type: "string", enum: ["left", "right", "top", "bottom", "unknown"] }, why: str }),
  floors: {
    type: "array",
    items: obj({
      floor: { type: "string", enum: ["ground", "first", "second", "loft"] },
      rooms: list({ id: str, label: str, name: str, why: str, box: BOX, more: { type: "array", items: BOX } }),
      doors: list({ from: str, to: str, into: str, leaves: { type: "integer" }, box: BOX }),
      windows: list({ room: str, box: BOX }),
      stairs: list({ room: str, box: BOX, up_toward: { type: "string", enum: ["left", "right", "top", "bottom", "unknown"] }, shape: { type: "string", enum: ["straight", "quarter-landing", "winders", "half-landing", "spiral", "unknown"] } }),
      bays: list({ room: str, shape: { type: "string", enum: ["curved", "angled", "square", "unknown"] }, box: BOX }),
      figures: list({ text: str, room: str, direction: { type: "string", enum: ["across", "up"] }, box: BOX }),
      faint: list({ box: BOX, why: str }),
    }),
  },
  unreadable: { type: "array", items: str },
});

/** Anthropic: the SDK's class. newClient: makes the client (credentials).
 * reference: the DSL reference (docs/reference.md); example: a made-up file
 * with gaps (web/starter.pdsl). words: what to say when the key is refused or
 * missing. */
export function makeLLM({ Anthropic, newClient, reference, example, words }) {
  const SYSTEM = systemText(reference, example);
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
    const convert = (trace) => {
      const r = call({ cmd: "sketch", trace, ...(base ? { src: base.src } : {}) });
      if (!r.ok) throw new CaptureError((r.errors ?? []).map((e) => e.message).join(" ") || "The sketch could not be turned into a plan.");
      return { r, faults: layoutFaults(call, r.src) };
    };
    let trace = read(msg);
    let { r, faults } = convert(trace);
    // A house that cannot work (stairs with nowhere to step on, a door over the
    // stairs, rooms on top of each other) usually means a box is off: the model
    // looks again once, with the engine's exact words.
    if (faults.length) {
      const again = await ask(
        [
          { role: "user", content: [{ type: "image", source: { type: "base64", media_type: image.media_type, data: image.data } }, { type: "text", text: `Trace this sketch. ${size}${said}` }] },
          { role: "assistant", content: msg.content },
          { role: "user", content: `The program turned your trace into a plan and found these problems:\n${faults.map((f) => `- ${f.message}`).join("\n")}\n\nThey usually mean a box is off. Look at the photo again and return the whole trace, corrected. Where the sketch really is drawn that way, keep it.` },
        ],
        [{ type: "text", text: TRACE_TEXT, cache_control: { type: "ephemeral" } }],
        TRACE_SCHEMA,
      );
      count(stats, again);
      const second = convert(read(again));
      if (second.faults.length < faults.length) ({ r, faults } = second), (trace = read(again));
    }
    const src = r.src.endsWith("\n") ? r.src : r.src + "\n";
    return {
      src,
      not_captured: base?.not_captured ?? [],
      clarify: [...(base?.clarify ?? []), ...r.unsure, ...faults.map((f) => f.message)],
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
    // What the run cost, for the capture eval: model calls and tokens.
    const stats = { model: MODEL, calls: 0, input: 0, output: 0, cache_read: 0 };
    for (let attempt = 0; attempt <= REPAIRS; attempt++) {
      const msg = await ask(messages, system);
      count(stats, msg);
      out = parse(msg);
      problems = engineErrors(call, out.dsl);
      if (!problems.length) break;
      if (attempt === REPAIRS) break;
      messages.push({ role: "assistant", content: msg.content });
      messages.push({
        role: "user",
        content: `The engine could not read these lines:\n${problems.map((p) => `- line ${p.line}: ${p.message}${p.fix ? ` (${p.fix})` : ""}`).join("\n")}\n\nFix those lines to follow the grammar, without changing any value the homeowner gave or adding values they did not give. Return the whole file again.`,
      });
    }
    return { src: out.dsl.endsWith("\n") ? out.dsl : out.dsl + "\n", not_captured: out.not_captured, clarify: out.clarify, problems, stats };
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
      "door-swing", "window-into-room", "door-to-nowhere", "over-nothing", "over-boundary", "roof-into-roof", "roof-into-dormer"]);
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
   * instead of `change`d, a tag such as `as W3`, `demolish`, a half-done rename.
   * Only those on the block's own lines, so the rest of the file is not blamed. */
  const OLD_FORMS = new Set(["restated", "tag-in-source", "deprecated", "stale-number"]);
  function oldForms(call, src, block) {
    const r = call({ cmd: "check", src });
    const lines = new Set(block.split("\n").map((l) => l.trim()).filter(Boolean));
    const text = src.split("\n");
    return (r.diagnostics ?? []).filter((d) => OLD_FORMS.has(d.rule) && d.line && lines.has((text[d.line - 1] ?? "").trim()));
  }

  /** src: the whole file; stage: the idea (a revision) to change; request: what
   * the person asked; call: the engine. Returns the new file. */
  async function change({ src, stage, request }, call) {
    if (!request?.trim()) throw new CaptureError("Say what you would like to change.");
    const now = call({ cmd: "version-block", src, stage });
    if (!now.ok) throw new CaptureError("Start an idea first, then say what to change in it.");
    const system = [{ type: "text", text: CHANGE_SYSTEM, cache_control: { type: "ephemeral" } }];
    const messages = [{
      role: "user",
      content: `The whole file:\n\n${src}\n\nThe idea to change (rewrite this block):\n\n${now.block}\nWhat the homeowner asks:\n\n${request.trim()}`,
    }];
    let next = null, out = null, problems = [];
    for (let attempt = 0; attempt <= REPAIRS; attempt++) {
      const msg = await ask(messages, system, CHANGE_SCHEMA);
      const text = msg.content.filter((b) => b.type === "text").map((b) => b.text).join("");
      if (msg.stop_reason === "refusal") throw new CaptureError("The language model declined this change. Try rewording it.");
      try { out = JSON.parse(text); } catch { throw new CaptureError("The language model's answer could not be read. Try again."); }
      const put = call({ cmd: "set-version", src, stage, block: out.block || "" });
      problems = put.ok ? [...engineErrors(call, put.src), ...oldForms(call, put.src, out.block || "")] : (put.errors || []);
      next = put.ok ? put.src : null;
      if (next && !problems.length) break;
      if (attempt === REPAIRS) break;
      messages.push({ role: "assistant", content: msg.content });
      messages.push({ role: "user", content: `The engine could not use that:\n${problems.map((p) => `- ${p.line ? `line ${p.line}: ` : ""}${p.message}${p.fix ? ` (${p.fix})` : ""}`).join("\n")}\n\nFix it and return the whole block again.` });
    }
    if (!next || problems.length) throw new CaptureError("We could not make that change. Try saying it another way, or with a figure.");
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

  return { capture, change, explain, systemBlocks, engineErrors, withComponents };
}
