// How the live 3D view is lit and finished: a sky that lights the house, soft shading in
// corners, and film-like brightness, so it looks like the realistic pictures (render/) but
// is drawn at once. Where the sun and the lamps are comes from the engine; only how each
// kind of light looks is here.
import * as THREE from "three";

// Each kind of light. The sky's colours straight up, at the horizon and below it (land, or
// light off the ground), and how strongly it lights the house; the sun's colour and
// strength; the same two for the light inside rooms; and the exposure.
const LOOKS = {
  clear: { up: "#6890c2", edge: "#c3d6e6", land: "#8d9279", sky: 1.15, sun: ["#fff0dc", 4.2], room: ["#f7f5f0", 0.8], exposure: 1.05 },
  low: { up: "#7296c4", edge: "#ecdcc6", land: "#85877a", sky: 1.0, sun: ["#ffc98c", 4.4], room: ["#f5f1ec", 0.65], exposure: 1.2 },
  cloudy: { up: "#c9d0d6", edge: "#dcdfe1", land: "#8a8c84", sky: 1.3, sun: ["#ffffff", 0], room: ["#f2f4f5", 0.75], exposure: 1.15 },
  dusk: { up: "#27365f", edge: "#8b86a0", land: "#30343c", sky: 1.05, sun: ["#ffffff", 0], room: ["#ffd9b0", 0.14], exposure: 1.0 },
};
export const lookOf = (l) => LOOKS[l.up < 0 ? "dusk" : l.cloudy ? "cloudy" : l.up < 20 ? "low" : "clear"];

const IN_FRONT = `varying vec3 way; void main() { way = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`;
const sphere = () => new THREE.SphereGeometry(10, 32, 24);

// The sky all round, brighter towards the sun.
function skyDome() {
  const m = new THREE.Mesh(sphere(), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthTest: false, depthWrite: false, toneMapped: false,
    uniforms: { up: { value: new THREE.Color() }, edge: { value: new THREE.Color() }, land: { value: new THREE.Color() }, sunAt: { value: new THREE.Vector3(0, 0, 1) }, glow: { value: new THREE.Color() }, pale: { value: 0 } },
    vertexShader: IN_FRONT,
    fragmentShader: `uniform vec3 up, edge, land, sunAt, glow; uniform float pale; varying vec3 way;
      void main() {
        vec3 d = normalize(way);
        vec3 c = mix(edge, up, pow(clamp(d.z, 0., 1.), .55));
        c = mix(mix(edge, land, .8), c, smoothstep(-.03, .015, d.z));
        float s = max(dot(d, sunAt), 0.);
        c += glow * (pow(s, 6.) * .12 + pow(s, 60.) * .5) * smoothstep(-.03, .05, d.z);
        gl_FragColor = vec4(mix(c, vec3(dot(c, vec3(.2126, .7152, .0722))), pale), 1.);
      }`,
  }));
  m.frustumCulled = false;
  m.renderOrder = -1;
  return m;
}

// The light inside a room: a pale ceiling, a darker floor, and more light from the front and
// the rear, where most windows are, so that walls facing different ways differ.
function roomDome() {
  return new THREE.Mesh(sphere(), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthTest: false, depthWrite: false, toneMapped: false,
    uniforms: { tint: { value: new THREE.Color() } },
    vertexShader: IN_FRONT,
    fragmentShader: `uniform vec3 tint; varying vec3 way;
      void main() {
        vec3 d = normalize(way);
        vec3 c = mix(vec3(.52, .49, .45), vec3(.62), smoothstep(-.6, .5, d.z));
        c += 1.1 * smoothstep(.55, .95, abs(d.y)) * smoothstep(-.35, .05, d.z) * (1. - smoothstep(.35, .7, d.z));
        gl_FragColor = vec4(c * tint, 1.);
      }`,
  }));
}

const SCREEN = `varying vec2 at; void main() { at = uv; gl_Position = vec4(position.xy, 0., 1.); }`;
const DEPTH = `uniform highp sampler2D depths; uniform vec2 dots; uniform mat4 back; varying vec2 at;
  // Read at the middle of a dot, or flat walls come out in streaks.
  vec3 place(vec2 p) { p = (floor(p * dots) + .5) / dots; vec4 v = back * vec4(vec3(p, texture2D(depths, p).r) * 2. - 1., 1.); return v.xyz / v.w; }`;

// Soft shading where things meet: how much of the space round each point is filled.
const CORNERS = `precision highp float; ${DEPTH}
  uniform vec2 px; uniform float reach, tall;
  void main() {
    vec2 one = 1. / dots;
    // This picture is half the size, so its dots fall between the depths' dots: onto one of them.
    vec2 here = at + .5 * one;
    if (texture2D(depths, here).r >= 1.) { gl_FragColor = vec4(1.); return; }
    vec3 p = place(here);
    // The way the surface faces, from the nearer neighbour on each side, so edges stay clean.
    vec3 l = p - place(here - vec2(one.x, 0.)), r = place(here + vec2(one.x, 0.)) - p;
    vec3 b = p - place(here - vec2(0., one.y)), t = place(here + vec2(0., one.y)) - p;
    vec3 n = normalize(cross(abs(l.z) < abs(r.z) ? l : r, abs(b.z) < abs(t.z) ? b : t));
    float wide = min(reach * tall * .5 / -p.z, .22);
    // Sixteen turns in a four by four square, which the smoothing afterwards averages out whole.
    vec2 g = mod(floor(gl_FragCoord.xy), 4.);
    float turn = 6.2832 * fract((g.x * 4. + g.y) * .4375);
    float filled = 0.;
    for (int i = 0; i < 14; i++) {
      float k = (float(i) + .5) / 14., a = float(i) * 2.399963 + turn;
      vec2 q = here + vec2(cos(a) * px.x / px.y, sin(a)) * wide * k;
      if (q != clamp(q, 0., 1.)) continue; // off the picture: nothing known there
      vec3 v = place(q) - p;
      float d = dot(v, v);
      filled += max(dot(n, v) / sqrt(d + 1e-6) - .06, 0.) * max(1. - d / (reach * reach), 0.);
    }
    gl_FragColor = vec4(vec3(clamp(1. - filled * 2.4 / 14., 0., 1.)), 1.);
  }`;

// The finished picture: the shading put on (smoothed, but not across edges), then the
// brightness and colour of film, as Blender's pictures have.
const FINISH = `precision highp float; ${DEPTH}
  uniform sampler2D picture, corners; uniform vec2 px; uniform float shaded; uniform vec4 plain;
  #include <tonemapping_pars_fragment>
  #include <colorspace_pars_fragment>
  void main() {
    vec4 seen = texture2D(picture, at);
    vec3 c = plain.a > 0. ? seen.rgb / max(seen.a, .001) : seen.rgb;
    if (shaded > 0. && texture2D(depths, at).r < 1.) {
      float z = place(at).z, sum = 0., of = 0.;
      for (int i = 0; i < 16; i++) {
        vec2 q = at + (vec2(mod(float(i), 4.), floor(float(i) / 4.)) - 1.5) * px;
        float w = exp(-abs(place(q).z - z) * 25. / max(-z * .15, 1.)) + 1e-4;
        sum += w * texture2D(corners, q).r; of += w;
      }
      c *= mix(vec3(1.), pow(vec3(sum / of), vec3(1., 1.04, 1.08)), shaded);
    }
    // The film curve pales colours and flattens them; a little of both is given back.
    c = max(mix(vec3(dot(c, vec3(.2126, .7152, .0722))), c, 1.18), 0.);
    c = 1.07 * pow(c, vec3(1.12));
    c = sRGBTransferOETF(vec4(AgXToneMapping(c), 1.)).rgb;
    // A hair of noise, so that a smooth sky does not show bands.
    c += (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) - .5) / 255.;
    // The plain colour goes in just as it is, not through the film curve.
    gl_FragColor = vec4(plain.a > 0. ? mix(plain.rgb, c, clamp(seen.a, 0., 1.)) : c, 1.);
  }`;

// What a surface is made of, as the engine says: how rough, and whether it is metal.
export function material(m, on) {
  // Brighter than anything lit by it, as a lamp is.
  if (on) return new THREE.MeshBasicMaterial({ color: new THREE.Color("#fff1d6").multiplyScalar(5) });
  if (m.opacity === 1) return new THREE.MeshStandardMaterial({ color: m.color, roughness: m.rough, metalness: m.metal ? 1 : 0, side: THREE.FrontSide, shadowSide: THREE.DoubleSide });
  // Glass: nearly clear looked through, a mirror of the sky looked along.
  const g = new THREE.MeshStandardMaterial({ color: m.color, roughness: 0.04, transparent: true, opacity: 0.1, depthWrite: false, side: THREE.FrontSide });
  g.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace("#include <opaque_fragment>", `
      float along = pow(1. - saturate(dot(normal, normalize(vViewPosition))), 5.);
      float solid = mix(diffuseColor.a, 1., .06 + .94 * along);
      outgoingLight = (totalDiffuse * diffuseColor.a + totalSpecular * 1.6) / solid;
      diffuseColor.a = solid;
      #include <opaque_fragment>`);
  };
  g.customProgramCacheKey = () => "glass";
  return g;
}

// `plain`: a colour to stand the house on instead of under a sky. It still lights it.
export function mountLight(renderer, scene, camera, plain) {
  const dome = skyDome(), room = roomDome();
  scene.add(dome);
  const clear = new THREE.Color(plain || 0);
  // Nothing behind the house: how much of each dot it covers says how much of the plain colour shows.
  if (plain) { dome.visible = false; renderer.setClearColor(0, 0); }
  const pmrem = new THREE.PMREMGenerator(renderer);
  let skyLight = null, roomLight = null, last = null;

  // Everything is drawn into a picture with real brightnesses first, and finished from there.
  const target = (samples) => {
    const t = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples });
    t.depthTexture = new THREE.DepthTexture(1, 1, THREE.UnsignedIntType);
    return t;
  };
  const full = target(4), small = target(0);
  const shade = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false });
  const pass = (fragmentShader, uniforms) => new THREE.ShaderMaterial({ vertexShader: SCREEN, fragmentShader, uniforms, depthTest: false, depthWrite: false, toneMapped: false });
  const dots = { value: new THREE.Vector2() };
  const back = { value: camera.projectionMatrixInverse };
  const corners = pass(CORNERS, { depths: { value: full.depthTexture }, dots, back, px: { value: new THREE.Vector2() }, reach: { value: 0.7 }, tall: { value: 1 } });
  // A raw shader: three.js would otherwise add its own copy of the film curves.
  const finish = new THREE.RawShaderMaterial({ vertexShader: "attribute vec3 position; attribute vec2 uv; " + SCREEN, fragmentShader: FINISH, depthTest: false, depthWrite: false,
    uniforms: { depths: { value: null }, dots, back, picture: { value: null }, corners: { value: shade.texture }, px: { value: new THREE.Vector2() }, shaded: { value: 0 }, plain: { value: new THREE.Vector4(...clear.clone().convertLinearToSRGB().toArray(), plain ? 1 : 0) }, toneMappingExposure: { value: 1 } } });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), corners), flat = new THREE.Scene(), eye = new THREE.Camera();
  quad.frustumCulled = false;
  flat.add(quad);
  const draw = (m, to) => { quad.material = m; renderer.setRenderTarget(to); renderer.render(flat, eye); };

  return {
    resize(w, h) {
      full.setSize(w, h);
      small.setSize(Math.ceil(w / 2), Math.ceil(h / 2));
      shade.setSize(Math.ceil(w / 2), Math.ceil(h / 2));
    },
    // The sky and the light in the rooms, worked out again only for another kind of light.
    set(l, look, sunAt) {
      const key = JSON.stringify([look, sunAt.toArray()]);
      if (key === last) return;
      last = key;
      const u = dome.material.uniforms;
      u.up.value.set(look.up); u.edge.value.set(look.edge); u.land.value.set(look.land);
      u.sunAt.value.copy(sunAt); u.glow.value.set(look.sun[0]).multiplyScalar(look.sun[1] / 4);
      room.material.uniforms.tint.value.set(look.room[0]);
      dome.position.set(0, 0, 0); // seen from its middle, not from where the eye last was
      dome.visible = true;
      const of = (d) => { const s = new THREE.Scene(); s.add(d); return pmrem.fromScene(s); };
      skyLight?.dispose(); roomLight?.dispose();
      // As light it is paler than it looks: some has already come off the ground and the street.
      u.pale.value = 0.45;
      skyLight = of(dome);
      u.pale.value = 0;
      roomLight = of(room);
      scene.add(dome);
      dome.visible = !plain;
    },
    // Which light falls on a surface: the sky's outside, the room's inside.
    on(mat, inside, strength) {
      if (!mat.isMeshStandardMaterial) return;
      mat.envMap = (inside ? roomLight : skyLight).texture;
      mat.envMapIntensity = strength;
    },
    // On a slow device, while moving: without the shading, and then at half the size too.
    draw({ exposure, reach, shaded, half }) {
      dome.position.copy(camera.position);
      const to = half ? small : full;
      dots.value.set(to.width, to.height);
      renderer.setRenderTarget(to);
      renderer.render(scene, camera);
      if (shaded) {
        corners.uniforms.px.value.set(1 / shade.width, 1 / shade.height);
        corners.uniforms.reach.value = reach;
        corners.uniforms.tall.value = camera.projectionMatrix.elements[5];
        corners.uniforms.depths.value = to.depthTexture;
        draw(corners, shade);
      }
      const u = finish.uniforms;
      u.picture.value = to.texture; u.depths.value = to.depthTexture;
      u.px.value.set(1 / shade.width, 1 / shade.height);
      u.shaded.value = shaded ? 1 : 0;
      u.toneMappingExposure.value = exposure;
      draw(finish, null);
    },
    dispose() {
      for (const x of [full, small, shade, skyLight, roomLight, pmrem, corners, finish, quad.geometry, dome.geometry, dome.material, room.geometry, room.material]) x?.dispose();
    },
  };
}
