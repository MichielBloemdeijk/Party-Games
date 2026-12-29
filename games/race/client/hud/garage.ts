import * as THREE from "three";
import { el } from "../../../../core/client/dom.ts";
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

/** Dresses what the menu made. Call it every frame: it does nothing when there is nothing new. */
export class Garage {
  private readonly menu = document.getElementById("menu")!;
  private img(cls: string, color: number, skin: string, look: string): HTMLImageElement {
    const i = el("img", { className: "race-car", alt: "" }); void picture(cls, color, skin, look).then((url) => { if (url) i.src = url; }); return i;
  }
  update(content: Content, self: { cls: string; color: number; skin: string } | undefined): void {
    if (!self || this.menu.hidden) return;
    const look = JSON.stringify((content.skins as Record<string, unknown>)[self.skin] ?? 0), key = `${self.color} ${self.skin}${look.length} `, ids = Object.keys(content.classes);
    if (this.menu.dataset.page === "settings") this.menu.querySelectorAll<HTMLElement>(".kinds .kind").forEach((b, i) => {
      const id = ids[i], c = content.classes[id]; if (!c || b.dataset.car === key) return; b.dataset.car = key; b.querySelectorAll(".race-car, .race-bars").forEach((e) => e.remove());
      b.prepend(this.img(id, self.color, self.skin, look)); b.append(el("div", { className: "race-bars" }, ...BARS.map(([name, f]) => { const bar = el("i"); bar.style.setProperty("--v", String(Math.max(0.12, Math.min(1, 0.55 + f(c))))); return el("span", {}, name, bar); })));
    });
    // The button that opens this page shows the car that you have.
    const gear = this.menu.querySelector<HTMLElement>(".self.gear"), mine = key + self.cls;
    if (gear && gear.dataset.car !== mine) { gear.dataset.car = mine; gear.querySelectorAll("svg, .race-car").forEach((e) => e.remove()); gear.prepend(this.img(self.cls, self.color, self.skin, look)); }
  }
}
