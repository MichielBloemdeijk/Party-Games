import * as THREE from "three";
import { YARD, type Country, type Depot, type Road } from "../country.ts";

// Where roads and yards meet. Every place knows how far it is from the edge of each road and yard, and those distances flow into
// each other. That gives round corners, a side line that follows them, a kerb around a yard and earth beside it, without any seam.

/** Size of the pieces in metres. Six of them fit on the picture of plain tar, and twelve along it. */
const STEP = 4 / 3, COARSE = STEP * 12, BLOCK = COARSE * 8;
/** How round the corners are, and from how far away roads feel each other. */
const ROUND = 9, FEEL = 8.6;
const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v)), smooth = (a: number, b: number, v: number) => { const k = clamp((v - a) / (b - a)); return k * k * (3 - 2 * k); };
/** Two distances that flow into each other. */
const melt = (a: number, b: number) => { const h = Math.max(ROUND - Math.abs(a - b), 0) / ROUND; return Math.min(a, b) - (h * h * ROUND) / 4; };
/** `edge`: metres to the edge of everything hard. `tar`: the same for what has tar. `floor`: for the floor of a yard. `show`: how much of this you see. */
interface Place { edge: number; tar: number; floor: number; show: number; h: number; /** Metres to the edge of the nearest road. */ road: number }

export class Junctions {
  private first: number[];
  constructor(private C: Country) {
    // Which road goes on when two meet: the bigger one, and then the first one.
    this.first = C.roads.map((r) => ({ main: 0, road: 100, dirt: 200 })[r.kind] + r.n);
    this.ends = C.roads.map((r) => [r.stops[0].node, r.stops[r.stops.length - 1].node].map((n) => C.roads.some((o) => o !== r && o.stops.some((s, i) => s.node === n && ((i > 0 && i < o.stops.length - 1) || this.first[o.n] < this.first[r.n])))));
  }
  private ends: boolean[][];
  /** Metres to the edge of a road, how high it is there, and if this is at its very end, where it has no lines of its own. A road that ends on another one does not stick out on its far side. */
  private road(r: Road, x: number, y: number): [number, number, boolean] {
    let best = 1e9, h = 0, out = false; const P = r.pts, last = P.length - 2;
    for (let i = 0; i <= last; i++) {
      const a = P[i], b = P[i + 1]; if (Math.abs(a.x - x) + Math.abs(a.y - y) > 90) continue;
      const ex = b.x - a.x, ey = b.y - a.y, l = ex * ex + ey * ey || 1, t = ((x - a.x) * ex + (y - a.y) * ey) / l, k = clamp(t), px = a.x + ex * k, py = a.y + ey * k; let d = Math.hypot(x - px, y - py);
      if ((i === 0 && t < 0 && this.ends[r.n][0]) || (i === last && t > 1 && this.ends[r.n][1])) { const past = (t - k) * Math.sqrt(l), side = Math.abs((y - py) * ex - (x - px) * ey) / Math.sqrt(l); d = Math.hypot(past * 3, side); }
      if (d < best) { best = d; h = a.h + (b.h - a.h) * k; const m = Math.sqrt(l); out = (i === 0 && t * m < 2.7) || (i === last && (1 - t) * m < 2.7); }
    }
    return [best - r.half, h, out];
  }
  private yard(d: Depot, x: number, y: number): number {
    const c = Math.cos(d.a), s = Math.sin(d.a), dx = x - d.x, dy = y - d.y, u = Math.abs(dx * c + dy * s) - YARD.deep / 2 + 1, v = Math.abs(dy * c - dx * s) - YARD.wide / 2 - 1;
    return Math.min(0, Math.max(u, v)) + Math.hypot(Math.max(u, 0), Math.max(v, 0));
  }
  place(x: number, y: number, roads: readonly Road[] = this.C.roads, yards: readonly Depot[] = this.C.depots): Place {
    let tar = 99, dirt = 99, box = 99, yh = 0, one = 1e9, two = 1e9, main = 99, mainH = 0, first = 1e9, bare = false;
    const all: [number, number, number, boolean][] = [];
    for (const r of roads) { const [d, h, end] = this.road(r, x, y); if (d > 40) continue; all.push([d, h, this.first[r.n], end]); if (d < one) { two = one; one = d; } else if (d < two) two = d; if (r.kind === "dirt") dirt = dirt > 90 ? d : melt(dirt, d); else tar = tar > 90 ? d : melt(tar, d); }
    for (const d of yards) { const b = this.yard(d, x, y); if (b < box) { box = b; yh = d.h; } }
    for (const [d, h, n, end] of all) if (d < 0 && n < first) { first = n; main = d; mainH = h; bare = end; }
    const road = one, floor = Math.max(box, -road); let edge = tar;
    if (dirt < 90) edge = edge > 90 ? dirt : melt(edge, dirt); if (box < 60) { edge = edge > 90 ? box : melt(edge, box); if (tar < 90) tar = melt(tar, box); }
    // Far from another road there is nothing to do, and in the middle of the road that goes on its own lines stay. A yard has its own floor.
    let show = 1 - smooth(FEEL, FEEL + 2.4, two); show = Math.max(show, 1 - smooth(2.4, 4, Math.abs(floor)), 1 - smooth(FEEL, FEEL + 2.4, Math.max(box, road)));
    if (box < -0.35 && road > 0.3) show = 0;
    if (first < 1e9 && !bare) show *= smooth(-1.9, -1.1, main);
    let sum = 0, weight = 0; const keep = first < 1e9 ? clamp((main + 1.6) / 1.6) : 1, reach = box < 0 ? 2.4 : 7, add = (d: number, h: number, k: number) => { const w = (1 - smooth(0, reach, Math.max(0, d))) * k; sum += h * w; weight += w; };
    for (const [d, h, n] of all) add(d, h, n === first ? 1 : keep); if (box < 8) add(Math.max(box, 0), yh, keep);
    let h = weight > 0.001 ? sum / weight : mainH; if (first < 1e9) h = Math.max(h, mainH); if (edge > 0) { const g = this.C.height(x, y); h += (Math.min(h, g + 0.1) - h) * smooth(0, 2.4, edge) - (edge / 2.4) * 0.24; }
    return { edge, tar, floor, show, h, road };
  }
  /** Nobody sees this road here, because a crossing or a bigger road lies on top of it. */
  hides(r: Road, x: number, y: number): boolean { return this.place(x, y).show > 0.99 || this.C.roads.some((o) => this.first[o.n] < this.first[r.n] && this.road(o, x, y)[0] < -0.9); }
  /** Everything that has to be drawn: corners, their place on the picture, and `near` for the material. */
  build(u0: number, u1: number, long: number): THREE.BufferGeometry[] {
    const C = this.C, blocks = new Map<string, { at: number[]; uv: number[]; near: number[] }>();
    for (let Y = -COARSE; Y < C.d + COARSE; Y += COARSE) for (let X = -COARSE; X < C.w + COARSE; X += COARSE) {
      const mx = X + COARSE / 2, my = Y + COARSE / 2, R = COARSE * 0.72, roads = C.roads.filter((r) => this.road(r, mx, my)[0] < R + 14), yards = C.depots.filter((d) => this.yard(d, mx, my) < R + 14), close = roads.filter((r) => this.road(r, mx, my)[0] < R + 3).length;
      if (!yards.length && (roads.length < 2 || !close)) continue;
      const key = `${Math.floor(X / BLOCK)} ${Math.floor(Y / BLOCK)}`; if (!blocks.has(key)) blocks.set(key, { at: [], uv: [], near: [] }); const { at, uv, near } = blocks.get(key)!;
      const N = 12, all: Place[] = []; for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) all.push(this.place(X + i * STEP, Y + j * STEP, roads, yards));
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
        const k = [j * (N + 1) + i, j * (N + 1) + i + 1, (j + 1) * (N + 1) + i + 1, (j + 1) * (N + 1) + i], q = k.map((n) => all[n]);
        if (q.every((p) => p.edge > 2.4) || q.every((p) => p.show < 0.01) || C.ground(X + (i + 0.5) * STEP, Y + (j + 0.5) * STEP).bridge) continue;
        // The fold goes the way that fits the slope best, so that a corner stays round.
        const flip = Math.abs(q[0].edge - q[2].edge) > Math.abs(q[1].edge - q[3].edge);
        for (const n of flip ? [0, 3, 1, 1, 3, 2] : [0, 2, 1, 0, 3, 2]) { const p = q[n], a = i + (n === 1 || n === 2 ? 1 : 0), b = j + (n > 1 ? 1 : 0); at.push(X + a * STEP, p.h + 0.13, Y + b * STEP); near.push(p.edge, p.tar, p.floor, p.show); uv.push(u0 + (u1 - u0) * ((i % 6) + (a - i)) / 6, (b * STEP) / long); }
      }
    }
    return [...blocks.values()].filter((b) => b.at.length).map(({ at, uv, near }) => {
      const g = new THREE.BufferGeometry(), up = new Float32Array(at.length); for (let i = 1; i < up.length; i += 3) up[i] = 1;
      g.setAttribute("position", new THREE.Float32BufferAttribute(at, 3)); g.setAttribute("normal", new THREE.BufferAttribute(up, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute("near", new THREE.Float32BufferAttribute(near, 4));
      g.computeBoundingSphere(); return g;
    });
  }
}

/** Draws them: tar or earth, the white line along the edge, a kerb around a yard, and stones that fade into the grass. */
export function junctionLook(m: THREE.Material, dirt: THREE.ColorRepresentation): void {
  m.polygonOffset = true; m.polygonOffsetFactor = -1; m.polygonOffsetUnits = -2; m.depthWrite = false;
  m.onBeforeCompile = (s) => {
    s.uniforms.uDirt = { value: new THREE.Color(dirt) };
    s.vertexShader = s.vertexShader.replace("void main() {", "attribute vec4 near; varying vec4 vNear; varying vec2 vGo;\nvoid main() { vNear = near; vGo = position.xz;");
    s.fragmentShader = s.fragmentShader.replace("void main() {", `varying vec4 vNear; varying vec2 vGo; uniform vec3 uDirt; float paint;
float bit(vec2 p) { p = fract(floor(p) * vec2(.1031, .1130)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 91.7); }
void main() {`).replace("#include <map_fragment>", `
  vec4 tarry = texture2D(map, vMapUv); float edge = vNear.x, tar = vNear.y, slab = vNear.z, aa = max(.02, fwidth(edge)), a2 = max(.02, fwidth(tar)), a3 = max(.02, fwidth(slab));
  float n1 = bit(vGo * 7.), n2 = bit(vGo * 11. + 31.), n3 = bit(vGo * 2.3 + 7.);
  vec3 earth = uDirt * (.93 + .12 * n3) * (n1 > .8 ? 1.16 : 1.) * (n2 > .86 ? .84 : 1.);
  // Tar where the roads are, also in the corners towards a yard, and earth where a track comes in.
  float isTar = smoothstep(.25 + n1 * .4, -.05, tar);
  vec3 c = mix(earth, tarry.rgb, isTar);
  // The white line follows the round corner, and stops where a track or a yard is open.
  float at = tar + .55, white = smoothstep(.12 + a2, .12, abs(at)) * smoothstep(-1.6, -.5, edge) * smoothstep(1.4, 3., slab) * (n2 > .93 ? .5 : 1.);
  c = mix(c, vec3(.92, .84, .68), white); paint = white;
  // A row of kerb stones around the floor of a yard.
  float kerb = smoothstep(.62 + a3, .62, abs(slab - .12)), joint = smoothstep(.04, .1, abs(fract(vGo.x * .37 + vGo.y * .47) - .5));
  c = mix(c, vec3(.5, .47, .5) * (.86 + .2 * n3) * mix(.72, 1., joint) * (slab > .5 ? .78 : 1.), kerb);
  float beside = clamp(1. - edge / 2.3, 0., 1.), stones = n1 > .62 ? .85 : .42; vec3 gravel = vec3(.39, .29, .17) * (n1 > .62 ? 1.45 : 1.) * (n2 > .8 ? .7 : 1.);
  float out_ = smoothstep(0., aa, edge) * (1. - kerb); c = mix(c, gravel, out_);
  diffuseColor.rgb *= c; diffuseColor.a *= vNear.w * mix(1., beside * beside * stones * 1.5, out_);`)
      .replace("#include <emissivemap_fragment>", "totalEmissiveRadiance *= paint * vec3(.92, .84, .68);");
  };
  m.customProgramCacheKey = () => "junctions";
}
