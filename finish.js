// The finishes the engine gives each surface (compiler/src/scene/finish.rs), drawn the
// same way in the live 3D view and the walkthrough; render/render.py does the same for
// the still pictures. The patterns are pictures without colour (tools/patterns.py):
// mid grey is the finish's own colour.
import * as THREE from "three";

// With this script's own version, where it has one, so a new pattern is not an old one kept.
const AT = new URL("./finishes/", import.meta.url).href, VERSION = new URL(import.meta.url).search;
const loader = new THREE.TextureLoader(), kept = new Map();

function load(name) {
  if (!kept.has(name)) kept.set(name, loader.loadAsync(AT + name + ".webp" + VERSION).then((t) => {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.colorSpace = THREE.NoColorSpace;
    t.anisotropy = 8;
    return t;
  }).catch(() => { kept.delete(name); return null; })); // without its picture, a surface keeps its plain colour
  return kept.get(name);
}

const dot = (v) => { const t = new THREE.DataTexture(new Uint8Array([v, v, v, 255]), 1, 1); t.needsUpdate = true; return t; };
let mid, none;

// What a surface's shader needs. Its pattern shows once its picture is here; `ready` says when.
export function surface(m) {
  mid ??= dot(128); none ??= dot(0);
  const uniforms = {
    tone: { value: mid }, gaps: { value: none }, repeat: { value: new THREE.Vector2(1, 1) },
    gapColor: { value: new THREE.Color(m.joint || m.color) },
  };
  if (!m.pattern) return { uniforms, ready: Promise.resolve() };
  uniforms.repeat.value.set(m.size[0] / 1000, m.size[1] / 1000);
  const ready = Promise.all([load(m.pattern), m.joint ? load(m.pattern + "-joint") : null]).then(([t, j]) => {
    if (t) uniforms.tone.value = t;
    if (t && j) uniforms.gaps.value = j;
  });
  return { uniforms, ready };
}

// Where a point of a surface is in its pattern: along the level way across the surface, and
// up it. On a floor, along x and y. `p` in metres, `n` its outward side, z up.
export const PLACE = `uniform vec2 repeat; varying vec2 patternAt;
vec2 patternPlace(vec3 p, vec3 n) {
  vec3 t = abs(n.z) > .9999 ? vec3(1., 0., 0.) : normalize(vec3(-n.y, n.x, 0.));
  vec3 up = abs(n.z) > .9999 ? vec3(0., 1., 0.) : cross(n, t);
  return vec2(dot(p, t), dot(p, up)) / repeat;
}`;
// The surface's colour there, from its own colour.
export const SHADE = `uniform sampler2D tone, gaps; uniform vec3 gapColor; varying vec2 patternAt;
vec3 patterned(vec3 c) {
  return mix(c, gapColor, texture2D(gaps, patternAt).r) * pow(texture2D(tone, patternAt).r * 1.9922, 2.2);
}`;

// Draws a surface's pattern on one of three.js's own materials. Says when its picture is here.
export function patternOn(material, m) {
  if (!m.pattern) return;
  const { uniforms, ready } = surface(m);
  material.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = PLACE + "\n" + s.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\n patternAt = patternPlace(position, normal);");
    s.fragmentShader = SHADE + "\n" + s.fragmentShader.replace("#include <color_fragment>", "#include <color_fragment>\n diffuseColor.rgb = patterned(diffuseColor.rgb);");
  };
  material.customProgramCacheKey = () => "patterned";
  return ready;
}
