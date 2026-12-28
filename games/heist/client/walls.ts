import * as THREE from "three";
import { software, solid } from "../../../core/client/device.ts";
import { noiseUniform, patch } from "../../../core/client/shade.ts";
import { CELL, type Place } from "../place.ts";
import type { LevelDef } from "../spec.ts";
import { SUNK, WALL, lit, place as light, sinks } from "./glow.ts";
import { GAP, PAPER, PATTERN, SAFE, type Theme } from "./rooms.ts";
import { sunkShadow } from "./shapes.ts";

/** Something that goes down when it stands between you and the camera: a straight piece of wall, a door or a cupboard. */
export interface Piece { cells: number[]; x0: number; x1: number; /** The side of the camera. */ y: number; low: number; /** Down or not, and how far. */ on: boolean; k: number; wall: boolean }
/** What the camera needs to see: a spot, how far to the south it has to be clear, and how wide. With `all` everything is gone. */
export interface Clear { x: number; y: number; far: number; wide: number; all: boolean }

/** Lets pieces go up and down, one clean step each. The result is a small picture with a square for every square of the place. */
export class Movers {
  readonly pieces: Piece[] = [];
  private data: Float32Array; private map: THREE.DataTexture; private place: Place; private high = 1;
  constructor(p: Place) {
    this.place = p; this.data = new Float32Array(p.w * p.h);
    this.map = new THREE.DataTexture(this.data, p.w, p.h, THREE.RedFormat, THREE.FloatType); this.map.needsUpdate = true;
    light.drops.value = this.map; light.dropScale.value.set(1 / p.w, 1 / p.h);
  }
  add(cells: number[], y: number, low: number, wall = false): void { const xs = cells.map((c) => c % this.place.w); this.pieces.push({ cells, x0: Math.min(...xs), x1: Math.max(...xs) + 1, y, low, on: false, k: 0, wall }); }
  /** `high`: how high walls are when you look at the whole building, 0 to 1. */
  step(dt: number, at: Clear | null, high: number): void {
    const p = this.place, r = at && !at.all ? p.rooms.find((o) => at.x > o.x - 0.5 && at.x < o.x + o.w + 0.5 && at.y > o.y - 0.4 && at.y < o.y + o.h + 0.4) : undefined;
    let moved = Math.abs(high - this.high) > 0.001; if (moved) this.high += (high - this.high) * Math.min(1, dt * 6);
    for (const q of this.pieces) {
      // The wall on the near side of the room you are in is always down. Nothing flickers when you walk along an edge.
      const more = q.on ? 0.5 : 0, dy = at ? q.y - at.y : 99, front = !!at && dy > -0.05 && dy < at.far * (q.wall ? 1 : 0.72) + more && q.x0 < at.x + at.wide + more && q.x1 > at.x - at.wide - more, own = q.wall && !!r && Math.abs(q.y - (r.y + r.h + 0.5)) < 0.6 && q.x0 < r.x + r.w - 0.1 && q.x1 > r.x + 0.1;
      q.on = !!at && (at.all || front || own);
      const to = q.on ? (at!.all ? 1.3 : 1) : 0, was = q.k; q.k += Math.max(-dt / 0.24, Math.min(dt / 0.2, to - q.k)); if (q.k !== was) moved = true;
    }
    if (!moved) return;
    const flat = (1 - this.high) * WALL;
    for (const q of this.pieces) { const k = Math.min(1, q.k), d = Math.max(flat, k * k * (3 - 2 * k) * q.low + Math.max(0, q.k - 1) * 2.4); for (const c of q.cells) this.data[c] = d; }
    for (let i = 0; i < this.data.length; i++) if (p.cells[i] === CELL.WALL && !this.mine.has(i)) this.data[i] = at?.all ? WALL + 0.3 : flat;
    this.map.needsUpdate = true;
  }
  /** Walls from the front to the back never stand in the way, so they only go down with all the others. */
  readonly mine = new Set<number>();
  free(): void { this.map.dispose(); }
}

/** The colour of the top of the walls, for each building. */
const TOP: Record<string, string> = { museum: "#d9cdb8", bank: "#cfd0d6", villa: "#d8b48c", hotel: "#e2cfae" };
/**
 * All walls in one draw call: thin, straight pieces from one corner to the next, with a light top that has a slanted edge.
 * `words` is a piece of the front that has the name of the building on it, so it has no windows and stays in one piece.
 */
export function walls(p: Place, themes: Theme[], level: LevelDef, building: string, windows: Set<number>, movers: Movers, words: { y: number; x0: number; x1: number } | null): { mesh: THREE.Mesh; free: () => void } {
  const at: number[] = [], up: number[] = [], kind: number[] = [], a: number[] = [], b: number[] = [], trim: number[] = [], own: number[] = [], index: number[] = [], c = new THREE.Color(), rgb = (v: string) => { c.set(v); return [c.r, c.g, c.b]; };
  const cell = (x: number, y: number) => (x < 0 || y < 0 || x >= p.w || y >= p.h ? -1 : p.cells[y * p.w + x]), wall = (x: number, y: number) => cell(x, y) === CELL.WALL, lies = (x: number, y: number) => wall(x, y) && (wall(x - 1, y) || wall(x + 1, y));
  const roomAt = (x: number, y: number) => p.rooms.findIndex((r) => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h);
  const outside: Theme = { ...SAFE, wall: building === "villa" ? PAPER.brick : PAPER.ashlar, wa: level.wallColor, wb: building === "villa" ? "#b8694a" : level.wallColor, trim: "#f3ead8" }, cap: Theme = { ...outside, wa: TOP[building] ?? "#d8cdbb" };
  if (building === "villa") outside.wa = "#a4553f";
  let mine: [number, number] = [0, 0];
  const face = (q: number[][], n: number[], k: number, t: Theme, flag = 0) => {
    const i = at.length / 3;
    q.forEach((v) => { at.push(...v); up.push(...n); kind.push(k, flag); a.push(...rgb(t.wa)); b.push(...rgb(t.wb)); trim.push(...rgb(t.trim)); own.push(...mine); });
    index.push(i, i + 1, i + 2, i, i + 2, i + 3);
  };
  /** A side of a wall, between two points on the ground, seen from the side of `n`. */
  const side = (x0: number, z0: number, x1: number, z1: number, n: [number, number], k: number, t: Theme, flag = 0, y0 = 0, y1 = WALL) => { const back = (x1 - x0) * n[1] - (z1 - z0) * n[0] < 0, [ax, az, bx, bz] = back ? [x1, z1, x0, z0] : [x0, z0, x1, z1]; face([[ax, y0, az], [bx, y0, bz], [bx, y1, bz], [ax, y1, az]], [n[0], 0, n[1]], k, t, flag); };
  /** The top: a slab that sticks out a bit, with a slanted edge that catches the light. */
  const top = (x0: number, z0: number, x1: number, z1: number) => {
    const o = 0.055, e = 0.05, y = WALL + 0.02, low = WALL - 0.09, X0 = x0 - o, X1 = x1 + o, Z0 = z0 - o, Z1 = z1 + o;
    face([[X0 + e, y, Z1 - e], [X1 - e, y, Z1 - e], [X1 - e, y, Z0 + e], [X0 + e, y, Z0 + e]], [0, 1, 0], 10, cap);
    for (const [ax, az, bx, bz, nx, nz] of [[X0, Z1, X1, Z1, 0, 1], [X1, Z0, X0, Z0, 0, -1], [X1, Z1, X1, Z0, 1, 0], [X0, Z0, X0, Z1, -1, 0]]) {
      const in_ = (x: number, z: number) => [Math.min(X1 - e, Math.max(X0 + e, x)), y, Math.min(Z1 - e, Math.max(Z0 + e, z))];
      face([[ax, low, az], [bx, low, bz], [bx, y - e, bz], [ax, y - e, az]], [nx, 0, nz], 10, cap); face([[ax, y - e, az], [bx, y - e, bz], in_(bx, bz), in_(ax, az)], [nx * 0.7, 0.7, nz * 0.7], 10, cap, 1);
    }
  };
  const paper = (r: number) => (r >= 0 ? themes[r] : outside);
  // From left to right. A piece ends at a door, at a corner, and where another wall starts.
  for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) {
    if (!lies(x, y) || lies(x - 1, y)) continue;
    let end = x; while (lies(end + 1, y)) end++;
    const cuts = [x + (cell(x - 1, y) >= CELL.FLOOR ? 0 : GAP)]; for (let i = x + 1; i < end; i++) if ((wall(i, y - 1) || wall(i, y + 1)) && !(words && words.y === y && i > words.x0 && i < words.x1)) cuts.push(i + 0.5); cuts.push(end + 1 - (cell(end + 1, y) >= CELL.FLOOR ? 0 : GAP));
    for (let n = 0; n + 1 < cuts.length; n++) {
      const x0 = cuts[n], x1 = cuts[n + 1], first = Math.floor(x0 + 0.51), last = Math.ceil(x1 - 0.51) - 1, cells: number[] = []; for (let i = first; i <= last; i++) { cells.push(y * p.w + i); movers.mine.add(y * p.w + i); }
      if (!cells.length) continue;
      mine = [first, y]; movers.add(cells, y + 0.5, WALL - SUNK, true);
      for (const [dy, z] of [[-1, y + GAP], [1, y + 1 - GAP]]) for (let i = Math.floor(x0); i < Math.ceil(x1); i++) {
        // Where a wall comes from the side, the two rooms next to it meet.
        const l = Math.max(x0, i), r = Math.min(x1, i + 1), t = wall(i, y + dy);
        if (t) { side(l, z, Math.min(r, i + 0.5), z, [0, dy], paper(roomAt(i - 1, y + dy)).wall, paper(roomAt(i - 1, y + dy))); if (r > i + 0.5) side(Math.max(l, i + 0.5), z, r, z, [0, dy], paper(roomAt(i + 1, y + dy)).wall, paper(roomAt(i + 1, y + dy))); continue; }
        const room = roomAt(i, y + dy), win = windows.has(y * p.w + i);
        side(l, z, r, z, [0, dy], paper(room).wall, paper(room), win ? (room >= 0 ? 2 : 1) : 0);
      }
      for (const [X, nx, edge] of [[x0, -1, n === 0], [x1, 1, n + 2 === cuts.length]] as const) side(X, y + GAP, X, y + 1 - GAP, [nx, 0], cell(X + nx * 0.6 | 0, y) >= CELL.FLOOR && edge ? 9 : outside.wall, edge && cell(X + nx * 0.6 | 0, y) < CELL.FLOOR ? outside : { ...outside, wa: cap.wa });
      top(x0, y + GAP, x1, y + 1 - GAP);
    }
  }
  // From the back to the front, up to the walls that cross them.
  for (let x = 0; x < p.w; x++) for (let y = 0; y < p.h; y++) {
    const mineToo = (v: number) => wall(x, v) && !lies(x, v);
    if (!mineToo(y) || mineToo(y - 1)) continue;
    let end = y; while (mineToo(end + 1)) end++;
    const z0 = y - (wall(x, y - 1) ? GAP : 0), z1 = end + 1 + (wall(x, end + 1) ? GAP : 0); mine = [x, y];
    for (const [dx, X] of [[-1, x + GAP], [1, x + 1 - GAP]]) for (let i = y - 1; i <= end + 1; i++) { const l = Math.max(z0, i), r = Math.min(z1, i + 1); if (r - l < 0.01) continue; const near = Math.max(y, Math.min(end, i)), room = roomAt(x + dx, near), win = windows.has(i * p.w + x) && i === near; side(X, l, X, r, [dx, 0], paper(room).wall, paper(room), win ? (room >= 0 ? 2 : 1) : 0); }
    for (const [z, nz, v] of [[z0, -1, y - 1], [z1, 1, end + 1]]) side(x + GAP, z, x + 1 - GAP, z, [0, nz], 9, { ...outside, trim: wall(x, v) ? cap.wa : outside.trim });
    top(x + GAP, z0, x + 1 - GAP, z1);
  }
  const g = new THREE.BufferGeometry(), F = (v: number[], n: number) => new THREE.Float32BufferAttribute(v, n);
  g.setAttribute("position", F(at, 3)); g.setAttribute("normal", F(up, 3)); g.setAttribute("kind", F(kind, 2)); g.setAttribute("fa", F(a, 3)); g.setAttribute("fb", F(b, 3)); g.setAttribute("trim", F(trim, 3)); g.setAttribute("cell", F(own, 2)); g.setIndex(index);
  if (software) g.setAttribute("color", F(a, 3));
  const m = solid({ color: software ? "#a09cb4" : "#ffffff", roughness: 0.8, vertexColors: software });
  if (!software) patch(m, {
    key: "walls", uniforms: { noise: noiseUniform }, attributes: "attribute vec2 kind; attribute vec3 fa, fb, trim;",
    head: `varying vec3 vAt, vN, vA, vB, vTrim; varying vec2 vKind; varying float vY; uniform sampler2D noise; float fR, fH; vec3 fGlow; ${PATTERN}`,
    vertex: "vAt = (modelMatrix * vec4(transformed, 1.)).xyz; vN = objectNormal; vA = fa; vB = fb; vTrim = trim; vKind = kind; vY = position.y;",
    color: `int k = int(vKind.x + .5); vec2 q = vec2(abs(vN.x) > .5 ? vAt.z : vAt.x, vY); float e = length(fwidth(q)) + .003, far = 1. - smoothstep(.02, .07, e), H = ${WALL.toFixed(2)}; vec4 n = texture2D(noise, q * .11), m = texture2D(noise, q * .7), s = texture2D(noise, q * 2.3); vec3 c = vA; fR = .8; fH = 0.; fGlow = vec3(0.);
      if (k == 10) { // the top: plaster or light wood, in the same colour for the whole building
        c = vA * .8 * (.93 + .1 * n.r) * (.97 + .06 * s.b * far); c = mix(c, c * 1.5 + .05, vKind.y); fR = .55; }
      else if (k == 9) { c = vTrim * (.8 + .14 * n.r); c *= 1. - .3 * line(abs(vY - 1.1) - .85, .015, e); fR = .45; }
      else {
        float low = .0;
        if (k == 0) { float up = smoothstep(.86 - e, .86, vY); c = mix(vB, vA, up) * (.88 + .18 * n.r); if (vY < .82) { vec2 f = vec2(fract(q.x) - .5, vY - .46); vec2 b = abs(f) - vec2(.37, .24); float d = max(b.x, b.y); c *= 1. + .18 * line(d, .018, e) - .16 * line(d - .035, .012, e); fH = smoothstep(.02, -.02, d) * -.008; } }
        else if (k == 1) { float w = fract(q.x * 2.5); c = mix(vA, vB, smoothstep(.5 - e * 2., .5 + e * 2., abs(w - .5) * 2.)); c = mix(c, vTrim, line(abs(w - .5) - .25, .012, e * 2.5) * .6); c *= .93 + .1 * n.r; }
        else if (k == 2) { vec2 z = vec2(q.x / .62, vY / .78); z.y += .5 * mod(floor(z.x), 2.); vec2 f = fract(z) - .5; float r = length(f * vec2(1.5, 1.)), a = atan(f.x, f.y), o = r - .24 - .09 * cos(a * 5.) - .05 * cos(a * 2.); float d = smoothstep(.03 + e, .0, o) * smoothstep(-.12, -.08, o) + smoothstep(.09, .07, r) + smoothstep(.03, .01, abs(r - .43 + .05 * cos(a * 6.))) * .7; c = mix(vA, vB, clamp(d, 0., 1.) * .85) * (.9 + .14 * n.r); fR = .7 - .25 * d; }
        else if (k == 3) { float w = fract(q.x / .5) - .5; float t = hash(vec2(floor(q.x / .5), 4.)); vec4 g = texture2D(noise, vec2(q.x * 1.6 + t, vY * .12 + t)); c = mix(vA, vB, t * .6 + .4 * g.r) * (.76 + .4 * g.r); vec2 b = vec2(abs(w) - .19, abs(vY - 1.12) - .74); float d = max(b.x, b.y); c *= 1. + .3 * line(d, .012, e) - .35 * line(d - .025, .012, e); c *= mix(.6, 1., smoothstep(0., .014 + e, .5 - abs(w))); fR = .4; fH = smoothstep(.015, -.015, d) * -.01; }
        else if (k == 4 || k == 8) { float h = k == 8 ? .43 : .54, row = floor(vY / h), W = k == 8 ? 1. : .9; vec2 z = vec2(q.x + mod(row, 2.) * W * .5, vY), id = vec2(floor(z.x / W), row), f = vec2((fract(z.x / W) - .5) * W, (fract(vY / h) - .5) * h); float t = hash(id), gap = min(W * .5 - abs(f.x), h * .5 - abs(f.y)) + (m.r - .5) * .012; c = mix(vA, vB, .3 + .5 * t) * (.8 + .16 * t + .22 * m.g) * (.94 + .1 * s.b * far); c *= mix(.5, 1., smoothstep(0., .025 + e, gap)); c *= 1. + .12 * smoothstep(.06, .03, gap) * smoothstep(.0, .03, gap); fH = smoothstep(0., .035, gap) * .014 + s.g * .003 * far; if (k == 8) c = mix(c, c * vec3(.75, .8, .7), smoothstep(.55, .75, n.g) * .5); }
        else if (k == 5) { float up = step(1.25, vY); vec2 z = vec2(q.x / .25, vY / .25), f = abs(fract(z) - .5); float t = hash(floor(z)), gap = .5 - max(f.x, f.y); c = up > .5 ? vB * (.9 + .16 * n.r) : vA * (.9 + .1 * t) * mix(.62, 1., smoothstep(.0, .06 + e * 4., gap)); if (up < .5) { fR = .15; fH = smoothstep(0., .08, gap) * .006; } }
        else if (k == 6) { vec2 z = vec2(q.x / 1., vY / .72), f = (fract(z) - .5) * vec2(1., .72); float gap = min(.5 - abs(f.x), .36 - abs(f.y)); c = mix(vA, vB, hash(floor(z)) * .8) * (.85 + .25 * n.r); c *= mix(.4, 1., smoothstep(.0, .02 + e, gap)); vec2 o = abs(f) - vec2(.43, .29); c *= 1. + .5 * smoothstep(.03, .02, length(o)) * far; fR = .3; fH = smoothstep(0., .02, gap) * .01; }
        else if (k == 7) { float h = .13, row = floor(vY / h), W = .34; vec2 z = vec2(q.x + mod(row, 2.) * W * .5, vY), f = vec2((fract(z.x / W) - .5) * W, (fract(vY / h) - .5) * h); float t = hash(vec2(floor(z.x / W), row)), gap = min(W * .5 - abs(f.x), h * .5 - abs(f.y)); c = mix(vA, vB, t) * (.72 + .36 * m.g); c = mix(vec3(.5, .45, .42) * .6, c, smoothstep(.0, .012 + e, gap)); fH = smoothstep(0., .015, gap) * .01; }
        // Skirting, rail and a moulding at the top.
        if (k < 7 && k != 4 && k != 6) { float rail = k == 5 ? 1.25 : .86; float sk = step(vY, .17), rl = k == 3 ? 0. : line(vY - rail, .03, e), tp = step(H - .13, vY); float t = max(sk, max(rl, tp)); c = mix(c, vTrim * (.85 + .1 * n.r), t); c *= 1. - .4 * line(vY - .18, .012, e) - .35 * line(vY - rail + .042, .012, e) * (k == 3 ? 0. : 1.) - .4 * line(vY - H + .15, .015, e); fR = mix(fR, .4, t); fH += .01 * t; }
        if (k >= 7) { float base = step(vY, .42), top = step(H - .2, vY); c = mix(c, vTrim * .42 * (.75 + .4 * m.r), base); c = mix(c, vTrim * .8 * (.85 + .2 * n.r), top); c *= 1. - .45 * line(vY - .43, .018, e) - .5 * line(vY - H + .215, .02, e); }
        if (vKind.y > .5) { // A window: with light in it from outside, and the night in it from inside.
          vec2 f = vec2(fract(q.x) - .5, vY - 1.2), b = abs(f) - vec2(.4, .6); float d = max(b.x, b.y); vec3 frame = vTrim * .95; bool in_ = vKind.y > 1.5; if (d < .07) { float bars = max(line(f.x, .022, e), line(f.y - .15, .022, e)); vec3 glass = in_ ? mix(vec3(.03, .05, .12), vec3(.1, .15, .3), smoothstep(-.6, .6, f.y + f.x * .6)) : vec3(.1, .09, .1); c = mix(frame, glass, smoothstep(-.02 + e, -.02 - e, d) * (1. - bars)); fR = d < -.02 ? .08 : .4; if (!in_) { float cur = smoothstep(.24, .3, abs(f.x) + .06 * f.y); fGlow = mix(vec3(1.25, .78, .36), vec3(.55, .2, .16), cur * .75) * smoothstep(-.02 + e, -.02 - e, d) * (1. - bars) * (.75 + .3 * n.r) * (.7 + .5 * smoothstep(-.6, .5, f.y)); } } else c *= 1. - .4 * smoothstep(.16, .07, d); }
        // Darker at the foot, and in corners.
        c *= .72 + .28 * smoothstep(0., .5, vY);
      }
      diffuseColor.rgb = c;`,
    rough: "roughnessFactor = fR;", light: "totalEmissiveRadiance += fGlow;",
    normal: "if (vKind.x < 9.5) { vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), a = cross(sy, normal), b = cross(normal, sx); float det = dot(sx, a); vec2 dh = vec2(dFdx(fH), dFdy(fH)) * 1.5; normal = normalize(max(abs(det), 1e-9) * normal - sign(det) * (dh.x * a + dh.y * b)); }",
  });
  sinks(m); lit(m, { glow: "1.", calm: "vKind.x > 9.5" });
  const mesh = new THREE.Mesh(g, m); mesh.castShadow = mesh.receiveShadow = true; mesh.layers.enable(1); if (!software) mesh.customDepthMaterial = sunkShadow();
  return { mesh, free: () => { g.dispose(); m.dispose(); } };
}
