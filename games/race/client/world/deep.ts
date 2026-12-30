import * as THREE from "three";
import { software, solid } from "../../../../core/client/device.ts";
import { LOOKS } from "../../../../core/client/light.ts";
import { clock, noiseUniform, patch } from "../../../../core/client/shade.ts";
import { skyline } from "../../../../core/client/sky.ts";
import { heightAt, spot, type Track } from "../../track.ts";
import { DRAIN } from "../../tracks/deep.ts";
import { Kit, kitMaterial, lamplit, rgb, type Paint, type RGB, type Steps, type V3 } from "./kit.ts";
import { bow, landOf, lines, sweep } from "./land.ts";
import { dot, paper, plain, poly, signs } from "./paper.ts";
import type { Yard } from "./parts.ts";
import type { Site } from "./place.ts";
import { reefs, scaly } from "./reef.ts";
import { boat, palm, stall, stone, string, tube } from "./shapes.ts";

// The bottom of the sea on the day somebody pulled the plug. The water has moved aside and stands in walls, with fish in it. A harbour without water, a wreck
// to drive through, a ship that stands on its nose, the drain, a wood of kelp, and a serpent that swims over the road and never gets to the other side.

const S = signs({
  hold: plain("THE HOLD", "#5a3420", "#ffd98a", undefined, { edge: "#2a160c" }),
  pull: plain("DO NOT PULL", "#e8322e", "#ffffff", undefined, { size: 88 }),
  tide: plain("BACK AT HIGH TIDE", "#f4f6ff", "#0b6e7f", undefined, { size: 68 }),
  wet: plain("WET FLOOR", "#ffd23d", "#17303a", (g) => { for (const x of [18, 432]) { poly(g, "#17303a", x + 30, 16, x + 62, 112, x - 2, 112); dot(g, x + 30, 84, 11, "#ffd23d"); } }, { wide: 330, size: 80 }),
  lost: plain("LOST: ONE SEA", "#fff6e0", "#a6492e", undefined, { size: 76 }),
  crossing: plain("SERPENT CROSSING", "#ffd23d", "#1d3a2c", undefined, { size: 66 }),
  caps: plain("BATHING CAPS ONLY", "#ff5fa2", "#fff6fb", undefined, { size: 64, edge: "#a3265f" }),
  low: plain("LOW TIDE. VERY LOW", "#0b6e7f", "#c9fff4", undefined, { size: 62 }),
  oops: plain("S.S. OOPS", "#17202e", "#ffffff", undefined, { size: 92 }),
  kelp: plain("KEEP OFF THE KELP", "#1f5f3a", "#e6ffc8", undefined, { size: 64 }),
  guard: plain("LIFEGUARD: DAY OFF", "#ff6f59", "#fff6e8", undefined, { size: 62 }),
  scoop: plain("SAND WITCHES", "#8fe6ff", "#8a2a6a", undefined, { size: 74 }),
  dive: plain("NO DIVING", "#f4f6ff", "#e02a4a", undefined, { size: 92 }),
  fish: plain("FISH: LOOK LEFT", "#113a5a", "#7df3ff", undefined, { size: 70 }),
});

/** How high the sea stands, and the water in the drain. */
const TOP = 20, DRAINED = -22.5;
const LOOK = { hazeFrom: 70, hazeTo: 640, haze: "#4fb9bd", power: 3.7, fill: 1.35, key: "#fff0cc", from: [-0.34, 1, 0.3] as [number, number, number], sky: "#a8f0f0", ground: "#7f9a80", top: "#1b86c4", mid: "#5cc9de", horizon: "#d2f7ee", low: "#4fb9bd", clouds: 0.6, edge: "#c9fff4" };
const RUST = "#a6492e", CORAL = ["#ff6f59", "#ff9a5a", "#ff5f9e", "#c77dff", "#ffd166", "#f4f0e0"], ROCK = ["#4f7f86", "#5d8f8c", "#6b8a7c", "#48707c", "#7b9a86"], WOOD = ["#7a5238", "#896044", "#6d4a34", "#957052"];
const ease = (a: number, b: number, v: number) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); }, mix = (a: number, b: number, t: number) => a + (b - a) * t;
/** The part of the shortcut that runs through the wreck and over its deck, in metres of the shortcut. */
const WRECK = { from: 70, open: 122, to: 189 };

/** One place at the foot of a wall: `nx`, `nz` looks to the road, `u` is how far along the wall it is. */
interface Foot { x: number; z: number; nx: number; nz: number; u: number; low: number; kind: "water" | "quay" | "beach" }
interface Shape { high(x: number, z: number): number; /** Metres behind the walls. Below 0 is between them. */ behind(x: number, z: number): number; outside(x: number, z: number): boolean; beach(x: number, z: number): number }

function shapeOf(t: Track): Shape {
  const main = t.paths[0], cut = t.paths[1], L = t.length, at: [number, number, number, number, number, number, number][] = [], ring: [number, number][] = [];
  const s0 = t.where(9.1), near = (s: number, a: number, b: number) => { const d = (((s - a) % L) + L) % L; return d < (((b - a) % L) + L) % L; };
  // How far the water keeps from the road on the outside and on the inside. In the harbour there is more room.
  for (let i = 0; i < main.n; i += 5) {
    const s = i * main.step, port = near(s, s0, t.where(0.2)), sand = near(s, t.where(8.8), t.where(9.3)), wob = 3 * Math.sin(s * 0.021) + 2 * Math.sin(s * 0.05 + 1), wide = main.half[i] + Math.max(main.left[i], main.right[i]);
    at.push([main.x[i], main.y[i], Math.min(main.z[i], main.z[(i + 1) % main.n], main.z[(i + main.n - 1) % main.n]) - Math.abs(main.tilt[i]) * wide, wide, (sand ? 74 : port ? 44 : 31) + wob, (port ? 42 : 30) - wob, 0]);
    ring.push([main.x[i], main.y[i]]);
  }
  for (let i = 0; i < cut.n; i += 5) { const s = i * cut.step; at.push([cut.x[i], cut.y[i], cut.z[i], 5, 22, 22, s > WRECK.from - 14 && s < WRECK.to + 34 ? 2 : 1]); }
  const flat = new Float64Array(at.flat()), rx = new Float64Array(ring.map((q) => q[0])), rz = new Float64Array(ring.map((q) => q[1]));
  const outside = (x: number, z: number) => { let odd = true; for (let i = 0, j = rx.length - 1; i < rx.length; j = i++) { const a = rx[i], b = rz[i], c = rx[j], d = rz[j]; if (b > z !== d > z && x < ((c - a) * (z - b)) / (d - b) + a) odd = !odd; } return odd; };
  const behind = (x: number, z: number) => { const out = outside(x, z) ? 4 : 5; let least = 1e6; for (let i = 0; i < flat.length; i += 7) { const a = flat[i] - x, b = flat[i + 1] - z, far = least + flat[i + out], d = a * a + b * b; if (far > 0 && d < far * far) least = Math.sqrt(d) - flat[i + out]; } return least; };
  const beach = (x: number, z: number) => ease(-205, -262, x) * ease(196, 128, z);
  const high = (x: number, z: number): number => {
    let sum = 0, w = 0, free = Infinity, top = Infinity;
    for (let i = 0; i < flat.length; i += 7) {
      const a = flat[i], b = flat[i + 1], h = flat[i + 2], wide = flat[i + 3], over = flat[i + 6], d = Math.sqrt((a - x) * (a - x) + (b - z) * (b - z)), f = d - wide; if (over < 2) { const e = d > 3 ? d : 3, k = 1 / (e * e * e); sum += h * k; w += k; if (f < free) free = f; }
      if (f < 17) top = Math.min(top, h - (over === 2 ? 1.5 : 0.6) + Math.max(0, f - 12.8) * 0.9);
    }
    const room = ease(11, 40, free), b = beach(x, z); let y = sum / w - 0.8 + room * (1.2 + 1.5 * Math.sin(x * 0.06 + 1) * Math.cos(z * 0.05) + 0.9 * Math.sin(x * 0.13 + z * 0.1));
    if (b > 0 && outside(x, z)) y += b * Math.min(26, Math.max(0, free - 9) * 0.42);
    const drain = Math.hypot(x - DRAIN.x, z - DRAIN.y); if (drain < DRAIN.r + 13) y = Math.min(y, -15.7);
    return Math.min(y, top);
  };
  return { high, behind, outside, beach };
}

/** The lines where the water stands: one around everything, and one inside the lap. */
function* feetOf(land: Shape): Steps<Foot[][]> {
  const STEP = 8, X0 = -460, Z0 = -120, W = 112, H = 102, g = new Float64Array(W * H); for (let k = 0; k < H; k++) { yield; for (let i = 0; i < W; i++) g[i + k * W] = land.behind(X0 + i * STEP, Z0 + k * STEP); }
  // Around every square: where the line comes in, and where it goes out. The way out of one is the way into the next.
  const next = new Map<number, [number, V3]>(), id = (i: number, k: number, up: number) => (i + k * W) * 2 + up;
  for (let k = 0; k < H - 1; k++) for (let i = 0; i < W - 1; i++) {
    const c = [[i, k], [i + 1, k], [i + 1, k + 1], [i, k + 1]] as const, e = [id(i, k, 0), id(i + 1, k, 1), id(i, k + 1, 0), id(i, k, 1)], hits: { in: boolean; e: number; p: V3 }[] = [];
    for (let j = 0; j < 4; j++) { const [a, b] = c[j], [m, n] = c[(j + 1) % 4], v = g[a + b * W], w = g[m + n * W]; if (v < 0 === w < 0) continue; const f = v / (v - w); hits.push({ in: w < 0, e: e[j], p: [X0 + (a + (m - a) * f) * STEP, 0, Z0 + (b + (n - b) * f) * STEP] }); }
    hits.forEach((h, j) => { if (h.in) next.set(h.e, [hits[(j + 1) % hits.length].e, h.p]); });
  }
  const out: Foot[][] = [];
  while (next.size) {
    let line: [number, number][] = [], at = next.keys().next().value!; for (;;) { const n = next.get(at); if (!n) break; next.delete(at); line.push([n[1][0], n[1][2]]); at = n[0]; } if (line.length < 40) continue; yield;
    for (let pass = 0; pass < 7; pass++) line = line.map(([x, z], i) => { const a = line[(i + line.length - 1) % line.length], b = line[(i + 1) % line.length]; return [x * 0.5 + (a[0] + b[0]) * 0.25, z * 0.5 + (a[1] + b[1]) * 0.25]; });
    const far = [0]; for (let i = 0; i < line.length; i++) { const a = line[i], b = line[(i + 1) % line.length]; far.push(far[i] + Math.hypot(b[0] - a[0], b[1] - a[1])); }
    const long = far.at(-1)!, n = Math.round(long / 6.5), pts: [number, number][] = []; for (let i = 0, j = 0; i < n; i++) { const s = (i / n) * long; while (far[j + 1] < s) j++; const f = (s - far[j]) / (far[j + 1] - far[j] || 1), a = line[j], b = line[(j + 1) % line.length]; pts.push([mix(a[0], b[0], f), mix(a[1], b[1], f)]); }
    const feet = pts.map(([x, z], i): Foot => { const a = pts[(i + n - 1) % n], b = pts[(i + 1) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return { x, z, nx: -(b[1] - a[1]) / l, nz: (b[0] - a[0]) / l, u: (i / n) * long, low: 0, kind: "water" }; });
    // To the road, whichever way round the line goes.
    let way = 0; for (const f of feet) way += land.behind(f.x + f.nx * 3, f.z + f.nz * 3) < land.behind(f.x - f.nx * 3, f.z - f.nz * 3) ? 1 : -1;
    for (const f of feet) { if (way < 0) { f.nx = -f.nx; f.nz = -f.nz; } f.low = land.high(f.x, f.z); if (land.outside(f.x, f.z)) { if (f.low > TOP - 0.6) f.kind = "beach"; else if (f.z < 74 && f.x > -248) f.kind = "quay"; } } out.push(feet);
  }
  return out;
}

function* build(y: Yard, land: Shape): Steps {
  const { kit: k, rnd, main, t } = y, c = paper().cells, own = S(), { high } = land, w = (at: number) => t.where(at); k.thinShadow = true;
  yield; const loops = yield* feetOf(land), feet = loops.flat();
  /** The foot of the wall that you see when you look to one side. */
  const across = (s: number, side: number): Foot & { lat: number } => { const q = y.at(s, 0), co = Math.cos(q.turn), si = Math.sin(q.turn); let best = feet[0], least = Infinity, lat = 0; for (const f of feet) { const a = (f.x - q.x) * co + (f.z - q.z) * si, b = -(f.x - q.x) * si + (f.z - q.z) * co; if (b * side < 0) continue; const d = Math.abs(a) * 3 + Math.abs(b); if (d < least) { least = d; best = f; lat = b; } } return { ...best, lat }; };

  // The bottom of the sea, with light that runs over it. In the drain there is none.
  const sand = rgb("#d2a662"), damp = rgb("#9a8660"), rock = rgb("#5b8a86"), color = (x: number, h: number, z: number, steep: number): RGB => { const a = Math.min(1, steep * 3), b = Math.max(0, Math.min(1, 0.5 + 0.5 * Math.sin(x * 0.05 + z * 0.031) * Math.cos(z * 0.043 - h * 0.1))), e = land.beach(x, z); return [0, 1, 2].map((i) => mix(mix(sand[i], damp[i], b * 0.8 * (1 - e)), rock[i], a * (1 - e))) as unknown as RGB; };
  yield; const ground = yield* landOf({ xs: lines(-440, 380, 9, 0), zs: lines(-80, 640, 9, 0), high, hole: (x, z) => { const drain = Math.hypot(x - DRAIN.x, z - DRAIN.y); return drain < DRAIN.r - 5 || (land.behind(x, z) > 7 && land.beach(x, z) < 0.02); }, color, style: 1, light: y.light });
  for (const m of ground) if (!software) m.material = seabed(); y.extra.push(...ground);
  yield; y.extra.push(yield* water(loops), sea(loops)); if (!software) y.extra.push(ripples(y));
  yield; shoals(y, feet);


  yield; FALLS.length = 0; quay(y, loops, own, across); if (!software) shafts(y, feet); yield; yield* port(y, land); yield; yield* beach(y, land, own);
  yield; hold(y); yield; liner(y, own); yield; drain(y); yield; serpent(y, across); yield; kelp(y, land);
  yield; crabs(y, land); yield; diver(y, w(3.45), 1, own);

  // Stands, boards and lamps.
  const beam = "#2f5a66"; yield; y.stand(-50, -1, 60, { rows: 7, roof: "#ff6f59", board: c.start, color: beam }); yield; y.stand(28, 1, 48, { rows: 6, roof: "#ffd166", color: beam }); yield; y.stand(-122, 1, 36, { rows: 6, roof: "#3fe0d0", color: beam }); yield; y.stand(w(1), 1, 24, { rows: 5, roof: "#ffd166", color: beam }); yield; y.stand(w(3), 1, 36, { rows: 6, roof: "#ff6f59", color: beam }); yield; y.stand(w(5) - 62, -1, 36, { rows: 6, roof: "#3fe0d0", color: beam }); yield; y.stand(w(7) + 20, -1, 24, { rows: 5, roof: "#ffd166", color: beam });
  yield; for (let s = 16, n = 0; s < main.length; s += 42, n++) { if (Math.abs(s - w(4.33)) < 24 || Math.abs(s - w(4.52)) < 34 || Math.abs(s - w(8.45)) < 20) continue; y.post(s, n % 2 ? 1 : -1, s > 260 && s < w(8.6) ? "#a8fff0" : "#ffe6b0", { pole: "#ff6f59", power: 1.2, reach: 18 }); }
  yield; for (const [s, side] of [[w(0) - 40, -1], [w(4) - 36, -1], [w(5) - 40, 1], [w(9) - 42, -1]] as const) y.brake(s, side);
  yield; y.arch(118, own.low, { high: 7.4, color: beam, tall: 1.9 }); y.arch(w(1.5) - 50, own.wet, { high: 7.4, color: beam, tall: 1.9 }); y.arch(w(6.5) - 26, own.kelp, { high: 7.4, color: beam, tall: 1.9 }); y.arch(w(8) + 36, own.crossing, { high: 7.4, color: beam, tall: 1.9 });
  y.way(1, own.hold, { color: "#ffd98a", high: 5, glow: 1.2 });
  yield; for (const [s, side, cell] of [[70, -1, own.dive], [165, 1, own.tide], [w(0) + 52, 1, own.fish], [w(2) - 40, 1, c.moo], [w(2) + 46, -1, own.lost], [w(3) - 44, 1, c.nope], [w(4) + 38, 1, own.pull], [w(4.44), 1, own.pull], [w(5) - 44, 1, own.dive], [w(6) - 34, 1, c.socks], [w(7) - 40, -1, own.fish], [w(8) - 44, 1, own.caps], [w(8.6), 1, own.guard], [w(8.72), -1, c.soup], [w(9) + 54, 1, c.volt], [w(9) + 90, -1, own.tide], [w(9) + 120, 1, c.wobble]] as const) y.sign(s, side, cell, { w: 6.6, up: 1.7, off: 1.8, glow: 0.45, pole: beam });

  // Anchors as big as a house in the corners, and buoys that lie down.
  yield; for (const [at, side, size] of [[1.06, -1, 1.5], [2.05, 1, 1.75], [6.02, 1, 1.4], [7.04, -1, 1.2]] as const) { const s = w(at), f = across(s, side), q = y.at(s, side * mix(y.wall(s, side), Math.abs(f.lat), 0.55)); if (y.free(q.x, q.z) < 5 * size) continue; anchor(k, q.x, high(q.x, q.z), q.z, q.turn + 0.5 * side, size); y.taken.push({ x: q.x, z: q.z, r: 5 * size }); }
  const clear = (x: number, z: number, r: number) => y.free(x, z) > r && land.behind(x, z) < -r - 1.5 && Math.hypot(x - DRAIN.x, z - DRAIN.y) > DRAIN.r + 4 && !y.taken.some((q) => Math.hypot(q.x - x, q.z - z) < q.r + r);
  // Coral, stones, shells and what fell off boats.
  yield; for (let i = 0; i < 600; i++) {
    if (!(i & 7)) yield; const s = rnd() * main.length, side = rnd() < 0.5 ? -1 : 1, q = y.at(s, side * (y.wall(s, side) + 2 + rnd() ** 1.3 * 34)), f = y.free(q.x, q.z), kind = rnd(), r = Math.min(3.4, 0.7 + f * 0.13); if (!clear(q.x, q.z, 1.6) || land.beach(q.x, q.z) > 0.2) continue; const h = high(q.x, q.z), port = q.z < 60;
    if (port) { if (kind < 0.3) stone(k, rnd, q.x, h - 0.1, q.z, 0.3 + rnd() * 0.6, ROCK[i % 5]); else if (kind < 0.42) junk(k, rnd, q.x, h, q.z, i); else if (kind < 0.5) starfish(k, q.x, h, q.z, rnd() * 6, 0.8 + rnd() * 0.6); }
    else if (kind < 0.24) stone(k, rnd, q.x, h - 0.1, q.z, r * (0.5 + rnd() * 0.6), ROCK[i % 5]); else if (kind < 0.8) coral(k, rnd, q.x, h, q.z, r * (0.7 + rnd() * 0.5)); else if (kind < 0.9) starfish(k, q.x, h, q.z, rnd() * 6, 0.7 + rnd()); else junk(k, rnd, q.x, h, q.z, i);
  }
  if (!software) yield* reefs(y, high, (x, z) => z > 70 && clear(x, z, 3.2) && land.beach(x, z) < 0.2);
  const line = skyline("hills", { ...LOOKS.day, ...LOOK }, { near: 860, far: 1100, high: 120, foot: -20, layers: 2, color: "#4f9a8c", seed: 6 }); y.extra.push(line);
}

// ---------------------------------------------------------------- water

const WEB = "float web(vec2 q) { vec2 w = (texture2D(noise, q * .021 + time * .004).rg - .5) * 5.; float a = texture2D(noise, (q + w) * .047 + time * vec2(.011, .006)).r, b = texture2D(noise, (q - w) * .052 - time * vec2(.008, .012)).g; return smoothstep(.09, .0, abs(a - b)); }";
let bed: THREE.Material | null = null;
/** Sand with ripples, puddles that shine, stars and shells that stayed behind, and the light of the sea above it. */
const seabed = (): THREE.Material => (bed ??= lamplit(patch(solid({ vertexColors: true, roughness: 0.95 }), { key: "seabed", uniforms: { noise: noiseUniform, time: clock }, head: `varying vec3 vAt; uniform sampler2D noise; uniform float time; float pool_; ${WEB}`, vertex: "vAt = (modelMatrix * vec4(transformed, 1.)).xyz;",
  color: `vec2 q = vAt.xz; vec4 n = texture2D(noise, q * .013), m = texture2D(noise, q * .11), g = texture2D(noise, q * .8); float e = fwidth(q.x) + fwidth(q.y), fade = 1. - smoothstep(.15, 1.3, e);
    float wave = q.x * 1.3 + q.y * 2.2 + m.r * 7. + n.g * 9., rip = sin(wave), lee = sin(wave + .9); vec3 c = diffuseColor.rgb * (.78 + .38 * n.r) * (.9 + .2 * m.g); c *= mix(1., 1. + .2 * smoothstep(.3, 1., lee) - .22 * smoothstep(.3, 1., -rip), fade); c *= mix(1., .72 + .56 * g.b, fade * .5);
    float low_ = texture2D(noise, q * .019 + .37).g * .72 + texture2D(noise, q * .067).r * .28; float flat_ = smoothstep(.975, .994, abs(normalize(cross(dFdx(vAt), dFdy(vAt))).y)) * (1. - smoothstep(-196., -225., q.x) * smoothstep(196., 170., q.y)); pool_ = smoothstep(.6, .63, low_) * flat_; c *= 1. - .34 * smoothstep(.53, .6, low_) * flat_;
    vec2 cell = floor(q / 3.1), in_ = q / 3.1 - cell - .5; vec4 h = texture2D(noise, (cell + .5) * .137); float pick = fract(h.b * 7.3 + h.r * 3.1); in_ += (vec2(fract(h.r * 9.), fract(h.g * 9.)) - .5) * .4; float d = length(in_), a = atan(in_.y, in_.x) + h.g * 20.;
    float near_ = 1. - smoothstep(.06, .3, e);
    if (pick < .13) { float r = .21 * (.42 + .58 * pow(abs(cos(a * 2.5)), 3.)), star = smoothstep(r, r - .03, d) * near_; c = mix(c, mix(pick < .065 ? vec3(.9, .16, .05) : vec3(.85, .1, .3), vec3(1., .6, .25), smoothstep(.09, .0, d)), star); }
    else if (pick < .32) { float sa = fract(a / 6.2832), fan_ = step(sa, .55), r = .15 * fan_ + .035, shell = smoothstep(r, r - .025, d) * near_; c = mix(c, mix(vec3(.95, .82, .7), vec3(.75, .36, .36), step(.5, fract(sa * 14.))), shell); }
    c = mix(c, vec3(.06, .3, .36) + vec3(.16, .3, .3) * smoothstep(.45, .75, texture2D(noise, q * .09 + time * .006).r), pool_ * .88); c += vec3(.24, .36, .33) * (smoothstep(.6, .615, low_) - smoothstep(.63, .65, low_)) * fade * flat_;
    diffuseColor.rgb = c;`,
  rough: "roughnessFactor = mix(roughnessFactor, .14, pool_);",
  light: "float deep_ = smoothstep(21., 6., vAt.y); totalEmissiveRadiance += diffuseColor.rgb * vec3(.55, 1., .92) * web(vAt.xz) * .5 * deep_;" })));

/** The walls of water. They are no glass, but one moving picture: light from above, hills far inside it, and foam on its edge. */
function* water(loops: readonly Foot[][]): Steps<THREE.Mesh> {
  const at: number[] = [], more: number[] = [], tan: number[] = [], col: number[] = [], index: number[] = [], ROWS = [[0, 2.6], [0.06, 1.1], [0.25, 0.2], [0.5, 0], [0.75, 0.5], [0.92, 1.7], [1, 2.6], [1.015, 1.2], [1, -7]] as const, low = rgb("#0a5666"), mid = rgb("#0f9aa6"), top = rgb("#6ff0de"), foam = rgb("#f2fffb"), N = ROWS.length;
  for (const feet of loops) for (let i = 0; i < feet.length; i++) {
    if (!(i & 31)) yield; const a = feet[i], b = feet[(i + 1) % feet.length]; if (a.kind !== "water" && b.kind !== "water") continue; const first = at.length / 3;
    for (const [f, u] of [[a, a.u], [b, i + 1 === feet.length ? a.u + 6.5 : b.u]] as const) { const foot = f.low - 0.8, tall = TOP - foot; ROWS.forEach(([v, out], j) => { const o = out + (j < N - 1 ? 0.55 * Math.sin(u * 0.19 + v * 4) : 0), Y = foot + tall * v; at.push(f.x + f.nx * o, Y, f.z + f.nz * o); more.push(u, Y, v, j === N - 1 ? 2 : v); tan.push(-f.nz, f.nx); const q = j === 0 || j >= N - 3 ? foam : v < 0.5 ? low.map((l, e) => mix(l, mid[e], v * 2)) : mid.map((l, e) => mix(l, top[e], v * 2 - 1)); col.push(q[0], q[1], q[2]); }); }
    for (let j = 0; j + 1 < N; j++) index.push(first + j, first + N + j, first + N + j + 1, first + j, first + N + j + 1, first + j + 1);
  }
  const g = new THREE.BufferGeometry(), F = (a: number[], n: number) => new THREE.Float32BufferAttribute(a, n); g.setAttribute("position", F(at, 3)); g.setIndex(index); g.computeBoundingSphere();
  if (software) { g.setAttribute("color", F(col, 3)); const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide })); m.matrixAutoUpdate = false; return m; }
  g.setAttribute("more", F(more, 4)); g.setAttribute("tangent_", F(tan, 2));
  const m = new THREE.ShaderMaterial({ side: THREE.DoubleSide, fog: true, uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {}]),
    vertexShader: "attribute vec4 more; attribute vec2 tangent_; uniform float time; varying vec4 q; varying vec3 eye, at;\n#include <fog_pars_vertex>\nvoid main() { q = more; vec3 p = position; float crest = smoothstep(.8, 1., min(more.w, 1.)); p.y += crest * (sin(more.x * .29 + time * 1.5) * .42 + sin(more.x * .11 - time * .9) * .55); at = p; vec3 d = p - cameraPosition; eye = vec3(dot(d.xz, tangent_), d.y, dot(d.xz, vec2(tangent_.y, -tangent_.x))); vec4 mvPosition = modelViewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * mvPosition;\n#include <fog_vertex>\n}",
    fragmentShader: `varying vec4 q; varying vec3 eye, at; uniform float time; uniform sampler2D noise; uniform vec4 holes[6];\n#include <fog_pars_fragment>\n${WEB}
      vec4 nz(vec2 p) { return texture2D(noise, p); }
      // What stands far inside the water: the same place moves less when it is further away.
      vec2 way_() { return eye.xy / max(6., abs(eye.z)); }
      float hill(float far, float seed, float high) { vec2 p = q.xy + way_() * far; float h = nz(vec2(p.x * .0047 + seed, seed)).r * 1.3 + nz(vec2(p.x * .023, seed + .3)).g * .28 - .42; return smoothstep(.35, -.35, p.y - (-15. + h * high)); }
      // Weed that sways in there.
      float weed(float far) { vec2 p = q.xy + way_() * far; float i = floor(p.x / 4.5), r = nz(vec2(i * .137, .41)).b, patch_ = smoothstep(.45, .6, nz(vec2(i * .021, .8)).r), tall = -13. + patch_ * (10. + r * 22.); float x = fract(p.x / 4.5) - .5 - sin(p.y * .32 + time * .8 + i * 2.) * .16, w = (.1 + .09 * abs(sin(p.y * 1.5 + i))) * smoothstep(tall, tall - 6., p.y); return patch_ * smoothstep(w, w - .07, abs(x)); }
      // Shoals far behind the glass: one small fish in each box of a grid that swims along.
      float school(float far, float size, float seed, float speed) {
        vec2 p = (q.xy + way_() * far) / size; float row = floor(p.y / .62), dir = mod(row, 2.) * 2. - 1.; p.x += time * speed * (.7 + .3 * fract(row * .37)) * dir; p.y += sin(p.x * .7 + time) * .08;
        vec2 cell = vec2(floor(p.x), floor(p.y / .62)), f = vec2(fract(p.x) - .5, p.y - (cell.y + .5) * .62); float here = smoothstep(.7, .76, nz(cell * vec2(.021, .047) + seed).r) * step(.45, nz(cell * .173 + seed).b); f -= (vec2(nz(cell * .31 + seed).b, nz(cell * .47 + seed).b) - .5) * vec2(.34, .34);
        f.x *= dir; float body = length(f / vec2(.3, .12)), tail = max(abs(f.y) - (-.22 - f.x) * 1.1, max(f.x + .2, -.42 - f.x));
        return here * max(smoothstep(1.1, .85, body), smoothstep(.02, -.01, tail)) * step(-13., q.y) * step(q.y, 15.);
      }
      float whale() { vec2 p = q.xy + way_() * 30.; p.x = mod(p.x + time * 2.2, 310.) - 40.; p.y -= 6. + sin(time * .21) * 2.; float body = length(p / vec2(15., 4.6 - clamp(-p.x, 0., 15.) * .14)), tx = -p.x - 13., tail = max(abs(p.y - .5) - tx * .8, max(tx - 6., -tx)); return max(smoothstep(1.06, .94, body), smoothstep(.3, -.3, tail)); }
      void main() {
        float v = clamp(q.z, 0., 1.), y = q.y; vec3 c = mix(vec3(.002, .035, .085), vec3(.004, .17, .27), smoothstep(-17., 0., y)); c = mix(c, vec3(.012, .38, .46), smoothstep(-3., 11., y)); c = mix(c, vec3(.11, .66, .6), smoothstep(8., 19.5, y));
        c = mix(c, vec3(.008, .17, .27), hill(46., .13, 34.) * .6); c = mix(c, vec3(.05, .34, .44), whale() * .0 + school(26., 3.4, .21, .4) * .38);
        c = mix(c, vec3(.004, .09, .16), whale() * .62);
        // Light that falls in from above, in slanted beams.
        float x = q.x + y * .45, ray = nz(vec2(x * .011 + time * .003, .2)).r * .65 + nz(vec2(x * .037 - time * .006, .7)).g * .35; c += vec3(.1, .6, .52) * smoothstep(.48, .8, ray) * smoothstep(-14., 20., y) * .7;
        c = mix(c, vec3(.004, .1, .15), hill(17., .57, 25.) * .7); c = mix(c, vec3(.003, .12, .1), weed(13.) * .72);
        float near_ = school(9., 2.3, .63, .7); c = mix(c, mix(vec3(.004, .075, .13), vec3(.5, .9, .85), step(.66, nz(vec2(floor((q.y + way_().y * 9.) / 1.426) * .11, .3)).g) * .7), near_ * .85);
        // The light of the surface dances high up, and a little everywhere.
        c += vec3(.3, .95, .85) * web(vec2(q.x, y * 1.15 + time * .3)) * (.025 + .3 * smoothstep(4., 19., y));
        // Bubbles that go up.
        vec2 b = vec2(q.x / 1.3, (y - time * 1.9) / 1.5), bi = floor(b), bf = fract(b) - .5; float column = step(.7, nz(vec2(bi.x * .0711, .55)).b), one = nz(bi * .0917 + .1).b, some = step(.62, nz(bi * .053 + .7).b); bf.x += sin(y * 1.7 + bi.x * 3.) * .14; float bd = length(bf * vec2(1.3, 1.5)), br = .1 + .17 * one; c += vec3(.45, .85, .85) * column * some * smoothstep(br, br - .05, bd) * (.25 + .75 * smoothstep(br - .13, br - .03, bd)) * .8;
        // Water that runs down over it, and the sky in it where you look along it.
        float run = nz(vec2(q.x * .11, y * .018 + time * .05)).b; c += vec3(.14, .4, .4) * smoothstep(.62, .82, run) * .14;
        float graze = 1. - abs(eye.z) / max(1., length(eye)); c = mix(c, vec3(.3, .66, .72), graze * graze * graze * .42 * smoothstep(-8., 12., y));
        // Foam on top and where it stands on the sand, as lace.
        float edge = nz(vec2(q.x * .05 + time * .01, time * .02)).r, spray = nz(vec2(q.x * .19, y * .09 + time * .12)).g, lace = nz(vec2(q.x * .085, y * .12 + time * .09) + spray * .05).a;
        float h = y + (edge - .5) * 3.4 + (spray - .5) * 1.8, up = smoothstep(17.6, 18.9, h), net = smoothstep(.62, .85, lace) * smoothstep(14.5, 18.2, h);
        float low_ = v + (spray - .5) * .04, down = smoothstep(.045, .012, low_), skirt = smoothstep(.62, .85, lace) * smoothstep(.13, .04, low_);
        c = mix(c, vec3(.82, .98, .94), max(max(up, net * .8), max(down * .95, skirt * .85)));
        // White water around whatever comes through the wall.
        for (int i = 0; i < 6; i++) { float d = distance(at, holes[i].xyz) / holes[i].w; if (d > 2.6) continue; float torn = d + (spray - .5) * .7 + (lace - .5) * .5; c = mix(c, vec3(.004, .14, .2), smoothstep(1.1, .7, d) * .8); c = mix(c, vec3(.86, 1., .97), max(smoothstep(.7, 1.05, torn) * smoothstep(1.7, 1.15, torn), smoothstep(.55, .9, sin(torn * 10. - time * 5.)) * smoothstep(2.5, 1.4, d) * .5)); }
        gl_FragColor = vec4(c, 1.);
        #include <tonemapping_fragment>\n#include <colorspace_fragment>\n#include <fog_fragment>\n}` });
  m.uniforms.time = clock; m.uniforms.noise = noiseUniform; HOLES.forEach((q) => q.set(0, -999, 0, 1)); m.uniforms.holes = { value: HOLES }; const mesh = new THREE.Mesh(g, m); mesh.matrixAutoUpdate = false; return mesh;
}
/** Where something sticks through a wall of water, and how big it is there. */
const HOLES = Array.from({ length: 6 }, () => new THREE.Vector4(0, -999, 0, 1));
/** The top of the sea, which you only see from above. */
function sea(loops: readonly Foot[][]): THREE.Mesh {
  const size = (l: readonly Foot[]) => Math.max(...l.map((f) => f.x)) - Math.min(...l.map((f) => f.x)), all = [...loops].sort((a, b) => size(b) - size(a)), line = (l: readonly Foot[]) => l.map((f) => new THREE.Vector2(f.x, -f.z)), B = 1500, big = new THREE.Shape([new THREE.Vector2(-B, -B), new THREE.Vector2(B, -B), new THREE.Vector2(B, B), new THREE.Vector2(-B, B)]); big.holes.push(new THREE.Path(line(all[0])));
  const g = new THREE.ShapeGeometry([big, ...all.slice(1).map((l) => new THREE.Shape(line(l)))]); g.rotateX(-Math.PI / 2); const mesh = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color: "#1c8f9c" })); mesh.position.y = TOP - 0.1; mesh.updateMatrix(); mesh.matrixAutoUpdate = false; return mesh;
}
/** The same light on the road, very thin, so that it never hides what lies there. */
function ripples(y: Yard): THREE.Mesh {
  const p = y.main, at: number[] = [], index: number[] = []; for (let i = 0; i <= p.n; i += 2) { const s = (i % p.n) * p.step; for (const e of [-1, 1]) { const q = y.at(s, e * p.half[i % p.n], 0.05); at.push(q.x, q.y, q.z); } if (i && !p.hole[i % p.n] && !p.hole[(i + p.n - 2) % p.n] && !p.hole[(i + p.n - 1) % p.n]) { const n = at.length / 3; index.push(n - 4, n - 3, n - 2, n - 3, n - 1, n - 2); } }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(at, 3)); g.setIndex(index); const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
    vertexShader: "varying vec3 q; varying float far; void main() { q = position; vec4 v = modelViewMatrix * vec4(position, 1.); far = -v.z; gl_Position = projectionMatrix * v; }", fragmentShader: `varying vec3 q; varying float far; uniform float time; uniform sampler2D noise; ${WEB} void main() { gl_FragColor = vec4(vec3(.07, .21, .2) * web(q.xz) * smoothstep(150., 40., far) * smoothstep(3., -3., q.y), 1.); }` });
  m.uniforms.time = clock; m.uniforms.noise = noiseUniform; const mesh = new THREE.Mesh(g, m); mesh.renderOrder = 1; mesh.matrixAutoUpdate = false; return mesh;
}
/** Beams of sun between the walls. */
function shafts(y: Yard, feet: readonly Foot[]): void {
  const at: number[] = [], uv: number[] = [], close: number[] = [], index: number[] = [], list = feet.filter((f) => f.kind === "water" && f.z > 60); for (let i = 5; i < list.length; i += 13) { const f = list[i], n = at.length / 3, w = 3 + (i % 4), x = f.x + f.nx * 7, z = f.z + f.nz * 7; for (const [e, up] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) { at.push(x - f.nz * e * w - 0.34 * up * -30, f.low + up * (TOP + 6 - f.low), z + f.nx * e * w + 0.3 * up * -14); uv.push(e, up); close.push(0); } index.push(n, n + 1, n + 2, n, n + 2, n + 3); }
  // In the hold of the wreck: a beam below every hole in the planks above.
  const p = y.t.paths[1], R = y.wall(WRECK.from, 1, p) + 0.7, line = bow(R, 7, 14, 3.1, 0.8);
  for (let i = 0; i < 13; i++) for (let j = 2; j < 12; j++) { if ((i * 7 + j * 3) % 19) continue; const s = WRECK.from + (i + 0.5) * 4, lat = (line[j][0] + line[j + 1][0]) / 2, h = (line[j][1] + line[j + 1][1]) / 2; for (const cross of [0, 1]) { const n = at.length / 3; for (const [e, up] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) { const w = e * (up ? 0.6 : 1.7), q = y.at(s + (cross ? w : 0) + (1 - up) * 2.5, lat * (up ? 1 : 0.45) + (cross ? 0 : w), up * h, p); at.push(q.x, q.y, q.z); uv.push(e, up); close.push(1); } index.push(n, n + 1, n + 2, n, n + 2, n + 3); } }
  // Water that falls from the drains of the quay.
  for (const f of FALLS) { const way: [number, number, number][] = [[0.75, f.h - 0.15, 0.42], [1.55, f.h - 1.2, 0.55], [1.95, f.h - 3, 0.7], [2.3, f.low, 1.15]]; for (let i = 0; i + 1 < way.length; i++) { const n = at.length / 3; for (const [e, j] of [[-1, i + 1], [1, i + 1], [1, i], [-1, i]]) { const [out, h, w] = way[j]; at.push(f.x + f.nx * out - f.nz * e * w, h, f.z + f.nz * out + f.nx * e * w); uv.push(e, h); close.push(2); } index.push(n, n + 1, n + 2, n, n + 2, n + 3); } }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(at, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute("close", new THREE.Float32BufferAttribute(close, 1)); g.setIndex(index); const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, vertexShader: "attribute float close; varying vec2 q; varying float s, far, in_; void main() { in_ = close; q = uv; s = position.x + position.z; vec4 v = modelViewMatrix * vec4(position, 1.); far = -v.z; gl_Position = projectionMatrix * v; }", fragmentShader: "varying vec2 q; varying float s, far, in_; uniform float time; void main() { if (in_ > 1.5) { float run = .5 + .25 * sin(q.y * 2.1 + time * 11. + sin(q.x * 9.) * 2.5) + .25 * sin(q.y * 3.7 + time * 15. + q.x * 13.); gl_FragColor = vec4(vec3(.45, .8, .8) * (1. - q.x * q.x * q.x * q.x) * (.2 + .65 * run * run), 1.); return; } float k = pow(max(0., 1. - abs(q.x)), 1.5) * mix(smoothstep(0., .35, q.y) * smoothstep(1., .7, q.y) * smoothstep(12., 45., far) * smoothstep(420., 160., far), smoothstep(0., .15, q.y) * smoothstep(3., 14., far) * 1.5, in_); gl_FragColor = vec4(mix(vec3(.5, .95, .8), vec3(1., .9, .6), in_) * k * (.13 + .05 * sin(time * .6 + s * .05)), 1.); }" });
  m.uniforms.time = clock; const mesh = new THREE.Mesh(g, m); mesh.renderOrder = 3; mesh.matrixAutoUpdate = false; y.extra.push(mesh);
}
/** Fish: flat shapes just in front of the water, in shoals that all turn at once. Some large ones swim alone. */
function shoals(y: Yard, feet: readonly Foot[]): void {
  const { rnd } = y, wet = feet.filter((f) => f.kind === "water"), at: number[] = [], way: number[] = [], more: number[] = [], tint: number[] = [], shades = ["#ffb84a", "#ff7a5f", "#eafff8", "#ffe14a", "#ff9ad5"].map(rgb), dark = rgb("#0b5a6c"), each = software ? 6 : 13;
  for (let i = 3, n = 0; i < wet.length; i += software ? 14 : 7, n++) {
    const f = wet[i], alone = n % 4 === 3, col = alone ? dark : shades[n % 5], mid = mix(f.low + 6, TOP - 5, rnd()), reach = alone ? 16 : 7 + rnd() * 6, phase = rnd() * 40, speed = (alone ? 0.1 : 0.22) + rnd() * 0.08;
    for (let j = 0; j < (alone ? 1 : each); j++) { const a = (rnd() - 0.5) * 11, b = (rnd() - 0.5) * 6; at.push(f.x + f.nx * 3.2 - f.nz * (alone ? 0 : a), Math.max(f.low + 3, mid + (alone ? 0 : b)), f.z + f.nz * 3.2 + f.nx * (alone ? 0 : a), alone ? 5 + rnd() * 3 : 0.8 + rnd() * 0.7); way.push(-f.nz, f.nx); more.push(phase + (alone ? 0 : a * 0.006), speed, reach); tint.push(...col); }
  }
  const g = new THREE.InstancedBufferGeometry(), I = (a: number[], n: number) => new THREE.InstancedBufferAttribute(new Float32Array(a), n); g.setAttribute("position", new THREE.Float32BufferAttribute([0.75, 0, 0, 0.35, 0.26, 0, -0.1, 0.32, 0, -0.55, 0.06, 0, -0.95, 0.34, 0, -0.82, 0, 0, -0.95, -0.34, 0, -0.55, -0.06, 0, -0.1, -0.28, 0, 0.35, -0.22, 0, 0.12, 0.52, 0], 3)); g.setIndex([0, 1, 9, 1, 2, 9, 2, 8, 9, 2, 3, 8, 3, 7, 8, 3, 4, 5, 3, 5, 7, 5, 6, 7, 1, 10, 2]);
  g.setAttribute("at", I(at, 4)); g.setAttribute("way", I(way, 2)); g.setAttribute("more", I(more, 3)); g.setAttribute("tint", I(tint, 3)); g.instanceCount = at.length / 4;
  const m = new THREE.ShaderMaterial({ side: THREE.DoubleSide, fog: true, uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {}]), vertexShader: "attribute vec4 at; attribute vec2 way; attribute vec3 more, tint; uniform float time; varying vec3 c;\n#include <fog_pars_vertex>\nvoid main() { float a = time * more.y + more.x, f = clamp(cos(a) * 5., -1., 1.), x = position.x; vec3 p = at.xyz; float l = (sin(a) * more.z + x * f * at.w); p.xz += way * l; p.y += position.y * at.w + sin(time * .9 + at.x) * .3 + sin(time * 9. + at.x * 3. - x * 3.) * .05 * at.w * step(x, 0.); c = tint * (.72 + .5 * smoothstep(-.3, .3, position.y)); if (x > .3 && x < .4 && position.y > 0.) c *= .55; vec4 mvPosition = viewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * mvPosition;\n#include <fog_vertex>\n}",
    fragmentShader: "varying vec3 c;\n#include <fog_pars_fragment>\nvoid main() { gl_FragColor = vec4(c, 1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n#include <fog_fragment>\n}" });
  m.uniforms.time = clock; const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; y.extra.push(mesh);
  // And some that press their nose against it, to see who comes by.
  const k = y.kit; for (let i = 14, n = 0; i < wet.length; i += 23, n++) { const f = wet[i], h = Math.min(f.low + 7 + (n % 3) * 3, TOP - 6); k.put(f.x + f.nx * 0.6, h, f.z + f.nz * 0.6, Math.atan2(f.nz, f.nx), 1.5 + (n % 3) * 0.5); gawper(k, ["#ffb84a", "#ff7a5f", "#8f7dff", "#ffe14a", "#ff8fc4"][n % 5]); }
}
/** A fish that looks along x, with its nose flat against something. */
function gawper(k: Kit, color: string): void {
  const pale: Paint = { color: "#fffdf2", glow: 0.5 }; k.ball(0, 0, 0, 1.5, { color, glow: 0.18 }, 1.05, 1, 0.8); for (const e of [-1, 1]) { k.ball(1.05, 0.55, e * 0.62, 0.52, pale, 1.1, 1, 0.9); k.ball(1.5, 0.5, e * 0.56, 0.22, { color: "#10202c" }, 1.2, 0); k.quad([0.2, -0.3, e * 1.35], [-0.5, -0.1, e * 2.3], [-0.6, 0.5, e * 2.2], [0, 0.4, e * 1.3], { color, glow: 0.18 }); k.quad([-0.5, -0.1, e * 2.3], [0.2, -0.3, e * 1.35], [0, 0.4, e * 1.3], [-0.6, 0.5, e * 2.2], { color, glow: 0.18 }); }
  k.ball(1.42, -0.45, 0, 0.42, { color: "#ff5f7a", glow: 0.25 }, 0.8, 1, 0.9); k.ball(1.72, -0.45, 0, 0.2, { color: "#5a1228" }, 0.7, 0); k.tri([0.3, 1.3, 0], [-0.9, 1.1, 0], [-0.5, 2.2, 0], { color, glow: 0.2 }); k.tri([-0.9, 1.1, 0], [0.3, 1.3, 0], [-0.5, 2.2, 0], { color, glow: 0.2 });
}

// ---------------------------------------------------------------- the harbour

type Own = ReturnType<typeof S>;
type Across = (s: number, side: number) => Foot & { lat: number };
const FALLS: { x: number; z: number; nx: number; nz: number; h: number; low: number }[] = [];
/** The quay: it was always this high, but nobody ever saw it. Weed grows up to where the water was. */
function quay(y: Yard, loops: readonly Foot[][], own: Own, across: Across): void {
  const { kit: k, rnd } = y, H = TOP + 1.6, bands: [number, number, string][] = [[-1.2, 5, "#4f6f5c"], [5, 11, "#5f8064"], [11, 16.4, "#7a917a"], [16.4, 18, "#d9d2bc"], [18, H, "#c9bfa8"]];
  const town: Foot[] = []; for (const feet of loops) for (let i = 0; i < feet.length; i++) {
    const a = feet[i], b = feet[(i + 1) % feet.length]; if (a.kind !== "quay" && b.kind !== "quay") continue; const right = (b.x - a.x) * a.nz - (b.z - a.z) * a.nx > 0, [l, r] = right ? [a, b] : [b, a]; k.put(l.x, 0, l.z); const p = (f: Foot, h: number, out = 0): V3 => [f.x + f.nx * out - l.x, h, f.z + f.nz * out - l.z];
    for (const [lo, hi, col] of bands) { const A = Math.max(lo, Math.min(a.low, b.low) - 1); if (A < hi) k.quad(p(l, A), p(r, A), p(r, hi), p(l, hi), { color: i % 2 ? col : `#${rgbShade(col, 0.93)}`, foot: 0.9 }); }
    // Courses of stone that the sea has worn, some blocks of another colour.
    if (!software) { const on = (f: number, h: number, out: number): V3 => { const u = p(l, h, out), v = p(r, h, out); return [mix(u[0], v[0], f), h, mix(u[2], v[2], f)]; }, from = Math.min(a.low, b.low) - 1;
      for (let n = 0, h = 2.6; h < 16; h += 1.7, n++) { if (h < from) continue; const x = n % 2 ? 0.28 : 0.74; k.quad(on(0, h, 0.04), on(1, h, 0.04), on(1, h + 0.13, 0.04), on(0, h + 0.13, 0.04), { color: "#37503f" }); k.quad(on(x, h, 0.05), on(x + 0.022, h, 0.05), on(x + 0.022, h + 1.7, 0.05), on(x, h + 1.7, 0.05), { color: "#37503f" });
        if ((i * 5 + n * 3) % 7 < 2) k.quad(on(x - 0.26, h + 0.13, 0.03), on(x, h + 0.13, 0.03), on(x, h + 1.7, 0.03), on(x - 0.26, h + 1.7, 0.03), { color: (i + n) % 3 ? "#8ea284" : "#46705f" }); } }
    k.quad(p(l, H - 0.7, 0.5), p(r, H - 0.7, 0.5), p(r, H, 0.5), p(l, H, 0.5), { color: "#f1ead6" }); k.quad(p(l, H, 0.5), p(r, H, 0.5), p(r, H, -26), p(l, H, -26), { color: "#d8c9a4" }); k.quad(p(r, H - 0.7, 0.5), p(l, H - 0.7, 0.5), p(l, H - 0.7), p(r, H - 0.7), { color: "#8f8a78" });
    if (a.kind === "quay") town.push(a);
  }
  // Weed, ladders that end far too high, and boats that nobody thought of: they hang on their ropes.
  const shape = new Kit(y.light, true); boat(shape, 0, 0, 0, 0, "#ffffff"); const one = shape.whole(true), spots: { x: number; y: number; z: number; e: THREE.Euler; size: number; color: string }[] = [], hang = ["#ff5a4a", "#ffd23d", "#3f8fd8", "#f4f6ff", "#ff8f3d"];
  town.forEach((f, i) => { const turn = Math.atan2(f.nz, f.nx) - Math.PI / 2; k.put(f.x + f.nx * 0.12, 0, f.z + f.nz * 0.12, turn);
    if (i % 2) for (let n = 0; n < 3; n++) { const x = (rnd() - 0.5) * 6, h = 16.4 - rnd() * 1.5, d = 2 + rnd() * 5; k.quad([x - 0.4, h - d, 0.12], [x + 0.4, h - d, 0.12], [x + 0.6, h, 0.05], [x - 0.6, h, 0.05], { color: n % 2 ? "#3f7a4a" : "#5a9a50" }); }
    // The drains of the town still run.
    if (!software && i % 6 === 2) { const h = 8.6 + (i % 4), turnOut = Math.atan2(f.nz, f.nx); FALLS.push({ x: f.x, z: f.z, nx: f.nx, nz: f.nz, h, low: f.low }); k.box(0, h - 0.75, 0.3, 1.5, 1.2, 0.7, { color: "#3a4a48" }); k.box(0, h - 0.5, 0.68, 1, 0.7, 0.05, { color: "#0c1a1c" }); k.put(f.x + f.nx * 2.3, f.low, f.z + f.nz * 2.3, turnOut); for (let n = 0; n < 7; n++) k.ball(Math.sin(n * 2.4) * 0.6, 0.1, (n - 3) * 0.45, 0.55 - Math.abs(n - 3) * 0.07, { color: "#e8fffa", glow: 0.35 }, 0.8, 1, 1); k.put(f.x + f.nx * 0.12, 0, f.z + f.nz * 0.12, turn); }
    if (i % 7 === 3) { for (const e of [-0.5, 0.5]) k.box(e, 9, 0.35, 0.16, H - 8.6, 0.16, { color: RUST }); for (let h = 9.4; h < H; h += 0.9) k.box(0, h, 0.35, 1, 0.12, 0.12, { color: RUST }); }
    if (i % 5 === 1) { const h = 9.5 + rnd() * 3, x = f.x + f.nx * 2.1, z = f.z + f.nz * 2.1; spots.push({ x, y: h, z, e: new THREE.Euler(0.12, Math.atan2(f.nx, f.nz), (rnd() - 0.5) * 0.3, "YXZ"), size: 1.1, color: hang[Math.floor(i / 5) % 5] }); for (const e of [-3, 3]) k.beam([e, h + 0.9, 2], [e, H, 0.5], 0.16, { color: "#e8d9b0" }); }
    if (i % 3 === 0) { k.round(0, H, -0.9, [[0.42, 0], [0.34, 0.7], [0.55, 0.8], [0.5, 1.05], [0, 1.1]], 7, { color: "#2d3a4a" }); } });
  // Others lie on their side, where they were left.
  for (const [s, side, off, a] of [[96, -1, 15, 0.5], [188, 1, 14, 2.4], [-176, -1, 17, 1.1], [60, 1, 19, 3.6], [222, -1, 14, 5], [-92, 1, 20, 0.2], [-20, 1, 24, 2]] as const) { const q = y.at(s, side * (y.wall(s, side) + off)); if (y.free(q.x, q.z) < 6 || y.taken.some((o) => Math.hypot(o.x - q.x, o.z - q.z) < o.r + 7)) continue; spots.push({ x: q.x, y: y.ground(q.x, q.z) + 1.7, z: q.z, e: new THREE.Euler(side * 1.05, a, 0.06, "YXZ"), size: 1.7, color: hang[(spots.length * 3) % 5] }); y.taken.push({ x: q.x, z: q.z, r: 8 }); }
  const many = new THREE.InstancedMesh(one.geometry, kitMaterial(), spots.length), o = new THREE.Object3D(), tint = new THREE.Color(); spots.forEach((q, i) => { o.position.set(q.x, q.y, q.z); o.rotation.copy(q.e); o.scale.setScalar(q.size); o.updateMatrix(); many.setMatrixAt(i, o.matrix); many.setColorAt(i, tint.set(q.color)); }); many.castShadow = many.receiveShadow = true; many.computeBoundingSphere(); y.extra.push(many);
  // The town on top looks down, and does not know what to say.
  const walls = ["#ff9a7a", "#ffe08a", "#8fd8d0", "#f6f0e2", "#ffb8c8", "#a8c8f0"], roofs = ["#c4503a", "#a83f3a", "#4a6a8a"]; let last = -99;
  town.forEach((f, i) => { if (f.u - last < 11 && f.u > last) return; last = f.u; const turn = Math.atan2(f.nz, f.nx) - Math.PI / 2, W = 9.4, h = 8 + ((i * 7) % 5) * 1.7; k.put(f.x - f.nx * 9, H, f.z - f.nz * 9, turn); k.box(0, 0, 0, W, h, 7, { color: walls[i % 6], foot: 0.86 }); const roof: Paint = { color: roofs[i % 3] }; k.quad([-W / 2 - 0.4, h, 3.9], [W / 2 + 0.4, h, 3.9], [W / 2 + 0.4, h + 3.4, 0], [-W / 2 - 0.4, h + 3.4, 0], roof); for (const e of [-1, 1]) k.tri(...((e > 0 ? [[W / 2, h, 3.5], [W / 2, h, -3.5], [W / 2, h + 3.2, 0]] : [[-W / 2, h, -3.5], [-W / 2, h, 3.5], [-W / 2, h + 3.2, 0]]) as [V3, V3, V3]), { color: walls[i % 6] });
    for (let r = 0; r * 3.1 + 3 < h; r++) for (const x of [-2.9, 0, 2.9]) { k.quad([x - 0.65, r * 3.1 + 1.2, 3.54], [x + 0.65, r * 3.1 + 1.2, 3.54], [x + 0.65, r * 3.1 + 2.8, 3.54], [x - 0.65, r * 3.1 + 2.8, 3.54], { color: "#2f6f8a", glow: 0.35 }); k.box(x, r * 3.1 + 0.95, 3.6, 1.7, 0.2, 0.35, { color: "#ffffff" }); }
    for (let n = 0; n < 4; n++) y.people.add(f.x - f.nx * 0.7 + (rnd() - 0.5) * 7 * -f.nz, H, f.z - f.nz * 0.7 + (rnd() - 0.5) * 7 * f.nx, 1.15, { flag: rnd() < 0.06 }); });
  { const f = across(-70, -1), cell = own.tide, W = 22; k.put(f.x + f.nx * 0.5, 0, f.z + f.nz * 0.5, Math.atan2(f.nz, f.nx) - Math.PI / 2); k.box(0, 11.8, 0, W + 0.8, W / 4 + 0.8, 0.3, { color: "#1b3a46" }); k.board(0, 12.2, 0.2, W, W / 4, cell, 0.5); }
}
const rgbShade = (c: string, f: number): string => { const n = parseInt(c.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255].map((v) => Math.round(v * f).toString(16).padStart(2, "0")).join(""); };

/** The end of the breakwater with its lighthouse, and gulls that wait for the sea. */
function* port(y: Yard, land: Shape): Steps {
  const { kit: k, rnd } = y, x = 356, z = 66; k.put(x, land.high(x - 12, z) - 1, z); k.round(0, 0, 0, [[15, 0], [13.4, TOP + 2.6], [0, TOP + 2.7]], 14, (j, i) => ({ color: j ? "#d8c9a4" : i % 2 ? "#6f8a78" : "#7f9682", foot: 0.8 }));
  yield; k.put(x, TOP + 1.4, z); for (let i = 0; i < 6; i++) k.round(0, i * 5.4, 0, [[5.2 - i * 0.42, 0], [5.2 - (i + 1) * 0.42, 5.4]], 14, { color: i % 2 ? "#ffffff" : "#ff4f4a", foot: 1 }); k.round(0, 32.4, 0, [[4, 0], [4, 0.7], [2, 0.8]], 14, { color: "#2b4a5c" }); k.round(0, 33.2, 0, [[1.9, 0], [1.9, 3.4]], 10, { color: "#fff0b0", glow: 2.6 }); k.round(0, 36.6, 0, [[2.9, 0], [0.3, 2.8], [0, 3.6]], 12, { color: "#ff4f4a" }); y.glows.push({ x, y: TOP + 36, z, color: "#ffe9a8", size: 9, power: 0.7, floor: -400 });
  // Gulls.
  const n = software ? 10 : 22, g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute([0.5, 0, 0, -0.4, 0, 0.1, 0, 0.35, 1.3, -0.4, 0, -0.1, 0.5, 0, 0, 0, 0.35, -1.3, 0.8, 0.02, 0, -0.9, 0.05, 0.2, -0.9, 0.05, -0.2], 3)); const birds = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ color: "#ffffff", side: THREE.DoubleSide }), n), o = new THREE.Object3D(), all = Array.from({ length: n }, (_, i) => ({ x: -330 + (i % 3) * 270 + rnd() * 90, z: -10 + rnd() * 60, r: 12 + rnd() * 26, h: 24 + rnd() * 18, v: 0.25 + rnd() * 0.25, a: rnd() * 6 }));
  birds.frustumCulled = false; y.extra.push(birds); y.moving.push((time) => { all.forEach((b, i) => { const a = b.a + time * b.v; o.position.set(b.x + Math.cos(a) * b.r, b.h + Math.sin(time * 0.7 + b.a) * 2, b.z + Math.sin(a) * b.r); o.rotation.set(0.35, -a - Math.PI / 2, 0, "YXZ"); o.scale.set(1.5, 1.5 * (0.3 + Math.sin(time * 7 + i * 2)), 1.5); o.updateMatrix(); birds.setMatrixAt(i, o.matrix); }); birds.instanceMatrix.needsUpdate = true; });
}

/** Where the beach was before, and still is. Everybody came for a swim. */
function* beach(y: Yard, land: Shape, own: Own): Steps {
  const { kit: k, rnd, t } = y, from = t.where(8.62), to = t.where(9.32), stripes = [["#ff5a4a", "#fff6e8"], ["#3f9bd8", "#fff6e8"], ["#ffd23d", "#ff8f3d"], ["#ff8fc4", "#fff6e8"]];
  for (let i = 0; i < 130; i++) {
    if (!(i & 3)) yield; const s = from + rnd() * (to - from), q = y.at(s, -(y.wall(s, -1) + 4 + rnd() * 42)), h = land.high(q.x, q.z), kind = i % 4; if (y.free(q.x, q.z) < 3.4 || !land.outside(q.x, q.z) || land.beach(q.x, q.z) < 0.4 || y.taken.some((o) => Math.hypot(o.x - q.x, o.z - q.z) < o.r + 2.4)) continue; y.taken.push({ x: q.x, z: q.z, r: 3.2 }); const look = q.turn + Math.PI / 2 + (rnd() - 0.5) * 0.5;
    if (kind === 3 && y.free(q.x, q.z) > 9) { palm(k, rnd, q.x, h - 0.2, q.z, 7 + rnd() * 3, "#3f9a63"); continue; }
    // A parasol, and a deck chair with somebody in it.
    const [a, b] = stripes[i % 4]; k.put(q.x, h, q.z, look, 1.35); k.pole(-0.9, -0.4, 0, 0.07, 3.5, { color: "#f4f0e0" }, 5); k.round(-0.9, 2.7, 0, [[2.1, 0], [1.2, 0.55], [0, 0.8]], 10, (_, n) => ({ color: n % 2 ? a : b })); k.round(-0.9, 2.69, 0, [[0, 0.7], [2.1, 0]], 10, (_, n) => ({ color: n % 2 ? a : b, foot: 0.8 }));
    for (const e of [-0.5, 0.5]) { k.beam([-0.6, 0, 1.6 + e], [0.7, 0.9, 1.6 + e], 0.09, { color: "#c98d55" }); k.beam([0.6, 0, 1.6 + e], [-0.8, 1.5, 1.6 + e], 0.09, { color: "#c98d55" }); } k.quad([0.6, 0.62, 2.1], [0.6, 0.62, 1.1], [-0.8, 1.5, 1.1], [-0.8, 1.5, 2.1], { color: a }); k.quad([0.6, 0.6, 1.1], [0.6, 0.6, 2.1], [-0.8, 1.48, 2.1], [-0.8, 1.48, 1.1], { color: b }); const [x, , z] = k.world(0, 0, 1.6); y.people.add(x, h + 0.35, z, 1); if (i % 3 === 0) k.ball(1.6, 0.45, -0.6, 0.5, { color: b }, 1, 1);
  }
  yield; for (const [at, a, b, cell] of [[8.98, "#8fe6ff", "#ff8fc4", own.scoop], [9.1, "#ffd23d", "#ff6f59", paper().cells.juice]] as const) { const s = t.where(at), q = y.at(s, -(y.wall(s, -1) + 6)), h = land.high(q.x, q.z); if (y.free(q.x, q.z) < 2.6) continue; stall(k, q.x, h, q.z, q.turn, a, b, cell, 6); for (let n = 0; n < 6; n++) { const g = y.at(s + (rnd() - 0.5) * 8, -(y.wall(s, -1) + 2 + rnd())); y.people.add(g.x, land.high(g.x, g.z), g.z, 1); } }
  // The chair of the lifeguard. He is not there.
  { const s = t.where(8.82), q = y.at(s, -(y.wall(s, -1) + 7)), h = land.high(q.x, q.z), white: Paint = { color: "#ffffff" }; k.put(q.x, h, q.z, q.turn); for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) k.beam([a * 1.5, -0.5, b * 1.5], [a, 5, b], 0.22, white); k.box(0, 5, 0, 2.6, 0.25, 2.6, { color: "#ff4f4a" }); k.box(0, 5.2, -1.1, 2.6, 1.8, 0.2, white); k.round(0, 7.6, 0, [[2.3, 0], [0, 1.1]], 10, (_, i) => ({ color: i % 2 ? "#ff4f4a" : "#ffffff" })); for (const e of [-1.1, 1.1]) k.beam([e, 5, -1.1], [e, 7.7, -1.1], 0.14, white); y.sign(s + 7, -1, own.guard, { w: 5.6, up: 2.2, off: 3, glow: 0.3 }); }
  // Flags on a line over the road, where it comes up into the sun.
  yield; for (const at of [8.9, 9.24]) { const s = t.where(at), a = y.at(s, -y.wall(s, -1) - 0.6, 7), b = y.at(s, y.wall(s, 1) + 0.6, 7); for (const q of [a, b]) { k.put(q.x, q.y - 7.5, q.z); k.pole(0, 0, 0, 0.12, 7.7, { color: "#fff6e8" }, 5); } string(k, [a.x, a.y, a.z], [b.x, b.y, b.z], 1.1, ["#ff6f59", "#ffd166", "#3fe0d0", "#ffffff"], 1.4, 0.24); }
}

// ---------------------------------------------------------------- on the way

/** The wreck: in through the hole in its side, up through the hold, and over the deck above the other road to where the rail is gone. */
function hold(y: Yard): void {
  const { kit: k, rnd, t } = y, p = t.paths[1], { from, open, to } = WRECK, R = y.wall(from, 1, p) + 0.7;
  const plank = (i: number, j: number) => WOOD[(j * 3 + ((i + j * 2) >> 2) * 5) % 4];
  // The hull. Above the other road there is only as much of it as can stay.
  const deep = (s: number) => mix(6.5, 1.9, ease(open - 10, open + 8, s)), wide = (s: number) => R + 1.2 + 1.6 * Math.sin(ease(from - 8, to + 6, s) * Math.PI);
  sweep(k, p, from, to, 4, (s) => { const d = deep(s), w = wide(s), up = s < open ? 3.2 : 1.35; return [[R, up], [w, up], [w + 0.3, 0.2], [w * 0.93, -d * 0.5], [w * 0.6, -d * 0.9], [0, -d], [-w * 0.6, -d * 0.9], [-w * 0.93, -d * 0.5], [-w - 0.3, 0.2], [-w, up], [-R, up]]; }, (i, j) => ({ color: plank(i, j), foot: 0.85 }), false);
  sweep(k, p, from, to, 4, (s) => { const up = s < open ? 3.2 : 1.35; return [[R, up], [R, -0.1]]; }, (i) => ({ color: plank(i, 1) })); sweep(k, p, from, to, 4, (s) => { const up = s < open ? 3.2 : 1.35; return [[-R, -0.1], [-R, up]]; }, (i) => ({ color: plank(i, 2) }));
  // The seams between the planks, inside and out.
  if (!software) for (const e of [-1, 1]) { for (const h of [0.55, 1.2, 1.9, 2.6]) { sweep(k, p, from, to, 4, (s) => { const top = Math.min(h, s < open ? 3.1 : 1.3), line: [number, number][] = [[e * (R - 0.04), top + 0.07], [e * (R - 0.04), top]]; return e > 0 ? line : line.reverse(); }, () => ({ color: "#1e1009" })); sweep(k, p, from, to, 4, (s) => { const top = Math.min(h, s < open ? 3.1 : 1.3) + 0.07, line: [number, number][] = [[e * (R - 0.035), top + 0.07], [e * (R - 0.035), top]]; return e > 0 ? line : line.reverse(); }, () => ({ color: "#b98352" })); } for (let s = from + 2, i = 0; s < to; s += 3.4, i++) { const q = y.at(s, e * (R - 0.08), 0, p), up = s < open ? 3.2 : 1.35; k.put(q.x, q.y, q.z, q.turn); k.box(0, 0, 0, 0.32, up + (i % 3) * 0.12, 0.14, { color: "#8a5a34" }); k.box(0, up + (i % 3) * 0.12, 0, 0.46, 0.16, 0.2, { color: "#c08a55" }); } }
  // The hold: planks above you with holes in them, ribs and lamps.
  sweep(k, p, from, open, 4, () => bow(R, 7, 14, 3.1, 0.8), (i, j) => ((i * 7 + j * 3) % 19 === 0 ? null : { color: plank(i, j), foot: 0.8 })); sweep(k, p, from, open, 4, () => bow(R + 0.6, 7.6, 14, 3.1, 0.8), (i, j) => ((i * 7 + j * 3) % 19 === 0 ? null : { color: plank(i, j) }), false);
  for (let s = from, i = 0; s <= open; s += software ? 7 : 3.5, i++) { const q = y.at(s, 0, 0, p), line = bow(R - 0.2, 6.7, 8, 0, 0.8); k.put(q.x, q.y, q.z, q.turn); for (let j = 0; j < 8; j++) k.beam([0, line[j][1], line[j][0]], [0, line[j + 1][1], line[j + 1][0]], 0.55, { color: "#54301c" }); if (!software && i % 2) continue; k.ball(0, 5.6, 0, 0.26, { color: "#ffd08a", glow: 3.6 }, 1.3, 0); y.lamp(q.x, q.y + 5.4, q.z, "#ffcf94", { size: 1.5, power: 1.4, reach: 15, bright: 0.35, floor: q.y }); }
  // What it had on board: gold.
  for (const [s, e] of [[from + 12, 1], [from + 26, -1], [from + 40, 1]] as const) { const q = y.at(s, e * (R - 0.75), 0, p); k.put(q.x, q.y, q.z, q.turn); k.box(0, 0, 0, 1.7, 0.8, 0.95, { color: "#8a4a2a" }); k.box(0, 0.75, 0, 1.4, 0.35, 0.7, { color: "#ffd23d", glow: 0.9 }); for (let n = 0; n < 6; n++) k.round((rnd() - 0.5) * 2.6, 0.02, (rnd() - 0.8) * 0.6 * e, [[0.2, 0], [0.2, 0.08], [0, 0.09]], 6, { color: "#ffd23d", glow: 0.9 }); }
  // Broken planks around the way in and where the deck is torn off.
  for (const [s, way] of [[from, -1], [open, 1]] as const) { const q = y.at(s, 0, 0, p), line = bow(R + 0.3, 7.3, 12, 1.2, 0.8); k.put(q.x, q.y, q.z, q.turn); for (let j = 1; j < 12; j++) { const [z, h] = line[j], l = 1.2 + ((j * 7) % 5) * 0.55; k.beam([0, h, z], [way * l, h + l * 0.24, z * (1 + l * 0.06)], 0.62, { color: WOOD[j % 4] }, 0.2); } }
  // A mast that leans, with what is left of its sail, and a small one over the bow.
  for (const [s, e, H, lean] of [[open + 6, 1, 25, 0.2], [to - 14, -1, 17, 0.32]] as const) { const q = y.at(s, e * (R + 0.7), 0, p); k.put(q.x, q.y - 0.5, q.z, q.turn); const at = (h: number): V3 => [h * lean, h, e * h * 0.16]; k.beam(at(0), at(H), 0.75, { color: "#6a4028" }); const [a, b, c] = at(H * 0.72); k.beam([a, b, c - 6], [a, b + 1, c + 6], 0.4, { color: "#6a4028" }); for (let i = 0; i < 5; i++) { const z0 = c - 5.4 + i * 2.2, d = [6, 8.4, 5, 7.6, 3.4][i], u: V3[] = [[a + 0.9, b - d, z0 + 0.5], [a + 0.9, b - d + 1.2, z0 + 1.7], [a + 0.2, b + 0.5, z0 + 2.2], [a + 0.2, b + 0.2, z0]]; k.quad(u[0], u[1], u[2], u[3], { color: i % 2 ? "#f4ead2" : "#e2d3b0" }); k.quad(u[1], u[0], u[3], u[2], { color: i % 2 ? "#e2d3b0" : "#d6c49c" }); } const [x, h, z] = at(H); k.round(x, h - 5, z, [[1, 0], [1.5, 1.5]], 8, { color: "#8f5c3a" }); for (const f of [0, 0.7]) k.quad([x, h - 1.7 + f, z], [x - 3, h - 1.5 + f, z + 0.3], [x - 3, h - 0.9 + f, z + 0.3], [x, h - 1 + f, z], { color: f ? "#ff6f59" : "#17202e" }), k.quad([x - 3, h - 1.5 + f, z + 0.3], [x, h - 1.7 + f, z], [x, h - 1 + f, z], [x - 3, h - 0.9 + f, z + 0.3], { color: f ? "#ff6f59" : "#17202e" }); }
}

/** A ship as long as a street that stands on its nose. The road goes below it. */
function liner(y: Yard, own: Own): void {
  const s = y.t.where(4.33), q = y.at(s, 0), k = new Kit(y.light, true), L = 104, n = 18, black: Paint = { color: "#1d2b3c" }, white: Paint = { color: "#f7f4ea" }, red: Paint = { color: "#c2412f" }; k.put(0, 0, 0);
  // It lies along x here, with its nose at 0. Later it is turned up.
  const half = (t: number) => 8.2 * Math.min(1, Math.sqrt(Math.min(1, t * 2.6)) * (t > 0.88 ? 1 - ((t - 0.88) / 0.12) ** 2 * 0.45 : 1)) + 0.15, keel = (t: number) => -6.4 + 3.2 * Math.max(0, 1 - t * 9) + 4 * Math.max(0, (t - 0.9) / 0.1), X = (t: number) => t * L;
  const ring = (t: number): V3[] => { const w = half(t), b = keel(t), x = X(t), rake = Math.max(0, 0.06 - t) * -60; return [[x, b, w * 0.25], [x, b + 2.4, w * 0.82], [x + rake * 0.4, -0.6, w], [x + rake, 6, w * 1.05]]; };
  for (let i = 0; i < n; i++) { const a = ring(i / n), b = ring((i + 1) / n), m = (v: V3): V3 => [v[0], v[1], -v[2]]; for (let j = 0; j < 3; j++) { const c = j < 2 ? red : black; k.quad(a[j], b[j], b[j + 1], a[j + 1], c); k.quad(m(b[j]), m(a[j]), m(a[j + 1]), m(b[j + 1]), c); } k.quad(m(a[0]), m(b[0]), b[0], a[0], red); k.quad(a[3], b[3], m(b[3]), m(a[3]), { color: "#d9b88a" }); const e: V3 = [0, 0.9, 0], up = (v: V3): V3 => [v[0] + e[0], v[1] + e[1], v[2]]; k.quad(a[3], b[3], up(b[3]), up(a[3]), white); k.quad(m(b[3]), m(a[3]), up(m(a[3])), up(m(b[3])), white);
    if (i > 1) for (const f of [0.25, 0.75]) for (const h of [1.2, 3.6]) for (const g of [-1, 1]) { const T = (i + f) / n, w = half(T) * (1 + 0.05 * ((h + 0.6) / 6.6)) + 0.08, x = X(T), v: V3[] = [[x - 0.55, h, g * w], [x + 0.55, h, g * w], [x + 0.55, h + 1.1, g * w], [x - 0.55, h + 1.1, g * w]]; k.quad(...((g > 0 ? v : [v[1], v[0], v[3], v[2]]) as [V3, V3, V3, V3]), { color: "#ffe9a8", glow: 1.5 }); } }
  { const a = ring(1), m = (v: V3): V3 => [v[0], v[1], -v[2]]; for (let j = 0; j < 3; j++) k.quad(a[j], m(a[j]), m(a[j + 1]), a[j + 1], j < 2 ? red : black); }
  for (const [h, x0, x1, W] of [[6.9, 24, 92, 12.6], [9.9, 28, 86, 11], [12.9, 32, 60, 9]] as const) { k.box((x0 + x1) / 2, h, 0, x1 - x0, 3, W, white); for (const g of [-1, 1]) for (let x = x0 + 1.5; x < x1 - 1.5; x += 3) { const z = g * (W / 2 + 0.05), v: V3[] = [[x, h + 0.9, z], [x + 1.8, h + 0.9, z], [x + 1.8, h + 2.2, z], [x, h + 2.2, z]]; k.quad(...((g > 0 ? v : [v[1], v[0], v[3], v[2]]) as [V3, V3, V3, V3]), { color: "#3a8aa0", glow: 0.5 }); } }
  for (const x of [42, 56, 70]) { k.round(x, 12.6, 0, [[3, 0], [2.7, 7.4]], 12, { color: "#ff7a3d" }); k.round(x, 20, 0, [[2.7, 0], [2.65, 2.6], [0, 2.2]], 12, { color: "#17202e" }); } k.pole(18, 6, 0, 0.35, 20, { color: "#d9b88a" }, 6, 0.15);
  for (const g of [-1, 1]) { const z = g * 8.75, v: V3[] = [[7, 1.4, g * 6], [25, 1.4, z], [25, 5.4, z + g * 0.25], [7, 5.4, g * 6.3]]; k.quad(...((g > 0 ? v : [v[1], v[0], v[3], v[2]]) as [V3, V3, V3, V3]), { color: "#ffffff", cell: own.oops, glow: 0.5 }); }
  // The screws at the end still turn a little, as if that helps.
  const mesh = k.whole(true), pitch = 0.76; mesh.position.set(q.x - 1, q.y - 4.5, q.z + 25); mesh.rotation.set(0, Math.PI / 2, pitch, "YZX"); mesh.updateMatrix(); mesh.matrixAutoUpdate = false; y.extra.push(mesh);
  const screw = new Kit(y.light, true); screw.put(0, 0, 0); for (let i = 0; i < 4; i++) { const a = (i / 4) * 6.283, d = (r: number, e: number, x: number): V3 => [x, Math.cos(a + e) * r, Math.sin(a + e) * r]; for (const w of [0, 1]) { const v: V3[] = [d(0.5, 0, 0), d(3.4, -0.25, 0.7), d(3.7, 0.2, -0.3), d(1, 0.5, -0.5)]; screw.quad(...((w ? v : [v[1], v[0], v[3], v[2]]) as [V3, V3, V3, V3]), { color: "#e0a040", glow: 0.1 }); } } screw.ball(0, 0, 0, 0.8, { color: "#e0a040" }, 1, 1); const blades = screw.whole(true), hub = new THREE.Group(); hub.position.copy(new THREE.Vector3(L + 1.2, -2.4, 0).applyEuler(mesh.rotation).add(mesh.position)); hub.rotation.copy(mesh.rotation); hub.add(blades); y.extra.push(hub); y.moving.push((time) => { blades.rotation.x = time * 0.8; });
  // Sand that it threw up, what fell out of it, and lamps below, because it is dark there.
  const o = y.kit, { rnd } = y; for (let i = 0; i < 16; i++) { const a = (i / 16) * 6.283, r = 9 + rnd() * 4, x = q.x + Math.cos(a) * r, z = q.z + 27 + Math.sin(a) * r * 0.8; if (y.free(x, z) > 2.5) stone(o, rnd, x, y.ground(x, z) - 0.4, z, 1.4 + rnd() * 1.8, i % 3 ? "#d8c08c" : ROCK[i % 5]); } y.taken.push({ x: q.x, z: q.z + 28, r: 12 });
  for (const e of [-1, 1]) for (const d of [-6, 6]) { const g = y.at(s + d, e * (y.wall(s + d, e) + 0.9)); o.put(g.x, g.y, g.z); o.pole(0, -0.6, 0, 0.14, 4.2, { color: RUST }, 5); o.ball(0, 3.8, 0, 0.34, { color: "#ffd08a", glow: 3.6 }, 1.2, 0); y.lamp(g.x, g.y + 3.8, g.z, "#ffb45a", { size: 1.8, power: 2, reach: 18, bright: 0.6, floor: g.y }); }
}

/** The drain, its plug, and a chain that goes up out of the sea to whoever holds it. */
function drain(y: Yard): void {
  const { kit: k } = y, { x, y: z, r } = DRAIN, rim = -15.75, metal: Paint = { color: "#dfe8ea" }, dark: Paint = { color: "#8fa4aa" }; k.put(x, rim, z);
  k.round(0, -0.6, 0, [[r + 4.4, 0], [r + 3.6, 0.42], [r + 1.4, 0.5], [r - 0.2, 0.1], [r - 0.8, -1.2], [r - 0.9, -9]], 40, (j) => (j > 3 ? { color: "#6f8a92", foot: 0.5 } : j === 1 ? metal : dark)); for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.283 + 0.13; k.round(Math.cos(a) * (r + 2.5), -0.2, Math.sin(a) * (r + 2.5), [[0.6, 0], [0.5, 0.3], [0, 0.4]], 6, dark); }
  const rings: number[] = [], index: number[] = [], N = software ? 20 : 40, M = 8; for (let j = 0; j <= M; j++) for (let i = 0; i <= N; i++) { const f = j / M, R = mix(r - 0.4, 1.6, f), a = (i / N) * 6.2832; rings.push(Math.cos(a) * R, DRAINED - rim + 3.6 - 9.5 * f ** 2.6, Math.sin(a) * R); if (j && i) { const n = j * (N + 1) + i; index.push(n, n - 1, n - N - 2, n, n - N - 2, n - N - 1); } }
  const w = new THREE.BufferGeometry(); w.setAttribute("position", new THREE.Float32BufferAttribute(rings, 3)); w.setIndex(index); const m = new THREE.ShaderMaterial({ side: THREE.DoubleSide, fog: true, uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {}]), vertexShader: "varying vec2 q;\n#include <fog_pars_vertex>\nvoid main() { q = position.xz; vec4 mvPosition = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * mvPosition;\n#include <fog_vertex>\n}",
    fragmentShader: `varying vec2 q; uniform float time;\n#include <fog_pars_fragment>\nvoid main() { float r = length(q), a = atan(q.y, q.x), s = a * 3. + 26. * log(r + 1.) * .5 + time * 3.2, k = sin(s) * .5 + .5, l = sin(s * 2. + r * .7 + time) * .5 + .5; vec3 c = mix(vec3(.01, .24, .32), vec3(.06, .62, .62), k); c = mix(c, vec3(.82, 1., .96), smoothstep(.8, .97, k * .75 + l * .3)); c *= smoothstep(1., 7., r) * .9 + .1; gl_FragColor = vec4(c, 1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n#include <fog_fragment>\n}` });
  m.uniforms.time = clock; const pool = new THREE.Mesh(w, m); pool.position.set(x, rim, z); y.extra.push(pool);
  // The plug hangs beside the road and above it, higher than anybody can jump.
  const p = new Kit(y.light, true); p.put(0, 0, 0); p.round(0, 0, 0, [[0, 0], [7.4, 0], [8.2, 1.2], [9.4, 4.6], [10.4, 5], [10.4, 6.2], [9.4, 6.6], [3, 7.2], [2.2, 9], [0, 9.2]], 24, (j) => ({ color: j === 0 ? "#2f3d4c" : j === 4 || j === 5 ? "#5a6a7c" : "#46566a", foot: 0.9 }));
  const link = (h: number, turn: number) => { const c = Math.cos(turn), s = Math.sin(turn), at = (u: number, v: number): V3 => [u * c, h + v, u * s], P: V3[] = [at(-1, 0.4), at(-1, 2.8), at(0, 3.7), at(1, 2.8), at(1, 0.4), at(0, -0.5)]; for (let i = 0; i < 6; i++) p.beam(P[i], P[(i + 1) % 6], 0.6, { color: i % 2 ? "#cfdade" : "#e9f0f2" }); }; for (let i = 0; i < 46; i++) link(9.4 + i * 3.1, (i % 2) * 1.57);
  const plug = p.whole(true); plug.position.set(x, -15 + 13.5, z); plug.frustumCulled = false; y.extra.push(plug); y.moving.push((time) => { plug.rotation.set(Math.sin(time * 0.5) * 0.018, Math.sin(time * 0.13) * 0.2, Math.cos(time * 0.41) * 0.018); });
  for (const e of [-1, 1]) { const q = y.at(y.t.where(4.52), e * 27); k.put(q.x, rim, q.z, q.turn); y.light.add(q.x, -9, q.z, "#7dffe8", 0.9, 26); }
}

/** The serpent. It comes out of the left wall, goes over the road and into the right one, all the time, and further on its head comes out again to look who drives there. */
function serpent(y: Yard, across: Across): void {
  const { t } = y, s = t.where(8.45), l = across(s - 9, -1), r = across(s + 12, 1), base = y.at(s, 0).y;
  const over = (u: number, time: number): V3 => { const h = Math.max(0, Math.sin(Math.PI * u)); return [mix(l.x - l.nx * 9, r.x - r.nx * 9, u) + Math.sin(u * 9 - time * 0.7) * 0.8, base + 4.5 + 9.6 * h ** 0.9 + Math.sin(u * 12 - time * 1.1) * 0.5, mix(l.z - l.nz * 9, r.z - r.nz * 9, u) + Math.cos(u * 7 - time * 0.6) * 0.8]; };
  body(y, over, 88, () => 2.5, 5); for (const [f, u] of [[l, 0.13], [r, 0.87]] as const) { const p = over(u, 0); foam(y, p[0], p[1], p[2], Math.atan2(f.nz, f.nx), 2.9); }
  // Its neck and its face. The hump before it is there so that you know how long it is.
  const S2 = s + 62, a = across(S2 + 12, 1), q = y.at(S2, 0), edge = y.wall(S2, 1), hang = y.at(S2 - 6, edge + 1.5), h0 = q.y + 9.2, neck = (u: number, time: number): V3 => { const v = 1 - u, A: V3 = [a.x - a.nx * 3, q.y + 3, a.z - a.nz * 3], B: V3 = [a.x + a.nx * 5, q.y + 17, a.z + a.nz * 5], C: V3 = [mix(a.x, hang.x, 0.75), h0 + 8, mix(a.z, hang.z, 0.75)], D: V3 = [hang.x, h0, hang.z], w = Math.sin(time * 0.8) * u * 0.9; return [0, 1, 2].map((i) => A[i] * v * v * v + 3 * B[i] * v * v * u + 3 * C[i] * v * u * u + D[i] * u * u * u + (i === 1 ? w : Math.sin(time * 0.55) * u * 0.7)) as unknown as V3; };
  body(y, neck, 40, (u) => 2.4 - u * 0.5, 0); { const p = neck(0.13, 0); foam(y, p[0], p[1], p[2], Math.atan2(a.nz, a.nx), 2.8); }
  const b = across(s - 72, -1), c = across(s - 44, -1), hump = (u: number, time: number): V3 => [mix(b.x - b.nx * 8, c.x - c.nx * 8, u) + mix(b.nx, c.nx, u) * 15 * Math.sin(Math.PI * u), q.y + 6 + 6.5 * Math.sin(Math.PI * u) + 0.4 * Math.sin(time * 0.9 - u * 5), mix(b.z - b.nz * 8, c.z - c.nz * 8, u) + mix(b.nz, c.nz, u) * 15 * Math.sin(Math.PI * u)]; body(y, hump, 42, (u) => 1.6 + u * 0.7, 5); for (const [f, u] of [[b, 0.19], [c, 0.81]] as const) { const p = hump(u, 0); foam(y, p[0], p[1], p[2], Math.atan2(f.nz, f.nx), 2.3); }
  const k = new Kit(y.light, true), skin: Paint = { color: "#8fdc4f", glow: 0.1 }, belly: Paint = { color: "#ffe9a8", glow: 0.1 }, pink: Paint = { color: "#ff5fa2", glow: 0.15 }; k.put(0, 0, 0);
  k.ball(0, 0, 0, 3, skin, 0.92, 2, 0.8); k.ball(2.7, -0.7, 0, 2.2, skin, 0.72, 2, 0.8); k.ball(2.5, -1.35, 0, 2.05, belly, 0.6, 2, 0.8); for (const e of [-1, 1]) {
    k.ball(4.55, 0.15, e * 0.7, 0.28, { color: "#3f7a2c" }, 1, 0); k.ball(1.75, 1.35, e * 1.5, 1.05, { color: "#fffdf2", glow: 0.55 }, 1.1, 2, 0.9); k.ball(2.62, 1.35, e * 1.62, 0.46, { color: "#15262c" }, 1.25, 1); k.ball(2.95, 1.72, e * 1.5, 0.15, { color: "#ffffff", glow: 2 }, 1, 0); k.beam([1.6, 2.3, e * 0.9], [2.4, 2.45, e * 2.3], 0.34, { color: "#5cae34" });
    for (const w of [0, 1]) { const v: V3[] = [[-0.6, -1, e * 2.6], [-2.6, -0.6, e * 4.8], [-3, 1.4, e * 5], [-0.9, 1, e * 2.7]]; k.quad(...((w ? v : [v[1], v[0], v[3], v[2]]) as [V3, V3, V3, V3]), { color: "#ff6f59", glow: 0.2 }); } k.beam([-0.2, 0.9, e * 2.86], [0.5, -2.2, e * 1.6], 0.22, pink); }
  // A smile, two teeth, and the bathing cap. Rules are rules.
  for (let i = 0; i < 8; i++) { const g = (n: number): V3 => { const a = (n / 8 - 0.5) * 2.3; return [2.75 + Math.cos(a) * 2.05, -1.05 + 0.5 * (a * a) * 0.55, Math.sin(a) * 2.05]; }; k.beam(g(i), g(i + 1), 0.2, { color: "#2c5a24" }); } for (const e of [-1, 1]) k.box(4.7, -1.5, e * 0.55, 0.24, 0.5, 0.42, { color: "#ffffff" });
  k.round(-0.35, 1.05, 0, [[3.02, 0], [3, 0.36], [2.72, 1.2], [1.9, 2.1], [0.8, 2.55], [0, 2.62]], 18, (j) => (j === 0 ? { color: "#ffffff" } : pink)); for (let i = 0; i < 9; i++) { const a = i * 2.4, m = 0.5 + (i % 3) * 0.75, R = [2.75, 2.2, 1.3][i % 3]; k.ball(-0.35 + Math.cos(a) * R, 1.35 + m + 0.35, Math.sin(a) * R, 0.38, { color: i % 2 ? "#fff6b0" : "#ffffff", glow: 0.3 }, 1, 0); }
  const head = k.whole(true); y.extra.push(head); y.moving.push((time) => { const p = neck(0.985, time); head.position.set(p[0], p[1] - 0.6, p[2]); head.rotation.set(Math.sin(time * 0.8) * 0.06, -(q.turn + Math.PI + 0.42 + Math.sin(time * 0.45) * 0.22), -0.2 + Math.sin(time * 0.6) * 0.06, "YZX"); });
}
/** White water around whatever comes out of a wall. */
function foam(y: Yard, x: number, h: number, z: number, turn: number, r: number): void { if (!software) { const free = HOLES.find((q) => q.y < -900); free?.set(x, h, z, r * 1.15); return; } const k = y.kit; k.put(x, h, z, turn); for (let i = 0; i < 33; i++) { const a = (i / 33) * 6.283, R = r * [1.12, 0.8, 0.4][i % 3] + 0.2 * Math.sin(i * 5); k.ball(0.5 - (i % 3) * 0.5 + Math.sin(i * 3) * 0.3, Math.sin(a) * R, Math.cos(a) * R, 0.75 + 0.25 * Math.sin(i * 7), { color: "#f2fffb", glow: 0.35 }, 1, 1, 0.85); } }
/** A long round body that slides along a line for ever: its stripes and fins move, and its ends are where nobody sees them. */
function body(y: Yard, line: (u: number, time: number) => V3, long: number, thick: (u: number) => number, speed: number): void {
  const RINGS = Math.round(long / 1.5), SIDES = software ? 7 : 20, EACH = 4, stepOf = 1 / (RINGS - EACH), n = (RINGS + 1) * SIDES, fins = Math.floor(RINGS / EACH), at = new Float32Array((n + fins * 6) * 3), up = new Float32Array(at.length), col = new Float32Array(at.length), uv = new Float32Array((n + fins * 6) * 2), scale = new Float32Array((n + fins * 6) * 2).fill(-1), index: number[] = [], blank = paper().blank, green = rgb("#8fdc4f"), dark = rgb("#4fae3c"), pale = rgb("#ffe9a8"), red = rgb("#ff6f59");
  for (let i = 0; i < uv.length; i += 2) { uv[i] = blank[0]; uv[i + 1] = blank[1]; }
  for (let i = 0; i <= RINGS; i++) for (let j = 0; j < SIDES; j++) { const a = (j / SIDES) * 6.2832, c = Math.sin(a) < -0.45 ? pale : i % EACH === 0 && software ? dark : green; col.set([c[0] * 1.08, c[1] * 1.08, c[2] * 1.08], (i * SIDES + j) * 3); scale.set([i * 2, Math.min(j, SIDES - j)], (i * SIDES + j) * 2); if (i < RINGS) { const e = (j + 1) % SIDES, p = i * SIDES; index.push(p + j, p + e, p + SIDES + e, p + j, p + SIDES + e, p + SIDES + j); } }
  for (let f = 0; f < fins; f++) { const q = n + f * 6; for (let e = 0; e < 6; e++) col.set(red, (q + e) * 3); index.push(q, q + 1, q + 2, q + 4, q + 3, q + 5); }
  const g = new THREE.BufferGeometry(), A = new THREE.BufferAttribute(at, 3), U = new THREE.BufferAttribute(up, 3); A.setUsage(THREE.DynamicDrawUsage); U.setUsage(THREE.DynamicDrawUsage); g.setAttribute("position", A); g.setAttribute("normal", U); g.setAttribute("color", new THREE.BufferAttribute(col, 3)); g.setAttribute("uv", new THREE.BufferAttribute(uv, 2)); if (!software) g.setAttribute("lit", new THREE.BufferAttribute(new Float32Array(at.length).fill(0.12), 3)); g.setIndex(index);
  g.setAttribute("scale", new THREE.BufferAttribute(scale, 2)); const m = new THREE.Mesh(g, software ? kitMaterial() : scaly()); m.castShadow = true; m.receiveShadow = true; m.matrixAutoUpdate = false; m.frustumCulled = false; y.extra.push(m); const tops: V3[] = [], sides: V3[] = [];
  y.moving.push((time) => {
    const move = ((time * speed) / long / stepOf) % EACH; for (let i = 0; i <= RINGS; i++) {
      const u = Math.max(0, Math.min(1, (i - EACH + move) * stepOf)), p = line(u, time), b = line(Math.min(1, u + 0.01), time), a = line(Math.max(0, u - 0.01), time), d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d) || 1, f = d.map((v) => v / l), flat = Math.hypot(f[0], f[2]) || 1, r = [-f[2] / flat, 0, f[0] / flat], h = [f[1] * r[2] * -1, f[0] * r[2] - f[2] * r[0], f[1] * r[0]], sign = h[1] < 0 ? -1 : 1, R = thick(u);
      for (let j = 0; j < SIDES; j++) { const w = (j / SIDES) * 6.2832, c = Math.cos(w), s = Math.sin(w) * sign, k = (i * SIDES + j) * 3; for (let e = 0; e < 3; e++) { const v = r[e] * c + h[e] * s; up[k + e] = v; at[k + e] = p[e] + v * R; } }
      tops[i] = [p[0] + h[0] * sign * R * 0.94, p[1] + h[1] * sign * R * 0.94, p[2] + h[2] * sign * R * 0.94]; sides[i] = [h[0] * sign, h[1] * sign, h[2] * sign];
      if (i % EACH === 2 && i > 1) { const q = (n + ((i - 2) / EACH) * 6) * 3; if (q < at.length) for (const w of [0, 1]) { const o = q + w * 9, tip = tops[i]; at.set(tops[i - 2], o); at.set(tip, o + 3); at.set([tops[i - 1][0] + sides[i][0] * 1.9 - f[0] * 0.9, tops[i - 1][1] + sides[i][1] * 1.9 - f[1] * 0.9, tops[i - 1][2] + sides[i][2] * 1.9 - f[2] * 0.9], o + 6); for (let e = 0; e < 3; e++) up.set(w ? [-r[0], 0.4, -r[2]] : [r[0], 0.4, r[2]], o + e * 3); } }
    } A.needsUpdate = U.needsUpdate = true;
  });
}

/** A wood of kelp that still thinks that there is a current. */
function kelp(y: Yard, land: Shape): void {
  const { rnd, t } = y, from = t.where(5.35), to = t.where(8.05), at: number[] = [], more: number[] = [], most = software ? 150 : 430;
  for (let i = 0; i < 2600 && at.length / 4 < most; i++) { const s = from + rnd() * (to - from), side = rnd() < 0.5 ? -1 : 1, q = y.at(s, side * (y.wall(s, side) + 1.6 + rnd() * 24)), b = land.behind(q.x, q.z), f = y.free(q.x, q.z); if (f < 1.5 || b > -1.5 || y.taken.some((o) => Math.hypot(o.x - q.x, o.z - q.z) < o.r)) continue; at.push(q.x, land.high(q.x, q.z) - 0.4, q.z, 6 + Math.min(15, f * 0.9) * (0.5 + rnd() * 0.7)); more.push(rnd() * 6.283, rnd(), 0.55 + rnd() * 0.6); }
  const g = new THREE.InstancedBufferGeometry(), pos: number[] = [], leaf: number[] = [], index: number[] = [], N = software ? 5 : 10;
  for (let i = 0; i <= N; i++) { const f = i / N, w = software ? (1 - f ** 3) * (0.75 + 0.35 * (i % 2)) : 0.17 * (1 - f * 0.6); pos.push(-w, f, 0, w, f, 0); leaf.push(0, -1, 0, 1); if (i) index.push(i * 2 - 2, i * 2 - 1, i * 2 + 1, i * 2 - 2, i * 2 + 1, i * 2); }
  // Long leaves all around the stem, each wider in the middle, that hang out and curl up at the end.
  if (!software) for (let i = 0; i < 11; i++) {
    const f = 0.06 + i * 0.085, a = i * 2.4, c = Math.cos(a), d = Math.sin(a), L = 2.3 + (i % 3) * 0.5, n = pos.length / 3;
    for (const [t, w, up] of [[0, 0.08, 0], [0.3, 0.62, 0.012], [0.65, 0.48, 0.05]]) for (const e of [-1, 1]) { const out = L * t, side = e * w * 0.45; pos.push(c * out - d * side, f + up + e * w * 0.03, d * out + c * side); leaf.push(t, e); }
    pos.push(c * L, f + 0.1, d * L); leaf.push(1, 0); index.push(n, n + 1, n + 3, n, n + 3, n + 2, n + 2, n + 3, n + 5, n + 2, n + 5, n + 4, n + 4, n + 5, n + 6);
  }
  const I = (a: number[], n: number) => new THREE.InstancedBufferAttribute(new Float32Array(a), n); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("leaf", new THREE.Float32BufferAttribute(leaf, 2)); g.setIndex(index); g.setAttribute("at", I(at, 4)); g.setAttribute("more", I(more, 3)); g.instanceCount = at.length / 4;
  const m = new THREE.ShaderMaterial({ side: THREE.DoubleSide, fog: true, uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {}]), vertexShader: "attribute vec4 at; attribute vec3 more; attribute vec2 leaf; uniform float time; varying vec3 c; varying vec2 l;\n#include <fog_pars_vertex>\nvoid main() { float h = position.y, a = more.x + h * 1.6, t = time * .8 + at.x * .06 + at.z * .05; vec2 d = vec2(cos(a), sin(a)); vec3 p = at.xyz; p.y += h * at.w + sin(time * 2. + h * 23. + more.x) * leaf.x * .28; p.xz += d * position.x * more.z + vec2(-d.y, d.x) * position.z * more.z + vec2(sin(t - h * 2.6), cos(t * .8 - h * 2.2)) * h * h * 2.1; float sun = smoothstep(.25, 1., h); c = mix(vec3(.012, .1, .075), mix(vec3(.13, .4, .05), vec3(.5, .42, .03), more.y), h * .85 + .15) * (.85 + .25 * step(0., leaf.y)) + vec3(.14, .24, .02) * sun * leaf.x; l = leaf; vec4 mvPosition = viewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * mvPosition;\n#include <fog_vertex>\n}",
    fragmentShader: "varying vec3 c; varying vec2 l;\n#include <fog_pars_fragment>\nvoid main() { float rib = 1. + .55 * smoothstep(.2, .0, abs(l.y)) * step(.02, l.x) - .2 * smoothstep(.6, 1., abs(l.y)) * step(.02, l.x) + .09 * sin(l.x * 40. - abs(l.y) * 6.) * step(.02, l.x); gl_FragColor = vec4(c * rib, 1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n#include <fog_fragment>\n}" });
  // One ball around the whole wood, so that nothing draws it while you look away.
  const box = new THREE.Box3(); for (let i = 0; i < at.length; i += 4) box.expandByPoint(new THREE.Vector3(at[i], at[i + 1], at[i + 2])); g.boundingSphere = box.getBoundingSphere(new THREE.Sphere()); g.boundingSphere.radius += 26;
  m.uniforms.time = clock; const mesh = new THREE.Mesh(g, m); mesh.matrixAutoUpdate = false; y.extra.push(mesh);
}

/** Crabs that clap for everybody. */
function crabs(y: Yard, land: Shape): void {
  const { t, rnd } = y, all: { x: number; y: number; z: number; a: number; s: number; p: number }[] = []; for (const at of [0.35, 1.02, 1.95, 2.05, 2.98, 3.6, 4.02, 4.75, 5.02, 6.04, 7.02, 7.9]) for (let i = 0; i < 5; i++) { const s = t.where(at) + (rnd() - 0.5) * 34, side = all.length % 2 ? 1 : -1, q = y.at(s, side * (y.wall(s, side) + 1.6 + rnd() * 2.4)); if (y.free(q.x, q.z) < 1.2 || y.taken.some((o) => Math.hypot(o.x - q.x, o.z - q.z) < o.r + 1)) continue; all.push({ x: q.x, y: land.high(q.x, q.z), z: q.z, a: -q.turn + (side > 0 ? Math.PI / 2 : -Math.PI / 2), s: 0.9 + rnd() * 0.7, p: rnd() * 6 }); }
  const red: Paint = { color: "#ff5a3c", glow: 0.1 }, b = new Kit(y.light, true); b.put(0, 0, 0); b.ball(0, 0.75, 0, 0.8, red, 0.62, 1, 0.75); for (const e of [-1, 1]) { b.ball(0.32, 1.5, e * 0.28, 0.24, { color: "#ffffff", glow: 0.4 }, 1.3, 0); b.ball(0.5, 1.55, e * 0.28, 0.11, { color: "#15161f" }, 1, 0); for (const x of [-0.45, 0, 0.45]) for (const [w, z] of [[-0.07, 1], [0.07, 1]]) b.tri(...((e * w > 0 ? [[x - 0.1, 0.9, e * 0.5], [x + 0.1, 0.9, e * 0.5], [x * 1.7, 0, e * 1.5 * z]] : [[x + 0.1, 0.9, e * 0.5], [x - 0.1, 0.9, e * 0.5], [x * 1.7, 0, e * 1.5 * z]]) as [V3, V3, V3]), red); }
  const c = new Kit(y.light, true); c.put(0, 0, 0); c.beam([0, 0, 0], [0.7, 0.35, 0], 0.18, red); c.ball(1, 0.55, 0, 0.42, red, 0.8, 0, 0.8); for (const e of [-1, 1]) c.tri(...((e > 0 ? [[1.1, 0.6, 0.12], [1.75, 0.95, 0], [1.1, 0.95, 0.12]] : [[1.75, 0.95, 0], [1.1, 0.6, -0.12], [1.1, 0.95, -0.12]]) as [V3, V3, V3]), red);
  const bodies = new THREE.InstancedMesh(b.whole().geometry, kitMaterial(), all.length), claws = new THREE.InstancedMesh(c.whole().geometry, kitMaterial(), all.length * 2), o = new THREE.Object3D(), k = new THREE.Object3D(); o.add(k); bodies.frustumCulled = claws.frustumCulled = false; y.extra.push(bodies, claws);
  y.moving.push((time) => { all.forEach((q, i) => { o.position.set(q.x, q.y + Math.abs(Math.sin(time * 5 + q.p)) * 0.22, q.z); o.rotation.set(0, q.a, 0); o.scale.setScalar(q.s); o.updateMatrixWorld(); bodies.setMatrixAt(i, o.matrix); for (const e of [-1, 1]) { k.position.set(0.35, 0.95, e * 0.72); k.rotation.set(0, -e * (0.1 + 0.62 * Math.abs(Math.sin(time * 5 + q.p))) + e * 0.35, 0.5); k.updateMatrixWorld(); claws.setMatrixAt(i * 2 + (e > 0 ? 1 : 0), k.matrixWorld); } }); bodies.instanceMatrix.needsUpdate = claws.instanceMatrix.needsUpdate = true; });
}

/** Somebody who came to dive. */
function diver(y: Yard, s: number, side: number, own: Own): void {
  const { kit: k } = y, q = y.at(s, side * (y.wall(s, side) + 3.6)), h = y.ground(q.x, q.z), suit: Paint = { color: "#d98a3d" }, brass: Paint = { color: "#ffc24a", glow: 0.15 }; k.put(q.x, h, q.z, q.turn + Math.PI + side * 0.6, 1.7);
  for (const e of [-1, 1]) { k.box(0.1, 0, e * 0.34, 0.8, 0.28, 0.42, { color: "#5a4a40" }); k.pole(0, 0.25, e * 0.32, 0.24, 1, suit, 7); k.beam([0, 2.1, e * 0.55], [0.25, 1.3, e * 0.95], 0.3, suit); k.ball(0.3, 1.15, e * 1, 0.2, { color: "#5a4a40" }, 1, 1); } k.round(0, 1.1, 0, [[0.5, 0], [0.62, 0.5], [0.55, 1.1], [0.3, 1.25]], 9, suit); k.round(0, 2.25, 0, [[0.7, 0], [0.6, 0.22]], 10, brass); k.ball(0, 2.95, 0, 0.66, brass, 1, 2, 0.8);
  k.ball(0.42, 2.98, 0, 0.36, { color: "#123a4a" }, 1, 1); for (const e of [-0.13, 0.13]) k.ball(0.72, 3.02, e, 0.1, { color: "#ffffff", glow: 0.8 }, 1.2, 0); k.beam([-0.4, 3.3, 0], [-1.2, 4.2, 0], 0.16, { color: "#e8e0c8" }); k.beam([-1.2, 4.2, 0], [-2.2, 0.1, 0.6], 0.16, { color: "#e8e0c8" }); y.taken.push({ x: q.x, z: q.z, r: 2 }); y.sign(s + 7, side, own.lost, { w: 5, up: 1.9, off: 2.4, glow: 0.4, pole: RUST });
}

function anchor(k: Kit, x: number, y: number, z: number, turn: number, size: number): void {
  k.put(x, y - 1, z, turn, size); const c: Paint = { color: RUST }, d: Paint = { color: "#c4623a" }, lean = 0.22, at = (h: number, w: number): V3 => [h * lean, h, w]; k.beam(at(0, 0), at(12, 0), 0.95, c); k.beam(at(10.2, -3), at(10.2, 3), 0.65, d); for (const e of [-1, 1]) { k.ball(...at(10.2, e * 3.2), 0.55, d, 1, 1); let was = at(0, 0); for (let i = 1; i <= 5; i++) { const a = (i / 5) * 1.25, now = at(4.8 - Math.cos(a) * 4.8, e * Math.sin(a) * 5); k.beam(was, now, 0.95 - i * 0.05, c); was = now; } k.beam(at(3, e * 5.6), at(5.4, e * 3.5), 0.3, d, 1.3); }
  for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.283, b = ((i + 1) / 8) * 6.283; k.beam(at(13 + Math.sin(a), Math.cos(a)), at(13 + Math.sin(b), Math.cos(b)), 0.36, d); } for (let i = 0; i < 9; i++) k.box(3.4 + i * 1.15, 12.6 - i * i * 0.17, i % 2 ? 0.2 : 0, 1.25, 0.34, i % 2 ? 0.3 : 0.8, i % 2 ? c : d, { under: true });
}
/** Four kinds: branches, a fan, tubes, and one like a brain. */
function coral(k: Kit, rnd: () => number, x: number, y: number, z: number, size: number): void {
  k.put(x, y - 0.2, z, rnd() * 6.3, size); const kind = Math.floor(rnd() * 4), color = CORAL[Math.floor(rnd() * 6)], q: Paint = { color, foot: 0.7, glow: 0.12 };
  if (kind === 0) for (let i = 0; i < 6; i++) { const a = i * 1.05 + rnd(), r = 0.5 + rnd() * 0.5, h = 1 + rnd() * 0.9, m: V3 = [Math.cos(a) * r * 0.6, h * 0.6, Math.sin(a) * r * 0.6], e: V3 = [Math.cos(a) * r * 1.25, h * 1.25, Math.sin(a) * r * 1.25]; k.beam([0, 0, 0], m, 0.3, q); k.beam(m, e, 0.22, q); k.beam(m, [m[0] * 1.2 + 0.35, m[1] + 0.7, m[2] - 0.3], 0.17, q); k.ball(...e, 0.17, { color: "#fff6e8", glow: 0.2 }, 1, 0); }
  else if (kind === 1) { const n = 7, p = (i: number, r: number): V3 => { const a = 0.35 + (i / n) * 2.44; return [Math.cos(a) * r, 0.2 + Math.sin(a) * r, 0.1 * Math.sin(i * 2)]; }; for (let i = 0; i < n; i++) { const R = 1.7 + 0.25 * Math.sin(i * 2.4); k.quad([0, 0, 0], p(i, R), p(i + 0.86, R), [0, 0.1, 0], q); k.quad(p(i, R), [0, 0, 0], [0, 0.1, 0], p(i + 0.86, R), q); } }
  else if (kind === 2) for (let i = 0; i < 6; i++) { const a = i * 1.05, r = i ? 0.55 : 0, h = 0.9 + rnd() * 1.3; k.round(Math.cos(a) * r, 0, Math.sin(a) * r, [[0.2, 0], [0.32, h], [0.22, h + 0.04], [0.16, h - 0.3]], 7, (j) => (j > 1 ? { color: "#5a2a4a" } : q)); }
  else { k.ball(0, 0.45, 0, 0.95, q, 0.8, 1, 0.65); k.ball(0.75, 0.3, 0.4, 0.55, q, 0.8, 1, 0.65); }
}
function starfish(k: Kit, x: number, y: number, z: number, turn: number, size: number): void { k.put(x, y + 0.08, z, turn, size); const c = size > 1.1 ? "#ff8f3d" : "#ff5f7a"; for (let i = 0; i < 5; i++) { const a = (i / 5) * 6.283, p = (g: number, r: number, h: number): V3 => [Math.cos(g) * r, h, Math.sin(g) * r]; k.tri(p(a, 1.1, 0.05), p(a - 0.63, 0.42, 0.05), [0, 0.3, 0], { color: c }); k.tri(p(a + 0.63, 0.42, 0.05), p(a, 1.1, 0.05), [0, 0.3, 0], { color: "#ffb84a" }); } }
/** What fell off boats in a hundred years. */
function junk(k: Kit, rnd: () => number, x: number, y: number, z: number, n: number): void {
  k.put(x, y, z, rnd() * 6.3); const kind = n % 4;
  if (kind === 0) { k.round(0, 0, 0, [[0.55, 0], [0.72, 0.5], [0.72, 0.9], [0.55, 1.4], [0, 1.41]], 9, (j) => ({ color: j === 1 ? "#5a6a70" : "#9a6a44" })); }
  else if (kind === 1) { k.round(0, -0.3, 0, [[0.4, 0], [1.2, 0.7], [1.2, 1.3], [0.5, 2.6], [0.3, 3.8]], 9, (j) => ({ color: j % 2 ? "#ffffff" : "#ff4f4a" })); k.ball(0, 3.7, 0, 0.3, { color: "#ffe9a8", glow: 1.6 }, 1, 0); }
  else if (kind === 2) for (let i = 0; i < 3; i++) k.round(0, i * 0.34, 0, [[0.46, 0], [0.62, 0.09], [0.62, 0.25], [0.46, 0.34]], 9, { color: "#26323c" });
  else { k.box(0, 0, 0, 1.6, 1, 1.1, { color: "#b0764a" }); k.box(0, 0.42, 0, 1.66, 0.14, 1.16, { color: "#7a4c30" }); }
}

export const deep: Site = {
  look: () => ({ mood: "day", light: { below: "none", look: LOOK }, air: 0.95, wet: 0, sea: { high: DRAINED + 1, splash: "#c9fff4" }, gate: { glow: 0.4, color: "#2f5a66", lamp: "#ffe6b0" }, fence: "#4f8a90", tyres: ["#fff6e4", "#ff6f59"],
    road: { style: 1, road: "#3c5c6c", kerb: ["#ff6f59", "#fff6e4"], line: "#f4fff8", ground: { tarmac: "#8a6e58", grass: "#4f8f5a", sand: "#e6cc96", snow: "#dfe8f5" }, wall: { tall: 0.95, color: "#e6f4ee", cap: "#ff6f59", back: "#3f7f88", boards: 0.35 }, deck: { color: "#4b6a70", leg: RUST, every: 22 }, sign: paper().cells.turn } }),
  plan: (t) => { const land = shapeOf(t); return { ground: land.high, build: (y) => build(y, land), sides: { skip: (path, s) => path === 1 && s > WRECK.from - 1 && s < WRECK.to } }; },
};
