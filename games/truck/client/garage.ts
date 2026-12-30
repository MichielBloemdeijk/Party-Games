import * as THREE from "three";
import { colorOf } from "../../../core/client/character.ts";
import { el } from "../../../core/client/dom.ts";
import type { Kit } from "../../../core/client/menu.ts";
import { snapshot, studio } from "../../../core/client/portraits.ts";
import { bodyOf, type BodyName } from "./bodies.ts";
import { cab } from "./cover.ts";

// Choosing a truck in the menu: a picture of each of them in your colour.

const W = 300, H = 200;
const done = new Map<string, Promise<string>>();
/** The same truck in the same colour is only drawn once. */
function picture(kind: BodyName, color: string): Promise<string> {
  const key = kind + color, old = done.get(key); if (old) return old;
  const made = snapshot(W * 2, H * 2, () => {
    const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(10.8, W / H, 0.1, 80); studio(scene);
    const truck = cab(kind, color); scene.add(truck);
    const box = new THREE.Box3().setFromObject(truck), mid = box.getCenter(new THREE.Vector3()), far = Math.max(1, box.getSize(new THREE.Vector3()).length() / 6.4);
    camera.position.set(mid.x + 14 * far, mid.y + 4.2 * far, mid.z + 13 * far); camera.lookAt(mid);
    return { scene, camera, done: () => truck.traverse((o) => { (o as THREE.Mesh).geometry?.dispose?.(); }) };
  }).then((b) => (b ? URL.createObjectURL(b) : ""));
  done.set(key, made); return made;
}

/** What the menu shows of every truck. Whoever never chose has the truck that goes with their colour. */
export const truckKit: Kit = {
  now: (self) => bodyOf(self),
  picture: (id, self) => { const i = el("img", { alt: "" }); void picture(bodyOf({ cls: id, color: 0 }), colorOf(self)).then((url) => { if (url) i.src = url; }); return i; },
};
