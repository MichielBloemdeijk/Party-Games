import * as THREE from "three";
import { colorOf } from "../../../core/client/character.ts";
import type { PaintState } from "../schema.ts";
import { castRay, type Solid } from "../solids.ts";

const GOLD = "#ffcf33";
interface TurretMesh { obj: THREE.Group; head: THREE.Group; barrel: THREE.Object3D; mats: THREE.Material[]; hp: number; shake: number; kick: number }
interface CrateMesh { obj: THREE.Group; chute: THREE.Object3D; smoke: number }

/** Draws what kill streaks put into the world: crates, sentries and airstrike warnings. */
export class RewardView {
  private scene: THREE.Object3D;
  private turrets = new Map<string, TurretMesh>();
  private crates = new Map<string, CrateMesh>();
  private strikes = new Map<string, { obj: THREE.Group; mat: THREE.MeshBasicMaterial }>();
  private geo = {
    ball: new THREE.SphereGeometry(1, 16, 12), box: new THREE.BoxGeometry(1, 1, 1), tube: new THREE.CylinderGeometry(1, 1, 1, 14),
    chute: new THREE.SphereGeometry(1, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), disc: new THREE.CircleGeometry(1, 24).rotateX(-Math.PI / 2), ring: new THREE.RingGeometry(0.82, 1, 28).rotateX(-Math.PI / 2),
  };
  private dark = new THREE.MeshLambertMaterial({ color: "#2b3350" });
  private wood = new THREE.MeshLambertMaterial({ color: "#c98f55" });
  private gold = new THREE.MeshLambertMaterial({ color: GOLD, emissive: GOLD, emissiveIntensity: 0.35 });
  private rope = new THREE.MeshBasicMaterial({ color: "#f4f4f4" });
  constructor(scene: THREE.Object3D) { this.scene = scene; }

  private mesh(g: THREE.BufferGeometry, m: THREE.Material, at: [number, number, number], size: [number, number, number]): THREE.Mesh {
    const o = new THREE.Mesh(g, m);
    o.position.set(...at); o.scale.set(...size);
    o.castShadow = true;
    return o;
  }
  /** For whoever is on a long streak. */
  crown(): THREE.Group {
    const g = new THREE.Group();
    g.add(this.mesh(this.geo.tube, this.gold, [0, 0, 0], [0.22, 0.12, 0.22]));
    for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; g.add(this.mesh(this.geo.box, this.gold, [Math.cos(a) * 0.18, 0.12, Math.sin(a) * 0.18], [0.07, 0.17, 0.07])); }
    return g;
  }
  private light: THREE.Mesh | null = null;
  /** A soft column of light that you see over every wall. */
  private beam(): THREE.Object3D {
    if (!this.light) {
      const c = document.createElement("canvas"); c.width = 4; c.height = 64; const g = c.getContext("2d")!, a = g.createLinearGradient(0, 0, 0, 64); a.addColorStop(0, "#ffd65a00"); a.addColorStop(0.7, "#ffd65a70"); a.addColorStop(1, "#fff2b0d0"); g.fillStyle = a; g.fillRect(0, 0, 4, 64);
      this.light = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.6, 16, 20, 1, true).translate(0, 8, 0), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false }));
    }
    return this.light.clone();
  }
  /** The gun of a sentry just went off. */
  shot(x: number, y: number): void {
    for (const t of this.turrets.values()) if (Math.hypot(t.obj.position.x - x, t.obj.position.z - y) < 0.1) t.kick = 1;
  }

  update(state: PaintState, solids: Solid[], dt: number, time: number, smoke: (x: number, y: number, z: number, color: string) => void): void {
    const drop = <T extends { obj: THREE.Object3D }>(all: Map<string, T>, live: { has(id: string): boolean }, gone?: (t: T) => void) => { for (const [id, v] of all) if (!live.has(id)) { this.scene.remove(v.obj); gone?.(v); all.delete(id); } };
    drop(this.turrets, state.turrets, (t) => t.mats.forEach((m) => m.dispose()));
    drop(this.crates, state.crates);
    drop(this.strikes, state.strikes, (s) => s.mat.dispose());

    for (const [id, t] of state.turrets) {
      let v = this.turrets.get(id);
      if (!v) {
        const paint = new THREE.MeshLambertMaterial({ color: colorOf(state.players.get(t.owner)) }), obj = new THREE.Group(), head = new THREE.Group(), barrel = this.mesh(this.geo.tube, this.dark, [0.42, 0, 0], [0.06, 0.5, 0.06]);
        barrel.rotation.z = Math.PI / 2;
        for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2, leg = this.mesh(this.geo.tube, this.dark, [Math.cos(a) * 0.17, 0.3, Math.sin(a) * 0.17], [0.045, 0.66, 0.045]); leg.rotation.set(-Math.sin(a) * 0.45, 0, Math.cos(a) * 0.45, "XYZ"); obj.add(leg); }
        head.position.y = 0.8;
        head.add(this.mesh(this.geo.box, paint, [0, 0, 0], [0.5, 0.28, 0.32]), barrel, this.mesh(this.geo.ball, paint, [-0.05, 0.24, 0], [0.2, 0.16, 0.2]), this.mesh(this.geo.ball, this.gold, [0.24, 0.06, 0], [0.05, 0.05, 0.05]));
        obj.add(head);
        obj.position.set(t.x, t.z, t.y);
        this.scene.add(obj);
        this.turrets.set(id, (v = { obj, head, barrel, mats: [paint], hp: t.hp, shake: 0, kick: 0 }));
      }
      if (t.hp < v.hp) { v.hp = t.hp; v.shake = 1; }
      v.shake = Math.max(0, v.shake - dt * 5);
      v.kick = Math.max(0, v.kick - dt * 9);
      v.head.rotation.set(0, -t.aim, t.pitch, "YXZ");
      v.barrel.position.x = 0.42 - v.kick * 0.1;
      v.obj.rotation.z = Math.sin(time * 50) * 0.08 * v.shake;
      v.obj.scale.setScalar(Math.max(0.05, Math.min(1, t.life)));
    }

    for (const [id, c] of state.crates) {
      let v = this.crates.get(id);
      // Without an owner it is the golden marker that lands in the middle: a gold crate in a beam of light.
      const prize = !c.owner, color = prize ? GOLD : colorOf(state.players.get(c.owner));
      if (!v) {
        const obj = new THREE.Group(), chute = new THREE.Group();
        if (prize) obj.add(this.beam(), this.mesh(this.geo.box, this.gold, [0, 0.4, 0], [0.82, 0.8, 0.82]), this.mesh(this.geo.box, this.dark, [0, 0.4, 0], [0.86, 0.14, 0.86]), this.mesh(this.geo.box, this.dark, [0, 0.4, 0], [0.14, 0.86, 0.86]));
        else obj.add(this.mesh(this.geo.box, this.wood, [0, 0.4, 0], [0.8, 0.8, 0.8]), this.mesh(this.geo.box, this.gold, [0, 0.4, 0], [0.84, 0.16, 0.84]), this.mesh(this.geo.box, this.gold, [0, 0.4, 0], [0.16, 0.84, 0.84]));
        chute.add(this.mesh(this.geo.chute, new THREE.MeshLambertMaterial({ color, side: THREE.DoubleSide }), [0, 2.4, 0], [1.4, 0.9, 1.4]));
        for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) { const r = this.mesh(this.geo.tube, this.rope, [x * 0.65, 1.6, z * 0.65], [0.015, 1.75, 0.015]); r.rotation.set(z * 0.42, 0, -x * 0.42); chute.add(r); }
        obj.add(chute);
        this.scene.add(obj);
        this.crates.set(id, (v = { obj, chute, smoke: 0 }));
      }
      const up = c.fall * 7;
      v.obj.position.set(c.x, c.z + up, c.y);
      v.obj.rotation.set(Math.sin(time * 2.2) * 0.1 * Math.min(1, c.fall), time * 0.5 * Math.min(1, c.fall), 0);
      v.chute.visible = c.fall > 0;
      v.obj.visible = c.fall > 0 || c.life > 4 || Math.sin(time * 14) > -0.3;
      if ((v.smoke -= dt) <= 0) { v.smoke = 0.07; smoke(c.x, c.y, c.z + up + 0.9, color); }
    }

    for (const [id, s] of state.strikes) {
      let v = this.strikes.get(id);
      if (!v) {
        const obj = new THREE.Group(), mat = new THREE.MeshBasicMaterial({ color: "#ff3030", transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 }), n = Math.max(2, Math.round(s.len / 1.5)), r = Math.max(0.6, s.wide / 2 + 0.6);
        // The rings lie on whatever the balloons will land on.
        for (let i = 0; i < n; i++) {
          const u = (i / (n - 1) - 0.5) * s.len, x = s.x + Math.cos(s.a) * u, y = s.y + Math.sin(s.a) * u, hit = castRay(solids, x, y, 40, 0, 0, -41), m = new THREE.Mesh(this.geo.ring, mat);
          m.position.set(x, 40 - 41 * (hit?.t ?? 40 / 41) + 0.06, y);
          m.scale.setScalar(r);
          m.renderOrder = 2;
          obj.add(m);
        }
        this.scene.add(obj);
        this.strikes.set(id, (v = { obj, mat }));
      }
      // Blinks faster and faster.
      v.mat.opacity = s.t > 0 ? 0.45 + 0.4 * Math.sin(time * (s.t < 0.8 ? 32 : 14)) : Math.max(0, 0.7 + s.t * 0.4);
    }
  }
}
