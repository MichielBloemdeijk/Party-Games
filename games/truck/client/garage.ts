import * as THREE from "three";
import { colorOf } from "../../../core/client/character.ts";
import { el } from "../../../core/client/dom.ts";
import { snapshot, studio } from "../../../core/client/portraits.ts";
import type { Content } from "../spec.ts";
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

/** Dresses what the menu made. Call it every frame: it does nothing when there is nothing new. */
export class Garage {
  private readonly menu = document.getElementById("menu")!;
  private img(kind: BodyName, color: string): HTMLImageElement {
    const i = el("img", { className: "tk-truck", alt: "" }); void picture(kind, color).then((url) => { if (url) i.src = url; }); return i;
  }
  update(content: Content, self: { cls: string; color: number } | undefined): void {
    if (!self || this.menu.hidden) return;
    // Whoever never chose has the truck that goes with their colour.
    const color = colorOf(self as never), mine = bodyOf(self), ids = Object.keys(content.classes);
    if (this.menu.dataset.page === "settings") this.menu.querySelectorAll<HTMLElement>(".kinds .kind").forEach((b, i) => {
      if (!ids[i]) return; b.classList.toggle("on", ids[i] === mine);
      if (b.dataset.truck === color) return; b.dataset.truck = color; b.querySelector(".tk-truck")?.remove(); b.prepend(this.img(bodyOf({ cls: ids[i], color: i }), color));
    });
    // The button that opens this page shows the truck that you have.
    const gear = this.menu.querySelector<HTMLElement>(".self.gear"); if (!gear || gear.dataset.truck === mine + color) return;
    gear.dataset.truck = mine + color; gear.querySelectorAll("svg, .tk-truck").forEach((e) => e.remove()); gear.prepend(this.img(mine, color));
    const name = gear.querySelector("b"); if (name) name.textContent = content.classes[mine]?.name ?? "Truck";
  }
}
