import * as THREE from "three";
import { software } from "./device.ts";

/** Seconds that everything alive in a picture shares: wind, clouds, water, lamps. `Film` moves it on. */
export const clock = { value: 0 };
/** Which way the wind blows (x, z) and how strong it is. */
export const wind = { value: new THREE.Vector3(0.8, 0.6, 1) };
/** The light that catches the edge of characters. The light rig fills it in: which way it comes from, and its colour times its strength. */
export const edgeLight = { from: { value: new THREE.Vector3(0.3, 0.6, -0.7) }, color: { value: new THREE.Color(0, 0, 0) } };

/** How light and in which colour the air is, for smoke and dust, which have no light of their own. White in the sun, and blue and darker at night. The light rig fills it in. */
export const airLight = { value: new THREE.Color(1, 1, 1) };

/** How dark the shadows of clouds are that drift over grass, 0..1. */
export const cloudShade = { value: 0 };
/** On world surfaces a stage can set its own shade, or let daylight set it. */
export const outdoorShade = { daylight: 0, get value() { return cloudShade.value || this.daylight; } };
/** GLSL for that: a number to multiply a colour with. Needs `noise`, `time` and `clouds`. */
export const CLOUDS = "uniform float clouds; float cloudy(vec2 at) { return 1. - clouds * smoothstep(.5, .66, texture2D(noise, at * .0085 + vec2(time * .006, time * .003)).r); }";

/** The same colours on the horizon, overhead and in the water. */
export const SKY_BAND = `
vec3 skyBand(float y, vec3 horizon, vec3 mid, vec3 top) {
  return mix(mix(horizon, mid, smoothstep(0., .28, y)), top, smoothstep(.2, .85, y));
}`;

/** Use the visible sky for reflections too. The reflection holds still, so moving clouds never need another render. */
export const SKY_LIGHT = `${SKY_BAND}
uniform sampler2D noise; uniform vec3 top, mid, horizon, sun, way; uniform vec4 more; uniform float time;
vec4 nz(vec2 p) { return texture2D(noise, p); }
vec3 daylight(vec3 n, float s) {
  vec3 c = skyBand(n.y, horizon, mid, top);
  #ifndef SOFT
  // The air near the horizon is warmer on the sun side and cooler behind the viewer.
  float band = more.x * (1. - smoothstep(.02, .44, abs(n.y)));
  float across = dot(n.xz, way.xz) * band;
  c = mix(c, mid, max(0., -across) * .32) + horizon * max(0., across) * .22;
  #endif
  return c + sun * (pow(s, 6.) * .12 + pow(s, 40.) * .25) * (1. - more.w * .7);
}
vec3 cloudLayer(vec3 c, vec3 n, float s) {
  if (more.x <= 0. || n.y <= 0.) return c;
  vec2 q = n.xz / (n.y + .22) * .11 + time * vec2(.0016, .0007);
  float body = nz(q).r * .62 + nz(q * 2.7 + 7.).g * .3 + nz(q * 6.).r * .1;
  float cover = smoothstep(.66 - more.x * .2, .86 - more.x * .14, body);
  #ifdef SOFT
  float b = nz(q + way.xz * .012).r * .62 + nz(q * 2.7 + 7.).g * .3;
  vec3 lit = mix(mix(mid, horizon, .5), (vec3(1.) * .35 + sun * .72) * mix(1., .3, more.w), .55 + clamp((body - b) * 5., -.3, .45));
  #else
  // Measure the change towards the light on both scales. Thick clouds have a cool belly and a bright lip.
  float next = nz(q + way.xz * .023).r * .67 + nz(q * 2.7 + 7. + way.xz * .045).g * .33;
  float side = smoothstep(-.12, .13, body - next);
  vec3 bright = (sun * .77 + horizon * .38) * mix(1., .25, more.w);
  vec3 lit = mix(mix(mid, top, .2), bright, .18 + .78 * side);
  lit += bright * (.24 + s * s * .75) * (1. - cover) * side;
  #endif
  return mix(c, lit, cover * smoothstep(0., .16, n.y) * .9);
}`;

let noise: THREE.DataTexture | null = null;
/** Soft noise in a small texture that repeats: r large and soft, g the same but other, b fine, a round cells. Much cheaper than noise in a shader, and it never shimmers far away. */
export function noiseMap(): THREE.DataTexture {
  if (noise) return noise;
  const N = 256, data = new Uint8Array(N * N * 4);
  let s = 7;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const layer = (cells: number) => { const g = Float32Array.from({ length: cells * cells }, rnd), at = (x: number, y: number) => g[(y % cells) * cells + (x % cells)]; return (x: number, y: number) => { const u = (x / N) * cells, v = (y / N) * cells, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, p = a * a * (3 - 2 * a), q = b * b * (3 - 2 * b); return (at(i, j) * (1 - p) + at(i + 1, j) * p) * (1 - q) + (at(i, j + 1) * (1 - p) + at(i + 1, j + 1) * p) * q; }; };
  const stack = (from: number, n: number) => { const all = Array.from({ length: n }, (_, i) => layer(from << i)); return (x: number, y: number) => { let v = 0, k = 0.5, sum = 0; for (const f of all) { v += f(x, y) * k; sum += k; k *= 0.5; } return v / sum; }; };
  const C = 12, dots = Array.from({ length: C * C }, () => [rnd(), rnd()]);
  const cell = (x: number, y: number) => { const u = (x / N) * C, v = (y / N) * C, i = Math.floor(u), j = Math.floor(v); let best = 9; for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) { const d = dots[((j + b + C) % C) * C + ((i + a + C) % C)], e = (i + a + 0.15 + d[0] * 0.7 - u) ** 2 + (j + b + 0.15 + d[1] * 0.7 - v) ** 2; if (e < best) best = e; } return Math.min(1, Math.sqrt(best) * 1.15); };
  const f = [stack(4, 5), stack(5, 4), stack(32, 3), cell], lo = [1, 1, 1, 0], hi = [0, 0, 0, 1], raw = new Float32Array(N * N * 4);
  for (let i = 0, y = 0; y < N; y++) for (let x = 0; x < N; x++) for (let k = 0; k < 4; k++, i++) { const v = (raw[i] = f[k](x, y)); if (k < 3) { lo[k] = Math.min(lo[k], v); hi[k] = Math.max(hi[k], v); } }
  for (let i = 0; i < raw.length; i++) data[i] = ((raw[i] - lo[i & 3]) / (hi[i & 3] - lo[i & 3])) * 255;
  noise = new THREE.DataTexture(data, N, N);
  noise.wrapS = noise.wrapT = THREE.RepeatWrapping;
  noise.minFilter = THREE.LinearMipmapLinearFilter; noise.magFilter = THREE.LinearFilter; noise.generateMipmaps = true; noise.anisotropy = 4;
  noise.needsUpdate = true;
  return noise;
}
export const noiseUniform = { get value() { return noiseMap(); } };

export interface Patch {
  /** Says which program this is: two patches with the same key must have the same code. */
  key: string;
  uniforms?: Record<string, THREE.IUniform>;
  /** GLSL before main(), in both shaders. */
  head?: string;
  /** What each point or instance has: `attribute` lines, for the vertex shader only. */
  attributes?: string;
  /** In the vertex shader, after `transformed` is known: move the point. */
  move?: string;
  /** Instead of the normal, in the vertex shader. Set `objectNormal`. */
  bend?: string;
  /** In the vertex shader, when everything is known. */
  vertex?: string;
  /** In the fragment shader: change `diffuseColor.rgb`. */
  color?: string;
  /** Change `roughnessFactor`. Only on standard materials. */
  rough?: string;
  /** Change `normal`, in view space. */
  normal?: string;
  /** Change `totalEmissiveRadiance`. */
  light?: string;
  /** Change `outgoingLight`, when all light is in it. */
  end?: string;
  /** Change `gl_FragColor`, after everything else. */
  last?: string;
}
/** Adds a bit of shader to a normal material, so that it keeps its light, shadows and fog. Several patches on one material work together. */
export function patch<M extends THREE.Material>(m: M, p: Patch): M {
  // The same patch twice would not compile, and many shapes share a material.
  if (software || (m.userData.patches ??= []).includes(p.key)) return m;
  m.userData.patches.push(p.key);
  const before = m.onBeforeCompile, key = m.customProgramCacheKey();
  m.onBeforeCompile = (s, r) => {
    before.call(m, s, r);
    if (p.uniforms) Object.assign(s.uniforms, p.uniforms);
    const after = (code: string, chunk: string, add?: string) => (add ? code.replace(`#include <${chunk}>`, `#include <${chunk}>\n{ ${add}\n}`) : code);
    let v = s.vertexShader, f = s.fragmentShader;
    if (p.attributes) v = v.replace("void main() {", `${p.attributes}\nvoid main() {`);
    if (p.head) { v = v.replace("void main() {", `${p.head}\nvoid main() {`); f = f.replace("void main() {", `${p.head}\nvoid main() {`); }
    v = after(v, "beginnormal_vertex", p.bend); v = after(v, "begin_vertex", p.move); v = after(v, "fog_vertex", p.vertex);
    f = after(f, "color_fragment", p.color); f = after(f, "roughnessmap_fragment", p.rough); f = after(f, "normal_fragment_maps", p.normal); f = after(f, "emissivemap_fragment", p.light);
    if (p.end) f = f.replace("#include <opaque_fragment>", `{ ${p.end}\n}\n#include <opaque_fragment>`);
    f = after(f, "dithering_fragment", p.last);
    s.vertexShader = v; s.fragmentShader = f;
  };
  m.customProgramCacheKey = () => key + p.key;
  return m;
}

/** GLSL: where a point is in the world, for patterns that never stretch. Put it in `head`, and `WORLD_AT` in `vertex`. */
export const WORLD = `
varying vec3 vAt; varying vec3 vUp;`;
export const WORLD_AT = `
vec4 at_ = vec4(transformed, 1.); vec3 up_ = objectNormal;
#ifdef USE_INSTANCING
at_ = instanceMatrix * at_; up_ = mat3(instanceMatrix) * up_;
#endif
vAt = (modelMatrix * at_).xyz; vUp = normalize(mat3(modelMatrix) * up_);`;

/** A material that turns bright along its edges, on the side of the light behind. That lifts characters off the floor. */
export function rim<M extends THREE.Material>(m: M, strength = 1, width = 2.6): M {
  return patch(m, {
    key: `rim${width.toFixed(1)}`, uniforms: { rimFrom: edgeLight.from, rimColor: edgeLight.color, rimPower: { value: strength } },
    head: "uniform vec3 rimFrom, rimColor; uniform float rimPower;",
    end: `vec3 rv = normalize(vViewPosition), rl = normalize((viewMatrix * vec4(rimFrom, 0.)).xyz);
      float re = pow(1. - saturate(dot(normal, rv)), ${width.toFixed(1)}), rs = smoothstep(-.25, .7, dot(normal, rl));
      outgoingLight += rimColor * (re * rs * rimPower) * (.35 + .65 * diffuseColor.rgb);`,
  });
}

const last = new Map<string, THREE.Material>();
/**
 * Disposes of a material as soon as the next one of its kind goes. three.js throws a shader away together with the last material that
 * uses it, and making it again for the next bomb takes long enough to see. This way one always stays.
 */
export function retire(kind: string, m: THREE.Material): void { const was = last.get(kind); if (was === m) return; last.set(kind, m); was?.dispose(); }
