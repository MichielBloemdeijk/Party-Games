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
          uv.push((cx + (a + 1) / 2) / COLS, 1 - (cy + (1 - b) / 2) / ROWS);
          own.push(a, b, seed, since);
        }
      }
    }
  });
  if (!pos.length) return null;
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  if (!software) g.setAttribute("own", new THREE.Float32BufferAttribute(own, 4));
  return g;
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
    s.vertexShader = `attribute vec4 own; varying vec2 vOwn; flat varying vec2 vSeed;\n${s.vertexShader}`.replace("#include <begin_vertex>", "#include <begin_vertex>\nvOwn = own.xy; vSeed = own.zw;");
    s.fragmentShader = s.fragmentShader.replace("#include <map_pars_fragment>", `#include <map_pars_fragment>
      varying vec2 vOwn; flat varying vec2 vSeed; uniform float stuckTime; float vinylH = 0.;
      const vec2 CELLS = vec2(${COLS}., ${ROWS}.);
      float paperAt(vec2 d) { vec2 q = vOwn + d; float e = max(abs(q.x), abs(q.y)); return e < .985 ? texture2D(map, vMapUv + d * .5 / CELLS).a * smoothstep(.985, .95, e) : 0.; }
      float crease(vec2 q, float a, float o) { float d = dot(q, vec2(cos(a), sin(a))) - o + .06 * sin(q.x * 7. + q.y * 5. + a * 9.); return exp(-abs(d) * 26.); }`)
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
        vinylH = fold * .5 + loose * loose * 2.2 + .12 * sin(vOwn.x * 4. + sd) * sin(vOwn.y * 3.4 + sd * 2.);
        vec3 ink = T.rgb * (1.16 + .13 * rim - .1 * fold + .16 * loose);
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
function sheet(art: number, half: number, n: number): THREE.PlaneGeometry {
  const g = new THREE.PlaneGeometry(half * 2, half * 2, n, n), uv = g.attributes.uv as THREE.BufferAttribute, cx = cellOf(art) % COLS, cy = Math.floor(cellOf(art) / COLS), own = new Float32Array(uv.count * 4);
  for (let i = 0; i < uv.count; i++) { const x = uv.getX(i), y = uv.getY(i); uv.setXY(i, (cx + x) / COLS, 1 - (cy + 1 - y) / ROWS); own.set([x * 2 - 1, y * 2 - 1, 1.4, 0], i * 4); }
  g.setAttribute("own", new THREE.BufferAttribute(own, 4));
  return g;
}
const paper = software ? null : new THREE.MeshStandardMaterial({ color: "#f3efe6", roughness: 0.9, side: THREE.BackSide });
/** A sticker on its way: it flies to the wall and slaps on, or it is peeled off from a corner and floats away. */
export class Flap {
  private o = new THREE.Group();
  private g: THREE.PlaneGeometry;
  private rest: Float32Array;
  private t = 0;
  private half: number;
  private off: boolean;
  private far: number;
  constructor(to: THREE.Object3D, s: Look, off: boolean, far: number) {
    this.half = s.size / 200; this.off = off; this.far = far;
    this.g = sheet(s.art, this.half, software ? 4 : 14);
    this.rest = (this.g.attributes.position.array as Float32Array).slice();
    const n = unit([s.nx, s.nz, s.ny]), [r, u] = axes(n, (s.turn / 256) * Math.PI * 2), v = (a: V3) => new THREE.Vector3(...a);
    this.o.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(v(r), v(u), v(n)));
    this.o.position.set(s.x / 1000, s.z / 1000, s.y / 1000).addScaledVector(v(n), 0.012);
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
      const go = Math.min(1, t / 0.13), left = (1 - go) ** 1.6, hit = Math.max(0, t - 0.13), wob = Math.exp(-hit * 13) * Math.sin(hit * 46) * (hit ? 1 : 0), big = 1 + left * 0.5 + wob * 0.07;
      for (let i = 0; i < P.count; i++) { const x = R[i * 3] / h, y = R[i * 3 + 1] / h; P.setXYZ(i, x * h * big, y * h * (1 + left * 0.5 - wob * 0.05), left * (0.42 + h * 0.6 * (y + 1) ** 2) + Math.max(0, Math.exp(-hit * 11) * (hit ? 1 : 0) * h * 0.13 * (x * x + y * y - 0.35))); }
      if (was < 0.12 && t >= 0.12) slap(this.far, h);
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
export const SLAP = 0.44;
let behind: THREE.Material | null = null;
function underside(): THREE.Material {
  if (behind) return behind;
  const m = paper!.clone();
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
