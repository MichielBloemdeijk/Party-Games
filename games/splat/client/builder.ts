import * as THREE from "three";
import { software } from "../../../core/client/device.ts";
import { dice } from "../../../core/client/nature.ts";
import { WORLD, WORLD_AT, noiseUniform, patch } from "../../../core/client/shade.ts";
import { surface, type Surface, type SurfaceOptions } from "../../../core/client/surface.ts";
import { CRATE, type Field } from "../level.ts";
import { braceKey } from "../scenery.ts";
import { squareOf } from "../squares.ts";
import type { Solid } from "../solids.ts";
import type { LevelDef } from "../spec.ts";
import { Bits, FLOOR, NONE, corrugated, wedge, bevel, puck } from "./bits.ts";
import { paintable, type Paintwork } from "./paintwork.ts";
import { bark, leafStuff, log } from "./plants.ts";
import { cellOf, shapeOf, signs, type Sign } from "./signs.ts";

type V3 = [number, number, number];
const L = new THREE.Matrix4(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), ONE = new THREE.Vector3(1, 1, 1);
/** What things on a field can be made of. The colour comes from the shape itself. */
const MADE: Record<string, [Surface, Omit<SurfaceOptions, "color" | "vertexColors">]> = {
  paint: ["paint", { wear: 0.9, rough: 0.5 }], shiny: ["paint", { wear: 0.4, rough: 0.28 }], steel: ["metal", { size: 1.25, wear: 0.9, second: "#dcdce4", seam: "#7d7f8c" }], wood: ["wood", { second: "#c3ae9c", seam: "#54423a", size: 0.31, wear: 0.9 }],
  brick: ["bricks", { second: "#cdb8b0", seam: "#b9b0aa", size: 0.5, wear: 0.9 }], plaster: ["plaster", { second: "#cfc4b8", wear: 0.7, relief: 0.55 }], concrete: ["plaster", { second: "#d4d3d6", wear: 0.5, rough: 0.8, relief: 0.4 }], stone: ["bricks", { second: "#c9c6cf", seam: "#8d8a92", size: 0.72, wear: 1, relief: 1.6 }],
  tiles: ["tiles", { second: "#e6e0da", seam: "#9a948e", size: 2, wear: 0.9 }], tar: ["plaster", { second: "#eeeef4", wear: 0.25, rough: 0.82, relief: 0.35 }], fabric: ["fabric", { size: 0.05 }], ceiling: ["plaster", {}], bark: ["plaster", {}], log: ["plaster", {}], leaves: ["fabric", {}], grass: ["grass", { second: "#d2dc9e" }], dirt: ["dirt", { second: "#d9c9b8" }], cobble: ["tiles", { second: "#e2dcd6", seam: "#8f8579", size: 0.42, wear: 1, relief: 0.8 }],
};
export type Stuff = keyof typeof MADE;
const LIGHT = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, color: new THREE.Color(1.6, 1.6, 1.6) });
/** A ceiling gets the light that comes back from the floor. */
const bounced = <M extends THREE.Material>(m: M): M => { const e = m as unknown as THREE.MeshStandardMaterial; if (e.emissive) { e.emissive.set("#8a8272"); e.emissiveIntensity = 0.55; } return m; };
export const stuff = (name: Stuff): THREE.Material => paintable(name === "ceiling" ? bounced(surface("plaster", { color: "#ffffff", vertexColors: true })) : name === "bark" ? bark() : name === "log" ? log() : name === "leaves" ? leafStuff() : name === "tar" ? yard(surface(MADE.tar[0], { color: "#ffffff", vertexColors: true, ...MADE.tar[1] })) : surface(MADE[name][0], { color: "#ffffff", vertexColors: true, ...MADE[name][1] }));
/** The ground of a place where people work: pieces that were filled up again, cracks, marks of tyres and spots of oil. Big, quiet shapes: close by there is only a little grain. */
const yard = <M extends THREE.Material>(m: M): M => patch(m, {
  key: "yard", uniforms: { noise: noiseUniform }, head: "float yardWet;",
  color: `if (vUp.y > .5) { vec2 q = vAt.xz; vec4 n = texture2D(noise, q * .037), m = texture2D(noise, q * .17), k = texture2D(noise, q * 1.7); float near_ = 1. - smoothstep(.006, .03, length(fwidth(q))), g = 1.;
    g *= .86 + .28 * n.r; g *= .97 + .06 * m.g; g *= 1. + (k.b - .5) * .07 * near_;
    vec2 pz = vec2(5.3, 4.1), id = floor(q / pz), pf = (fract(q / pz) - .5) * pz - (vec2(rnd(id + 5.), rnd(id + 9.)) - .5) * 1.8; vec2 pb = abs(pf) - (.35 + .85 * vec2(rnd(id + 2.), rnd(id + 3.))); float pd = length(max(pb, 0.)) + min(max(pb.x, pb.y), 0.) + (m.b - .5) * .05, some = step(.58, rnd(id));
    g *= mix(1., rnd(id + 7.) > .4 ? .82 : 1.1, some * smoothstep(.02, -.02, pd)); g *= 1. - .34 * some * smoothstep(.045, .02, abs(pd));
    float crack = smoothstep(.011, .003, abs(m.r - .5 + (k.g - .5) * .035)) * smoothstep(.5, .6, n.g); g *= 1. - .45 * crack * (.35 + .65 * near_);
    for (int i = 0; i < 4; i++) { float f = float(i); vec2 c = vec2(sin(f * 2.4 + 1.) * 13., cos(f * 3.7) * 15.); float R = 9. + f * 2.7, l = length(q - c), a = atan(q.y - c.y, q.x - c.x); for (int j = 0; j < 2; j++) { float d = abs(l - R - float(j) * 1.35); g *= 1. - .2 * smoothstep(.13, .08, d) * smoothstep(.25, .8, sin(a * 1.5 + f * 2.)) * (.55 + .45 * m.g); } }
    vec2 oi = floor(q / 6.1), of_ = (fract(q / 6.1) - .5) * 6.1 - (vec2(rnd(oi + 3.), rnd(oi + 8.)) - .5) * 3.; float oil = step(.6, rnd(oi + 1.)) * smoothstep(.62, .3, length(of_) + (m.r - .5) * 1.3 + (k.r - .5) * .12); g *= 1. - .3 * oil; yardWet = oil;
    diffuseColor.rgb *= g; }`,
  rough: "roughnessFactor -= yardWet * .45;",
});

/** Turns the solids of a field into things that belong to a place. Everything stays within the shape that the rules know. */
export class Builder {
  readonly root = new THREE.Group();
  readonly rnd = dice(7);
  readonly f: Field; readonly l: LevelDef; readonly work: Paintwork;
  private bits = new Map<string, Bits>(); private marked: number[][] = [];
  constructor(f: Field, l: LevelDef, work: Paintwork) { this.f = f; this.l = l; this.work = work; }

  of(name: Stuff | "sign" | "glow" | "light"): Bits { let b = this.bits.get(name); if (!b) this.bits.set(name, (b = new Bits(this.work))); return b; }
  pick<T>(list: readonly T[]): T { return list[Math.floor(this.rnd() * list.length) % list.length]; }
  /** A colour a bit lighter, darker or more grey. */
  tone(c: string, light = 0, sat = 0, hue = 0): string { return `#${new THREE.Color(c).offsetHSL(hue, sat, light).getHexString()}`; }

  /** Puts a shape on a solid. `u` goes along its width and `v` along its depth, `y` is the height above the ground. */
  on(name: Stuff | "light", s: Solid, g: THREE.BufferGeometry, u: number, y: number, v: number, color: string, turn = 0, tx = 0, tz = 0, size: THREE.Vector3 = ONE): void {
    L.makeRotationY(-s.a).setPosition(s.x, 0, s.y);
    this.of(name).put(g, L.multiply(M.compose(A.set(u, y, v), Q.setFromEuler(E.set(tx, turn, tz, "YXZ")), size)), color, this.f.solids.indexOf(s));
  }
  box(name: Stuff, x: number, y: number, z: number, w: number, h: number, d: number, color: string, turn = 0, r = 0.04): void { this.of(name).add(bevel(w, h, d, r), x, y, z, color, NONE, turn); }
  can(name: Stuff, x: number, y: number, z: number, r: number, h: number, color: string, sides = 18, r2 = r): void { this.of(name).add(puck(r, h, 0.04, sides, r2), x, y, z, color); }

  /** Writing on a side of a solid: 0 is +u, 1 is +v, 2 is -u, 3 is -v. `x` and `y` are the middle, in metres from the middle of that side and from the ground. */
  sign(s: Solid, side: number, sign: Sign, x: number, y: number, high: number, color = "#ffffff", glow = false): void { this.wanted.push({ s, side: ((side % 4) + 4) % 4, sign, x, y, high, color, glow }); }
  private wanted: { s: Solid; side: number; sign: Sign; x: number; y: number; high: number; color: string; glow: boolean }[] = [];
  /** Writing first and dirt last, and nothing goes on a spot that is taken. What does not fit gets smaller or moves. */
  private hang(): void {
    const minor = (n: Sign) => (n === "leak" || n === "moss" || n === "stripes" ? 1 : 0), taken = new Map<string, number[][]>();
    for (const q of this.wanted.sort((a, b) => minor(a.sign) - minor(b.sign))) {
      const key = `${this.f.solids.indexOf(q.s)}/${q.side}`, list = taken.get(key) ?? [], all = q.side % 2 ? q.s.w : q.s.d, tall = q.s.z1 - q.s.z0, high = Math.min(q.high, tall * 0.96, (all * 0.94) / shapeOf(q.sign)), wide = high * shapeOf(q.sign), lim = Math.max(0, all / 2 - wide / 2 - 0.03), y = Math.max(q.s.z0 + high / 2, Math.min(q.s.z1 - high / 2, q.y));
      const spot = [q.x, q.x + wide * 1.1, q.x - wide * 1.1, lim, -lim].map((x) => Math.max(-lim, Math.min(lim, x))).find((x) => !list.some(([a, b, w, h]) => Math.abs(a - x) < (w + wide) / 2 + 0.04 && Math.abs(b - y) < (h + high) / 2 + 0.02));
      if (spot === undefined) continue;
      taken.set(key, [...list, [spot, y, wide, high]]); this.write(q.s, q.side, q.sign, spot, y, high, q.color, q.glow);
    }
    this.wanted = [];
  }
  private write(s: Solid, side: number, sign: Sign, x: number, y: number, high: number, color: string, glow: boolean): void {
    const wide = high * shapeOf(sign), a = s.a + (side * Math.PI) / 2, far = (side % 2 ? s.d : s.w) / 2 + 0.012, c = Math.cos(a), n = Math.sin(a);
    // Looking at this side, right is where the depth goes down.
    const right = A.set(n, 0, -c), at = B.set(s.x + c * far, y - high / 2, s.y + n * far).addScaledVector(right, x - wide / 2);
    this.of(glow ? "glow" : "sign").quad(at, right.clone().multiplyScalar(wide), new THREE.Vector3(0, high, 0), cellOf(sign), color, this.f.solids.indexOf(s));
  }
  /** Something on the ground of the field, or outside of it. */
  mark(sign: Sign, x: number, z: number, high: number, turn = 0, color = "#ffffff", y = 0.006): void {
    if (sign !== "stripes") { const r = high * 0.5; if (this.marked.some(([a, b, q]) => Math.hypot(a - x, b - z) < (q + r) * 0.95)) return; this.marked.push([x, z, r]); }
    const w = high * shapeOf(sign), r = new THREE.Vector3(Math.cos(turn), 0, -Math.sin(turn)), u = new THREE.Vector3(-Math.sin(turn), 0, -Math.cos(turn)), inside = Math.abs(x) < this.f.hx && Math.abs(z) < this.f.hy;
    this.of("sign").quad(C.set(x, y, z).addScaledVector(r, -w / 2).addScaledVector(u, -high / 2), r.multiplyScalar(w), u.multiplyScalar(high), cellOf(sign), color, inside ? FLOOR : NONE);
  }
  /** Writing that hangs somewhere: the middle, and which way it looks. */
  board(sign: Sign, x: number, y: number, z: number, high: number, turn: number, color = "#ffffff", glow = false): void {
    const w = high * shapeOf(sign), r = new THREE.Vector3(Math.cos(turn), 0, -Math.sin(turn));
    this.of(glow ? "glow" : "sign").quad(C.set(x, y - high / 2, z).addScaledVector(r, -w / 2), r.multiplyScalar(w), new THREE.Vector3(0, high, 0), cellOf(sign), color);
  }
  /** A flat piece of floor. */
  floor(name: Stuff, x0: number, z0: number, x1: number, z1: number, color: string, solid = NONE, y = 0): void {
    this.of(name).quad(A.set(x0, y, z1), B.set(x1 - x0, 0, 0).clone(), C.set(0, 0, z0 - z1).clone(), [0, 0, 1, 1], color, solid);
  }
  /** Floor all around the field, `out` metres further on every side: right, below, left and above. */
  ring(name: Stuff, out: number[], color: string, y = 0): void {
    const { hx, hy } = this.f, [e, s, w, n] = out;
    this.floor(name, -hx - w, -hy - n, hx + e, -hy, color, NONE, y); this.floor(name, -hx - w, hy, hx + e, hy + s, color, NONE, y); this.floor(name, -hx - w, -hy, -hx, hy, color, NONE, y); this.floor(name, hx, -hy, hx + e, hy, color, NONE, y);
  }
  /** Every piece of the edge of the field, about `step` long: the middle, which way it runs, how long it is, and the side (0 right, 1 below, 2 left, 3 above). */
  edge(step: number, go: (x: number, z: number, turn: number, long: number, side: number, i: number) => void, off = 0): void {
    const { hx, hy } = this.f;
    for (let side = 0; side < 4; side++) {
      const along = side % 2 === 1, half = (along ? hx : hy) + (along ? off : 0), n = Math.max(1, Math.round((half * 2) / step)), long = (half * 2) / n, at = (along ? hy : hx) + off, s = side < 2 ? 1 : -1;
      for (let i = 0; i < n; i++) { const p = -half + (i + 0.5) * long; go(along ? p : s * at, along ? s * at : p, along ? 0 : Math.PI / 2, long, side, i); }
    }
  }

  // ---------------------------------------------------------------- things that are used in more than one place

  /** A box of sheet metal with a frame and doors, as they go on ships. `u` and `v` are its middle on the solid, `y` its foot. */
  container(put: (name: Stuff, g: THREE.BufferGeometry, u: number, y: number, v: number, color: string, turn?: number) => void, u: number, v: number, y: number, w: number, h: number, d: number, color: string, plain = false): void {
    const dark = this.tone(color, -0.07), light = this.tone(color, 0.03), X = w / 2, Z = d / 2;
    if (!plain) for (const a of [-1, 1]) for (const b of [-1, 1]) put("paint", bevel(0.15, h, 0.15, 0.025), u + a * (X - 0.075), y + h / 2, v + b * (Z - 0.075), dark);
    for (const b of [-1, 1]) {
      if (!plain) for (const [k, t] of [[y + 0.07, 0.14], [y + h - 0.06, 0.12]]) { put("paint", bevel(w - 0.28, t, 0.1, 0.02), u, k, v + b * (Z - 0.05), dark); put("paint", bevel(0.1, t, d - 0.28, 0.02), u + b * (X - 0.05), k, v, dark); }
      put("paint", corrugated(w - 0.28, h - 0.2), u, y + h / 2, v + b * (Z - 0.02), color, b > 0 ? 0 : Math.PI);
      if (b < 0 || plain) put("paint", corrugated(d - 0.28, h - 0.2), u + b * (X - 0.02), y + h / 2, v, color, (b * Math.PI) / 2);
    }
    // The roof lies a bit lower than the frame around it: two faces at the same height flicker.
    put("paint", bevel(w - 0.06, 0.06, d - 0.06, 0.02), u, y + h - 0.045, v, light);
    if (plain) return;
    // The doors.
    for (const b of [-1, 1]) {
      const W = (d - 0.32) / 2;
      put("paint", bevel(0.05, h - 0.28, W - 0.03, 0.015), u + X - 0.07, y + h / 2, v + (b * W) / 2, light);
      for (const k of [0.25, 0.72]) { put("steel", puck(0.022, h - 0.2, 0.004, 6), u + X - 0.024, y + h / 2, v + b * W * k, "#c9ccd8"); put("steel", bevel(0.03, 0.05, 0.3, 0.008), u + X - 0.02, y + h * 0.42, v + b * W * k + 0.12, "#c9ccd8"); }
    }
  }
  /** The walls of a solid cut into pieces of at most `w` long, `d` deep and `h` high. */
  cut(s: Solid, w: number, d: number, h: number): { u: number; v: number; y: number; w: number; d: number; h: number }[] {
    const along = s.w >= s.d, W = along ? s.w : s.d, D = along ? s.d : s.w, n = Math.max(1, Math.round(W / w)), m = Math.max(1, Math.round(D / d)), out = [], high = s.z1 - s.z0;
    const k = Math.max(1, Math.round(high / h));
    for (let c = 0; c < k; c++) for (let a = 0; a < n; a++) for (let b = 0; b < m; b++) { const p = ((a + 0.5) / n - 0.5) * W, q = ((b + 0.5) / m - 0.5) * D; out.push({ u: along ? p : q, v: along ? q : p, y: s.z0 + (c * high) / k, w: along ? W / n : D / m, d: along ? D / m : W / n, h: high / k }); }
    return out;
  }
  readonly braces = new Map<number, { color: string; hide(gone: boolean): void }>();
  /** A wooden box with a frame and a slanted plank on each side. */
  crate(s: Solid, color: string, dark: string): void {
    const h = s.z1 - s.z0, w = s.w, t = CRATE.trim, cell = squareOf(this.f, s.x, s.y), wood = this.of("wood");
    this.on("wood", s, bevel(w - 0.08, h - 0.04, w - 0.08, 0.02), 0, h / 2, 0, color);
    for (const a of [-1, 1]) {
      for (const b of [-1, 1]) this.on("wood", s, bevel(t, h, t, 0.02), a * (w / 2 - t / 2), h / 2, b * (w / 2 - t / 2), dark);
      for (const y of [t / 2, h - t / 2]) { this.on("wood", s, bevel(w - t * 2, t, 0.09, 0.02), 0, y, a * (w / 2 - 0.045), dark); this.on("wood", s, bevel(0.09, t, w - t * 2, 0.02), a * (w / 2 - 0.045), y, 0, dark); }
      const long = Math.hypot(w - t * 2, h - t * 2), tilt = Math.atan2(h - t * 2, w - t * 2);
      const x = wood.removable(() => this.on("wood", s, bevel(0.06, t, long, 0.02), a * (w / 2 - 0.045), h / 2, 0, dark, 0, tilt));
      const y = wood.removable(() => this.on("wood", s, bevel(long, t, 0.06, 0.02), 0, h / 2, a * (w / 2 - 0.045), dark, 0, 0, tilt));
      this.braces.set(braceKey(cell, a > 0 ? 0 : 2), { color: dark, hide: x });
      this.braces.set(braceKey(cell, a > 0 ? 1 : 3), { color: dark, hide: y });
    }
  }
  /** A slope: a flat top on a body, with sides in another colour. */
  slope(s: Solid, top: Stuff, color: string, body: Stuff, side: string, trim: string): void {
    const hi = s.z1, t = 0.09, long = Math.hypot(s.w, hi - s.lo), tilt = Math.atan2(hi - s.lo, s.w);
    this.on(body, s, wedge(s.w, s.d - 0.16, Math.max(0, s.lo - t), hi - t), 0, 0, 0, side);
    this.on(top, s, bevel(long, t, s.d - 0.2, 0.012), Math.sin(tilt) * t / 2, (hi + s.lo) / 2 - (Math.cos(tilt) * t) / 2, 0, color, 0, 0, tilt);
    for (const b of [-1, 1]) this.on("paint", s, bevel(long, 0.16, 0.1, 0.02), Math.sin(tilt) * 0.08, (hi + s.lo) / 2 - Math.cos(tilt) * 0.08, b * (s.d / 2 - 0.05), trim, 0, 0, tilt);
  }
  /** Beams below a bridge. */
  deck(s: Solid, top: Stuff, color: string, beam: string, step = 0): void {
    const h = s.z1 - s.z0, along = s.w >= s.d, W = along ? s.w : s.d, D = along ? s.d : s.w, turn = along ? 0 : Math.PI / 2, at = (name: Stuff, g: THREE.BufferGeometry, p: number, y: number, q: number, c: string) => this.on(name, s, g, along ? p : q, y, along ? q : p, c, turn);
    if (step) { const n = Math.round(W / step); for (let i = 0; i < n; i++) at(top, bevel(W / n - 0.025, 0.1, D, 0.02), ((i + 0.5) / n - 0.5) * W, s.z1 - 0.05, 0, this.tone(color, (this.rnd() - 0.5) * 0.07)); }
    else at(top, bevel(W, 0.1, D - 0.16, 0.02), 0, s.z1 - 0.05, 0, color);
    for (const b of [-1, 1]) at("paint", bevel(W, h - (step ? 0.1 : 0.012), 0.12, 0.02), 0, s.z0 + (h - (step ? 0.1 : 0.012)) / 2, b * (D / 2 - 0.06 - (step ? 0.12 : 0)), beam);
    const n = Math.max(1, Math.round(W / 1.4)); for (let i = 0; i <= n; i++) at("paint", bevel(0.1, h - 0.14, D - 0.3, 0.02), (i / n - 0.5) * (W - 0.12), s.z0 + (h - 0.14) / 2, 0, beam);
  }
  /** Loose pieces of rope or cable that hang between points. */
  rope(a: V3, b: V3, sag: number, r: number, color: string, parts = 9, name: Stuff = "paint"): void {
    let last = a;
    for (let i = 1; i <= parts; i++) { const t = i / parts, p: V3 = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t]; this.of(name).pole(last, p, r, color, NONE, 5); last = p; }
  }

  done(): THREE.Group {
    this.hang();
    const S = signs();
    for (const [name, b] of this.bits) {
      if (b.empty) continue;
      const sign = name === "sign" || name === "glow", o = b.mesh(name === "sign" ? S.flat : name === "glow" ? S.glow : name === "light" ? LIGHT : stuff(name), !sign && name !== "light" && !software, name !== "glow");
      if (sign) o.renderOrder = 1;
      const g = o.geometry; o.userData.free = () => g.dispose();
      this.root.add(o);
    }
    this.bits.clear();
    return this.root;
  }
}
