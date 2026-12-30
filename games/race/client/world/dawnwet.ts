import * as THREE from "three";
import { clock, noiseUniform } from "../../../../core/client/shade.ts";
import type { Path } from "../../track.ts";
import { rgb } from "./kit.ts";
import type { Yard } from "./parts.ts";

// The runway is still wet from the night. A thin film on the road holds the sunrise, the jumbo that stands across it and the bridge, and every lamp beside
// it has a stripe of light below it. Two draw calls, and only for graphics on Max.

/** Colours of the sky as a shader sees it, for everything that mirrors it. The sun comes up towards +x. */
export const SKY = `const vec3 SUN = vec3(.954, .286, -.095);
vec3 skyAt(vec3 r) { float east = .5 + .5 * dot(normalize(r.xz + vec2(1e-4, 0.)), vec2(.995, -.099)); vec3 c = mix(mix(vec3(.86, .5, .52), vec3(1.08, .68, .3), east), mix(vec3(.55, .3, .5), vec3(.95, .42, .36), east), smoothstep(.0, .24, r.y)); c = mix(c, vec3(.13, .3, .68), smoothstep(.2, .85, r.y)); c = mix(c, vec3(.19, .17, .2), smoothstep(.0, -.12, r.y)); float s = max(dot(r, SUN), 0.); return c + vec3(1., .66, .3) * (pow(s, 90.) * 3. + pow(s, 8.) * .25); }`;

/** The jumbo that stands across Runway One: its middle, which way it looks (see `park`), how big, and how much longer its legs are than those of other planes. */
export const JUMBO = { x: 157, z: 20, turn: -Math.PI / 2, size: 3.6, tall: 1, span: 25 };
const J = JUMBO, f = (v: number) => v.toFixed(3), AXIS = (4.4 + J.tall) * J.size - 0.3;

/**
 * What a flat wet floor shows in the direction `r`: the sky, or the few large things that hang over the road. They are worked out as simple shapes, so
 * there is no second picture to draw. `soft` 0..1 blurs their edges.
 */
export const MIRROR = `${SKY}
vec3 mirrorAt(vec3 p, vec3 r, float soft) {
  vec3 c = skyAt(r); float e = .3 + soft * 2.5;
  // Runway Two: a flat plate with a gap in it.
  float t = (7.6 - p.y) / max(r.y, .001); vec3 h = p + r * t;
  if (t > 0. && t < 160.) { float k = smoothstep(13.4 + e, 13.4 - e, abs(h.x - 84. - (23. - h.z) * .22)) * smoothstep(8. - e, 8. + e, abs(h.z - 4.)) * smoothstep(54. + e, 54. - e, abs(h.z)); c = mix(c, vec3(.16, .1, .15) + vec3(.5, .24, .08) * smoothstep(.8, .0, abs(fract(h.z / 6.) - .5) * 6. - .4), k); }
  // The wings of the jumbo.
  t = (${f(AXIS - 1.5)} - p.y) / max(r.y, .001); h = p + r * t;
  if (t > 0. && t < 260.) { float u = abs(h.x - ${f(J.x)}) / ${f(J.span * J.size)}, z = (${f(J.z)} - h.z) / ${f(J.size)}; c = mix(c, vec3(.3, .23, .3), smoothstep(mix(4.6, -4.4, u) + e * .3, mix(4.6, -4.4, u) - e * .3, z) * smoothstep(mix(-4.6, -7., u) - e * .3, mix(-4.6, -7., u) + e * .3, z) * step(u, 1.)); }
  // Its body: a tube along z.
  vec2 o = vec2(p.x - ${f(J.x)}, p.y - ${f(AXIS)}), d = r.xy; float l = length(d); d /= max(l, .001); float b = -dot(o, d), near = length(o + d * b), R = ${f(2.7 * J.size)};
  if (b > 0.) { float w = sqrt(max(R * R - near * near, 0.)), z = p.z + r.z * (b - w) / max(l, .001), y = o.y + d.y * (b - w), k = smoothstep(R + e, R - e, near) * smoothstep(${f(J.z - 18 * J.size)} - e, ${f(J.z - 16 * J.size)} + e, z) * smoothstep(${f(J.z + 18 * J.size)} + e, ${f(J.z + 14 * J.size)} - e, z);
    vec3 q = mix(vec3(.2, .15, .21), vec3(.62, .48, .52), smoothstep(-R * .5, R * .2, y)); q = mix(q, vec3(.13, .26, .3), smoothstep(1.2 + e, 1.2 - e, abs(y + 1.8))); q += vec3(1.2, .7, .25) * smoothstep(.7 + e * .4, .7 - e * .4, abs(y - 2.8)) * .8; c = mix(c, q, k); }
  return c;
}`;

/** Where the road is under a roof: x from and to, z from and to, and how high its lamps hang. */
export interface Roof { x0: number; x1: number; z0: number; z1: number; high: number }

/** The film of water: over the whole road, thin where everybody drives and deep in the puddles. `dry` says where there is none. */
export function wetFilm(y: Yard, roof: Roof, dry: (s: number, p: Path) => boolean): THREE.Mesh {
  const at: number[] = [], up: number[] = [], across: number[] = [], index: number[] = [], W = 4, STEP = 4;
  for (const p of y.t.paths) {
    const n = Math.ceil(p.length / STEP); let was = -1;
    for (let i = 0; i <= n; i++) {
      const s = (p.length * i) / n, j = Math.round(s / p.step); if (p.hole[p.closed ? j % p.n : Math.min(p.n - 1, j)] || dry(s, p)) { was = -1; continue; }
      const first = at.length / 3, left = -y.wall(s, -1, p) + 0.15, right = y.wall(s, 1, p) - 0.15, half = p.half[p.closed ? j % p.n : Math.min(p.n - 1, j)];
      for (let k = 0; k <= W; k++) { const l = left + ((right - left) * k) / W, q = y.at(s, l, 0.03, p), a = y.at(s + 1, l, 0.03, p), b = y.at(s, l + 1, 0.03, p), v = new THREE.Vector3(b.x - q.x, b.y - q.y, b.z - q.z).cross(new THREE.Vector3(a.x - q.x, a.y - q.y, a.z - q.z)).normalize(); if (v.y < 0) v.negate(); at.push(q.x, q.y, q.z); up.push(v.x, v.y, v.z); across.push(l / half); }
      if (was >= 0) for (let k = 0; k < W; k++) index.push(was + k, was + k + 1, first + k, first + k, was + k + 1, first + k + 1);
      was = first;
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(at, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(up, 3)); g.setAttribute("across", new THREE.Float32BufferAttribute(across, 1)); g.setIndex(index);
  const m = new THREE.ShaderMaterial({
    uniforms: { noise: noiseUniform, time: clock }, transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6,
    // Light is added, and the wet road below gets darker.
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: "attribute float across; varying vec3 vAt, vN; varying float vL; void main() { vAt = position; vN = normal; vL = across; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }",
    fragmentShader: `uniform sampler2D noise; uniform float time; varying vec3 vAt, vN; varying float vL; ${MIRROR}
    void main() {
      vec3 eye = vAt - cameraPosition; float far = length(eye); eye /= far; vec3 N = normalize(vN);
      vec4 n = texture2D(noise, vAt.xz * .0135 + .2, 2.5), m = texture2D(noise, vAt.xz * .06, 2.), g = texture2D(noise, vAt.xz * vec2(.52, .61));
      // Tyres keep two lanes nearly dry, so the water lies between them and along the edges.
      float lane = smoothstep(.2, .02, abs(abs(vL) - .34)), k = n.r * .62 + m.g * .38 - lane * .07 + smoothstep(.75, 1.1, abs(vL)) * .05, pool = smoothstep(.49, .55, k), rimmed = smoothstep(.38, .49, k);
      vec3 bend = vec3(g.r - .5, 0., g.g - .5) * mix(.17, .012, pool) * (1. - smoothstep(30., 160., far) * .7) + vec3(m.r - .5, 0., m.g - .5) * mix(.05, .008, pool);
      vec3 r = reflect(eye, normalize(N + bend)); r.y = abs(r.y) + .004; float down = clamp(-dot(eye, N), 0., 1.), flat_ = pow(1. - down, 4.);
      vec3 c;
      if (vAt.x > ${f(roof.x0)} && vAt.x < ${f(roof.x1)} && vAt.z > ${f(roof.z0)} && vAt.z < ${f(roof.z1)}) {
        // Indoors: rows of lamps under the roof, and the morning where the ray leaves through the door.
        vec3 h = vAt + r * (${f(roof.high)} - vAt.y) / r.y; float in_ = step(${f(roof.x0)}, h.x) * step(h.x, ${f(roof.x1)});
        vec2 q = vec2(abs(fract((h.x + 95.) / 13. + .5) - .5) * 13., min(abs(h.z + 176.), abs(h.z + 150.)));
        c = mix(skyAt(r), vec3(.1, .1, .17) + vec3(1.6, 1.15, .7) * smoothstep(2.6, 1., length(q * vec2(.8, 1.2))), in_);
      } else { c = mirrorAt(vAt, r, 1. - pool); float cloud = texture2D(noise, r.xz / (r.y + .25) * .16 + time * .002).r; c *= .72 + .75 * smoothstep(.35, .7, cloud); }
      c = min(c, vec3(1.9, 1.35, .95));
      float film = mix(mix(.05, .13, rimmed) + mix(.24, .4, rimmed) * flat_, .34 + .6 * flat_, pool) * (1. - smoothstep(260., 520., far) * .6);
      // The squares of the start line stay clear.
      film *= 1. - .6 * smoothstep(5.5, 4., abs(vAt.x + 82.)) * step(abs(vAt.z), 23.);
      gl_FragColor = vec4(c * film, mix(.1, .34, rimmed) + pool * .24 + .2 * flat_);
    }` });
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; mesh.renderOrder = 2; mesh.userData.free = () => { g.dispose(); m.dispose(); }; return mesh;
}

/** Small lamps beside the road: a round light that looks at you, and its stripe on the wet floor. All of them are one draw call. */
export class Beads {
  private at: number[] = []; private up: number[] = []; private tint: number[] = [];
  /** `floor` is the height of the wet floor below it, `up` which way that floor looks. */
  add(x: number, y: number, z: number, floor: number, color: string, size = 0.5, stripe = 1, up: readonly [number, number, number] = [0, 1, 0]): void { this.at.push(x, y, z, floor); this.up.push(...up, stripe); this.tint.push(...rgb(color), size); }
  mesh(): THREE.Mesh {
    const g = new THREE.InstancedBufferGeometry(), a = (v: number[]) => new THREE.InstancedBufferAttribute(new Float32Array(v), 4);
    g.setAttribute("position", new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0, -1, 0, 1, 1, 0, 1, 1, 1, 1, -1, 1, 1], 3)); g.setIndex([0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7]);
    g.setAttribute("at", a(this.at)); g.setAttribute("up", a(this.up)); g.setAttribute("tint", a(this.tint)); g.instanceCount = this.at.length / 4;
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { noise: noiseUniform }, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8,
      vertexShader: `attribute vec4 at, up, tint; varying vec3 q, c, w; void main() {
        q = position; vec3 eye = cameraPosition - at.xyz; float far = length(eye), fade = 1. - smoothstep(330., 520., far); c = tint.rgb * fade; w = at.xyz;
        if (position.z < .5) { float s = tint.w * 2.2 + far * .0075; vec4 p = viewMatrix * vec4(at.xyz, 1.); p.xy += position.xy * s; p.z += .25; gl_Position = projectionMatrix * p; }
        else { vec3 d = normalize(eye - up.xyz * dot(eye, up.xyz)), side = cross(up.xyz, d); float reach = min(6.5 * up.w, far * .5), wide = tint.w * .55 + far * .0035; w = vec3(at.x, at.w, at.z) + up.xyz * .06 + d * position.y * reach + side * position.x * wide; c *= up.w; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.); }
      }`,
      fragmentShader: `uniform sampler2D noise; varying vec3 q, c, w; void main() { float k; vec3 l = c;
        if (q.z < .5) { float r = length(q.xy); k = smoothstep(.24, .12, r) * 2.4 + pow(max(0., 1. - r), 3.) * .75; l = mix(c, vec3(1., .97, .9) * max(c.r, max(c.g, c.b)), smoothstep(.2, .05, r) * .6); }
        else { float n = texture2D(noise, w.xz * .5).b; k = pow(max(0., 1. - abs(q.x)), 1.6) * pow(max(0., 1. - q.y), 1.3) * smoothstep(0., .03, q.y) * (.45 + 1.1 * n) * 1.05; }
        gl_FragColor = vec4(l * k, 1.); }` });
    const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; mesh.renderOrder = 3; mesh.userData.free = () => { g.dispose(); m.dispose(); }; return mesh;
  }
}
