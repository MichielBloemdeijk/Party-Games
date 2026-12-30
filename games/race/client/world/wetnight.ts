import * as THREE from "three";
import { dice } from "../../../../core/client/nature.ts";
import type { Cell } from "./paper.ts";
import { clock, noiseUniform } from "../../../../core/client/shade.ts";
import type { Path } from "../../track.ts";
import { rgb, type Kit, type Paint, type V3 } from "./kit.ts";
import type { Yard } from "./parts.ts";
import { string } from "./shapes.ts";

// What makes the harbour wet and lived in: the lamps in the road, shop fronts, balconies and roofs, round ships, a tiled tunnel, the goods of the fish market.
// None of it is for Low: whoever uses it checks `software` first.

const built = (lists: Record<string, [number, number[]]>, index: number[], material: THREE.Material, order: number): THREE.Mesh => {
  const g = new THREE.BufferGeometry();
  for (const [name, [size, values]] of Object.entries(lists)) g.setAttribute(name, new THREE.Float32BufferAttribute(values, size));
  g.setIndex(index); const m = new THREE.Mesh(g, material); m.frustumCulled = false; m.matrixAutoUpdate = false; m.renderOrder = order; return m;
};

/**
 * The wet road, in one draw call: first a film over the whole road with puddles that hold the sky, then for every lamp a piece of the road before it in
 * which it stands mirrored, sharp in a puddle and smeared where the road is only damp. It is worked out for each point from where you look.
 */
export function wetRoad(y: Yard): THREE.Mesh {
  const at: number[] = [], lamp: number[] = [], tint: number[] = [], over: number[] = [], index: number[] = [];
  const strip = (p: Path, from: number, to: number, l: number[], c: number[], W: number, step: number) => {
    const n = Math.max(1, Math.ceil((to - from) / step));
    for (let i = 0, was = -1; i <= n; i++) {
      const s = from + ((to - from) * i) / n;
      // Not where the bridge is open.
      if (p.hole[Math.max(0, Math.min(p.n - 1, Math.round((p.closed ? (s + p.length) % p.length : s) / p.step) % p.n))]) { was = -1; continue; }
      const first = at.length / 3, left = -y.wall(s, -1, p) + 0.15, right = y.wall(s, 1, p) - 0.15;
      for (let j = 0; j <= W; j++) { const q = y.at(s, left + ((right - left) * j) / W, 0.03, p), o = y.at(s, j ? left : right, 0.03, p); at.push(q.x, q.y, q.z); lamp.push(...l); tint.push(...c); over.push(o.x, o.y, o.z, j ? 1 : -1); }
      if (was >= 0) for (let j = 0; j < W; j++) index.push(was + j, was + j + 1, first + j, first + j, was + j + 1, first + j + 1);
      was = first;
    }
  };
  for (const p of y.t.paths) strip(p, 0, p.length, [0, 0, 0, 0], [0, 0, 0], 4, 4);
  // Where each lamp is along the road. Lamps close together with one colour count once.
  const seen = new Set<string>();
  for (const l of y.light.all) {
    const key = `${Math.round(l.x / 7)},${Math.round(l.z / 7)},${l.c.map((v) => Math.round(v * 2))}`; if (seen.has(key)) continue; seen.add(key);
    let best: Path | null = null, s = 0, least = 15;
    for (const p of y.t.paths) for (let i = 0; i < p.n; i += 2) { const a = p.x[i] - l.x, b = p.y[i] - l.z, d = Math.sqrt(a * a + b * b) - p.half[i]; if (d < least) { least = d; best = p; s = i * p.step; } }
    if (!best) continue;
    const high = l.y - y.at(s, 0, 0, best).y; if (high < 0.8 || high > 16) continue;
    const most = Math.max(...l.c, 0.001), k = Math.min(1.25, 0.45 + most * 0.4) / most;
    strip(best, best.closed ? s - 58 : Math.max(0, s - 58), best.closed ? s + 6 : Math.min(best.length, s + 6), [l.x, l.y, l.z, 1], l.c.map((v) => v * k), 1, 5.5);
  }
  return built({ position: [3, at], lamp: [4, lamp], tint: [3, tint], over: [4, over] }, index, new THREE.ShaderMaterial({
    uniforms: { noise: noiseUniform }, transparent: true, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6,
    // Colour is added, and in a puddle the road below gets darker.
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    // `over` is the other end of the same line across the road. A lamp needs only the part of it around the line from you to the lamp, so both ends move there.
    vertexShader: `attribute vec4 lamp, over; attribute vec3 tint; varying vec3 vAt, c; flat varying vec4 vLamp; float cross_(vec2 a, vec2 b) { return a.x * b.y - a.y * b.x; } void main() {
      vAt = position; vLamp = lamp; c = tint;
      if (lamp.w > .5) {
        vec3 L = over.w < 0. ? position : over.xyz, R = over.w < 0. ? over.xyz : position; vec2 u = R.xz - L.xz, v = lamp.xz - cameraPosition.xz; float turn = cross_(u, v), slant = abs(turn) / (length(u) * length(v) + 1e-4);
        if (slant > .15) {
          float k = -cross_(L.xz - cameraPosition.xz, v) / turn; vec3 P = mix(L, R, k); float near_ = distance(P.xz, cameraPosition.xz), d = distance(P.xz, lamp.xz), wide = (.12 + .53 / distance(P, lamp.xyz)) * near_ * d / (near_ + d + .01) + .7;
          vAt = mix(L, R, clamp(k + over.w * wide / (slant * length(u)), 0., 1.));
        }
      }
      gl_Position = projectionMatrix * viewMatrix * vec4(vAt, 1.); }`,
    fragmentShader: `uniform sampler2D noise; varying vec3 vAt, c; flat varying vec4 vLamp; void main() {
      vec3 eye = vAt - cameraPosition; float far = length(eye); eye /= far; float fade = 1. - smoothstep(140., 330., far), flat_ = pow(1. - clamp(-eye.y, 0., 1.), 4.);
      vec2 q = vAt.xz, gx = dFdx(q), gy = dFdy(q);
      if (vLamp.w < .5) {
        vec4 n = textureGrad(noise, q * .021, gx * .021, gy * .021), m = textureGrad(noise, q * .11, gx * .11, gy * .11); float pool = smoothstep(.54, .66, n.r * .68 + m.g * .34);
        vec3 sky = mix(vec3(.04, .09, .33), vec3(.11, .1, .36), smoothstep(.4, .65, m.b));
        gl_FragColor = vec4(sky * pool * (.08 + .92 * flat_) * fade, pool * .24 * fade); return;
      }
      // Many lamps lie over each other here, and each lights only a narrow strip. So first, without the noise: can this one be seen here at all?
      vec3 to = vLamp.xyz - vAt; float d = length(to); to /= d; if (d > 60. || far > 330.) discard;
      vec2 b = normalize(to.xz), e = eye.xz; float along = dot(e, b), up = -eye.y - to.y, off = abs(e.x * b.y - e.y * b.x) - .036, w = 2.4 * (.028 + .22 / d), t = 2.4 * (.2 + .4 / d);
      if (along < -.036 || off > w * length(e) || abs(up) > t) discard;
      vec4 n = textureGrad(noise, q * .021, gx * .021, gy * .021), m = textureGrad(noise, q * .11, gx * .11, gy * .11), g = textureGrad(noise, q * .63, gx * .63, gy * .63); float pool = smoothstep(.54, .66, n.r * .68 + m.g * .34);
      vec2 a = e + (g.rg - .5) * mix(.05, .008, pool); a = normalize(a); if (dot(a, b) < 0.) discard;
      float side = a.x * b.y - a.y * b.x, wide = mix(.028, .011, pool) + .22 / d, tall = mix(.2, .06, pool) + .4 / d;
      float k = exp(-side * side / (wide * wide) - up * up / (tall * tall));
      // Broken into short strokes, as stones and ripples do.
      k *= mix(.45 + 1.1 * smoothstep(.3, .7, g.b), 1.15, pool) * (.3 + .95 * flat_) * mix(.6, 1.5, pool) * fade * (1. - smoothstep(35., 60., d));
      gl_FragColor = vec4(c * k, 0.); }`,
  }), 2);
}

const WARM = ["#ffc66a", "#ffdf9e", "#ff9e5a"], NEON = ["#ff5fc8", "#3df0ff", "#ffcf4a", "#8dff9a", "#b98aff"], CLOTH = ["#e8435a", "#1f9e8f", "#e89a2e", "#3d6fd0", "#8a4fc0"];
const DARK: Paint = { color: "#1c2140" }, IRON: Paint = { color: "#2a3158" };

/** What stands on a flat roof: a water tank on legs, chimneys, and now and then a strip of neon along the edge. */
export function roof(k: Kit, x: number, top: number, z: number, w: number, d: number, seed: number): void {
  const r = dice(seed); k.put(x, top, z);
  if (r() < 0.55) {
    const a = (r() - 0.5) * (w - 4.5), b = (r() - 0.5) * (d - 4.5), R = 1.3 + r() * 0.6;
    for (const e of [-1, 1]) for (const f of [-1, 1]) k.beam([a + e * R * 0.7, 0, b + f * R * 0.7], [a + e * R * 0.6, 1.7, b + f * R * 0.6], 0.16, IRON);
    k.round(a, 1.6, b, [[R, 0], [R, R * 1.7]], 8, { color: "#a8684e", foot: 0.7 }); for (const h of [0.8]) k.round(a, 1.6 + h * R, b, [[R * 1.04, 0], [R * 1.04, 0.14]], 8, IRON); k.round(a, 1.6 + R * 1.7, b, [[R * 1.15, 0], [0, R * 0.8]], 8, { color: "#5a6090" });
  }
  for (let i = 0, n = 1 + Math.floor(r() * 3); i < n; i++) { const a = (r() - 0.5) * (w - 1.5), b = (r() - 0.5) * (d - 1.5), h = 1 + r() * 1.4; k.box(a, 0, b, 0.7, h, 0.7, { color: "#7a4a58" }); k.box(a, h, b, 0.95, 0.18, 0.95, { color: "#b9a6b8" }); }
  if (r() < 0.35) { const c = NEON[Math.floor(r() * 5)]; for (const e of [-1, 1]) { k.box(0, 0.45, (e * d) / 2 + e * 0.14, w, 0.16, 0.08, { color: c, glow: 2.2, foot: 1 }); k.box((e * w) / 2 + e * 0.14, 0.45, 0, 0.08, 0.16, d, { color: c, glow: 2.2, foot: 1 }); } }
}

/** A large sign high on a house further back, so that a wall of windows has a shape: upright in neon, or a lit board on its roof. `turn` makes +z the way out. */
export function skySign(k: Kit, x: number, street: number, z: number, turn: number, wide: number, high: number, cell: Cell, seed: number): void {
  const r = dice(seed), c = NEON[Math.floor(r() * 5)], neon: Paint = { color: c, glow: 2.4, foot: 1 };
  k.put(x, street, z, turn);
  if (r() < 0.5 && high > 12) {
    const long = Math.min(high * 0.55, 13), a = (r() < 0.5 ? -1 : 1) * (wide / 2 - 0.9), y0 = high - long - 1.5;
    k.box(a, y0, 0.8, 0.4, long, 1.7, DARK, { under: true }); for (const z0 of [0, 1.7]) k.box(a, y0, z0, 0.55, long, 0.16, neon);
    for (let at = y0 + 0.6; at < y0 + long - 1.4; at += 1.7) { const n = Math.floor(r() * 3); k.box(a, at, 0.85, 0.55, 0.24, 1.1, neon); k.box(a, at + 0.9, 0.85, 0.55, 0.24, n ? 1.1 : 0.5, neon); k.box(a, at, n === 1 ? 0.45 : 1.25, 0.55, 1.1, 0.24, neon); }
  } else {
    const w = Math.min(wide - 1, 10), h = w * 0.3;
    for (const e of [-1, 1]) k.beam([e * w * 0.35, high, -0.6], [e * w * 0.35, high + 1.2, -0.6], 0.2, IRON);
    k.box(0, high + 1.1, -0.6, w + 0.4, h + 0.4, 0.25, DARK); k.board(0, high + 1.3, -0.44, w, h, cell, 1.1);
    for (const e of [1.1, h + 1.4]) k.box(0, high + e, -0.44, w + 0.4, 0.12, 0.1, neon);
  }
}

/** One side of a house that looks at the road: a shop with an awning, balconies or an iron stair, and a sign that sticks out. `turn` makes +z the way out. */
export function facade(y: Yard, x: number, street: number, z: number, turn: number, wide: number, high: number, seed: number): void {
  const k = y.kit, r = dice(seed), pick = <T,>(a: readonly T[]): T => a[Math.floor(r() * a.length)];
  k.put(x, street, z, turn);
  const front = (x0: number, y0: number, w: number, h: number, out: number, q: Paint) => k.quad([x0, y0, out], [x0 + w, y0, out], [x0 + w, y0 + h, out], [x0, y0 + h, out], q);
  // A thin flat bar that looks outwards.
  const bar = (mid: number, y0: number, w: number, h: number, out: number, q: Paint) => front(mid - w / 2, y0, w, h, out, q);
  // The ledge above the shops.
  k.box(0, 3.5, 0.16, wide + 0.3, 0.3, 0.34, { color: "#a9a2cc" }, { under: true });
  const bays = Math.max(2, Math.floor(wide / 4.4)), bay = (wide - 0.5) / bays;
  for (let i = 0; i < bays; i++) {
    const x0 = -wide / 2 + 0.25 + i * bay, mid = x0 + bay / 2, cloth = pick(CLOTH), warm = pick(WARM), closed = r() < 0.14;
    front(x0 + 0.12, 0.1, bay - 0.24, 2.65, 0.05, { color: "#3b2c4c" });
    if (closed) { for (let j = 0; j < 5; j++) front(x0 + 0.3, 0.3 + j * 0.45, bay - 0.6, 0.34, 0.07, { color: "#66709c" }); continue; }
    front(x0 + 0.3, 0.55, bay - 1.45, 1.85, 0.07, { color: warm, glow: 1.25, foot: 0.75 });
    front(x0 + bay - 1.0, 0.1, 0.7, 2.3, 0.08, { color: warm, glow: 0.65, foot: 0.6 });
    // Shelves with things on them, seen against the light.
    for (const h of [0.95, 1.6]) { front(x0 + 0.3, h, bay - 1.45, 0.07, 0.09, DARK); for (let t = x0 + 0.45; t < x0 + bay - 1.45; t += 0.6) front(t, h + 0.07, 0.24, 0.16 + r() * 0.3, 0.09, { color: pick(["#5a2a50", "#2c4a78", "#7a3a30", "#1f4a48"]) }); }
    front(x0 + 0.3 + (bay - 1.45) / 2, 0.55, 0.08, 1.85, 0.1, DARK);
    // The awning, in stripes, with a hem.
    const n = 6, w = (bay - 0.1) / n;
    for (let j = 0; j < n; j++) { const a = x0 + 0.05 + j * w, q: Paint = { color: j % 2 ? "#e8e2f4" : cloth, foot: 1, glow: 0.06 }; k.quad([a, 2.55, 1.25], [a + w, 2.55, 1.25], [a + w, 3.2, 0.06], [a, 3.2, 0.06], q); k.quad([a, 2.25, 1.26], [a + w, 2.25, 1.26], [a + w, 2.55, 1.25], [a, 2.55, 1.25], q); k.tri([a, 2.25, 1.26], [a + w / 2, 2.07, 1.26], [a + w, 2.25, 1.26], q); }
    if (r() < 0.5) { const [px, py, pz] = k.world(mid, 2.1, 1.7); y.light.add(px, py, pz, warm, 0.9, 9); }
  }
  if (high < 7) return;
  const floors = Math.floor((high - 0.6) / 1.9), lit = () => ({ color: pick(WARM), glow: 1.15, foot: 0.8 });
  const stair = r() < 0.28 ? (r() - 0.5) * (wide - 5) : null;
  if (stair !== null) {
    for (let f = 2, way = 1; f < Math.min(floors, 9); f++, way = -way) {
      const h = f * 1.9 + 0.1; k.box(stair, h, 0.55, 3.2, 0.09, 1.0, IRON, { under: true });
      bar(stair, h + 0.9, 3.2, 0.09, 1.05, { color: "#6a76b0" }); for (const e of [-1.57, 0, 1.57]) bar(stair + e, h, 0.08, 0.9, 1.05, IRON);
      if (f > 2) k.beam([stair - way * 1.2, h - 1.9, 0.75], [stair + way * 1.2, h, 0.75], 0.09, { color: "#6a76b0" }, 0.5);
    }
  }
  for (let i = 0, n = 2 + Math.floor(r() * 3); i < n; i++) {
    const a = (r() - 0.5) * (wide - 3), h = (2 + Math.floor(r() * Math.max(1, Math.min(floors - 2, 5)))) * 1.9 + 0.05; if (stair !== null && Math.abs(a - stair) < 3) continue;
    front(a - 0.55, h, 1.1, 1.55, 0.09, lit()); front(a - 0.04, h, 0.08, 1.55, 0.1, DARK); for (const e of [-1, 1]) front(a + e * 0.75 - 0.18, h, 0.36, 1.55, 0.09, { color: pick(CLOTH) });
    k.box(a, h - 0.16, 0.45, 2.1, 0.16, 0.9, { color: "#c6bfe4" }, { under: true }); bar(a, h + 0.76, 2.1, 0.09, 0.9, IRON); for (let e = -1; e <= 1; e += 0.5) bar(a + e, h, 0.06, 0.76, 0.9, IRON);
    if (r() < 0.5) { k.box(a + 0.7, h, 0.6, 0.34, 0.3, 0.34, { color: "#b0603a" }); k.tri([a + 0.35, h + 0.3, 0.75], [a + 1.05, h + 0.3, 0.75], [a + 0.7, h + 1, 0.6], { color: "#2f8a5a" }); }
  }
  // A sign that sticks out, so that you read it as you come.
  if (r() < 0.6) {
    const e = r() < 0.5 ? -1 : 1, a = e * (wide / 2 - 0.5), c = pick(NEON), h = 2 + Math.floor(r() * 3), y0 = 4.1;
    k.box(a, y0, 0.75, 0.22, h * 0.85 + 0.3, 1.1, DARK, { under: true }); for (const z0 of [0.17, 1.33]) k.box(a, y0, z0, 0.3, h * 0.85 + 0.3, 0.09, { color: c, glow: 2.6, foot: 1 });
    for (let i = 0; i < h; i++) { const at = y0 + 0.3 + i * 0.85, kind = Math.floor(r() * 3); k.box(a, at, 0.75, 0.3, 0.14, 0.6, { color: c, glow: 2.6, foot: 1 }); k.box(a, at + 0.45, 0.75, 0.3, 0.14, kind ? 0.6 : 0.3, { color: c, glow: 2.6, foot: 1 }); if (kind < 2) k.box(a, at, kind ? 0.5 : 1, 0.3, 0.55, 0.14, { color: c, glow: 2.6, foot: 1 }); }
    const [px, py, pz] = k.world(a, y0 + 1, 2); y.light.add(px, py, pz, c, 1.1, 11);
  }
}

/** A ship with a round hull, rows of portholes, decks with lit windows, funnels and bulbs from its masts. It looks along x. */
export function liner(k: Kit, x: number, y: number, z: number, turn: number, size: number, hull: string, band: string): void {
  k.put(x, y, z, turn, size);
  const N = 28, L = 36, half = (t: number) => 7 * (t > 0.6 ? Math.max(0, 1 - ((t - 0.6) / 0.4) ** 2) ** 0.7 : t < 0.16 ? 0.62 + 0.38 * Math.sin((t / 0.16) * 1.5708) : 1);
  // From under the water to the rail: how high, how far out, how much the bow leans forward.
  const PROFILE: [number, number, number][] = [[-1, 0.74, 0], [0.3, 0.9, 1], [2, 0.98, 2.4], [4.4, 1.02, 4.4], [6, 1, 5.6]], COLORS = ["#8a2440", hull, hull, band];
  const at = (t: number, e: number, j: number): V3 => { const [h, out, lean] = PROFILE[j], sheer = j > 2 ? (2 * t - 1) ** 4 * 1.2 : 0; return [-L + t * 2 * L + Math.max(0, (t - 0.6) / 0.4) ** 2 * lean, h + sheer, e * half(t) * out]; };
  for (let i = 0; i < N; i++) for (const e of [-1, 1]) {
    const a = i / N, b = (i + 1) / N, l = e > 0 ? a : b, r = e > 0 ? b : a;
    for (let j = 0; j < 4; j++) k.quad(at(l, e, j), at(r, e, j), at(r, e, j + 1), at(l, e, j + 1), { color: COLORS[j], foot: j ? 1 : 0.7, glow: j === 3 ? 0.12 : 0.03 });
  }
  for (let i = 0; i < N; i++) k.quad(at(i / N, 1, 4), at((i + 1) / N, 1, 4), at((i + 1) / N, -1, 4), at(i / N, -1, 4), { color: "#8d95b5" });
  k.quad(at(0, -1, 0), at(0, 1, 0), at(0, 1, 4), at(0, -1, 4), { color: hull });
  // Portholes, round, with a dark ring.
  for (const e of [-1, 1]) for (let i = 0; i < 26; i++) {
    const t = 0.07 + i * 0.03, cx = -L + t * 2 * L + Math.max(0, (t - 0.6) / 0.4) ** 2 * 3.2, W = e * (half(t) + 0.08), dim = (i * 7) % 9 === 0;
    for (const [R, q, out] of [[0.66, { color: "#c8d0ee" }, 0], [0.45, { color: dim ? "#2a3a66" : "#ffdf94", glow: dim ? 0.2 : 2.1 }, 0.04]] as const)
      for (let j = 0; j < 6; j++) { const p = (n: number): V3 => [cx + Math.cos(n * 1.0472) * R, 3 + Math.sin(n * 1.0472) * R, W + e * out]; k.tri([cx, 3, W + e * out], p(e > 0 ? j : j + 1), p(e > 0 ? j + 1 : j), q); }
  }
  // Decks with round ends, each with a long row of windows.
  for (const [h, x0, x1, w] of [[6, -27, 17, 5.9], [9, -23, 12, 5.2], [12, -17, 6, 4.4]] as const) {
    const ring: [number, number][] = [];
    for (let i = 0; i <= 8; i++) { const a = -1.5708 + (i / 8) * 3.1416; ring.push([x1 - w + Math.cos(a) * w, Math.sin(a) * w]); }
    for (let i = 0; i <= 4; i++) { const a = 1.5708 + (i / 4) * 3.1416; ring.push([x0 + w * 0.5 + Math.cos(a) * w * 0.5, Math.sin(a) * w]); }
    ring.forEach((p, i) => {
      const q = ring[(i + 1) % ring.length], wall = (y0: number, y1: number, grow: number, paint: Paint, from = 0, to = 1) => { const m = (t: number, h2: number): V3 => [p[0] + (q[0] - p[0]) * t, h2, (p[1] + (q[1] - p[1]) * t) * grow]; k.quad(m(to, y0), m(from, y0), m(from, y1), m(to, y1), paint); };
      wall(h, h + 3, 1, { color: "#e4e8fa", foot: 0.8, glow: 0.1 });
      const long = Math.hypot(q[0] - p[0], q[1] - p[1]), n = Math.max(1, Math.round(long / 2.1));
      for (let j = 0; j < n; j++) wall(h + 0.9, h + 2.15, 1.012, { color: (i * 3 + j) % 11 === 4 ? "#3a4a7a" : "#ffd488", glow: (i * 3 + j) % 11 === 4 ? 0.2 : 1.55 }, (j + 0.16) / n, (j + 0.84) / n);
      wall(h + 2.78, h + 3.1, 1.05, { color: band, glow: 0.3 });
      k.tri([(x0 + x1) / 2, h + 3, 0], [q[0], h + 3, q[1]], [p[0], h + 3, p[1]], { color: "#8d95b5" });
    });
  }
  for (const [a, h] of [[-12, 15], [-3, 15]] as const) { k.round(a, h, 0, [[2.1, 0], [1.9, 3.2]], 14, { color: "#e8435a", glow: 0.25 }); k.round(a, h + 3.2, 0, [[1.93, 0], [1.85, 0.9]], 14, DARK); k.round(a, h + 1.4, 0, [[2.08, 0], [2.04, 0.6]], 14, { color: "#f4f6ff", glow: 0.3 }); }
  for (const a of [13, -22]) { k.pole(a, 9, 0, 0.16, 13, { color: "#f4f6ff" }, 5, 0.08); k.ball(a, 22.3, 0, 0.3, { color: "#ffffff", glow: 5 }, 1, 0); }
  const top = (a: number) => k.world(a, 22, 0), bow = k.world(L + 5, 7.6, 0), aft = k.world(-L, 7.4, 0), one = top(13), two = top(-22), colors = ["#ffd98a", "#ff8ad0", "#8ae6ff"];
  string(k, bow, one, 1.2, colors, 2.4, 0.22); string(k, one, two, 2, colors, 2.4, 0.22); string(k, two, aft, 1.2, colors, 2.4, 0.22);
}

/** The inside of the tunnel: glazed tiles that shine under the lamps, and two tubes of neon along which light runs. */
export function tiles(y: Yard, from: number, to: number, line: (s: number) => [number, number][]): THREE.Mesh {
  const at: number[] = [], skin: number[] = [], up: number[] = [], index: number[] = [], n = Math.ceil((to - from) / 4);
  let points = 0;
  for (let i = 0; i <= n; i++) {
    const s = from + ((to - from) * i) / n, ring = line(s); points = ring.length;
    let round = 0;
    ring.forEach(([lat, h], j) => {
      const q = y.at(s, lat, h); at.push(q.x, q.y, q.z);
      if (j) round += Math.hypot(lat - ring[j - 1][0], h - ring[j - 1][1]);
      skin.push(s - from, h, lat, round);
      // Into the tunnel, at right angles to the line around.
      const a = ring[Math.max(0, j - 1)], b = ring[Math.min(ring.length - 1, j + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nl = (b[1] - a[1]) / l, nh = -(b[0] - a[0]) / l, turn = q.turn;
      up.push(-Math.sin(turn) * nl, nh, Math.cos(turn) * nl);
    });
    if (i) for (let j = 0; j + 1 < points; j++) { const b = i * points + j, a = b - points; index.push(a, b, a + 1, a + 1, b, b + 1); }
  }
  const m = built({ position: [3, at], skin: [4, skin], inward: [3, up] }, index, new THREE.ShaderMaterial({
    uniforms: { time: clock, noise: noiseUniform }, side: THREE.DoubleSide, fog: false,
    vertexShader: "attribute vec4 skin; attribute vec3 inward; varying vec4 q; varying vec3 vAt, vN; void main() { q = skin; vAt = position; vN = inward; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }",
    fragmentShader: `uniform float time; uniform sampler2D noise; varying vec4 q; varying vec3 vAt, vN; float rnd(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      void main() {
        float s = q.x, h = q.y, round = q.w; vec2 size = vec2(.8, .46), uv = vec2(s, round) / size; uv.x += mod(floor(uv.y), 2.) * .5;
        vec2 id = floor(uv), f = fract(uv); vec2 d = min(f, 1. - f) * size; float e = fwidth(s) + fwidth(round), fade = 1. - smoothstep(.06, .4, e);
        float grout = (1. - smoothstep(.012, .012 + e, min(d.x, d.y))) * fade, ceil_ = smoothstep(5.3, 6.1, h);
        vec3 c = h < 1.5 ? vec3(.015, .07, .17) : h < 3.1 ? vec3(.62, .56, .46) : h < 3.5 ? vec3(.02, .02, .06) : vec3(.045, .2, .3);
        // A wave in other tiles along the middle of the wall.
        float wave = 2.3 + sin(s * .32) * .45; c = mix(c, vec3(.05, .3, .42), step(abs(h - wave), .26) * step(h, 3.1)); c = mix(c, vec3(.85, .28, .2), step(abs(h - wave - .45), .09) * step(h, 3.1));
        c = mix(c, vec3(.05, .055, .13), ceil_);
        c *= mix(1., .82 + .32 * rnd(id), fade * (1. - ceil_ * .7)); c = mix(c, c * .45 + .01, grout);
        // The lamps in the ceiling, one every eight metres.
        float a = abs(fract((s - 3.) / 8. + .5) - .5) * 8., near_ = exp(-a * a / 7.); c *= .55 + near_ * (.55 + .5 * smoothstep(1., 5.5, h));
        vec3 eye = normalize(vAt - cameraPosition), back = reflect(eye, normalize(vN) + (vec3(rnd(id + 3.), rnd(id + 5.), rnd(id + 7.)) - .5) * .07 * fade);
        float gloss = texture2D(noise, vec2(back.x + back.z, back.y * 2.) * .9 + s * .006).r;
        c += vec3(1., .85, .6) * smoothstep(.62, .86, gloss) * (.12 + .5 * near_) * (1. - grout) * (1. - ceil_) * .6;
        c += vec3(1., .82, .55) * pow(max(0., back.y), 3.) * near_ * .22 * (1. - grout);
        // The glow of the tubes on the tiles around them.
        vec3 neon = mod(floor(s / 16.), 2.) < .5 ? vec3(1., .12, .55) : vec3(.04, .8, 1.);
        float run = .5 + .5 * pow(.5 + .5 * sin(s * .39 - time * 7.), 6.);
        c += neon * exp(-abs(h - 3.3) * 2.6) * .22 * (1. - ceil_);
        float tube = smoothstep(.11 + e * .5, .07, abs(h - 3.3)); c = mix(c, neon * (1.2 + 2.2 * run) + .1, tube);
        gl_FragColor = vec4(c, 1.);
      }`,
  }), 0);
  m.frustumCulled = true; m.geometry.computeBoundingSphere(); return m;
}

/** A fish of about a metre, seen from the side: it looks along `dx, dy` from its middle. */
function fish(k: Kit, x: number, y: number, z: number, dx: number, dy: number, long: number, color: string): void {
  const l = Math.hypot(dx, dy), ux = dx / l, uy = dy / l, p = (a: number, b: number): V3 => [x + (ux * a - uy * b) * long, y + (uy * a + ux * b) * long, z], q: Paint = { color, glow: 0.3 }, under: Paint = { color: "#eef3ff", glow: 0.35 };
  const body: [number, number][] = [[0.5, 0], [0.26, 0.17], [-0.06, 0.15], [-0.32, 0.05], [-0.32, -0.05], [-0.06, -0.14], [0.26, -0.13]];
  for (let i = 0; i < body.length; i++) { const a = body[i], b = body[(i + 1) % body.length]; k.tri(p(0.05, 0), p(...a), p(...b), a[1] + b[1] < 0 ? under : q); }
  k.tri(p(-0.3, 0), p(-0.54, 0.16), p(-0.46, 0), q); k.tri(p(-0.3, 0), p(-0.46, 0), p(-0.54, -0.16), q);
  k.tri([p(0.34, 0.03)[0], p(0.34, 0.03)[1], z + 0.01], [p(0.28, 0.07)[0], p(0.28, 0.07)[1], z + 0.01], [p(0.27, 0.01)[0], p(0.27, 0.01)[1], z + 0.01], { color: "#10142c" });
}

/**
 * A stall of the fish market, high enough to be seen over the wall: fish on a slope of ice, big ones that hang from a rail, lanterns, and an awning that
 * you look under. It stands on 0 with its front towards +z.
 */
export function fishStall(k: Kit, x: number, y: number, z: number, turn: number, a: string, cell: Cell, seed: number): void {
  const r = dice(seed), W = 5, pick = () => ["#ff7a5a", "#7fc8ff", "#cfd8f8", "#ff9ac0", "#5fd8b8", "#ffc04a"][Math.floor(r() * 6)];
  k.put(x, y, z, turn);
  k.quad([-W / 2, 0, -1.4], [W / 2, 0, -1.4], [W / 2, 3.9, -1.4], [-W / 2, 3.9, -1.4], { color: "#8a5a48", foot: 0.7, glow: 0.22 });
  // Seen from behind: a hatch with light, and crates.
  k.quad([1.6, 1.5, -1.43], [-0.2, 1.5, -1.43], [-0.2, 2.8, -1.43], [1.6, 2.8, -1.43], { color: "#ffc66a", glow: 1.1, foot: 0.7 });
  k.box(-1.5, 0, -1.8, 1.1, 0.7, 0.7, { color: "#9a6844" }); k.box(-1.4, 0.7, -1.8, 0.9, 0.6, 0.6, { color: "#7a5038" });
  for (const e of [-1, 1]) { k.box((e * W) / 2, 0, -0.4, 0.18, 3.9, 2, { color: "#5a3a48" }); k.box((e * W) / 2, 0, 1.75, 0.14, 3.55, 0.14, { color: "#5a3a48" }); }
  // Shelves with jars at the back.
  for (const h of [2.35, 3]) { k.box(0, h, -1.25, W - 0.4, 0.08, 0.25, { color: "#4a2c38" }); for (let t = -2.1; t < 2.2; t += 0.55) k.box(t, h + 0.08, -1.25, 0.3, 0.18 + r() * 0.3, 0.18, { color: pick(), glow: 0.45 }); }
  // The counter, with the ice on it sloping towards you.
  k.box(0, 0, 0.55, W, 1.15, 1.9, { color: a });
  k.quad([-W / 2 + 0.1, 1.2, 1.55], [W / 2 - 0.1, 1.2, 1.55], [W / 2 - 0.1, 1.95, -0.3], [-W / 2 + 0.1, 1.95, -0.3], { color: "#94c4ee", glow: 0.18 });
  for (let row = 0; row < 2; row++) for (let i = 0; i < 4; i++) fish(k, -1.75 + i * 1.17 + (row ? 0.25 : -0.1), 1.62 + row * 0.42, 1.1 - row * 0.7, i % 2 ? 1 : -1, 0.12 * (r() - 0.5), 1.05, pick());
  // The big ones, by their tails.
  k.box(0, 3.3, 1.5, W, 0.09, 0.09, { color: "#2a3158" });
  for (let i = 0, n = 1 + Math.floor(r() * 2); i < n; i++) { const t = (seed % 2 ? -1 : 1) * (1.5 - i * 0.62); k.box(t, 3.1, 1.5, 0.03, 0.2, 0.03, { color: "#dfe5ff" }); fish(k, t, 2.56, 1.5, 0.05, -1, 1.05 + r() * 0.25, pick()); }
  for (const e of [-1, 1]) { k.box(e * 2.1, 3.15, 1.85, 0.03, 0.4, 0.03, { color: "#20243f" }); k.round(e * 2.1, 2.65, 1.85, [[0.1, 0], [0.26, 0.13], [0.26, 0.37], [0.1, 0.5]], 8, { color: e * (seed % 2 ? 1 : -1) > 0 ? "#ff6a3a" : "#ffc04a", glow: 2, foot: 1 }); }
  // The awning, and the board on it.
  const n = 8, w = (W + 0.4) / n;
  for (let i = 0; i < n; i++) { const l = -W / 2 - 0.2 + w * i, q: Paint = { color: i % 2 ? "#b9b4d8" : a, foot: 1 }; k.quad([l, 3.55, 1.95], [l + w, 3.55, 1.95], [l + w, 4.2, -1.45], [l, 4.2, -1.45], q); k.quad([l, 3.3, 1.96], [l + w, 3.3, 1.96], [l + w, 3.55, 1.95], [l, 3.55, 1.95], q); k.tri([l, 3.3, 1.96], [l + w / 2, 3.13, 1.96], [l + w, 3.3, 1.96], q); }
  k.box(0, 3.95, 0.3, W * 0.8, W * 0.18, 0.12, { color: "#1b2040" }); k.board(0, 3.99, 0.38, W * 0.74, W * 0.165, cell, 0.9);
}

/** A cat that sits and looks towards +z of the frame that is set. */
export function cat(k: Kit, x: number, y: number, z: number, color: string): void {
  const q: Paint = { color, glow: 0.12 };
  k.ball(x, y + 0.24, z - 0.05, 0.25, q, 1.15, 1, 0.8); k.ball(x, y + 0.63, z + 0.07, 0.17, q, 0.95, 1, 0.8);
  for (const e of [-1, 1]) { k.tri([x + e * 0.16, y + 0.69, z + 0.09], [x + e * 0.03, y + 0.76, z + 0.1], [x + e * 0.14, y + 0.9, z + 0.08], q); k.tri([x + e * 0.03, y + 0.76, z + 0.08], [x + e * 0.16, y + 0.69, z + 0.07], [x + e * 0.14, y + 0.9, z + 0.06], q); k.box(x + e * 0.065, y + 0.64, z + 0.235, 0.045, 0.045, 0.02, { color: "#c8ff6a", glow: 3 }); k.box(x + e * 0.09, y, z + 0.17, 0.08, 0.2, 0.1, q); }
  k.beam([x, y + 0.08, z - 0.25], [x + 0.36, y + 0.06, z - 0.1], 0.08, q); k.beam([x + 0.36, y + 0.06, z - 0.1], [x + 0.42, y + 0.4, z - 0.02], 0.07, q);
}

/** An umbrella over somebody who stands at (x, z). */
export function umbrella(k: Kit, x: number, street: number, z: number, color: string): void {
  k.put(x, street, z); k.pole(0.25, 1, 0, 0.025, 1.25, DARK, 4);
  k.round(0.1, 2.08, 0, [[0.85, 0], [0.62, 0.2], [0.3, 0.33], [0, 0.38]], 8, (j, i) => ({ color: i % 2 ? color : "#e8e6f6", glow: j ? 0.1 : 0.25, foot: 1 }), { smooth: false });
}

/** Steam that rises, grows and goes: [x, y, z, size, how high]. */
export function steam(list: readonly (readonly [number, number, number, number, number])[], color: string): THREE.Mesh {
  const at: number[] = [], grow: number[] = [], index: number[] = [], EACH = 7;
  list.forEach((p, n) => { for (let i = 0; i < EACH; i++) { const first = at.length / 4; for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { at.push(p[0], p[1], p[2], (i + (n % 3) / 3) / EACH); grow.push(u, v, p[3], p[4]); } index.push(first, first + 1, first + 2, first, first + 2, first + 3); } });
  return built({ position: [3, at.filter((_, i) => i % 4 !== 3)], at: [4, at], grow: [4, grow] }, index, new THREE.ShaderMaterial({
    uniforms: { time: clock, tint: { value: new THREE.Color(...rgb(color)) } }, transparent: true, depthWrite: false, fog: false,
    vertexShader: `attribute vec4 at, grow; uniform float time; varying vec2 q; varying float a; void main() {
      float t = fract(time * .16 + at.w); vec3 p = at.xyz + vec3(sin(t * 5. + at.w * 9.) * .25 + t * t * 1.4, t * grow.w, cos(t * 4. + at.w * 7.) * .2);
      vec4 v = viewMatrix * vec4(p, 1.); v.xy += grow.xy * grow.z * (.35 + t); q = grow.xy; a = smoothstep(0., .15, t) * (1. - t) * (1. - smoothstep(120., 260., -v.z)) * smoothstep(3., 9., -v.z); gl_Position = projectionMatrix * v; }`,
    fragmentShader: "uniform vec3 tint; varying vec2 q; varying float a; void main() { float k = max(0., 1. - dot(q, q)); gl_FragColor = vec4(tint, k * k * a * .45); }",
  }), 4);
}

/** The beam of a lighthouse, both ways, that goes round slowly. */
export function beacon(y: Yard, x: number, h: number, z: number): THREE.Mesh {
  const one = new THREE.ConeGeometry(11, 210, 16, 1, true).translate(0, -105, 0).rotateZ(Math.PI / 2), both = new THREE.BufferGeometry(), a = one.getAttribute("position"), n = one.getAttribute("normal"), at: number[] = [], up: number[] = [], far: number[] = [], index: number[] = [];
  for (const way of [1, -1]) { const first = at.length / 3; for (let i = 0; i < a.count; i++) { at.push(a.getX(i) * way, a.getY(i), a.getZ(i) * way); up.push(n.getX(i) * way, n.getY(i), n.getZ(i) * way); far.push(Math.abs(a.getX(i)) / 210); } for (const i of one.index!.array) index.push(first + i); }
  one.dispose(); both.setAttribute("position", new THREE.Float32BufferAttribute(at, 3)); both.setAttribute("normal", new THREE.Float32BufferAttribute(up, 3)); both.setAttribute("far", new THREE.Float32BufferAttribute(far, 1)); both.setIndex(index);
  const m = new THREE.Mesh(both, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: "attribute float far; varying float d, f; void main() { d = far; vec4 p = modelViewMatrix * vec4(position, 1.); f = abs(dot(normalize(normalMatrix * normal), normalize(p.xyz))); gl_Position = projectionMatrix * p; }",
    fragmentShader: "varying float d, f; void main() { gl_FragColor = vec4(vec3(1., .9, .62) * f * f * pow(max(0., 1. - d), 1.5) * .34, 1.); }" }));
  m.position.set(x, h, z); m.frustumCulled = false; m.renderOrder = 4; y.moving.push((t) => { m.rotation.y = t * 0.55; });
  return m;
}
