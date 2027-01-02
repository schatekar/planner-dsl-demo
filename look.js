// What to look at again on a sketch: read off the model's own trace, before the
// homeowner is asked anything. Each is a thing nearly every house has, so its
// absence usually means something drawn was missed. Shared by the app
// (web/llm.js) and the eval (eval/capture); none of it changes the trace.

import { inkAgain, strokes } from "./ink.js?v=41b32c64";

const sideways = (front) => front === "left" || front === "right"; // the photo's y runs along the front
const boxes = (r) => [r.box, ...(r.more ?? [])];
const area = (b) => Math.max(0, b[2] - b[0]) * Math.max(0, b[3] - b[1]);
const called = (r) => (r.label ? `"${r.label}"` : `the ${r.name.replace(/-/g, " ")} (no name written in it)`);
const OUTSIDE = "outside";

/** trace: the model's; made: what the engine's `sketch` command made of it.
 * One sentence for each thing the model should look at again. */
export const lookAgain = (trace, made) => finds(trace, made).map((f) => f.look);

/** What the homeowner is asked when it is still so after the model has looked
 * again. (A size that does not fit is asked about by the engine itself.) */
export const askAbout = (trace, made) => finds(trace, made).filter((f) => f.ask).map(({ ask, room, about }) => ({ question: ask, room, about }));

function finds(trace, made) {
  const out = [];
  const floors = trace.floors ?? [];
  const ground = floors.find((f) => f.floor === "ground") ?? floors[0];
  if (!ground?.rooms?.length) return out;
  for (const f of floors) {
    const on = floors.length > 1 ? ` on the ${f.floor} floor` : "";
    const whole = f.rooms.flatMap(boxes).reduce((n, b) => n + area(b), 0);
    for (const r of f.rooms) {
      // A cupboard may be drawn without its door; a room is not.
      const way = (f.doors ?? []).some((d) => d.from === r.id || d.to === r.id);
      if (!way && !/porch|cupboard|store|wardrobe/.test(r.name))
        out.push({ look: `No door leads into ${called(r)}${on}. Look all along its walls for a gap or an arc, also where its wall line simply stops short: an opening with no arc is a door too.`, ask: `No door could be made out into ${called(r)}${on}. Where is it?`, room: `${f.floor}.${r.name}`, about: "door" });
      // A sliver between two boxes, or the space a door swings in, read as a room.
      if (!r.label && !/porch/.test(r.name) && boxes(r).reduce((n, b) => n + area(b), 0) < 0.035 * whole)
        out.push({ look: `${called(r)[0].toUpperCase()}${called(r).slice(1)}${on} is very small. Is it really closed in by pen lines on every side? A short line standing out from a wall beside a gap, with an arc from its end, is an open door's leaf and no wall. If not, it is no room: it belongs to the room it opens into, or two boxes only fail to meet on the one wall between them.`, ask: `Is the small space${on} with no name in it (read as ${r.name.replace(/-/g, " ")}) a room of its own?`, room: `${f.floor}.${r.name}`, about: "room" });
    }
  }
  if (!(ground.doors ?? []).some((d) => d.from === OUTSIDE || d.to === OUTSIDE))
    out.push({ look: "No door leads outside. Look along the outside walls for the front door: a gap or an arc.", ask: "No front door could be made out on the sketch. Where is it?", about: "door" });
  if (floors.length > 1 && !floors.some((f) => (f.stairs ?? []).length))
    out.push({ look: "There is an upstairs, but no stairs in your trace. Look for a box or strip of close parallel lines, or a round spiral: a circle with spokes inside a room is a stair and never a compass, also with the room's name written over it.", ask: "No stairs could be made out on the sketch. Where are they, and which way do they go up?", about: "stair" });
  // A written size at odds with the drawing: say what the drawing measures.
  const front = made?.front ?? trace.front?.edge;
  const width = Number(/footprint\s*\{\s*width (\d+)/.exec(made?.src ?? "")?.[1]);
  const body = ground.rooms.filter((r) => !/porch/.test(r.name)).flatMap(boxes);
  const [lo, hi] = sideways(front) ? [1, 3] : [0, 2];
  const scale = width / (Math.max(...body.map((b) => b[hi])) - Math.min(...body.map((b) => b[lo])));
  for (const said of (made?.unsure ?? []).filter((x) => /^The size .* does not fit/.test(x))) {
    for (const f of floors) for (const z of f.figures ?? []) {
      const r = f.rooms.find((x) => x.id === z.room);
      if (!r || !said.includes(`written in the ${r.name.replace(/-/g, " ")} `) || !(scale > 0)) continue;
      const [a, b] = z.direction === "across" ? [0, 2] : [1, 3]; // along the photo's x, or its y
      const all = boxes(r);
      const m = ((Math.max(...all.map((q) => q[b])) - Math.min(...all.map((q) => q[a]))) * scale) / 1000;
      out.push({ look: `You read "${z.text}" as a size of ${called(r)}, but by the rest of the drawing that room is roughly ${m.toFixed(1)} m that way, give or take a third. Read the writing again, digit by digit, and check which room and which direction it belongs to. Give what is really written, even if it does not fit.` });
    }
  }
  // A room given in words that no box is: a wall was missed, or a space misnamed.
  for (const [storey, name, place] of made?.unfound ?? [])
    out.push({ look: `The homeowner says there is a ${name} on the ${storey} floor${place && `, ${place}`}, and no box in your trace is it. Look there first: is a wall missing between it and the room you drew over it? A wall may be short, with a gap for the door in it. Or is it a space you have under another name? If the sketch really does not show it, leave it out.` });
  // A size given in words, at odds with the drawing: a wall may have been missed.
  for (const said of made?.unsure ?? []) {
    const far = /^The size ([\d.]+ m) you gave for the (.+) is far from how the sketch shows it/.exec(said);
    if (far)
      out.push({ look: `The homeowner says the ${far[2]} is ${far[1]}, and your box for it is nowhere near that. Look inside the box for a wall you missed: a pen line across it, also one with a gap or a door in it, means two rooms, not one. Or, if the box is too small, did you stop at a line that is only the leaf of an open door, and call the rest of the room another room? Follow each of its sides too. If the box is right as drawn, keep it.` });
  }
  // A size a little off, where another digit that looks like one of its own fits.
  for (const [read, near] of made?.reread ?? [])
    out.push({ look: `You read "${read}" as a size. "${near}" would fit the drawing better, and the two look alike. Read it again in the close-up, digit by digit, and give what is really written.` });
  return out;
}

// ------------------------------------------------ pictures for a second look

const TURN = { bottom: 0, right: 3, top: 2, left: 1 }; // quarter turns anticlockwise that put the front at the bottom
const COLOURS = [[255, 205, 60], [110, 200, 255], [255, 150, 170], [150, 230, 140], [200, 160, 255], [255, 175, 110], [120, 225, 215], [210, 210, 120]];

/** Each floor of the first trace cut out of the photo, front at the bottom and
 * enlarged, with the photo's own pixel numbers along its edges: once plain, once
 * with everything the trace holds coloured in. Needs a browser's canvas.
 * image: { media_type, data (base64) }. */
export async function floorPictures(image, trace, finds = [], edge = trace.front?.edge) {
  const photo = await open(image);
  const turn = TURN[edge] ?? 0;
  const out = [];
  for (const f of trace.floors ?? []) {
    const drawn = [...f.rooms.flatMap(boxes), ...(f.bays ?? []).map((b) => b.box)].filter(Boolean);
    if (!drawn.length) continue;
    let [x0, y0, x1, y1] = [0, 1].map((i) => Math.min(...drawn.map((b) => b[i]))).concat([2, 3].map((i) => Math.max(...drawn.map((b) => b[i]))));
    const m = Math.max(40, 0.14 * Math.max(x1 - x0, y1 - y0));
    x0 = Math.floor(Math.max(0, x0 - m)), y0 = Math.floor(Math.max(0, y0 - m));
    x1 = Math.floor(Math.min(photo.width, x1 + m)), y1 = Math.floor(Math.min(photo.height, y1 + m));
    if (x1 - x0 < 20 || y1 - y0 < 20) continue;
    const k = Math.min(4, 1480 / Math.max(x1 - x0, y1 - y0));
    const pad = 72, w = Math.round((x1 - x0) * k), h = Math.round((y1 - y0) * k), w0 = w + 2 * pad, h0 = h + 2 * pad;
    const c = document.createElement("canvas");
    [c.width, c.height] = turn % 2 ? [h0, w0] : [w0, h0];
    const g = c.getContext("2d");
    const at = (x, y) => {
      const u = pad + (x - x0) * k, v = pad + (y - y0) * k;
      return [[u, v], [v, w0 - u], [w0 - u, h0 - v], [h0 - v, u]][turn];
    };
    g.fillStyle = "#fff";
    g.fillRect(0, 0, c.width, c.height);
    g.save();
    g.setTransform(...[[1, 0, 0, 1, 0, 0], [0, -1, 1, 0, 0, w0], [-1, 0, 0, -1, w0, h0], [0, 1, -1, 0, h0, 0]][turn]);
    g.imageSmoothingQuality = "high";
    g.drawImage(photo, x0, y0, x1 - x0, y1 - y0, pad, pad, w, h);
    g.restore();
    // The rulers, drawn after turning so that their numbers read upright.
    g.fillStyle = g.strokeStyle = "rgb(200,0,0)";
    g.lineWidth = 2;
    g.font = "20px sans-serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    for (const [ax, lo, hi] of [["x", x0, x1], ["y", y0, y1]]) {
      for (let q = (Math.floor(lo / 50) + 1) * 50; q < hi; q += 50) {
        for (const [px, py] of ax === "x" ? [at(q, y0), at(q, y1)] : [at(x0, q), at(x1, q)]) {
          const level = (ax === "x") === (turn % 2 === 0);
          const s = (level ? py < c.height / 2 : px < c.width / 2) ? -1 : 1;
          g.beginPath();
          g.moveTo(px, py);
          g.lineTo(level ? px : px + s * 10, level ? py + s * 10 : py);
          g.stroke();
          g.fillText(`${ax}${q}`, level ? px : px + s * 34, level ? py + s * 24 : py);
        }
      }
    }
    out.push(jpeg(c));
    // The same picture with everything the trace holds coloured in.
    // On a layer of its own, where a later box replaces what is under it: the pen
    // stays as clear under two boxes as under one.
    const tags = [];
    const over = document.createElement("canvas");
    [over.width, over.height] = [c.width, c.height];
    const o = over.getContext("2d");
    const box = (b, rgb, alpha, line, tag, where, width, grow = 0) => {
      if (!b) return;
      const [p, q] = [at(b[0], b[1]), at(b[2], b[3])];
      const [l, t, r, u] = [Math.min(p[0], q[0]) - grow, Math.min(p[1], q[1]) - grow, Math.max(p[0], q[0]) + grow, Math.max(p[1], q[1]) + grow];
      o.clearRect(l, t, r - l, u - t);
      o.fillStyle = `rgba(${rgb},${alpha})`;
      o.fillRect(l, t, r - l, u - t);
      o.strokeStyle = `rgb(${line})`;
      o.lineWidth = width;
      o.strokeRect(l + width / 2, t + width / 2, r - l - width, u - t - width);
      if (tag) tags.push([where === "top" ? [(l + r) / 2, t - 13] : where === "foot" ? [l + 6, u - 14] : [(l + r) / 2, (t + u) / 2], tag, line, where === "foot" ? "left" : "center"]);
    };
    f.rooms.forEach((r, i) => {
      const rgb = COLOURS[i % COLOURS.length];
      boxes(r).forEach((b, j) => box(b, rgb, 0.27, rgb.map((v) => v >> 1), j ? r.id : `${r.id} ${r.name}`, "foot", 2));
    });
    for (const s of f.stairs ?? []) box(s.box, [255, 120, 0], 0.24, [200, 80, 0], `stairs: ${s.shape ?? ""}`, "mid", 5);
    for (const d of f.doors ?? []) box(d.box, [0, 160, 0], 0.2, [0, 130, 0], "", "", 5, 4);
    for (const b of f.bays ?? []) box(b.box, [0, 60, 255], 0.2, [0, 40, 220], `bay: ${b.shape ?? ""}`, "mid", 5);
    for (const b of f.windows ?? []) box(b.box, [0, 190, 220], 0.2, [0, 140, 170], "", "", 4, 3);
    for (const z of f.figures ?? []) box(z.box, [200, 0, 200], 0.16, [170, 0, 170], String(z.text), "top", 4, 8);
    for (const z of f.faint ?? []) box(z.box, [120, 120, 120], 0.24, [110, 110, 110], "faint", "mid", 3, 4);
    // Which way the stairs were taken to climb.
    for (const s of f.stairs ?? []) {
      const way = { left: [-1, 0], right: [1, 0], top: [0, -1], bottom: [0, 1] }[s.up_toward];
      if (!way || !s.box) continue;
      const [cx, cy, r] = [(s.box[0] + s.box[2]) / 2, (s.box[1] + s.box[3]) / 2, 0.42];
      const [dx, dy] = [way[0] * (s.box[2] - s.box[0]) * r, way[1] * (s.box[3] - s.box[1]) * r];
      const [a, b] = [at(cx - dx, cy - dy), at(cx + dx, cy + dy)], turned = Math.atan2(b[1] - a[1], b[0] - a[0]);
      o.strokeStyle = "rgb(200,80,0)";
      o.lineWidth = 6;
      o.beginPath();
      o.moveTo(...a);
      o.lineTo(...b);
      for (const e of [-0.5, 0.5]) { o.moveTo(...b); o.lineTo(b[0] - 26 * Math.cos(turned + e), b[1] - 26 * Math.sin(turned + e)); }
      o.stroke();
    }
    // The places where the pen and the trace do not agree.
    for (const q of finds.filter((q) => q.floor === f.floor && !["stairs", "bay"].includes(q.kind))) {
      const [a, b] = [at(q.box[0], q.box[1]), at(q.box[2], q.box[3])], grow = 20;
      const [l, t] = [Math.min(a[0], b[0]) - grow, Math.min(a[1], b[1]) - grow];
      o.strokeStyle = "rgb(230,0,0)";
      o.lineWidth = 6;
      o.setLineDash([16, 10]);
      o.strokeRect(l, t, Math.abs(a[0] - b[0]) + 2 * grow, Math.abs(a[1] - b[1]) + 2 * grow);
      o.setLineDash([]);
    }
    g.drawImage(over, 0, 0);
    g.font = "19px sans-serif";
    for (const [[px, py], tag, line, align] of tags) {
      const wide = g.measureText(tag).width, l = align === "left" ? px : px - wide / 2;
      g.fillStyle = "rgba(255,255,255,0.84)";
      g.fillRect(l - 3, py - 12, wide + 6, 24);
      g.fillStyle = `rgb(${line})`;
      g.textAlign = "left";
      g.fillText(tag, l, py);
    }
    out.push(jpeg(c));
  }
  return out;
}

const jpeg = (c) => ({ media_type: "image/jpeg", data: c.toDataURL("image/jpeg", 0.9).split(",")[1] });

const open = async (image) => createImageBitmap(await (await fetch(`data:${image.media_type};base64,${image.data}`)).blob());

/** What the pen on the photo and the trace do not agree on (web/ink.js). `gaps` is filled with
 * how wide the break in the wall at each door is. */
export async function penAgain(image, trace, gaps) {
  const photo = await open(image), c = document.createElement("canvas");
  [c.width, c.height] = [photo.width, photo.height];
  const g = c.getContext("2d", { willReadFrequently: true });
  g.drawImage(photo, 0, 0);
  const d = g.getImageData(0, 0, c.width, c.height).data, grey = new Uint8Array(c.width * c.height);
  for (let i = 0; i < grey.length; i++) grey[i] = (d[4 * i] * 299 + d[4 * i + 1] * 587 + d[4 * i + 2] * 114) / 1000;
  return inkAgain(strokes(grey, c.width, c.height), trace, gaps);
}

/** What the model is told with those pictures. problems: what the engine and
 * lookAgain found in the first trace. */
export function secondLook(problems) {
  return `Now take a second look. The program has cut out each floor, turned it so the front is at the bottom, and enlarged it. ${SECOND}${problems.length ? `\n\nThe program also turned your trace into a plan and found these problems. They usually mean a box is off or something drawn was missed; where the sketch really is drawn that way, keep it:\n\n${problems.map((p) => `- ${p}`).join("\n")}` : ""}\n\nReturn the whole trace again, corrected, keeping what was right.`;
}

const SECOND = `For each floor there is a plain picture and the same picture with everything in your trace coloured in (the marked picture): each room in its own colour with its name in the corner, doors in green, stairs in orange, bays in blue, windows in turquoise, written sizes in pink with your reading above them, faint lines in grey. The arrow on the stairs is the way you said the first steps climb. A red dashed box is a place where the pen on the paper and your trace do not agree: look hard at each on the plain picture. The red numbers along the edges are the pixel positions in the whole photo, so read any new box off them (x and y may have swapped places or run backwards, because the picture is turned). Your boxes stay in pixels of the whole photo, and "direction" and every edge name still mean the photo as it was sent, not the turned close-up.

First compare the marked picture with the plain one. Your trace is wrong wherever the pen and the colours disagree:

- Pen with no colour of its own on it is something you missed: stairs (also a round spiral) with no orange box, a shape sticking out of an outside wall with no blue box and no room, a size with no pink box, a whole room with no colour.
- A pen line running through one colour is a wall you missed: that colour is two rooms. (A much lighter, rubbed-out line is only faint.) A room with no name written in it is still a room.
- A colour that ends where there is no pen line, or two colours where the pen shows one room, is a room box that is wrong.
- A gap or arc in a wall with no green box is a door you missed. A green box on an unbroken wall is no door. A green box on a shape that bulges out of an unbroken outside wall is a bay, not a door.

Then go over the plain close-ups in this order, and write what you find under "Second look" at the end of \`notes\` before you change anything:

1. The front. Is the front really at the bottom of the close-up: the writing upright, the way in there? If it is turned wrongly, correct \`front\`.
2. Every scrap of writing, one by one, small and faint ones too, also where it is written over stairs, a door or a wall. For each: what it says, and whether it is a room's name, a floor's name or a size. A size is digits with m, cm, ' or ", or three to five digits alone. Each size goes in \`figures\`, with the room it stands inside. A size next to a side wall of the close-up measures front to back; a size along a wall at the bottom or top of the room measures side to side. Check each digit: 4 and 9, 1 and 7, 5 and 6 and S, 0 and 6 look alike. Then check it against the drawing: a room drawn twice as long as another measures about twice as much, and a house is mostly 5 to 10 metres wide. If a digit is still doubtful, take the reading that fits the drawing.
3. The outside walls, all the way round. A small box, slanted or round shape sticking out of a room's outside wall is a bay (\`bays\`). Its shape: \`square\` has corners at right angles to the wall; \`angled\` has straight sides that slant in to a flat front; \`curved\` is one round line with no straight front. A small room sticking out round the front door is a porch: a room of its own, named porch, with its own door outside and the front door behind it.
4. Every wall between rooms, and every outside wall, end to end: is each gap or arc in it in \`doors\`, joining the right two rooms, and is there any door in \`doors\` with no gap or arc there? A wall with no gap has no door.
5. The stairs: one straight run of treads, a turn with a landing, or a turn with slanted treads; which end is the bottom. Stairs that turn start at the end away from the turn: the first steps climb towards the plain square or the fan of slanted treads.
6. The room names (Lnge or L/R is a lounge, Lndg a landing; a landing is only ever upstairs), and any corner where a room is really L-shaped.`;
