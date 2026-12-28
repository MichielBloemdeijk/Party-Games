import * as THREE from "three";
import { ModernBody } from "../../../core/client/models.ts";
import type { SkinDef } from "../../../core/shared/common.ts";
import { patch, type Look } from "./stickers.ts";

// Stickers on people. They hang on the head or on the chest, and move along with it.

export type WornLook = Look & { on: number };
/** What a sticker can hang on: 0 is the chest, 1 is the head. */
const BONES = ["chest", "head"], BEND = [0.3, 0.42];
const boneOf = (o: THREE.Object3D, on: number) => o.getObjectByName(BONES[on]) ?? o.getObjectByName("spine") ?? o;
const patches = new WeakMap<THREE.Object3D, { key: string; list: THREE.Mesh[] }>();
/** Puts the stickers of somebody on their body. Cheap when nothing changed. */
export function dressUp(body: THREE.Object3D, worn: Iterable<WornLook>): void {
  const all = [...worn], old = patches.get(body), key = all.map((w) => [w.art, w.on, w.x, w.y, w.z, w.turn, w.size].join()).join(";");
  if ((old?.key ?? "") === key) return;
  for (const m of old?.list ?? []) { m.removeFromParent(); m.geometry.dispose(); }
  const s = new THREE.Vector3();
  body.updateMatrixWorld(true);
  patches.set(body, { key, list: all.map((w, i) => { const b = boneOf(body, w.on), m = patch(w, BEND[w.on] ?? 0.3); m.scale.setScalar(1 / (b.getWorldScale(s).x || 1)); m.renderOrder = 2 + i; b.add(m); return m; }) });
}
export interface Spot { on: number; x: number; y: number; z: number; nx: number; ny: number; nz: number; far: number }
/** Where a ray hits somebody, for a sticker: a place on their head or chest. */
export function spotOn(body: THREE.Object3D, ray: THREE.Raycaster): Spot | null {
  body.updateMatrixWorld(true);
  const old = patches.get(body)?.list ?? [];
  const h = ray.intersectObject(body, true).find((q) => q.face && !old.includes(q.object as THREE.Mesh) && q.object.visible);
  if (!h) return null;
  const head = boneOf(body, 1); let on = 0;
  for (let o: THREE.Object3D | null = h.object; o; o = o.parent) if (o === head) on = 1;
  const b = boneOf(body, on), at = b.worldToLocal(h.point.clone());
  // Round like the one it sits on: straight out of the middle, but never up.
  const mid = b.getWorldPosition(new THREE.Vector3()); if (on) mid.y += 0.2;
  const n = h.point.clone().sub(mid); n.y *= 0.4; n.normalize();
  const to = n.applyQuaternion(b.getWorldQuaternion(new THREE.Quaternion()).invert());
  return { on, x: Math.round(at.x * 1000), y: Math.round(at.y * 1000), z: Math.round(at.z * 1000), nx: Math.round(to.x * 127), ny: Math.round(to.y * 127), nz: Math.round(to.z * 127), far: h.distance };
}
let doll: { key: string; body: ModernBody } | null = null;
/** A place on yourself, somewhere at the front. You can't see yourself, so this one is by feel. */
export function spotOnMe(color: string, skin: SkinDef, head: boolean): Spot | null {
  const key = color + JSON.stringify(skin);
  if (doll?.key !== key) { doll?.body.dispose(); doll = { key, body: new ModernBody(color, skin) }; for (let i = 0; i < 6; i++) doll.body.pose({ dt: 0.1, aim: 0, vx: 0, vy: 0, dashing: false, dashDir: 0, fall: 0, flash: 0, kick: 0, reloading: false, cheer: false, size: 1 } as never); }
  for (let i = 0; i < 12; i++) {
    const ray = new THREE.Raycaster(new THREE.Vector3(4, (head ? 1.42 : 0.82) + (Math.random() - 0.5) * (head ? 0.34 : 0.2), (Math.random() - 0.5) * (head ? 0.44 : 0.26)), new THREE.Vector3(-1, 0, 0)), s = spotOn(doll.body.obj, ray);
    if (s && s.on === Number(head)) return s;
  }
  return null;
}
