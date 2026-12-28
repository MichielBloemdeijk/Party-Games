import * as THREE from "three";
import { software } from "../../../core/client/device.ts";
import { LOOKS, type Look } from "../../../core/client/light.ts";
import { clock } from "../../../core/client/shade.ts";
import type { Entry } from "../spec.ts";

/** What water, puddles and mist take from the sky. All materials of the landscape share these. */
export const AIR = {
  top: { value: new THREE.Color() }, mid: { value: new THREE.Color() }, horizon: { value: new THREE.Color() }, haze: { value: new THREE.Color() },
  sun: { value: new THREE.Color() }, way: { value: new THREE.Vector3(0, 1, 0) },
  /** 0 by day, 1 in the middle of the night. How wet the road is, and how much mist lies on the land. */
  night: { value: 0 }, wet: { value: 0.3 }, mist: { value: 0 },
};
const COLORS = ["key", "sky", "ground", "edge", "top", "mid", "horizon", "low", "haze"] as const, NUMBERS = ["power", "fill", "shine", "edgePower", "clouds", "stars", "moon", "hazeFrom", "hazeTo"] as const;
type Time = { at: number } & Record<(typeof COLORS)[number], THREE.Color> & Record<(typeof NUMBERS)[number], number> & { from: THREE.Vector3; night: number; mist: number };
const time = (at: number, night: number, mist: number, from: [number, number, number], l: Omit<Look, "from" | "aurora">): Time =>
  ({ at, night, mist, from: new THREE.Vector3(...from).normalize(), ...Object.fromEntries(COLORS.map((k) => [k, new THREE.Color(l[k])])), ...Object.fromEntries(NUMBERS.map((k) => [k, l[k] ?? 0])) }) as unknown as Time;

/** One evening in seven pictures. `at` is how much of the walk is behind you. */
const EVENING: Time[] = [
  time(0, 0, 0.12, [0.42, 0.34, -0.86], { key: "#ffbf6e", power: 5, sky: "#8fa0ea", ground: "#8d6a52", fill: 1.35, shine: 0.45, edge: "#ffdca0", edgePower: 1.1, top: "#3a68bd", mid: "#f0a98c", horizon: "#ffd68e", low: "#e8a878", haze: "#ffbf8c", hazeFrom: 34, hazeTo: 190, clouds: 0.85, stars: 0, moon: 0 }),
  time(0.2, 0.1, 0.4, [0.62, 0.17, -0.77], { key: "#ff8a4a", power: 4.6, sky: "#8a88dc", ground: "#8a5a58", fill: 1.35, shine: 0.45, edge: "#ffb27a", edgePower: 1.3, top: "#36479c", mid: "#d8668c", horizon: "#ffa25c", low: "#c8706c", haze: "#f0907a", hazeFrom: 26, hazeTo: 175, clouds: 0.95, stars: 0.05, moon: 0 }),
  time(0.36, 0.42, 0.8, [0.75, 0.1, -0.65], { key: "#c86a8a", power: 1.5, sky: "#7a7fe0", ground: "#5c4a72", fill: 1.45, shine: 0.45, edge: "#d9a0d8", edgePower: 1.3, top: "#1f2c78", mid: "#6a4fa4", horizon: "#f0869a", low: "#6f4a80", haze: "#a9709e", hazeFrom: 24, hazeTo: 165, clouds: 0.8, stars: 0.3, moon: 0 }),
  time(0.5, 0.8, 1, [0.52, 0.5, 0.7], { key: "#8fa8ff", power: 1.5, sky: "#5f74e0", ground: "#3f3f74", fill: 1.3, shine: 0.5, edge: "#9fb8ff", edgePower: 1.4, top: "#0d1750", mid: "#2b3590", horizon: "#7a62b4", low: "#2f2f66", haze: "#4c4f9c", hazeFrom: 22, hazeTo: 150, clouds: 0.5, stars: 0.85, moon: 1 }),
  time(0.76, 1, 0.9, [0.46, 0.56, 0.68], { key: "#a4baff", power: 1.9, sky: "#4f68d0", ground: "#353866", fill: 1.15, shine: 0.55, edge: "#a4c0ff", edgePower: 1.5, top: "#070d36", mid: "#162267", horizon: "#3f479c", low: "#1b2050", haze: "#2c3678", hazeFrom: 20, hazeTo: 145, clouds: 0.35, stars: 1, moon: 1 }),
  time(0.9, 0.7, 1, [0.99, 0.09, 0.08], { key: "#ff9a7c", power: 1.4, sky: "#6f78de", ground: "#5a4a78", fill: 1.4, shine: 0.5, edge: "#ffb8a0", edgePower: 1.5, top: "#1c2f86", mid: "#8a5cae", horizon: "#ff9c86", low: "#7a5a90", haze: "#9a74ac", hazeFrom: 24, hazeTo: 170, clouds: 0.8, stars: 0.35, moon: 0 }),
  time(1, 0.12, 0.7, [0.98, 0.17, 0.1], { key: "#ffc678", power: 5, sky: "#93aaf4", ground: "#8f6a5c", fill: 1.5, shine: 0.5, edge: "#ffe6b0", edgePower: 1.7, top: "#3f74cc", mid: "#ffb08e", horizon: "#ffe2a0", low: "#f0b490", haze: "#ffd2a4", hazeFrom: 34, hazeTo: 200, clouds: 0.95, stars: 0, moon: 0 }),
];
const c = new THREE.Color();
const smooth = (t: number) => t * t * (3 - 2 * t);

/** The time of the evening. It makes a look for the graphics kit out of how far you are, how much it rains and how deep you are in a tunnel. */
export class Air {
  readonly look = { ...LOOKS.dusk, from: [0, 1, 0] } as Look;
  readonly horizon: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private now = structuredCloneTime(EVENING[0]);
  private rain = 0; private dark = 0; private late = -1;
  /** The time that the picture shows. It follows where you are. */
  get time(): number { return Math.max(0, this.late); }
  constructor(scene: THREE.Scene) { this.horizon = horizon(); scene.add(this.horizon); }

  update(L: Entry<"levels">, late: number, rain: number, dark: number, thick: number, eye: THREE.Vector3, dt: number): void {
    this.late = this.late < 0 || Math.abs(late - this.late) > 0.3 ? late : this.late + (late - this.late) * Math.min(1, dt * 1.5);
    this.rain += (rain - this.rain) * Math.min(1, dt * 0.9); this.dark += (dark - this.dark) * Math.min(1, dt * 5);
    let i = 0; while (i < EVENING.length - 2 && EVENING[i + 1].at < this.late) i++;
    const a = EVENING[i], b = EVENING[i + 1], t = smooth(Math.max(0, Math.min(1, (this.late - a.at) / (b.at - a.at)))), n = this.now, day = 1 - Math.min(1, this.late / 0.42), r = this.rain, d = this.dark, l = this.look as unknown as Record<string, unknown>;
    for (const k of COLORS) n[k].copy(a[k]).lerp(b[k], t);
    for (const k of NUMBERS) n[k] = a[k] + (b[k] - a[k]) * t;
    n.from.copy(a.from).lerp(b.from, t).normalize(); n.night = a.night + (b.night - a.night) * t; n.mist = a.mist + (b.mist - a.mist) * t;
    // Every road has colours of its own, and they count most before the sun is down.
    n.top.lerp(c.set(L.skyColor), 0.3 * day); n.horizon.lerp(c.set(L.glowColor), 0.35 * day); n.key.lerp(c.set(L.sunColor), 0.3 * day); n.haze.lerp(c.set(L.glowColor), 0.3 * day);
    for (const k of ["top", "mid", "horizon", "haze", "low"] as const) { const g = n[k].r * 0.3 + n[k].g * 0.5 + n[k].b * 0.2; n[k].lerp(c.setRGB(g * 0.78, g * 0.84, g), r * 0.62).multiplyScalar(1 - r * 0.22); }
    n.power *= (1 - r * 0.72) * (1 - d); n.fill *= (1 - r * 0.12) * (1 - d * 0.82); n.shine *= 1 - d * 0.9; n.edgePower *= 1 - d * 0.6; n.stars *= 1 - r; n.moon *= 1 - r * 0.9; n.clouds = n.clouds + (1.25 - n.clouds) * r;
    if (d > 0) n.haze.lerp(c.set("#2a2030"), d * 0.5);
    for (const k of COLORS) l[k] = n[k];
    for (const k of ["power", "fill", "shine", "edgePower", "clouds", "stars", "moon"] as const) l[k] = n[k];
    this.look.hazeFrom = (n.hazeFrom * (1 - r * 0.5) + d * 20) / thick; this.look.hazeTo = (n.hazeTo * (1 - r * 0.42)) / thick;
    this.look.from[0] = n.from.x; this.look.from[1] = n.from.y; this.look.from[2] = n.from.z;
    AIR.top.value.copy(n.top); AIR.mid.value.copy(n.mid); AIR.horizon.value.copy(n.horizon); AIR.haze.value.copy(n.haze); AIR.sun.value.copy(n.key).multiplyScalar(n.power * 0.25); AIR.way.value.copy(n.from);
    AIR.night.value = n.night; AIR.wet.value = 0.32 + r * 0.68; AIR.mist.value = n.mist * (1 - r * 0.4) * (1 - d);
    this.horizon.position.set(eye.x, 0, eye.z);
  }
}
function structuredCloneTime(t: Time): Time { const n = { ...t, from: t.from.clone() }; for (const k of COLORS) n[k] = t[k].clone(); return n; }

/** Far away in three layers: rows of trees, villages with a church, windmills that turn, and their lights at night. One draw call. */
function horizon(): THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial> {
  const R = 235, g = new THREE.CylinderGeometry(R, R, 60, 64, 1, true).translate(0, 16, 0);
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ side: THREE.BackSide, fog: false, depthWrite: false, transparent: true, defines: software ? { SOFT: 1 } : {}, uniforms: { time: clock, haze: AIR.haze, horizon: AIR.horizon, top: AIR.top, sun: AIR.sun, way: AIR.way, night: AIR.night },
    vertexShader: `varying vec2 w; varying vec3 d; void main() { d = position; w = vec2(uv.x * ${(R * 6.2832).toFixed(1)}, position.y); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
    fragmentShader: `varying vec2 w; varying vec3 d; uniform float time, night; uniform vec3 haze, horizon, top, sun, way;
      float rnd(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      float line(float x) { float i = floor(x), f = fract(x); f *= f * (3. - 2. * f); return mix(rnd(vec2(i, 3.7)), rnd(vec2(i + 1., 3.7)), f); }
      float box(vec2 p, vec2 b) { vec2 q = abs(p) - b; return max(q.x, q.y); }
      float mill(vec2 p, float t) {
        float s = max(abs(p.x) - mix(2.6, 1.4, clamp(p.y / 9., 0., 1.)), p.y - 9.); s = min(s, length((p - vec2(0., 9.2)) * vec2(1., 1.3)) - 1.7); s = min(s, box(p - vec2(0., 3.4), vec2(3.3, .22)));
        vec2 q = p - vec2(0., 9.4); float c = cos(t), n = sin(t); q = mat2(c, n, -n, c) * q; vec2 a = abs(q); s = min(s, min(box(q, vec2(.2, 8.)), box(q, vec2(8., .2))));
        vec2 e = q.y > abs(q.x) ? q : -q.y > abs(q.x) ? -q : q.x > 0. ? vec2(-q.y, q.x) : vec2(q.y, -q.x); return min(s, box(e - vec2(.6, 5.), vec2(.62, 2.8)));
      }
      float town(vec2 p, float s) { // Houses below a church.
        float x = p.x + 40., i = floor(x / 6.5), f = (fract(x / 6.5) - .5) * 6.5, h = 2.6 + 2.6 * rnd(vec2(i, s)), a = max(abs(f) - 2.9, p.y - h - max(0., 2.6 - abs(f)) * .9); a = max(a, abs(p.x) - 26.);
        a = min(a, max(abs(p.x - 3.) - 1.7, p.y - 11.)); a = min(a, max(abs(p.x - 3.) - 1.9 * clamp((21. - p.y) / 10., 0., 1.), p.y - 21.)); return min(a, max(abs(p.x + 3.5) - 5.5, p.y - 5.5 - max(0., 1. - abs(p.x + 3.5) * .16) * 4.)); }
      void main() {
        float near = max(0., dot(normalize(d), way)), glow = pow(near, 6.); vec3 air = haze + sun * glow * .3; vec4 o = vec4(0.);
        for (int l = 0; l < 3; l++) {
          float k = float(2 - l), z = 1. - k * .27, cell = 150. - k * 26.; vec2 p = vec2(w.x + k * 71., (w.y - k * 3.2) / z); p.x /= z; float i = floor(p.x / cell), h = rnd(vec2(i, k + 1.)), x = (fract(p.x / cell) - .5) * cell - (rnd(vec2(i, k + 7.)) - .5) * cell * .3, e = .09 / z;
          // The land itself, with hedges and rows of trees.
          // Every layer has its own: woods with an uneven top, gaps, a row of poplars, a lonely round tree, and low hedges.
          float q = 1.2 + sin(p.x * .013 + k * 2.) * 1.5 + sin(p.x * .037) * .5, s = p.y - q, place = floor(p.x / 47.), what = rnd(vec2(place, k + 3.)), in_ = (fract(p.x / 47.) - .5) * 47.;
          float wood = smoothstep(.38, .62, line(p.x * .018 + k * 5.3)) * (2.6 + 3.4 * line(p.x * .06 + 3.)) + .9 * line(p.x * .4) + .35 * abs(sin(p.x * 1.7 + line(p.x * .9) * 4.)); s = min(s, (p.y - q - wood) * .75);
          if (what < .34) { float c = floor(p.x / 3.1), t = rnd(vec2(c, k)), u = (fract(p.x / 3.1) - .5) * 3.1 + (t - .5) * .8; s = min(s, length(vec2(u, (p.y - q - 4.2 - t * 2.2) * .24)) - .75 - t * .35 + step(18., abs(in_)) * 9.); }
          else if (what < .62) { vec2 r = vec2(in_ - (what - .48) * 60., p.y - q - 5.); s = min(s, min(length(r * vec2(.8, 1.)) - 2.4 - .35 * sin(atan(r.y, r.x) * 5. + place), box(r + vec2(0., 3.), vec2(.3, 2.5)))); }
          float lamp = 0.;
          #ifndef SOFT
          if (h < .3) s = min(s, mill(vec2(x, p.y - q), time * (.35 + h) + h * 40.)); else if (h < .55) { vec2 a = vec2(x, p.y - q); s = min(s, town(a, i)); vec2 g = a / vec2(2.1, 1.7), c = floor(g), f = fract(g) - .5; lamp = step(.55, rnd(c + i)) * smoothstep(.3, .18, max(abs(f.x) * 1.2, abs(f.y))) * step(abs(a.x), 25.) * step(a.y, 5.) * step(.6, a.y); }
          #endif
          float on = smoothstep(e, -e, s); vec3 body = mix(top * .32 + haze * .1, air, .42 + k * .2); body = mix(body, air, smoothstep(6., -4., p.y - q) * .55);
          o = mix(o, vec4(body + vec3(1., .66, .28) * lamp * night * 1.5, 1.), on);
        }
        o = mix(o, vec4(air, 1.), smoothstep(.5, -7., w.y)); gl_FragColor = o;
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` }));
  m.frustumCulled = false; m.renderOrder = -9;
  return m;
}
