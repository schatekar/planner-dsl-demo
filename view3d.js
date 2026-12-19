// The 3D view: shows the scene the engine builds from the file. All the
// geometry comes from the engine (deterministic, the same as the drawings);
// this only draws it and lets the person look round.
//
// Three ways to look:
//   outside  orbit round the house and its plot
//   cutaway  roof and the storeys above taken off; look down into one storey
//   walk     stand in a room at eye height; drag to look, arrow keys or WASD to move
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";

const MM = 0.001;
const EYE = 1.6;

export function mount3d(host) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.localClippingEnabled = true;
  // Looking inside: the outside of the house is cut off at the top of the
  // storey shown, like a doll's house with its upper floors lifted away.
  const cutPlane = new THREE.Plane(new THREE.Vector3(0, 0, -1), 1000);
  host.appendChild(renderer.domElement);
  renderer.domElement.style.display = "block";
  renderer.domElement.tabIndex = 0;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color("#dfe7ec");
  const camera = new THREE.PerspectiveCamera(50, 1, 0.05, 2000);
  camera.up.set(0, 0, 1); // the engine's z is up
  scene.add(new THREE.HemisphereLight("#ffffff", "#9a9f8a", 2.2));
  const sun = new THREE.DirectionalLight("#fff6e8", 1.6);
  scene.add(sun, sun.target);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.maxPolarAngle = Math.PI * 0.495;

  let root = new THREE.Group();
  scene.add(root);
  let data = null, mode = "outside", storey = null;
  const keys = new Set();
  let look = null; // walk: {yaw, pitch}

  function build(sc) {
    scene.remove(root);
    root.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
    root = new THREE.Group();
    for (const m of sc.meshes) {
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(m.positions.map((v) => v * MM), 3));
      g.setIndex(m.indices);
      const flat = g.toNonIndexed();
      g.dispose();
      flat.computeVertexNormals();
      const glass = m.opacity < 1;
      const mat = new THREE.MeshLambertMaterial({ color: m.color, transparent: glass, opacity: m.opacity, depthWrite: !glass, side: THREE.FrontSide });
      if (m.layer === "outside") mat.clippingPlanes = [cutPlane];
      const mesh = new THREE.Mesh(flat, mat);
      mesh.userData = { layer: m.layer, name: m.name };
      if (glass) mesh.renderOrder = 1;
      root.add(mesh);
    }
    scene.add(root);
    const [cx, cy, cz] = sc.centre.map((v) => v * MM);
    const size = sc.size * MM;
    sun.position.set(cx - size * 0.6, cy - size * 0.9, size * 1.2);
    sun.target.position.set(cx, cy, 0);
  }

  function layers() {
    if (!data) return;
    const names = data.storeys.map((s) => s.name);
    const upto = storey ? names.indexOf(storey) : names.length - 1;
    for (const m of root.children) {
      const l = m.userData.layer;
      let show = true;
      if (l === "outside") show = !(mode === "cutaway" && m.userData.name === "roof");
      else if (l.startsWith("storey:")) {
        const i = names.indexOf(l.slice(7));
        // Outside, every room is there behind its windows; inside, the storeys
        // up to the one looked at.
        show = mode === "outside" ? true : mode === "cutaway" ? i <= upto : i === upto;
      }
      m.visible = show;
    }
    cut();
  }

  function cut() {
    const names = data.storeys.map((s) => s.name);
    const s = data.storeys[storey ? names.indexOf(storey) : 0];
    // Cut just under the ceiling, so the walls stand to their full height.
    cutPlane.constant = mode === "cutaway" && s ? (s.floor + s.ceiling - 5) * MM : 1000;
  }

  function frame() {
    if (!data) return;
    const [cx, cy, cz] = data.centre.map((v) => v * MM);
    const size = data.size * MM;
    const names = data.storeys.map((s) => s.name);
    const s = data.storeys[storey ? names.indexOf(storey) : 0] || { floor: 0, ceiling: 2400 };
    controls.enabled = mode !== "walk";
    if (mode === "outside") {
      controls.target.set(cx, cy, cz * 0.8);
      camera.position.set(cx - size * 0.35, cy - size * 0.75, size * 0.35);
    } else if (mode === "cutaway") {
      controls.target.set(cx, cy, s.floor * MM);
      camera.position.set(cx - size * 0.15, cy - size * 0.45, s.floor * MM + size * 0.55);
    } else {
      // Stand in a front corner of the biggest room, looking across it.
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
    const solid = root.children.filter((m) => m.visible);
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
    renderer.render(scene, camera);
  });

  function resize() {
    const w = host.clientWidth || 600, h = host.clientHeight || 400;
    renderer.setSize(w, h, false);
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe(host);
  resize();

  return {
    // A key held down or let go, for on-screen walk buttons.
    press(key, down) { if (down) keys.add(key); else keys.delete(key); },
    // A new scene from the engine; keeps the way of looking unless it is new.
    show(sc) {
      const first = !data;
      data = sc;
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
    // For tests: where the camera is and what is shown.
    debug() { return { cam: camera.position.toArray().map((v) => +v.toFixed(2)), shown: root.children.filter((m) => m.visible).map((m) => m.userData.layer + "/" + m.userData.name) }; },
    get storey() { return storey; },
    dispose() { renderer.setAnimationLoop(null); renderer.dispose(); host.innerHTML = ""; },
  };
}
