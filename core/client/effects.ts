import * as THREE from "three";
import { bang, makeBang } from "./looks/bang.ts";

const MAX = 900;
interface Bit { x: number; y: number; z: number; vx: number; vy: number; vz: number; life: number; max: number; size: number; gravity: number; r: number; g: number; b: number }

/** Pooled cube particles, expanding flashes and screen shake. */
export class Effects {
  trauma = 0;
  amount = 1;
  private bits: Bit[] = [];
  private mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial(), MAX);
  private flashes: { mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>; t: number; time: number; r: number }[] = [];
  private sphere = new THREE.SphereGeometry(1, 24, 16);
  private m = new THREE.Matrix4();
  private c = new THREE.Color();
  private next = 0;
  private scene: THREE.Scene;

  /** Particle sizes snap to this many units, for pixel art. 0 = smooth. */
  private grid: number;

  constructor(scene: THREE.Scene, grid = 0) {
    this.scene = scene;
    this.grid = grid;
    this.mesh.frustumCulled = false;
    this.mesh.material.userData.bits = true;
    this.mesh.setColorAt(0, this.c.set("#fff"));
    this.mesh.count = 0;
    scene.add(this.mesh);
  }

  /** `a` aims the spray; leave it out for all directions. */
  burst(x: number, y: number, z: number, count: number, color: THREE.ColorRepresentation, o: { speed?: number; size?: number; life?: number; a?: number; cone?: number; up?: number; gravity?: number } = {}): void {
    const n = Math.round(count * this.amount);
    for (let i = 0; i < n; i++) {
      const a = o.a === undefined ? Math.random() * 6.283 : o.a + (Math.random() - 0.5) * (o.cone ?? 1);
      const s = (o.speed ?? 6) * (0.3 + Math.random() * 0.7), k = this.next++ % MAX, life = (o.life ?? 0.5) * (0.6 + Math.random() * 0.4);
      this.c.set(color).offsetHSL(0, 0, (Math.random() - 0.5) * 0.15);
      this.bits[k] = { x, y, z, vx: Math.cos(a) * s, vy: (o.up ?? 4) * Math.random(), vz: Math.sin(a) * s, life, max: life, size: (o.size ?? 0.16) * (0.5 + Math.random() * 0.8), gravity: o.gravity ?? 14, r: this.c.r, g: this.c.g, b: this.c.b };
    }
  }

  flash(x: number, z: number, r: number, color: THREE.ColorRepresentation, time = 0.28, height = 0.3): void {
    const mesh = bang.on ? makeBang(color) : new THREE.Mesh(this.sphere, new THREE.MeshBasicMaterial({ color, transparent: true, depthWrite: false }));
    mesh.position.set(x, height, z);
    this.scene.add(mesh);
    this.flashes.push({ mesh, t: 0, time, r });
  }

  shake(amount: number): void { this.trauma = Math.min(1, this.trauma + amount); }

  dispose(): void {
    for (const f of this.flashes) { this.scene.remove(f.mesh); f.mesh.material.dispose(); }
    this.scene.remove(this.mesh);
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
    this.mesh.dispose();
    this.sphere.dispose();
  }

  update(dt: number): void {
    this.trauma = Math.max(0, this.trauma - dt * 1.8);
    // Only the living ones are drawn, because on some devices invisible ones cost just as much.
    let live = 0;
    for (const b of this.bits) {
      if (!b || b.life <= 0) continue;
      b.life -= dt;
      if (b.life <= 0) continue;
      b.vy -= b.gravity * dt;
      b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
      let s = Math.max(0, b.life / b.max) * b.size;
      if (this.grid) s = Math.max(1, Math.round((s * 1.2) / this.grid)) * this.grid;
      this.mesh.setMatrixAt(live, this.m.makeScale(s, s, s).setPosition(b.x, b.y, b.z));
      this.mesh.setColorAt(live++, this.c.setRGB(b.r, b.g, b.b));
    }
    this.mesh.count = live;
    this.mesh.visible = live > 0;
    if (live) this.mesh.instanceMatrix.needsUpdate = this.mesh.instanceColor!.needsUpdate = true;
    this.flashes = this.flashes.filter((f) => {
      f.t += dt;
      const u = f.t / f.time;
      if (u >= 1) { this.scene.remove(f.mesh); f.mesh.traverse((o) => ((o as THREE.Mesh).material as THREE.Material).dispose()); return false; }
      // A drawn bang jumps out, stays, and is gone.
      if (f.mesh.children.length) { f.mesh.scale.setScalar(f.r * Math.min(1, 0.45 + u * 4) * Math.min(1, (1 - u) * 4)); return true; }
      f.mesh.scale.setScalar(f.r * (0.4 + 0.6 * Math.sqrt(u)));
      f.mesh.material.opacity = 0.75 * (1 - u) ** 1.5;
      return true;
    });
  }
}
