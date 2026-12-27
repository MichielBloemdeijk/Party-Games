import * as THREE from "three";
import { software, solid } from "../../../core/client/device.ts";
import type { StickerData } from "../stickers.ts";
import { COLS, ROWS, atlas, cellOf } from "./art.ts";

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

/** Cuts stickers out of the surface that they are on, and puts them all in one shape. */
export function cutOut(list: readonly Look[], on: readonly THREE.BufferGeometry[]): THREE.BufferGeometry | null {
  const pos: number[] = [], nor: number[] = [], uv: number[] = [];
  list.forEach((s, i) => {
    const n = unit([s.nx, s.nz, s.ny]), p: V3 = [s.x / 1000, s.z / 1000, s.y / 1000], [r, u] = axes(n, (s.turn / 256) * Math.PI * 2), half = s.size / 200, lift = 0.004 + i * 0.0004, cx = cellOf(s.art) % COLS, cy = Math.floor(cellOf(s.art) / COLS);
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
        if (a0 > 1 || a1 < -1 || b0 > 1 || b1 < -1 || c0 > 1 || c1 < -1) continue;
        for (let axis = 0; axis < 3 && poly.length; axis++) for (const side of [1, -1]) {
          const out: V3[] = [];
          poly.forEach((q, k) => {
            const o = poly[(k + 1) % poly.length], dq = 1 - q[axis] * side, d2 = 1 - o[axis] * side;
            if (dq >= 0) out.push(q);
            if (dq >= 0 !== d2 >= 0) { const f = dq / (dq - d2); out.push([q[0] + (o[0] - q[0]) * f, q[1] + (o[1] - q[1]) * f, q[2] + (o[2] - q[2]) * f]); }
          });
          poly = out;
        }
        for (let k = 1; k + 1 < poly.length; k++) for (const [a, b, c] of [poly[0], poly[k], poly[k + 1]]) {
          for (let x = 0; x < 3; x++) { pos.push(p[x] + r[x] * a * half + u[x] * b * half + n[x] * (c * DEEP + lift)); nor.push(N[t + x]); }
          uv.push((cx + (a + 1) / 2) / COLS, 1 - (cy + (1 - b) / 2) / ROWS);
        }
      }
    }
  });
  if (!pos.length) return null;
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  return g;
}
let ink: THREE.Material | null = null;
export function stickerInk(): THREE.Material {
  if (ink) return ink;
  const t = new THREE.CanvasTexture(atlas());
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = software ? 1 : 8;
  t.userData.keep = true;
  ink = solid({ map: t, transparent: true, depthWrite: false, roughness: 0.55, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  ink.userData.keep = true;
  return ink;
}
export function stickerMesh(g: THREE.BufferGeometry): THREE.Mesh { const m = new THREE.Mesh(g, stickerInk()); m.receiveShadow = true; m.renderOrder = 1; return m; }
