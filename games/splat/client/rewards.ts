import * as THREE from "three";
import { colorOf } from "../../../core/client/character.ts";
import type { Heli, PaintState } from "../schema.ts";
import type { Entry } from "../spec.ts";
import type { Place } from "./view.ts";
import { castRay, type Solid } from "../solids.ts";
import { software } from "../../../core/client/device.ts";
import { HELI, SENTRY_EYE, buildHeli, buildMissile, buildSentry } from "./machines.ts";
import { PARTS } from "./marker.ts";

const GOLD = "#ffcf33";
interface TurretMesh { obj: THREE.Group; fork: THREE.Object3D; head: THREE.Object3D; barrel: THREE.Object3D; hp: number; shake: number; kick: number }
interface MissileMesh { obj: THREE.Group; flame: THREE.Object3D; at: THREE.Vector3; aim: number; pitch: number; smoke: number }
interface HeliMesh { obj: THREE.Group; rotor: THREE.Object3D; tail: THREE.Object3D; gun: THREE.Object3D; x: number; y: number; vx: number; vy: number; aim: number; hp: number; shake: number; kick: number; smoke: number }
/** What the view knows about what flies. */
export interface Air {
  S: Entry<"streaks">; sky: (id: string, h: Heli) => Place;
  /** Who looks out of it, so that it is not in the picture. */
  inside: string;
  trail: (x: number, y: number, z: number, kind: "fire" | "smoke") => void;
}
const gap = (from: number, to: number): number => Math.atan2(Math.sin(to - from), Math.cos(to - from));
interface CrateMesh { obj: THREE.Group; chute: THREE.Object3D; lock: THREE.Mesh | null; smoke: number }

/** Draws what kill streaks put into the world: crates, sentries, airstrike warnings, missiles and helicopters. */
export class RewardView {
  private scene: THREE.Object3D;
  private turrets = new Map<string, TurretMesh>();
  private crates = new Map<string, CrateMesh>();
  private missiles = new Map<string, MissileMesh>();
  private helis = new Map<string, HeliMesh>();
  private strikes = new Map<string, { obj: THREE.Group; mat: THREE.MeshBasicMaterial }>();
  private geo = {
    ball: new THREE.SphereGeometry(1, 16, 12), box: new THREE.BoxGeometry(1, 1, 1), tube: new THREE.CylinderGeometry(1, 1, 1, 14),
    chute: new THREE.SphereGeometry(1, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), disc: new THREE.CircleGeometry(1, 24).rotateX(-Math.PI / 2), ring: new THREE.RingGeometry(0.82, 1, 28).rotateX(-Math.PI / 2),
  };
  private dark = new THREE.MeshLambertMaterial({ color: "#2b3350" });
  private wood = new THREE.MeshLambertMaterial({ color: "#c98f55" });
  private gold = new THREE.MeshLambertMaterial({ color: GOLD, emissive: GOLD, emissiveIntensity: 0.35 });
  private flame = new THREE.MeshBasicMaterial({ color: "#ffb347", transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
  private blur = new THREE.MeshBasicMaterial({ color: "#dfe8ff", transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide });
  private rope = new THREE.MeshBasicMaterial({ color: "#f4f4f4" });
  constructor(scene: THREE.Object3D) { this.scene = scene; }

  private mesh(g: THREE.BufferGeometry, m: THREE.Material, at: [number, number, number], size: [number, number, number]): THREE.Mesh {
    const o = new THREE.Mesh(g, m);
    o.position.set(...at); o.scale.set(...size);
    o.castShadow = true;
    return o;
  }
  /** The shapes of one kind of machine in one colour. */
  private shapes = new Map<string, Record<string, THREE.BufferGeometry>>();
  private shape<T extends Record<string, THREE.BufferGeometry>>(kind: string, color: string, build: (paint: string) => T): T {
    let g = this.shapes.get(kind + color);
    if (!g) this.shapes.set(kind + color, (g = build(color)));
    return g as T;
  }
  private part(g: THREE.BufferGeometry): THREE.Mesh { const o = new THREE.Mesh(g, PARTS); o.castShadow = !software; return o; }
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

  /** The gun of a helicopter just went off. */
  fired(id: string): void { const v = this.helis.get(id); if (v) v.kick = 1; }
  /** Where a missile is now, and which way it flies. */
  nose(id: string): { at: THREE.Vector3; aim: number; pitch: number } | undefined { return this.missiles.get(id); }
  /** The gun below you, for whoever flies. */
  gunner(color: string): THREE.BufferGeometry { return this.shape("heli", color, buildHeli).gun; }

  private drawMissiles(state: PaintState, dt: number, air: Air): void {
    for (const [id, m] of state.missiles) {
      let v = this.missiles.get(id);
      if (!v) {
        const obj = new THREE.Group(), flame = this.mesh(this.geo.ball, this.flame, [0, 0, -1], [0.15, 0.15, 0.5]); flame.castShadow = false;
        obj.add(this.part(this.shape("missile", colorOf(state.players.get(id)), (c) => ({ body: buildMissile(c) })).body), flame); obj.rotation.order = "YXZ"; obj.scale.setScalar(1.5);
        this.scene.add(obj); this.missiles.set(id, (v = { obj, flame, at: new THREE.Vector3(m.x, m.z, m.y), aim: m.aim, pitch: m.pitch, smoke: 0 }));
      }
      // It flies on between what the server says, and slowly goes to where it really is.
      const k = 1 - Math.exp(-9 * dt), go = air.S.missileSpeed * (m.fast ? air.S.missileBoost : 1) * dt, real = new THREE.Vector3(m.x, m.z, m.y);
      v.aim += gap(v.aim, m.aim) * k * 1.6; v.pitch += (m.pitch - v.pitch) * k * 1.6;
      v.at.x += Math.cos(v.pitch) * Math.cos(v.aim) * go; v.at.y += Math.sin(v.pitch) * go; v.at.z += Math.cos(v.pitch) * Math.sin(v.aim) * go;
      if (v.at.distanceTo(real) > 7) v.at.copy(real); else v.at.lerp(real, k);
      v.obj.position.copy(v.at); v.obj.rotation.set(-v.pitch, Math.PI / 2 - v.aim, 0); v.obj.visible = id !== air.inside;
      v.flame.scale.z = (m.fast ? 1 : 0.5) * (0.8 + Math.random() * 0.4); v.flame.position.z = -0.65 - v.flame.scale.z * 0.8;
      if (v.obj.visible && (v.smoke -= dt) <= 0) { v.smoke = m.fast ? 0.02 : 0.04; const b = v.obj.localToWorld(new THREE.Vector3(0, 0, -1.3)); air.trail(b.x, b.z, b.y, "fire"); }
    }
  }
  private drawHelis(state: PaintState, dt: number, time: number, air: Air): void {
    for (const [id, p] of state.helis) {
      const at = air.sky(id, p); let v = this.helis.get(id);
      if (!v) {
        const g = this.shape("heli", colorOf(state.players.get(id)), buildHeli), obj = new THREE.Group(), rotor = this.part(g.rotor), tail = this.part(g.tail), gun = this.part(g.gun), disc = new THREE.Mesh(this.geo.disc, this.blur);
        disc.scale.setScalar(HELI.blade); rotor.add(disc); rotor.position.copy(HELI.rotor); tail.position.copy(HELI.tail); gun.position.copy(HELI.gun); gun.rotation.order = obj.rotation.order = "YXZ"; obj.add(this.part(g.hull), rotor, tail, gun);
        this.scene.add(obj); this.helis.set(id, (v = { obj, rotor, tail, gun, x: at.x, y: at.y, vx: 0, vy: 0, aim: Math.atan2(p.my, p.mx), hp: p.hp, shake: 0, kick: 0, smoke: 0 }));
      }
      const k = 1 - Math.exp(-5 * dt), c = Math.cos(v.aim), s = Math.sin(v.aim);
      v.vx += ((at.x - v.x) / Math.max(dt, 1e-3) - v.vx) * k; v.vy += ((at.y - v.y) / Math.max(dt, 1e-3) - v.vy) * k; v.x = at.x; v.y = at.y;
      // It flies nose first, wherever its gun points.
      if (Math.hypot(v.vx, v.vy) > 0.5) v.aim += gap(v.aim, Math.atan2(v.vy, v.vx)) * k; if (p.hp < v.hp) v.shake = 1; v.hp = p.hp; v.shake = Math.max(0, v.shake - dt * 5); v.kick = Math.max(0, v.kick - dt * 14);
      v.obj.visible = id !== air.inside;
      if (!v.obj.visible) continue;
      // Its nose goes down when it speeds up, and it hangs into a turn.
      const ahead = Math.max(-10, Math.min(10, v.vx * c + v.vy * s)), side = Math.max(-10, Math.min(10, v.vy * c - v.vx * s));
      v.obj.position.set(at.x, at.z + Math.sin(time * 1.7) * 0.06, at.y); v.obj.rotation.set(ahead * 0.022, Math.PI / 2 - v.aim, side * 0.026 + Math.sin(time * 50) * 0.05 * v.shake);
      v.rotor.rotation.y += dt * 24; v.tail.rotation.x += dt * 31;
      v.gun.rotation.set(-at.pitch, gap(at.aim, v.aim), 0); v.gun.position.z = HELI.gun.z - v.kick * 0.06;
      // You see how much it can still take.
      if (p.hp < p.maxHp * 0.5 && (v.smoke -= dt) <= 0) { v.smoke = 0.05 + (p.hp / p.maxHp) * 0.2; air.trail(at.x, at.y, at.z + 1.7, p.hp < p.maxHp * 0.22 ? "fire" : "smoke"); }
    }
  }

  update(state: PaintState, solids: Solid[], dt: number, time: number, smoke: (x: number, y: number, z: number, color: string) => void, air: Air): void {
    const drop = <T extends { obj: THREE.Object3D }>(all: Map<string, T>, live: { has(id: string): boolean }, gone?: (t: T) => void) => { for (const [id, v] of all) if (!live.has(id)) { this.scene.remove(v.obj); gone?.(v); all.delete(id); } };
    drop(this.turrets, state.turrets);
    drop(this.crates, state.crates); drop(this.missiles, state.missiles); drop(this.helis, state.helis);
    this.drawMissiles(state, dt, air); this.drawHelis(state, dt, time, air);
    drop(this.strikes, state.strikes, (s) => s.mat.dispose());

    for (const [id, t] of state.turrets) {
      let v = this.turrets.get(id);
      if (!v) {
        const g = this.shape("sentry", colorOf(state.players.get(t.owner)), buildSentry), obj = new THREE.Group(), fork = this.part(g.fork), head = this.part(g.head), barrel = this.part(g.barrel);
        head.position.y = SENTRY_EYE;
        head.add(barrel); fork.add(head); obj.add(this.part(g.legs), fork);
        obj.position.set(t.x, t.z, t.y);
        this.scene.add(obj);
        this.turrets.set(id, (v = { obj, fork, head, barrel, hp: t.hp, shake: 0, kick: 0 }));
      }
      if (t.hp < v.hp) { v.hp = t.hp; v.shake = 1; }
      v.shake = Math.max(0, v.shake - dt * 5);
      v.kick = Math.max(0, v.kick - dt * 9);
      v.fork.rotation.y = Math.PI / 2 - t.aim;
      v.head.rotation.x = -t.pitch;
      v.barrel.position.z = -v.kick * 0.1;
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
        // As long as only one can take it, it lies under a dome in their colour.
        const lock = c.hold > 0 ? new THREE.Mesh(this.geo.chute, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.35, depthWrite: false, side: THREE.DoubleSide, fog: false })) : null; if (lock) obj.add(lock);
        this.scene.add(obj);
        this.crates.set(id, (v = { obj, chute, lock, smoke: 0 }));
      }
      const up = c.fall * 7;
      v.obj.position.set(c.x, c.z + up, c.y);
      v.obj.rotation.set(Math.sin(time * 2.2) * 0.1 * Math.min(1, c.fall), time * 0.5 * Math.min(1, c.fall), 0);
      v.chute.visible = c.fall > 0;
      if (v.lock) { v.lock.visible = c.hold > 0 && c.fall <= 0; v.lock.scale.setScalar(1.15 + Math.sin(time * 5) * 0.03); (v.lock.material as THREE.MeshBasicMaterial).opacity = c.hold > 1 ? 0.35 : 0.2 + 0.2 * Math.sin(time * 18); }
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
