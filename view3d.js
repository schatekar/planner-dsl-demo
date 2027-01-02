// The 3D view: shows the scene the engine builds from the file. All the
// geometry comes from the engine (deterministic, the same as the drawings);
// this only draws it and lets the person look round.
//
// Three ways to look:
//   outside  orbit round the house and its plot
//   cutaway  roof and the storeys above taken off; look down into one storey
//   walk     stand in a room at eye height; drag to look, arrow keys or WASD to move
import * as THREE from "three";
import { patternOn } from "./finish.js?v=41b32c64";
import { isExample } from "./example.js?v=41b32c64";
import { material, lookOf, mountLight } from "./light3d.js?v=41b32c64";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";

const MM = 0.001;
const EYE = 1.6;

// Draws outlines over everything else, so that what is picked shows through a wall.
export function outline(group, loops) {
  for (const o of [...group.children]) { o.geometry.dispose(); o.material.dispose(); group.remove(o); }
  for (const l of loops || []) {
    const g = new THREE.BufferGeometry().setFromPoints(l.map((p) => new THREE.Vector3(...p.map((v) => v * MM))));
    const o = new THREE.LineLoop(g, new THREE.LineBasicMaterial({ color: "#e0561b", depthTest: false, toneMapped: false, transparent: true }));
    o.renderOrder = 10;
    group.add(o);
  }
}

// `plain`: for the app's new look, the house by itself on a plain colour, `{ ground, fresh, old, lawn }`:
// what is new in `fresh` and, looked down into, the cut tops of the walls in `old`. What is
// new comes from the engine with the scene (`since`), see compiler/src/scene/fresh.rs.
export function mount3d(host, plain) {
  const renderer = new THREE.WebGLRenderer({ preserveDrawingBuffer: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.localClippingEnabled = true;
  // Looking inside: the outside of the house is cut off at the top of the
  // storey shown, like a doll's house with its upper floors lifted away.
  const cutPlane = new THREE.Plane(new THREE.Vector3(0, 0, -1), 1000);
  host.appendChild(renderer.domElement);
  renderer.domElement.style.display = "block";
  renderer.domElement.tabIndex = 0;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(50, 1, 0.05, 2000);
  camera.up.set(0, 0, 1); // the engine's z is up
  const lit = mountLight(renderer, scene, camera, plain?.ground);
  const sun = new THREE.DirectionalLight("#ffffff", 0);
  scene.add(sun, sun.target);
  // The house does not move, so its shadows are worked out only when what is shown changes.
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.03;
  sun.shadow.radius = 2.5; // soft edges

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.maxPolarAngle = Math.PI * 0.495;

  let root = new THREE.Group();
  scene.add(root);
  let is = null; // how the light looks
  let fresh = null; // what is new, and the cut tops
  let data = null, mode = "outside", storey = null, chosen = null;
  const day = () => data.lights.find((l) => l.id === chosen) || data.lights[0];
  const keys = new Set();
  let furnished = true;
  let look = null; // walk: {yaw, pitch}

  function build(sc) {
    scene.remove(root);
    root.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
    root = new THREE.Group();
    const [cx, cy] = sc.centre.map((v) => v * MM);
    const size = sc.size * MM;
    // The sun is where the engine puts it, as in the realistic pictures: turned
    // clockwise from the rear of the house.
    const l = day(), turn = THREE.MathUtils.degToRad(l.turn), up = THREE.MathUtils.degToRad(Math.max(l.up, 5));
    const at = new THREE.Vector3(Math.sin(turn) * Math.cos(up), Math.cos(turn) * Math.cos(up), Math.sin(up));
    is = lookOf(l);
    lit.set(l, is, at);
    sun.color.set(is.sun[0]); sun.intensity = is.sun[1];
    sun.castShadow = is.sun[1] > 0;
    for (const m of sc.meshes) {
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(m.positions.map((v) => v * MM), 3));
      g.setIndex(m.indices);
      const flat = g.toNonIndexed();
      g.dispose();
      flat.computeVertexNormals();
      const glass = m.opacity < 1;
      const on = m.name.startsWith("glow") && (day().lamps || m.name.endsWith("always"));
      const mat = material(m, on);
      patternOn(mat, m)?.then(redraw);
      // Cut level all the way through where the tops are filled in.
      if (m.layer === "outside" || (fresh && m.layer.startsWith("storey:"))) mat.clippingPlanes = [cutPlane];
      // Only 1 mm under its floor: from far back, too close to tell which is on top.
      if (m.name === "slab") Object.assign(mat, { polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 8 });
      const mesh = new THREE.Mesh(flat, mat);
      mesh.userData = { layer: m.layer, name: m.name };
      // The fences cast shadows, as next door does; the ground has nothing to cast one on.
      mesh.castShadow = !glass && !on && !/^(lawn|ground)$/.test(m.name);
      mesh.receiveShadow = !glass;
      if (glass) mesh.renderOrder = 1;
      root.add(mesh);
    }
    if (fresh) colourIn();
    if (plain) trim();
    scene.add(root);
    // With the lamps on, one soft light a room.
    const rooms = new Map();
    if (l.lamps) for (const x of sc.lamps) rooms.set(x.room, [...(rooms.get(x.room) || []), x]);
    for (const xs of rooms.values()) {
      const mid = [0, 1].map((i) => xs.reduce((t, x) => t + x.at[i], 0) / xs.length * MM);
      const lamp = new THREE.PointLight("#ffdcb0", 9, 5, 1.4);
      lamp.position.set(...mid, Math.min(...xs.map((x) => x.bottom)) * MM - 0.6);
      lamp.userData = { lamp: true, storey: xs[0].storey };
      root.add(lamp);
    }
    sun.position.set(cx, cy, 0).addScaledVector(at, size * 1.5);
    sun.target.position.set(cx, cy, 0);
    const c = sun.shadow.camera;
    c.left = c.bottom = -size * 0.8;
    c.right = c.top = size * 0.8;
    c.near = size * 0.1;
    c.far = size * 3;
    c.updateProjectionMatrix();
  }

  // What is new, over the faces it is part of, and the tops of the walls where they are cut.
  function colourIn() {
    const add = (positions, indices, color, userData, over) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(positions.map((v) => v * MM), 3));
      if (indices) g.setIndex(indices);
      const flat = indices ? g.toNonIndexed() : g;
      flat.computeVertexNormals();
      // The tops face up, whichever way round their corners go.
      if (!indices) for (let i = 0, n = flat.attributes.normal; i < n.count; i++) n.setXYZ(i, 0, 0, 1);
      const mat = new THREE.MeshStandardMaterial({ color: new THREE.Color(color).multiplyScalar(userData.added ? 0.55 : 1), roughness: 1, emissive: color, emissiveIntensity: userData.added ? 0.25 : 0, side: indices ? THREE.FrontSide : THREE.DoubleSide, polygonOffset: over, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
      if (over) mat.clippingPlanes = [cutPlane];
      const mesh = new THREE.Mesh(flat, mat);
      mesh.userData = userData;
      mesh.receiveShadow = true;
      root.add(mesh);
    };
    for (const f of fresh.faces) add(f.positions, f.indices, plain.fresh, { layer: f.layer, name: f.name, added: true }, true);
    for (const t of fresh.tops) for (const k of ["new", "old"]) {
      const p = [];
      for (let i = 0; i < t[k].length; i += 2) p.push(t[k][i], t[k][i + 1], t.at);
      if (p.length) add(p, null, k === "new" ? plain.fresh : plain.old, { layer: "top:" + t.storey, name: "tops", added: k === "new" }, false);
    }
  }
  const PLOT = /^(lawn|paving)$/;
  // The garden as a neat base round the house, not running out of the picture.
  const ROUND = 2.2;
  const edges = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([x, y]) => new THREE.Plane(new THREE.Vector3(x, y, 0), 0));
  function trim() {
    const box = new THREE.Box3();
    for (const m of root.children) if (m.isMesh && m.userData.layer === "outside") box.expandByObject(m);
    if (box.isEmpty()) return;
    edges[0].constant = ROUND - box.min.x; edges[1].constant = box.max.x + ROUND;
    edges[2].constant = ROUND - box.min.y; edges[3].constant = box.max.y + ROUND;
    for (const m of root.children) {
      if (!m.isMesh || !PLOT.test(m.userData.name)) continue;
      m.material.clippingPlanes = edges;
      if (m.userData.name === "lawn") m.material = new THREE.MeshStandardMaterial({ color: plain.lawn, roughness: 1, side: THREE.DoubleSide, clippingPlanes: edges });
    }
  }

  function layers() {
    if (!data) return;
    const names = data.storeys.map((s) => s.name);
    const upto = storey ? names.indexOf(storey) : names.length - 1;
    for (const m of root.children) {
      if (m.userData.lamp) continue;
      const l = m.userData.layer;
      let show = true;
      if (l === "outside") show = !(mode === "cutaway" && /^(roof|ridges|pots|flues|eaves|gutters)$/.test(m.userData.name));
      else if (l.startsWith("storey:")) {
        const i = names.indexOf(l.slice(7));
        // Outside, every room is there behind its windows; inside, the storeys
        // up to the one looked at.
        show = mode === "outside" ? true : mode === "cutaway" ? i <= upto : i === upto || Math.abs(i - upto) === 1;
        // With the ceiling lifted off, the ways up through it go too.
        if (mode === "cutaway" && m.userData.name === "shafts" && i === upto) show = false;
      }
      else if (l.startsWith("top:")) show = mode === "cutaway" && l.slice(4) === names[upto];
      else if (plain) show = PLOT.test(m.userData.name);
      m.visible = show && ((plain && PLOT.test(m.userData.name)) || furnished || !isExample(m.userData.name));
      // Seen from outside, a room is dim behind its windows; looked into, it is lit. Walking,
      // the window frames are seen from the room's side.
      const inside = l.startsWith("storey:") || (mode === "walk" && /^(frames|reveals|doors)$/.test(m.userData.name));
      const clear = m.material.transparent;
      lit.on(m.material, inside, inside ? is.room[1] * (mode === "outside" ? 0.3 : 1) : clear && mode === "walk" ? is.sky * 0.25 : is.sky);
    }
    cut();
    redraw();
    renderer.shadowMap.needsUpdate = true;
  }

  function cut() {
    const names = data.storeys.map((s) => s.name);
    const s = data.storeys[storey ? names.indexOf(storey) : 0];
    // Cut just under the ceiling, so the walls stand to their full height.
    const top = fresh?.tops.find((t) => t.storey === s?.name);
    cutPlane.constant = mode === "cutaway" && s ? (top ? top.at : s.floor + s.ceiling - 5) * MM : 1000;
  }

  function frame() {
    if (!data) return;
    const [cx, cy, cz] = data.centre.map((v) => v * MM);
    const size = data.size * MM;
    const names = data.storeys.map((s) => s.name);
    const s = data.storeys[storey ? names.indexOf(storey) : 0] || { floor: 0, ceiling: 2400 };
    controls.enabled = mode !== "walk";
    if (plain && mode !== "walk") return frameNew(s);
    if (mode === "outside") {
      controls.target.set(cx, cy, cz * 0.8);
      camera.position.set(cx - size * 0.35, cy - size * 0.75, size * 0.35);
    } else if (mode === "cutaway") {
      controls.target.set(cx, cy, s.floor * MM);
      camera.position.set(cx - size * 0.15, cy - size * 0.45, s.floor * MM + size * 0.55);
    } else {
      // Stand in a front corner of the biggest room, looking across it.
      const v = startView(s);
      if (v) return stand(v);
      const r = startRoom(s);
      camera.position.set(r.x0 + 0.35, r.y0 + 0.35, (s.floor * MM) + EYE);
      look = { yaw: Math.atan2(r.y1 - r.y0, r.x1 - r.x0), pitch: -0.08 };
      aim();
    }
    camera.near = mode === "walk" ? 0.05 : 0.2;
    camera.fov = mode === "walk" ? 75 : 50;
    camera.updateProjectionMatrix();
    if (mode !== "walk") controls.update();
  }

  let inset = [0, 0]; // dots covered at the top and the bottom
  // The whole house as large as it goes, seen from the side most of the new part is on.
  function frameNew(s) {
    const box = new THREE.Box3(), of = new THREE.Vector3(), mid = new THREE.Vector3(), p = new THREE.Vector3();
    let n = 0;
    for (const m of root.children) {
      if (!m.isMesh || m.userData.layer !== "outside") continue;
      const at = m.geometry.attributes.position;
      for (let i = 0; i < at.count; i++) {
        p.fromBufferAttribute(at, i);
        if (p.z > cutPlane.constant) continue;
        box.expandByPoint(p);
        if (m.userData.added) { of.add(p); n++; }
      }
    }
    if (box.isEmpty()) return;
    // Part of the base too, so the house doesn't stand at the very edge.
    box.min.x -= ROUND / 2; box.min.y -= ROUND / 2; box.max.x += ROUND / 2; box.max.y += ROUND / 2;
    box.getCenter(mid);
    const to = n ? of.divideScalar(n).sub(mid) : of.set(0, 0, 0);
    // From the back, unless nothing is new or it is mostly at the front.
    const deep = n && to.y > -0.5 ? 1 : -1;
    const wide = Math.abs(to.x) > 0.3 ? Math.sign(to.x) : 1;
    const from = new THREE.Vector3(wide * 0.55, deep, mode === "cutaway" ? 1.35 : 0.6).normalize();
    camera.fov = 30;
    camera.updateProjectionMatrix();
    // As far back as every corner needs, both ways.
    const up = new THREE.Vector3(0, 0, 1), right = new THREE.Vector3().crossVectors(up, from).normalize(), over = new THREE.Vector3().crossVectors(from, right);
    // Clear of what floats over the view at the top and the bottom.
    const high = host.clientHeight || 400, free = Math.max(0.4, 1 - (inset[0] + inset[1]) / high);
    const tan = Math.tan(THREE.MathUtils.degToRad(15));
    let back = 0;
    for (let i = 0; i < 8; i++) {
      p.set(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z).sub(mid);
      back = Math.max(back, p.dot(from) + Math.max(Math.abs(p.dot(over)) / (tan * free), Math.abs(p.dot(right)) / (tan * camera.aspect)));
    }
    controls.target.copy(mid);
    camera.position.copy(mid).addScaledVector(from, back * 1.04);
    controls.update();
  }

  // Where the engine would stand to look at the biggest room on a storey.
  function startView(s) {
    const r = startRoom(s);
    const inside = (v) => v.eye[0] * MM >= r.x0 && v.eye[0] * MM <= r.x1 && v.eye[1] * MM >= r.y0 && v.eye[1] * MM <= r.y1;
    return (data.views || []).find((v) => v.storey === s.name && inside(v));
  }

  function stand(v) {
    camera.position.set(...v.eye.map((x) => x * MM));
    look = { yaw: Math.atan2(v.look[1] - v.eye[1], v.look[0] - v.eye[0]), pitch: -0.08 };
    camera.near = 0.05;
    camera.fov = 75;
    camera.updateProjectionMatrix();
    aim();
  }

  // The middle of the biggest floor patch on a storey.
  function startRoom(s) {
    let best = null;
    for (const m of data.meshes) {
      if (m.layer !== "storey:" + s.name || m.name !== "floors") continue;
      for (let i = 0; i < m.indices.length; i += 6) {
        const ps = [m.indices[i], m.indices[i + 1], m.indices[i + 2]].map((k) => [m.positions[k * 3], m.positions[k * 3 + 1]]);
        const xs = ps.map((p) => p[0]), ys = ps.map((p) => p[1]);
        const area = (Math.max(...xs) - Math.min(...xs)) * (Math.max(...ys) - Math.min(...ys));
        if (!best || area > best.area) best = { area, x0: Math.min(...xs) * MM, y0: Math.min(...ys) * MM, x1: Math.max(...xs) * MM, y1: Math.max(...ys) * MM };
      }
    }
    const [cx, cy] = data.centre.map((v) => v * MM);
    return best || { x0: cx - 1, y0: cy - 1, x1: cx + 1, y1: cy + 1 };
  }

  function aim() {
    const d = new THREE.Vector3(Math.cos(look.yaw) * Math.cos(look.pitch), Math.sin(look.yaw) * Math.cos(look.pitch), Math.sin(look.pitch));
    camera.lookAt(camera.position.clone().add(d));
  }

  // Walking: drag to look round; keys to move, kept inside by nothing but care.
  let drag = null;
  renderer.domElement.addEventListener("pointerdown", (e) => { if (mode === "walk") { drag = [e.clientX, e.clientY]; renderer.domElement.setPointerCapture(e.pointerId); renderer.domElement.focus(); } });
  renderer.domElement.addEventListener("pointermove", (e) => {
    if (mode !== "walk" || !drag) return;
    look.yaw -= (e.clientX - drag[0]) * 0.005;
    look.pitch = Math.max(-1.2, Math.min(1.2, look.pitch - (e.clientY - drag[1]) * 0.005));
    drag = [e.clientX, e.clientY];
    aim();
  });
  renderer.domElement.addEventListener("pointerup", () => { drag = null; });
  renderer.domElement.addEventListener("keydown", (e) => { if (mode === "walk") { keys.add(e.key.toLowerCase()); e.preventDefault(); } });
  renderer.domElement.addEventListener("keyup", (e) => keys.delete(e.key.toLowerCase()));
  renderer.domElement.addEventListener("blur", () => keys.clear());

  // Moves the walking eye along one axis unless something solid is within reach,
  // looking at eye height and at knee height (below a window's sill).
  const ray = new THREE.Raycaster();
  const CLEAR = 0.3;
  function step(axis, d) {
    if (!d) return;
    const dir = new THREE.Vector3(axis === "x" ? Math.sign(d) : 0, axis === "y" ? Math.sign(d) : 0, 0);
    const solid = root.children.filter((m) => m.isMesh && m.visible && !/^(glow|lamps)/.test(m.userData.name));
    for (const lift of [0, 0.5 - EYE]) {
      const from = camera.position.clone();
      from.z += lift;
      ray.set(from, dir);
      ray.far = Math.abs(d) + CLEAR;
      if (ray.intersectObjects(solid, false).length) return;
    }
    camera.position[axis] += d;
  }

  let last = performance.now();
  renderer.setAnimationLoop((now) => {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (mode === "walk" && look) {
      const f = (keys.has("w") || keys.has("arrowup") ? 1 : 0) - (keys.has("s") || keys.has("arrowdown") ? 1 : 0);
      const t = (keys.has("q") ? 1 : 0) - (keys.has("e") ? 1 : 0);
      const turn = (keys.has("a") || keys.has("arrowleft") ? 1 : 0) - (keys.has("d") || keys.has("arrowright") ? 1 : 0);
      look.yaw += turn * dt * 1.4;
      const v = 1.4 * dt;
      // Walls, glass and fittings stop you; each axis on its own, so you slide along a wall.
      step("x", (Math.cos(look.yaw) * f - Math.sin(look.yaw) * t) * v);
      step("y", (Math.sin(look.yaw) * f + Math.cos(look.yaw) * t) * v);
      aim();
    } else controls.update();
    draw(now);
  });

  // A click (not a drag) picks what is under it: its place in the engine's
  // millimetres and the mesh it is on, for the engine to name.
  let down = null, onpick = null, onframe = null;
  renderer.domElement.addEventListener("pointerdown", (e) => { down = e.isPrimary ? [e.clientX, e.clientY, e.timeStamp] : null; });
  renderer.domElement.addEventListener("pointerup", (e) => {
    if (!down || !data || !onpick || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6 || e.timeStamp - down[2] > 700) return;
    const b = renderer.domElement.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2(((e.clientX - b.left) / b.width) * 2 - 1, 1 - ((e.clientY - b.top) / b.height) * 2), camera);
    ray.far = Infinity;
    const seen = root.children.filter((m) => m.isMesh && m.visible && !/^(glow|lamps)/.test(m.userData.name));
    // What is cut away is not there to be clicked.
    const hit = ray.intersectObjects(seen, false).find((h) => h.object.userData.layer !== "outside" || h.point.z <= cutPlane.constant);
    onpick(hit ? { point: hit.point.toArray().map((v) => v / MM), on: hit.object.userData.name } : null);
  });
  const marks = new THREE.Group();
  scene.add(marks);
  // Drawn only when something has changed. While the view moves, a device too slow for all
  // of it leaves out the soft shading, and then half the detail; both are back as soon as
  // the view is still.
  const SLOW = 45, STILL = 150; // thousandths of a second: a frame, and before the view counts as still
  let changed = true, was = [], movedAt = 0, spare = 0, times = [], owed = false;
  const drawn = { count: 0, whole: true };
  function redraw() { changed = true; }
  function draw(now) {
    if (!data) return;
    camera.updateMatrixWorld();
    // The controls work the camera out afresh each time, so a still one differs by a hair.
    const seen = [...camera.matrixWorld.elements, ...camera.projectionMatrix.elements];
    const moved = seen.some((v, i) => !(Math.abs(v - was[i]) < 1e-5));
    if (moved) was = seen;
    if (moved) {
      // The first frames after a change carry its own work, not the drawing's.
      if (changed || now - movedAt > STILL * 3) times = [];
      else times.push(now - movedAt);
      movedAt = now;
      if (times.length >= 12) {
        const mid = times.sort((a, b) => a - b)[6];
        times = [];
        if (mid > SLOW && spare < 2) spare++;
      }
    } else if (!changed && !(owed && now - movedAt > STILL)) return;
    const moving = moved && !changed;
    owed = moving && spare > 0;
    changed = false;
    drawn.count++; drawn.whole = !owed;
    const inside = mode === "walk";
    if (plain && !inside) {
      // From far back, a nearest distance to match, or the shading in corners shows as stripes.
      const near = Math.max(0.2, camera.position.distanceTo(controls.target) * 0.25);
      if (Math.abs(near - camera.near) > near * 0.05) { camera.near = near; camera.updateProjectionMatrix(); }
    }
    lit.draw({ exposure: is.exposure * (inside && !day().lamps ? 1.6 : 1), reach: inside ? 0.6 : 0.9, shaded: !(moving && spare > 0), half: moving && spare > 1 });
    onframe?.();
  }
  renderer.domElement.addEventListener("webglcontextrestored", redraw);

  function resize() {
    const w = host.clientWidth || 600, h = host.clientHeight || 400;
    renderer.setSize(w, h, false);
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
    camera.aspect = w / h;
    if (plain) camera.setViewOffset(w, h, 0, (inset[1] - inset[0]) / 2, w, h);
    camera.updateProjectionMatrix();
    lit.resize(renderer.domElement.width, renderer.domElement.height);
    redraw();
  }
  new ResizeObserver(resize).observe(host);
  resize();

  return {
    // A key held down or let go, for on-screen walk buttons.
    press(key, down) { if (down) keys.add(key); else keys.delete(key); },
    // Which of the lights to show the next scene in, by its id.
    light(id) { chosen = id; },
    // How much of the view is covered at its top and bottom, in dots, to keep the house clear of.
    inset(top, bottom) { inset = [top, bottom]; resize(); if (data) frame(); },
    // With the example furniture and planting, or without.
    dress(on) { furnished = on; },
    // A new scene from the engine; keeps the way of looking unless it is new.
    show(sc, added) {
      const first = !data;
      data = sc; fresh = (plain && added) || null;
      if (!storey || !sc.storeys.some((s) => s.name === storey)) storey = sc.storeys[0]?.name ?? null;
      build(sc);
      layers();
      if (first) frame();
    },
    set(m, st) {
      if (m) mode = m;
      if (st !== undefined) storey = st;
      layers();
      frame();
    },
    // Walking: stand where a view of a room is taken from.
    stand(v) {
      storey = v.storey;
      layers();
      stand(v);
    },
    // Look at the house from one side: front, rear, left, right or above.
    from(side) {
      if (!data || mode === "walk") return;
      const [cx, cy, cz] = data.centre.map((v) => v * MM);
      const d = data.size * MM * 0.85;
      const at = { front: [-0.35, -1, 0.45], rear: [0.35, 1, 0.45], left: [-1, 0.3, 0.45], right: [1, -0.3, 0.45], above: [0, -0.05, 1.3] }[side];
      if (!at) return;
      const v = new THREE.Vector3(...at).normalize().multiplyScalar(d);
      controls.target.set(cx, cy, mode === "cutaway" ? 0 : cz * 0.8);
      camera.position.set(cx + v.x, cy + v.y, v.z + (mode === "cutaway" ? 0 : cz * 0.4));
      controls.update();
    },
    get mode() { return mode; },
    // Called with what is clicked, or null for the sky.
    set onpick(f) { onpick = f; },
    // Called after each picture is drawn, to keep what lies over the view in its place.
    set onframe(f) { onframe = f; redraw(); },
    // Where the person is, for the engine: standing somewhere, or looking down into a floor.
    here() {
      if (!data) return {};
      if (mode === "cutaway") return { down: storey };
      const d = camera.getWorldDirection(new THREE.Vector3());
      return { eye: camera.position.toArray().map((v) => v / MM), look: camera.position.clone().add(d).toArray().map((v) => v / MM) };
    },
    // Lights up the outline of a thing: loops of points in the engine's millimetres.
    mark(loops) { outline(marks, loops); redraw(); },
    // For tests: where the camera is and what is shown.
    // For tests: a figure that changes with the shape of what is shown.
    shape() { return root.children.reduce((t, m) => t + (m.isMesh ? m.geometry.attributes.position.array.reduce((a, v, i) => a + v * ((i % 7) + 1), 0) : 0), 0).toFixed(1); },
    debug() { return { cam: camera.position.toArray().map((v) => +v.toFixed(2)), shown: root.children.filter((m) => m.isMesh && m.visible && !/^(glow|lamps)/.test(m.userData.name)).map((m) => m.userData.layer + "/" + m.userData.name) }; },
    // Where a point of the engine's is on the page.
    screen(p) {
      const v = new THREE.Vector3(...p.map((x) => x * MM)).project(camera), b = renderer.domElement.getBoundingClientRect();
      return [b.left + ((v.x + 1) / 2) * b.width, b.top + ((1 - v.y) / 2) * b.height];
    },
    // For tests: how much is left out while moving (0 nothing, 1 the soft shading, 2 half the
    // detail), and how many pictures were drawn, and whether the last was whole.
    get spare() { return spare; },
    set spare(n) { spare = n; times = []; },
    get drawn() { return drawn; },
    get storey() { return storey; },
    dispose() { renderer.setAnimationLoop(null); lit.dispose(); renderer.dispose(); host.innerHTML = ""; },
  };
}
