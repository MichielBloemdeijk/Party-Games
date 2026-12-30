import * as THREE from "three";
import { software } from "../../../../core/client/device.ts";
import { LOOKS } from "../../../../core/client/light.ts";
import { dice, water } from "../../../../core/client/nature.ts";
import { clock } from "../../../../core/client/shade.ts";
import { skyline } from "../../../../core/client/sky.ts";
import type { Path, Track } from "../../track.ts";
import { drift, floorOf, Leaves, verge } from "./green.ts";
import { Kit, rgb, type Paint, type RGB, type Steps, type V3 } from "./kit.ts";
import { landOf, lines, sweep } from "./land.ts";
import { dot, paper, plain, signs, words } from "./paper.ts";
import type { Yard } from "./parts.ts";
import type { Site } from "./place.ts";
import { arch, balcony, dress, finer, gulls, kitten, rocking, terraces } from "./plaster.ts";
import { azure, bellGate, bigDome, mill, paving, pergola, vault } from "./village.ts";
import { boat, dave, stall, tube } from "./shapes.ts";

// A white village on a hill by the sea, at one o'clock in the afternoon. Everybody is asleep, and the road goes over their roofs: what you
// drive on between the church and the awnings is the top of houses, with their walls, shutters and alleys below you.

const LOW = -2.4, WHITE = ["#fff8ec", "#fff4e2", "#f8ecd8", "#fffaf2", "#fbe9d6"], BLUE = "#1e88c9", DOOR = "#1f5fd6", CLAY = "#d9693f", PINK = "#e83e8c", LEMON = "#ffd84a", SHUT = [BLUE, DOOR, "#19b9c4", BLUE, CLAY];
/** One house in three is not white. */
const PASTEL = ["#ffbe8c", "#f79a80", "#ffd98a", "#f5a9b8", "#9fd6e4", "#ef8a62"];
const CLOTHES = ["#ff5f6d", "#ffd84a", "#19b9c4", "#fff8ec", "#ff9ac2", "#1e88c9", "#7ed07a", "#ff9f45"];
const ease = (a: number, b: number, v: number) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

const S = signs({
  shh: plain("SHHH", "#1e88c9", "#ffffff", (g) => { words(g, "z", "#a8dcff", { x: 50, y: 88, size: 54 }); words(g, "z", "#a8dcff", { x: 466, y: 48, size: 70 }); }, { size: 100, wide: 320 }),
  back: plain("BACK AT 5. OR 6.", "#fff8ec", "#1f5fd6", undefined, { size: 64 }),
  hoot: (g) => { plain("NO HOOTING, NO HONKING,", "#ffffff", "#d8323f", undefined, { y: 40, size: 40 })(g); words(g, "NO WHOOSHING", "#d8323f", { y: 92, size: 62 }); },
  cat: (g) => { plain("BEWARE OF THE CAT", LEMON, "#2a2340", undefined, { y: 48, size: 58 })(g); words(g, "(ASLEEP)", "#8a5a14", { y: 100, size: 40 }); },
  bed: (g) => { plain("SNORE BEDS: TRY ONE.", "#2b2a78", "#d8d4ff", undefined, { y: 44, size: 50 })(g); words(g, "PLEASE LEAVE.", LEMON, { y: 98, size: 46 }); },
  park: (g) => { plain("NO PARKING.", "#d8323f", "#ffffff", undefined, { y: 44, size: 60 })(g); words(g, "NO REALLY.", "#ffe0c0", { y: 98, size: 44 }); },
  siesta: plain("SIESTA 12:00 - 18:00", CLAY, "#fff8ec", undefined, { size: 60, edge: "#8f3a18" }),
  fresh: plain("FRESH YESTERDAY", "#19b9c4", "#ffffff", undefined, { edge: "#0d6f78" }),
  whose: plain("WHOSE ARE THESE?", "#ffffff", PINK, (g) => { for (const x of [16, 496]) for (let y = 14; y < 128; y += 25) dot(g, x, y, 7, PINK); }, { size: 62, wide: 420 }),
  life: (g) => { plain("WHEN LIFE GIVES YOU", LEMON, "#3f6a2a", undefined, { y: 40, size: 44 })(g); words(g, "CORNERS", "#2f5a1c", { y: 92, size: 64 }); },
  line: plain("THE WASHING LINE", PINK, "#ffffff", undefined, { edge: "#8f1a50", size: 66 }),
  clock: plain("13:00", "#15182f", "#ffd23d", undefined, { size: 112, wide: 330 }),
  ten: (g) => { plain("10", "#ffffff", "#17131f", undefined, { size: 112, wide: 300 })(g); },
  roofs: plain("MIND THE ROOFS", BLUE, "#ffffff", undefined, { size: 68, edge: "#0d4f80" }),
  donkey: plain("DONKEY AT WORK", "#fff8ec", "#6b4a2e", undefined, { size: 64 }),
});

/** Metres from the water: below 0 is sea. The harbour is on the right of the main straight, and a bay lies below the third roof. */
const shore = (x: number, z: number): number => { const wild = 7 * Math.sin(x * 0.027 + 2) + 5 * Math.sin(z * 0.041), north = ease(150, 260, -z); return Math.min(17 - x + wild * north, Math.max(Math.min(x + 168, 290 - z), 34 - 42 * ease(-480, -385, x) * (1 - ease(-215, -130, x)) - z + wild), x + 740 + wild); };
/** The parts of the lap that are the roofs of houses. */
const ROOFS: [number, number, number][] = [[0, 1052, 1070], [0, 1079, 1270], [0, 1279, 1504], [0, 1518, 1531], [1, 0, 115], [1, 124, 262]];
const FLOORS = 9;
/** Blue domes beside the roofs: where along the lap, which side, how wide, and how far above the road they start. */
const DOMES: [number, number, number, number][] = [[1094, -1, 4.6, 0.6], [1108, -1, 3, -0.6], [1228, 1, 4.4, 0.2], [1296, 1, 5.2, 0.8], [1312, 1, 3.2, -0.4], [1428, -1, 4.8, 0.6], [1444, -1, 3.2, 0]];
/** Mills: x, z, size and which way they look. Those by the fish steps are not there on Low. */
const MILLS: [number, number, number, number][] = [[-452, 2, 1.15, 0.5], [-428, 15, 1, 0.2], [-478, -16, 1, 0.9], ...(software ? [] : [[-138, 236, 1, 2.6], [-141, 262, 1.15, 2.9]] as [number, number, number, number][])];

function shapeOf(t: Track): (x: number, z: number) => number {
  const at: [number, number, number, number][] = []; t.paths.forEach((p, n) => { for (let i = 0; i < p.n; i += 2) { const s = i * p.step, roof = n > 0 || (s > 1062 && s < 1512), wide = p.half[i] + Math.max(p.left[i], p.right[i]); at.push([p.x[i], p.y[i], roof ? (n ? 21 : s < 1275 ? 22.5 : 18.5) - FLOORS : Math.min(p.z[i], p.z[(i + 1) % p.n], p.z[(i + p.n - 1) % p.n]) - Math.abs(p.tilt[i]) * wide, wide]); } });
  return (x, z) => {
    let sum = 0, w = 0, top = Infinity; for (const [a, b, h, wide] of at) { const d = Math.sqrt((a - x) * (a - x) + (b - z) * (b - z)), e = d > 3 ? d : 3, k = 1 / (e * e * e), f = d - wide; sum += h * k; w += k; if (f < 170) top = Math.min(top, h - 0.6 + Math.max(0, f - 12) * 0.8); }
    // Behind the village the hill goes on, with more of it: that is what you see from the start.
    const line = -310 - 150 * ease(210, 480, -x), y = Math.min(top, sum / w - 0.8 + ease(-10, 240, line - z) * (52 + 66 * ease(15, 110, 17 - x) * (1 - ease(300, 520, -x))) + ease(0, 120, -640 - x) * 16); return LOW - 5 + (y - LOW + 5) * ease(0, 8, shore(x, z));
  };
}

/** The height takes long to work out, and the grid of the land is asked for twice. */
function remembered(high: (x: number, z: number) => number): (x: number, z: number) => number {
  const known = new Map<string, number>(); return (x, z) => { const key = `${x},${z}`; let h = known.get(key); if (h === undefined) known.set(key, (h = high(x, z))); return h; };
}
/** Circles in squares of 24 m, so that "is something built here?" does not go through all of them. */
function taken(list: readonly (readonly [number, number, number])[]): { add: (x: number, z: number, r: number) => void; in: (x: number, z: number, room?: number) => boolean } {
  const cells = new Map<number, [number, number, number][]>(), key = (i: number, k: number) => i * 4096 + k, SIZE = 24;
  const add = (x: number, z: number, r: number) => { for (let i = Math.floor((x - r - 3) / SIZE); i <= Math.floor((x + r + 3) / SIZE); i++) for (let k = Math.floor((z - r - 3) / SIZE); k <= Math.floor((z + r + 3) / SIZE); k++) { let c = cells.get(key(i, k)); if (!c) cells.set(key(i, k), (c = [])); c.push([x, z, r]); } };
  for (const [x, z, r] of list) add(x, z, r);
  return { add, in: (x, z, room = 0) => !!cells.get(key(Math.floor(x / SIZE), Math.floor(z / SIZE)))?.some(([a, b, r]) => (a - x) ** 2 + (b - z) ** 2 < (r + room) ** 2) };
}

// ---------------------------------------------------------------- washing

interface Cloth { /** Where it hangs: the left end of its top. */ at: V3; /** The way along the line. */ dir: [number, number]; w: number; h: number; color: string; /** 0 a sheet, 1 a shirt, 2 underpants. */ kind: 0 | 1 | 2; /** Which way it blows, and how far it swings away when you come. */ way: [number, number]; give: number }
/** Everything on a line, in one shape. It moves in the wind, and whatever hangs over the road swings up before you touch it. */
function washing(list: readonly Cloth[]): THREE.Mesh {
  const at: number[] = [], hang: number[] = [], tint: number[] = [], cut: number[] = [], index: number[] = [], nx = software ? 1 : 4, ny = software ? 2 : 5;
  for (const c of list) { const first = at.length / 3, k = rgb(c.color); for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { const u = i / nx, v = j / ny; at.push(c.at[0] + c.dir[0] * u * c.w, c.at[1] - Math.sin(u * Math.PI) * 0.12, c.at[2] + c.dir[1] * u * c.w); hang.push(v * c.h, c.way[0], c.way[1], c.give); tint.push(...k); cut.push(u, v, c.kind); if (i && j) { const q = first + j * (nx + 1) + i; index.push(q - nx - 2, q - 1, q, q - nx - 2, q, q - nx - 1); } } }
  const g = new THREE.BufferGeometry(), F = (a: number[], n: number) => new THREE.Float32BufferAttribute(a, n); g.setAttribute("position", F(at, 3)); g.setAttribute("hang", F(hang, 4)); g.setAttribute("tint", F(tint, 3)); g.setAttribute("cut", F(cut, 3)); g.setIndex(index); g.computeBoundingSphere(); g.boundingSphere!.radius += 6;
  const m = new THREE.ShaderMaterial({ fog: true, side: THREE.DoubleSide, uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {}]),
    vertexShader: `attribute vec4 hang; attribute vec3 tint, cut; uniform float time; varying vec3 c, q; varying float lit;
      #include <fog_pars_vertex>
      void main() { q = cut; c = tint; float t = time * 1.7 + position.x * .31 + position.z * .23, near = smoothstep(34., 9., distance(cameraPosition.xz, position.xz)) * hang.w, a = .12 + .13 * sin(t) + .06 * sin(t * 2.3 + cut.x * 5.) + near * 1.35;
        vec3 p = position; p.xz += hang.yz * sin(a) * hang.x; p.y -= cos(a) * hang.x; lit = .9 + .16 * sin(t * 2.3 + cut.x * 7. + cut.y * 2.) - .1 * near; vec4 mvPosition = viewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `varying vec3 c, q; varying float lit;
      #include <fog_pars_fragment>
      void main() { float x = abs(q.x - .5), y = q.y; vec3 k = c;
        if (q.z > 1.5) { if (y > .42 && x > mix(.5, .13, sqrt((y - .42) / .58))) discard; vec2 r = fract(vec2(q.x * 9. + step(1., mod(y * 5., 2.)) * .5, y * 5.)) - .5; k = mix(k, vec3(.82, .06, .24), step(length(r * vec2(1., .92)), .2) * step(.14, y)); k = mix(k, vec3(.1, .3, .72), step(y, .12)); }
        else if (q.z > .5) { if (y > .36 && x > .28) discard; if (y < .08 && x < .11) discard; k *= 1. - .18 * step(.26, x) * step(x, .285); k = mix(k, vec3(.95), step(.55, y) * step(y, .66) * step(x, .28)); }
        else k = mix(k, k * .55 + .4, step(.5, fract(q.x * 4.)) * .7);
        gl_FragColor = vec4(k * lit, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }` });
  m.uniforms.time = clock; return new THREE.Mesh(g, m);
}

// ---------------------------------------------------------------- what the village is made of

const ARCH: Paint = { color: "#f0dfc0" };
const bloom = (i: number): Paint => (i % 5 === 2 ? { color: "#3f8440", sun: "#8cc450" } : i % 4 ? { color: "#c81e74", sun: "#ff5cae" } : { color: "#e8468c", sun: "#ff9ac8" });
interface House { w: number; d: number; h: number; /** With a door and shutters on the side of the road. */ near: boolean; sink?: number; /** For flowers with real leaves. */ green?: Leaves; /** You look down on it from the road. */ below?: boolean; /** Two rows of windows, for the hill that you look up at. */ tall?: boolean }
/** A white house. It is measured from its middle, with its front towards +z. */
function house(k: Kit, rnd: () => number, x: number, y: number, z: number, turn: number, o: House): void {
  const { w, d, h } = o, white = WHITE[Math.floor(rnd() * 5)], kind = rnd(), foot = -(o.sink ?? 4); // Its own dice, so that the village stands where it stood.
  const extra = dice(Math.floor(Math.abs(x * 71 + z * 13)) + 1), tone = extra(), wall: Paint = { color: tone < (o.tall ? 0.2 : 0.34) ? PASTEL[Math.floor(tone * 97) % 6] : white, foot: 0.8 }, form = extra(), terrace = !software && o.below && kind >= 0.36;
  k.put(x, y, z, turn); k.soft = o.near && extra() < 0.6 ? 0.3 : 0; k.box(0, foot, 0, w, h - foot, d, wall, { top: { color: terrace ? "#dcae7c" : kind >= 0.36 && extra() < 0.4 ? "#c8663c" : "#efdcc0" } }); k.soft = 0;
  if (terrace) rooftop(k, w, h, d, extra);
  if (kind < 0.2) k.box(0, h, 0, w + 0.7, 1.7, d + 0.7, { color: CLAY, foot: 0.9 }, { tip: 0.12, tipX: 0.55 }); else if (kind < 0.36) { const r = Math.min(w, d) * 0.36; k.round(0, h, 0, [[r, 0], [r * 0.93, r * 0.45], [r * 0.62, r * 0.82], [0, r]], o.near ? 10 : 7, { color: BLUE, foot: 0.85 }); if (o.near) k.ball(0, h + r + 0.15, 0, 0.22, { color: LEMON }, 1, 0); }
  else if (!software && !terrace && form < 0.34) { for (let i = 0; i < 5; i++) rnd(); vault(k, 0, h, 0, w, d, Math.min(2.6, w * 0.32), wall, o.near ? 7 : 4); }
  else { const s = 0.3 + rnd() * 0.25; k.box((rnd() - 0.5) * w * 0.4, h, (rnd() - 0.5) * d * 0.3, w * s, 1.4 + rnd() * 1.4, d * s, wall, { top: { color: rnd() < 0.6 ? BLUE : "#efdcc0" } }); }
  if (!o.near) {
    // From far away a window or two is enough to see that somebody lives here.
    if (!software && kind >= 0.2) { const blue: Paint = { color: extra() < 0.7 ? "#2a62a8" : "#8a4a30" }; for (let f = 0; f < (o.tall ? 2 : 1); f++) for (let i = 0, n = Math.round(w / 3.4); i < n; i++) { const a = ((i + 0.5) / n - 0.5) * w * 0.86; const b = h - 2.1 - (o.tall ? f * 3 : extra() < 0.35 ? 2.8 : 0); if (b > 0.4 && extra() < 0.85) k.quad([a - 0.45, b, d / 2 + 0.05], [a + 0.45, b, d / 2 + 0.05], [a + 0.45, b + 1.1, d / 2 + 0.05], [a - 0.45, b + 1.1, d / 2 + 0.05], blue); } }
    return;
  }
  // A band under the roof, on the front and the sides.
  if (!software && kind >= 0.2) { const u = w / 2 + 0.05, v = d / 2 + 0.05, band = (a: number, b: number, c: number, e: number) => k.quad([a, h - 0.34, b], [c, h - 0.34, e], [c, h + 0.04, e], [a, h + 0.04, b], ARCH); band(-u, v, u, v); band(u, v, u, -v); band(-u, -v, -u, v); }
  const Z = d / 2 + 0.04, shut: Paint = { color: SHUT[Math.floor(rnd() * 5)], foot: 0.86 }, hole = (a: number, b: number, p: number, q: number, c: Paint, out = 0) => k.quad([a - p / 2, b, Z + out], [a + p / 2, b, Z + out], [a + p / 2, b + q, Z + out], [a - p / 2, b + q, Z + out], c), n = Math.max(2, Math.round(w / 3)), door = Math.floor(rnd() * n);
  for (let f = 0; f * 3.2 + 3 < h; f++) for (let i = 0; i < n; i++) { const a = ((i + 0.5) / n - 0.5) * w * 0.92; if (!f && i === door) { if (!software) { arch(k, a, 2.45, Z + 0.01, 0.95, { color: "#d8c4a4" }); arch(k, a, 2.45, Z + 0.04, 0.68, { color: "#8a4a30" }); } hole(a, 0, 1.6, 2.5, { color: "#d8c4a4" }); hole(a, 0, 1.25, 2.3, { color: DOOR, foot: 0.75 }, 0.03); continue; } if (rnd() < 0.15) continue; const b = f * 3.2 + 1.1; if (!software) { arch(k, a, b + 1.5, Z + 0.01, 0.78, ARCH, 3); if (f && extra() < 0.2) balcony(k, a, b - 0.2, Z, 1.9, extra() < 0.5 ? "#1f5fd6" : "#24364a", extra); } hole(a, b - 0.12, 1.55, 1.64, { color: "#e2d0b2" }); hole(a - 0.34, b, 0.62, 1.4, shut, 0.03); hole(a + 0.34, b, 0.62, 1.4, shut, 0.03); if (rnd() < 0.22) k.box(a, b - 0.4, Z + 0.25, 1.5, 0.3, 0.4, { color: CLAY }, { top: { color: PINK } }); }
  // Pink flowers that climb up a corner and hang over the edge.
  if (rnd() < 0.34) { const e = rnd() < 0.5 ? -1 : 1; for (let i = 0; i < 15; i++) { const up = (i + rnd()) / 15; const px = e * (w / 2 + 0.1 - rnd() * (0.5 + up * up * 3.4)), pz = Z - 0.1 + rnd() * 0.2, r = 0.26 + rnd() * 0.32, py = h * (0.1 + up * 0.92); if (!o.green || software) k.ball(px, py, pz, r, { color: i % 5 === 1 ? "#5a9a48" : i % 3 ? PINK : "#ff7ab8" }, 0.9, 0, 0.78); else if (i % 4) petals(k, px, py, pz + 0.14, r, bloom(i), i); else o.green.ball(k, px, py, pz, r * 1.25, bloom(i), 0.85, 0, 0.55); } }
}
/** A flat cluster of flowers: six triangles around a middle that stands out a bit, instead of a ball of twenty. */
function petals(k: Kit, x: number, y: number, z: number, r: number, q: Paint, i: number): void {
  const at = (n: number): V3 => { const a = i * 1.3 + (n / 6) * 6.283, s = r * (n % 2 ? 0.75 : 1); return [x + Math.cos(a) * s, y + Math.sin(a) * s, z]; };
  for (let n = 0; n < 6; n++) k.tri([x, y, z + r * 0.55], at(n), at(n + 1), q);
}
/** What people have on the flat roof of their house: a low white wall around it, and something to sleep under or on. */
function rooftop(k: Kit, w: number, h: number, d: number, rnd: () => number): void {
  const X = w / 2, Z = d / 2, E = 0.4, up = h + 0.03, flat = (a: number, b: number, c: number, e: number, q: Paint, high = up) => k.quad([a, high, e], [c, high, e], [c, high, b], [a, high, b], q), rim: Paint = { color: "#fffdf6" }, shade: Paint = { color: "#b98a62" };
  flat(-X, -Z, X, -Z + E, rim, up + 0.02); flat(-X, Z - E, X, Z, rim, up + 0.02); flat(-X, -Z, -X + E, Z, rim, up + 0.02); flat(X - E, -Z, X, Z, rim, up + 0.02); flat(-X + E, -Z + E, X - E, -Z + E + 0.5, shade); flat(-X + E, -Z + E, -X + E + 0.5, Z - E, shade);
  const a = (rnd() - 0.5) * (w - 3), b = (rnd() - 0.5) * (d - 3), what = rnd(), color = CLOTHES[Math.floor(rnd() * 8)];
  if (what < 0.3) { k.pole(a, h, b, 0.06, 1.7, { color: "#fff8ec" }, 4); k.round(a, h + 1.6, b, [[1.4, 0], [0, 0.55]], 8, (_, j) => ({ color: j % 2 ? "#fff8ec" : color, foot: 1 })); }
  else if (what < 0.6) { flat(a - 1.1, b - 0.7, a + 1.1, b + 0.7, { color }, up + 0.05); flat(a - 1, b - 0.45, a - 0.45, b + 0.45, { color: "#fffdf6" }, up + 0.08); }
  else if (what < 0.82) for (let i = 0; i < 3; i++) { const u = a + i * 0.7 - 0.7; k.box(u, h, b, 0.42, 0.4, 0.42, { color: "#c85a34" }, { tip: 1.3 }); k.ball(u, h + 0.66, b, 0.34, { color: i % 2 ? "#3f8440" : "#e8356f" }, 0.85, 0, 0.6); }
  else { k.round(a, h, b, [[0.8, 0], [0.8, 1.1], [0, 1.4]], 9, { color: "#8fb8d0" }); }
}
function lemonTree(k: Kit, rnd: () => number, green: Leaves, x: number, y: number, z: number, size = 0.9 + rnd() * 0.4): void {
  k.put(x, y - 0.3, z, rnd() * 6.3, size); k.pole(0, 0, 0, 0.2, 2.1, { color: "#7a5a3c" }, 5, 0.14); if (software) { k.ball(0, 3, 0, 1.55, { color: "#4f9a3f" }, 0.9, 0, 0.55); k.ball(0.8, 2.6, 0.5, 0.95, { color: "#66b04a" }, 0.9, 0, 0.6); } else { green.ball(k, 0, 3, 0, 1.5, { color: "#2f7a34", sun: "#8cc83e" }, 0.9, 1, 0.5); green.ball(k, 0.8, 2.6, 0.5, 0.95, { color: "#3f8a3a", sun: "#a4d444" }, 0.9, 0, 0.55); }
  for (let i = 0; i < 7; i++) { const a = i * 2.4 + rnd(), u = 0.7 - (i % 4) * 0.36, r = Math.sqrt(1 - u * u * 0.8) * 1.56; k.ball(Math.cos(a) * r, 3 + u * 1.35, Math.sin(a) * r, 0.23, { color: LEMON, glow: 0.15 }, 1.15, 0, 0.85); }
}
/** Somebody who sleeps on their back. The head is at -x, and has the round helmet that everybody in our games has. */
function sleeper(k: Kit, x: number, y: number, z: number, turn: number, color: string, size = 1): void { k.put(x, y, z, turn, size); k.beam([-0.35, 0.3, 0], [0.55, 0.26, 0], 0.55, { color }, 0.42); k.beam([0.5, 0.22, 0], [1.15, 0.12, 0], 0.4, { color: "#3f5a8a" }, 0.24); k.ball(-0.72, 0.36, 0, 0.36, { color }, 1, 1); k.box(-0.74, 0.62, 0, 0.3, 0.12, 0.42, { color: "#17131f" }); k.round(-0.78, 0.7, 0, [[0.58, 0], [0.56, 0.05], [0.28, 0.1], [0.24, 0.3], [0, 0.34]], 9, { color: "#ffe2a0" }); }
/** Rows of sleepers in a stand: heads on shoulders. They sit where the stand has its seats. */
function dozing(y: Yard, s: number, side: number, long: number, rows: number, off = 2.4): void {
  const { kit: k, rnd } = y, w = y.at(s, side * (y.wall(s, side) + off)), turn = w.turn + (side > 0 ? 0 : Math.PI);
  for (let r = 0; r < rows; r++) for (let x = -long / 2 + 1.6; x < long / 2 - 1.4; x += 1.02) if (rnd() < 0.7) { k.put(w.x, w.y, w.z, turn); const [a, b, c] = k.world(x, 1.15 + r * 0.62 - 0.1, r * 0.95 + 0.72), lean = (rnd() - 0.5) * 0.5, q: Paint = { color: CLOTHES[Math.floor(rnd() * 8)] }; k.put(a, b, c, turn); k.round(0, 0, 0, [[0.3, 0], [0.33, 0.4], [0.12, 0.78]], 6, q); k.ball(lean, 0.98, -0.06, 0.31, q, 1, software || r > 1 ? 0 : 1); k.box(lean, 0.92, -0.32, 0.4, 0.1, 0.1, { color: "#17131f" }); if (rnd() < 0.3) k.round(lean, 1.16, -0.05, [[0.5, 0], [0.26, 0.06], [0.22, 0.24], [0, 0.28]], 7, { color: "#ffe2a0" }); }
}
/** A donkey that looks along x. */
function donkey(k: Kit, x: number, y: number, z: number, turn: number, size: number): void {
  k.put(x, y, z, turn, size); const g: Paint = { color: "#8a7f86" }, d: Paint = { color: "#5a4f5a" }, m: Paint = { color: "#e9dcc8" }; for (const a of [-0.6, 0.6]) for (const b of [-0.24, 0.24]) { k.beam([a, 0, b], [a, 0.9, b], 0.2, g); k.box(a, 0, b, 0.24, 0.16, 0.24, d); }
  k.box(0, 0.8, 0, 1.7, 0.75, 0.72, g); k.beam([0.7, 1.3, 0], [1.15, 1.95, 0], 0.4, g); k.beam([1, 1.95, 0], [1.6, 1.72, 0], 0.4, g); k.beam([1.5, 1.75, 0], [1.78, 1.64, 0], 0.42, m); for (const e of [-1, 1]) { k.beam([1, 2.05, e * 0.12], [0.86, 2.75, e * 0.3], 0.16, g); k.box(1.28, 1.95, e * 0.2, 0.2, 0.05, 0.05, d); } k.beam([-0.85, 1.4, 0], [-1.05, 0.7, 0], 0.1, d);
  for (const e of [-1, 1]) { k.box(0, 0.9, e * 0.55, 0.8, 0.6, 0.45, { color: "#b07a44" }); for (let i = 0; i < 4; i++) k.ball(-0.24 + (i % 2) * 0.45, 1.56, e * 0.55 + (i > 1 ? 0.12 : -0.12), 0.18, { color: LEMON }, 1, 0); } k.round(1.05, 2.12, 0, [[0.5, 0], [0.24, 0.05], [0.2, 0.26], [0, 0.3]], 8, { color: "#ffe2a0" });
}
/** A cat as big as a car, rolled up. It breathes. */
function cat(y: Yard, x: number, up: number, z: number, turn: number, size: number): void {
  const k = new Kit(y.light, true), fur: Paint = { color: "#4d5168", foot: 0.8 }, dark: Paint = { color: "#363a50" }, cream: Paint = { color: "#f6ead8" }; k.put(0, 0, 0, 0, size);
  k.round(0, 0, 0, [[1.7, 0], [2.15, 0.5], [2.05, 1.05], [1.5, 1.6], [0.7, 1.85], [0, 1.9]], 18, (_, i) => (i % 6 === 2 ? dark : fur)); k.ball(1.15, 0.86, 1.35, 0.92, fur, 0.86, 2); k.ball(1.62, 0.62, 1.86, 0.4, cream, 0.75, 1); k.ball(1.86, 0.8, 2.12, 0.1, { color: "#ff8fb0" }, 1, 0);
  for (const e of [-1, 1]) { const a = 1.15 - e * 0.45, b = 1.35 + e * 0.4; k.box(a, 1.4, b, 0.5, 0.7, 0.42, fur, { tip: 0.05 }); k.beam([1.56 - e * 0.3, 1.08, 1.86 + e * 0.26], [1.72 - e * 0.44, 1.0, 1.84 + e * 0.42], 0.07, { color: "#17131f" }); for (const h of [0.56, 0.68]) k.beam([1.8 - e * 0.2, h, 2.05 + e * 0.17], [1.95 - e * 0.85, h + 0.06, 2 + e * 0.72], 0.03, cream); }
  const tail: V3[] = Array.from({ length: 9 }, (_, i) => { const a = 3.4 - i * 0.26; return [Math.cos(a) * 2.25, 0.36, Math.sin(a) * 2.25]; }); tube(k, tail, (t) => (t > 0.98 ? 0.1 : 0.34), 7, (i) => (i > 5 ? cream : i % 2 ? dark : fur));
  const m = k.whole(); m.position.set(x, up, z); m.rotation.y = -turn; m.matrixAutoUpdate = true; y.extra.push(m); y.moving.push((time) => { const b = Math.sin(time * 1.1); m.scale.set(1 + b * 0.012, 1 + b * 0.05, 1 + b * 0.012); });
}

// ---------------------------------------------------------------- the place

function* build(y: Yard, high: (x: number, z: number) => number): Steps {
  const { kit: k, rnd, main, t } = y, c = paper().cells, P = paper().sponsors, B = S(), way = t.paths[1]; k.thinShadow = true;
  const look = { ...LOOKS.day, ...LOOK }, clay = rgb("#d8ac6c"), grass = rgb("#748c34"), rock = rgb("#cfae78"), beach = rgb("#f6e3b6");
  const color = (x: number, h: number, z: number, steep: number): RGB => { const a = Math.min(1, Math.max(0, steep - 0.08) * 2.4), g = ease(-0.2, 0.7, Math.sin(x * 0.031 + 1) * Math.sin(z * 0.027) + 0.25) * 0.85, b = 1 - ease(4, 18, shore(x, z)); return [0, 1, 2].map((i) => { const v = clay[i] + (grass[i] - clay[i]) * g, w = v + (rock[i] - v) * a; return w + (beach[i] - w) * b; }) as unknown as RGB; };
  const XS = lines(-666, 45, 9, 420), ZS = lines(-486, 297, 9, 380), green = new Leaves(); dress(k, y.light);
  yield; const hill = yield* landOf({ xs: XS, zs: ZS, high, color, style: 1, light: y.light }); terraces(hill, LOW + 0.6); y.extra.push(...hill);
  // Clear and shallow for a long way out from the beach.
  const deep = software ? (x: number, z: number) => 5 - 5.6 * ease(0, 8, shore(x, z)) : (x: number, z: number) => { const d = shore(x, z); return d > 2 ? -0.6 : Math.min(6, 0.5 + Math.max(0, 2 - d) * 0.035); };
  yield; y.extra.push(azure(finer(water(-1150, -900, 850, 900, LOW, look, deep, { shallow: "#3fe0c4", deep: software ? "#0f6fb8" : "#0a86cc", foam: "#ffffff", depth: 4.5, waves: 0.8, parts: software ? 40 : 72 }), [-120, 0], deep)), skyline("hills", look, { near: 900, far: 1150, high: software ? 70 : 105, foot: -20, layers: software ? 2 : 3, color: software ? "#7fb0d0" : "#79aede", seed: 9 }));

  // Houses: nothing stands on a road or in another house.
  const all: [number, number, number][] = []; const fits = (x: number, z: number, turn: number, w: number, d: number, room = 0.9) => {
    const r = Math.hypot(w, d) * 0.43; if (shore(x, z) < r + 1 || all.some(([a, b, q]) => (a - x) ** 2 + (b - z) ** 2 < (q + r) ** 2)) return false; const C = Math.cos(turn), I = Math.sin(turn);
    for (const [a, b] of [[0, 0], [-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2], [0, d / 2]]) if (y.free(x + a * C - b * I, z + a * I + b * C) < room) return false; all.push([x, z, r]); return true; };
  const keep = (x: number, z: number, r: number) => { all.push([x, z, r]); };
  const by = (s: number, side: number, off: number, p: Path = main) => { const w = y.at(s, side * (y.wall(s, side, p) + off), 0, p); return { ...w, face: w.turn + (side > 0 ? Math.PI : 0) }; };

  // The square on top: a fountain, and a church with a tower that you can see from the start.
  yield; plaza(y, high, keep, green);

  // The stands. They have a good view, and nobody uses it.
  for (const [s, side, long, rows, board] of [[-46, -1, 48, 6, B.siesta], [40, -1, 36, 6, B.shh], [905, 1, 36, 6, B.bed]] as const) { yield; y.stand(s, side, long, { rows, roof: "#fff8ec", seats: [BLUE, "#fff8ec", LEMON], color: "#e9dcc4", full: 0, board }); dozing(y, s, side, long, rows); for (let e = -1; e <= 1; e++) { const w = by(s + e * long * 0.33, side, 5.5); keep(w.x, w.z, 8); } }

  // The cat has a roof of its own, right outside the corner on the second roof.
  yield; { const w = by(1366, 1, 6.6); w.y += 1.5; k.put(w.x, w.y - 0.5, w.z, w.turn); k.box(0, -12, 0, 14, 12, 12, { color: WHITE[1] }, { top: { color: "#efdcc0" } }); k.box(0, 0, 0.4, 11.4, 0.35, 11, { color: CLAY }); cat(y, w.x, w.y - 0.15, w.z, w.turn - 2.2, 2.3); keep(w.x, w.z, 8.5); y.sign(1300, 1, B.cat, { w: 5, up: 1.7, off: 1, pole: BLUE }); }

  // Room for Dave, the van, the grannies and the fish stalls, which come after the houses.
  for (const [s, side, off, r] of [[212, -1, 2.4, 4], [372, -1, 6.6, 9], [1560.4, -1, 1.7, 7], [1905, 1, 4.4, 5], [1915, 1, 4.4, 5], [1952, 1, 4.4, 5], [1964, 1, 4.4, 5], [1978, 1, 4.4, 5]] as const) { const w = by(s, side, off); keep(w.x, w.z, r); }

  for (const [x, z, size] of MILLS) keep(x, z, 5 * size); if (!software) for (const [s, side, r] of DOMES) { const q = by(s, side, r + 1.3); keep(q.x, q.z, r * 1.15); }

  // Rows along the road. Beside the roofs they are not higher than the road, so that you look over all of them.
  for (let s = 0, row = 0; s < main.length; s += 6, row++) for (const side of [-1, 1]) {
    if (!(row & 3)) yield; const roof = s > 1048 && s < 1530, steps = s > 255 && s < 700, w = 7 + rnd() * 4, d = 6.5 + rnd() * 3, quay = s > 2090 || s < 130; if (s > 740 && s < 1040 && side < 0) continue; if (s > 1420 && s < 1532 && side > 0) continue;
    // The open side above looks at the bay, and whoever falls there does not end up in a house. The steps are for the lemon trees, with only a few houses.
    if (steps && rnd() < 0.72) continue;
    const q = by(s, side, d / 2 + (quay ? 11 : roof ? 1.6 : s > 1540 && s < 1900 ? 1.3 : 3)); if (!fits(q.x, q.z, q.face, w, d)) continue; const base = high(q.x, q.z), h = roof ? Math.max(3.5, q.y - base - 0.6 - rnd() * 2.6) : 6.2 + rnd() * 4; house(k, rnd, q.x, base, q.z, q.face, { w, d, h, near: !roof || rnd() < 0.3, green, below: roof });
    // Second and third row: only blocks.
    for (let n = 1; n < 3; n++) { const D = 7 + rnd() * 3, W = 7 + rnd() * 4, e = by(s + rnd() * 4, side, d + 6 + n * 10 + (quay ? 11 : 0)); if (fits(e.x, e.z, e.face, W, D, 3)) { const g = high(e.x, e.z); house(k, rnd, e.x, g, e.z, e.face, { w: W, d: D, h: roof ? Math.max(3.5, Math.min(q.y - g - 1, 6 + rnd() * 3)) : 5.5 + rnd() * 4.5, near: false }); } }
  }
  // The village climbs the hill behind the bay in rows, all with their windows to the sun, up to the monastery on its top.
  { const x = -118, z = -548, h = high(x, z); keep(x, z, 30); k.put(x, h, z); k.box(-8, -22, 6, 62, 30, 44, { color: "#e8cfa4" }); church(k, x, h + 8, z, -0.12, 2); }
  for (let row = 0; row < (software ? 7 : 15); row++) { yield; for (let x = -290 + rnd() * 6; x < 4; ) { const w = 7 + rnd() * 5, d = 7 + rnd() * 3, z = -322 - row * (software ? 26 : 14.5) - rnd() * 5, turn = (rnd() - 0.5) * 0.3; if (rnd() < 0.86 && fits(x + w / 2, z, turn, w, d, 3)) house(k, rnd, x + w / 2, high(x + w / 2, z), z, turn, { w, d, h: 5.5 + rnd() * 6, near: false, sink: 7, tall: true }); x += w * (software ? 2.9 : 1) + 0.6 + (rnd() < 0.2 ? 6 : 0); } }
  // And the rest of the hill, thinner towards its top.
  for (let i = 0, n = software ? 205 : 430; i < n; i++) { if (!(i & 15)) yield; const x = -690 + rnd() * 700, z = -640 + rnd() * 660, w = 7 + rnd() * 5, d = 7 + rnd() * 4; if (Math.sin(x * 0.02) * Math.sin(z * 0.023 + 1) < -0.45 || (z > -46 && x > -345 && x < -205) || !fits(x, z, 0, w, d, 9)) continue; const g = high(x, z); house(k, rnd, x, g, z, (rnd() - 0.5) * 0.5, { w, d, h: 5 + rnd() * 5, near: false, sink: 6 }); }

  yield; roofs(y); yield; terrace(y, high, green); yield; quay(y, high); yield; street(y, high);

  // Lemon trees up the steps, with somebody in a hammock here and there.
  const trees: [number, number, number][] = []; for (let i = 0; i < (software ? 130 : 230); i++) { if (!(i & 15)) yield; const s = 230 + rnd() * 480, side = rnd() < 0.5 ? -1 : 1, q = by(s, side, 2.4 + rnd() ** 1.6 * 30); if (y.free(q.x, q.z) < 2.2 || shore(q.x, q.z) < 6 || all.some(([a, b, r]) => (a - q.x) ** 2 + (b - q.z) ** 2 < (r + 1.6) ** 2)) continue; keep(q.x, q.z, 1.5); const h = high(q.x, q.z); lemonTree(k, rnd, green, q.x, h, q.z); trees.push([q.x, h, q.z]); }
  yield; for (let i = 0, n = 0; i < trees.length && n < 9; i++) for (let j = i + 1; j < trees.length; j++) { const [a, h, b] = trees[i], [d, g, e] = trees[j], l = Math.hypot(a - d, b - e); if (l < 4 || l > 6.5 || Math.abs(h - g) > 1 || y.free((a + d) / 2, (b + e) / 2) > 12) continue; n++; const turn = Math.atan2(e - b, d - a); k.put((a + d) / 2, (h + g) / 2, (b + e) / 2, turn); k.beam([-l / 2, 1.9, 0], [-1.2, 1.05, 0], 0.07, { color: "#fff8ec" }); k.beam([l / 2, 1.9, 0], [1.2, 1.05, 0], 0.07, { color: "#fff8ec" }); k.box(0, 0.85, 0, 2.6, 0.2, 0.9, { color: n % 2 ? CLAY : "#19b9c4" }, { under: true }); sleeper(k, (a + d) / 2, (h + g) / 2 + 0.95, (b + e) / 2, turn, CLOTHES[n % 8]); break; }

  // Signs, and the arches that say what comes.
  yield; y.arch(176, B.siesta, { high: 7.4, color: BLUE, glow: 0.3 }); y.arch(1020, B.roofs, { high: 7.2, color: BLUE, glow: 0.3 }); y.arch(2010, P[10], { high: 7.2, color: BLUE, glow: 0.3 });
  for (const [s, side, cell, w] of [[268, 1, B.life, 6], [415, -1, B.hoot, 6], [560, 1, P[2], 7], [700, 1, B.shh, 5], [800, 1, P[5], 7], [830, 1, B.bed, 6.4], [1200, 1, B.shh, 4.4], [1440, -1, B.whose, 6.4], [1580, -1, B.hoot, 5], [1930, 1, B.fresh, 6], [2075, 1, B.back, 5.4], [96, 1, B.hoot, 6.4]] as const) y.sign(s, side, cell, { w, up: 1.7, off: 1.2, pole: BLUE, glow: 0.25 });
  for (const [s, side] of [[636, 1], [1622, -1], [1880, 1]] as const) y.brake(s, side); y.way(1, B.line, { color: PINK, high: 5.4, glow: 0.7 });

  // The start arch has a clock. It says why it is so quiet.
  yield; { const q = y.at(13, 0); k.put(q.x, q.y, q.z, q.turn); k.box(-0.2, 12, 0, 0.7, 3, 7.6, { color: BLUE, foot: 1 }); k.quad([-0.58, 12.25, -3.4], [-0.58, 12.25, 3.4], [-0.58, 14.7, 3.4], [-0.58, 14.7, -3.4], { color: "#ffffff", cell: B.clock, glow: 0.8 }); }
  // Dave sleeps through his stop.
  yield; { const s = 212, w = by(s, -1, 2.4); k.put(w.x, w.y, w.z, w.turn); k.box(0, -3, 0, 5.4, 3.4, 2.6, { color: "#efdcc0" }); dave(k, w.x, w.y + 0.4, w.z, w.face + Math.PI / 2, "sleep", 1.8); y.sign(s + 5, -1, c.bus, { w: 4.4, up: 2.5, off: 2.2, pole: BLUE }); }
  // A van that wanted to go through a street that is too small.
  yield; { const w = by(372, -1, 6.6), h = high(w.x, w.z); k.put(w.x, h, w.z, w.face); for (const e of [-1, 1]) k.box(e * 4.6, -3, -1, 6.4, 11, 8, { color: WHITE[e > 0 ? 0 : 3], foot: 0.8 }, { top: { color: BLUE } }); k.box(0, 0.5, -0.6, 2.8, 2.7, 6, { color: "#ffd84a" }); k.box(0, 0.5, 3, 2.7, 1.5, 1.5, { color: "#ffd84a" }); k.quad([-1.2, 2, 2.45], [1.2, 2, 2.45], [1.2, 3, 2.42], [-1.2, 3, 2.42], { color: "#24364a" }); for (const e of [-1, 1]) { k.ball(e * 0.95, 1.2, 3.75, 0.24, { color: "#ffffff" }, 1, 0); k.box(e * 1.1, 0, 2.6, 0.5, 0.9, 0.9, { color: "#22243a" }); } k.board(0, 4.6, 3.05, 5.4, 1.4, B.park, 0.2); }

  yield; line(y); yield; far(y); if (software) return; snores(y); y.extra.push(paving(y));

  // Cypresses and olive trees wherever there is room on the hill.
  const own = dice(97), built = taken(all.map(([a, b, q]) => [a, b, q * 0.8] as const)), free = (x: number, z: number, r: number) => shore(x, z) > 5 && !built.in(x, z, r) && y.free(x, z) > 3, floor = floorOf(XS, ZS, high);
  for (let i = 0; i < 430; i++) {
    if (!(i & 63)) yield; const s = own() * main.length, side = own() < 0.5 ? -1 : 1, q = by(s, side, 3 + own() ** 1.5 * 75); if (!free(q.x, q.z, 1.4)) continue; const h = floor(q.x, q.z), size = 0.8 + own() * 0.6; built.add(q.x, q.z, 1.2); k.put(q.x, h, q.z, own() * 6.3, size);
    if (own() < 0.4) green.ball(k, 0, 3, 0, 0.95, { color: "#1f4f34", sun: "#4f8a3a" }, 3.4, 0, 0.45); else { k.pole(0, -0.3, 0, 0.22, 1.5, { color: "#6a5038" }, 4, 0.12); green.ball(k, 0, 2.1, 0, 1.4, { color: "#56744a", sun: "#aabc72" }, 0.75, 0, 0.5); if (own() < 0.3) green.ball(k, 0.9, 1.7, 0.4, 0.9, { color: "#62805a", sun: "#bcc884" }, 0.8, 0, 0.55); }
  }
  // Cats on little walls, where you slow down.
  yield; for (const [s, side] of [[96, 1], [268, -1], [455, 1], [636, -1], [930, 1], [1622, 1], [1885, -1], [2080, -1]] as const) { const q = by(s, side, 1.1); if (y.blocks(q.x, q.z, q.y, main, 0.6)) continue; k.put(q.x, q.y, q.z, q.turn); k.soft = 0.2; k.box(0, -4, 0, 2.2, 5.35, 0.7, { color: "#fffaf2" }, { top: { color: "#f0dcbc" } }); k.soft = 0; kitten(k, q.x, q.y + 1.35, q.z, q.turn + own() * 0.8, ["#e8903a", "#3f4258", "#f4ead8", "#8a6a50"][Math.floor(own() * 4)]); }
  yield* green.bake(y, 3.8, [60, 135]);
  for (const [a, b, q] of all) built.add(a, b, q * 0.25);
  yield* verge(y, { floor, ok: (x, h, z) => h > LOW + 0.8 && shore(x, z) > 5 && !built.in(x, z), grass: 3.8, flowers: 2.2, far: 70, size: 4.5, look: { color: "#8c8634", tip: "#f0d474" }, colors: ["#e8432f", "#ffd84a", "#fff8ec", "#9a5ad0", "#ff7ab8"] });
  drift(y, ["#ff5cae", "#e83e8c", "#ff9ac8", "#fff0d8"], { many: 45, size: 0.11, fall: 0.6, along: 2 });
  y.extra.push(gulls([[60, 16, 200], [48, 13, 20], [-200, 24, 110], [-300, 40, 122], [-420, 40, -180], [-150, 30, -120]]));
}

/** A church with a blue dome, and a tower that stands apart. */
function church(k: Kit, x: number, h: number, z: number, turn: number, size: number): void {
  const white: Paint = { color: "#fffaf2" }, blue: Paint = { color: BLUE }; k.put(x, h, z, turn, size); k.soft = 0.3;
    k.box(0, -4, 0, 20, 14, 11, white); for (const e of [-1, 1]) { k.box(e * 6.5, -4, 6.4, 5, 17, 5, white); k.round(e * 6.5, 13, 6.4, [[2.4, 0], [2.2, 1.3], [1.3, 2.3], [0, 2.7]], 10, blue); } k.round(0, 10, -0.6, [[5.4, 0], [5.4, 2.2]], 16, white); k.round(0, 12.2, -0.6, [[5.8, 0], [5.4, 2.4], [3.9, 4.5], [1.7, 5.7], [0, 6]], 16, blue); k.pole(0, 18.1, -0.6, 0.16, 1.4, { color: LEMON }, 5); k.ball(0, 19.7, -0.6, 0.5, { color: LEMON }, 1, 0);
    k.quad([-1.7, 0, 5.56], [1.7, 0, 5.56], [1.7, 4.2, 5.56], [-1.7, 4.2, 5.56], { color: DOOR }); k.round(0, 7, 5.6, [[0, -1.3], [1.3, 0], [0, 1.3]], 4, { color: "#19b9c4" });
    if (!software) { arch(k, 0, 4.2, 5.56, 1.7, { color: DOOR }, 8); for (const a of [-6, -3.4, 3.4, 6]) { k.quad([a - 0.6, 3, 5.57], [a + 0.6, 3, 5.57], [a + 0.6, 5.6, 5.57], [a - 0.6, 5.6, 5.57], { color: BLUE }); arch(k, a, 5.6, 5.57, 0.6, { color: BLUE }); } }
    // The tower stands apart.
    k.box(-15, -4, 1, 6.4, 27, 6.4, white); for (const [w, h2, d, u] of [[7.2, 0.7, 7.2, 14], [7.2, 0.7, 7.2, 23]]) k.box(-15, u, 1, w, h2, d, { color: "#efdcc0" }); for (const a of [-2.5, 2.5]) for (const b of [-2.5, 2.5]) k.box(-15 + a, 23.7, 1 + b, 1.2, 6, 1.2, white); k.box(-15, 29.7, 1, 7, 1, 7, white); k.round(-15, 30.7, 1, [[3.4, 0], [3.1, 1.6], [2, 2.9], [0, 3.6]], 12, blue); k.ball(-15, 34.8, 1, 0.5, { color: LEMON }, 1, 0); k.round(-15, 25.2, 1, [[1.7, 0], [1.2, 0.7], [1, 2.2], [0, 2.8]], 10, { color: "#d8a03a" });
    for (const [px, pz, turn] of [[-15, 4.24, 0], [-15, -2.24, Math.PI]] as const) { const C = Math.cos(turn), f = (a: number, b: number): V3 => [px + a * C, b, pz]; k.quad(f(-2.2, 17), f(2.2, 17), f(2.2, 21.4), f(-2.2, 21.4), { color: "#1f3f7a" }); const e = 0.05 * C; k.quad([px - 0.18 * C, 19.1, pz + e], [px + 0.18 * C, 19.1, pz + e], [px + 0.18 * C, 21, pz + e], [px - 0.18 * C, 21, pz + e], { color: "#ffffff" }); k.quad([px - 0.1 * C, 19.1, pz + e], [px + 0.1 * C, 19.3, pz + e], [px + 1.1 * C, 20.3, pz + e], [px + 0.9 * C, 20.5, pz + e], { color: "#ffffff" }); }
  k.soft = 0;
}

/** The church square: slabs of shade, water, and a bell that nobody dares to ring. */
function plaza(y: Yard, high: (x: number, z: number) => number, keep: (x: number, z: number, r: number) => void, green: Leaves): void {
  const { kit: k, rnd } = y, white: Paint = { color: "#fffaf2" };
  { const x = -532, z = -372, h = high(x, z); keep(x, z, 11); k.put(x, h, z); k.round(0, -2, 0, [[8.4, 0], [8.4, 2.3], [8.1, 2.3]], 20, { color: "#efdcc0" }); k.round(0, 0.3, 0, [[6.4, 0], [6.4, 1], [5.8, 1], [5.8, 0.6]], 20, white); k.round(0, 0.9, 0, [[5.8, 0], [0, 0.02]], 20, { color: "#4fdccb", glow: 0.35 }); k.round(0, 0.6, 0, [[0.9, 0], [0.6, 2.4], [2.9, 3.1], [2.9, 3.4], [0.5, 3.4], [0.4, 5], [1.4, 5.4], [1.3, 5.6], [0, 5.7]], 12, white); for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.283, p = (r: number, u: number): V3 => [Math.cos(a) * r, u, Math.sin(a) * r]; k.beam(p(2.8, 3.9), p(3.9, 3.5), 0.16, { color: "#c8fff6", glow: 0.5 }); k.beam(p(3.9, 3.5), p(4.5, 1), 0.2, { color: "#c8fff6", glow: 0.5 }); } sleeper(k, x + 7.3, h + 0.4, z + 0.4, 1.57, "#ff9ac2", 1.3); sleeper(k, x - 7.3, h + 0.4, z - 1, 1.57, LEMON, 1.3); }
  { const x = -474, z = -362, h = high(x, z) - 0.2; keep(x, z, 17); church(k, x, h, z, Math.PI * 0.92, 1.25); } // the front looks at the road that comes up
  for (let i = 0; i < 16; i++) { const a = rnd() * 6.3, r = 13 + rnd() * 9, x = -530 + Math.cos(a) * r, z = -370 + Math.sin(a) * r; if (y.free(x, z) > 2) lemonTree(k, rnd, green, x, high(x, z), z, 1.1); }
}

/** The houses whose roofs are the road: walls with shutters below both edges, and what stands between them. */
function roofs(y: Yard): void {
  const { kit: k, rnd, t } = y;
  for (const [n, from, to] of ROOFS) {
    const p = t.paths[n], out = 0.55, tint = WHITE[Math.floor(rnd() * 3)]; sweep(k, p, from + 0.3, to - 0.3, 6, (s) => { const R = y.wall(s, 1, p) + out, L = y.wall(s, -1, p) + out; return [[R, -13], [R, -0.45], [-L, -0.45], [-L, -13]]; }, (i, j) => (j === 1 ? null : { color: (i >> 1) % 2 ? tint : "#fbeedb", foot: 0.7 }), false);
    for (const [s, e] of [[from + 0.3, -1], [to - 0.3, 1]] as const) { const q = y.at(s, 0, 0, p), R = y.wall(s, 1, p) + out, L = y.wall(s, -1, p) + out, up = -0.45; k.put(q.x, q.y, q.z, q.turn); const [a, b] = e > 0 ? [R, -L] : [-L, R]; k.quad([0, -13, a], [0, -13, b], [0, up, b], [0, up, a], { color: "#f3e2c8", foot: 0.7 }); for (let i = -2; i <= 2; i++) { const z = i * 2.6; if (z > R - 1 || z < -L + 1) continue; const o = e * 0.05, m = e * 0.6; k.quad([o, -4.2, z + m], [o, -4.2, z - m], [o, -2.6, z - m], [o, -2.6, z + m], { color: SHUT[(i + 5) % 5] }); } }
    for (let s = from + 5; s < to - 4; s += 5.5) for (const side of [-1, 1]) { const q = y.at(s, side * (y.wall(s, side, p) + out + 0.06), 0, p); if (y.blocks(q.x, q.z, q.y, p, 0.2)) continue; k.put(q.x, q.y, q.z, q.turn + (side > 0 ? 0 : Math.PI)); for (const u of [-3.6, -7]) k.quad([-0.65, u, 0], [0.65, u, 0], [0.65, u + 1.6, 0], [-0.65, u + 1.6, 0], { color: SHUT[Math.floor(rnd() * 5)] }); }
  }
  // Chimneys and water tanks at the edge, never on the side where a corner goes to.
  for (const [s, side] of [[1100, 1], [1124, -1], [1146, 1], [1222, -1], [1240, 1], [1296, -1], [1392, 1], [1424, 1], [1410, -1]] as const) { const q = y.at(s, side * (y.wall(s, side) + 1.9)); if (y.blocks(q.x, q.z, q.y, y.main, 1.4)) continue; k.put(q.x, q.y, q.z, q.turn); k.box(0, -9, 0, 1.7, 11.4, 1.7, { color: "#fffaf2" }); k.box(0, 2.4, 0, 2.1, 0.35, 2.1, { color: CLAY }); k.box(0, 2.75, 0, 0.8, 0.7, 0.8, { color: CLAY }, { tip: 0.6 }); }
  // The alley below the first leap has a donkey in it, and the one below the second leap a family that pulled its beds outside.
  { const q = y.at(1074.5, -4.5), h = q.y - 7.4; k.put(q.x, h, q.z, q.turn); k.box(0, -8, 4, 6, 8, 26, { color: "#ead7b4" }); donkey(k, q.x, h, q.z, q.turn + 1.4, 2); k.put(q.x, h, q.z, q.turn); }
  y.sign(1046, -1, S().donkey, { w: 5, up: 1.6, off: 1, pole: BLUE, glow: 0.25 });
  { const q = y.at(1274.5, 0), h = q.y - 5.6; k.put(q.x, h, q.z, q.turn); k.box(0, -8, 0, 8, 8, 24, { color: "#efdcc0" }); for (let i = -2; i <= 2; i++) { k.put(q.x, h, q.z, q.turn); k.box(0, 0, i * 3.4, 3.4, 0.6, 2, { color: "#ffffff" }, { top: { color: CLOTHES[i + 2] } }); const [a, b, c] = k.world(0, 0.6, i * 3.4); sleeper(k, a, b, c, q.turn, CLOTHES[(i + 5) % 8], 1.15); } }
}

/** What makes the roofs a place of their own: blue domes that rise beside the road, wooden frames with flowers over it, and mills on the cape that sleep too. */
function terrace(y: Yard, high: (x: number, z: number) => number, green: Leaves): void {
  const { kit: k } = y;
  for (const [x, z, size, turn] of MILLS) mill(k, x, high(x, z), z, size, turn);
  if (software) return; bellGate(y, 862); bellGate(y, 262);
  for (const [s, side, r, up] of DOMES) { const q = y.at(s, side * (y.wall(s, side) + r + 1.3)); if (y.blocks(q.x, q.z, q.y, y.main, r)) continue; bigDome(k, q.x, q.y + up, q.z, r, FLOORS + 5); }
  for (const [from, to] of [[1116, 1130], [1236, 1252], [1394, 1410], [1452, 1464]] as const) pergola(y, green, from, to);
}

/** The harbour front, on both sides of the main straight. */
function quay(y: Yard, high: (x: number, z: number) => number): void {
  const { kit: k, rnd } = y; for (let z = -150; z < 292; z += 13) { k.put(15.6, 0, z); k.box(0.2, -8, 0, 4, 7.7, 13, { color: "#dcc6a0", foot: 0.7 }, { top: { color: "#f3e2c4" } }); k.box(1.9, -0.32, 0, 0.7, 0.3, 13, { color: "#fff8ec" }); k.round(1.2, -0.3, 3, [[0.26, 0], [0.2, 0.5], [0.36, 0.62], [0, 0.8]], 6, { color: "#24364a" }); }
  const hulls = [BLUE, CLAY, LEMON, "#19b9c4", "#ffffff", "#e8435a", PINK], moored = software ? k : new Kit(y.light, true); for (let i = 0; i < 24; i++) { const z = 268 - i * 17.5 + rnd() * 3; if (z < -145) break; boat(moored, 23 + rnd() * 3, LOW + 0.25, z, (i % 3 ? 0 : Math.PI) + (rnd() - 0.5) * 0.3, hulls[i % 7], 1.15 + rnd() * 0.35); } if (moored !== k) y.extra.push(rocking(moored));
  for (let i = 0; i < 9; i++) boat(k, 48 + rnd() * 50, LOW + 0.25, 240 - i * 48 + rnd() * 20, rnd() * 6, hulls[(i * 3) % 7], 1.3);
  // Folded parasols and loungers in front of the houses. Whoever lies there has been there since the race before this one.
  for (let i = 0; i < 30; i++) { const s = 2098 + i * 9; if (Math.abs(((s - 2267 + 46) % 2267)) < 27 || Math.abs(s - 2267 - 40) < 22) continue; const w = y.at(s, -(y.wall(s, -1) + 4.2)), h = high(w.x, w.z); if (y.free(w.x, w.z) < 2.4) continue; k.put(w.x, h, w.z, w.turn); k.pole(0, 0, 0, 0.09, 3.4, { color: "#fff8ec" }, 5); k.round(0, 1.5, 0, [[0.1, 0], [0.42, 0.5], [0.24, 1.6], [0, 2]], 8, (_, j) => ({ color: j % 2 ? "#fff8ec" : [CLAY, BLUE, PINK][i % 3] })); k.box(2.6, 0.3, 0, 2.3, 0.2, 0.9, { color: "#fff8ec" }); for (const e of [-0.9, 0.9]) k.box(2.6 + e, 0, 0, 0.12, 0.3, 0.8, { color: "#c89a64" }); if (rnd() < 0.75) { const [a, b, c] = k.world(2.6, 0.45, 0); sleeper(k, a, b, c, w.turn, CLOTHES[i % 8]); } }
}

/** The street under the awnings, and the fish steps at its end. */
function street(y: Yard, high: (x: number, z: number) => number): void {
  const { kit: k, rnd } = y, tints = [CLAY, BLUE, LEMON, PINK, "#19b9c4"];
  for (let s = 1702, i = 0; s < 1886; s += 13, i++) { // stripes across the road, high enough to look below them
    const long = 6.4, a = y.at(s, 0), b = y.at(s + long, 0), R = y.wall(s, 1) + 1.1, L = y.wall(s, -1) + 1.1, n = 8, up = 9.2, pt = (q: typeof a, u: number, sag: number): V3 => { const lat = -L + (R + L) * u; return [q.x - Math.sin(q.turn) * lat - a.x, q.y + up - Math.sin(u * Math.PI) * sag - a.y, q.z + Math.cos(q.turn) * lat - a.z]; };
    k.put(a.x, a.y, a.z); for (let j = 0; j < n; j++) { const u = j / n, v = (j + 1) / n, q: Paint = { color: j % 2 ? "#fff8ec" : tints[i % 5], glow: 0.18 }, c0 = pt(a, u, 0.9), c1 = pt(a, v, 0.9), d1 = pt(b, v, 0.9), d0 = pt(b, u, 0.9); k.quad(c0, c1, d1, d0, q); k.quad(c1, c0, d0, d1, q); }
    for (const q of [a, b]) for (const lat of [-L, R]) { const x = q.x - Math.sin(q.turn) * lat, z = q.z + Math.cos(q.turn) * lat; k.put(x, q.y, z); k.pole(0, -4, 0, 0.13, up + 4.1, { color: "#fff8ec" }, 5); }
  }
  const S_ = S(); for (const [s, side, cell, a] of [[1905, 1, S_.fresh, CLAY], [1915, 1, paper().cells.fish, BLUE], [1952, 1, S_.fresh, BLUE], [1964, 1, S_.back, CLAY], [1978, 1, paper().cells.market, "#19b9c4"]] as const) { const w = y.at(s, side * (y.wall(s, side) + 4.4)); if (y.free(w.x, w.z) < 2 || shore(w.x, w.z) < 5) continue; stall(k, w.x, high(w.x, w.z) + 0.1, w.z, w.turn + Math.PI, a, "#fff3dc", cell, 6.5); }
  // Grannies where you land. They are the only ones awake, and they have seen better.
  for (let i = 0; i < 5; i++) { const s = 1556 + i * 2.2, w = y.at(s, -(y.wall(s, -1) + 1.7)); k.put(w.x, w.y, w.z, w.turn + 0.5); k.box(0, -5, 0, 2.4, 5.2, 2.6, { color: "#efdcc0" }); k.round(0, 0.2, 0, [[0.62, 0], [0.42, 1], [0.16, 1.5]], 8, { color: ["#5a3f7a", "#2f4f6f", "#7a3a4a"][i % 3] }); k.ball(0, 1.85, 0, 0.4, { color: "#f0c09a" }); k.ball(0.14, 2.14, 0, 0.36, { color: "#e9e6f0" }, 0.8); k.ball(0.3, 2.45, 0, 0.18, { color: "#e9e6f0" }, 1, 0); k.pole(-0.5, 0.8, 0.5, 0.05, 1.7, { color: "#c89a64" }, 4); k.quad([-0.56, 2.3, -0.4], [-0.56, 2.3, 1.4], [-0.56, 3.2, 1.4], [-0.56, 3.2, -0.4], { color: "#ffffff", cell: S_.ten, glow: 0.3 }); }

}

/** All lines with washing: three over the last leap, and one along both sides of the shortcut. */
function line(y: Yard): void {
  const { kit: k, rnd, t, main } = y, way = t.paths[1], out: Cloth[] = [], rope: Paint = { color: "#fff8ec" };
  const across = (s: number, top: number, things: [number, number, number, string, Cloth["kind"]][]) => {
    const q = y.at(s, 0), f: [number, number] = [Math.cos(q.turn), Math.sin(q.turn)], r: [number, number] = [-f[1], f[0]], E = 12.4; k.put(q.x, 0, q.z, q.turn); k.beam([0, top + 0.06, -E], [0, top + 0.06, E], 0.09, rope);
    for (const e of [-E, E]) { const [x, , z] = k.world(0, 0, e), g = y.ground(x, z) - 1; k.pole(0, g, e, 0.24, top + 0.7 - g, { color: BLUE }, 7, 0.16); k.ball(0, top + 0.8, e, 0.34, { color: LEMON }, 1, 0); }
    for (const [lat, w, h, color, kind] of things) { out.push({ at: [q.x + r[0] * (lat - w / 2), top, q.z + r[1] * (lat - w / 2)], dir: r, w, h, color, kind, way: f, give: 1 }); for (const e of [-0.4, 0.4]) k.box(0, top - 0.18, lat + e * w, 0.14, 0.42, 0.14, { color: LEMON }); }
  };
  // The big one hangs in the middle, and you go below it. The rest leaves the middle free, so that you see where you land.
  const n = spotHeight(y, 1500); across(1512, n + 10.6, [[0, 11, 5.2, "#fff3f6", 2], [-8.8, 4, 4.4, "#ff5f6d", 1], [8.8, 4, 4.4, "#ffd84a", 1]]); across(1521, n + 7.6, [[-9.4, 3.6, 4.4, "#19b9c4", 1], [-5.8, 2.8, 4, "#fff8ec", 0], [6, 3.4, 4, "#ff9ac2", 1], [9.6, 2.8, 4.6, "#1e88c9", 0]]); across(1530, n + 5, [[-9.6, 3, 4.2, "#ffd84a", 0], [-6.6, 2.4, 3.2, "#ff9f45", 1], [6.4, 2.6, 3.2, "#7ed07a", 1], [9.6, 3, 4.2, "#ff5f6d", 0]]);
  for (const side of [-1, 1]) for (let s = 62; s < way.length - 46; s += 11) {
    if (Math.abs(s + 5 - 120) < 11) continue; const a = y.at(s, side * (y.wall(s, side, way) + 1), 0, way), b = y.at(s + 11, side * (y.wall(s + 11, side, way) + 1), 0, way); if (y.blocks(a.x, a.z, a.y, way, 1.4) || y.blocks(b.x, b.z, b.y, way, 1.4)) continue;
    const l = Math.hypot(b.x - a.x, b.z - a.z), dir: [number, number] = [(b.x - a.x) / l, (b.z - a.z) / l], top = Math.min(a.y, b.y) + 4.3; for (const q of [a, b]) { k.put(q.x, q.y, q.z); k.pole(0, -2, 0, 0.12, top - q.y + 2.4, { color: BLUE }, 5); } k.put(0, 0, 0); k.put(a.x, 0, a.z); k.beam([0, top + 0.05, 0], [b.x - a.x, top + 0.05, b.z - a.z], 0.07, rope);
    for (let u = 0.7; u < l - 2.4; ) { const w = 1.9 + rnd() * 1.5, kind = rnd() < 0.45 ? 1 : 0; out.push({ at: [a.x + dir[0] * u, top, a.z + dir[1] * u], dir, w, h: 2.3 + rnd() * 1.1, color: CLOTHES[Math.floor(rnd() * 8)], kind, way: [-Math.sin(a.turn) * side, Math.cos(a.turn) * side], give: 0.35 }); u += w + 0.35; }
  }
  // Small ones between houses, over the lemon steps.
  for (const s of [300, 452, 742]) { const q = y.at(s, 0), r: [number, number] = [-Math.sin(q.turn), Math.cos(q.turn)], E = Math.max(y.wall(s, 1), y.wall(s, -1)) + 1.6, top = q.y + 10.5; k.put(q.x, 0, q.z, q.turn); k.beam([0, top + 0.05, -E], [0, top + 0.05, E], 0.07, rope); for (const e of [-E, E]) k.pole(0, q.y - 3, e, 0.16, 14, { color: BLUE }, 6); for (let u = -E + 1.4, i = 0; u < E - 2.6; u += 2.9, i++) out.push({ at: [q.x + r[0] * u, top, q.z + r[1] * u], dir: r, w: 2.3, h: 2.4, color: CLOTHES[(i * 3 + Math.floor(s)) % 8], kind: i % 3 ? 1 : 0, way: [Math.cos(q.turn), Math.sin(q.turn)], give: 0.3 }); }
  y.extra.push(washing(out));
}
const spotHeight = (y: Yard, s: number): number => y.at(s - 22, 0).y;

/** What lies in the sea: a lighthouse that sleeps too, and one enormous boat that is in no hurry. */
function far(y: Yard): void {
  const { kit: k } = y; { const x = -300, z = 122; k.put(x, LOW, z); k.round(0, -4, 0, [[21, 0], [17, 5], [12, 8], [0, 9]], 11, { color: "#d3b78e" }, { smooth: false }); for (let i = 0; i < 5; i++) k.round(0, 4 + i * 5, 0, [[4.4 - i * 0.36, 0], [4.04 - i * 0.36, 5]], 16, { color: i % 2 ? CLAY : "#fff8ec", foot: 0.92 }); k.round(0, 29, 0, [[3.6, 0], [3.6, 0.6], [2.1, 0.6], [2.1, 3.6]], 14, { color: "#ffe9a8", glow: 0.4 }); for (const e of [-0.8, 0.8]) for (const [a, b] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) k.beam([a * 2.16 + b * (e - 0.45), 31.2, b * 2.16 + a * (e - 0.45)], [a * 2.16 + b * (e + 0.45), 31.2, b * 2.16 + a * (e + 0.45)], 0.2, { color: "#17131f" });
    tube(k, [[0, 32.2, 0], [0, 34, 0], [0.4, 36.4, 0], [1.6, 38.4, 0], [3.4, 39, 0], [5, 37.8, 0], [5.8, 35.6, 0]], (q) => 2.9 * (1 - q) + 0.25, 12, (i) => ({ color: i % 2 ? "#ffffff" : BLUE, foot: 0.9 })); k.round(0, 32, 0, [[2.6, 0], [3.2, 0.3], [3.2, 0.9], [2.6, 1.2]], 14, { color: "#ffffff" }); k.ball(5.9, 34.9, 0, 1, { color: "#ffffff" }, 1, 1); k.box(0, 5, 5.2, 4, 3.4, 4, { color: "#fff8ec" }, { top: { color: BLUE } }); }
  const s = new Kit(y.light, true); boat(s, 0, 0, 0, 0, DOOR, 9); s.pole(0.5, 1, 0, 0.09, 12.5, { color: "#c89a64" }, 6, 0.05); s.beam([0.4, 1.9, 0], [-3.7, 2.1, 0], 0.12, { color: "#c89a64" }); const sail = (a: V3, b: V3, d: V3, color: string) => { s.tri(a, b, d, { color }); s.tri(b, a, d, { color }); };
  sail([0.35, 2.3, 0], [-3.5, 2.5, 0.5], [0.4, 12.6, 0], "#fffaf0"); sail([0.9, 2.2, 0], [4.2, 1.9, 0.3], [0.6, 11.6, 0], "#ffe6d0"); sail([0.37, 5.4, 0.02], [-2.35, 5.4, 0.42], [0.38, 7.2, 0.02], LEMON);
  const m = s.whole(false); m.frustumCulled = false; m.matrixAutoUpdate = true; y.extra.push(m); y.moving.push((time) => { m.position.set(170 + Math.sin(time * 0.012) * 70, LOW, -430 + Math.cos(time * 0.012) * 40); m.rotation.set(Math.sin(time * 0.35) * 0.03, 2.5 + Math.sin(time * 0.05) * 0.1, 0); });
}

/** A z here and there, that goes up, gets larger and is gone. */
function snores(y: Yard): void {
  const at: V3[] = []; for (const [s, side, off, up] of [[2230, -1, 4, 5], [2212, -1, 4, 5], [40, -1, 4, 5], [28, -1, 4, 5], [212, -1, 2.4, 3.6], [900, 1, 4, 5], [914, 1, 4, 5], [1366, 1, 6.6, 6.4], [1364, 1, 6, 5.8]] as const) { const w = y.at(s, side * (y.wall(s, side) + off)); for (let i = 0; i < 3; i++) at.push([w.x, w.y + up, w.z]); }
  const g = new THREE.BufferGeometry(), q = (a: number, b: number, c: number, d: number, e: number, f: number, h: number, i: number) => [a, b, 0, c, d, 0, e, f, 0, a, b, 0, e, f, 0, h, i, 0]; g.setAttribute("position", new THREE.Float32BufferAttribute([...q(-0.5, 0.3, 0.5, 0.3, 0.5, 0.52, -0.5, 0.52), ...q(-0.5, -0.52, 0.5, -0.52, 0.5, -0.3, -0.5, -0.3), ...q(-0.5, -0.3, -0.2, -0.3, 0.5, 0.3, 0.2, 0.3)], 3));
  const m = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ color: "#2f7fd0", side: THREE.DoubleSide }), at.length), o = new THREE.Object3D(), eye = new THREE.Vector3(); m.frustumCulled = false; m.onBeforeRender = (_r, _s, camera) => { eye.copy(camera.position); }; y.extra.push(m);
  y.moving.push((time) => { at.forEach(([x, h, z], i) => { const p = (time * 0.28 + i / 3 + (i % 5) * 0.07) % 1; o.position.set(x + Math.sin(p * 5 + i) * 0.7, h + p * 4.6, z + Math.cos(p * 4 + i) * 0.7); o.rotation.set(0, Math.atan2(eye.x - x, eye.z - z), Math.sin(time + i) * 0.25); o.scale.setScalar((0.35 + p * 1.1) * Math.min(1, (1 - p) * 5, p * 9 + 0.01)); o.updateMatrix(); m.setMatrixAt(i, o.matrix); }); m.instanceMatrix.needsUpdate = true; });
}

const LOOK = { from: [0.56, 0.72, 0.42] as [number, number, number], key: "#fff3d6", power: 3.3, sky: "#c4deff", ground: "#f4d4a8", fill: 1.55, haze: "#cfe9f7", hazeFrom: 300, hazeTo: 1350, top: "#1c74cf", mid: "#5db4ee", horizon: "#d2eefa", low: "#4aa8d8", clouds: 0.18 };

export const siesta: Site = {
  look: () => ({ mood: "day", light: { below: "none", look: LOOK }, air: 1, wet: 0, gate: { glow: 0.35, color: BLUE, lamp: "#fff3d6" }, fence: "#fff8ec", tyres: ["#fff8ec", BLUE], sea: { high: LOW },
    road: { style: 0, road: "#a08a76", kerb: [BLUE, "#fff8ec"], line: "#fffaf0", ground: { tarmac: "#d8b482", grass: "#848c3a", sand: "#dcb674", snow: "#dfe8f5" }, wall: { tall: 0.9, color: "#fff4e0", cap: BLUE, back: "#f3e2c8", boards: 0.25 }, deck: { color: "#f3e2c8", leg: "#efdcc0", every: 40 }, sign: paper().cells.turn } }),
  plan: (t) => { const high = remembered(shapeOf(t)); return { ground: high, build: (y) => build(y, high) }; },
};
