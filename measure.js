// Measuring rooms with a phone: mark each wall where it meets the floor, then tape a
// few lengths. The corners are where the walls meet (walls.js), so furniture in a
// corner does not matter. This page only finds points in the room; squaring up, scale,
// taped lengths and the house file are the engine's (`scan`, compiler/src/scan.rs).
//
// It uses WebXR, which Chrome on Android gives on top of ARCore: the phone
// tracks where it is from its ordinary camera and motion sensors. No depth
// sensor is needed, and no picture is read or kept by this page.
import * as THREE from "three";
import { loadEngine } from "./engine.js?v=41b32c64";
import * as W from "./walls.js?v=41b32c64";

const $ = (id) => document.getElementById(id);
const KEY = "plandsl-measure";
const SAMPLES = 14; // frames averaged into one mark
const STEADY = 0.02; // metres the aim may wander while they are taken
const REACH = 8; // metres along the floor: further than this is aiming too high
const FAR = 3; // metres: beyond this a small tilt moves the mark a lot
const NAMES = ["hall", "living-room", "kitchen", "dining-room", "bedroom", "bathroom", "landing", "wc", "utility", "porch", "study", "conservatory"];
const FLOORS = ["ground", "first", "second"];

const fresh = () => ({ rooms: [], tapes: [], checks: [], session: 0 });
let state = fresh();
try { state = { ...fresh(), ...JSON.parse(localStorage.getItem(KEY) || "{}") }; } catch { /* start afresh */ }
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* private window: kept until it closes */ } };
// What happened, step by step, for finding out why a measurement went wrong: numbers and
// the page's own words, never a picture. It stays on the phone unless the person shares it.
const LOG = "plandsl-measure-log";
let log = [];
try { log = JSON.parse(localStorage.getItem(LOG) || "[]"); } catch { /* start afresh */ }
const keep = () => { try { localStorage.setItem(LOG, JSON.stringify(log)); } catch { /* full or private: kept until the page closes */ } };
function note(what, more) {
  if (log.length > 12000) log.splice(0, 2000);
  log.push([Math.round(Date.now() / 100) / 10, what, ...(more === undefined ? [] : [more])]);
}
const mm3 = (v) => [v.x, v.y, v.z].map((n) => Math.round(n * 1000));
window.addEventListener("error", (e) => { note("error", e.message); keep(); });
window.addEventListener("unhandledrejection", (e) => { note("error", String(e.reason?.message || e.reason)); keep(); });
document.addEventListener("visibilitychange", () => { note("page", document.visibilityState); keep(); });
const call = await loadEngine("./plandsl_wasm.wasm?v=41b32c64");
const words = (n) => n.replaceAll("-", " ");
const title = (n) => words(n)[0].toUpperCase() + words(n).slice(1);
const m = (mm) => `${(mm / 1000).toFixed(2)} m`;
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

// ---------------------------------------------------------------- the camera view
let ar = null; // the running camera view, or null

async function begin() {
  $("open").disabled = true;
  let session;
  try {
    session = await navigator.xr.requestSession("immersive-ar", {
      requiredFeatures: ["local", "hit-test"],
      optionalFeatures: ["dom-overlay", "anchors"],
      domOverlay: { root: $("ar") },
    });
  } catch (e) {
    $("open").disabled = false;
    $("support").textContent = `The camera view could not start (${e.message || e.name}). Allow the camera for this page and try again.`;
    return;
  }
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(window.devicePixelRatio || 1);
  renderer.xr.enabled = true;
  renderer.xr.setReferenceSpaceType("local");
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera();
  state.session += 1;
  ar = {
    session, renderer, scene, camera, hits: null, floorY: null, floorSeen: [], mode: "floor",
    room: null, live: [], floor: "ground", first: null, aim: null, taking: null, lost: false, wall: null, drawn: new THREE.Group(),
    aimAt: aimMark(),
  };
  // Along the floor from the last corner to the aim: what is being measured.
  ar.edge = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, 0, 1)]), new THREE.LineBasicMaterial({ color: 0xf4c430, depthTest: false }));
  ar.edge.frustumCulled = false;
  scene.add(ar.drawn, ar.aimAt, ar.edge);
  try {
  await renderer.xr.setSession(session);
  const viewer = await session.requestReferenceSpace("viewer");
  ar.hits = await session.requestHitTestSource({ space: viewer });
  } catch (e) {
    ar = null;
    session.end().catch(() => {});
    $("open").disabled = false;
    $("support").textContent = `The camera view opened but could not measure (${e.message || e.name}). Close other apps that use the camera and try again.`;
    return;
  }
  // The phone can decide it was somewhere else all along, after losing its place.
  renderer.xr.getReferenceSpace()?.addEventListener?.("reset", () => { if (ar) { ar.jumped = true; tell(); } });
  session.addEventListener("end", finish);
  renderer.setAnimationLoop(frame);
  note("start", { session: state.session, anchors: !!session.enabledFeatures?.includes("anchors"), features: session.enabledFeatures ?? null });
  $("home").hidden = true;
  $("ar").hidden = false;
  document.documentElement.classList.add("camera"); // nothing of the page over the camera
  tell();
}

function finish() {
  if (!ar) return;
  settle();
  note("stop", ar.mode);
  keep();
  // A room left half marked is not a room.
  ar.renderer.setAnimationLoop(null);
  ar.renderer.dispose();
  ar = null;
  $("ar").hidden = true;
  document.documentElement.classList.remove("camera");
  $("home").hidden = false;
  $("open").disabled = false;
  save();
  show();
}

const NEAR = 1; // metres: closer than this to a bare wall, the phone has nothing to follow
const SETTLE = 45; // frames to wait after tracking comes back, or jumps
const DEEP = 600; // mm: a wardrobe or kitchen unit, when its depth is not known
const AIMED = ["wall", "corner", "spotA", "spotB", "foot", "rise", "door", "window", "ceiling", "recheck"];

/** A ring on the floor and a thin pole, to line up with the corner of a wall. */
function aimMark() {
  const g = new THREE.Group();
  const paint = new THREE.MeshBasicMaterial({ color: 0xf4c430, side: THREE.DoubleSide, depthTest: false });
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.035, 0.045, 32), paint);
  ring.rotation.x = -Math.PI / 2;
  const dot = new THREE.Mesh(new THREE.CircleGeometry(0.006, 16), paint);
  dot.rotation.x = -Math.PI / 2;
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.0025, 0.0025, 2.6, 8), paint);
  pole.position.y = 1.3;
  g.add(ring, dot, pole);
  g.visible = false;
  g.userData = { ring, pole, paint };
  return g;
}

const median = (v) => { const s = [...v].sort((a, b) => a - b); return s[s.length >> 1]; };

function frame(_, f) {
  if (!f || !ar) return;
  const space = ar.renderer.xr.getReferenceSpace();
  const pose = f.getViewerPose(space);
  const lost = !pose || pose.emulatedPosition;
  if (lost !== ar.lost) { ar.lost = lost; note(lost ? "lost" : "found"); ar.settling = SETTLE; tell(); }
  if (ar.settling > 0 && !lost) ar.settling--;
  ar.aim = null;
  if (pose) {
    const t = pose.transform.matrix;
    const from = new THREE.Vector3(t[12], t[13], t[14]);
    const dir = new THREE.Vector3(-t[8], -t[9], -t[10]).normalize();
    // Nobody moves this far in one frame: the phone has corrected where it thinks it is.
    const leap = ar.was ? from.distanceTo(ar.was) : 0;
    if (leap > 0.15) { note("jump", Math.round(leap * 1000)); ar.settling = SETTLE; ar.jumped = true; tell(); }
    ar.was = from;
    if (ar.mode === "floor") findFloor(f, space, from);
    else ar.aim = aim(from, dir);
    follow(f, space);
  }
  const a = ar.aim;
  // Aiming off the floor (or off the walls) for a moment: say where to point.
  ar.off = !lost && !a && AIMED.includes(ar.mode) ? (ar.off || 0) + 1 : 0;
  if ((ar.off > 12) !== !!ar.astray) { ar.astray = ar.off > 12; tell(); }
  ar.edge.visible = !!a && ar.mode === "corner" && ar.live.length > 0;
  if (ar.edge.visible) {
    const last = ar.live.at(-1).at.clone();
    if (a.over) last.y = a.at.y;
    ar.edge.geometry.setFromPoints([last, a.at]);
  }
  ar.aimAt.visible = !!a;
  if (a) {
    ar.aimAt.position.copy(a.at);
    ar.aimAt.userData.pole.visible = !a.up && ["wall", "corner", "recheck", "foot", "spotA", "spotB"].includes(ar.mode);
    ar.aimAt.userData.pole.position.y = a.over ? -1.3 : 1.3; // hangs down from a ceiling corner
    ar.aimAt.userData.ring.rotation.set(a.wall == null ? -Math.PI / 2 : 0, 0, 0);
    ar.aimAt.rotation.y = a.wall == null ? 0 : a.face;
    ar.aimAt.userData.paint.color.set(a.far > FAR ? 0xff7a4d : 0xf4c430);
  }
  // Twice a second: where the phone is, which way it points and what it is aimed at.
  const now = performance.now();
  if (pose && now - (ar.logged || 0) > 500) {
    ar.logged = now;
    const t = pose.transform.matrix;
    note("at", [mm3(pose.transform.position), [-t[8], -t[9], -t[10]].map((n) => Math.round(n * 1000)), a ? mm3(a.at) : null]);
    if (now - (ar.kept || 0) > 5000) { ar.kept = now; keep(); }
  }
  if (ar.taking) take(f, space);
  readout();
  ar.renderer.render(ar.scene, ar.camera);
}

/** The floor's height: level surfaces the phone finds at a likely distance below it. */
function findFloor(f, space, from) {
  for (const h of f.getHitTestResults(ar.hits)) {
    const t = h.getPose(space)?.transform.matrix;
    if (!t || t[5] < 0.97) continue;
    const below = from.y - t[13];
    if (below > 0.7 && below < 2.3) ar.floorSeen.push(t[13]);
    break;
  }
  const s = ar.floorSeen.slice(-45);
  if (s.length < 45) return;
  if (Math.max(...s) - Math.min(...s) > 0.03) { ar.floorSeen = ar.floorSeen.slice(-44); return; }
  ar.floorY = median(s);
  note("floor", Math.round(ar.floorY * 1000));
  ar.floorSeen = [];
  ar.mode = "name";
  buzz();
  tell();
}

/** Aiming up the wall from the corner just marked: that is the room's height. */
function climb(from, dir, c) {
  const x = c.x - from.x, z = c.z - from.z, d = Math.hypot(x, z), flat = Math.hypot(dir.x, dir.z);
  if (d < 0.3 || flat < 0.1 || (x * dir.x + z * dir.z) / (d * flat) < Math.cos(0.09)) return null; // about 5 degrees either side
  const y = from.y + (d * dir.y) / flat, h = y - ar.floorY;
  return h > 0.25 && h < 5 ? { at: new THREE.Vector3(c.x, y, c.z), far: d, wall: null, up: true, h } : null;
}
/** Where the view meets the ceiling, once its height is known. */
function overhead(from, dir) {
  const y = ar.floorY + ar.room.ceiling / 1000, k = (y - from.y) / dir.y;
  if (k <= 0) return null;
  const at = from.clone().addScaledVector(dir, k), far = Math.hypot(at.x - from.x, at.z - from.z);
  return far > REACH ? null : { at, far, wall: null, over: true };
}
const LOW = 1.8; // metres: no ceiling is lower, so a mark below it is a slip

/** Where the middle of the view meets the floor, or a wall already marked. */
function aim(from, dir) {
  if (ar.mode === "rise") return climb(from, dir, ar.foot);
  if (["wall", "corner", "recheck", "foot", "spotA", "spotB"].includes(ar.mode)) {
    // Furniture hides floor corners; the ones above it are the same point on plan.
    if (ar.mode !== "foot" && ar.room?.ceiling && dir.y > 0.05) return overhead(from, dir);
    const up = ar.mode === "corner" && !ar.room.ceiling && ar.live.length ? climb(from, dir, ar.live.at(-1).at) : null;
    if (up) return up;
    if (dir.y > -0.05) return null;
    const k = (ar.floorY - from.y) / dir.y;
    if (k <= 0 || k > 12) return null;
    const at = from.clone().addScaledVector(dir, k);
    const far = Math.hypot(at.x - from.x, at.z - from.z);
    return far > REACH ? null : { at, far, wall: null };
  }
  if (!["door", "window", "ceiling"].includes(ar.mode) || !ar.room) return null;
  let best = null;
  const n = ar.live.length;
  for (let i = 0; i < n; i++) {
    if (ar.first && ar.first.wall !== i) continue;
    const a = ar.live[i].at, b = ar.live[(i + 1) % n].at;
    const wx = b.x - a.x, wz = b.z - a.z, len = Math.hypot(wx, wz);
    const nx = -wz / len, nz = wx / len;
    const d = dir.x * nx + dir.z * nz;
    if (Math.abs(d) < 0.02) continue;
    const k = ((a.x - from.x) * nx + (a.z - from.z) * nz) / d;
    if (k <= 0.1 || k > 12 || (best && k >= best.k)) continue;
    const at = from.clone().addScaledVector(dir, k);
    const u = ((at.x - a.x) * wx + (at.z - a.z) * wz) / len;
    const h = at.y - ar.floorY;
    if (u < -0.15 || u > len + 0.15 || h < -0.3 || h > 5) continue;
    best = { at, k, far: k, wall: i, u: Math.min(Math.max(u, 0), len), h, face: Math.atan2(nx, nz) };
  }
  return best;
}

/** Marks move with the phone's own corrections, when it can hold on to them. */
function follow(f, space) {
  for (const c of [...ar.live, ...ar.done ?? [], ...(ar.walls ?? []).flatMap((w) => w.marks), ...(ar.rooms ?? []).flatMap((r) => (r.walls ?? []).flatMap((w) => w.marks))]) {
    const p = c.anchor && f.trackedAnchors?.has(c.anchor) ? f.getPose(c.anchor.anchorSpace, space) : null;
    if (p) c.at.set(p.transform.position.x, p.transform.position.y, p.transform.position.z);
    if (c.mesh) c.mesh.position.copy(c.at);
  }
}

/** One mark: the middle of several frames, taken again if the phone was moving. */
function take(f, space) {
  const t = ar.taking;
  if (ar.lost || !ar.aim) { ar.taking = null; tell("Hold the phone still and aim again."); return; }
  t.push({ ...ar.aim, at: ar.aim.at.clone() });
  if (t.length < SAMPLES) return;
  ar.taking = null;
  const at = new THREE.Vector3(median(t.map((s) => s.at.x)), median(t.map((s) => s.at.y)), median(t.map((s) => s.at.z)));
  if (Math.max(...t.map((s) => s.at.distanceTo(at))) > STEADY + 0.01 * ar.aim.far || new Set(t.map((s) => s.wall)).size > 1) {
    tell("The phone moved. Hold it still and mark again.");
    return;
  }
  buzz();
  const mid = { ...ar.aim, at, u: median(t.map((s) => s.u ?? 0)), h: median(t.map((s) => s.h ?? 0)) };
  marked(mid, f, space);
}

const buzz = () => navigator.vibrate?.(40);

function dot(at, colour = 0xf4c430) {
  const s = new THREE.Mesh(new THREE.SphereGeometry(0.014, 12, 12), new THREE.MeshBasicMaterial({ color: colour, depthTest: false }));
  s.position.copy(at);
  ar.drawn.add(s);
  return s;
}

function marked(a, f, space) {
  note("marked", { mode: ar.mode, at: mm3(a.at), far: Math.round(a.far * 1000), wall: a.wall, how: a.up ? "up" : a.over ? "ceiling" : undefined });
  if (a.up) {
    ar.room.ceiling = Math.round(a.h * 1000);
    ar.room.ceilingTaped = false;
    if (ar.mode === "rise") ar.mode = ar.after ?? "corner";
    return tell(`Ceiling: ${m(ar.room.ceiling)}.`);
  }
  if (ar.mode === "foot") {
    ar.foot = a.at;
    ar.mode = "rise";
    return tell();
  }
  if (a.over) a.at.y = ar.floorY; // straight down to the floor
  if (ar.mode === "wall") return markWall(a, f, space);
  if (ar.mode === "spotA") {
    const from = ar.spots[0];
    if (from && Math.hypot(a.at.x - from.x, a.at.z - from.z) < 0.5) return tell("Those two are too close together. Mark one further along the same wall.");
    ar.spots.push(a.at);
    ar.spotMeshes.push(dot(a.at, 0x7fd3ff));
    if (ar.spots.length === 2) ar.mode = "spotB";
    return tell();
  }
  if (ar.mode === "spotB") {
    // The corner is where the next wall, taken as square, meets this one.
    const [p, q] = ar.spots, l = (q.x - p.x) ** 2 + (q.z - p.z) ** 2;
    const u = ((a.at.x - p.x) * (q.x - p.x) + (a.at.z - p.z) * (q.z - p.z)) / l;
    const at = new THREE.Vector3(p.x + u * (q.x - p.x), ar.floorY, p.z + u * (q.z - p.z));
    if (Math.hypot(a.at.x - at.x, a.at.z - at.z) < 0.15) return tell("That is still on the same wall. Mark a clear spot on the wall round the corner.");
    unspot();
    a = { ...a, at, over: false, worked: true };
    ar.mode = "corner";
  }
  if (ar.mode === "corner") {
    const c = { at: a.at, anchor: null, mesh: dot(a.at), far: a.far, over: !!a.over, worked: !!a.worked };
    ar.live.push(c);
    hold(c, f, space);
  } else if (ar.mode === "recheck") {
    const all = [...(ar.done ?? [])];
    const near = all.map((c) => ({ c, d: Math.hypot(c.at.x - a.at.x, c.at.z - a.at.z) })).sort((x, y) => x.d - y.d)[0];
    if (!near || near.d > 1) return tell("That is not near a corner of a room you have done. Aim at one of those.");
    state.checks.push({ session: state.session, mm: Math.round(near.d * 1000) });
    ar.mode = "menu";
    return tell(`That corner came back ${Math.round(near.d * 100)} cm from where it was.`);
  } else if (ar.mode === "ceiling") {
    ar.room.ceiling = Math.round(a.h * 1000);
    ar.room.ceilingTaped = false;
    ar.mode = "menu";
    return tell(`Ceiling: ${m(ar.room.ceiling)}.`);
  } else if (!ar.first) {
    ar.first = a;
    ar.first.mesh = dot(a.at, 0x7fd3ff);
  } else {
    const [p, q] = [ar.first, a];
    ar.first = null;
    dot(q.at, 0x7fd3ff);
    const o = { kind: ar.mode, wall: p.wall, from: Math.round(Math.min(p.u, q.u) * 1000), to: Math.round(Math.max(p.u, q.u) * 1000),
      sill: ar.mode === "window" ? Math.round(Math.min(p.h, q.h) * 1000) : null, head: Math.round(Math.max(p.h, q.h) * 1000) };
    if (o.to - o.from < 250) { tell("Those two marks are too close. Mark one bottom corner, then the top corner on the other side."); return; }
    ar.room.openings.push(o);
    const door = ar.mode === "door";
    ar.mode = door && !state.rooms.some((r) => r.openings.some((x) => x.front)) ? "front" : "menu";
    return tell(`${door ? "Door" : "Window"}: ${m(o.to - o.from)} wide.`);
  }
  tell();
}

// ---- marking walls: see walls.js
const flat = (v) => ({ x: v.x, y: -v.z });
/** The walls of a room as walls.js reads them, from where their marks are now. */
const plain = (walls) => walls.map((w) => ({ ...w, spots: w.marks.map((k) => flat(k.at)) }));
/** The walls of every other room in this visit, for the direction the house keeps to. */
const others = (but) => (ar.rooms ?? []).filter((r) => r.walls && r !== but).flatMap((r) => plain(r.walls));
const onFloor = (p) => new THREE.Vector3(p.x, ar.floorY, -p.y);
const ready = () => ar.walls.length > 0 && W.enough(plain(ar.walls), ar.walls.length - 1);

function markWall(a, f, space) {
  const p = flat(a.at), now = ar.walls.at(-1);
  const same = now && !ar.turnNext && W.sameWall(plain(ar.walls), p, others());
  if (same) {
    if (now.marks.some((k) => Math.hypot(k.at.x - a.at.x, k.at.z - a.at.z) < W.APART)) return tell("That is too close to your other mark on this wall. Mark one further along it.");
  } else {
    // The phone is in the room, so a covered wall is on the far side of its front.
    const e = space && f.getViewerPose(space)?.transform.position;
    ar.walls.push({ marks: [], from: e ? { x: e.x, y: -e.z } : { x: 0, y: 0 }, back: 0, angled: false, ...ar.coming });
    ar.coming = null;
    ar.turnNext = false;
  }
  const k = { at: a.at, anchor: null, mesh: dot(a.at, 0x7fd3ff) };
  ar.walls.at(-1).marks.push(k);
  hold(k, f, space);
  sketched();
  tell(same ? `Marked wall ${ar.walls.length} again.` : undefined);
}

function undoWall() {
  if (ar.coming || ar.turnNext) { ar.coming = null; ar.turnNext = false; return tell(); }
  const w = ar.walls.at(-1), k = w.marks.pop();
  ar.drawn.remove(k.mesh);
  k.anchor?.delete?.();
  if (!w.marks.length) {
    ar.walls.pop();
    // Keep what was said about the wall: the mark was wrong, not that.
    if (w.back || w.angled) ar.coming = { back: w.back, guessed: w.guessed, angled: w.angled };
  }
  sketched();
  tell();
}

/** Lines on the floor wide enough to see: a phone draws a plain line one pixel wide. */
function strips(pts) {
  const g = new THREE.Group(), paint = new THREE.MeshBasicMaterial({ color: 0xffffff, depthTest: false });
  for (let i = 1; i < pts.length; i++) {
    const [a, b] = [pts[i - 1], pts[i]], s = new THREE.Mesh(new THREE.BoxGeometry(a.distanceTo(b), 0.002, 0.014), paint);
    s.position.copy(a).add(b).multiplyScalar(0.5);
    s.rotation.y = -Math.atan2(b.z - a.z, b.x - a.x);
    g.add(s);
  }
  return g;
}

/** The room as worked out so far, drawn on the floor. */
function sketched() {
  ar.drawn.remove(ar.sketch);
  const w = plain(ar.walls), all = W.corners(w, others());
  ar.round = all;
  const pts = (all.corners && all.off == null ? [...all.corners, all.corners[0]] : W.soFar(w, others())).map(onFloor);
  ar.sketch = strips(pts);
  ar.drawn.add(ar.sketch);
}

/** The walls are all marked: from here on the room is its corners, as if they had been marked. */
function closeWalls() {
  ar.drawn.remove(ar.sketch);
  ar.live = ar.round.corners.map((p) => ({ at: onFloor(p), anchor: null, worked: true }));
  ar.room.behind = ar.walls.flatMap((w, wall) => (w.back ? [{ wall, depth: Math.round(w.back * 1000), guessed: !!w.guessed }] : []));
  closeRoom(ar.walls);
}

/** Lets the phone move a mark when it corrects where it thinks it is. */
function hold(c, f, space) {
  try {
    f.createAnchor?.(new XRRigidTransform({ x: c.at.x, y: c.at.y, z: c.at.z }), space)?.then((k) => { c.anchor = k; }, () => {});
  } catch { /* no anchors on this phone: the mark stays where it was put */ }
}

const unspot = () => { for (const s of ar.spotMeshes ?? []) ar.drawn.remove(s); ar.spots = []; ar.spotMeshes = []; };

/** The marks as they now stand, written into the room (mm, seen from above). */
function settle() {
  const put = (r, cs) => { r.corners = cs.map((c) => [Math.round(c.at.x * 1000), Math.round(-c.at.z * 1000)]); r.marked = cs.map((c) => (c.worked ? "walls" : c.over ? "ceiling" : "floor")); };
  for (const r of ar.rooms ?? []) {
    const now = r.walls && W.corners(plain(r.walls), others(r)).corners;
    if (now) now.forEach((p, i) => r.corners[i].at.copy(onFloor(p)));
    put(r.room, r.corners);
  }
}

function closeRoom(walls) {
  ar.room.corners = [];
  state.rooms.push(ar.room);
  (ar.rooms ??= []).push({ room: ar.room, corners: ar.live, walls });
  ar.walls = [];
  (ar.done ??= []).push(...ar.live);
  ar.mode = ar.room.ceiling ? "menu" : "ceiling"; // straight on to the height, while standing there
  settle();
  save();
  const pts = [...ar.live, ar.live[0]].map((c) => c.at.clone());
  ar.outline = strips(pts);
  ar.drawn.add(ar.outline);
  const r = call({ cmd: "scan", scan: { rooms: [ar.room], tapes: [] } }).rooms?.[0];
  if (r && (r.crooked || !r.squared)) {
    ar.crooked = r.crooked;
    note("crooked", r.crooked);
    ar.next = ar.mode;
    ar.mode = "crooked";
    return tell();
  }
  tell(`${title(ar.room.name)} done.`);
}

/** Takes the room just finished back out, to go round it again. */
function again() {
  const { name, floor, ceiling, ceilingTaped } = ar.room;
  state.rooms.pop();
  const { walls } = ar.rooms.pop();
  for (const c of [...ar.live, ...(walls ?? []).flatMap((w) => w.marks)]) { ar.drawn.remove(c.mesh); c.anchor?.delete?.(); }
  ar.drawn.remove(ar.outline);
  ar.done = ar.done.filter((c) => !ar.live.includes(c));
  save();
  ar.floor = floor;
  named(name);
  if (!walls) ar.mode = "corner"; // the way they were doing it
  Object.assign(ar.room, { ceiling, ceilingTaped });
  tell();
}

function named(base) {
  let name = base, k = 2;
  while (state.rooms.some((r) => r.name === name)) name = `${base}-${k++}`;
  ar.room = { id: `r${Date.now().toString(36)}`, name, floor: ar.floor, session: String(state.session), corners: [], openings: [], ceiling: null };
  ar.live = [];
  ar.first = null;
  ar.walls = [];
  ar.coming = null;
  ar.turnNext = false;
  ar.round = null;
  ar.mode = "wall";
  tell();
}

function readout() {
  let s = "";
  const a = ar.aim;
  if (ar.taking) s = "Hold still…";
  else if (a?.up) s = `${m(a.h * 1000)} high`;
  else if (a && ar.mode === "corner" && ar.live.length) {
    const c = ar.live.at(-1).at;
    s = `${m(Math.hypot(a.at.x - c.x, a.at.z - c.z) * 1000)} along the ${a.over ? "ceiling" : "floor"}`;
  }
  else if (a && ar.mode === "ceiling") s = `${m(a.h * 1000)} high`;
  else if (a && ar.first) s = `${m(Math.abs(a.u - ar.first.u) * 1000)} wide`;
  if ($("live").textContent !== s) $("live").textContent = s;
  const near = !!a && AIMED.includes(ar.mode);
  const tight = near && a.far < NEAR && !["door", "window"].includes(ar.mode);
  if (tight !== !!ar.tight) { ar.tight = tight; tell(); }
  $("mark").disabled = !near || ar.settling > 0 || (a.up && a.h < LOW) || !!ar.taking || ar.lost;
  const far = near && a.far > FAR;
  if (far !== ar.warned) { ar.warned = far; tell(); }
}

/** What to say while the walls are being marked. */
function wallWords() {
  if (ar.mode !== "wall") return [];
  const k = ar.walls.length, next = k + 1, cover = ar.coming?.back ? "the front of what covers it, where that meets the floor" : null;
  const more = `${ar.room.ceiling ? " The ceiling will do as well as the floor." : ""}`;
  if (!k || (k && !ready())) {
    const w = ar.walls.at(-1), which = k || 1, angled = w?.angled || ar.coming?.angled, front = w?.back || cover;
    return w?.marks.length
      ? [`Mark wall ${which} again, further along`, `Two marks give its direction: the further apart, the better.${front ? " Keep to the front of what covers it." : ""}`]
      : [angled ? `Wall ${which}, at an angle: the first of two marks` : `Mark a clear spot on wall ${which}`, cover ? `Mark ${cover}.` : `Start with the longest clear wall. Aim where it meets the floor, anywhere along it. You need not see the corners.${more}`];
  }
  if (ar.coming || ar.turnNext) return [ar.coming?.angled ? `Wall ${next}, at an angle: the first of two marks` : `Now wall ${next}`, cover ? `Mark ${cover}.` : `Mark a clear spot on the next wall round.${more}`];
  if (ar.round?.corners && ar.round.off != null) return ["The walls do not go round yet", `Wall ${ar.round.off + 1} was marked past its own end, so a wall is missing or out of order. Carry on round, or undo.`];
  const once = ar.walls.at(-1).marks.length === 1;
  return ar.round?.corners
    ? ["Is that every wall?", `The white line is the room. Finish if it is right, or carry on with wall ${next}.${once ? ` A second mark on wall ${k} makes it more exact.` : ""}`]
    : [`Now wall ${next}, the next one round`, `One clear spot is enough.${once ? ` If you can, mark wall ${k} again further along first: it makes the sizes more exact.` : ""}${more}`];
}

/** What to do now, and the buttons for it. `news` is what just happened. */
function tell(news) {
  if (!ar) return;
  if (news !== undefined) ar.news = news;
  const n = ar.live.length;
  const T = {
    floor: ["Point at the floor and move slowly", "Side to side works best. This finds how high you are holding the phone."],
    name: ["Which room are you in?", "Stay in the camera view as you go from room to room, so they join up."],
    wall: wallWords(),
    covered: ["Wall hard to see?", "If any bit of it shows, mark that bit: one clear spot is enough. Behind a sofa or a bed, mark it up at the ceiling instead."],
    depth: [`How deep is it? ${m(ar.deep ?? DEEP)}`, "Tape from its front, where it meets the floor, back to the wall behind. Inside a wardrobe, or along the side of a unit."],
    blocked: ["Something in the corner?", "The walls way works from any clear bits of floor along the two walls. The ceiling way needs the ceiling height."],
    spotA: [ar.spots?.length ? "A clear spot along the wall that leads to the corner" : "A clear spot along one wall", ar.spots?.length ? "Mark where that wall meets the floor, anywhere before the furniture. Further along is better." : "Mark where the wall meets the floor. You will mark another further along it."],
    spotB: ["Now a clear spot on the wall round the corner", "Mark where it meets the floor, on the far side of the furniture. The page works out the corner, taking it as square."],
    height: [`Ceiling height: ${m(ar.high ?? 2400)}`, "Tape it from floor to ceiling, then set it here."],
    crooked: ["This room does not square up", ar.crooked ? `Wall ${ar.crooked.wall + 1} was marked ${m(ar.crooked.marked)} long, but the rest of the room makes it ${m(ar.crooked.mm)}. A corner is probably out of place.` : "A wall is at an angle, or the corners were not marked in order round the room."],
    corner: [`${n ? "Next corner along" : "Mark the first corner"}, on the floor${ar.room?.ceiling ? " or ceiling" : ""}`, ar.room?.ceiling ? `${n < 3 ? "Go round the room in order." : "Carry on round until every corner is marked, then finish the room."} Something in the way? Mark the same corner up at the ceiling.` : n === 0 ? "Aim where two walls meet the floor. Furniture in the way? Tap “Corner is blocked”. If there is skirting, line the yellow pole up with the corner of the walls above it." : n < 3 ? `Turn to the floor corner at the other end of this wall. Furniture in the way? Tap “Corner is blocked”.` : "Carry on round until every corner is marked, then finish the room."],
    door: [ar.first ? "Now the top corner on the other side" : "Mark a bottom corner of the door", "Mark the opening in the wall, not the frame around it."],
    window: [ar.first ? "Now the top corner on the other side" : "Mark a bottom corner of the window", "Mark the edge of the wall, not the glass."],
    ceiling: ["Now the ceiling: aim where a wall meets it", "Tilt the phone up at any wall of this room. Stand well back: close to a bare wall the phone loses its place."],
    front: ["Is that the front door?", "It tells us which side of the house faces the street."],
    stairs: ["Go up the stairs now", "Hold the phone up in front of you all the way, so it can see where it is going."],
    foot: ["Mark a clear spot where a wall meets the floor", "Anywhere along a wall will do. This is to find the ceiling height."],
    rise: ["Now straight up to the ceiling", "Aim where that wall meets the ceiling, right above the spot. Then any corner can be marked at the ceiling."],
    recheck: ["Mark a corner of a room you have done", "This shows how far the phone has drifted."],
    menu: ["What next?", "Doors and windows go on the room you just marked."],
  }[ar.mode];
  let [head, sub] = T;
  if (ar.lost) [head, sub] = ["The phone has lost its place", "Point it at something with detail and move slowly. Turn the lights on if it is dark."];
  else if (ar.astray) [head, sub] = ["corner", "recheck"].includes(ar.mode)
    ? ar.room?.ceiling ? ["Point at a corner of the room", "Down where the walls meet the floor, or up where they meet the ceiling."] : ["Point the phone down at the floor", "Corners are marked where the walls meet the floor. For the ceiling height, aim straight up the corner you just marked."]
    : ["foot", "wall"].includes(ar.mode) ? ["Point the phone down at the floor", ar.mode === "wall" && ar.room?.ceiling ? "Aim where the bottom of a wall meets it, or up where the wall meets the ceiling." : "Aim where the bottom of a wall meets it."]
    : ar.mode.startsWith("spot") ? ["Point the phone down at the floor", "Aim where the bottom of the wall meets it."]
    : ar.mode === "rise" ? ["Aim straight up from the spot you marked", "Keep to the same upright line on the wall."]
    : ["Point at a wall of this room", "Doors, windows and the ceiling are marked on the walls you went round."];
  else if (ar.jumped) { sub = "The phone has just corrected where it thinks it is. Check that your marks are still where you put them: if not, undo them."; ar.jumped = false; }
  else if (ar.tight) sub = "Take a step or two back. This close to a wall, the phone soon loses its place.";
  else if (ar.warned) sub = "Step closer: marks more than about 3 m away are less exact.";
  else if (ar.news) sub = `${ar.news} ${ar.mode === "menu" ? "" : sub}`.trim();
  ar.news = "";
  if (ar.told !== head + sub) { ar.told = head + sub; note("said", `${head} / ${sub}`); }
  $("ar").classList.toggle("bad", ar.lost);
  $("say").querySelector("b").textContent = head;
  $("say").querySelector("span").textContent = sub;
  $("map").toggleAttribute("hidden", ar.mode !== "corner" || n > 3 || ar.lost);
  [...$("map").querySelectorAll("circle")].forEach((c, i) => c.setAttribute("class", i < n ? "done" : i === n ? "now" : ""));
  const chips = [];
  const chip = (t, go) => chips.push([t, go]);
  const back = () => chip("Back", () => { ar.first = null; ar.mode = "menu"; tell(); });
  if (ar.mode === "name") {
    for (const x of NAMES) chip(title(x), () => named(x));
  } else if (ar.mode === "wall") {
    const k = ar.walls.length, go = ready();
    if (k || ar.coming) chip("Undo", undoWall);
    if (go && ar.round?.corners && !ar.coming) chip(ar.round.off == null ? "Finish room" : "Finish anyway", closeWalls);
    if (go && !ar.turnNext && !ar.coming) chip("Next wall", () => { ar.turnNext = true; tell(); });
    if ((!k || go) && !ar.coming) {
      chip("Wall is hidden", () => { ar.mode = "covered"; tell(); });
      chip("Wall is at an angle", () => { ar.coming = { angled: true }; ar.turnNext = true; tell(); });
    }
    if (!k && !ar.coming) {
      chip("Mark corners instead", () => { ar.mode = "corner"; tell(); });
      chip("Different room", () => { ar.mode = "name"; tell(); });
    }
  } else if (ar.mode === "covered") {
    chip(ar.room.ceiling ? "Mark it at the ceiling" : "Mark it at the ceiling: set the height", () => { if (ar.room.ceiling) ar.mode = "wall"; else { ar.mode = "height"; ar.after = "wall"; } tell(); });
    chip("Something covers all of it", () => { ar.deep = DEEP; ar.mode = "depth"; tell(); });
    chip("Back", () => { ar.mode = "wall"; tell(); });
  } else if (ar.mode === "depth") {
    const use = (guessed) => { ar.coming = { back: (guessed ? DEEP : ar.deep) / 1000, guessed }; ar.turnNext = true; ar.mode = "wall"; tell(); };
    for (const [t, by] of [["− 10 cm", -100], ["− 1 cm", -10], ["+ 1 cm", 10], ["+ 10 cm", 100]]) chip(t, () => { ar.deep = Math.min(2000, Math.max(50, ar.deep + by)); tell(); });
    chip("Use this depth", () => use(false));
    chip("I can't measure it", () => use(true));
    chip("Back", () => { ar.mode = "wall"; tell(); });
  } else if (ar.mode === "corner") {
    if (!n) chip("Mark walls instead", () => { ar.mode = "wall"; tell(); });
    if (n) chip("Undo", () => { const c = ar.live.pop(); ar.drawn.remove(c.mesh); c.anchor?.delete?.(); tell(); });
    if (n >= 3) chip("Finish room", () => closeRoom());
    chip("Corner is blocked", () => { ar.mode = "blocked"; tell(); });
    if (!n) chip("Different room", () => { ar.mode = "name"; tell(); });
  } else if (ar.mode === "blocked") {
    chip("Use the walls", () => { ar.spots = n ? [ar.live.at(-1).at] : []; ar.spotMeshes = []; ar.mode = "spotA"; tell(); });
    chip(ar.room.ceiling ? "Use the ceiling" : "Use the ceiling: set its height", () => { if (ar.room.ceiling) ar.mode = "corner"; else { ar.mode = "height"; ar.after = "corner"; } tell(); });
    if (ar.room.ceiling) chip("Change ceiling height", () => { ar.high = ar.room.ceiling; ar.mode = "height"; ar.after = "corner"; tell(); });
    chip("Back", () => { ar.mode = "corner"; tell(); });
  } else if (ar.mode === "spotA" || ar.mode === "spotB") {
    chip("Back", () => { unspot(); ar.mode = "corner"; tell(); });
  } else if (ar.mode === "height") {
    for (const [t, by] of [["− 10 cm", -100], ["− 1 cm", -10], ["+ 1 cm", 10], ["+ 10 cm", 100]]) chip(t, () => { ar.high = Math.min(5000, Math.max(1800, (ar.high ?? 2400) + by)); tell(); });
    chip("Use this height", () => { ar.room.ceiling = ar.high ?? 2400; ar.room.ceilingTaped = true; ar.mode = ar.after; save(); tell(`Ceiling: ${m(ar.room.ceiling)}.`); });
    if (ar.after !== "menu") chip("No tape: use the phone", () => { ar.mode = "foot"; tell(); });
    chip("Back", () => { ar.mode = ar.after; tell(); });
  } else if (ar.mode === "crooked") {
    chip("Mark it again", again);
    chip("Keep it", () => { ar.mode = ar.next; tell(); });
  } else if (ar.mode === "stairs") {
    chip("I am on the next floor up", () => { ar.floor = FLOORS[Math.min(FLOORS.indexOf(ar.floor) + 1, 2)]; ar.floorSeen = []; ar.mode = "floor"; tell(); });
    back();
  } else if (ar.mode === "front") {
    chip("Yes, the front door", () => { ar.room.openings.at(-1).front = true; ar.mode = "menu"; save(); tell(); });
    chip("No", () => { ar.mode = "menu"; tell(); });
  } else if (ar.mode === "menu") {
    for (const k of ["door", "window", "ceiling"]) chip(k === "ceiling" ? "Ceiling height" : `Add a ${k}`, () => { ar.mode = k; tell(); });
    chip("Next room", () => { ar.mode = "name"; tell(); });
    chip("Go upstairs", () => { ar.mode = "stairs"; tell(); });
    chip("Re-check a corner", () => { ar.mode = "recheck"; tell(); });
  } else if (ar.mode === "foot" || ar.mode === "rise") {
    chip("Back", () => { ar.mode = ar.after ?? "corner"; tell(); });
  } else if (ar.mode === "ceiling") {
    chip("I have taped it", () => { ar.high = ar.room.ceiling ?? 2400; ar.mode = "height"; ar.after = "menu"; tell(); });
    chip("Skip", () => { ar.mode = "menu"; tell(); });
  } else if (ar.mode !== "floor") back();
  if (["menu", "floor", "name"].includes(ar.mode)) chip("Stop and see the plan", () => ar.session.end());
  $("chips").replaceChildren(...chips.map(([t, go]) => { const b = document.createElement("button"); b.textContent = t; b.onclick = () => { note("tap", t); go(); }; return b; }));
  $("mark").hidden = ["floor", "name", "menu", "front", "stairs", "blocked", "covered", "depth", "height", "crooked"].includes(ar.mode);
}

$("mark").onclick = () => { if (ar && !ar.taking) { note("tap", "Mark"); ar.taking = []; readout(); } };

// ---------------------------------------------------------------- the results
let answer = null;

function mm(text) {
  const n = Number(String(text).trim().toLowerCase().replace(",", ".").replace(/\s*(mm|m)$/, ""));
  if (!(n > 0)) return null;
  const v = n < 50 ? n * 1000 : n;
  return v >= 100 && v < 30000 ? Math.round(v) : null;
}

function plan() {
  const all = answer.rooms.flatMap((r) => r.shape);
  const [x0, x1] = [Math.min(...all.map((p) => p[0])), Math.max(...all.map((p) => p[0]))];
  const [y0, y1] = [Math.min(...all.map((p) => p[1])), Math.max(...all.map((p) => p[1]))];
  const pad = 500, w = x1 - x0 + 2 * pad, h = y1 - y0 + 2 * pad;
  const X = (p) => p[0] - x0 + pad, Y = (p) => y1 - p[1] + pad;
  const size = Math.max(w, h) / 34;
  const want = new Set(answer.suggest.map((s) => `${s.room}:${s.wall}`));
  let out = "";
  answer.rooms.forEach((r, i) => {
    const room = state.rooms[i];
    const cx = r.shape.reduce((s, p) => s + X(p), 0) / r.shape.length, cy = r.shape.reduce((s, p) => s + Y(p), 0) / r.shape.length;
    out += `<polygon points="${r.shape.map((p) => `${X(p)},${Y(p)}`).join(" ")}" fill="#f6f6f2" stroke="#23272b" stroke-width="${size / 5}"/>`;
    for (const o of r.openings) {
      const [a, b] = o.line;
      out += `<line x1="${X(a)}" y1="${Y(a)}" x2="${X(b)}" y2="${Y(b)}" stroke="${o.kind === "window" ? "#4b9cc9" : "#fff"}" stroke-width="${size / 2.2}"/>`;
    }
    out += `<text x="${cx}" y="${cy}" font-size="${size * 1.15}" font-weight="700" text-anchor="middle">${esc(title(room.name))}</text>`;
    // Lengths sit just inside each wall.
    r.walls.forEach((wall, k) => {
      const [a, b] = wall.line;
      let px = (X(a) + X(b)) / 2, py = (Y(a) + Y(b)) / 2;
      const d = Math.hypot(cx - px, cy - py) || 1;
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (len < size * 3) return;
      const nx = -(Y(b) - Y(a)) / len, ny = (X(b) - X(a)) / len, side = nx * (cx - px) + ny * (cy - py) > 0 ? 1 : -1;
      px += nx * side * size * 0.95; py += ny * side * size * 0.95;
      const up = Math.abs(b[0] - a[0]) < Math.abs(b[1] - a[1]);
      const ask = want.has(`${room.id}:${k}`);
      out += `<text x="${px}" y="${py}" font-size="${size * 0.85}" text-anchor="middle" dominant-baseline="middle" ${up ? `transform="rotate(-90 ${px} ${py})"` : ""} fill="${wall.taped ? "#1d5a36" : ask ? "#9a6b00" : "#5d6469"}" font-weight="${wall.taped || ask ? 800 : 500}">${k + 1}: ${(wall.mm / 1000).toFixed(2)}${wall.taped ? " ✓" : ""}</text>`;
    });
  });
  return `<svg viewBox="0 0 ${w} ${h}" role="img" aria-label="Plan of the rooms marked so far">${out}</svg>`;
}

function tapeBox(room, wall, about, t) {
  const r = state.rooms.find((x) => x.id === room);
  const el = document.createElement("div");
  el.className = "tape";
  const n = r.corners.length;
  // A wall that runs up to one hidden behind something has to be taped right into the corner.
  const hid = (r.behind ?? []).filter((b) => b.wall === (wall + 1) % n || b.wall === (wall + n - 1) % n);
  const to = hid.length ? `wall ${hid.map((b) => b.wall + 1).join(" and wall ")}` : "";
  el.innerHTML = `<div class="q">${esc(title(r.name))}, wall ${wall + 1}</div>
    <div class="small">${t ? esc(t.ask) : `${to ? `The whole of this wall, right up to the wall behind what stands at ${to}.` : `Corner ${wall + 1} to corner ${((wall + 1) % n) + 1}, wall to wall, along the floor.`} Furniture in the way? Hold the tape level, higher up. The phone makes it about ${m(about)}.`}</div>
    <form><input type="text" inputmode="decimal" aria-label="Taped length of ${esc(title(r.name))}, wall ${wall + 1}" placeholder="e.g. 3.45 m or 3450"><button class="quiet">Save</button>
    <label class="tick"><input type="checkbox"> ${t ? "I measured again and it is right" : "Only use it to check the phone"}</label></form>`;
  const [box, tick] = el.querySelectorAll("input");
  if (t) box.value = t.mm;
  el.querySelector("form").onsubmit = (e) => {
    e.preventDefault();
    const v = mm(box.value);
    if (!v) { box.focus(); box.select(); el.querySelector(".small").textContent = "Type a length in metres (3.45) or millimetres (3450)."; return; }
    state.tapes = state.tapes.filter((x) => !(x.room === room && x.wall === wall));
    state.tapes.push({ room, wall, mm: v, check: !t && tick.checked, sure: !!t && tick.checked });
    save();
    show();
  };
  return el;
}

function show() {
  $("record").hidden = !log.length;
  const any = state.rooms.length > 0;
  for (const id of ["next", "plan", "sizes", "save", "clear"]) $(id).hidden = !any;
  $("trial").hidden = true;
  $("notes").replaceChildren();
  if (!any) return;
  $("open").textContent = "Measure more rooms";
  answer = call({ cmd: "scan", scan: state });
  const note = (t, k = "note") => { const s = document.createElement("section"); s.innerHTML = `<p class="${k}">${esc(t)}</p>`; $("notes").append(s); };
  if (!answer.ok) { note(answer.diagnostics?.[0]?.message ?? "The rooms could not be worked out.", "warn"); return; }
  for (const t of [...answer.notes, ...answer.unsure]) note(t);

  const odd = answer.tapes.filter((t) => t.odd);
  $("tapes").replaceChildren(...odd.map((t) => tapeBox(t.room, t.wall, 0, t)), ...answer.suggest.map((s) => tapeBox(s.room, s.wall, s.mm)));
  $("next").firstElementChild.textContent = odd.length ? "Check these again" : answer.suggest.length ? "Tape these next" : "Enough taped";
  if (!odd.length && !answer.suggest.length) $("tapes").innerHTML = `<p class="small">Every floor has enough taped lengths. Tape any other wall from the list below to make it exact.</p>`;

  $("drawing").innerHTML = plan() + `<p class="small" style="margin-top:8px">Green lengths with a tick are taped. The rest come from the phone, put right by the taped ones.</p>`;

  $("rooms").replaceChildren(...answer.rooms.map((r, i) => {
    const room = state.rooms[i];
    const el = document.createElement("div");
    el.innerHTML = `<h3>${esc(title(room.name))}<button class="link">Remove</button></h3>
      <table><tr><th>Wall</th><th>Length</th><th></th></tr>${r.walls.map((w, k) => `<tr><td>${k + 1}</td><td>${m(w.mm)}</td><td>${w.taped ? '<span class="tag taped">Taped</span>' : `<button class="link" data-wall="${k}">Tape it</button>`}</td></tr>`).join("")}
      ${r.openings.map((o) => `<tr><td>${title(o.kind)}</td><td>${m(o.width)} wide${o.head ? `, top at ${m(o.head)}` : ""}</td><td><span class="tag">Phone</span></td></tr>`).join("")}
      ${r.ceiling ? `<tr><td>Ceiling</td><td>${m(r.ceiling)}</td><td>${room.ceilingTaped ? '<span class="tag taped">Taped</span>' : '<span class="tag">Phone</span>'}</td></tr>` : ""}</table>`;
    el.querySelector("h3 button").onclick = () => {
      if (!confirm(`Remove the ${words(room.name)} and its taped lengths?`)) return;
      state.rooms.splice(i, 1);
      state.tapes = state.tapes.filter((t) => t.room !== room.id);
      save();
      show();
    };
    for (const b of el.querySelectorAll("[data-wall]")) b.onclick = () => {
      const k = Number(b.dataset.wall), box = tapeBox(room.id, k, r.walls[k].mm);
      $("tapes").prepend(box);
      box.scrollIntoView({ block: "center" });
      box.querySelector("input").focus();
    };
    return el;
  }));
  score();
  $("clear").hidden = false;
}

/** For the trial: how far the phone was from the tape, before and after. */
function score() {
  const rows = answer.tapes;
  $("trial").hidden = !rows.length && !state.checks.length;
  const off = (a, b) => `${a >= b ? "+" : "−"}${Math.abs(a - b)} mm`;
  const name = (t) => `${title(state.rooms.find((r) => r.id === t.room).name)} ${t.wall + 1}`;
  const checks = rows.filter((t) => t.check);
  const worst = checks.length ? Math.max(...checks.map((t) => Math.abs(t.answer - t.mm))) : null;
  $("score").innerHTML = `${rows.length ? `<table><tr><th>Wall</th><th>Tape</th><th>Phone alone</th><th>Worked out</th></tr>${rows.map((t) => `<tr><td>${esc(name(t))}</td><td>${m(t.mm)}</td><td>${off(t.phone, t.mm)}</td><td>${t.check ? off(t.answer, t.mm) : "taped"}</td></tr>`).join("")}</table>` : ""}
    <p class="small" style="margin-top:8px">${checks.length ? `On ${checks.length} length${checks.length > 1 ? "s" : ""} kept back as a check, the worst is ${worst} mm out.` : "To test the phone, tape a few extra lengths and tick “Only use it to check the phone”."}
    ${state.checks.length ? `Corners marked twice came back ${state.checks.map((c) => `${c.mm} mm`).join(", ")} apart.` : ""}
    ${rows.some((t) => !t.check && !t.odd) ? `The phone's metre is ${answer.scale.map((s) => `${Math.abs((1 / s - 1) * 100).toFixed(1)}% ${s > 1 ? "short" : "long"}`).join(", ")}.` : ""}</p>`;
}

function download(name, text, type) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
$("getsrc").onclick = () => (answer?.src ? download("my-house.pdsl", answer.src, "text/plain") : alert("There is no plan of the whole house yet: see the note at the top."));
$("getjson").onclick = () => download("measurements.json", JSON.stringify({ ...state, phone: navigator.userAgent, version: $("version").textContent, answer }, null, 1), "application/json");
$("share").onclick = async () => {
  const text = JSON.stringify({ ...state, phone: navigator.userAgent, version: $("version").textContent, screen: [innerWidth, innerHeight], answer, log });
  // Phones share a .txt; not every one will share a .json.
  const file = new File([text], "measuring-record.txt", { type: "text/plain" });
  if (navigator.canShare?.({ files: [file] })) {
    try { return await navigator.share({ files: [file], title: "Measuring record" }); } catch (e) { if (e.name === "AbortError") return; }
  }
  download(file.name, text, "text/plain");
};
$("clear").onclick = () => { if (confirm("Remove every room and taped length?")) { state = fresh(); save(); log = []; keep(); location.reload(); } };
$("example").onclick = async () => {
  if (state.rooms.length && !confirm("Replace what you have measured with the example?")) return;
  state = { ...fresh(), ...(await (await fetch("./measure-example.json?v=41b32c64")).json()) };
  save();
  show();
};
$("open").onclick = begin;

show();
const can = await navigator.xr?.isSessionSupported("immersive-ar").catch(() => false);
$("open").disabled = !can;
$("support").textContent = can
  ? "This phone can measure. Turn the lights on. You need not move the furniture."
  : !window.isSecureContext ? "This page has to be opened over https to use the camera."
  : /iPhone|iPad/.test(navigator.userAgent) ? "iPhones cannot do this in a web page. Open it in Chrome on an Android phone."
  : "This device cannot measure. Open the page in Chrome on an Android phone that supports Google Play Services for AR.";
