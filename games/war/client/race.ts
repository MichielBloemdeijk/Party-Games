import * as THREE from "three";

/** A course of gates around the map, only for fun. It starts by itself at the gate that you fly through, and whoever follows you through it races you. */
export const RACE = { gates: 9, /** How wide a gate is, and how high. */ r: 3.5, y: 1.9, /** Seconds without a gate, and the race is over. */ lost: 11, /** Who starts this close after you races you. */ with: 6, /** A push from every gate, in seconds. */ push: 0.55 } as const;
export type Raced = { k: "start" | "gate" | "lap" | "lost"; id: string; gate: number; time: number; best: boolean };
interface Runner { p: THREE.Vector3; has: boolean; next: number; done: number; from: number; last: number; first: number }
export interface Best { key: string; name: string; time: number }

export class Race {
  readonly obj = new THREE.Group();
  readonly gates: { p: THREE.Vector3; x: number; z: number }[] = [];
  readonly runners = new Map<string, Runner>();
  best: Best | null = null; key = "";
  private rings: THREE.InstancedMesh; private arrows: THREE.InstancedMesh; private glow: number[] = Array(RACE.gates).fill(0);
  private o = new THREE.Object3D(); private c = new THREE.Color(); private a = new THREE.Vector3();
  constructor() {
    const light = () => new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
    this.rings = new THREE.InstancedMesh(new THREE.TorusGeometry(RACE.r, 0.11, 8, 48), light(), RACE.gates);
    // Three small arrows on the frame say which way it goes.
    const s = new THREE.Shape(); s.moveTo(-0.7, -0.5); s.lineTo(0, 0.5); s.lineTo(0.7, -0.5); s.lineTo(0, -0.1);
    this.arrows = new THREE.InstancedMesh(new THREE.ShapeGeometry(s).rotateX(Math.PI / 2), light(), RACE.gates * 3); (this.arrows.material as THREE.MeshBasicMaterial).side = THREE.DoubleSide;
    for (const m of [this.rings, this.arrows]) { m.frustumCulled = false; m.renderOrder = 3; for (let i = 0; i < m.count; i++) m.setColorAt(i, this.c); }
    this.obj.add(this.rings, this.arrows); this.obj.visible = false;
  }
  /** The same course for everybody on the same map, with room around every gate. */
  lay(places: { x: number; z: number }[]): void {
    const key = places.map((p) => `${Math.round(p.x)}.${Math.round(p.z)}`).join(); if (key === this.key || !places.length) return; this.key = key; this.gates.length = 0; this.runners.clear();
    for (let k = 0; k < RACE.gates; k++) {
      // A little in and out, so that you really have to steer, but never a sharp corner.
      const g = k / RACE.gates * Math.PI * 2, want = k % 2 ? 36 : 31; let best = -1e9, x = 0, z = 0;
      for (let q = 22; q <= 46; q += 0.5) for (const w of [-0.16, -0.08, 0, 0.08, 0.16]) { const px = Math.cos(g + w) * q * 1.2, pz = Math.sin(g + w) * q; let room = 1e9; for (const o of places) room = Math.min(room, Math.hypot(o.x - px, o.z - pz)); const v = Math.min(room, 7.5) * 3 - Math.abs(q - want) * 0.7; if (v > best) { best = v; x = px; z = pz; } }
      this.gates.push({ p: new THREE.Vector3(x, RACE.y, z), x: 0, z: 0 });
    }
    this.gates.forEach((g, i) => { const a = this.gates[(i + RACE.gates - 1) % RACE.gates].p, b = this.gates[(i + 1) % RACE.gates].p, d = Math.hypot(b.x - a.x, b.z - a.z) || 1; g.x = (b.x - a.x) / d; g.z = (b.z - a.z) / d; });
  }
  /** Where this person is now. Tells when they fly through a gate. */
  fly(id: string, p: THREE.Vector3, T: number, tell: (what: Raced) => void): void {
    let r = this.runners.get(id); if (!r) this.runners.set(id, r = { p: p.clone(), has: false, next: -1, done: 0, from: 0, last: 0, first: 0 });
    if (r.next >= 0 && T - r.last > RACE.lost) { r.next = -1; tell({ k: "lost", id, gate: 0, time: 0, best: false }); }
    if (r.has && r.p.distanceToSquared(p) < 100) for (let i = 0; i < this.gates.length; i++) {
      const g = this.gates[i], was = (r.p.x - g.p.x) * g.x + (r.p.z - g.p.z) * g.z, now = (p.x - g.p.x) * g.x + (p.z - g.p.z) * g.z;
      if (was >= 0 || now < 0) continue;
      const t = was / (was - now), side = Math.hypot(r.p.x + (p.x - r.p.x) * t - g.p.x, r.p.z + (p.z - r.p.z) * t - g.p.z); if (side > RACE.r * 1.35 || Math.abs(p.y - g.p.y) > 5) continue;
      const at = T - (1 - t) * 0.016; if (id === "") continue;
      if (i === r.next) {
        r.done++; r.last = T; r.next = (i + 1) % RACE.gates; this.glow[i] = 1;
        if (r.done === RACE.gates) { const time = at - r.from; tell({ k: "lap", id, gate: i, time, best: !this.best || this.best.key !== this.key || time < this.best.time }); r.done = 0; r.from = at; r.first = i; } else tell({ k: "gate", id, gate: i, time: at - r.from, best: false });
      } else if (r.next < 0 || T - r.last > 4) { r.first = i; r.next = (i + 1) % RACE.gates; r.done = 0; r.from = r.last = at; this.glow[i] = 1; tell({ k: "start", id, gate: i, time: 0, best: false }); }
    }
    r.p.copy(p); r.has = true;
  }
  drop(id: string): void { this.runners.delete(id); }
  /** Who races with this person, the fastest first. Alone gives a list of one. */
  order(id: string): string[] {
    const me = this.runners.get(id); if (!me || me.next < 0) return [];
    return [...this.runners].filter(([, r]) => r.next >= 0 && Math.abs(r.from - me.from) < RACE.with && r.first === me.first).sort(([, a], [, b]) => b.done - a.done || a.last - b.last).map(([k]) => k);
  }
  /** The gate to go to, or the closest one when there is no race. */
  gateOf(id: string, p: THREE.Vector3): number { const r = this.runners.get(id); if (r && r.next >= 0) return r.next; let best = -1, d = 1e9; this.gates.forEach((g, i) => { const q = g.p.distanceToSquared(p); if (q < d) { d = q; best = i; } }); return best; }
  update(dt: number, T: number, me: string, on: boolean, own: THREE.Color, eye: THREE.Vector3): void {
    this.obj.visible = on && this.gates.length > 0; if (!this.obj.visible) return;
    const r = this.runners.get(me), next = r && r.next >= 0 ? r.next : -1, then = next < 0 ? -1 : (next + 1) % RACE.gates;
    this.gates.forEach((g, i) => {
      // It fades where the camera goes through it, or it would fill the picture.
      const close = Math.min(1, Math.max(0, (Math.abs((eye.x - g.p.x) * g.x + (eye.z - g.p.z) * g.z) - 1.5) / 5)) ** 2;
      this.glow[i] = Math.max(0, this.glow[i] - dt * 1.4); const hit = this.glow[i], is = i === next, k = (is ? 1.5 + 0.2 * Math.sin(T * 5) : i === then ? 0.62 : next >= 0 ? 0.1 : 0.34) * close;
      this.o.position.copy(g.p); this.o.rotation.set(0, Math.atan2(g.x, g.z), 0); this.o.scale.setScalar((is ? 1.06 : 1) + hit * 0.35); this.o.updateMatrix(); this.rings.setMatrixAt(i, this.o.matrix);
      this.c.set(is ? "#ffc94d" : "#8fd0ff").lerp(own, hit).multiplyScalar(k + hit * 1.6 * close); this.rings.setColorAt(i, this.c);
      for (let q = 0; q < 3; q++) { const a = Math.PI / 2 + (q - 1) * 1.05, move = ((T * (is ? 1.6 : 0.7) + q * 0.001) % 1) - 0.5; this.a.set(Math.cos(a) * (RACE.r - 0.75), Math.sin(a) * (RACE.r - 0.75), move * 1.5).applyQuaternion(this.o.quaternion).add(g.p); const m = this.o.matrix; m.makeRotationY(Math.atan2(g.x, g.z)); m.setPosition(this.a); this.arrows.setMatrixAt(i * 3 + q, m); this.arrows.setColorAt(i * 3 + q, this.c.set(is ? "#ffe39a" : "#bfe4ff").multiplyScalar(k * (1 - 4 * move * move))); }
    });
    for (const m of [this.rings, this.arrows]) { m.instanceMatrix.needsUpdate = true; m.instanceColor!.needsUpdate = true; }
  }
}
