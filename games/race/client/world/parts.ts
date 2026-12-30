import * as THREE from "three";
import { software } from "../../../../core/client/device.ts";
import { Lamps } from "../../../../core/client/light.ts";
import { dice } from "../../../../core/client/nature.ts";
import { clock } from "../../../../core/client/shade.ts";
import type { RaceState } from "../../schema.ts";
import { along, heightAt, nearest, spot, type Path, type Track } from "../../track.ts";
import { Kit, Light, type Paint, type V3 } from "./kit.ts";
import { paper, type Cell } from "./paper.ts";
import { People } from "./people.ts";
import { onRoad, type Edge } from "./road.ts";

// What all three places use: lamps, stands with people, boards, arches, arrows on the road. A place puts them where it wants.

export interface Glow { x: number; y: number; z: number; color: string; size: number; power: number; /** Height of the floor below, for its reflection. */ floor: number; /** Below it is water: its reflection is long and broken, and you see it from far. */ sea?: boolean }

/** Fans sit together, in the colour of whoever they shout for. */
const TEAMS = ["#ff4d6d", "#ffd166", "#4cc9f0", "#6fe38c", "#ff9f1c", "#c77dff"];

export class Yard {
  readonly t: Track; readonly main: Path; readonly light = new Light(); readonly kit = new Kit(this.light); readonly people = new People(); readonly rnd: () => number;
  readonly glows: Glow[] = [];
  /** Where stands are, so that nothing else is built there. */ readonly taken: { x: number; z: number; r: number }[] = [];
  /** Things that move: called every frame with the time in seconds, and with the race for whoever wants to look at it. The first time there is none yet. */
  readonly moving: ((time: number, dt: number, race?: RaceState) => void)[] = [];
  /** Called every frame with the camera, for what is only drawn close to it. */
  readonly looking: ((camera: THREE.Camera) => void)[] = [];
  readonly extra: THREE.Object3D[] = [];
  readonly ground: (x: number, z: number, y?: number) => number;
  constructor(t: Track, seed: number, ground: (x: number, z: number, y?: number) => number) { this.t = t; this.main = t.paths[0]; this.rnd = dice(seed); this.ground = ground; }

  /** A place next to a road: metres along it, metres to the right, and up. `turn` looks along the road. */
  at(s: number, lat: number, up = 0, p = this.main): { x: number; y: number; z: number; turn: number } { const w = spot(p, s); return { x: w.x - Math.sin(w.a) * lat, y: heightAt(p, s, lat) + up, z: w.y + Math.cos(w.a) * lat, turn: w.a }; }
  /** Metres from the middle to the wall. */
  wall(s: number, side: number, p = this.main): number { const i = nearest(p, s); return p.half[i] + (side > 0 ? p.right[i] : p.left[i]); }
  /** Metres from here to the nearest wall of any road. Below 0 is on it. */
  free(x: number, z: number): number { let least = Infinity; for (const p of this.t.paths) for (let i = 0; i < p.n; i += 2) { const a = p.x[i] - x, b = p.y[i] - z, d = Math.sqrt(a * a + b * b) - p.half[i] - Math.max(p.left[i], p.right[i]); if (d < least) least = d; } return least; }

  /** Does this stand in the way of somebody on another road than `p`, for example where a shortcut leaves? */
  blocks(x: number, z: number, y: number, p: Path, room = 0.8): boolean { for (const q of this.t.paths) if (q !== p) for (let i = 0; i < q.n; i++) if (Math.abs(q.z[i] - y) < 5 && Math.hypot(q.x[i] - x, q.y[i] - z) < q.half[i] + Math.max(q.left[i], q.right[i]) + room) return true; return false; }

  /** A light that you see, and what it does to everything around it. */
  lamp(x: number, y: number, z: number, color: string, o: { size?: number; power?: number; reach?: number; bright?: number; floor?: number; sea?: boolean } = {}): void {
    this.light.add(x, y, z, color, o.power ?? 1.6, o.reach ?? 17); this.glows.push({ x, y, z, color, size: o.size ?? 1.5, power: o.bright ?? 0.8, floor: o.floor ?? this.ground(x, z), sea: o.sea });
  }
  /** A street lamp at the wall that leans over the road. */
  post(s: number, side: number, color: string, o: { high?: number; pole?: string; p?: Path; reach?: number; power?: number } = {}): void {
    const p = o.p ?? this.main, i = nearest(p, s); if (p.hole[i]) return;
    const high = o.high ?? 7.4, w = this.at(s, side * (this.wall(s, side, p) + 0.8), 0, p); if (this.blocks(w.x, w.z, w.y, p)) return; const k = this.kit, pole: Paint = { color: o.pole ?? "#2b3050" }, foot = Math.min(0, Math.max(-9, this.ground(w.x, w.z, w.y) - w.y));
    k.put(w.x, w.y, w.z, w.turn); k.pole(0, foot, 0, 0.13, high - foot - 0.7, pole, 6, 0.08); k.beam([0, high - 0.75, 0], [0, high, -side * 1.3], 0.13, pole); k.beam([0, high, -side * 1.2], [0, high + 0.05, -side * 3.1], 0.12, pole);
    k.box(0, high - 0.1, -side * 3, 0.42, 0.14, 1.1, { color: "#20243c", foot: 1 }); k.quad([-0.17, high - 0.11, -side * 3 - 0.45], [0.17, high - 0.11, -side * 3 - 0.45], [0.17, high - 0.11, -side * 3 + 0.45], [-0.17, high - 0.11, -side * 3 + 0.45], { color, glow: 3.4 });
    const [x, y, z] = k.world(0, high - 0.35, -side * 3); this.lamp(x, y, z, color, { reach: o.reach ?? 19, power: o.power ?? 2, size: 1.35, bright: 0.62, floor: w.y });
  }
  /** Rows of seats with people, a roof and lamps. It stands with its front towards the road. */
  stand(s: number, side: number, long: number, o: { rows?: number; off?: number; roof?: string; seats?: string[]; color?: string; full?: number; lamp?: string; p?: Path; board?: Cell } = {}): void {
    const p = o.p ?? this.main, rows = o.rows ?? 6, w = this.at(s, side * (this.wall(s, side, p) + (o.off ?? 2.4)), 0, p), k = this.kit, base = Math.min(w.y - 0.3, this.ground(w.x, w.z, w.y)) - w.y, seats = o.seats ?? ["#ff4f86", "#ffc93d", "#45c8ff"], n = Math.max(1, Math.round(long / 12)), each = long / n, frame: Paint = { color: o.color ?? "#3a4170" };
    for (let q = 0; q < n; q++) {
      // Always built looking at -z, so that one side of the road is only turned round.
      const u = (q - (n - 1) / 2) * each, turn = w.turn + (side > 0 ? 0 : Math.PI), way = side > 0 ? 1 : -1, x = w.x + Math.cos(w.turn) * u, z = w.z + Math.sin(w.turn) * u; k.put(x, w.y, z, turn); this.taken.push({ x: x + Math.sin(w.turn) * -way * rows * 0.5, z: z + Math.cos(w.turn) * way * rows * 0.5, r: Math.max(each, rows) * 0.55 });
      const W = each - 0.12, low = 1.15, team = TEAMS[(q + Math.floor(Math.abs(s) / 60)) % TEAMS.length], ends = [q === 0 ? 1.25 : 0.35, q === n - 1 ? 1.25 : 0.35]; k.box(0, base, 0.1, W, low + 0.5 - base, 0.3, frame, { top: { color: "#dfe4ff" } });
      for (let r = 0; r < rows; r++) {
        const y = low + r * 0.62, d = r * 0.95 + 0.25; k.quad([W / 2, y, d + 0.95], [-W / 2, y, d + 0.95], [-W / 2, y, d], [W / 2, y, d], { color: "#565e92" }); k.quad([W / 2, y, d + 0.95], [-W / 2, y, d + 0.95], [-W / 2, y + 0.62, d + 0.95], [W / 2, y + 0.62, d + 0.95], { color: seats[(q + (r >> 1)) % seats.length], foot: 0.8 });
        // A rail in front of every row, so that you see people from the waist up and nobody hangs in the air.
        if (r) k.box(0, y, d + 0.04, W, 0.5, 0.08, { color: seats[(q + (r >> 1)) % seats.length], foot: 0.75 });
        for (let x = -W / 2 + ends[0]; x < W / 2 - ends[1]; x += 0.74) if (this.rnd() < (o.full ?? 0.82)) { const [a, b, e] = k.world(x + (this.rnd() - 0.5) * 0.14, y - 0.22, d + 0.5); this.people.add(a, b, e, 0.92 + this.rnd() * 0.2, { color: this.rnd() < 0.72 ? team : undefined, close: r < 2, flag: r > 0 && this.rnd() < 0.05 }); }
      }
      const top = low + rows * 0.62, deep = rows * 0.95 + 0.4; k.box(0, base, deep + 0.2, W, top + 3.4 - base, 0.3, frame); for (const e of [-1, 1]) { const X = (e * W) / 2, outer = e > 0 ? q === n - 1 : q === 0; if (!outer) continue; const wall = (x: number, way: number, c: Paint) => k.quad(...((way > 0 ? [[x, base, deep], [x, base, -0.05], [x, low + 0.9, -0.05], [x, top + 1.1, deep]] : [[x, base, -0.05], [x, base, deep], [x, top + 1.1, deep], [x, low + 0.9, -0.05]]) as [V3, V3, V3, V3]), c); wall(X, e, frame); wall(X - e * 0.14, -e, frame); k.quad(...((e > 0 ? [[X - 0.14, low + 0.9, -0.05], [X, low + 0.9, -0.05], [X, top + 1.1, deep], [X - 0.14, top + 1.1, deep]] : [[X, low + 0.9, -0.05], [X + 0.14, low + 0.9, -0.05], [X + 0.14, top + 1.1, deep], [X, top + 1.1, deep]]) as [V3, V3, V3, V3]), { color: "#dfe4ff" }); }
      // The roof hangs over it, with lamps below and a board on its edge.
      const h = top + 3.2; k.quad([W / 2 + 0.1, h + 0.5, deep + 0.4], [-W / 2 - 0.1, h + 0.5, deep + 0.4], [-W / 2 - 0.1, h + 1.1, -0.9], [W / 2 + 0.1, h + 1.1, -0.9], { color: o.roof ?? "#e8ecff" }); k.quad([-W / 2, h + 0.3, deep + 0.4], [W / 2, h + 0.3, deep + 0.4], [W / 2, h + 0.7, -0.9], [-W / 2, h + 0.7, -0.9], { color: "#8a92c0", foot: 0.8 });
      k.quad([W / 2, h + 0.35, -0.95], [-W / 2, h + 0.35, -0.95], [-W / 2, h + 1.35, -0.95], [W / 2, h + 1.35, -0.95], { color: "#ffffff", cell: o.board ?? paper().sponsors[(q * 3 + Math.floor(s / 40)) % 14], glow: 0.5 });
      for (const e of [-1, 1]) k.beam([e * W * 0.48, top, deep], [e * W * 0.48, h + 0.7, 0], 0.13, frame);
      const [lx, ly, lz] = k.world(0, h - 0.2, deep * 0.4); this.light.add(lx, ly, lz, o.lamp ?? "#ffd9a8", 1.5, 11); void way;
    }
  }
  /** A frame of beams over the road with a board on it. Returns the height of the board. */
  arch(s: number, cell: Cell, o: { high?: number; color?: string; glow?: number; tall?: number; both?: boolean; lamp?: string; p?: Path; wide?: number } = {}): void {
    const p = o.p ?? this.main, i = nearest(p, s), L = p.half[i] + p.left[i] + 0.9, R = p.half[i] + p.right[i] + 0.9, w = this.at(s, 0, 0, p), k = this.kit, high = o.high ?? 7, beam: Paint = { color: o.color ?? "#2a3058" }; k.put(w.x, w.y, w.z, w.turn);
    for (const z of [-L, R]) { const y = heightAt(p, s, z) - w.y - 0.6; for (const [a, b] of [[-0.45, -0.45], [0.45, -0.45], [-0.45, 0.45], [0.45, 0.45]]) k.beam([a, y, z + b], [a, high + 1.6, z + b], 0.14, beam); for (let h = y + 0.6; h < high + 1; h += 1.5) { k.beam([-0.45, h, z - 0.45], [-0.45, h + 1.5, z + 0.45], 0.08, beam); k.beam([0.45, h + 1.5, z - 0.45], [0.45, h, z + 0.45], 0.08, beam); } }
    for (const [a, h] of [[-0.45, 0], [0.45, 0], [-0.45, 1.6], [0.45, 1.6]]) k.beam([a, high + h, -L - 0.5], [a, high + h, R + 0.5], 0.14, beam);
    const tall = o.tall ?? 1.7, W = Math.min(o.wide ?? tall * 4, L + R - 1), mid = (R - L) / 2; for (const e of o.both === false ? [-1] : [-1, 1]) { const x = e * 0.56; k.quad(...((e < 0 ? [[x, high, mid - W / 2], [x, high, mid + W / 2], [x, high + tall, mid + W / 2], [x, high + tall, mid - W / 2]] : [[x, high, mid + W / 2], [x, high, mid - W / 2], [x, high + tall, mid - W / 2], [x, high + tall, mid + W / 2]]) as [V3, V3, V3, V3]), { color: "#ffffff", cell, glow: o.glow ?? 1.1 }); }
    if (o.lamp) for (const z of [-L * 0.5, R * 0.5]) { const [x, y, z2] = k.world(-0.7, high - 0.2, z); this.lamp(x, y, z2, o.lamp, { size: 1, reach: 15, power: 1.6, bright: 0.5, floor: w.y }); k.box(-0.7, high - 0.2, z, 0.3, 0.16, 0.8, { color: o.lamp, glow: 3, foot: 1 }); }
  }
  /** A board on two legs beside the road, that looks at who comes. */
  sign(s: number, side: number, cell: Cell, o: { w?: number; h?: number; up?: number; glow?: number; off?: number; p?: Path; turn?: number; pole?: string } = {}): void {
    const p = o.p ?? this.main, W = o.w ?? 4, edge = this.wall(s, side, p),
      // Far enough out that no part of the board hangs over the road.
      w = this.at(s, side * Math.max(edge + (o.off ?? 1.6), p.half[nearest(p, s)] + 0.65 + W / 2), 0, p), H = o.h ?? W / 4, up = o.up ?? 2, k = this.kit, foot = Math.min(0, Math.max(-9, this.ground(w.x, w.z, w.y) - w.y)); if (this.blocks(w.x, w.z, w.y, p, W * 0.4 + 0.5) || (W > 2 && this.taken.some((q) => Math.hypot(q.x - w.x, q.z - w.z) < q.r + W * 0.5 + 1))) return; k.put(w.x, w.y, w.z, w.turn + (o.turn ?? 0));
    for (const z of W > 2 ? [-W * 0.35, W * 0.35] : [0]) k.box(0.08, foot, z, 0.13, up + H - foot, 0.13, { color: o.pole ?? "#30365c" });
    k.box(0.02, up - 0.08, 0, 0.1, H + 0.16, W + 0.16, { color: "#1b2040", foot: 1 }); k.quad([-0.05, up, -W / 2], [-0.05, up, W / 2], [-0.05, up + H, W / 2], [-0.05, up + H, -W / 2], { color: "#ffffff", cell, glow: o.glow ?? 0.35 });
  }
  /** 150, 100, 50: how far it still is to a corner where you brake. */
  brake(s: number, side: number): void { const c = paper().cells; for (const m of [150, 100, 50] as const) { const at = s - m * 0.62; this.sign(at, side, c[String(m)], { w: 1.25, h: 1.25, up: 1.5, glow: 0.45, off: 0.7 }); } }

  /** The start of a shortcut: a sign above it and arrows beside it, so that you know it is there one corner before. */
  way(number: number, cell: Cell, o: { color?: string; high?: number; glow?: number; at?: number } = {}): void {
    const p = this.t.paths[number], k = this.kit, H = o.high ?? 5.2, m = this.main; let s = o.at ?? 46, half = 0;
    // As early as it can stand with both feet off the main road.
    const onMain = (lat: number) => { const q = this.at(s, lat, 0, p); let least = Infinity; for (let i = 0; i < m.n; i++) least = Math.min(least, Math.hypot(m.x[i] - q.x, m.y[i] - q.z) - m.half[i] - Math.max(m.left[i], m.right[i])); return least < 0.3; };
    for (; s < p.length / 2; s += 1) { half = p.half[nearest(p, s)] + 1.6; if (!onMain(half) && !onMain(-half)) break; }
    const w = this.at(s, 0, 0, p), c: Paint = { color: o.color ?? "#ffe14a", glow: 2.4, foot: 1 }; k.put(w.x, w.y, w.z, w.turn);
    for (const z of [-half, half]) { k.box(0, -0.5, z, 0.7, H + 2, 0.7, { color: "#22284a" }); k.box(-0.38, 0.4, z, 0.08, H + 0.4, 0.22, c); }
    k.box(0, H, 0, 0.6, 1.7, half * 2 + 0.7, { color: "#1b2040" }, { under: true }); k.quad([-0.33, H + 0.12, -half + 0.2], [-0.33, H + 0.12, half - 0.2], [-0.33, H + 1.58, half - 0.2], [-0.33, H + 1.58, -half + 0.2], { color: "#ffffff", cell, glow: o.glow ?? 1.2 }); const [x, y, z] = k.world(-1.5, H, 0); this.lamp(x, y, z, o.color ?? "#ffe14a", { reach: 20, power: 1.5, size: 2.4, bright: 0.35, floor: w.y });
    // And a board well before it, on the side where it leaves.
    const cut = this.t.cuts[number - 1], a = this.at(30, 0, 0, p), q = this.at(cut.from + 30, 0), side = -(a.x - q.x) * Math.sin(q.turn) + (a.z - q.z) * Math.cos(q.turn) > 0 ? 1 : -1; this.sign(cut.from - 48, side, cell, { w: 6.4, up: 1.7, off: 1.3, glow: 1.2 });
  }
  /** Tyres where a wall ends. */
  ends(list: readonly Edge[], colors: [string, string]): void { for (const e of list) { const p = this.t.paths[e.path], s = e.i * p.step, w = this.at(s, e.side * Math.max(this.wall(s, e.side, p) + 0.35, p.half[e.i] + 1.15), 0, p), k = this.kit; if (onRoad(this.t, e.path, w.x, w.z, w.y, 1.1)) continue; k.put(w.x, w.y, w.z); for (let i = 0; i < 4; i++) k.round(0, i * 0.34, 0, [[0.46, 0], [0.6, 0.09], [0.6, 0.25], [0.46, 0.34]], 9, { color: colors[i & 1], foot: 0.8 }); k.round(0, 1.36, 0, [[0.46, 0], [0, 0.02]], 9, { color: "#20243c" }); } }
}

// ---------------------------------------------------------------- on the road

const ARROW = `varying vec2 q; varying float w_; uniform float time; uniform vec3 color, dark;\n#include <fog_pars_fragment>\n`;
/** A strip that lies on the road and follows it, with arrows that run. For what pushes you and for Surge. */
export function lane(list: readonly { p: Path; from: number; to: number; lat: number; wide: number; /** From here on it counts, 0..1. */ strong?: number }[], color: string, dark: string, speed: number, long: number): THREE.Mesh {
  const at: number[] = [], uv: number[] = [], more: number[] = [], index: number[] = [];
  for (const l of list) {
    const n = Math.max(2, Math.round((l.to - l.from) / 1.5));
    for (let i = 0; i <= n; i++) { const s = l.from + ((l.to - l.from) * i) / n, w = spot(l.p, s); for (const e of [-1, 1]) { const lat = l.lat + (e * l.wide) / 2, k = at.length / 3; at.push(w.x - Math.sin(w.a) * lat, heightAt(l.p, s, lat) + 0.055, w.y + Math.cos(w.a) * lat); uv.push(s - l.from, e); more.push(l.strong === undefined ? 1 : i / n >= l.strong ? 1 : 0.35); if (i && e > 0) index.push(k - 3, k - 2, k - 1, k - 2, k, k - 1); } }
  }
  const g = new THREE.BufferGeometry(), f = (a: number[], w: number) => new THREE.Float32BufferAttribute(a, w); g.setAttribute("position", f(at, 3)); g.setAttribute("uv", f(uv, 2)); g.setAttribute("strong", f(more, 1)); g.setIndex(index); g.computeBoundingSphere();
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, fog: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, defines: { LONG: long.toFixed(2), SPEED: speed.toFixed(2) }, uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { color: { value: new THREE.Color(color) }, dark: { value: new THREE.Color(dark) } }]),
    vertexShader: "attribute float strong; varying vec2 q; varying float w_;\n#include <fog_pars_vertex>\nvoid main() { q = uv; w_ = strong; vec4 mvPosition = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * mvPosition;\n#include <fog_vertex>\n}",
    fragmentShader: `${ARROW}void main() { float a = (q.x + abs(q.y) * 1.25) / LONG - time * SPEED, e = fwidth(a), f = fract(a), arrow = smoothstep(.42 - e, .42 + e, f) * smoothstep(1. + e * .5, .97 - e, f), side = smoothstep(.88 - fwidth(q.y), .9, abs(q.y)); arrow = mix(arrow, .5, smoothstep(.3, .9, e)); float k = max(arrow * step(abs(q.y), .84), side);
      gl_FragColor = vec4(mix(dark, color * (1.5 + .5 * w_), k * (.35 + .65 * w_)), mix(.72, .96, k)); 
      #include <tonemapping_fragment>\n#include <colorspace_fragment>\n#include <fog_fragment>\n}` });
  m.uniforms.time = clock; const mesh = new THREE.Mesh(g, m); mesh.renderOrder = 2; mesh.matrixAutoUpdate = false; return mesh;
}
export function lanesOf(t: Track): THREE.Mesh[] {
  const pads = t.pads.map((p) => ({ p: t.paths[p.path], from: p.s - 3, to: p.s + 3, lat: p.side, wide: 4 })), main = t.paths[0], surges = t.surges.map((z) => ({ p: main, from: z.s - z.long / 2, to: z.s + z.long / 2, lat: z.lat * along(main, main.half, z.s), wide: 4.6, strong: 0.5 })), out: THREE.Mesh[] = [];
  if (pads.length) out.push(lane(pads, "#25e8ff", "#06263d", 2.2, 2)); if (surges.length) out.push(lane(surges, "#ff3df0", "#3a0640", 1.6, 3.2)); return out;
}

/** The glow around lamps, and long stripes of light below them on wet ground. */
export function glowsOf(list: readonly Glow[], wet: number): THREE.Object3D[] {
  const lamps = new Lamps(Math.max(1, list.length)); for (const g of list) lamps.add({ x: g.x, y: g.y, z: g.z, color: g.color, size: g.size, pool: 0.01, floor: -500, power: g.power });
  const out: THREE.Object3D[] = [lamps.obj]; lamps.obj.userData.free = () => lamps.dispose();
  if (!wet || software) return out;
  const g = new THREE.InstancedBufferGeometry(), a = new Float32Array(list.length * 4), c = new Float32Array(list.length * 4), k = new THREE.Color(); g.setAttribute("position", new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  list.forEach((l, i) => { a.set([l.x, l.y, l.z, l.floor], i * 4); k.set(l.color).multiplyScalar(l.sea ? l.power : l.power * wet); c.set([k.r, k.g, k.b, l.sea ? 1 : 0], i * 4); }); g.setAttribute("at", new THREE.InstancedBufferAttribute(a, 4)); g.setAttribute("tint", new THREE.InstancedBufferAttribute(c, 4)); g.instanceCount = list.length;
  // Where a mirror on the ground would show the lamp, drawn long towards you, as on a wet street.
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, blending: THREE.AdditiveBlending, uniforms: { time: clock },
    vertexShader: "attribute vec4 at; attribute vec4 tint; varying vec2 q, w_; varying vec3 c; varying float sea; void main() { sea = tint.w; float hc = max(.4, cameraPosition.y - at.w), hl = max(.3, at.y - at.w); vec2 d = at.xz - cameraPosition.xz; float far = length(d); vec2 f = d / max(far, .01), r = vec2(-f.y, f.x); float m = far * hc / (hc + hl), w = mix(.35, .5, sea) + far * mix(.012, .009, sea), l0 = m * mix(.72, .5, sea), l1 = m + (far - m) * mix(.5, .8, sea); vec2 p = cameraPosition.xz + f * mix(l0, l1, position.y) + r * position.x * w; q = vec2(position.x, position.y * 2. - 1.); w_ = p; c = tint.rgb * mix(smoothstep(130., 40., far), smoothstep(620., 260., far), sea) * smoothstep(4., 12., far); gl_Position = projectionMatrix * viewMatrix * vec4(p.x, at.w + mix(.05, .16, sea), p.y, 1.); }",
    fragmentShader: "uniform float time; varying vec2 q, w_; varying vec3 c; varying float sea; void main() { float k = pow(max(0., 1. - abs(q.x)), 2.2) * (1. - q.y * q.y); if (sea > .5) { float a = sin(w_.x * .9 + w_.y * 1.7 + time * 1.3) + sin(w_.y * 2.9 - w_.x * .6 - time * 1.9) + sin(w_.x * 2.3 + w_.y * .7 + time * .8), e = min(1., fwidth(w_.y) + fwidth(w_.x)); k *= mix(smoothstep(-.5, 1.3, a) * 1.9, .85, smoothstep(.25, 1., e)); } gl_FragColor = vec4(c * k * .5, 1.); }" });
  const s = new THREE.Mesh(g, m); s.frustumCulled = false; s.renderOrder = 2; s.matrixAutoUpdate = false; out.push(s); return out;
}
