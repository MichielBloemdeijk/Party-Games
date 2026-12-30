import * as THREE from "three";
import { el } from "../../../../core/client/dom.ts";
import type { Kit } from "../../../../core/client/menu.ts";
import { snapshot, studio } from "../../../../core/client/portraits.ts";
import type { CarDef, Content } from "../../spec.ts";
import { portrait } from "../portrait.ts";

// Choosing a car in the menu: a picture of each car in your colour, with you in it, and what it is good at.

const W = 300, H = 168;
const done = new Map<string, Promise<string>>();
/** The same car in the same colour is only drawn once. */
function picture(cls: string, color: number, skin: string, look: string): Promise<string> {
  const key = [cls, color, skin, look].join(), old = done.get(key); if (old) return old;
  const made = snapshot(W * 2, H * 2, () => {
    const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(14.5, W / H, 0.1, 60); studio(scene);
    const car = portrait(cls, color, skin, { slide: -0.5 }); scene.add(car);
    const box = new THREE.Box3().setFromObject(car), mid = box.getCenter(new THREE.Vector3()); camera.position.set(mid.x + 9, mid.y + 3.4, mid.z + 8.6); camera.lookAt(mid.x, mid.y - 0.05, mid.z);
    return { scene, camera, done: () => car.traverse((o) => { (o as THREE.Mesh).geometry?.dispose?.(); }) };
  }).then((b) => (b ? URL.createObjectURL(b) : ""));
  done.set(key, made); return made;
}
const BARS: [string, (c: CarDef) => number][] = [["Speed", (c) => (c.top - 1) * 7], ["Start", (c) => (c.accel - 1) * 2.6], ["Grip", (c) => (c.grip - 1) * 2.6], ["Charge", (c) => (c.charge - 1) * 2.6]];

const img = (cls: string, color: number, skin: string, look: string): HTMLImageElement => { const i = el("img", { alt: "" }); void picture(cls, color, skin, look).then((url) => { if (url) i.src = url; }); return i; };
/** What the menu shows of every car. */
export const carKit = (content: () => Content): Kit => ({
  picture: (id, self) => img(id, self.color, self.skin, JSON.stringify((content().skins as Record<string, unknown>)[self.skin] ?? 0)),
  about: (id) => [el("div", { className: "race-bars" }, ...BARS.map(([name, f]) => { const bar = el("i"); bar.style.setProperty("--v", String(Math.max(0.12, Math.min(1, 0.55 + f(content().classes[id]))))); return el("span", {}, name, bar); }))],
});
