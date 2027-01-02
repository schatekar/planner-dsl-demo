// The realistic walkthrough: the house with the light in it worked out once by
// the render service (render/walk.py), to walk round here, inside and out. The
// live view (view3d.js) is instant and plain; this takes a few minutes to make.
//
//   mountWalk(host, {call, esc, words}).show(src, stage, light, dress)   the design on the drawing now, in one of its
//                                    scene's lights, with the example furniture or without
import * as THREE from "three";
import { surface, PLACE, SHADE } from "./finish.js?v=41b32c64";
import { finish, whose, remake } from "./pictures.js?v=41b32c64";
import { outline } from "./view3d.js?v=41b32c64";
import { mountStick, mountPlaces, mountNames, roomAt } from "./walkpad.js?v=41b32c64";
import { dressed, isExample } from "./example.js?v=41b32c64";

const MM = 0.001, EYE = 1.6;
const TOUCH = matchMedia("(pointer: coarse)").matches;

export function mountWalk(host, { call, esc, words, onpick, ondone }) {
  host.innerHTML = `
    <div class="picbar"><strong>Realistic walkthrough</strong><button data-walk="go">Make the walkthrough</button></div>
    <div class="picsay" role="status"></div>
    <p class="picstale" hidden></p>
    <div class="walkbox" hidden>
      <div class="walkstage">
        <div class="walkview"></div>
        <div class="walknames" aria-hidden="true"></div>
        <div class="walkhere" data-walk="here" role="status"></div>
        <div class="walkstick" data-walk="stick" aria-label="Walk"><i></i></div>
        <div class="bar3d">
          <button data-walk="above" aria-pressed="false">From above</button>
          <span class="seg" data-walk="floors" role="group" aria-label="Floor" hidden></span>
          <button data-walk="full">Full screen</button>
          <span class="sub" data-walk="hint"></span>
        </div>
      </div>
      <div class="walkplaces" data-walk="places"></div>
    </div>
    <div data-walk="ask"></div>
    <div class="walknotes"></div>`;
  const el = (k) => host.querySelector(`[data-walk=${k}]`);
  const say = host.querySelector(".picsay"), box = host.querySelector(".walkbox"), notes = host.querySelector(".walknotes");
  let src = "", stage = "", light = null, dress = true, run = 0, made = null, viewer = null, names = null;

  const stale = () => {
    const p = host.querySelector(".picstale"), old = made && !(made.src === src && made.stage === stage);
    const lit = !made || made.light.id === light.id;
    p.hidden = !old && lit && (!made || made.dress === dress);
    if (old) remake(p, el("go"));
    else p.textContent = !made ? "" : lit ? `Make it again to walk round it ${dress ? "with" : "without"} the furniture and planting.` : `This is the ${made.light.name.toLowerCase()} one. Make it again for the light you have chosen now.`;
  };

  el("go").onclick = async () => {
    const mine = ++run, from = { src, stage, light, dress };
    el("go").disabled = true;
    try {
      const r = call({ cmd: "scene", src, stage });
      if (!r.ok) throw new Error("We can make this once we know a little more about the house.");
      const { meshes, storeys, lamps, views, rooms, cuts, centre, size, notes: assumed } = r.scene;
      say.textContent = "Sending the house…";
      // Shapes and colours only: no address, no names.
      const body = { scene: { meshes: dressed(meshes, from.dress), storeys, lamps }, light };
      const j = await finish("walks", body, {
        alive: () => mine === run,
        say: (s) => { say.textContent = s; },
        making: (s) => `Working out the light in your house: ${s} seconds so far. It usually takes four to six minutes; you can carry on meanwhile.`,
      });
      if (!j) return;
      say.textContent = "Loading the walkthrough…";
      const next = await openWalk(`./api/walks/${j.id}/`, { rooms, cuts, storeys });
      if (mine !== run) return next.dispose();
      // In another light, you stay where you were.
      // After a change too, unless a wall or a fitting stands there now.
      const stood = made?.stage === from.stage && viewer?.at();
      const was = stood && made.src !== from.src && call({ cmd: "standing", src: from.src, stage: from.stage, eye: viewer.here().eye, look: viewer.here().look });
      viewer?.dispose();
      viewer = next;
      viewer.onpick = (p) => onpick(p);
      made = from;
      say.textContent = "";
      box.hidden = false;
      host.querySelector(".walkview").replaceChildren(viewer.canvas);
      places(next, { rooms, cuts, views, storeys, out: outside(meshes, centre, size) });
      // Back where you were, once the floor you were on is here.
      if (stood && (!was || was.clear)) { await next.loaded; if (mine !== run) return; viewer.back(stood); }
      notes.innerHTML = `
        ${whose(from.light, "the garden, the houses next door")}
        ${assumed.length ? `<details class="picnote"><summary>What we had to assume (${assumed.length})</summary><ul>${assumed.map((x) => `<li>${esc(x)}</li>`).join("")}</ul></details>` : ""}`;
      stale();
      ondone?.();
      box.scrollIntoView({ block: "nearest" });
    } catch (e) {
      if (mine === run) say.textContent = e.message;
    } finally {
      if (mine === run) el("go").disabled = false;
    }
  };

  // Where to go, floor by floor, and the view from above.
  const big = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  const named = (room) => big(words(room.split(".").pop()));
  const HINT = TOUCH ? { walk: "Push the stick to walk; drag to look round.", above: "Tap a room to go in. Pinch to zoom, drag to move." } : { walk: "Drag to look round; arrow keys or W A S D to walk.", above: "Click a room to go in. Scroll to zoom, drag to move." };
  function places(v, { rooms, cuts, views, storeys, out }) {
    const best = (room) => views.find((w) => w.room === room.room && w.n === 1);
    // Too small a room to have a view of its own is still one to stand in.
    const spot = (room) => {
      const w = best(room), [x0, y0, x1, y1] = room.floor[0], z = storeys.find((t) => t.name === room.storey).floor + EYE * 1000;
      return w || { storey: room.storey, eye: [(x0 + x1) / 2, (y0 + y1) / 2, z], look: [(x0 + x1) / 2, (y0 + y1) / 2 + 1000, z] };
    };
    // The keys walk at once, without a click on the picture first.
    const go = (p) => { above(null); v.stand(p.room ? spot(p.room) : p); v.canvas.focus({ preventScroll: true }); };
    const groups = [{ name: "Outside", places: out }, ...storeys.map((t) => ({ name: `${big(words(t.name))}${/loft|attic|basement|cellar/i.test(t.name) ? "" : " floor"}`, storey: t.name, places: rooms.filter((q) => q.storey === t.name).map((q) => ({ name: named(q.room), room: q })) }))];
    const list = mountPlaces(el("places"), groups, { esc, go });
    host.querySelector(".walknames").replaceChildren();
    names = mountNames(host.querySelector(".walknames"), [...rooms, ...cuts.flatMap((c) => c.blank.map((b) => ({ room: b.name, storey: c.storey, floor: b.floor, level: c.at })))], (q) => named(q.room));
    const floors = el("floors");
    floors.innerHTML = storeys.map((t) => `<button data-floor="${esc(t.name)}">${esc(big(words(t.name)))}</button>`).join("");
    for (const b of floors.children) b.onclick = () => above(b.dataset.floor);
    for (const t of storeys) {
      const here = v.has(t.name), b = floors.querySelector(`[data-floor="${CSS.escape(t.name)}"]`);
      list.ready(t.name, here);
      b.disabled = !here;
    }
    v.on({
      floor(storey, ok) {
        list.ready(storey, ok, "This floor could not be loaded. Make the walkthrough again.");
        floors.querySelector(`[data-floor="${CSS.escape(storey)}"]`).disabled = !ok;
      },
      room(q) { list.mark(q); el("here").textContent = q ? named(q.room) : v.above ? "" : "Outside"; },
      tap(q) { go({ room: q }); },
      drawn(storey, place, scale) { names.show(storey, place, scale); },
    });
    above(null);
    const start = groups.filter((g) => g.storey && v.has(g.storey)).flatMap((g) => g.places).find((p) => /kitchen|family|living/.test(p.room.room));
    go(start || out[0]);
  }
  function above(storey) {
    viewer.look(storey);
    const on = !!storey;
    box.classList.toggle("above", on);
    el("above").textContent = on ? "Walk" : "From above";
    el("above").setAttribute("aria-pressed", on);
    el("floors").hidden = !on || el("floors").children.length < 2;
    for (const b of el("floors").children) b.classList.toggle("on", b.dataset.floor === storey);
    el("hint").textContent = HINT[on ? "above" : "walk"];
  }
  el("above").onclick = () => above(viewer.above ? null : viewer.storey());
  if (TOUCH) mountStick(el("stick"), (x, y) => viewer?.push(x, y));
  else el("stick").hidden = true;
  // Phones that cannot give one part of a page the whole screen get a tall view instead.
  if (!box.requestFullscreen) el("full").hidden = true;
  el("full").onclick = () => (document.fullscreenElement ? document.exitFullscreen() : box.requestFullscreen());
  box.addEventListener("fullscreenchange", () => { el("full").textContent = document.fullscreenElement ? "Leave full screen" : "Full screen"; });

  return {
    show(s, st, l, d) { src = s; stage = st; light = l; dress = d; stale(); },
    // For tests.
    get viewer() { return viewer; },
    // Where the request box goes, and which file the walk on show was made from.
    get ask() { return el("ask"); },
    get made() { return made; },
  };
}

// Where to stand outside: in front of the house and behind it, clear of its walls.
function outside(meshes, [cx, cy], size) {
  let front = cy, rear = cy, ground = 0;
  for (const m of meshes) {
    if (m.layer === "outside") for (let i = 1; i < m.positions.length; i += 3) { front = Math.min(front, m.positions[i]); rear = Math.max(rear, m.positions[i]); }
    if (m.layer === "site" && m.name === "lawn") ground = m.positions[2];
  }
  const back = Math.min(8000, size * 0.45), z = ground + EYE * 1000;
  return [
    { name: "Front", eye: [cx - back * 0.4, front - back, z], look: [cx, front, z] },
    { name: "Rear", eye: [cx + back * 0.3, rear + back * 0.8, z], look: [cx, rear, z] },
  ];
}

// ---------------------------------------------------------------- how it is drawn
// The sky as the render service made it, all round: over y in the middle, x to the right.
const SKY = `uniform sampler2D skyAll; uniform float low, stops;
vec3 sky(vec3 d) { return exp2(texture2D(skyAll, vec2(.5 + atan(d.x, d.y) / 6.2831853, .5 + asin(clamp(d.z, -1., 1.)) / 3.1415927)).rgb * stops + low); }`;
// The film look of the still pictures (Blender's AgX, medium high contrast), near enough.
// `white` is the colour of the light one has got used to, and `open` how much darker what is
// in the open is shown from inside a room, as in the still pictures (render/render.py, meter).
// The meter and the reflections ask for the light itself (`raw`): 1 what is seen, 2 what falls.
const HEAD = `uniform vec3 white, open; uniform float raw;
`;
const FILM = `
  gl_FragColor.rgb /= white;
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #ifdef TONE_MAPPING // not for the meter, which measures the light itself
  gl_FragColor.rgb = mix(vec3(dot(gl_FragColor.rgb, vec3(.2126, .7152, .0722))), gl_FragColor.rgb, 1.35);
  gl_FragColor.rgb = clamp(mix(gl_FragColor.rgb, gl_FragColor.rgb * gl_FragColor.rgb * (3. - 2. * gl_FragColor.rgb), .45), 0., 1.);
  #endif
`;
const VERTEX = `${PLACE}
attribute vec2 at; varying vec2 l; varying vec3 p, n;
void main() { l = at; p = position; n = normal; patternAt = patternPlace(p, n); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`;
// What is reflected inside a room: a picture taken all round from the middle of it, looked up
// as if its walls stood where the room's do.
const ROOM = `uniform samplerCube env; uniform vec3 boxMin, boxMax, boxAt; uniform float envOn;
bool within(vec3 q) { return envOn > 0. && all(greaterThan(q, boxMin - .15)) && all(lessThan(q, boxMax + .15)); }
vec3 round_(vec3 q, vec3 R, float blur) {
  vec3 far = max((boxMax - q) / R, (boxMin - q) / R);
  return textureLod(env, q + R * max(0., min(far.x, min(far.y, far.z))) - boxAt, blur).rgb;
}`;
const SURFACE = `${SHADE}${HEAD}${ROOM}
uniform sampler2D light; uniform vec3 color; uniform float gloss, rough, metal, code, low, stops; varying vec2 l; varying vec3 p, n;
void main() {
  vec3 N = normalize(n), c = patterned(color); float g = gloss;
  vec3 e = exp2(texture2D(light, l).rgb * stops + low), o = c * e;
  if (raw > 0.) { gl_FragColor = vec4(raw > 1.5 ? e : o, code); return; }
  if (g > 0.) {
    vec3 v = normalize(p - cameraPosition), R = reflect(v, N), F0 = mix(vec3(.04), c, metal);
    vec3 F = F0 + (max(vec3(1. - rough), F0) - F0) * pow(1. - max(dot(-v, N), 0.), 5.);
    vec3 seen = vec3(dot(e, vec3(.33))) * .35;
    if (within(p)) seen = mix(seen, round_(p, R + 1e-5, rough * 8.), envOn);
    o = o * (1. - metal) + F * seen;
  }
  if (code < .9) o *= open;
  gl_FragColor = vec4(o, 1.);${FILM}
}`;
const GLASS = `varying vec3 p, n; ${SKY}${HEAD}${ROOM}
void main() {
  vec3 v = normalize(p - cameraPosition), N = normalize(n); if (dot(v, N) > 0.) N = -N;
  float F = .04 + .96 * pow(1. - dot(-v, N), 5.); vec3 R = reflect(v, N);
  // Two sides to a pane.
  gl_FragColor = vec4(within(cameraPosition) ? round_(p, R + 1e-5, 0.) * envOn : sky(R), clamp(2. * F / (1. + F), 0., .9));${FILM}
}`;
// What gives light: a lamp's shade or glass.
const GLOW = `${HEAD}uniform vec3 glow; void main() { if (raw > 0.) { gl_FragColor = vec4(glow, 1.); return; } gl_FragColor = vec4(glow, 1.);${FILM} }`;
const DOME = { v: `varying vec3 d; void main() { d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`, f: `varying vec3 d; ${SKY}${HEAD} void main() { vec3 c = sky(normalize(d)); if (raw > 0.) { gl_FragColor = vec4(c, 0.); return; } gl_FragColor = vec4(c * open, 1.);${FILM} }` };

// What stands in the open: seen from a room, it is much brighter than the room.
const OPEN = /^(site|neighbours)\/|^outside\/(walls|roof|ridges|pots|flues|eaves|gutters|steps)/;
// How much of the colour of the light our eyes get used to, by day and with the lamps on.
const USED_TO = 0.75, USED_TO_LAMPS = 0.45;

// `at` is the folder the render service left the walk in; `rooms`, `cuts` and `storeys` are the
// engine's scene's. Ready as soon as the ground floor and the outside are; the other floors follow.
export async function openWalk(at, { rooms, cuts, storeys }) {
  const get = async (f) => { const r = await fetch(at + f); if (!r.ok) throw new Error("The walkthrough could not be loaded. Try again."); return r; };
  const picture = (f) => new THREE.TextureLoader().loadAsync(at + f).catch(() => { throw new Error("The walkthrough could not be loaded. Try again."); });
  const plain = (t) => { t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; t.colorSpace = THREE.NoColorSpace; return t; };
  const floor = async (n) => { const [points, light] = await Promise.all([get(`walk${n}.bin`).then((r) => r.arrayBuffer()), picture(`house${n}.webp`)]); return { points, light: plain(light) }; };
  const [model, ground, site, skyAll] = await Promise.all([get("walk.json").then((r) => r.json()), floor(0), picture("site.webp").then(plain), picture("sky.webp").then(plain)]);
  skyAll.wrapS = THREE.RepeatWrapping;
  const cube = new THREE.WebGLCubeRenderTarget(128, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  // The same for everything drawn, so shared.
  const vec = () => ({ value: new THREE.Vector3(1, 1, 1) });
  const range = { low: { value: model.low }, stops: { value: model.stops }, white: vec(), open: vec(), raw: { value: 0 } };
  const room = { env: { value: null }, boxMin: vec(), boxMax: vec(), boxAt: vec(), envOn: { value: 0 } };

  let renderer;
  try { renderer = new THREE.WebGLRenderer({ antialias: true, stencil: true, preserveDrawingBuffer: true }); }
  catch { throw new Error("This browser cannot show 3D (WebGL is off or missing)."); }
  renderer.toneMapping = THREE.AgXToneMapping;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  const canvas = renderer.domElement;
  canvas.tabIndex = 0;
  canvas.setAttribute("aria-label", "Your house, to walk round");
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(65, 1, 0.05, 600);
  camera.up.set(0, 0, 1); // the engine's z is up
  scene.add(new THREE.Mesh(new THREE.SphereGeometry(300, 24, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, uniforms: { skyAll: { value: skyAll }, ...range }, vertexShader: DOME.v, fragmentShader: DOME.f })));

  const solid = [], shell = [], floors = [], panes = [], pictures = [site, skyAll], waits = [], seen = [], lit = new THREE.Group();
  scene.add(lit);
  // One part of the house, from its floor's file.
  function part(m, { points, light: house }) {
    const a = new THREE.InterleavedBuffer(new Float32Array(points, m.at, m.count * 8), 8), g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.InterleavedBufferAttribute(a, 3, 0));
    g.setAttribute("normal", new THREE.InterleavedBufferAttribute(a, 3, 3));
    g.setAttribute("at", new THREE.InterleavedBufferAttribute(a, 2, 6));
    const clear = m.opacity < 1, drawn = surface(m);
    waits.push(drawn.ready);
    const mat = clear
      ? new THREE.ShaderMaterial({ vertexShader: VERTEX, fragmentShader: GLASS, uniforms: { skyAll: { value: skyAll }, ...range, ...room }, transparent: true, depthWrite: false, side: THREE.DoubleSide })
      : m.glow ? new THREE.ShaderMaterial({ vertexShader: VERTEX, fragmentShader: GLOW, uniforms: { ...range, glow: { value: new THREE.Vector3(...m.glow) } } })
      : new THREE.ShaderMaterial({ vertexShader: VERTEX, fragmentShader: SURFACE, uniforms: {
        light: { value: m.light === "site" ? site : house }, ...range, ...room,
        color: { value: new THREE.Color(m.color) }, gloss: { value: m.rough < 0.5 ? 1 : 0 }, rough: { value: m.rough }, metal: { value: m.metal ? 1 : 0 },
        // Indoors, the house's own outside, and all else in the open; the sky is 0.
        code: { value: !OPEN.test(`${m.layer}/${m.name}`) ? 1 : m.layer === "outside" ? 0.25 : 0.5 }, ...drawn.uniforms,
      } });
    const o = new THREE.Mesh(g, mat);
    o.name = m.name;
    if (!/glow|lamps/.test(m.name)) seen.push(o);
    if (clear) { o.renderOrder = 1; panes.push(o); }
    scene.add(o);
    // Doors open as you come to them: they never stop you.
    if (!/doors|handles|panes|glow|lamps|rug|^(beds|paving)$/.test(m.name)) {
      solid.push(o);
      // What a room ends at, when its reflections look for its walls.
      if (!isExample(m.name)) shell.push(o);
    }
    if (/^(floors|treads|lawn|ground|slab|steps|paving|beds)$/.test(m.name)) floors.push(o);
  }

  const here = new Set();
  let gone = false, heard = {};
  const settled = new Promise((ok) => { heard.ready = ok; });
  function put(n, file) {
    pictures.push(file.light);
    for (const m of model.parts) if (m.file === n) part(m, file);
    here.add(model.storeys[n]);
  }
  put(0, ground);
  await Promise.all(waits);
  // The other floors, one after another.
  const loaded = (async () => {
    await settled; // not before there is someone to tell
    for (let n = 1; n < model.storeys.length; n++) {
      const file = await floor(n).catch(() => null);
      if (gone) return file?.light.dispose();
      if (file) { put(n, file); mirrored = false; fresh = true; }
      heard.floor?.(model.storeys[n], !!file);
    }
  })();

  // ---- where you are, and walking
  const V = THREE.Vector3, ray = new THREE.Raycaster(), keys = new Set();
  let from = null, room_ = null; // the view from above: {storey, x, y, high}; and the room you are in
  let yaw = 0, pitch = -0.08, goal = null, exposure = 1, target = 1, fresh = true;
  const aim = () => { camera.lookAt(camera.position.clone().add(new V(Math.cos(yaw) * Math.cos(pitch), Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch)))); fresh = true; };
  const hit = (from, dir, far, what) => { ray.set(from, dir); ray.far = far; return ray.intersectObjects(what, false)[0]; };
  function move(dx, dy) {
    const was = camera.position.clone();
    for (const [axis, d] of [["x", dx], ["y", dy]]) {
      if (!d) continue;
      const dir = new V(axis === "x" ? Math.sign(d) : 0, axis === "y" ? Math.sign(d) : 0, 0);
      // At eye, waist and knee height; each way on its own, so you slide along a wall.
      const stopped = [0, -0.7, -1.15].some((lift) => { const f = camera.position.clone(); f.z += lift; return hit(f, dir, Math.abs(d) + 0.22, solid); });
      if (!stopped) camera.position[axis] += d;
    }
    // Stand on what is underfoot: up or down a stair, never through a floor.
    const f = camera.position.clone();
    f.z -= EYE - 0.45;
    const under = hit(f, new V(0, 0, -1), 4, floors);
    // Nobody steps off an edge: at the head of the stairs, the next floor may still be on its way.
    if (!under || under.point.z + EYE < goal - 1) camera.position.copy(was);
    else goal = under.point.z + EYE;
  }
  const thumb = [0, 0]; // the stick: right, forward
  function walk(dt) {
    const on = (...k) => (k.some((x) => keys.has(x)) ? 1 : 0);
    if (from) return;
    const f = on("w", "arrowup") - on("s", "arrowdown") + thumb[1], t = on("q") - on("e") - thumb[0], turn = on("a", "arrowleft") - on("d", "arrowright");
    if (!f && !t && !turn && Math.abs(goal - camera.position.z) < 0.001) return;
    yaw += turn * dt * 1.4;
    const v = 1.4 * dt;
    if (f || t) move((Math.cos(yaw) * f - Math.sin(yaw) * t) * v, (Math.sin(yaw) * f + Math.cos(yaw) * t) * v);
    camera.position.z += (goal - camera.position.z) * Math.min(1, dt * 9);
    aim();
  }

  // Your eyes settle to the light, as the still pictures' meter does: to how bright it is, to
  // its colour, and to the garden through the window as well as the room.
  const small = new THREE.WebGLRenderTarget(48, 30, { type: THREE.HalfFloatType });
  const white = new V(1, 1, 1), open = new V(1, 1, 1);
  function plainly(kind, draw) {
    const film = renderer.toneMapping;
    renderer.toneMapping = THREE.NoToneMapping;
    range.raw.value = kind;
    for (const o of panes) o.visible = false;
    tops.visible = false;
    draw();
    for (const o of panes) o.visible = true;
    tops.visible = !!from;
    range.raw.value = 0;
    renderer.toneMapping = film;
    renderer.setRenderTarget(null);
  }
  function numbers(kind) {
    const px = new Uint16Array(48 * 30 * 4);
    plainly(kind, () => { renderer.setRenderTarget(small); renderer.render(scene, from ? over : camera); renderer.readRenderTargetPixels(small, 0, 0, 48, 30, px); });
    return Float32Array.from(px, THREE.DataUtils.fromHalfFloat);
  }
  const middle = (a, part = 0.5) => a.sort((x, y) => x - y)[Math.floor(a.length * part)];
  function meter() {
    const seen = numbers(1), fell = numbers(2), inside = !!from || !!hit(camera.position, new V(0, 0, 1), 12, solid);
    const all = Array.from({ length: seen.length / 4 }, (_, i) => i * 4), code = (i) => seen[i + 3];
    const bright = (is, part) => Math.max(1e-6, middle(is.map((i) => 0.2126 * seen[i] + 0.7152 * seen[i + 1] + 0.0722 * seen[i + 2]), part) || 0);
    const colour = (is, used) => {
      is = is.filter((i) => code(i) > 0.1);
      if (is.length < 20) return new V(1, 1, 1);
      const c = [0, 1, 2].map((k) => middle(is.map((i) => fell[i + k] / (fell[i] + fell[i + 1] + fell[i + 2] + 1e-9))));
      return new V(...c.map((x) => Math.min(3, Math.max(0.3, 1 + used * (x / c[1] - 1)))));
    };
    const away = all.filter((i) => code(i) < 0.9), shell = all.filter((i) => code(i) > 0.1 && code(i) < 0.4);
    let here = all.filter((i) => (inside ? code(i) > 0.9 : code(i) > 0.1));
    if (here.length < 160) here = all;
    // After sunset it stays darker, most of all under the open sky.
    const key = !model.dusk ? 0.36 : inside ? 0.25 : 0.1;
    target = Math.min(400, Math.max(0.002, key / bright(here)));
    white.copy(colour(here, model.dusk ? USED_TO_LAMPS : USED_TO));
    if (!inside && shell.length > 160) white.add(colour(shell, USED_TO)).multiplyScalar(0.5);
    open.set(1, 1, 1);
    if (inside && away.length) {
      const there = away.filter((i) => code(i) > 0.1);
      // By its brighter parts: a shaded fence must not leave the lawn white.
      const k = 2 * key / (bright(there.length > 20 ? there : away, 0.75) * target);
      open.copy(white).divide(colour(away, USED_TO)).multiplyScalar(k).clampScalar(0.005, 1);
    }
  }
  const settle = (by) => {
    exposure += (target - exposure) * by;
    range.white.value.lerp(white, by);
    range.open.value.lerp(open, by);
    room.envOn.value += ((mirrored ? 1 : 0) - room.envOn.value) * Math.min(1, by * 2);
  };

  // The room you are in, found by looking for its walls, and a picture from the middle of it
  // for whatever shines there. Taken once on coming into a room, so a phone can keep up.
  let mirrored = false;
  const eye = new THREE.CubeCamera(0.05, 400, cube);
  function mirror() {
    if (from) { mirrored = false; return; }
    const c = camera.position, reach = (x, y, z) => hit(c, new V(x, y, z), 12, shell)?.distance;
    const lo = room.boxMin.value, hi = room.boxMax.value;
    if (mirrored && c.x > lo.x && c.x < hi.x && c.y > lo.y && c.y < hi.y && c.z > lo.z && c.z < hi.z) return;
    const up = reach(0, 0, 1), down = reach(0, 0, -1), sides = [reach(-1, 0, 0), reach(1, 0, 0), reach(0, -1, 0), reach(0, 1, 0)];
    mirrored = !!up && !!down && sides.every(Boolean);
    if (!mirrored) return;
    lo.set(c.x - sides[0], c.y - sides[2], c.z - down);
    hi.set(c.x + sides[1], c.y + sides[3], c.z + up);
    room.boxAt.value.set((lo.x + hi.x) / 2, (lo.y + hi.y) / 2, c.z);
    eye.position.copy(room.boxAt.value);
    room.env.value = null; // never read while it is being made
    plainly(1, () => eye.update(renderer, scene));
    room.env.value = cube.texture;
    room.envOn.value = 0;
  }

  let onpick = null;
  // ---- from above: a storey cut through about 2 m up, looked straight down on. What is nearer
  // than the cut is simply not drawn, and the tops of the walls are filled in dark.
  const over = new THREE.PerspectiveCamera(28, 1, 1, 100), tops = new THREE.Group();
  over.up.set(0, 1, 0);
  tops.visible = false;
  scene.add(tops);
  const cutOf = (storey) => cuts.find((c) => c.storey === storey);
  const always = { depthTest: false, depthWrite: false, toneMapped: false, side: THREE.DoubleSide };
  let order = 10;
  // Walls are dark: what is within BAND metres of a face, so any up to twice that thick is dark
  // right through. What is deeper in than that (roof space, say) is hollow, and left pale.
  const BAND = 0.2, HOLLOW = "#d3d2cc";
  const onTop = (storey, shape, look) => {
    const o = new THREE.Mesh(shape, new THREE.MeshBasicMaterial({ ...always, ...look }));
    o.renderOrder = order++;
    o.frustumCulled = false;
    o.userData.storey = storey;
    tops.add(o);
    return o;
  };
  const sheet = (storey, [x0, y0, x1, y1], z, look) => onTop(storey, new THREE.PlaneGeometry(x1 - x0, y1 - y0), look).position.set((x0 + x1) / 2, (y0 + y1) / 2, z);
  for (const c of cuts) {
    const z = c.at * MM - 0.002;
    for (const [lines, color, edge] of [[c.next, "#aeb0b2"], [c.lines, HOLLOW, "#2c2d33"]]) {
      // Every line of the outline makes a triangle with one corner of the plan; a dot covered an
      // odd number of times is in a wall.
      const at = [], x = [], y = [], near = [];
      for (let i = 0; i < lines.length; i += 4) {
        const [ax, ay, bx, by] = lines.slice(i, i + 4).map((v) => v * MM);
        at.push(lines[0] * MM, lines[1] * MM, z, ax, ay, z, bx, by, z);
        x.push(ax, bx); y.push(ay, by);
        // The band along this face, a little past its ends.
        const long = Math.hypot(bx - ax, by - ay) || 1, u = ((bx - ax) / long) * BAND, v = ((by - ay) / long) * BAND;
        const [p, q, m, n] = [[ax - u - v, ay - v + u], [bx + u - v, by + v + u], [bx + u + v, by + v - u], [ax - u + v, ay - v - u]].map((k) => [...k, z]);
        near.push(...p, ...q, ...m, ...p, ...m, ...n);
      }
      if (!at.length) continue;
      onTop(c.storey, new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(at, 3)), { colorWrite: false, stencilWrite: true, stencilFunc: THREE.AlwaysStencilFunc, stencilZPass: THREE.InvertStencilOp });
const all = [Math.min(...x) - 0.5, Math.min(...y) - 0.5, Math.max(...x) + 0.5, Math.max(...y) + 0.5];
      const within = { stencilWrite: true, stencilFunc: THREE.NotEqualStencilFunc, stencilRef: 0 };
      sheet(c.storey, all, z, { ...within, color });
      if (edge) onTop(c.storey, new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(near, 3)), { ...within, color: edge });
      sheet(c.storey, all, z, { ...within, colorWrite: false, stencilZPass: THREE.ZeroStencilOp });
    }
    // A part whose inside nobody has described is left plain.
    for (const b of c.blank) sheet(c.storey, b.floor[0].map((v) => v * MM), z, { color: HOLLOW });
  }
  const TAN = Math.tan((over.fov / 2) * Math.PI / 180);
  const levelOf = (storey) => storeys.find((t) => t.name === storey);
  function settleOver() {
    const top = cutOf(from.storey).at * MM;
    over.position.set(from.x, from.y, top + from.high);
    over.near = from.high;
    over.far = from.high + 60;
    over.lookAt(from.x, from.y, 0);
    over.updateProjectionMatrix();
    fresh = true;
  }
  // Metres a dot, at a level.
  const dot = (z) => (2 * TAN * (over.position.z - z)) / canvas.clientHeight;
  const under = (px, py, z) => [from.x + (px - canvas.clientWidth / 2) * dot(z), from.y - (py - canvas.clientHeight / 2) * dot(z)];
  const placed = (x, y, z = levelOf(from.storey).floor) => { const k = dot(z * MM); return [canvas.clientWidth / 2 + (x * MM - from.x) / k, canvas.clientHeight / 2 - (y * MM - from.y) / k]; };
  const plan = (storey) => { const f = [...rooms.filter((q) => q.storey === storey), ...cutOf(storey).blank].flatMap((q) => q.floor); return [Math.min(...f.map((q) => q[0])), Math.min(...f.map((q) => q[1])), Math.max(...f.map((q) => q[2])), Math.max(...f.map((q) => q[3]))].map((v) => v * MM); };
  function fit() {
    const [x0, y0, x1, y1] = plan(from.storey);
    // Clear of the buttons along the bottom.
    const bar = Math.min(0.25, 96 / canvas.clientHeight), high = Math.max((y1 - y0 + 1.4) / (1 - bar), (x1 - x0 + 1.4) / over.aspect);
    from.x = (x0 + x1) / 2; from.y = (y0 + y1) / 2 - (high * bar) / 2;
    from.high = high / (2 * TAN);
    from.most = from.high * 2.5;
    settleOver();
  }
  // Moves so that what was under one place on the picture is under another, `by` times as big.
  function carry(ax, ay, bx, by, k) {
    const z = levelOf(from.storey).floor * MM, held = under(ax, ay, z), [x0, y0, x1, y1] = plan(from.storey);
    from.high = Math.min(from.most, Math.max(2.5, from.high / k));
    settleOver();
    const now = under(bx, by, z);
    from.x = Math.min(x1, Math.max(x0, from.x + held[0] - now[0]));
    from.y = Math.min(y1, Math.max(y0 - 2, from.y + held[1] - now[1]));
    settleOver();
  }
  canvas.addEventListener("wheel", (e) => {
    if (!from) return;
    e.preventDefault();
    carry(e.offsetX, e.offsetY, e.offsetX, e.offsetY, Math.exp(-Math.max(-100, Math.min(100, e.deltaY)) * 0.002));
  }, { passive: false });

  // ---- fingers and the mouse: one looks round, or moves the view from above; two zoom that.
  const fingers = new Map();
  let tap = null;
  const spot = (e) => { const b = canvas.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
  const pinch = () => { const [a, b] = [...fingers.values()]; return { x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2, wide: Math.max(10, Math.hypot(a[0] - b[0], a[1] - b[1])) }; };
  canvas.addEventListener("pointerdown", (e) => {
    if (fingers.size === 2) return;
    fingers.set(e.pointerId, spot(e));
    tap = fingers.size === 1 ? { at: spot(e), when: e.timeStamp } : null;
    canvas.setPointerCapture(e.pointerId);
    canvas.focus({ preventScroll: true });
  });
  canvas.addEventListener("pointermove", (e) => {
    const was = fingers.get(e.pointerId), now = spot(e);
    if (!was) return;
    if (tap && Math.hypot(now[0] - tap.at[0], now[1] - tap.at[1]) > 8) tap = null;
    if (from) {
      if (fingers.size === 2) {
        const a = pinch();
        fingers.set(e.pointerId, now);
        const b = pinch();
        return carry(a.x, a.y, b.x, b.y, b.wide / a.wide);
      }
      fingers.set(e.pointerId, now);
      if (!tap) carry(...was, ...now, 1);
      return;
    }
    fingers.set(e.pointerId, now);
    if (e.pointerId !== fingers.keys().next().value) return; // the first finger looks
    yaw -= (now[0] - was[0]) * 0.005;
    pitch = Math.max(-1.2, Math.min(1.2, pitch - (now[1] - was[1]) * 0.005));
    aim();
  });
  canvas.addEventListener("pointerup", (e) => {
    if (from && tap && fingers.has(e.pointerId) && e.timeStamp - tap.when < 600) {
      const [x, y] = under(...tap.at, levelOf(from.storey).floor * MM), q = roomAt(rooms, from.storey, x / MM, y / MM);
      if (q) heard.tap?.(q);
    }
    // Walking, a tap that does not drag picks what is under it.
    if (!from && tap && onpick && fingers.has(e.pointerId) && e.timeStamp - tap.when < 600) {
      ray.setFromCamera(new THREE.Vector2((tap.at[0] / canvas.clientWidth) * 2 - 1, 1 - (tap.at[1] / canvas.clientHeight) * 2), camera);
      ray.far = Infinity;
      const h = ray.intersectObjects(seen, false)[0];
      onpick(h ? { point: h.point.toArray().map((x) => x / MM), on: h.object.name } : null);
    }
  });
  for (const k of ["pointerup", "pointercancel"]) canvas.addEventListener(k, (e) => { fingers.delete(e.pointerId); tap = null; });
  canvas.addEventListener("keydown", (e) => {
    const k = e.key.toLowerCase();
    if (e.ctrlKey || e.metaKey || !/^(arrow(up|down|left|right)|[wasdqe])$/.test(k)) return;
    keys.add(k);
    e.preventDefault();
  });
  canvas.addEventListener("keyup", (e) => keys.delete(e.key.toLowerCase()));
  canvas.addEventListener("blur", () => keys.clear());

  const sized = new ResizeObserver(() => {
    const box = canvas.parentElement;
    if (!box?.clientWidth) return;
    renderer.setSize(box.clientWidth, box.clientHeight, false);
    camera.aspect = box.clientWidth / box.clientHeight;
    camera.fov = camera.aspect < 1 ? 80 : 65;
    camera.updateProjectionMatrix();
    over.aspect = camera.aspect;
    if (from) fit();
    fresh = true;
  });
  sized.observe(canvas);

  // Drawn only when something changes, to spare a phone's battery.
  let last = performance.now(), n = 0;
  renderer.setAnimationLoop((now) => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (goal === null) return;
    walk(dt);
    const settling = Math.abs(target - exposure) > 0.01 * target || range.white.value.distanceTo(white) > 0.01 || range.open.value.distanceTo(open) > 0.01 || (mirrored && room.envOn.value < 0.98);
    if (!fresh && !settling) return;
    where();
    // The light is measured now and then while moving, and once more on stopping. From above it
    // stays as it was measured for the whole floor.
    if (from) { if (!settling) fresh = false; }
    else if (fresh && n++ % 12 === 0) { mirror(); meter(); }
    else if (!settling) { meter(); fresh = false; }
    settle(Math.min(1, dt * 3));
    renderer.toneMappingExposure = exposure;
    renderer.render(scene, from ? over : camera);
    if (from) heard.drawn?.(from.storey, placed, MM / dot(levelOf(from.storey).floor * MM));
  });

  // Which storey you are on: going up, the next one from just below its floor.
  const storey = () => {
    const feet = goal / MM - EYE * 1000 + 500;
    return storeys.filter((t) => t.floor <= feet).reduce((a, b) => (a && a.floor > b.floor ? a : b), null)?.name ?? storeys[0].name;
  };
  function where() {
    const p = camera.position, q = from ? null : roomAt(rooms, storey(), p.x / MM, p.y / MM, room_);
    if (q === room_ && !where.again) return;
    where.again = false;
    room_ = q;
    heard.room?.(q);
  }

  return {
    canvas,
    // What to tell: {floor(name, ok), room(room), tap(room), drawn(storey, place, scale)}.
    on(f) { const { ready } = heard; heard = f; where.again = true; ready(); },
    has: (name) => here.has(name),
    loaded,
    storey: () => from?.storey ?? (here.has(storey()) ? storey() : model.storeys[0]),
    get above() { return from?.storey ?? null; },
    // The view from above of a storey, or back to walking.
    look(name) {
      if (!name && !from) return;
      from = name ? { storey: name } : null;
      tops.visible = !!from;
      for (const o of tops.children) o.visible = o.userData.storey === name;
      if (from) fit();
      where.again = fresh = true;
      if (goal === null) return;
      mirror(); meter(); settle(1);
    },
    push(x, y) { thumb[0] = x; thumb[1] = y; },
    press(key, down) { if (down) keys.add(key); else keys.delete(key); },
    stand(v) {
      camera.position.set(...v.eye.map((x) => x * MM));
      goal = camera.position.z;
      yaw = Math.atan2(v.look[1] - v.eye[1], v.look[0] - v.eye[0]);
      pitch = -0.08;
      aim();
      mirror();
      meter();
      settle(1);
    },
    set onpick(f) { onpick = f; },
    // The same place in the engine's millimetres, and the outline of what is picked.
    here: () => ({ eye: camera.position.toArray().map((x) => x / MM), look: camera.position.clone().add(camera.getWorldDirection(new V())).toArray().map((x) => x / MM) }),
    mark(loops) { outline(lit, loops); fresh = true; },
    // Where you are and which way you look, to be put back there.
    at: () => ({ p: camera.position.toArray(), goal, yaw, pitch }),
    back(v) { camera.position.set(...v.p); ({ goal, yaw, pitch } = v); aim(); mirror(); meter(); settle(1); },
    // For tests: walk for some seconds, turn to a bearing, stand somewhere, say where that is.
    walkFor(key, seconds) { const path = [camera.position.toArray()]; keys.clear(); keys.add(key); for (let i = 0; i < seconds * 30; i++) { walk(1 / 30); path.push(camera.position.toArray()); } keys.clear(); return path; },
    face(to) { yaw = to; aim(); },
    put(x, y, z) { camera.position.set(x, y, z); goal = z; aim(); },
    room: () => room_,
    placed,
    get high() { return from?.high; },
    seen: () => ({ exposure, white: range.white.value.toArray(), open: range.open.value.toArray(), room: mirrored ? [room.boxMin.value.toArray(), room.boxMax.value.toArray()] : null }),
    where: () => camera.position.toArray().map((x) => +x.toFixed(2)),
    dispose() {
      gone = true;
      heard.ready?.();
      renderer.setAnimationLoop(null);
      sized.disconnect();
      scene.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); });
      for (const t of pictures) t.dispose(); small.dispose(); cube.dispose(); renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}
