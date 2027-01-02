// What applies where a house stands: conservation area, flood zone and listing,
// worked out from its position on maps we hold a copy of. Used by the server for
// real places (server/places.mjs), and by the page for the made-up addresses.
//
// An answer is given only when it is clear: near an edge, near a listed building,
// or where the homes in a postcode differ, the homeowner is asked instead. Every
// answer goes to them to confirm.

// Our own margins, not official figures. A position is one point in the house, and
// the maps' edges are drawn to a metre or two (docs/research/what-applies.md).
export const EDGE = 10, LISTED = 30;

/// How far a point is inside these rings (metres; negative: outside). Each ring is
/// [x, y, dx, dy, ...]; inside an odd number of them is inside.
export function depth(rings, x, y) {
  let inside = false, near = Infinity;
  for (const r of rings) {
    let ax = r[0] - x, ay = r[1] - y;
    for (let i = 2; i < r.length; i += 2) {
      const dx = r[i], dy = r[i + 1], bx = ax + dx, by = ay + dy;
      if (ay > 0 !== by > 0 && (ax * by - bx * ay) / (by - ay) > 0) inside = !inside;
      const t = Math.max(0, Math.min(1, -(ax * dx + ay * dy) / (dx * dx + dy * dy)));
      near = Math.min(near, Math.hypot(ax + t * dx, ay + t * dy));
      ax = bx; ay = by;
    }
  }
  return inside ? near : -near;
}

const ask = (why) => ({ ask: why });
const NEAR = "edge", MIXED = "mixed", NONE = "no-data", BUILDING = "listed-near";

function conservation(map, x, y) {
  let edge = false;
  for (const a of map.areas) {
    const d = depth(a.rings, x, y);
    if (d > EDGE) return { answer: "yes", area: a.name };
    edge ||= d >= -EDGE;
  }
  return edge ? ask(NEAR) : { answer: "no" };
}

function flood(map, x, y) {
  const three = depth(map.zone3, x, y), either = depth(map.zone2or3, x, y);
  if (three > EDGE) return { answer: "3" };
  if (either < -EDGE) return { answer: "1" };
  return either > EDGE && three < -EDGE ? { answer: "2" } : ask(NEAR);
}

const listed = (map, x, y) => (map.points.some(([a, b]) => Math.hypot(a - x, b - y) <= LISTED) ? ask(BUILDING) : { answer: "no" });

const LINES = [["conservation-area", "conservation", conservation], ["listed-building", "listed", listed], ["flood-zone", "flood", flood]];

/// What applies at these positions ([[east, north], ...]: one house, or every home
/// in its postcode), line by line of the house's file: `{ answer, area?, source }`,
/// or `{ ask: why }` where the homeowner has to say.
export function applies(maps, homes) {
  const out = {};
  for (const [line, set, find] of LINES) {
    const map = homes.length && maps?.[set];
    if (!map) { out[line] = ask(NONE); continue; }
    const all = homes.map(([x, y]) => find(map, x, y)), first = all[0];
    // One home near an edge leaves a postcode open; so do two that differ.
    if (all.every((a) => !a.ask && a.answer === first.answer && a.area === first.area)) out[line] = { ...first, source: map.source };
    else out[line] = homes.length === 1 ? first : ask(MIXED);
  }
  return out;
}

// Made-up maps for the made-up addresses (addresses.js), in made-up metres.
const square = (x, y, w, h) => [x, y, w, 0, 0, h, -w, 0, 0, -h];
const MADE_UP = {
  conservation: { source: "a made-up map", areas: [{ name: "Example Lane", rings: [square(1000, 0, 400, 400)] }] },
  flood: { source: "a made-up map", zone3: [square(1300, 0, 100, 400)], zone2or3: [square(1000, 0, 400, 400)] },
  listed: { source: "a made-up map", points: [[1215, 215]] },
};
const AT = { "EX1 2AB": [[200, 200]], "EX1 2AC": [[1200, 200]] };
export const sampleApplies = (postcode) => applies(MADE_UP, AT[postcode] || []);
