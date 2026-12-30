import * as THREE from "three";
import { software, solid } from "../../../../core/client/device.ts";
import { dice } from "../../../../core/client/nature.ts";
import { clock, noiseUniform, patch } from "../../../../core/client/shade.ts";
import { Bag, lamplit, rgb, type RGB, type V3 } from "./kit.ts";
import type { Yard } from "./parts.ts";

// What makes the living room of House Party soft and alive: a wooden floor with a rug and confetti, wallpaper, coloured party light that wanders over
// both with the dots of the mirror ball, plump cushions, balloons that sway, flames that live and plants with real leaves. All of it is a handful of
// shapes, and only with the graphics on Max: on Low the room is as plain as it was.

/** Where the mirror ball hangs. */
export const BALL = { x: 20, y: 88, z: -52 };
const BULBS = ["#ff4fb0", "#ffb457", "#5cf0c0", "#4fa8ff"];

// ---------------------------------------------------------------- shaders

const HEAD = `varying vec3 vAt, vUp; uniform sampler2D noise; uniform float time;
float rnd(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
vec3 bulb(float n) { return n < .25 ? vec3(1., .08, .43) : n < .5 ? vec3(1., .46, .1) : n < .75 ? vec3(.1, .87, .53) : vec3(.08, .39, 1.); }`;
/** Wide pools of coloured light that wander, and the small spots that the mirror ball throws all round the room. */
const PARTY = `
  vec3 pool = vec3(0.);
  for (int i = 0; i < 7; i++) { float f = float(i);
    vec3 c = vec3(-7. + 215. * sin(f * 2.4 + time * (.045 + .006 * f)), 14. + 22. * sin(f * 1.7 + time * .08), -5. + 225. * cos(f * 1.9 + time * (.038 + .004 * f)));
    vec3 d = vAt - c; float w = max(0., 1. - dot(d, d) / 8100.); pool += bulb(fract(f * .25 + .1)) * w * w; }
  vec3 v = vAt - vec3(${BALL.x}., ${BALL.y}., ${BALL.z}.); float far = length(v), lat = asin(clamp(v.y / far, -1., 1.)), row = floor(lat * 13.), ring = max(6., floor(cos((row + .5) / 13.) * 62.));
  float turn = (atan(v.z, v.x) / 6.2832 + time * .012) * ring + row * .37; vec2 cell = vec2(floor(turn), row), in_ = vec2((fract(turn) - .5) * 6.2832 * cos(lat) / ring, (fract(lat * 13.) - .5) / 13.) * far;
  float size = 1.1 + far * .011, spot = step(0., dot(vUp, -v)) * smoothstep(size, size * .55, length(in_)) * (1. - smoothstep(170., 340., far)) * step(.35, rnd(cell + 3.));
  totalEmissiveRadiance += diffuseColor.rgb * (pool * .75 + bulb(rnd(mod(cell, 61.))) * spot * 1.7) + bulb(rnd(mod(cell, 61.))) * spot * .09 + pool * .012;`;

/** Floor boards with a grain and a shine, the rug with its pile, confetti that was dropped, and light that falls in below the sofa. */
const BOARDS = `
  vec2 q = vAt.xz; float e = fwidth(q.x) + fwidth(q.y), fade = 1. - smoothstep(.35, 2.6, e);
  float lane = q.y / 6.4, id = floor(lane), along = q.x / 52. + rnd(vec2(id, 7.)), board = floor(along), tone = rnd(vec2(id, board));
  float grain = texture2D(noise, vec2(q.x * .0042 + tone, q.y * .085 + sin(q.x * .05 + tone * 20.) * .02)).r, fine = texture2D(noise, vec2(q.x * .021, q.y * .42 + tone)).g;
  vec3 wood = diffuseColor.rgb * (.78 + .42 * tone) * mix(1., (.7 + .6 * grain) * (.86 + .28 * fine), fade);
  wood *= 1. - .5 * fade * max(smoothstep(.07, .02, min(fract(lane), 1. - fract(lane))), smoothstep(.006, .002, min(fract(along), 1. - fract(along))));
  float flat_ = step(.5, vUp.y), ground = flat_ * step(vAt.y, 0.);
  // The rug, a little askew.
  vec2 d = q - vec2(60., 0.), r = vec2(d.x * .7518 + d.y * .6594, -d.x * .6594 + d.y * .7518), half_ = vec2(178.5, 105.); float edge = min(half_.x - abs(r.x), half_.y - abs(r.y)), rug = ground * step(0., edge);
  if (rug > 0.) {
    vec2 m = abs(fract(r / 42.) - .5); float dia = m.x + m.y;
    vec3 c = vec3(.43, .042, .19);
    c = mix(c, vec3(.1, .03, .25), smoothstep(.34, .36, dia)); c = mix(c, vec3(1., .66, .33), smoothstep(.035, .02, abs(dia - .34))); c = mix(c, vec3(.79, .12, .14), smoothstep(.15, .13, dia)); c = mix(c, vec3(1., .72, .36), smoothstep(.06, .045, dia));
    c = mix(c, vec3(.1, .02, .25), step(edge, 24.)); c = mix(c, vec3(1., .43, .1), step(edge, 12.)); c = mix(c, vec3(1., .72, .36), step(abs(edge - 18.), 1.6) + step(abs(mod(r.x + r.y, 9.) - 4.5), 1.6) * step(edge, 9.) * step(3., edge));
    float pile = texture2D(noise, q * .23).r, tuft = texture2D(noise, q * .071).g;
    wood = c * mix(1., (.55 + .9 * pile) * (.8 + .4 * tuft), fade * .85 + .15);
  }
  // Confetti, and crumbs.
  vec2 k = floor(q / 3.1), in_ = fract(q / 3.1) - .5 - (vec2(rnd(k), rnd(k + 9.)) - .5) * .6; float a = rnd(k + 4.) * 6.28; in_ = mat2(cos(a), sin(a), -sin(a), cos(a)) * in_;
  float bit = step(abs(in_.x), .17) * step(abs(in_.y), .07) * step(.82, rnd(k + 2.)) * flat_ * (1. - smoothstep(.2, .9, e));
  wood = mix(wood, bulb(rnd(k + 5.)) * .9, bit);
  diffuseColor.rgb = wood;
  // Below the sofa it is dark in the middle, and the light of the room falls in from both sides.
  float below = ground * step(-140., q.y) * step(q.y, 84.) * step(172., q.x) * step(q.x, 294.);
  if (below > 0.) { float side = min(q.x - 172., 294. - q.x), ray = .55 + .45 * texture2D(noise, vec2(q.y * .017, .3)).r; diffuseColor.rgb *= .62 + .9 * smoothstep(48., 4., side) * ray; }`;

/** Wallpaper with stripes and little diamonds, wooden panels below it and a rail in between. The ceiling stays quiet. */
const PAPER = `
  if (abs(vUp.y) < .5) {
    float u = abs(vUp.x) > .5 ? vAt.z : vAt.x, h = vAt.y, e = fwidth(u) + fwidth(h), fade = 1. - smoothstep(.6, 3.5, e);
    float stripe = abs(fract(u / 17.) - .5); vec3 c = diffuseColor.rgb * mix(1., .76, smoothstep(.22, .24, stripe) * step(30., h));
    c = mix(c, c * vec3(2.3, 1.5, 1.2), smoothstep(.02, .008, abs(stripe - .19)) * fade * step(30., h));
    vec2 m = fract(vec2(u / 17. + .5, h / 14.)) - .5; c = mix(c, c * vec3(2.6, 1.7, 1.), smoothstep(.2, .16, abs(m.x) * 1.5 + abs(m.y)) * fade * step(30., h));
    vec2 p = vec2(fract(u / 24.) - .5, (h - 14.) / 22.);
    vec3 panel = vec3(.19, .05, .14) * (.8 + .4 * texture2D(noise, vec2(u * .09, h * .006)).r);
    panel *= 1. + .9 * fade * step(abs(p.x), .37) * step(abs(p.y), .4) * (step(.33, abs(p.x)) + step(.36, abs(p.y))) * sign(p.y - p.x);
    c = mix(c, panel, step(h, 28.));
    c = mix(c, vec3(.82, .72, .85), step(abs(h - 29.), 1.3) + step(h, 5.));
    c *= .82 + .3 * texture2D(noise, vec2(u, h) * .006).g;
    diffuseColor.rgb = c;
  }`;

/** A weave, for everything soft. */
const WEAVE = `vec3 p = vAt * 1.3; float fade = 1. - smoothstep(.2, 1.1, fwidth(p.x) + fwidth(p.y) + fwidth(p.z));
  diffuseColor.rgb *= (.86 + .28 * texture2D(noise, vAt.xz * .045 + vAt.y * .031).r) * (1. + fade * .11 * sin(p.x * 3.1 + p.y * 1.7) * sin(p.z * 3.1 - p.y * 2.3));`;

const made = new Map<string, THREE.Material>();
function material(key: "boards" | "paper" | "weave" | "gloss" | "flame"): THREE.Material {
  let m = made.get(key); if (m) return m;
  const at = { uniforms: { noise: noiseUniform, time: clock }, vertex: "vAt = (modelMatrix * vec4(transformed, 1.)).xyz; vUp = normal;" };
  const sway = { attributes: "attribute vec2 sway;", uniforms: { time: clock } };
  if (key === "flame") m = patch(new THREE.MeshBasicMaterial({ vertexColors: true }), { ...sway, key: "houseflame", head: "uniform float time;",
    move: "float a = time * 6.3 + sway.y, h = sway.x; transformed.y += h * (sin(a) * .11 + sin(a * 1.71 + 2.) * .08); transformed.x += h * h * sin(a * .63) * .16; transformed.z += h * h * sin(a * .47 + 1.) * .12;" });
  else if (key === "gloss") m = patch(lamplit(solid({ vertexColors: true, roughness: 0.3 })), { ...sway, key: "housegloss", head: "uniform float time;",
    move: "float a = time * .8 + sway.y, h = sway.x; transformed.x += sin(a) * h; transformed.z += cos(a * .77) * h * .8; transformed.y += sin(a * 1.31) * h * .3;",
    end: "float rim = pow(1. - abs(dot(normal, normalize(vViewPosition))), 2.5), shine = pow(max(dot(normal, normalize(vec3(-.45, .6, .66))), 0.), 24.); outgoingLight += diffuseColor.rgb * rim * .7 + vec3(1., .93, 1.) * shine * .75;" });
  else if (key === "weave") m = patch(lamplit(solid({ vertexColors: true, roughness: 0.86, side: THREE.DoubleSide })), { ...at, key: "houseweave", head: "varying vec3 vAt, vUp; uniform sampler2D noise;", color: WEAVE });
  else m = patch(lamplit(solid({ vertexColors: true, roughness: key === "boards" ? 0.42 : 0.9 })), { ...at, key: `house${key}`, head: HEAD, color: key === "boards" ? BOARDS : PAPER, light: PARTY });
  made.set(key, m); return m;
}

// ---------------------------------------------------------------- shapes

const pow = (v: number, e: number) => Math.sign(v) * Math.abs(v) ** e;

export class Deco {
  readonly wood = new Bag(); private walls = new Bag(); readonly soft = new Bag(); private gloss = new Bag(); private swayGloss: number[] = []; private fire = new Bag(); private swayFire: number[] = [];
  constructor(private y: Yard) {}
  /** What everything soft is made of. */
  get cloth(): THREE.Material { return material("weave"); }

  /** A flat piece with four corners, cut in `n` by `n`, so that light can lie on it. The corners go round like those of a `quad`. */
  sheet(bag: Bag, a: V3, b: V3, c: V3, d: V3, color: string, nx: number, ny: number): void {
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [d[0] - a[0], d[1] - a[1], d[2] - a[2]], n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(n[0], n[1], n[2]) || 1, col = rgb(color), first = bag.n;
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { const s = i / nx, t = j / ny, m = (k: 0 | 1 | 2) => (a[k] + (b[k] - a[k]) * s) * (1 - t) + (d[k] + (c[k] - d[k]) * s) * t; bag.point(m(0), m(1), m(2), n[0] / l, n[1] / l, n[2] / l, col, 1, 0, 0, 0); }
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const p = first + j * (nx + 1) + i, q = p + nx + 1; bag.index.push(p, p + 1, q + 1, p, q + 1, q); }
  }
  /** Boards of wood, for a floor or a table. */
  boards(a: V3, b: V3, c: V3, d: V3, color: string, nx = 1, ny = 1): void { this.sheet(this.wood, a, b, c, d, color, nx, ny); }
  room(x0: number, x1: number, z0: number, z1: number, floor: number, high: number): void {
    const n = (l: number) => Math.round(l / 9), top = floor + high;
    this.boards([x0, floor, z1], [x1, floor, z1], [x1, floor, z0], [x0, floor, z0], "#96583a", n(x1 - x0), n(z1 - z0));
    const low = floor - 0.4;
    for (const [ax, az, bx, bz] of [[x0, z0, x1, z0], [x1, z0, x1, z1], [x1, z1, x0, z1], [x0, z1, x0, z0]]) this.sheet(this.walls, [ax, low, az], [bx, low, bz], [bx, top + 0.4, bz], [ax, top + 0.4, az], "#714a9e", Math.round(Math.hypot(bx - ax, bz - az) / 22), 7);
    this.sheet(this.walls, [x0, top + 0.4, z0], [x1, top + 0.4, z0], [x1, top + 0.4, z1], [x0, top + 0.4, z1], "#2f1c52", 12, 11);
  }

  /** A plump thing: a box with everything round, w by h by d around its middle. `e` below 1 makes it squarer. `tip` leans it back along x. */
  pillow(x: number, y: number, z: number, w: number, h: number, d: number, color: string, o: { e?: number; turn?: number; tip?: number; piping?: string; sides?: number; bumps?: number; glow?: number; bag?: Bag } = {}): void {
    const bag = o.bag ?? this.soft, e = o.e ?? 0.3, N = o.sides ?? 28, M = Math.max(6, Math.round(N * 0.55)), c = Math.cos(o.turn ?? 0), s = Math.sin(o.turn ?? 0), tip = o.tip ?? 0, col = rgb(color), pipe = o.piping ? rgb(o.piping) : null, glow = o.glow ?? 0, rnd = dice(Math.round(Math.abs(x * 7 + z * 13 + y)) + 3);
    const rows: [number, number, RGB][] = []; for (let j = 0; j <= M; j++) { const v = (j / M - 0.5) * Math.PI; if (pipe && j === M / 2) continue; rows.push([v, 1, col]); }
    if (pipe) { const at = rows.findIndex((r) => r[0] > 0); rows.splice(at, 0, [-0.09, 1, col], [-0.04, 1.035, pipe], [0.04, 1.035, pipe], [0.09, 1, col]); rows.sort((a, b) => a[0] - b[0]); }
    const first = bag.n, jit = Array.from({ length: (N + 1) * rows.length }, () => 1 + (rnd() - 0.5) * (o.bumps ?? 0));
    rows.forEach(([v, out, paint], j) => { for (let i = 0; i <= N; i++) {
      const u = (i / N) * Math.PI * 2, cv = Math.cos(v), sv = Math.sin(v), k = jit[(i % N) + j * (N + 1)], lx = pow(cv, e) * pow(Math.cos(u), e) * (w / 2) * out * k, lz = pow(cv, e) * pow(Math.sin(u), e) * (d / 2) * out * k, ly = pow(sv, e) * (h / 2) * k;
      let nx = pow(cv, 2 - e) * pow(Math.cos(u), 2 - e) / w, nz = pow(cv, 2 - e) * pow(Math.sin(u), 2 - e) / d, ny = pow(sv, 2 - e) / h; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
      const X = lx + ((ly + h / 2) / h) * tip; bag.point(x + X * c - lz * s, y + ly, z + X * s + lz * c, nx * c - nz * s, ny, nx * s + nz * c, paint, 0.78 + 0.22 * (sv * 0.5 + 0.5), 0, 0, glow);
    } });
    for (let j = 0; j + 1 < rows.length; j++) for (let i = 0; i < N; i++) { const p = first + j * (N + 1) + i, q = p + N + 1; bag.index.push(p, q, q + 1, p, q + 1, p + 1); }
  }

  /** A shiny ball, a little long, like a balloon. `sway` is how far it swings, in metres. */
  balloon(x: number, y: number, z: number, r: number, color: string, sway = 0, phase = 0): void {
    const bag = this.gloss, col = rgb(color), N = r < 1 ? 6 : 12, M = r < 1 ? 4 : 8, first = bag.n;
    for (let j = 0; j <= M; j++) { const v = (j / M - 0.5) * Math.PI, pinch = 1 - 0.14 * Math.max(0, -Math.sin(v)) ** 2; for (let i = 0; i <= N; i++) { const u = (i / N) * Math.PI * 2, nx = Math.cos(v) * Math.cos(u), ny = Math.sin(v), nz = Math.cos(v) * Math.sin(u); bag.point(x + nx * r * pinch, y + ny * r * 1.22, z + nz * r * pinch, nx, ny, nz, col, 0.8 + 0.2 * (ny * 0.5 + 0.5), 0, 0, 0.2); this.swayGloss.push(sway, phase); } }
    for (let j = 0; j < M; j++) for (let i = 0; i < N; i++) { const p = first + j * (N + 1) + i, q = p + N + 1; bag.index.push(p, q, q + 1, p, q + 1, p + 1); }
    if (r >= 1) this.cord([x, y - r * 1.6, z], [x, y - r * 1.16, z], r * 0.16, color, sway, sway, phase, r * 0.05);
  }
  /** A thin string or ribbon that goes along with what hangs on it. */
  cord(a: V3, b: V3, wide: number, color: string, swayA: number, swayB: number, phase: number, wideB = wide): void {
    const bag = this.gloss, col = rgb(color);
    for (const [dx, dz] of [[1, 0], [0, 1]]) { const first = bag.n; for (const [p, w, sway] of [[a, wide, swayA], [b, wideB, swayB]] as const) for (const s of [-1, 1]) { bag.point(p[0] + dx * w * s, p[1], p[2] + dz * w * s, dz, 0, dx, col, 1, 0, 0, 0.25); this.swayGloss.push(sway, phase); } bag.index.push(first, first + 1, first + 3, first, first + 3, first + 2, first, first + 3, first + 1, first, first + 2, first + 3); }
  }
  /** A bunch of balloons that are tied to the floor at one place, `high` metres up. */
  bunch(x: number, floor: number, z: number, high: number, n: number, r: number, phase: number): void {
    for (let i = 0; i < n; i++) { const a = i * 2.4 + phase, out = r * 0.45 + Math.sqrt(i) * r * 0.82, u: V3 = [x + Math.cos(a) * out, floor + high + ((i * 7) % 5) * r * 0.75 - out * 0.5, z + Math.sin(a) * out], swing = 1 + (u[1] - floor) * 0.022, p = phase + i * 0.35; this.balloon(...u, r, ["#ff4fb0", "#ffb457", "#5cf0c0", "#4fa8ff", "#ff7a4a", "#c77dff"][i % 6], swing, p); this.cord([x, floor + 2, z], [u[0], u[1] - r * 1.55, u[2]], 0.09, "#d8d0f0", 0, swing, p); }
  }
  /** Small flags on a string that hangs from a to b. */
  bunting(a: V3, b: V3, sag: number, size: number): void {
    const l = Math.hypot(b[0] - a[0], b[2] - a[2]), n = Math.max(4, Math.round(l / (size * 1.25))), dx = (b[0] - a[0]) / l, dz = (b[2] - a[2]) / l, at = (t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t], bag = this.gloss;
    for (let i = 0; i < n; i++) { const p = at(i / n), q = at((i + 1) / n), m = at((i + 0.5) / n), h = Math.sin(((i + 0.5) / n) * Math.PI) * 0.6; this.cord(p, q, 0.1, "#fff3dc", (Math.sin((i / n) * Math.PI) * 0.6), (Math.sin(((i + 1) / n) * Math.PI) * 0.6), 1);
      const col = rgb(BULBS[i % 4]), first = bag.n, w = size * 0.5; for (const [px, py, pz, sway] of [[m[0] - dx * w, m[1], m[2] - dz * w, h], [m[0] + dx * w, m[1], m[2] + dz * w, h], [m[0], m[1] - size * 1.4, m[2], h * 1.8]]) { bag.point(px, py, pz, -dz, 0, dx, col, 1, 0, 0, 0.45); this.swayGloss.push(sway, 1 + (py < m[1] - 1 ? i * 0.7 : 0)); } bag.index.push(first, first + 1, first + 2, first, first + 2, first + 1); }
  }
  /** A flame of a candle, with its wick at x, y, z. */
  flame(x: number, y: number, z: number, size = 1): void {
    const bag = this.fire, phase = x * 1.3 + z * 0.7, N = 8;
    for (const [r, high, low, mid, k] of [[0.44, 2.05, "#ff7a1c", "#ffb52e", 1.7], [0.23, 1.15, "#ffd27a", "#fff6d0", 3]] as const) {
      const line = [[0, 0], [0.8, 0.12], [1, 0.3], [0.75, 0.55], [0.34, 0.78], [0, 1]], first = bag.n, a = rgb(low), b = rgb(mid);
      line.forEach(([w, t]) => { for (let i = 0; i <= N; i++) { const u = (i / N) * Math.PI * 2, out = Math.cos(u) * w * r * size * (r < 0.3 ? 1.9 : 1), side = Math.sin(u) * w * r * size * (r < 0.3 ? 1.9 : 1), m = Math.min(1, t * 1.8); bag.point(x + out, y + t * high * size, z + side, 0, 1, 0, [a[0] + (b[0] - a[0]) * m, a[1] + (b[1] - a[1]) * m, a[2] + (b[2] - a[2]) * m], k, 0, 0, 0); this.swayFire.push(t * size, phase); } });
      // The inner flame shows through the outer one because it is wider at the foot.
      for (let j = 0; j + 1 < line.length; j++) for (let i = 0; i < N; i++) { const p = first + j * (N + 1) + i, q = p + N + 1; bag.index.push(p, q, q + 1, p, q + 1, p + 1); }
    }
  }

  /** A leaf of a house plant: from `a`, `long` metres towards `dir`, up first and hanging later, with deep cuts in its side. */
  leaf(a: V3, dir: number, long: number, rise: number, wide: number, color: string): void {
    const bag = this.soft, C = Math.cos(dir), S = Math.sin(dir), col = rgb(color), pale: RGB = [col[0] * 1.9 + 0.02, col[1] * 1.55, col[2] * 1.2], dim: RGB = [col[0] * 0.62, col[1] * 0.7, col[2] * 0.85], N = 14, first = bag.n;
    const at = (t: number, side: number): V3 => { const w = wide * Math.sin(Math.PI * Math.min(1, t * 0.93 + 0.04)) ** 0.7 * (1 - 0.3 * t) * (Math.abs(side) > 0.8 && Math.floor(t * N) % 3 === 2 ? 0.55 : 1) * side, out = long * t * (1 - 0.18 * t); return [a[0] + C * out - S * w, a[1] + rise * Math.sin(t * 2.2) + Math.abs(side) * wide * 0.22, a[2] + S * out + C * w]; };
    const SIDES = [-1, -0.5, -0.07, 0.07, 0.5, 1];
    for (let j = 0; j <= N; j++) { const t = j / N, slope = (rise * 2.2 * Math.cos(t * 2.2)) / long, l = Math.hypot(slope, 1); SIDES.forEach((side) => { const p = at(t, side), tilt = side * 0.3; bag.point(...p, (-C * slope) / l + S * tilt, 1 / l, (-S * slope) / l - C * tilt, Math.abs(side) < 0.1 ? pale : side < 0 ? col : dim, 0.75 + 0.35 * t, 0, 0, 0.06); }); }
    for (let j = 0; j < N; j++) for (let i = 0; i < SIDES.length - 1; i++) { const p = first + j * SIDES.length + i, q = p + SIDES.length; bag.index.push(p, q, q + 1, p, q + 1, p + 1); }
  }
  /** A plant in a pot, on the floor. */
  plant(x: number, floor: number, z: number, size: number, pot: string): void {
    const k = this.y.kit, rnd = dice(Math.round(Math.abs(x + z * 3)) + 11); k.put(x, floor, z, 0, size);
    k.round(0, 0, 0, [[6, 0], [7, 0.6], [9, 10], [9.8, 10.4], [9.8, 12], [8.4, 12]], 20, (j) => ({ color: j === 3 ? "#ffd9a0" : pot, foot: 0.75 })); k.round(0, 11.4, 0, [[8.6, 0], [0, 0.8]], 20, { color: "#3a2018" });
    for (let i = 0; i < 13; i++) { const dir = i * 2.39996 + rnd(), up = 4 + (i % 4) * 4.5 + rnd() * 2, out = 2 + rnd() * 3, top: V3 = [x + Math.cos(dir) * out * size, floor + (12 + up) * size, z + Math.sin(dir) * out * size]; k.put(0, 0, 0); k.beam([x, floor + 11 * size, z], top, 0.6 * size, { color: "#3a7a46" }); this.leaf(top, dir, (11 + rnd() * 7) * size, (3 + rnd() * 4) * size, (4 + rnd() * 2) * size, ["#1f8a4c", "#2fa45a", "#176f48", "#49b256"][i % 4]); }
  }

  finish(): void {
    const mesh = (bag: Bag, m: THREE.Material, shadow: boolean, sway?: number[]) => { if (!bag.n) return; const g = bag.shape(this.y.light); if (sway) g.setAttribute("sway", new THREE.Float32BufferAttribute(sway, 2)); const o = new THREE.Mesh(g, m); o.castShadow = shadow; o.receiveShadow = true; o.matrixAutoUpdate = false; this.y.extra.push(o); };
    mesh(this.wood, material("boards"), false); mesh(this.walls, material("paper"), false); mesh(this.soft, material("weave"), false); mesh(this.gloss, material("gloss"), false, this.swayGloss); mesh(this.fire, material("flame"), false, this.swayFire);
  }
}

const decos = new WeakMap<Yard, Deco>();
/** The soft things of one place while it is built, and nothing with the graphics on Low. */
export function decoOf(y: Yard): Deco | null {
  if (software) return null;
  let d = decos.get(y); if (!d) decos.set(y, (d = new Deco(y))); return d;
}
