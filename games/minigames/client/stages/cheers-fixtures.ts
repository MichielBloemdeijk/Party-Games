import * as THREE from "three";
import { software, solid } from "../../../../core/client/device.ts";
import { bevel, puck, surface } from "../../../../core/client/surface.ts";
import type { Thing } from "../../schema.ts";
import { G, drawn, dyed, mat, put, still } from "../shapes.ts";
import { brass } from "./pub.ts";
import { crowd } from "./tavern.ts";

const walnut = surface("wood", { color: "#63352c", size: 0.26 });
const oak = surface("wood", { color: "#b86b3e", size: 0.23 });
const iron = mat("#2c2332", { metal: 0.45 });
const colors = solid({ vertexColors: true, roughness: 0.72 });

/** A draught tower and drip tray with the nozzle just outside the counter. */
export const NOZZLE = { y: 1.67, z: 0.39 };
export function draught(sign: THREE.SpriteMaterial): THREE.Group {
  const b = new THREE.Group();
  put(b, bevel(1.02, 0.065, 0.88, 0.03), iron, 0, 1.15, -0.22);
  for (let i = -3; i <= 3; i++) put(b, G.box, brass, 0.127 * i, 1.19, -0.06, [0.05, 0.018, 0.42]);
  put(b, puck(0.33, 0.1, 0.03, 16), brass, 0, 1.23, -0.39);
  put(b, puck(0.19, 0.8, 0.04, 14), brass, 0, 1.68, -0.39);
  put(b, puck(0.14, 0.94, 0.035, 14), brass, 0, 1.96, -0.03).rotation.x = Math.PI / 2;
  put(b, G.tube, brass, 0, 1.82, NOZZLE.z, [0.09, 0.3, 0.09]);
  still(b);
  b.userData.handle = put(b, puck(0.13, 0.5, 0.04, 12, 0.075), mat("#b63428"), 0, 2.26, 0.26);
  const marker = new THREE.Sprite(sign);
  marker.position.set(0, 2.63, -0.54); b.add(marker); b.userData.sign = marker;
  return b;
}

/** The same foam and glass shapes appear on the order ticket at each table. */
function ticket(number: number, mugs: number, active: boolean, mint: string): THREE.SpriteMaterial {
  const map = drawn(256, (g) => {
    const ink = "#211b2b", rim = active ? mint : "#efb86d";
    g.lineJoin = "round"; g.lineWidth = 9;
    g.fillStyle = active ? mint : ink; g.strokeStyle = active ? "#123237" : rim;
    g.beginPath(); g.arc(128, 99, 89, 0, Math.PI * 2); g.fill(); g.stroke();
    g.font = "900 146px Arial, sans-serif"; g.fillStyle = active ? "#0e3430" : "#ffebbe";
    g.textAlign = "center"; g.fillText(String(number), 128, 149);
    const w = 67 * mugs + 22;
    g.fillStyle = ink; g.strokeStyle = rim;
    g.beginPath(); g.roundRect(128 - w / 2, 163, w, 83, 27); g.fill(); g.stroke();
    for (let i = 0; i < mugs; i++) {
      const x = 122 + (i - (mugs - 1) / 2) * 67;
      g.lineWidth = 6; g.strokeStyle = "#fff4d5";
      g.beginPath(); g.roundRect(x + 10, 194, 19, 25, 6); g.stroke();
      g.fillStyle = "#ffa311"; g.beginPath(); g.roundRect(x - 20, 187, 39, 43, 6); g.fill(); g.stroke();
      g.fillStyle = "#fff4d5"; g.fillRect(x - 11, 198, 6, 21);
      for (const k of [-12, 0, 12]) { g.beginPath(); g.arc(x + k, k ? 188 : 185, k ? 10 : 12, 0, 7); g.fill(); }
    }
  });
  return new THREE.SpriteMaterial({ map, depthTest: !active, depthWrite: false, toneMapped: false });
}

/** The drinks land in front of the ticket and stay long enough to see the order served. */
export class DiningTable extends THREE.Group {
  private glasses = new THREE.Group();
  private start = new THREE.Vector3();
  private elapsed = Infinity;
  private card: THREE.Sprite;
  private base: THREE.SpriteMaterial;
  private goal: THREE.SpriteMaterial;

  constructor(t: Thing, readonly size: number, mint: string) {
    super();
    put(this, puck(0.44, 0.14, 0.03, 16, 0.55), walnut, 0, 0.07);
    put(this, puck(0.22, 0.72, 0.04, 16, 0.31), walnut, 0, 0.46);
    put(this, puck(t.r, 0.2, 0.04, 28), oak, 0, 0.86);
    put(this, G.tube, brass, 0, 0.84, 0, [t.r + 0.01, 0.055, t.r + 0.01]);
    still(this);
    this.base = ticket(t.n, size, false, mint);
    this.goal = ticket(t.n, size, true, mint);
    this.card = new THREE.Sprite(this.base);
    this.card.userData.free = () => { for (const m of [this.base, this.goal]) { m.map!.dispose(); m.dispose(); } };
    for (let i = 0; i < size; i++) {
      const x = (i - (size - 1) / 2) * 0.41;
      put(this.glasses, dyed(G.tube, "#ff991d"), colors, x, 0.2, 0, [0.17, 0.4, 0.17]);
      put(this.glasses, dyed(G.low, "#fff3c9"), colors, x, 0.42, 0, [0.18, 0.1, 0.18]);
      put(this.glasses, dyed(G.tube, "#ffdfb4"), colors, x, 0.03, 0, [0.18, 0.06, 0.18]);
    }
    this.add(this.card, still(this.glasses));
  }

  serve(x: number, y: number, z: number): void {
    this.start.set(x, y, z).sub(this.position);
    this.elapsed = 0;
  }

  show(active: boolean, time: number, dt: number): void {
    this.card.material = active ? this.goal : this.base;
    this.card.renderOrder = active ? 8 : 0;
    this.card.scale.setScalar(active ? 1.68 + Math.sin(time * 6) * 0.055 : 1.36);
    this.elapsed += dt;
    const k = Math.min(1, this.elapsed / 0.28);
    const size = 1 - THREE.MathUtils.smoothstep(this.elapsed, 1.3, 1.65);
    this.card.position.set(0, active ? 1.69 : 1.46, -0.5 * size * k);
    this.glasses.visible = size > 0;
    if (!this.glasses.visible) return;
    this.glasses.position.set(0, 0.97, 0.29).lerp(this.start, 1 - k);
    this.glasses.position.y += Math.sin(k * Math.PI) * 0.74;
    this.glasses.scale.setScalar(size * (1.37 - 0.37 * k));
  }
}

/** Guests use the tavern's faces but have separate feet, so their stride can follow their game speed. */
export function patron(t: Thing): THREE.Group {
  const n = t.n % 6, b = new THREE.Group();
  const shirt = ["#964047", "#554b68", "#965b36", "#91394f", "#3a5865", "#6f3533"][n];
  const skin = ["#edb380", "#a96f4a", "#f0bb9d", "#be8354", "#e7ad89", "#8c5132"][n];
  const hair = ["#40232d", "#241622", "#ad592a", "#5a3026", "#443147", "#272337"][n];
  const { mesh } = crowd([{ x: 0, y: 0, z: 0, pose: "float", shirt, skin, hair, cut: n }], true);
  mesh.castShadow = !software; b.add(mesh);
  const legs = [-1, 1].map((s) => {
    const leg = new THREE.Group(); b.add(leg);
    put(leg, dyed(G.tube, "#343042"), colors, 0, -0.21, 0, [0.11, 0.5, 0.115]);
    put(leg, dyed(G.low, "#261e2b"), colors, 0, -0.48, 0.05, [0.13, 0.085, 0.19]);
    leg.position.set(s * 0.14, 0.56, 0);
    return still(leg);
  });
  put(b, G.spot, mat("#280e1a", { clear: 0.42 }), 0, 0.016, 0, [t.r, 1, t.r + 0.09], false);
  b.userData.walk = (phase: number) => {
    mesh.position.y = 0.42 + Math.abs(Math.sin(phase)) * 0.065;
    mesh.rotation.z = Math.cos(phase) * 0.067;
    legs[0].rotation.x = Math.sin(phase) * 0.64;
    legs[1].rotation.x = -legs[0].rotation.x;
  };
  return b;
}
