import * as THREE from "three";
import { solid } from "../../../../core/client/device.ts";
import { clock, noiseUniform, patch } from "../../../../core/client/shade.ts";
import { lamplit, rgb, type Kit, type Paint, type V3 } from "./kit.ts";

// What makes a funfair at night: bulbs that run, coloured light on the wood and in the sea, smoke, tents with folds, worn planks and the wet skin of a whale.
// None of it is for Low: whoever uses it checks `software` first.

const glowing = (vertexShader: string, fragmentShader: string, more: Partial<THREE.ShaderMaterialParameters> = {}): THREE.ShaderMaterial =>
  new THREE.ShaderMaterial({ uniforms: { time: clock }, vertexShader, fragmentShader, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, ...more });
function instanced(base: THREE.BufferGeometry, lists: Record<string, [number, number[]]>, n: number, material: THREE.Material): THREE.Mesh {
  const g = new THREE.InstancedBufferGeometry(); g.index = base.index; g.setAttribute("position", base.getAttribute("position"));
  for (const [name, [size, values]] of Object.entries(lists)) g.setAttribute(name, new THREE.InstancedBufferAttribute(new Float32Array(values), size));
  g.instanceCount = n; const m = new THREE.Mesh(g, material); m.frustumCulled = false; m.matrixAutoUpdate = false; return m;
}
const square = () => new THREE.PlaneGeometry(2, 2);

/** Small lamps in one draw call. Each has its own moment, so that light runs along a row: it swells and fades, it never switches off. */
export class Bulbs {
  private at: number[] = []; private tint: number[] = []; private n = 0;
  add(x: number, y: number, z: number, color: string, moment: number, size = 0.19): void { this.at.push(x, y, z, size); this.tint.push(...rgb(color), moment); this.n++; }
  /** A rope of bulbs that hangs through. Gives back the points of its wire, so that the caller can draw that. */
  swag(a: V3, b: V3, sag: number, colors: string[], count: number, from = 0): V3[] {
    const at = (t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t];
    for (let i = 0; i < count; i++) { const p = at((i + 0.5) / count); this.add(p[0], p[1] - 0.16, p[2], colors[(from + i) % colors.length], (from + i) * 0.7); }
    return [a, at(0.25), at(0.5), at(0.75), b];
  }
  mesh(): THREE.Mesh {
    return instanced(square(), { at: [4, this.at], tint: [4, this.tint] }, this.n, new THREE.ShaderMaterial({ uniforms: { time: clock }, fog: false,
      vertexShader: `attribute vec4 at, tint; uniform float time; varying vec3 c; varying vec2 q; void main() {
        float d = length(cameraPosition - at.xyz), grow = clamp(d / 55., 1., 2.6);
        // Far away they are kept large enough to be seen, and dimmer, so that they do not sparkle.
        float run = smoothstep(-.4, 1., sin(time * 2.6 - tint.w));
        c = tint.rgb * (1.25 + 2.1 * run) / mix(1., grow, .55) * mix(1., .5, smoothstep(250., 700., d)); c += vec3(.3, .25, .18) * run;
        q = position.xy; vec4 v = viewMatrix * vec4(at.xyz, 1.); v.xy += q * at.w * grow * 1.1; v.z += at.w; gl_Position = projectionMatrix * v; }`,
      // Round, whiter in the middle.
      fragmentShader: "varying vec3 c; varying vec2 q; void main() { float r = dot(q, q); if (r > 1.) discard; gl_FragColor = vec4(c * (1.2 - .5 * r) + .35 * max(0., 1. - r * 2.5), 1.); }" }));
  }
}

/** Round spots of coloured light that lie on a flat floor: [x, y, z, radius, colour, strength]. */
export function pools(list: readonly (readonly [number, number, number, number, string, number])[]): THREE.Mesh {
  return instanced(square(), { at: [4, list.flatMap((p) => [p[0], p[1], p[2], p[3]])], tint: [3, list.flatMap((p) => rgb(p[4]).map((c) => c * p[5]))] }, list.length, glowing(
    `attribute vec4 at; attribute vec3 tint; varying vec2 q; varying vec3 c; void main() { q = position.xy; vec3 p = at.xyz + vec3(position.x, 0., -position.y) * at.w;
      c = tint * (1. - smoothstep(220., 620., length(cameraPosition - p))); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }`,
    "varying vec2 q; varying vec3 c; void main() { float k = max(0., 1. - dot(q, q)); gl_FragColor = vec4(c * k * k, 1.); }", { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }));
}

/** The lights of the pier in the sea: [x, z, colour, width, length]. A broken stripe that always points at who looks. */
export function glints(list: readonly (readonly [number, number, string, number, number])[], sea: number): THREE.Mesh {
  const m = instanced(square(), { at: [4, list.flatMap((p, i) => [p[0], p[1], p[3], p[4] * (0.8 + ((i * 7) % 5) * 0.1)])], tint: [4, list.flatMap((p, i) => [...rgb(p[2]), (i * 2.39) % 6.28])] }, list.length, glowing(
    `attribute vec4 at, tint; varying vec3 c; varying vec2 q; varying float seed; void main() {
      vec2 way = normalize(cameraPosition.xz - at.xy + .001), side = vec2(-way.y, way.x); q = vec2(position.x, position.y * .5 + .5); seed = tint.w;
      vec3 p = vec3(0., ${(sea + 0.06).toFixed(2)}, 0.); p.xz = at.xy + side * position.x * at.z * (1. + q.y * .7) + way * q.y * at.w;
      c = tint.rgb * (1. - smoothstep(250., 650., length(cameraPosition - p))); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }`,
    `uniform float time; varying vec3 c; varying vec2 q; varying float seed; void main() {
      float wave = sin(q.y * 46. - time * 1.5 + seed + sin(q.x * 2.5 + seed * 3. + time * .6) * 1.4) * .5 + .5, more = sin(q.y * 17. + time * .8 + seed * 5.) * .5 + .5;
      float x = abs(q.x + (sin(q.y * 30. - time * 2. + seed) * .22)), k = smoothstep(1., .1, x) * smoothstep(0., .08, q.y) * (1. - q.y) * smoothstep(.35, .95, wave * (.6 + .6 * more));
      gl_FragColor = vec4(c * k * 1.3, 1.); }`));
  m.renderOrder = 3; return m;
}

/** Soft clouds that rise, grow and go: [x, y, z, colour, size, how high]. */
export function puffs(list: readonly (readonly [number, number, number, string, number, number])[], each = 7): THREE.Mesh {
  const at: number[] = [], tint: number[] = [], grow: number[] = [];
  list.forEach((p, n) => { for (let i = 0; i < each; i++) { at.push(p[0], p[1], p[2], (i + (n % 3) / 3) / each); tint.push(...rgb(p[3])); grow.push(p[4], p[5]); } });
  const m = instanced(square(), { at: [4, at], tint: [3, tint], grow: [2, grow] }, list.length * each, glowing(
    `attribute vec4 at; attribute vec3 tint; attribute vec2 grow; uniform float time; varying vec3 c; varying vec2 q; varying float a; void main() {
      float t = fract(time * .16 + at.w); vec3 p = at.xyz + vec3(sin(t * 5. + at.w * 9.) * .5 + t * t * 2.2, t * grow.y, cos(t * 4. + at.w * 7.) * .4);
      vec4 v = viewMatrix * vec4(p, 1.); v.xy += position.xy * grow.x * (.35 + t); q = position.xy; c = tint; a = smoothstep(0., .15, t) * (1. - t) * (1. - smoothstep(160., 320., -v.z)); gl_Position = projectionMatrix * v; }`,
    "varying vec3 c; varying vec2 q; varying float a; void main() { float k = max(0., 1. - dot(q, q)); gl_FragColor = vec4(c, k * k * a * .55); }", { blending: THREE.NormalBlending }));
  m.renderOrder = 4; return m;
}

/** A tent of a circus: canvas in folds, a roof that hangs through up to a round top, a hem of points and a flag. */
export function bigTop(k: Kit, x: number, y: number, z: number, r: number, a: string, b: string): void {
  k.put(x, y, z); const n = 48, wall = r * 0.42, roof: [number, number, number][] = [[1.14, 0, 1], [0.84, 0.13, 0.55], [0.6, 0.27, 0.4], [0.4, 0.43, 0.5], [0.27, 0.62, 0.7], [0.21, 0.76, 1], [0.14, 0.85, 0.6], [0.04, 0.9, 0.2]];
  const at = (i: number, f: number, h: number, fold: number): V3 => { const g = (i / n) * 6.2832, R = r * f * (1 + fold * (i % 2 ? 0.035 : -0.035)); return [Math.cos(g) * R, h, Math.sin(g) * R]; };
  const face = (i: number, lo: [number, number, number], hi: [number, number, number], q: Paint) => k.quad(at(i + 1, ...lo), at(i, ...lo), at(i, ...hi), at(i + 1, ...hi), q);
  for (let i = 0; i < n; i++) {
    const c = (i >> 2) % 2 ? a : b, d = (i >> 2) % 2 ? b : a;
    // Lit from inside: warm and bright at the foot, darker under the hem.
    face(i, [1, 0, 1], [0.97, wall * 0.5, 1], { color: c, glow: 0.34 }); face(i, [0.97, wall * 0.5, 1], [1, wall, 1], { color: c, glow: 0.12, foot: 0.95 });
    for (let j = 0; j + 1 < roof.length; j++) face(i, [roof[j][0], wall + roof[j][1] * r, roof[j][2]], [roof[j + 1][0], wall + roof[j + 1][1] * r, roof[j + 1][2]], { color: c, foot: j ? 1 : 0.85, glow: j > 3 ? 0.2 : 0.08 });
    face(i, [1.15, wall - r * 0.05, 0], [1.14, wall, 1], { color: d, glow: 0.45 }); const tip = at(i + 0.5, 1.16, wall - r * 0.13, 0); k.tri(at(i, 1.15, wall - r * 0.05, 0), at(i + 1, 1.15, wall - r * 0.05, 0), tip, { color: d, glow: 0.4 });
  }
  k.ball(0, wall + r * 0.92, 0, r * 0.06, { color: "#ffd35a", glow: 2 }, 1, 1); k.pole(0, wall + r * 0.9, 0, 0.09, r * 0.34, { color: "#f4f6ff" }, 5);
  const top = wall + r * 1.24; k.tri([0, top, 0], [0, top - r * 0.16, 0], [r * 0.3, top - r * 0.07, 0], { color: "#ffe14a", glow: 0.5 }); k.tri([0, top - r * 0.16, 0], [0, top, 0], [r * 0.3, top - r * 0.07, 0], { color: "#ffe14a", glow: 0.5 });
  // The way in, with its flaps held open.
  const w = r * 0.34, f = r * 1.04; k.quad([-w * 0.5, 0, f], [w * 0.5, 0, f], [w * 0.12, wall * 0.9, f], [-w * 0.12, wall * 0.9, f], { color: "#ffd98a", glow: 1.5 });
  for (const e of [-1, 1]) { const t: [V3, V3, V3] = [[e * w * 0.5, 0, f + 0.05], [e * w * 0.95, 0, f + 0.5], [e * w * 0.12, wall * 0.9, f + 0.05]]; if (e > 0) k.tri(t[0], t[1], t[2], { color: a, glow: 0.3 }); else k.tri(t[1], t[0], t[2], { color: a, glow: 0.3 }); }
}

/** Planks of an old pier: each its own tone, seams and nails, worn pale where many walked, and wet here and there so that the sky shines in it. */
export function planks(): THREE.Material {
  return (wood ??= lamplit(patch(solid({ vertexColors: true, roughness: 0.85 }), { key: "funfairpier", uniforms: { noise: noiseUniform }, head: "varying vec3 vAt; uniform sampler2D noise; float wetR; float rnd(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }",
    vertex: "vAt = (modelMatrix * vec4(transformed, 1.)).xyz;",
    color: `vec2 q = vAt.xz; vec4 n = texture2D(noise, q * .019), m = texture2D(noise, vec2(q.x * .9, q.y * .09)), g = texture2D(noise, q * .11); float e = fwidth(q.x) + fwidth(q.y), fade = 1. - smoothstep(.12, .9, e);
      float b = q.x / .7, id = floor(b), f = fract(b), along = q.y / 5.2 + rnd(vec2(id, 1.)), row = floor(along), l = fract(along), tone = rnd(vec2(id, row));
      vec3 c = diffuseColor.rgb * (.8 + .4 * n.r); c *= mix(1., .66 + .66 * tone, fade); c = mix(c, c * vec3(.8, .86, 1.05), step(.7, rnd(vec2(row, id))) * fade); c *= mix(1., .82 + .36 * m.g, fade);
      float seam = max(smoothstep(.07, .02, min(f, 1. - f)), smoothstep(.012, .003, min(l, 1. - l))), nail = smoothstep(.06, .03, length(vec2((abs(f - .5) - .3) * .7, (min(l, 1. - l) - .035) * 5.2)));
      c *= 1. - (seam * .62 + nail * .5) * fade; c = mix(c, c * 1.3 + .015, smoothstep(.55, .78, g.r) * .5);
      float wet = smoothstep(.56, .7, g.g * .5 + n.b * .5); c *= 1. - wet * .3; wetR = -.55 * wet; diffuseColor.rgb = c;`,
    rough: "roughnessFactor = clamp(roughnessFactor + wetR, .15, 1.);" })));
}
let wood: THREE.Material | undefined;

/** A sheet through rings of points, round and smooth. `u` of every ring is in metres along the whale, and across it goes 0 to 1. */
export function hide(rings: readonly (readonly V3[])[], u: readonly number[], color: (i: number, j: number) => string, inside: boolean): THREE.Mesh {
  const at: number[] = [], col: number[] = [], skin: number[] = [], index: number[] = [], n = rings[0].length;
  rings.forEach((ring, i) => ring.forEach((p, j) => { at.push(...p); col.push(...rgb(color(i, j))); skin.push(u[i], j / (n - 1)); }));
  for (let i = 0; i + 1 < rings.length; i++) for (let j = 0; j + 1 < n; j++) { const a = i * n + j, b = a + n; if (inside) index.push(a, b, a + 1, a + 1, b, b + 1); else index.push(a, a + 1, b, a + 1, b + 1, b); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(at, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3)); g.setAttribute("skin", new THREE.Float32BufferAttribute(skin, 2)); g.setIndex(index); g.computeVertexNormals();
  const mat = patch(solid({ vertexColors: true, roughness: inside ? 0.45 : 0.24, side: THREE.DoubleSide }), { key: inside ? "whalein" : "whaleout", uniforms: { noise: noiseUniform, time: clock }, attributes: "attribute vec2 skin;", head: "varying vec2 vSkin; uniform sampler2D noise; uniform float time;", vertex: "vSkin = skin;",
    // The throat swallows: the roof rises and sinks, in a wave that goes down it.
    ...(inside ? { move: "transformed.y += sin(time * 1.7 - skin.x * .22) * .45 * sin(skin.y * 3.1416);",
      color: "float rib = pow(sin(vSkin.x * .95 + sin(vSkin.y * 9.) * .5) * .5 + .5, 3.); vec4 n = texture2D(noise, vSkin * vec2(.07, 1.6)); diffuseColor.rgb *= (.5 + .55 * rib) * (.8 + .4 * n.r); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.35, .02, .12), smoothstep(.55, .72, n.g) * .5);",
      light: "float rib2 = pow(sin(vSkin.x * .95 + sin(vSkin.y * 9.) * .5) * .5 + .5, 3.), swallow = pow(sin(vSkin.x * .2 - time * 1.9) * .5 + .5, 4.); vec4 w = texture2D(noise, vSkin * vec2(.11, 2.3) - vec2(0., time * .025)); totalEmissiveRadiance += diffuseColor.rgb * (.22 + .25 * rib2 + .7 * swallow) + vec3(1., .5, .7) * smoothstep(.62, .78, w.b) * rib2 * .22;",
    } : { color: "vec4 n = texture2D(noise, vSkin * vec2(.025, .9)), m = texture2D(noise, vSkin * vec2(.19, 6.)); float belly = smoothstep(.17, .11, min(vSkin.y, 1. - vSkin.y) + (n.g - .5) * .05); diffuseColor.rgb *= (.78 + .42 * n.r) * (1. - .2 * smoothstep(.58, .7, m.g)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.72, .84, .95) * (.82 + .18 * step(.45, fract(vSkin.y * 90.))), belly); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.8, .86, .8), smoothstep(.7, .76, m.b) * smoothstep(.55, .65, n.g) * .8);",
      // Wet: the sky lies along its edges, and light runs over its back.
      end: "float rim = pow(1. - abs(dot(normalize(vViewPosition), normal)), 3.); vec4 w = texture2D(noise, vSkin * vec2(.06, 2.2) + vec2(time * .012, 0.)); outgoingLight += diffuseColor.rgb * .16 + vec3(.34, .45, .95) * rim * .75 + vec3(.6, .75, 1.) * smoothstep(.66, .82, w.r) * .16;",
    }) });
  const m = new THREE.Mesh(g, mat); m.matrixAutoUpdate = false; m.receiveShadow = true; return m;
}
