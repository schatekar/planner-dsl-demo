// A room from marks on its walls, not its corners: furniture hides corners, but
// most walls show a clear spot somewhere. Each wall needs one spot, as walls are
// taken to meet squarely; the first needs two, to give the direction. More spots
// make it more exact. The corners are where the walls meet.
//
// Points are metres on the floor, {x, y}, seen from above. A wall is
// { spots: [points], back: metres it stands behind what was marked (or 0),
//   from: where the phone was, angled: it does not run square to the rest }.

/** Less than this between two spots says too little about a wall's direction. */
export const APART = 0.4;
/** A spot this near a wall's line is another spot on that wall. */
const SAME = 0.12;
/** A spot may be this far past the end of its own wall before something is wrong. */
const PAST = 0.2;
/** How far a house's rooms may differ in direction and still be taken as one. */
const TURNED = (6 * Math.PI) / 180;

const mid = (ps) => ({ x: ps.reduce((s, p) => s + p.x, 0) / ps.length, y: ps.reduce((s, p) => s + p.y, 0) / ps.length });

/** The two spots of a wall that are furthest apart, or null. */
function span(w) {
  let best = null;
  for (const a of w.spots) for (const b of w.spots) {
    const d = Math.hypot(b.x - a.x, b.y - a.y);
    if (d >= APART && (!best || d > best.d)) best = { a, b, d, turn: Math.atan2(b.y - a.y, b.x - a.x) };
  }
  return best;
}

/** How many spots a wall must have: its direction is known or it is not. */
export const needs = (walls, i) => (i === 0 || walls[i].angled || walls[i - 1].angled ? 2 : 1);
export const enough = (walls, i) => (needs(walls, i) === 2 ? !!span(walls[i]) : walls[i].spots.length > 0);

/** The direction most walls keep to, to the nearest quarter turn. Spots far apart count for more. */
function direction(walls) {
  let s = 0, c = 0;
  for (const w of walls) {
    const p = w.angled ? null : span(w);
    if (p) { s += p.d * p.d * Math.sin(4 * p.turn); c += p.d * p.d * Math.cos(4 * p.turn); }
  }
  return s || c ? Math.atan2(s, c) / 4 : null;
}

const quarter = (a) => Math.atan2(Math.sin(4 * a), Math.cos(4 * a)) / 4; // the same, within an eighth of a turn

/** Each wall as a line (a point and a direction), moved back behind what covers it. `others`: walls of rooms done before, in the same visit. */
export function lines(walls, others = []) {
  const own = direction(walls);
  if (own == null && !walls.some((w) => w.angled && span(w))) return walls.map(() => null);
  const house = direction(others);
  const d = own == null ? house ?? 0 : house != null && Math.abs(quarter(own - house)) < TURNED ? direction([...walls, ...others]) : own;
  const out = [];
  walls.forEach((w, i) => {
    if (!enough(walls, i)) return out.push(null);
    const p = span(w), before = out[i - 1];
    let turn;
    if (w.angled) turn = p.turn;
    else if (i > 0 && !walls[i - 1].angled && before) turn = before.turn + Math.PI / 2;
    else turn = d + Math.round((p.turn - d) / (Math.PI / 2)) * (Math.PI / 2);
    const at = mid(w.spots);
    const n = { x: -Math.sin(turn), y: Math.cos(turn) };
    const away = (at.x - w.from.x) * n.x + (at.y - w.from.y) * n.y < 0 ? -1 : 1;
    out.push({ x: at.x + n.x * away * (w.back || 0), y: at.y + n.y * away * (w.back || 0), turn, front: at });
  });
  return out;
}

/** Whether a new spot is on the wall being marked, and not the next one round. */
export function sameWall(walls, p, others = []) {
  const i = walls.length - 1;
  if (i < 0) return false;
  if (!enough(walls, i)) return true;
  const l = lines(walls, others)[i];
  return !!l && Math.abs(-(p.x - l.front.x) * Math.sin(l.turn) + (p.y - l.front.y) * Math.cos(l.turn)) < SAME;
}

function meet(a, b) {
  const [ax, ay, bx, by] = [Math.cos(a.turn), Math.sin(a.turn), Math.cos(b.turn), Math.sin(b.turn)];
  const k = ax * by - ay * bx;
  if (Math.abs(k) < 0.2) return null; // as good as parallel
  const t = ((b.x - a.x) * by - (b.y - a.y) * bx) / k;
  return { x: a.x + ax * t, y: a.y + ay * t };
}

/**
 * The corners, corner i being where wall i starts, or null until the walls go
 * round. `off` is the first wall marked beyond its own ends: one was missed, or
 * they were not marked in order.
 */
export function corners(walls, others = []) {
  const ls = lines(walls, others), n = ls.length;
  if (n < 3 || ls.some((l) => !l)) return { corners: null, off: null };
  const cs = ls.map((l, i) => meet(ls[(i + n - 1) % n], l));
  if (cs.some((c) => !c)) return { corners: null, off: null };
  const off = walls.findIndex((w, i) => {
    const a = cs[i], b = cs[(i + 1) % n], len = Math.hypot(b.x - a.x, b.y - a.y);
    if (len < 0.05) return true;
    return w.spots.some((p) => {
      const u = ((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)) / len;
      return u < -PAST || u > len + PAST;
    });
  });
  return { corners: cs, off: off < 0 ? null : off };
}

/** The corners found so far, for drawing while the room is being marked. */
export function soFar(walls, others = []) {
  const ls = lines(walls, others);
  return ls.slice(1).map((l, i) => l && ls[i] && meet(ls[i], l)).filter(Boolean);
}
