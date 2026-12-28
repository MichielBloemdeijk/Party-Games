import * as THREE from "three";
import { software, solid } from "../../../core/client/device.ts";
import type { StickerData } from "../stickers.ts";
import { COLS, ROWS, atlas, cellOf } from "./art.ts";
import { dress } from "./craft.ts";
import { slap, unpeel } from "./sounds.ts";

type V3 = [number, number, number];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: V3): V3 => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
/** What a sticker needs to be drawn, in the space of Three.js. */
export type Look = Pick<StickerData, "art" | "size" | "turn" | "x" | "y" | "z" | "nx" | "ny" | "nz">;

/** The two directions of a sticker: to its right, and to its top. */
export function axes(n: V3, turn: number): [right: V3, up: V3] {
  const flat = Math.abs(n[1]) > 0.75, base: V3 = flat ? [0, 0, 1] : [0, 1, 0], up0 = unit([base[0] - n[0] * dot(base, n), base[1] - n[1] * dot(base, n), base[2] - n[2] * dot(base, n)]), right0 = cross(up0, n), c = Math.cos(turn), s = Math.sin(turn);
  return [[right0[0] * c + up0[0] * s, right0[1] * c + up0[1] * s, right0[2] * c + up0[2] * s], [up0[0] * c - right0[0] * s, up0[1] * c - right0[1] * s, up0[2] * c - right0[2] * s]];
}
/** How deep a sticker looks for something to stick to, so it also folds over edges. */
const DEEP = 0.17;

/** Room around a sticker for its shadow. */
const EDGE = software ? 1 : 1.16;
/** Cuts stickers out of the surface that they are on, and puts them all in one shape. `born` says when one shows up, in seconds of `STUCK.time`. */
export function cutOut(list: readonly Look[], on: readonly THREE.BufferGeometry[], born?: (i: number) => number): THREE.BufferGeometry | null {
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], own: number[] = [];
  list.forEach((s, i) => {
    const n = unit([s.nx, s.nz, s.ny]), p: V3 = [s.x / 1000, s.z / 1000, s.y / 1000], [r, u] = axes(n, (s.turn / 256) * Math.PI * 2), half = s.size / 200, seed = 1 + ((Math.abs(s.x * 7 + s.y * 13 + s.z * 29 + s.art * 31) % 97) / 98), since = born?.(i) ?? 0, lift = 0.004 + i * 0.0004, cx = cellOf(s.art) % COLS, cy = Math.floor(cellOf(s.art) / COLS);
    const post = on.map((g) => g.userData.post as { x: number; z: number; r: number } | undefined).find((q) => q && Math.abs(n[1]) < 0.4 && Math.hypot(p[0] - q.x, p[2] - q.z) < q.r + 0.05);
    if (post) { around({ pos, nor, uv, own }, post, { p, r, u, n, half, seed, since, lift, cx, cy }); return; }
    const first = pos.length / 3; let low = 9, high = -9;
    for (const g of on) {
      const P = g.attributes.position.array as Float32Array, N = g.attributes.normal.array as Float32Array;
      for (let t = 0; t < P.length; t += 9) {
        // Only what faces you gets the sticker, not the other side of the wall.
        if (N[t] * n[0] + N[t + 1] * n[1] + N[t + 2] * n[2] < 0.15) continue;
        let poly: V3[] = [], a0 = 9, a1 = -9, b0 = 9, b1 = -9, c0 = 9, c1 = -9;
        for (let k = 0; k < 9; k += 3) {
          const d: V3 = [P[t + k] - p[0], P[t + k + 1] - p[1], P[t + k + 2] - p[2]], a = dot(d, r) / half, b = dot(d, u) / half, c = dot(d, n) / DEEP;
          poly.push([a, b, c]);
          a0 = Math.min(a0, a); a1 = Math.max(a1, a); b0 = Math.min(b0, b); b1 = Math.max(b1, b); c0 = Math.min(c0, c); c1 = Math.max(c1, c);
        }
        if (a0 > EDGE || a1 < -EDGE || b0 > EDGE || b1 < -EDGE || c0 > 1 || c1 < -1) continue;
        for (let axis = 0; axis < 3 && poly.length; axis++) for (const side of [1, -1]) {
          const out: V3[] = [], end = axis < 2 ? EDGE : 1;
          poly.forEach((q, k) => {
            const o = poly[(k + 1) % poly.length], dq = end - q[axis] * side, d2 = end - o[axis] * side;
            if (dq >= 0) out.push(q);
            if (dq >= 0 !== d2 >= 0) { const f = dq / (dq - d2); out.push([q[0] + (o[0] - q[0]) * f, q[1] + (o[1] - q[1]) * f, q[2] + (o[2] - q[2]) * f]); }
          });
          poly = out;
        }
        for (let k = 1; k + 1 < poly.length; k++) for (const [a, b, c] of [poly[0], poly[k], poly[k + 1]]) {
          for (let x = 0; x < 3; x++) { pos.push(p[x] + r[x] * a * half + u[x] * b * half + n[x] * (c * DEEP + lift)); nor.push(N[t + x]); }
          if (Math.abs(a) < 0.96 && Math.abs(b) < 0.96) { low = Math.min(low, c * DEEP); high = Math.max(high, c * DEEP); }
          uv.push((cx + (a + 1) / 2) / COLS, 1 - (cy + (1 - b) / 2) / ROWS);
          own.push(a, b, seed, since);
        }
      }
    }
    // Over a frame or a pipe it hangs from edge to edge, like real vinyl. A deep gap it can't bridge.
    if (!software && high - low > 0.02) hung({ pos, nor, uv, own }, first, { p, r, u, n, half, seed, since, lift, cx, cy });
  });
  if (!pos.length) return null;
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  if (!software) g.setAttribute("own", new THREE.Float32BufferAttribute(own, 4));
  return g;
}
interface Out { pos: number[]; nor: number[]; uv: number[]; own: number[] }
interface Place { p: V3; r: V3; u: V3; n: V3; half: number; seed: number; since: number; lift: number; cx: number; cy: number }
/** Around a post a sticker goes all the way, as far as it reaches. */
function around(o: Out, post: { x: number; z: number; r: number }, s: Place): void {
  const N = software ? 6 : Math.max(10, Math.min(20, Math.round(s.half * 60))), a0 = Math.atan2(s.p[2] - post.z, s.p[0] - post.x), R = post.r + s.lift;
  const put = (x: number, y: number) => {
    const a = ((x / N) * 2 - 1) * EDGE, b = (1 - (y / N) * 2) * EDGE, dx = (s.r[0] * a + s.u[0] * b) * s.half, dy = (s.r[1] * a + s.u[1] * b) * s.half, dz = (s.r[2] * a + s.u[2] * b) * s.half;
    // How far it goes sideways becomes how far it goes around.
    const side = dx * -Math.sin(a0) + dz * Math.cos(a0), t = a0 + side / post.r, c = Math.cos(t), q = Math.sin(t);
    o.pos.push(post.x + c * R, s.p[1] + dy, post.z + q * R); o.nor.push(c, 0, q); o.uv.push((s.cx + (a + 1) / 2) / COLS, 1 - (s.cy + (1 - b) / 2) / ROWS); o.own.push(a, b, s.seed, s.since);
  };
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) for (const [a, b] of [[0, 0], [0, 1], [1, 0], [1, 0], [0, 1], [1, 1]]) put(x + a, y + b);
}
function hung(o: Out, first: number, s: Place): void {
  const N = Math.max(8, Math.min(18, Math.round(s.half * 40))), w = N + 1, G = EDGE, bed = field(o.pos, o.own, first, s.p, s.n, N, G).h, h = bed.slice(), wall = bed.slice(), at = (x: number, y: number) => y * w + x;
  for (let y = 0; y < w; y++) for (let x = 0; x < w; x++) for (const [dx, dy] of [[1, 0], [0, 1]]) { if (x + dx > N || y + dy > N) continue; const a = bed[at(x, y)], b = bed[at(x + dx, y + dy)]; if (a > -8 && b > -8 && Math.abs(a - b) > 0.095) return; }
  // A few rounds of pulling it straight, but never through what is under it.
  for (let k = 0; k < 5; k++) for (let y = 0; y < w; y++) for (let x = 0; x < w; x++) { const i = at(x, y); if (bed[i] < -8) continue; let sum = 0, c = 0; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X > N || Y > N || bed[at(X, Y)] < -8) continue; sum += h[at(X, Y)]; c++; } if (c) wall[i] = Math.max(bed[i], sum / c); if (x === N) for (let q = 0; q < w; q++) h[at(q, y)] = wall[at(q, y)]; }
  o.pos.length = o.nor.length = first * 3; o.uv.length = first * 2; o.own.length = first * 4;
  const step = (2 * G * s.half) / N, q = (x: number, y: number) => { const i = at(Math.max(0, Math.min(N, x)), Math.max(0, Math.min(N, y))); return h[i] < -8 ? null : h[i]; };
  const put = (x: number, y: number) => {
    const a = ((x / N) * 2 - 1) * G, b = (1 - (y / N) * 2) * G, c = q(x, y)!, l = q(x - 1, y) ?? c, r = q(x + 1, y) ?? c, d = q(x, y + 1) ?? c, t = q(x, y - 1) ?? c, sx = (l - r) / (2 * step), sy = (d - t) / (2 * step), k = 1 / Math.hypot(sx, sy, 1);
    for (let i = 0; i < 3; i++) { o.pos.push(s.p[i] + s.r[i] * a * s.half + s.u[i] * b * s.half + s.n[i] * (c + s.lift)); o.nor.push((s.r[i] * sx + s.u[i] * sy + s.n[i]) * k); }
    o.uv.push((s.cx + (a + 1) / 2) / COLS, 1 - (s.cy + (1 - b) / 2) / ROWS); o.own.push(a, b, s.seed, s.since);
  };
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { if ([[0, 0], [1, 0], [0, 1], [1, 1]].some(([a, b]) => h[at(x + a, y + b)] < -8)) continue; for (const [a, b] of [[0, 0], [0, 1], [1, 0], [1, 0], [0, 1], [1, 1]]) put(x + a, y + b); }
}
/** The clock of everything that is stuck, in seconds. */
export const STUCK = { time: { value: 0 } };
/** Vinyl: a thick white edge that catches the light, a shadow underneath, one corner that comes loose, and a few creases. */
function vinyl(m: THREE.Material): THREE.Material {
  dress(m);
  if (software) return m;
  const before = m.onBeforeCompile;
  m.onBeforeCompile = (s, r) => {
    before.call(m, s, r);
    s.uniforms.stuckTime = STUCK.time;
    s.vertexShader = `attribute vec4 own; varying vec2 vOwn; flat varying vec2 vSeed;\n${s.vertexShader}`.replace("#include <begin_vertex>", "#include <begin_vertex>\nvOwn = own.xy; vSeed = own.zw;")
      // Thick vinyl: seams, stitches and patches that stand out less than this stay under it.
      .replace("#include <project_vertex>", "#include <project_vertex>\n{ float far = length(mvPosition.xyz); vec4 q = projectionMatrix * vec4(mvPosition.xyz * (1. - min(.024 / far, .4)), 1.); gl_Position.z = q.z / q.w * gl_Position.w; }");
    s.fragmentShader = s.fragmentShader.replace("#include <map_pars_fragment>", `#include <map_pars_fragment>
      varying vec2 vOwn; flat varying vec2 vSeed; uniform float stuckTime; float vinylH = 0.;
      const vec2 CELLS = vec2(${COLS}., ${ROWS}.);
      float paperAt(vec2 d) { vec2 q = vOwn + d; float e = max(abs(q.x), abs(q.y)); return e < .985 ? texture2D(map, vMapUv + d * .5 / CELLS).a * smoothstep(.985, .95, e) : 0.; }
      float crease(vec2 q, float a, float o) { float d = dot(q, vec2(cos(a), sin(a))) - o + .06 * sin(q.x * 7. + q.y * 5. + a * 9.); return exp(-d * d * 90.); }`)
      .replace("#include <map_fragment>", `
      if (vSeed.x < .5) {
        #include <map_fragment>
      } else {
        if (stuckTime < vSeed.y) discard;
        float sd = (vSeed.x - 1.) * 98., an = 1.5708 * floor(mod(sd, 4.)) + .55 + .5 * fract(sd * .37);
        vec2 dir = vec2(cos(an), sin(an)); float loose = smoothstep(.62, 1.22, dot(vOwn, dir));
        vec4 T = max(abs(vOwn.x), abs(vOwn.y)) < .985 ? texture2D(map, vMapUv) : vec4(1., 1., 1., 0.); T.a *= smoothstep(.985, .95, max(abs(vOwn.x), abs(vOwn.y)));
        vec2 fall = vec2(-.018, .034) * (1. + 2.6 * loose); float wide = .02 + .06 * loose;
        float sh = (paperAt(fall) * 2. + paperAt(fall + vec2(wide, 0.)) + paperAt(fall - vec2(wide, 0.)) + paperAt(fall + vec2(0., wide)) + paperAt(fall - vec2(0., wide))) / 6.;
        float rim = paperAt(vec2(.022, -.03)) - paperAt(vec2(-.022, .03));
        float fold = crease(vOwn, an + .5, .34 + .3 * fract(sd * .71)) * smoothstep(-.2, .5, dot(vOwn, dir)) + .5 * crease(vOwn, an + 2.1, .5 * fract(sd * .13));
        vinylH = fold * .16 + loose * loose * 2.2 + .12 * sin(vOwn.x * 4. + sd) * sin(vOwn.y * 3.4 + sd * 2.);
        vec3 ink = T.rgb * (1.16 + .13 * rim - .05 * fold + .16 * loose);
        float a = T.a + (1. - T.a) * sh * mix(.42, .3, loose);
        diffuseColor *= vec4(mix(vec3(.02, .01, .05), ink, T.a / max(a, .001)), a);
      }`)
      .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
      if (vSeed.x > .5) { float s1 = dFdx(vinylH) * .035, s2 = dFdy(vinylH) * .035; vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), r1 = cross(sy, normal), r2 = cross(normal, sx); float det = dot(sx, r1); normal = normalize(abs(det) * normal - sign(det) * (s1 * r1 + s2 * r2)); }`);
  };
  m.customProgramCacheKey = () => "vinyl";
  return m;
}
/** A flat piece of vinyl with one sticker on it. */
export function sheet(art: number, half: number, n: number): THREE.PlaneGeometry {
  const g = new THREE.PlaneGeometry(half * 2, half * 2, n, n), uv = g.attributes.uv as THREE.BufferAttribute, cx = cellOf(art) % COLS, cy = Math.floor(cellOf(art) / COLS), own = new Float32Array(uv.count * 4);
  for (let i = 0; i < uv.count; i++) { const x = uv.getX(i), y = uv.getY(i); uv.setXY(i, (cx + x) / COLS, 1 - (cy + 1 - y) / ROWS); own.set([x * 2 - 1, y * 2 - 1, 1.4, 0], i * 4); }
  g.setAttribute("own", new THREE.BufferAttribute(own, 4));
  return g;
}
const paper = software ? null : new THREE.MeshStandardMaterial({ color: "#f3efe6", roughness: 0.9, side: THREE.BackSide });
/** Where every point of a sheet ends up: how high above the wall (or -9 where there is nothing), and how far to its right and its top. */
function field(P: ArrayLike<number>, O: ArrayLike<number>, first: number, at: V3, N: V3, n: number, edge: number, R?: V3, U?: V3): { h: Float32Array; x: Float32Array; y: Float32Array } {
  const w = n + 1, h = new Float32Array(w * w).fill(-9), X = new Float32Array(w * w), Y = new Float32Array(w * w);
  for (let t = first; t < P.length / 3; t += 3) {
    const [a, b, c] = [t, t + 1, t + 2].map((k) => { const d: V3 = [P[k * 3] - at[0], P[k * 3 + 1] - at[1], P[k * 3 + 2] - at[2]]; return [((O[k * 4] / edge + 1) / 2) * n, ((1 - O[k * 4 + 1] / edge) / 2) * n, dot(d, N), R ? dot(d, R) : 0, U ? dot(d, U) : 0]; }), area = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]);
    if (Math.abs(area) < 1e-9) continue;
    const x0 = Math.max(0, Math.ceil(Math.min(a[0], b[0], c[0]) - 0.01)), x1 = Math.min(n, Math.floor(Math.max(a[0], b[0], c[0]) + 0.01)), y0 = Math.max(0, Math.ceil(Math.min(a[1], b[1], c[1]) - 0.01)), y1 = Math.min(n, Math.floor(Math.max(a[1], b[1], c[1]) + 0.01));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const u = ((b[0] - x) * (c[1] - y) - (c[0] - x) * (b[1] - y)) / area, q = ((c[0] - x) * (a[1] - y) - (a[0] - x) * (c[1] - y)) / area, r = 1 - u - q, i = y * w + x, v = u * a[2] + q * b[2] + r * c[2];
      if (u > -0.02 && q > -0.02 && r > -0.02 && v > h[i]) { h[i] = v; X[i] = u * a[3] + q * b[3] + r * c[3]; Y[i] = u * a[4] + q * b[4] + r * c[4]; }
    }
  }
  return { h, x: X, y: Y };
}
/** What happens around a sticker when it hits the wall: dust, and a small shock. `right` and `up` are as long as half of it. */
export type Thump = (at: THREE.Vector3, right: THREE.Vector3, up: THREE.Vector3, n: THREE.Vector3, half: number, far: number) => void;
/** A sticker on its way: it flies to the wall and slaps on, or it is peeled off from a corner and floats away. */
export class Flap {
  private o = new THREE.Group();
  private g: THREE.PlaneGeometry;
  private rest: Float32Array;
  private t = 0;
  private half: number;
  private off: boolean;
  private far: number;
  private bed: ReturnType<typeof field> | null = null;
  private thump: Thump | null;
  constructor(to: THREE.Object3D, s: Look, off: boolean, far: number, wall: THREE.BufferGeometry | null = null, thump: Thump | null = null) {
    this.thump = thump;
    this.half = s.size / 200; this.off = off; this.far = far;
    this.g = sheet(s.art, this.half, software ? 4 : 18);
        this.rest = (this.g.attributes.position.array as Float32Array).slice();
    const n = unit([s.nx, s.nz, s.ny]), [r, u] = axes(n, (s.turn / 256) * Math.PI * 2), v = (a: V3) => new THREE.Vector3(...a);
    // So that it bends around a post and over an edge from the first moment.
    if (wall) { if (wall.attributes.own) this.bed = field(wall.attributes.position.array, wall.attributes.own.array, 0, [s.x / 1000, s.z / 1000, s.y / 1000], n, software ? 4 : 18, 1, r, u); wall.dispose(); }
    this.o.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(v(r), v(u), v(n)));
    this.o.position.set(s.x / 1000, s.z / 1000, s.y / 1000).addScaledVector(v(n), 0.008);
    const m = new THREE.Mesh(this.g, stickerInk());
    m.renderOrder = 2; m.castShadow = !software;
    this.o.add(m);
    if (paper) { const back = new THREE.Mesh(this.g, underside()); back.renderOrder = 2; this.o.add(back); }
    to.add(this.o);
    this.tick(0);
    if (off) unpeel(far, this.half);
  }
  /** Returns false when it is done. */
  tick(dt: number): boolean {
    const was = this.t, t = (this.t += dt), P = this.g.attributes.position as THREE.BufferAttribute, h = this.half, R = this.rest;
    if (this.off) {
      // The front runs from the top right corner over the sticker, and everything behind it rolls up.
      const f = h * (1.5 - Math.min(1, t / 0.42) ** 1.4 * 3), r = h * 0.55, up = Math.max(0, t - 0.32);
      for (let i = 0; i < P.count; i++) {
        const x = R[i * 3], y = R[i * 3 + 1], q = (x + y) * 0.7071, k = q - f;
        if (k <= 0) { P.setXYZ(i, x, y, 0); continue; }
        const a = Math.min(k / r, 2.6), end = f + r * Math.sin(a) + (k - a * r) * Math.cos(a), d = (end - q) * 0.7071;
        P.setXYZ(i, x + d, y + d, r * (1 - Math.cos(a)) + (k - a * r) * Math.sin(a));
      }
      const m = this.o.children[0];
      for (const c of this.o.children) { c.position.set(up * h * 0.8, up * 0.5 - up * up * 3.4, up * 0.9); c.rotation.set(up * 3, up * 1.4, up * 1.8); c.scale.setScalar(Math.max(0.001, 1 - Math.max(0, up - 0.25) * 2.4)); }
      if (m.scale.x < 0.02) return this.end();
    } else {
      // It hangs a hand away from the wall, smacks down in a blink, gets wide, and a wave runs to its edges. The corners settle last.
      const go = Math.min(1, Math.max(0, t - HANG) / DOWN), left = 1 - go * go, hit = Math.max(0, t - HANG - DOWN), on = hit ? 1 : 0, wide = 1 + left * 0.08 + on * Math.exp(-hit * 11) * Math.cos(hit * 27) * 0.13, tall = 1 + left * 0.08 + on * Math.exp(-hit * 11) * Math.cos(hit * 27 + 0.5) * 0.11;
      for (let i = 0; i < P.count; i++) {
        const x = R[i * 3] / h, y = R[i * 3 + 1] / h, r = Math.hypot(x, y), wave = on * Math.exp(-hit * 6.5) * Math.max(0, Math.sin(r * 8 - hit * 42)) * (0.35 + r) * 0.1, curl = on * Math.exp(-hit * 5) * Math.max(0, r - 0.72) ** 1.5 * (0.75 + 0.3 * Math.sin(hit * 34 + x * 3)), bow = left * (0.1 + h * 0.28 + h * 0.34 * (y + 0.6) ** 2);
        const b = this.bed, k = b && b.h[i] > -8 ? 1 - left : 0;
        P.setXYZ(i, x * h * wide + k * ((b?.x[i] ?? 0) - x * h), y * h * tall + k * ((b?.y[i] ?? 0) - y * h), k * (b?.h[i] ?? 0) + bow + (wave + curl) * h);
      }
      if (was < HANG + DOWN && t >= HANG + DOWN) { slap(this.far, h); const o = this.o, p = o.parent!; p.updateWorldMatrix(true, false); const m = new THREE.Matrix4().copy(p.matrixWorld).multiply(o.matrix), e = [0, 1, 2].map((k) => new THREE.Vector3().setFromMatrixColumn(m, k)); o.updateMatrix(); this.thump?.(new THREE.Vector3().setFromMatrixPosition(m), e[0].multiplyScalar(h), e[1].multiplyScalar(h), e[2].normalize(), h, this.far); }
      if (t > SLAP) return this.end();
    }
    P.needsUpdate = true;
    this.g.computeVertexNormals();
    return true;
  }
  stop(): void { this.end(); }
  private end(): false { this.o.removeFromParent(); this.g.dispose(); return false; }
}
/** How long it takes until the real one is there. */
const HANG = 0.05, DOWN = 0.08;
export const SLAP = 0.72;
let behind: THREE.Material | null = null;
export function underside(): THREE.Material {
  if (behind) return behind;
  const m = (paper ?? new THREE.MeshStandardMaterial({ color: "#f3efe6", roughness: 0.9, side: THREE.BackSide })).clone();
  m.map = (stickerInk() as THREE.MeshStandardMaterial).map; m.alphaTest = 0.5; m.userData.keep = true;
  // Only the shape of the picture counts: the back is plain paper.
  m.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace("#include <map_fragment>", "diffuseColor.a *= texture2D(map, vMapUv).a;"); };
  return (behind = m);
}
/** A sticker on somebody: bent around a head or a chest. */
export function patch(s: Look, bend: number): THREE.Mesh {
  const n = unit([s.nx, s.ny, s.nz]), h = s.size / 200, g = sheet(s.art, h, 6), P = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i); P.setZ(i, 0.006 - (x * x + y * y) / (2 * bend)); }
  g.computeVertexNormals();
  const [r, u] = axes(n, (s.turn / 256) * Math.PI * 2), v = (a: V3) => new THREE.Vector3(...a), m = new THREE.Mesh(g, stickerInk());
  m.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(v(r), v(u), v(n)));
  m.position.set(s.x / 1000, s.y / 1000, s.z / 1000);
  m.renderOrder = 2; m.userData.skip = true;
  return m;
}
let ink: THREE.Material | null = null;
export function stickerInk(): THREE.Material {
  if (ink) return ink;
  const t = new THREE.CanvasTexture(atlas());
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = software ? 1 : 8;
  t.userData.keep = true;
  ink = vinyl(solid({ map: t, transparent: true, depthWrite: false, roughness: 0.36, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  ink.userData.keep = true;
  return ink;
}
export function stickerMesh(g: THREE.BufferGeometry): THREE.Mesh { const m = new THREE.Mesh(g, stickerInk()); m.receiveShadow = true; m.renderOrder = 1; return m; }
