import * as THREE from "three";
import { solid } from "../../../core/client/device.ts";
import type { Body, Pose } from "../../../core/client/look.ts";

let sheet: THREE.BufferGeometry | null = null;
const ball = new THREE.SphereGeometry(1, 14, 10);
/** A bedsheet with a wavy hem. */
function sheetGeometry(): THREE.BufferGeometry {
  if (sheet) return sheet;
  const side = [[0.001, 1.5], [0.2, 1.47], [0.37, 1.36], [0.47, 1.18], [0.5, 0.95], [0.52, 0.65], [0.57, 0.35], [0.64, 0.12]].map(([x, y]) => new THREE.Vector2(x, y)).reverse();
  sheet = new THREE.LatheGeometry(side, 30);
  const p = sheet.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const low = Math.max(0, 1 - p.getY(i) / 0.5), wave = Math.sin(Math.atan2(p.getZ(i), p.getX(i)) * 6);
    p.setXYZ(i, p.getX(i) * (1 + low * wave * 0.09), p.getY(i) + low * wave * 0.1, p.getZ(i) * (1 + low * wave * 0.09));
  }
  sheet.computeVertexNormals();
  return sheet;
}

/** What is left of a knocked-out player in the modern look. */
export class ModernGhost implements Body {
  readonly obj = new THREE.Group();
  private inner = new THREE.Group();
  private cloth: THREE.Material;
  private dark = new THREE.MeshBasicMaterial({ color: "#10142a", transparent: true, opacity: 0.85 });
  private edge: THREE.Material | null = null;
  private mouth: THREE.Mesh;
  private time = Math.random() * 9;
  private boo = 0;

  constructor(color: string, mine: boolean) {
    const c = new THREE.Color(color);
    this.cloth = solid({ color: c.clone().lerp(new THREE.Color("#ffffff"), 0.45), emissive: c, emissiveIntensity: 0.3, roughness: 0.6, transparent: true, opacity: mine ? 0.9 : 0.5 });
    // Your own has a dark edge, so that you find yourself above a busy floor.
    if (mine) { this.edge = new THREE.MeshBasicMaterial({ color: "#10142a", side: THREE.BackSide }); const e = new THREE.Mesh(sheetGeometry(), this.edge); e.scale.set(1.13, 1.05, 1.13); this.inner.add(e); }
    this.inner.add(new THREE.Mesh(sheetGeometry(), this.cloth));
    const spot = (x: number, y: number, z: number, sx: number, sy: number) => { const m = new THREE.Mesh(ball, this.dark); m.position.set(x, y, z); m.scale.set(sx, sy, 0.05); this.inner.add(m); return m; };
    spot(-0.17, 1.12, 0.45, 0.08, 0.13);
    spot(0.17, 1.12, 0.45, 0.08, 0.13);
    this.mouth = spot(0, 0.86, 0.5, 0.07, 0.05);
    this.obj.add(this.inner);
  }
  act(a: string): void { if (a === "shot") this.boo = 1; }
  pose(p: Pose): void {
    this.time += p.dt;
    this.boo = Math.max(0, this.boo - p.dt * 2.5);
    const s = p.size * (1 + this.boo * 0.35), lean = Math.min(0.35, Math.hypot(p.vx, p.vy) * 0.05), dir = Math.atan2(p.vy, p.vx);
    this.inner.position.y = 0.3 + Math.sin(this.time * 2.4) * 0.12;
    this.inner.quaternion.setFromAxisAngle(new THREE.Vector3(Math.sin(dir), 0, -Math.cos(dir)), lean).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2 - p.aim));
    this.inner.scale.set(s, s * (1 + Math.sin(this.time * 2.4 + 1) * 0.04), s);
    this.mouth.scale.set(0.07 + this.boo * 0.08, 0.05 + this.boo * 0.14, 0.05);
  }
  dispose(): void { this.cloth.dispose(); this.dark.dispose(); this.edge?.dispose(); }
}
