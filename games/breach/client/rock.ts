import * as THREE from "three";
import { software, solid } from "../../../core/client/device.ts";
import { clock, noiseUniform, patch } from "../../../core/client/shade.ts";
import { CELL } from "../cave.ts";
import { lampLit } from "./lamplight.ts";
import { simple, some } from "./looks/shapes.ts";

/** What the rock of one block looks like. */
export interface Stone {
  /** Its colour, and the colour of what runs through it. */
  color: THREE.Color; tint: THREE.Color;
  /** 0..1: how much of that there is, and how much light it gives by itself. */
  ore: number; glow: number;
  high: number;
}
/** How the rock of a mountain is cut. */
export interface Cut {
  /** 0 is round like snow, 1 is sharp. */ sharp: number;
  /** How far the layers stick out, and how clear they are in the colour. */ ledge: number; layers: number;
  /** How rough it looks, 0..1. */ rough: number;
  /** The colour of edges that catch the light. */ worn: THREE.ColorRepresentation;
}

const SIZE = 8, N = simple ? 2 : 3, UP = simple ? 0.42 : 0.3, LOW = -0.2, LEVELS = Math.ceil((1.75 - LOW) / UP) + 1;
const SIDE = SIZE * N + 2, sharpen = (t: number) => Math.max(0, Math.min(1, (t - 0.5) * 1.8 + 0.5)), mix = (a: number, b: number, t: number) => a + (b - a) * t;
/** Soft noise, always the same in the same place. */
function noise(x: number, y: number): number {
  const i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, u = a * a * (3 - 2 * a), v = b * b * (3 - 2 * b), h = (p: number, q: number) => some(p * 17.3 + q * 91.7);
  return mix(mix(h(i, j), h(i + 1, j), u), mix(h(i, j + 1), h(i + 1, j + 1), u), v);
}

/**
 * The rock of the mountain as one body: corners are cut off, layers stick out, and it is flat where a pickaxe hit it.
 * It is made in pieces of 8 by 8 blocks, and only the pieces where something changed are made again.
 */
export class Rock {
  readonly obj = new THREE.Group();
  readonly material: THREE.MeshStandardMaterial;
  private chunks: { mesh: THREE.Mesh; x: number; y: number; stale: boolean }[] = [];
  private w = 0; private h = 0;
  private stones: Stone[] = [];
  /** How much of every block is left, 0 is open. */
  private left = new Float32Array(0);
  private tall = new Float32Array(0); private deep = new Float32Array(0);
  private cut: Cut = { sharp: 1, ledge: 0.06, layers: 1, rough: 1, worn: "#ffffff" };
  private look = { worn: { value: new THREE.Color() }, layers: { value: 1 }, rough: { value: 1 } };
  /** Where you are: the rock between you and the eye sinks a little. */
  readonly you = { value: new THREE.Vector3(-99, -99, 0) };
  /** The last blocks that were struck: where, how much they still shake, and how much their ore flashes. */
  private knocks = { value: Array.from({ length: 6 }, () => new THREE.Vector4(0, 0, 0, 0)) }; private knocked = 0;
  // Used again for every piece.
  private field = new Float32Array(SIDE * SIDE * LEVELS); private spot = new Int32Array(SIDE * SIDE * LEVELS);
  private at: number[] = []; private up: number[] = []; private color: number[] = []; private tint: number[] = []; private more: number[] = []; private index: number[] = [];

  constructor() {
    const m = this.material = solid({ vertexColors: true, roughness: 0.92, flatShading: true }) as THREE.MeshStandardMaterial;
    lampLit(m, 0.18);
    patch(m, {
      key: "rock", uniforms: { noise: noiseUniform, time: clock, rockWorn: this.look.worn, rockLayers: this.look.layers, rockRough: this.look.rough, knocks: this.knocks, you: this.you },
      attributes: "attribute vec3 tint; attribute vec4 more;",
      head: `varying vec3 vTint; varying vec4 vMore; uniform sampler2D noise; uniform vec3 rockWorn; uniform vec4 knocks[6]; uniform vec3 you; uniform float rockLayers, rockRough, time; float rockH, rockOre; float rockUp, rockSmooth; vec2 rockLean; vec3 rockGlow;
        vec2 hash2(vec2 p) { vec3 a = fract(p.xyx * vec3(.1031, .1030, .0973)); a += dot(a, a.yzx + 33.33); return fract((a.xx + a.yz) * a.zy); }
        /** Broken stone: how far it is to the gap, which way this piece leans, and a number of its own. */
        vec4 pieces(vec2 p) { vec2 g = floor(p), f = p - g, to = vec2(0.), id = vec2(0.); float a = 9., b = 9.;
          for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 o = vec2(float(x), float(y)), h = hash2(g + o), d = o + .15 + h * .7 - f; float l = dot(d, d); if (l < a) { b = a; a = l; to = d; id = h; } else if (l < b) b = l; }
          return vec4(sqrt(b) - sqrt(a), id.x - .5 - to.x * .55, id.y - .5 - to.y * .55, fract(id.x * 7.3 + id.y * 3.1)); }`,
      move: software ? "" : `vec2 y_ = transformed.xz - you.xy; float sink_ = you.z * (1. - smoothstep(.75, 1.5, abs(y_.x))) * smoothstep(.3, .62, y_.y) * (1. - smoothstep(1.7, 2.5, y_.y)); transformed.y = mix(transformed.y, min(transformed.y, .2 + .12 * transformed.y), sink_); for (int i = 0; i < 6; i++) { float k = knocks[i].z; if (k > .01) { vec2 d = transformed.xz - knocks[i].xy; float in_k = 1. - smoothstep(.35, .95, max(abs(d.x), abs(d.y))); transformed.xz += vec2(sin(k * 41. + d.y * 9.), cos(k * 37. + d.x * 9.)) * k * k * .075 * in_k - d * .07 * k * in_k; transformed.y -= k * .05 * in_k; } }`,
      vertex: "vTint = tint; vMore = more;",
      color: `vec3 up_ = abs(vUp); bool top_ = up_.y > .6; vec2 q = top_ ? vAt.xz : up_.x > up_.z ? vAt.zy + 7. : vAt.xy + 3.; vec4 n = texture2D(noise, q * .11), m = texture2D(noise, q * .37 + n.rg * .08), k_ = texture2D(noise, q * 1.9);
        vec3 c = diffuseColor.rgb; float side = 1. - smoothstep(.5, .85, up_.y); vec2 bend = (m.rg - .5) * .5;
        // From above it is broken stone: big pieces with small ones between them. From the side it is laid down in layers, with a joint here and there.
        float line = vAt.y * 4.4 + n.g * 1.5 + vAt.x * .06 + vAt.z * .05, layer = floor(line), f = fract(line), shade_ = fract(sin(layer * 91.7) * 437.5), along = q.x * (.35 + shade_ * .5) + shade_ * 9. + (n.r - .5) * 1.5, joint = fract(along), gap_ = min(min(f, 1. - f) * 1.1, min(joint, 1. - joint) * 3. + step(shade_, .35));
        vec4 big = pieces(q * vec2(1.05, 1.2) + bend), few = pieces(q * 2.5 + bend * 1.4 + 5.);
        float slit_ = .05 + .16 * smoothstep(.3, .7, n.b * .6 + m.g * .4), gap = smoothstep(.0, slit_, big.x), fine = smoothstep(.0, .12, few.x), wall_ = smoothstep(.0, slit_ * 1.25, gap_), one = fract(shade_ * 5. + floor(along) * .37);
        float rough_ = rockRough * mix(.55, 1., rockLayers), some_ = smoothstep(.38, .6, n.b);
        c *= mix(.8 + .42 * big.w + (few.w - .5) * .22 * some_, .72 + .5 * mix(one, shade_, .5), side);
        // The gaps are wide in one place and closed in another.
        float torn = smoothstep(.36, .66, n.a * .55 + n.b * .45); c *= mix(1., mix(mix(mix(.95, .58, torn), 1., gap) * mix(1., mix(.84, 1., fine), some_), mix(.66, 1., wall_), side), rough_);
        c *= .74 + .52 * n.r; c *= 1. + .5 * smoothstep(1.15, 1.7, vAt.y) * (1. - side);
        // Bands of other stone run through the whole mountain, and something green grows in the damp ones.
        float band = sin(vAt.x * .21 + vAt.z * .34 + n.g * 5.); c = mix(c, c * vec3(1.5, 1.08, .86), smoothstep(.25, .75, band) * (1. - side) * rockLayers);
        float moss = smoothstep(.6, .72, n.b * .55 + m.g * .35 + k_.b * .1 - band * .06) * smoothstep(.2, .7, 1. - vMore.x) * (1. - side) * rockLayers; c = mix(c, vec3(.05, .115, .06) * (.5 + 1.1 * k_.r) * (.5 + dot(diffuseColor.rgb, vec3(1.6))), moss * .5); c = mix(c, c * vec3(1.12, .98, .86), smoothstep(.45, .7, n.a) * .6);
        // Where somebody is hitting it, it splits.
        // In three steps: a crack, more of them, and then it nearly falls apart.
        float hurt = vMore.z, wide_ = .022 + .02 * step(.3, hurt) + .03 * step(.62, hurt), split = smoothstep(wide_, wide_ * .35, abs(m.r - .5)); split = max(split, step(.3, hurt) * smoothstep(.05, .015, abs(m.g - .5))); split = max(split, step(.62, hurt) * (1. - smoothstep(.02, .1, few.x))); split *= smoothstep(.03, .1, hurt);
        c = mix(c, c * 1.35 + .012, smoothstep(.03, .1, hurt) * .5) * (1. - .92 * split);
        float flash_ = 0.; for (int i = 0; i < 6; i++) flash_ = max(flash_, knocks[i].w * (1. - smoothstep(.5, .8, distance(vAt.xz, knocks[i].xy))));
        // Edges are lighter, because they break and catch the light.
        float worn = smoothstep(.2, .85, vMore.y) * smoothstep(.22, .5, m.g + .1); c = mix(c, c * 1.55 + rockWorn * .05, worn * (1. - .8 * vMore.x));
        // What is in it sticks out as lumps between the stone.
        vec4 lump = side > .5 ? pieces(q * 2.1 + bend + 9.) : few; float in_ = step(lump.w, vMore.x * 1.15) * smoothstep(.05, .5, vMore.x); rockOre = in_ * smoothstep(.02, .12, lump.x);
        c = mix(c * (1. - .35 * in_), vTint * (.7 + .55 * lump.w + .25 * m.b), rockOre); rockGlow = vTint * rockOre * vMore.w * (.75 + .25 * sin(time * 1.7 + lump.w * 20.)) + vTint * flash_ * (rockOre * 2.2 + split * .8);
        // Each layer looks up at its top and down at its bottom. Worked out here, because the difference between two points on the screen makes steps.
        rockUp = side * rough_ * (smoothstep(slit_ * 1.6, .0, 1. - f) - smoothstep(slit_ * 1.6, .0, f)) * .75; rockSmooth = 1. - step(.4, max(fwidth(q.x), fwidth(q.y)));
        rockLean = (top_ ? big.yz * .5 * gap + few.yz * .3 * some_ : vec2(0.)) * rough_ + lump.yz * .8 * rockOre;
        rockH = (m.r * .035 + (gap * .05 + fine * .02 * some_) * (1. - side) - split * .09 + rockOre * .05) * rough_; diffuseColor.rgb = c;`,
      rough: "roughnessFactor = mix(roughnessFactor - .06 * rockRough, .3, rockOre);",
      normal: `normal = normalize(mix(normal, normalize((viewMatrix * vec4(vUp, 0.)).xyz), ${software ? "0." : ".32"})); normal = normalize(normal + (viewMatrix * vec4(rockLean.x, rockUp, rockLean.y, 0.)).xyz); vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), a = cross(sy, normal), b = cross(normal, sx); float det = dot(sx, a); vec2 dh = rockSmooth * clamp(vec2(dFdx(rockH), dFdy(rockH)), -.45 * vec2(length(sx), length(sy)), .45 * vec2(length(sx), length(sy))); normal = normalize(max(abs(det), 1e-9) * normal - sign(det) * (dh.x * a + dh.y * b));`,
      light: "totalEmissiveRadiance += rockGlow;",
    });
  }
  /** Somebody strikes this block. */
  knock(i: number, ore: boolean): void { const v = this.knocks.value[this.knocked++ % 6]; v.set(i % this.w + 0.5, Math.floor(i / this.w) + 0.5, 1, ore ? 1 : 0); }
  settle(dt: number): void { for (const v of this.knocks.value) { v.z *= Math.exp(-dt * 13); if (v.z < 0.02) v.z = 0; v.w = Math.max(0, v.w - dt * 3.6); } }
  style(cut: Cut): void { this.cut = cut; this.look.worn.value.set(cut.worn); this.look.layers.value = cut.layers; this.look.rough.value = cut.rough; for (const c of this.chunks) c.stale = true; }

  /** Another mountain. */
  size(w: number, h: number): void {
    if (w === this.w && h === this.h) { for (const c of this.chunks) c.stale = true; return; }
    this.w = w; this.h = h; this.left = new Float32Array(w * h); this.tall = new Float32Array(w * h); this.deep = new Float32Array(w * h);
    for (const c of this.chunks) { c.mesh.geometry.dispose(); this.obj.remove(c.mesh); }
    this.chunks = [];
    // One ring of pieces more than the map has, so that the mountain never ends.
    for (let y = -SIZE; y < h + SIZE; y += SIZE) for (let x = -SIZE; x < w + SIZE; x += SIZE) {
      const mesh = new THREE.Mesh(new THREE.BufferGeometry(), this.material);
      mesh.receiveShadow = true; mesh.visible = false; this.obj.add(mesh);
      // Nobody walks outside the map, so the shadows there are not worth a draw.
      mesh.castShadow = x >= 0 && y >= 0 && x < w && y < h;
      this.chunks.push({ mesh, x, y, stale: true });
    }
  }
  /** The blocks as they are now. `left` is how much of each is still there. Only what changed is made again. */
  set(cells: Uint8Array, left: (i: number) => number, stone: (i: number) => Stone, changed: Iterable<number> | null): void {
    const { w, h } = this, open = (i: number) => cells[i] === CELL.FLOOR || cells[i] === CELL.HAZARD || cells[i] === CELL.WALL || (cells[i] >= 16 && cells[i] !== CELL.UNKNOWN);
    const all = changed === null, near = new Set<number>();
    if (all) for (let i = 0; i < w * h; i++) near.add(i);
    else for (const i of changed) for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) { const x = i % w + dx, y = Math.floor(i / w) + dy; if (x >= 0 && y >= 0 && x < w && y < h) near.add(y * w + x); }
    for (const i of near) {
      const x = i % w, y = Math.floor(i / w);
      this.left[i] = open(i) ? 0 : 0.66 + 0.34 * left(i);
      const s = this.stones[i] = stone(i);
      // How far it is to a place where somebody can stand, up to three blocks.
      let far = 3;
      for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) { const a = x + dx, b = y + dy; if (a >= 0 && b >= 0 && a < w && b < h && open(b * w + a) && cells[b * w + a] !== CELL.WALL) far = Math.min(far, Math.hypot(dx, dy) - 1); }
      this.deep[i] = Math.max(0, far) / 3;
      // Rock in front of somebody is low, so that you always see them.
      const above = (n: number) => y >= n && open(i - w * n) && cells[i - w * n] !== CELL.WALL;
      this.tall[i] = (above(1) ? Math.min(0.62, s.high) : above(2) ? Math.min(0.9, s.high) : s.high + this.deep[i] * (0.06 + Math.floor(noise(x * 0.42 + 3, y * 0.42 + 8) * 3.4) * 0.17)) * (0.5 + 0.5 * left(i));
    }
    for (const c of this.chunks) if (all) c.stale = true; else for (const i of changed) { const x = i % w - c.x, y = Math.floor(i / w) - c.y; if (x >= -3 && y >= -3 && x < SIZE + 3 && y < SIZE + 3) { c.stale = true; break; } }
  }
  /** How high the rock is in the middle of this block. */
  top(i: number): number { return this.tall[i] ?? 0; }
  /** Makes a few pieces again, those close to here first, and stops after so many milliseconds. Returns whether all are done. */
  work(x: number, y: number, most: number, ms = Infinity): boolean {
    const from = performance.now();
    let todo = this.chunks.filter((c) => c.stale);
    if (!todo.length) return true;
    if (todo.length > most) todo = todo.sort((a, b) => Math.hypot(a.x + 4 - x, a.y + 4 - y) - Math.hypot(b.x + 4 - x, b.y + 4 - y)).slice(0, most);
    for (const c of todo) { c.stale = false; this.make(c.mesh, c.x, c.y); if (performance.now() - from > ms) break; }
    return false;
  }

  private cell(a: Float32Array, x: number, y: number, out: number): number { return x < 0 || y < 0 || x >= this.w || y >= this.h ? out : a[y * this.w + x]; }
  private make(mesh: THREE.Mesh, cx: number, cy: number): void {
    const { field, spot, cut } = this, at = this.at, up = this.up, color = this.color, tint = this.tint, more = this.more, index = this.index, round = 0.14 + 0.2 * (1 - cut.sharp);
    at.length = up.length = color.length = tint.length = more.length = index.length = 0;
    const id = (i: number, j: number, k: number) => (j * SIDE + i) * LEVELS + k;
    for (let j = 0; j < SIDE; j++) for (let i = 0; i < SIDE; i++) {
      const gx = cx + (i - 1) / N, gy = cy + (j - 1) / N, wx = gx + (noise(gx * 1.7 + 5, gy * 1.7) - 0.5) * 0.34, wy = gy + (noise(gx * 1.7, gy * 1.7 + 9) - 0.5) * 0.34;
      const X = Math.floor(wx - 0.5), Y = Math.floor(wy - 0.5), a = sharpen(wx - 0.5 - X), b = sharpen(wy - 0.5 - Y), a2 = wx - 0.5 - X, b2 = wy - 0.5 - Y;
      const s = mix(mix(this.cell(this.left, X, Y, 1), this.cell(this.left, X + 1, Y, 1), a), mix(this.cell(this.left, X, Y + 1, 1), this.cell(this.left, X + 1, Y + 1, 1), a), b);
      const high = mix(mix(this.cell(this.tall, X, Y, 1.3), this.cell(this.tall, X + 1, Y, 1.3), a2), mix(this.cell(this.tall, X, Y + 1, 1.3), this.cell(this.tall, X + 1, Y + 1, 1.3), a2), b2) + (noise(gx * 2.3, gy * 2.3 + 40) - 0.5) * 0.24;
      for (let k = 0; k < LEVELS; k++) {
        const y = LOW + k * UP, layer = Math.floor((y + noise(gx * 0.5, gy * 0.5) * 0.5) * 3.4), side = (s - 0.5) * 1.35 - (y - 0.3) * 0.1 + (some(layer * 7.1) - 0.5) * 2 * cut.ledge + (some(i + cx * N + (j + cy * N) * 57.3 + k * 11.9) - 0.5) * 0.07 * cut.sharp, top = high - y;
        const t = Math.max(0, round - Math.abs(side - top)) / round;
        field[id(i, j, k)] = Math.min(side, top) - t * t * round * 0.25;
      }
    }
    // One point in every small cube that the surface goes through.
    spot.fill(-1);
    for (let j = 0; j < SIDE - 1; j++) for (let i = 0; i < SIDE - 1; i++) for (let k = 0; k < LEVELS - 1; k++) {
      let mask = 0, n = 0, px = 0, py = 0, pz = 0;
      for (let c = 0; c < 8; c++) if (field[id(i + (c & 1), j + ((c >> 1) & 1), k + (c >> 2))] > 0) mask |= 1 << c;
      if (!mask || mask === 255) continue;
      for (let c = 0; c < 8; c++) for (const d of [1, 2, 4]) {
        if (c & d) continue;
        const e = c | d, inA = mask >> c & 1, inB = mask >> e & 1;
        if (inA === inB) continue;
        const va = field[id(i + (c & 1), j + ((c >> 1) & 1), k + (c >> 2))], vb = field[id(i + (e & 1), j + ((e >> 1) & 1), k + (e >> 2))], t = va / (va - vb);
        px += (c & 1) + (d === 1 ? t : 0); pz += ((c >> 1) & 1) + (d === 2 ? t : 0); py += (c >> 2) + (d === 4 ? t : 0); n++;
      }
      const F = (a: number, b: number, c: number) => field[id(i + a, j + b, k + c)];
      let nx = 0, ny = 0, nz = 0;
      for (const a of [0, 1]) for (const b of [0, 1]) { nx += F(0, a, b) - F(1, a, b); nz += F(a, 0, b) - F(a, 1, b); ny += F(a, b, 0) - F(a, b, 1); }
      ny *= (1 / N) / UP;
      const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
      const x = cx + (i - 1 + px / n) / N, z = cy + (j - 1 + pz / n) / N, y = LOW + (k + py / n) * UP;
      spot[id(i, j, k)] = at.length / 3;
      at.push(x, y, z); up.push(nx, ny, nz);
      this.paint(x - nx * 0.3, z - nz * 0.3, x, z, ny, y);
    }
    // And two triangles between the four points around every line that goes in or out.
    const quad = (a: number, b: number, c: number, d: number, flip: boolean) => { if (flip) index.push(a, c, b, b, c, d); else index.push(a, b, c, b, d, c); };
    for (let j = 1; j < SIDE - 1; j++) for (let i = 1; i < SIDE - 1; i++) for (let k = 0; k < LEVELS - 1; k++) {
      const v = field[id(i, j, k)] > 0;
      if (v !== field[id(i + 1, j, k)] > 0 && k > 0) quad(spot[id(i, j - 1, k - 1)], spot[id(i, j, k - 1)], spot[id(i, j - 1, k)], spot[id(i, j, k)], v);
      if (v !== field[id(i, j + 1, k)] > 0 && k > 0) quad(spot[id(i - 1, j, k - 1)], spot[id(i, j, k - 1)], spot[id(i - 1, j, k)], spot[id(i, j, k)], !v);
      if (v !== field[id(i, j, k + 1)] > 0) quad(spot[id(i - 1, j - 1, k)], spot[id(i, j - 1, k)], spot[id(i - 1, j, k)], spot[id(i, j, k)], v);
    }
    const g = new THREE.BufferGeometry();
    mesh.geometry.dispose(); mesh.geometry = g; mesh.visible = index.length > 0;
    if (!index.length) return;
    for (const [name, list, n] of [["position", at, 3], ["normal", up, 3], ["color", color, 3], ["tint", tint, 3], ["more", more, 4]] as const) if (!software || n === 3 && name !== "tint") g.setAttribute(name, new THREE.BufferAttribute(new Float32Array(list), n));
    g.setIndex(index); g.computeBoundingSphere();
  }
  private paint(ix: number, iz: number, x: number, z: number, ny: number, y: number): void {
    const X = Math.max(0, Math.min(this.w - 1, Math.floor(ix + (noise(x * 1.9, z * 1.9) - 0.5) * 0.7))), Z = Math.max(0, Math.min(this.h - 1, Math.floor(iz + (noise(x * 1.9 + 31, z * 1.9) - 0.5) * 0.7))), i = Z * this.w + X, s = this.stones[i];
    // Smooth between the blocks, so that the dark comes slowly.
    const u = x - 0.5, v = z - 0.5, a = Math.floor(u), b = Math.floor(v), deep = mix(mix(this.cell(this.deep, a, b, 1), this.cell(this.deep, a + 1, b, 1), u - a), mix(this.cell(this.deep, a, b + 1, 1), this.cell(this.deep, a + 1, b + 1, 1), u - a), v - b);
    const dark = mix(1, 0.42, Math.min(1, deep * 1.4)) * (0.86 + 0.28 * some(i * 1.7)), top = ny > 0.35 && ny < 0.92 && y > 0.3 ? 1 - Math.abs(ny - 0.68) * 2.6 : 0, hurt = this.left[i] > 0 ? (1 - (this.left[i] - 0.66) / 0.34) : 0;
    this.color.push(s.color.r * dark, s.color.g * dark, s.color.b * dark); this.tint.push(s.tint.r, s.tint.g, s.tint.b); this.more.push(s.ore, Math.max(0, top), Math.max(0, hurt), s.glow);
  }
  dispose(): void { for (const c of this.chunks) c.mesh.geometry.dispose(); this.obj.removeFromParent(); }
}
