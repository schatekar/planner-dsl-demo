// Holds the pen on the paper against the model's trace, pixel by pixel: a wall
// drawn but not traced, a traced wall with no pen under it, a gap with no door,
// a door where the wall runs on, pen outside the house. No model: what does not
// agree is pointed out to it for a second look.

/** The pen strokes in a photo. grey: one byte a pixel. For each pixel, how long
 * the stroke through it runs across and up the page (0: paper). */
export function strokes(grey, w, h) {
  // Darker than the paper round it (a shadow or a lined page is not pen).
  const sum = new Float64Array((w + 1) * (h + 1));
  for (let y = 0; y < h; y++) for (let x = 0, row = 0; x < w; x++) {
    row += grey[y * w + x];
    sum[(y + 1) * (w + 1) + x + 1] = sum[y * (w + 1) + x + 1] + row;
  }
  const R = 14, dark = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const [l, t, r, b] = [Math.max(0, x - R), Math.max(0, y - R), Math.min(w, x + R + 1), Math.min(h, y + R + 1)];
    const mean = (sum[b * (w + 1) + r] - sum[t * (w + 1) + r] - sum[b * (w + 1) + l] + sum[t * (w + 1) + l]) / ((r - l) * (b - t));
    dark[y * w + x] = Math.max(0, Math.min(255, mean - grey[y * w + x]));
  }
  // How dark this pen is: the strongest hundredth of the page. Half of that is pen.
  const count = new Uint32Array(256);
  for (const d of dark) count[d]++;
  let left = (w * h) / 100, top = 255;
  while (top > 1 && (left -= count[top]) > 0) top--;
  const pen = Math.max(14, top * 0.4);
  const along = (n, m, at) => {
    // The longest wobbly line through each pixel: one step on, at most one aside, over breaks of 2.
    const go = (from, to, step) => {
      const len = new Uint16Array(w * h);
      for (let i = from; i !== to; i += step) for (let j = 0; j < m; j++) {
        if (dark[at(i, j)] < pen) continue;
        let best = 0;
        for (let back = 1; back <= 3 && !best; back++) {
          const p = i - back * step;
          if (p < 0 || p >= n) break;
          for (let s = -1; s <= 1; s++) if (j + s >= 0 && j + s < m) best = Math.max(best, len[at(p, j + s)] && len[at(p, j + s)] + back);
        }
        len[at(i, j)] = best || 1;
      }
      return len;
    };
    const a = go(0, n, 1), b = go(n - 1, -1, -1);
    for (let k = 0; k < a.length; k++) if (a[k]) a[k] += b[k] - 1;
    return a;
  };
  // Strokes that touch (over breaks of 2) make one shape: how big each is tells a
  // wall from a letter, and the edge of the paper from both.
  const shape = new Int32Array(w * h).fill(-1), sizes = [], todo = new Int32Array(w * h);
  for (let k = 0; k < shape.length; k++) {
    if (dark[k] < pen || shape[k] >= 0) continue;
    const id = sizes.length, box = [w, h, 0, 0];
    let n = 0;
    shape[k] = id; todo[n++] = k;
    while (n) {
      const q = todo[--n], x = q % w, y = (q - x) / w;
      if (x < box[0]) box[0] = x; if (y < box[1]) box[1] = y; if (x > box[2]) box[2] = x; if (y > box[3]) box[3] = y;
      for (let v = Math.max(0, y - 2); v <= Math.min(h - 1, y + 2); v++) for (let u = Math.max(0, x - 2); u <= Math.min(w - 1, x + 2); u++) {
        const p = v * w + u;
        if (shape[p] < 0 && dark[p] >= pen) { shape[p] = id; todo[n++] = p; }
      }
    }
    sizes.push(box);
  }
  return { w, h, dark, shape, sizes, across: along(w, h, (i, j) => j * w + i), up: along(h, w, (i, j) => i * w + j) };
}

const RUN = 14; // pixels: shorter strokes are letters and door leaves

/** Which way the door in a gap is drawn open: a leaf standing on one end of the gap, and
 * the arc from its tip to the other end; for a pair, one of each at both ends.
 * { side: -1 | 1 (towards the lower or the higher pixels), leaves, hinge: -1 | 1 | 0 (a
 * pair), fit: 0 to 1 }: the best fit on either side. */
export function swing(ink, { axis, at, g0, g1 }) {
  const wide = g1 - g0, near = Math.max(2, Math.round(wide * 0.05));
  const inked = (along, across) => {
    const [x, y] = (axis ? [across, along] : [along, across]).map(Math.round);
    for (let v = y - near; v <= y + near; v++) for (let u = x - near; u <= x + near; u++) {
      if (u >= 0 && v >= 0 && u < ink.w && v < ink.h && ink.shape[v * ink.w + u] >= 0) return 1;
    }
    return 0;
  };
  const part = (n, hit) => { let k = 0; for (let i = 0; i < n; i++) k += hit((i + 0.5) / n); return k / n; };
  // One leaf hinged at `h`, `long`, opening towards `to` along the wall and `side` across it.
  const leaf = (h, long, to, side) => {
    let best = 0;
    // (The leaf's own pen can make its gap measure less than the door is wide.)
    for (const grow of [0.85, 0.92, 1, 1.08, 1.16, 1.24, 1.32]) for (const off of [-0.24, -0.16, -0.08, 0, 0.08]) {
      const l = long * grow, o = h + to * off * long;
      // (Not its first and last bit, where the walls and the gap's other end are.)
      const arc = part(14, (t) => { const a = (0.12 + 0.8 * t) * Math.PI / 2; return inked(o + to * l * Math.cos(a), at + side * l * Math.sin(a)); });
      if (arc <= best) continue;
      best = Math.max(best, Math.min(arc, part(10, (t) => inked(o, at + side * l * (0.2 + 0.7 * t)))));
    }
    return best;
  };
  let best = null;
  for (const side of [-1, 1]) {
    const [low, high] = [leaf(g0, wide, 1, side), leaf(g1, wide, -1, side)];
    const two = Math.min(leaf(g0, wide / 2, 1, side), leaf(g1, wide / 2, -1, side));
    for (const [fit, hinge, leaves] of [[low, -1, 1], [high, 1, 1], [two, 0, 2]]) if (fit > (best?.fit ?? 0)) best = { side, leaves, hinge, fit };
  }
  return best;
}

/** ink: from strokes(); trace: the model's. Each thing that does not agree:
 * { kind, floor, room, look (a sentence for the model), ask (one for the
 * homeowner, should it stay so), box }. `gaps`, when given, is filled with the break in the
 * wall at each door: { floor, door, wide, box, fit, into, hinge }: how wide it is and where, how well a door
 * drawn open fits it (0: none is), the room that one opens into (or "outside"; null if
 * that is neither of its two), and the page's edge its hinge is towards. */
export function inkAgain(ink, trace, gaps = []) {
  const out = [];
  for (const f of trace.floors || []) {
    const rooms = f.rooms || [];
    const rects = rooms.flatMap((r) => [r.box, ...(r.more || [])].map((b) => ({ r, b })));
    if (!rects.length) continue;
    const name = (r) => (r.label ? `"${r.label}"` : `the ${r.name.replace(/-/g, " ")} (no name written in it)`);
    const on = trace.floors.length > 1 ? ` on the ${f.floor} floor` : "";
    const size = Math.max(...[0, 1].map((i) => Math.max(...rects.map(({ b }) => b[i + 2])) - Math.min(...rects.map(({ b }) => b[i]))));
    const tol = Math.max(7, size * 0.018);
    const list = (k) => f[k] || [];
    const holes = [...list("doors"), ...list("windows"), ...list("stairs"), ...list("figures"), ...list("faint"), ...list("bays")].map((x) => x.box);
    const within = (b, x, y, g = 0) => x >= b[0] - g && x <= b[2] + g && y >= b[1] - g && y <= b[3] + g;
    const px = (n) => Math.round(n);
    // Part of the drawing: joined to this floor's walls, as a word never is.
    const drawn = ink.sizes.map((q) => Math.max(q[2] - q[0], q[3] - q[1]) > size * 0.12 && Math.max(q[2] - q[0], q[3] - q[1]) < size * 1.6
      && rects.some(({ b }) => [[0, 1], [2, 3]].some(([x, y]) => (q[0] <= b[x] + tol && q[2] >= b[x] - tol && q[1] <= b[3] && q[3] >= b[1]) || (q[1] <= b[y] + tol && q[3] >= b[y] - tol && q[0] <= b[2] && q[2] >= b[0]))));
    // Pen along a line at `at` from `from` to `to`; axis 0: across the page.
    let solid = 0; // how dark a wall's pen is at the least, once known: a ruled page's lines are not
    const pen = (axis, at, from, to, g, dark = 0, piece = Infinity) => {
      const map = axis ? ink.up : ink.across, hit = [];
      for (let i = px(from); i <= px(to); i++) {
        let ok = false;
        for (let j = px(at - g); j <= px(at + g) && !ok; j++) {
          const [x, y] = axis ? [j, i] : [i, j];
          ok = x >= 0 && y >= 0 && x < ink.w && y < ink.h && map[y * ink.w + x] >= RUN && ink.dark[y * ink.w + x] >= dark && (drawn[ink.shape[y * ink.w + x]] || map[y * ink.w + x] >= piece);
        }
        hit.push(ok);
      }
      return hit;
    };

    // How dark the pen is along a line: the middle of its darkest pixels across.
    const strength = (axis, at, from, to) => {
      const all = [];
      for (let i = px(from); i <= px(to); i++) {
        let most = 0;
        for (let j = px(at - tol); j <= px(at + tol); j++) {
          const [x, y] = axis ? [j, i] : [i, j];
          if (x >= 0 && y >= 0 && x < ink.w && y < ink.h && (axis ? ink.up : ink.across)[y * ink.w + x] >= RUN) most = Math.max(most, ink.dark[y * ink.w + x]);
        }
        if (most) all.push(most);
      }
      return all.length > 20 ? all.sort((x, y) => x - y)[all.length >> 1] : 0;
    };
    const walls = rects.flatMap(({ b }) => [[0, 1], [0, 3], [1, 0], [1, 2]].map(([axis, i]) => strength(axis, b[i], b[axis] + 4, b[axis + 2] - 4))).filter(Boolean).sort((x, y) => x - y);
    const usual = walls[walls.length >> 1] || 0;
    solid = usual * 0.55;
    const faint = (axis, at, from, to) => { const s = strength(axis, at, from, to); return s > 0 && s < usual * 0.62; };

    const found = out.length;
    // Pen lines through the middle of a room.
    for (const { r, b } of rects) for (const axis of [0, 1]) {
      const [a0, a1, c0, c1] = axis ? [b[1], b[3], b[0], b[2]] : [b[0], b[2], b[1], b[3]];
      const span = a1 - a0, inset = tol * 1.6;
      let best = null;
      for (let c = c0 + inset; c <= c1 - inset; c += 2) {
        // Not where another box of the same room begins.
        if (rects.some((q) => q.r === r && q.b !== b && Math.abs(q.b[axis ? 0 : 1] - c) < tol * 1.6 || q.r === r && q.b !== b && Math.abs(q.b[axis ? 2 : 3] - c) < tol * 1.6)) continue;
        const line = pen(axis, c, a0 + 2, a1 - 2, 3);
        const hits = line.map((ok, i) => {
          const [x, y] = axis ? [c, a0 + 2 + i] : [a0 + 2 + i, c];
          return ok && !holes.some((q) => within(q, x, y, 4));
        });
        // A wall stands out from the walls on both sides; a door's leaf from one.
        const end = Math.max(12, span * 0.2), few = Math.min(12, end * 0.4);
        const ends = Math.min(line.slice(0, end).filter(Boolean).length, line.slice(-end).filter(Boolean).length);
        const hit = ends < few ? 0 : hits.filter(Boolean).length;
        if (hit / span > (best?.part ?? 0.4) && hit >= 30) best = { part: hit / span, c };
      }
      // Only a side of the box a little off its wall: not a line of its own.
      const off = best && [c0, c1].some((e) => Math.abs(e - best.c) < tol * 3 && pen(axis, e, a0, a1, tol).filter(Boolean).length < span * 0.4);
      if (best && !off) {
        const line = axis ? [best.c, a0, best.c, a1] : [a0, best.c, a1, best.c];
        out.push({ kind: "line", floor: f.floor, room: r.id, box: line.map(px), part: best.part, look: `A pen line runs through ${name(r)}${on}, ${axis ? `up the page at about x ${px(best.c)}` : `across the page at about y ${px(best.c)}`}. If it is a wall, there is a room on each side of it (a gap in it is the door between them).`, ask: `There is a line on the sketch through ${name(r)}${on}. Is it a wall?` });
      }
    }

    // A pen line between two boxes given to one room: they are two.
    rects.forEach(({ r, b }, m) => rects.slice(m + 1).forEach(({ r: r2, b: b2 }) => {
      if (r2 !== r) return;
      for (const axis of [0, 1]) for (const [p, q] of [[b, b2], [b2, b]]) {
        const [end, start] = [p[axis ? 2 : 3], q[axis ? 0 : 1]];
        const [lo, hi] = [Math.max(p[axis], q[axis]) + 3, Math.min(p[axis + 2], q[axis + 2]) - 3];
        if (Math.abs(end - start) > tol * 1.5 || hi - lo < 25) continue;
        const at = (end + start) / 2, line = pen(axis, at, lo, hi, tol);
        const part = line.filter(Boolean).length / line.length;
        // Or an opening no wider than a door, with wall on both sides of it.
        const door = hi - lo < size * 0.13 && part > 0.2 && line.slice(0, 10).some(Boolean) && line.slice(-10).some(Boolean);
        if (part < 0.45 && !door || faint(axis, at, lo, hi)) continue;
        const [x, y] = axis ? [`x ${px(at)}`, `y ${px(lo)} to ${px(hi)}`] : [`y ${px(at)}`, `x ${px(lo)} to ${px(hi)}`];
        out.push({ kind: "joined", floor: f.floor, room: r.id, box: (axis ? [at, lo, at, hi] : [lo, at, hi, at]).map(px), part, look: `You gave ${name(r)}${on} two boxes, but a pen line runs between them (${x}, ${y}). A room is not cut by a wall: if the line is a wall, the space beyond it is another room, with its own box and doors, even if no name is written in it.`, ask: `Is there a wall across ${name(r)}${on}?` });
      }
    }));

    // Each side of each room: pen under it, its gaps, and its doors.
    const longs = list("doors").map((d) => Math.max(d.box[2] - d.box[0], d.box[3] - d.box[1])).sort((a, c) => a - c), leafs = longs[longs.length >> 1] ?? Infinity;
    for (const { r, b } of rects) for (const [axis, i] of [[0, 1], [0, 3], [1, 0], [1, 2]]) {
      const at = b[i], from = b[axis], to = b[axis + 2];
      const side = (x) => (axis ? [at, x] : [x, at]);
      const own = (x) => rects.some((q) => q.r === r && q.b !== b && within(q.b, ...side(x), tol));
      const near = pen(axis, at, from, to, tol), dark = pen(axis, at, from, to, tol, solid), wide = pen(axis, at, from, to, tol * 2.5);
      const hit = near.map((ok, k) => ok || wide[k]);
      const free = hit.map((_, k) => !own(from + k));
      // (Most of the way from one room to the next, and far wider than the other doors, is no
      // door: it says nothing of a wall.)
      const taken = (d) => { const long = d.box[axis + 2] - d.box[axis]; return long > (to - from) * 0.6 && long > leafs * 2; };
      const door = hit.map((_, k) => [...list("doors").filter((d) => [d.from, d.to].includes("outside") || !taken(d)), ...list("windows"), ...list("bays")].some((d) => within(d.box, ...side(from + k), tol)));
      const n = free.filter(Boolean).length;
      if (n < 25) continue;
      const bare = free.filter((ok, k) => ok && !hit[k] && !door[k]).length;
      const thin = free.filter((ok, k) => ok && !dark[k] && (near[k] || !wide[k]) && !door[k] && k > tol && k < free.length - tol).length;
      const where = axis ? `x ${px(at)}, from y ${px(from)} to ${px(to)}` : `y ${px(at)}, from x ${px(from)} to ${px(to)}`;
      const edge = { 1: "top", 3: "bottom", 0: "left", 2: "right" }[i];
      // A line fainter than the rest was rubbed out, or is a fold: no wall.
      if (free.every(Boolean) && faint(axis, at, from + 4, to - 4)) {
        out.push({ kind: "faint", floor: f.floor, room: r.id, box: (axis ? [at, from, at, to] : [from, at, to, at]).map(px), part: 1, look: `The line under the ${edge} side of ${name(r)}${on} (${where}) is much fainter than the walls. A faint line is not a wall: put it in \`faint\`, and trace the space on both sides of it as one room up to the dark lines.`, ask: `There is a faint line beside ${name(r)}${on}. Is it a wall?` });
        continue;
      }
      // What a door's box covers says nothing of the wall: the rest of the side does.
      const inner = (k) => k > tol && k < free.length - tol; // the walls it meets have pen of their own
      const rest = free.filter((ok, k) => ok && !door[k] && inner(k)).length;
      // One break with wall on both sides of it is an opening, however much of a short wall it takes.
      // (A box drawn a little past the corner, on a photo that leans, is not one.)
      const [lo, hi] = [hit.indexOf(true), hit.lastIndexOf(true)], line = hit.slice(Math.max(lo, 0), hi + 1);
      const [first, last] = [line.indexOf(false), line.lastIndexOf(false)];
      const broken = free.every(Boolean) && lo <= tol * 2 && hit.length - 1 - hi <= tol * 2 && first > tol * 1.5 && line.length - 1 - last > tol * 1.5 && last - first < size * 0.3 && !line.slice(first, last).some(Boolean);
      if (!broken && bare / n > 0.5 || rest >= 12 && thin / rest > 0.8 && thin / n > 0.15) {
        out.push({ kind: "bare", floor: f.floor, room: r.id, box: (axis ? [at, from, at, to] : [from, at, to, at]).map(px), part: bare / n, look: `There is no pen line under the ${edge} side of ${name(r)}${on} (${where}). Is a wall really drawn there? If not, the room goes on to the next drawn wall, or is not a room of its own.`, ask: `No line could be made out on one side of ${name(r)}${on}. Is there a wall there?` });
        continue;
      }
      // A break in the pen as wide as a door. What is left over of a break that a door is
      // traced on is that door's own gap, not one more: a door between the same two rooms,
      // not one in the next wall, whose box may touch this one at the corner.
      const beyond = (x) => { const [p, q] = axis ? [at + (i < 2 ? -3 : 3) * tol, x] : [x, at + (i < 2 ? -3 : 3) * tol]; return rects.find((o) => o.r !== r && within(o.b, p, q))?.r.id ?? "outside"; };
      const traced = (k) => k >= 0 && k < hit.length && !hit[k] && list("doors").some((d) => within(d.box, ...side(from + k), tol) && [d.from, d.to].includes(r.id) && [d.from, d.to].includes(beyond(from + k)));
      let start = -1;
      const least = Math.max(16, size * 0.035);
      for (let k = 0; k <= hit.length; k++) {
        const open = k < hit.length && free[k] && !hit[k] && !door[k];
        if (open && start < 0) start = k;
        if (!open && start >= 0) {
          // Not at the very end of the side: corners do not always meet.
          if (k - start >= least && start > 3 && k < hit.length - 3 && !(k - start < size * 0.13 && (traced(start - 1) || traced(k)))) out.push({ kind: "gap", floor: f.floor, room: r.id, box: (axis ? [at, from + start, at, from + k] : [from + start, at, from + k, at]).map(px), part: k - start, look: `The pen line on the ${edge} side of ${name(r)}${on} has a gap at about ${axis ? `x ${px(at)}, y ${px(from + start)} to ${px(from + k)}` : `x ${px(from + start)} to ${px(from + k)}, y ${px(at)}`}, and your trace has no door there. A gap is a door, with or without an arc; or else no wall is drawn there, and the rooms are really one or end elsewhere.`, ask: `There is a gap in a wall of ${name(r)}${on}. Is it a door?` });
          start = -1;
        }
      }
    }

    // On stairs that turn, the first flight climbs towards the turn: the end where the
    // level treads stop (a plain square, or a fan).
    for (const st of list("stairs")) {
      if (!["half-landing", "quarter-landing", "winders"].includes(st.shape) || st.up_toward === "unknown") continue;
      const [x0, y0, x1, y1] = st.box, axis = ["left", "right"].includes(st.up_toward) ? 0 : 1;
      const [a0, a1, c0, c1] = axis ? [y0, y1, x0, x1] : [x0, x1, y0, y1];
      const treads = (from, to) => {
        let n = 0, was = true;
        for (let a = px(from); a <= to; a++) {
          let hit = 0;
          for (let c = px(c0) + 3; c <= c1 - 3; c++) {
            const [x, y] = axis ? [c, a] : [a, c];
            if (x >= 0 && y >= 0 && x < ink.w && y < ink.h && (axis ? ink.across : ink.up)[y * ink.w + x] >= Math.min(RUN, (c1 - c0) * 0.3)) hit++;
          }
          const is = hit > (c1 - c0) * 0.3;
          if (is && !was) n++;
          was = is;
        }
        return n;
      };
      const third = (a1 - a0) / 3, low = treads(a0 + 3, a0 + third), high = treads(a1 - third, a1 - 3);
      const ends = axis ? ["top", "bottom"] : ["left", "right"];
      // Two flights side by side with treads at both ends: the landing they share lies
      // beyond one of them, closed in by the pen on its far edge and both its sides.
      if (st.shape === "half-landing" && low > 1 && high > 1) {
        const share = (hit) => hit.filter(Boolean).length / Math.max(1, hit.length), wide = c1 - c0;
        const beyond = (end, way) => {
          for (let out = wide * 0.25; out <= wide * 0.9; out++) {
            const far = end + way * out;
            if (share(pen(1 - axis, far, c0 + 6, c1 - 6, 5)) < 0.8) continue;
            const [lo, hi] = [Math.min(end, far) + 6, Math.max(end, far) - 6];
            return [c0, c1].every((c) => share(pen(axis, c, lo, hi, wide * 0.1)) > 0.7) ? far : null;
          }
          return null;
        };
        const found = [beyond(a0, -1), beyond(a1, 1)];
        if ((found[0] === null) !== (found[1] === null)) {
          const first = found[0] !== null, up = ends[first ? 0 : 1];
          const [b0, b1] = first ? [found[0], a1] : [a0, found[1]];
          const box = (axis ? [x0, b0, x1, b1] : [b0, y0, b1, y1]).map(px);
          // Nothing drawn on the rest of that line: the room goes on past the stairs.
          const own = f.rooms.find((r) => r.id === st.room)?.box, far = first ? b0 : b1;
          const rest = own ? [[own[1 - axis] + 8, c0 - 6], [c1 + 6, own[3 - axis] - 8]].filter(([p, q]) => q - p > 15) : [];
          const open = rest.length > 0 && rest.every(([p, q]) => share(pen(1 - axis, far, p, q, 8)) < 0.3);
          out.push({ kind: "stairs", floor: f.floor, room: st.room, stair: list("stairs").indexOf(st), up, open, box, part: 1, look: `The two flights of the stairs${on} meet on the plain landing at their ${up} end (as the photo lies), which your box leaves out: the stairs are x ${box[0]} to ${box[2]}, y ${box[1]} to ${box[3]}. The landing's far edge is part of the stairs, not a wall of a room, and the first steps climb towards the ${up}.`, ask: `Which way do the stairs${on} go up?` });
          continue;
        }
      }
      const turn = low < high ? ends[0] : high < low ? ends[1] : null;
      if (turn && turn !== st.up_toward) out.push({ kind: "stairs", floor: f.floor, room: st.room, box: st.box.map(px), part: Math.abs(low - high), look: `The stairs${on} turn at their ${turn} end (as the photo lies), so the first steps climb towards the ${turn}, not the ${st.up_toward}. Look for the plain end of the arrow, or the word "up": that is the bottom step.`, ask: `Which way do the stairs${on} go up?` });
    }

    // A door's leaf: a stroke standing on the wall at `at`, most of the way across its box.
    const leaf = (b, axis, at) => {
      const [lo, hi, c0, c1] = [b[axis], b[axis + 2], b[1 - axis], b[3 - axis]], deep = Math.max(c1 - at, at - c0);
      if (deep < (hi - lo) * 0.6) return false;
      const map = axis ? ink.across : ink.up, into = c1 - at > at - c0 ? 1 : -1;
      for (let i = px(lo) - 3; i <= hi + 3; i++) {
        const [x, y] = axis ? [px(at + into * deep / 2), i] : [i, px(at + into * deep / 2)];
        if (x >= 0 && y >= 0 && x < ink.w && y < ink.h && map[y * ink.w + x] >= deep * 0.6 && map[y * ink.w + x] < deep * 1.8) return true;
      }
      return false;
    };
    // A door is a gap: where the pen runs on along the wall, there is none. (Writing
    // over the gap can look like that: a door drawn with its leaf is one.)
    const doorBoxes = list("doors").map((d) => d.box);
    for (const [n, d] of list("doors").entries()) {
      const b = d.box, ids = [d.from, d.to];
      const sides = [];
      let least = null, its = null, bare = 0; // how much of its box has no wall under it, at most
      for (const { r, b: q } of rects) for (const [axis, i0] of [[0, 1], [0, 3], [1, 0], [1, 2]]) {
        if (!ids.includes(r.id)) continue;
        const at = q[i0], [lo, hi] = [Math.max(b[axis], q[axis]), Math.min(b[axis + 2], q[axis + 2])];
        const [c0, c1] = [b[1 - axis], b[3 - axis]];
        if (at < c0 - tol || at > c1 + tol || hi - lo < (b[axis + 2] - b[axis]) * 0.7 || hi - lo < 14) continue;
        let gap = 0, run = 0, own = 0;
        // The box may sit a little beside its gap: look a door's width further along too.
        const more = (hi - lo) * 0.8, from = Math.max(q[axis] + tol, lo - more), few = Math.min(10, (hi - lo) * 0.25);
        const ends = []; // of each gap: where, and how long
        for (const [i, ok] of [...pen(axis, at, from, Math.min(q[axis + 2] - tol, hi + more), tol * 0.8), true].entries()) {
          if (ok && run >= few) ends.push([from + i - run, from + i]);
          run = ok ? 0 : run + 1; gap = Math.max(gap, run);
        }
        for (const [g0, g1] of ends) {
          const part = Math.min(hi, g1) - Math.max(lo, g0);
          own = Math.max(own, part);
        }
        bare = Math.max(bare, own / (hi - lo));
        // Its own gap: most of it in the door's box, with wall on both sides. A piece of
        // wall that joins no other is the end of it too, if longer than writing and not
        // in the doorway's middle, where the door itself is drawn.
        const look = (past) => {
          let start = null;
          // (Further along: its box may stand in half of a pair's.)
          const reach = (hi - lo) * 1.3, low = past ? lo - reach : Math.max(q[axis] + tol, lo - reach);
          const end = past ? hi + reach : Math.min(q[axis + 2] - tol, hi + reach), joined = pen(axis, at, low, end, tol * 0.8);
          const middle = (i) => low + i > lo + (hi - lo) * 0.25 && low + i < hi - (hi - lo) * 0.25;
          const wall = pen(axis, at, low, end, tol * 0.8, 0, Math.max(24, size * 0.035)).map((any, i) => (middle(i) ? joined[i] : any));
          // The point where a pair's leaves meet can touch the wall's line: too short for wall.
          for (let i = 0, j; i < wall.length; i = j) {
            for (j = i + 1; j < wall.length && wall[j] === wall[i];) j++;
            if (wall[i] && j - i < tol * 1.5 && middle(i) && middle(j - 1)) wall.fill(false, i, j);
          }
          for (const [i, ok] of wall.entries()) {
            if (!ok) { start ??= i; continue; }
            if (start > 2) {
              const [g0, g1] = [low + start, low + i], part = Math.min(hi, g1) - Math.max(lo, g0);
              // On the wall between its two rooms, where there is one, not the next wall along.
              const over = at + (i0 < 2 ? -3 : 3) * tol, mid = (g0 + g1) / 2;
              const beyond = rects.find((o) => o.r !== r && within(o.b, ...(axis ? [over, mid] : [mid, over])))?.r.id ?? "outside";
              const own = beyond !== r.id && ids.includes(beyond);
              // (Or its box stands in a wider one: a pair of doors traced as one.)
              const fits = part > (g1 - g0) * 0.6 || part > (hi - lo) * 0.8 && g1 - g0 < size * 0.3;
              // A speck between two strokes is no gap.
              if (fits && g1 - g0 >= Math.max(12, (hi - lo) * 0.25) && (own && !its?.own || own === !!its?.own && part > (its?.part ?? 0))) its = { part, wide: g1 - g0, axis, at, g0, g1, own };
            }
            start = null;
          }
        };
        look(false);
        sides.push(look);
        // No gap of its own, and each one beside it is another door's: one door traced twice.
        const taken = ([g0, g1]) => doorBoxes.some((o, k) => k !== n && at > o[1 - axis] - tol && at < o[3 - axis] + tol && Math.min(g1, o[axis + 2]) - Math.max(g0, o[axis]) > (Math.min(g1, hi + more) - g0) * 0.5);
        const twice = ends.length > 0 && own < few && ends.every(taken);
        if (least === null || gap > least.gap) least = { ...least, gap, wide: hi - lo, twice };
        if (leaf(b, axis, at)) least.leaf = true;
      }
      // A gap that takes all of its room's side ends at the wall past it.
      if (!its) for (const look of sides) look(true);
      // Its box is beside the wall's only gap: that gap is where it is.
      if (!its && bare < 0.35) {
        const free = [];
        for (const { r, b: q } of rects) for (const [axis, i0] of [[0, 1], [0, 3], [1, 0], [1, 2]]) {
          if (!ids.includes(r.id)) continue;
          const at = q[i0], past = at + (i0 < 2 ? -3 : 3) * tol, from = q[axis] + tol;
          let start = null;
          for (const [i, ok] of pen(axis, at, from, q[axis + 2] - tol, tol * 0.8, 0, Math.max(24, size * 0.035)).entries()) {
            if (!ok) { start ??= i; continue; }
            const [g0, g1] = [from + start, from + i], mid = (g0 + g1) / 2;
            if (start > 2 && g1 - g0 >= Math.max(16, size * 0.035) && g1 - g0 < size * 0.3) {
              const beyond = rects.find((o) => o.r !== r && within(o.b, ...(axis ? [past, mid] : [mid, past])))?.r.id ?? "outside";
              const others = [...doorBoxes.filter((_, k) => k !== n), ...list("windows").map((w) => w.box), ...list("bays").map((w) => w.box)];
              const taken = others.some((o) => within(o, ...(axis ? [at, mid] : [mid, at]), tol));
              const again = free.some((o) => o.axis === axis && Math.abs(o.at - at) < tol * 2 && Math.abs((o.g0 + o.g1) / 2 - mid) < tol * 2);
              if (beyond !== r.id && ids.includes(beyond) && !taken && !again) free.push({ wide: g1 - g0, axis, at, g0, g1, moved: true });
            }
            start = null;
          }
        }
        if (free.length === 1) its = free[0];
      }
      if (its) {
        const open = swing(ink, its), across = open && its.at + open.side * tol * 2, middle = (its.g0 + its.g1) / 2;
        const room = open && (rects.find(({ b: q }) => within(q, ...(its.axis ? [across, middle] : [middle, across])))?.r.id ?? "outside");
        gaps.push({
          floor: f.floor, door: n, wide: px(its.wide), fit: open?.fit ?? 0, leaves: open?.leaves ?? 0, into: ids.includes(room) ? room : null,
          // Along the wall the gap says where it is; across it, its box, unless that was elsewhere.
          box: b.map((v, i) => px(i % 2 === its.axis ? (i < 2 ? its.g0 : its.g1) : its.moved ? its.at + (i < 2 ? -0.5 : 0.5) * its.wide : v)),
          hinge: open?.hinge ? (its.axis ? ["top", "bottom"] : ["left", "right"])[open.hinge > 0 ? 1 : 0] : "unknown",
        });
      }
      const between = ids.map((i) => (i === "outside" ? "outside" : name(rooms.find((r) => r.id === i) ?? { name: i }))).join(" and ");
      if (least && !least.leaf && least.twice) out.push({ kind: "twice", floor: f.floor, room: ids.find((i) => i !== "outside"), door: n, box: b.map(px), part: least.gap, look: `You traced a door${on} at x ${px(b[0])} to ${px(b[2])}, y ${px(b[1])} to ${px(b[3])}, but the wall is unbroken there, and the gap beside it is one you traced as a door already. Take this one out.`, ask: `Is there a second door${on} between ${between}?` });
      else if (least && !least.leaf && least.gap < Math.min(10, least.wide * 0.25)) out.push({ kind: "door", floor: f.floor, room: ids.find((i) => i !== "outside"), box: b.map(px), part: least.gap, look: `You traced a door${on} at x ${px(b[0])} to ${px(b[2])}, y ${px(b[1])} to ${px(b[3])}, but the pen runs on along the wall there with no gap. A shape on the outside of an unbroken wall is a bay. If the gap is a little further along, move the box.`, ask: `Is there really a door${on} between ${between}?` });
    }

    // The door whose leaf or leaves stand where a window was traced, or null.
    const shutDoor = (win) => {
      for (const { r, b: q } of rects) for (const [axis, i] of [[0, 1], [0, 3], [1, 0], [1, 2]]) {
        if (r.id !== win.room) continue;
        const b = win.box, at = q[i], [g0, g1] = [b[axis], b[axis + 2]], out = at + (i < 2 ? -3 : 3) * tol;
        if (b[1 - axis] > at + tol * 2 || b[3 - axis] < at - tol * 2 || g1 - g0 < 16 || rects.some((o) => within(o.b, ...(axis ? [out, (g0 + g1) / 2] : [(g0 + g1) / 2, out])))) continue;
        const open = swing(ink, { axis, at, g0, g1 });
        if (!open || open.fit < 0.7) continue;
        const hinge = open.hinge ? (axis ? ["top", "bottom"] : ["left", "right"])[open.hinge > 0 ? 1 : 0] : "unknown";
        return { from: "outside", to: r.id, into: open.side > 0 === i < 2 ? r.id : "outside", leaves: open.leaves, hinge, box: b.map(px) };
      }
      return null;
    };
    // A window lies in its wall. One that stands out from the house is a bay.
    for (const win of list("windows")) {
      const b = win.box, deep = Math.min(b[2] - b[0], b[3] - b[1]);
      const c = [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2];
      const at = `What you traced as a window${on} at x ${px(b[0])} to ${px(b[2])}, y ${px(b[1])} to ${px(b[3])}`;
      if (deep <= tol * 2.2) continue;
      if (!rects.some((q) => within(q.b, ...c))) out.push({ kind: "bay", floor: f.floor, room: win.room, box: b.map(px), part: deep, look: `${at} stands out from the wall. If the pen goes round it outside the wall, it is a bay, not a window.`, ask: `Is there a bay window${on}, or a flat one?` });
      else out.push({ kind: "bay", floor: f.floor, room: win.room, window: list("windows").indexOf(win), door: shutDoor(win), box: b.map(px), part: deep, look: `${at} reaches into the room, as a window never does. A gap with arcs is a door, two arcs a pair of doors.`, ask: `Is there a door or a window${on} where the sketch shows an opening in the outside wall?` });
    }

    // A bay stands out from the house. What lies inside a room is a pair of doors, with their arcs.
    for (const bay of list("bays")) {
      const b = bay.box, c = [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2];
      if (!rects.some(({ b: q }) => within(q, ...c, -tol))) continue;
      out.push({ kind: "open", floor: f.floor, room: bay.room, box: b.map(px), part: 1, look: `What you traced as a bay${on} at x ${px(b[0])} to ${px(b[2])}, y ${px(b[1])} to ${px(b[3])} lies inside the room. A bay stands out from the house. A gap in the wall with arcs going into the room is a door, two arcs a pair of doors: put it in \`doors\`, not in \`bays\`.`, ask: `Is there a door${on} where the sketch shows an opening in the outside wall?` });
    }

    // A line put down as faint that is as dark as the walls is a wall.
    for (const z of list("faint")) {
      const b = z.box, axis = b[3] - b[1] > b[2] - b[0] ? 1 : 0, at = (b[1 - axis] + b[3 - axis]) / 2;
      // Dark along most of it: a wall that a faint line crosses is dark at one place only.
      const hit = pen(axis, at, b[axis] + 4, b[axis + 2] - 4, tol, usual * 0.7);
      // (Not a second, faint line along a wall that is traced.)
      if (rects.some(({ b: q }) => [q[1 - axis], q[3 - axis]].some((v) => Math.abs(v - at) < tol) && q[axis] < b[axis + 2] && q[axis + 2] > b[axis])) continue;
      if (b[axis + 2] - b[axis] < size * 0.12 || hit.filter(Boolean).length < hit.length * 0.5) continue;
      const where = axis ? `x ${px(at)}, from y ${px(b[1])} to ${px(b[3])}` : `y ${px(at)}, from x ${px(b[0])} to ${px(b[2])}`;
      out.push({ kind: "dark", floor: f.floor, room: null, box: b.map(px), part: 1, look: `You listed the line${on} at ${where} as faint, but its pen is as dark as the walls. It is a wall: take it out of \`faint\`, and give the space on each side of it a room of its own. A break in it is the door between them.`, ask: `There is a line${on} that could be a wall. Is it one?` });
    }

    // A window is drawn on its wall. Where the wall's line stops, it is an opening.
    // (Looked for a little to each side: on a tilted page the line leaves its box.)
    for (const win of list("windows")) {
      const b = win.box, axis = b[3] - b[1] > b[2] - b[0] ? 1 : 0;
      if (Math.min(b[2] - b[0], b[3] - b[1]) > tol * 2.2) continue; // said above
      const at = rects.flatMap(({ b: q }) => [q[1 - axis], q[3 - axis]]).sort((x, y) => Math.abs(x - (b[1 - axis] + b[3 - axis]) / 2) - Math.abs(y - (b[1 - axis] + b[3 - axis]) / 2))[0];
      const hit = pen(axis, at, b[axis] + 4, b[axis + 2] - 4, tol * 2), part = hit.filter(Boolean).length / hit.length;
      if (hit.length < 12 || part > 0.35) continue;
      out.push({ kind: "open", floor: f.floor, room: win.room, box: b.map(px), part, look: `You traced a window${on} at x ${px(b[0])} to ${px(b[2])}, y ${px(b[1])} to ${px(b[3])}, but the wall's line stops there: it is a gap. A gap is a door, two arcs a pair of doors, even where the homeowner also speaks of a window in that wall. Put it in \`doors\`, not in \`windows\`.`, ask: `Is there a door or a window${on} where the sketch shows an opening in the outside wall?` });
    }

    // Pen standing outside the house: a bay, a porch, a room.
    for (const axis of [0, 1]) {
      const [x0, x1] = [Math.min(...rects.map(({ b }) => b[0])), Math.max(...rects.map(({ b }) => b[2]))];
      const [y0, y1] = [Math.min(...rects.map(({ b }) => b[1])), Math.max(...rects.map(({ b }) => b[3]))];
      const map = axis ? ink.up : ink.across, reach = size * 0.15;
      let best = null;
      for (let y = Math.max(0, px(y0 - reach)); y < Math.min(ink.h, y1 + reach); y++) for (let x = Math.max(0, px(x0 - reach)); x < Math.min(ink.w, x1 + reach); x++) {
        const run = map[y * ink.w + x];
        if (run < Math.max(30, size * 0.07) || run > size * 0.6 || run <= (best?.run ?? 0) || !drawn[ink.shape[y * ink.w + x]]) continue;
        if (trace.floors.some((g) => g !== f && (g.rooms || []).some((q) => within(q.box, x, y, tol * 2)))) continue;
        if (rects.some((q) => within(q.b, x, y, tol * 1.8)) || holes.some((q) => within(q, x, y, tol))) continue;
        best = { run, x, y };
      }
      if (best) out.push({ kind: "outside", floor: f.floor, room: null, box: [best.x, best.y, best.x, best.y], part: best.run, look: `There is a pen line outside every room you traced${on}, near x ${best.x}, y ${best.y}. It may be a bay, a porch or a room you missed, or a room whose edge is off.`, ask: `There is something drawn just outside the walls${on}, which could not be made out. Is it a bay or a porch?` });
    }
    // A gap between two rooms is on a side of each: said once.
    for (let i = out.length - 1; i > found; i--) if (out[i].kind === "gap" && out.slice(found, i).some((q) => q.kind === "gap" && q.box.every((v, n) => Math.abs(v - out[i].box[n]) < tol * 2))) out.splice(i, 1);
  }
  return out;
}

/** The trace with what the pen says of each door: how wide its gap is, by which the engine
 * tells a pair of doors from one, and the room it is drawn opening into. On a floor whose
 * doors are drawn as gaps alone, nothing says which way they open: `into` is left empty,
 * and the engine takes the usual way. */
export const withGaps = (trace, gaps) => ({
  ...trace,
  floors: (trace.floors || []).map((f) => {
    const on = gaps.filter((x) => x.floor === f.floor);
    const drawn = !on.length || on.filter((x) => x.fit >= 0.7).length * 2 >= on.length;
    return {
      ...f,
      doors: (f.doors || []).map(({ gap: _, pair: __, ...d }, i) => {
        const g = on.find((x) => x.door === i), fit = g?.fit ?? 0;
        const wide = g ? { gap: g.wide, box: g.box ?? d.box, ...(g.leaves === 2 && fit >= 0.7 ? { pair: true } : {}) } : {};
        if (fit >= (drawn ? 0.4 : 0.8)) return { ...d, ...(g.into ? { into: g.into, hinge: g.hinge } : {}), ...wide };
        return { ...d, ...(drawn ? {} : { into: "", hinge: "unknown" }), ...wide };
      }),
    };
  }),
});

/** Stairs whose landing the reader left out of their box (`inkAgain` found it in the pen)
 * go up to that landing, and its far edge is no wall: a space with no name that ends there,
 * with nothing drawn on the rest of the line, is the stairs' own room. The trace put right, and a
 * line on each for the homeowner to see; null when there is nothing to put right. */
export function stairsByPen(trace, pen) {
  const found = pen.filter((p) => p.kind === "stairs" && p.up), said = [];
  if (!found.length) return null;
  const floors = (trace.floors || []).map((f) => {
    let { rooms, doors, stairs } = f;
    for (const { stair, up, open, box, room } of found.filter((p) => p.floor === f.floor)) {
      stairs = stairs.map((s, i) => (i === stair ? { ...s, box, up_toward: up } : s));
      const own = rooms.find((r) => r.id === room);
      said.push(`The stairs on the ${f.floor} floor are drawn going up to the landing at their turn.`);
      if (!own || !open) continue;
      const axis = up === "top" || up === "bottom" ? 1 : 0, first = up === "top" || up === "left";
      const far = first ? box[axis] : box[axis + 2], near = (v) => Math.abs(v - far) < 15;
      const c = [1 - axis, 3 - axis];
      // The same line, and as long: only then are the two one plain room.
      const rest = !(own.more || []).length && near(own.box[first ? axis : axis + 2]) && rooms.find((r) =>
        r !== own && !r.label && !(r.more || []).length && near(r.box[first ? axis + 2 : axis]) && c.every((k) => Math.abs(r.box[k] - own.box[k]) < 20));
      if (!rest) continue;
      const between = (d) => [d.from, d.to].includes(rest.id) && [d.from, d.to].includes(own.id);
      const whole = [0, 1, 2, 3].map((k) => (k < 2 ? Math.min : Math.max)(own.box[k], rest.box[k]));
      rooms = rooms.filter((r) => r !== rest).map((r) => (r === own ? { ...r, box: whole } : r));
      const to = (id) => (id === rest.id ? own.id : id);
      doors = doors.filter((d) => !between(d)).map((d) => ({ ...d, from: to(d.from), to: to(d.to), ...(d.into ? { into: to(d.into) } : {}) }));
    }
    return { ...f, rooms, doors, stairs };
  });
  return { trace: { ...trace, floors }, said };
}

/** A break in a wall's pen with wall on both sides is a door, also when the reader left
 * it out, and a door traced a second time on the wall beside its gap is none: the trace
 * with its doors put right, and a line on each for the homeowner to see.
 * `pen` is what `inkAgain` found in the trace. Null when there is nothing to put right. */
export function doorsByPen(trace, pen) {
  const gaps = pen.filter((p) => p.kind === "gap"), twice = pen.filter((p) => p.kind === "twice"), said = [];
  const shut = pen.filter((p) => p.kind === "bay" && p.door);
  if (!gaps.length && !twice.length && !shut.length) return null;
  const floors = (trace.floors || []).map((f) => {
    const again = new Set(twice.filter((p) => p.floor === f.floor).map((p) => p.door));
    const doors = (f.doors || []).filter((_, i) => !again.has(i));
    if (again.size) said.push(`The sketch shows one gap where two doors were read on the ${f.floor} floor, so one door is drawn there.`);
    const long = doors.map((d) => Math.max(d.box[2] - d.box[0], d.box[3] - d.box[1])).sort((a, b) => a - b);
    const usual = long[long.length >> 1];
    for (const { box: b, room } of gaps.filter((p) => p.floor === f.floor)) {
      const axis = b[3] > b[1] ? 1 : 0, wide = b[axis + 2] - b[axis];
      const c = [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2];
      // The rooms a step to each side of it.
      const at = (step) => {
        const [x, y] = axis ? [c[0] + step, c[1]] : [c[0], c[1] + step];
        return f.rooms.find((r) => [r.box, ...(r.more || [])].some((q) => x > q[0] && x < q[2] && y > q[1] && y < q[3]));
      };
      const near = [at(-wide / 3), at(wide / 3)].filter((r) => r && r.id !== room)[0];
      const own = f.rooms.find((r) => r.id === room);
      if (!own) continue;
      // Nearly twice as wide as the others, to outside: a pair of doors.
      const pair = !near && usual && wide > usual * 1.5;
      const box = axis ? [b[0] - 8, b[1], b[2] + 8, b[3]] : [b[0], b[1] - 8, b[2], b[3] + 8];
      doors.push({ from: room, to: near ? near.id : "outside", into: room, leaves: pair ? 2 : 1, hinge: "unknown", box });
      const called = (r) => r.label || r.name.replace(/-/g, " ");
      said.push(`The gap in the wall ${near ? `between ${called(own)} and ${called(near)}` : `of ${called(own)} to the outside`} on the ${f.floor} floor is drawn as ${pair ? "a pair of doors" : "a door"}.`);
    }
    // What was read as a window, and has a door's leaves in the pen.
    const here = shut.filter((p) => p.floor === f.floor);
    for (const { door, room } of here) {
      doors.push(door);
      const r = f.rooms.find((q) => q.id === room);
      said.push(`The opening in the outside wall of ${r.label || r.name.replace(/-/g, " ")} on the ${f.floor} floor is drawn as ${door.leaves === 2 ? "a pair of doors" : "a door"}.`);
    }
    return { ...f, doors, windows: (f.windows || []).filter((_, i) => !here.some((p) => p.window === i)) };
  });
  return said.length ? { trace: { ...trace, floors }, said } : null;
}
