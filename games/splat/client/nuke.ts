import * as THREE from "three";
import { NUKE_SHOW } from "../streaks.ts";

/** Seconds after the blast at which everybody looks at the cloud, and then at the winner. */
export const CLOUD_AT = 1.5, WINNER_AT = 5.5;
const PUFFS = 190, ease = (u: number) => 1 - (1 - Math.max(0, Math.min(1, u))) ** 3, UP = 95;
const RED = new THREE.Color("#8a3350"), LOW = new THREE.Color("#ff9a62");

export type NukeStage = "" | "falling" | "blast" | "cloud" | "winner";
/** Which part of the show it is, from the seconds since the nuke was called. */
export const nukeStage = (by: string, t: number, delay: number): NukeStage => {
  const after = t - delay;
  return !by || after > NUKE_SHOW ? "" : after < 0 ? "falling" : after < CLOUD_AT ? "blast" : after < WINNER_AT ? "cloud" : "winner";
};

/** The giant paint balloon, its shadow, the wave of paint and the mushroom cloud. Everything follows from one clock, so everybody sees the same. */
export class NukeView {
  private group = new THREE.Group();
  private balloon = new THREE.Group();
  private skin = new THREE.MeshLambertMaterial();
  private spark = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 8), new THREE.MeshBasicMaterial({ color: "#fff3a0", toneMapped: false }));
  private shadow = new THREE.Mesh(new THREE.CircleGeometry(1, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: "#000", transparent: true, opacity: 0, depthWrite: false, depthTest: false }));
  private wave = new THREE.Mesh(new THREE.TorusGeometry(1, 0.07, 10, 72).rotateX(Math.PI / 2), new THREE.MeshLambertMaterial({ transparent: true }));
  private puffs: THREE.InstancedMesh<THREE.SphereGeometry, THREE.MeshLambertMaterial>;
  private m = new THREE.Matrix4();
  private color = "";

  constructor(scene: THREE.Scene) {
    const body = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 24), this.skin), dark = new THREE.MeshLambertMaterial({ color: "#20263a" });
    body.scale.set(5, 6, 5);
    const knot = new THREE.Mesh(new THREE.ConeGeometry(1.1, 1.8, 14).rotateX(Math.PI), dark), fuse = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 3, 8), dark), band = new THREE.Mesh(new THREE.TorusGeometry(4.95, 0.35, 10, 40).rotateX(Math.PI / 2), dark);
    knot.position.y = 6.4; fuse.position.y = 8; this.spark.position.y = 9.6;
    this.balloon.add(body, knot, fuse, band, this.spark);
    this.puffs = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 14, 10), new THREE.MeshLambertMaterial(), PUFFS);
    this.puffs.frustumCulled = this.wave.frustumCulled = false;
    this.shadow.renderOrder = 3;
    this.group.add(this.balloon, this.shadow, this.wave, this.puffs);
    this.group.visible = false;
    scene.add(this.group);
  }

  /** Height and size of the balloon in the sky. */
  private height(t: number, delay: number): number { const u = Math.max(0, Math.min(1, (t - 1.2) / (delay - 1.2))); return 4 + UP * (1 - u ** 1.6); }

  /** How red the sky is, 0..1. */
  static sky(t: number, delay: number): number { return t < delay ? Math.min(1, t / 1.5) : Math.max(0, Math.min(1, 1 - (t - delay - 4.2) / 1.6)); }
  static tint(low: THREE.Color, high: THREE.Color, k: number): void { low.lerp(LOW, k * 0.85); high.lerp(RED, k * 0.9); }

  update(stage: NukeStage, t: number, delay: number, color: string, reach: number): void {
    this.group.visible = stage !== "";
    if (!stage) return;
    if (color !== this.color) {
      this.color = color;
      this.skin.color.set(color); this.skin.emissive.set(color); this.skin.emissiveIntensity = 0.25;
      this.wave.material.color.set(color); this.wave.material.emissive.set(color); this.wave.material.emissiveIntensity = 0.3;
      const c = new THREE.Color();
      for (let i = 0; i < PUFFS; i++) this.puffs.setColorAt(i, c.set(color).offsetHSL(((i * 7) % 10) / 160 - 0.03, 0, ((i * 13) % 10) / 34 - 0.12));
      this.puffs.instanceColor!.needsUpdate = true;
    }
    const falling = stage === "falling", after = t - delay;
    this.balloon.visible = this.shadow.visible = falling && t > 1;
    if (this.balloon.visible) {
      const h = this.height(t, delay), u = 1 - (h - 4) / UP;
      this.balloon.position.y = h + 4;
      this.balloon.rotation.set(Math.sin(t * 1.7) * 0.12, t * 0.5, Math.cos(t * 1.3) * 0.12);
      this.spark.scale.setScalar(0.45 + Math.random() * 0.5);
      this.shadow.position.y = 0.05;
      this.shadow.scale.setScalar(3 + u * reach * 0.8);
      this.shadow.material.opacity = 0.06 + u * 0.3;
    }
    // A ring of paint rolls out over the field.
    this.wave.visible = !falling && after < 1.6;
    if (this.wave.visible) {
      const r = 2 + ease(after / 1.6) * reach * 1.5;
      this.wave.scale.set(r, Math.max(6, 26 - after * 10), r);
      this.wave.material.opacity = Math.min(1, (1.6 - after) * 1.6);
    }
    this.puffs.visible = !falling && stage !== "winner";
    if (this.puffs.visible) this.cloud(after, reach);
  }

  /** A skirt along the ground, a stem, and a cap that rolls over itself. */
  private cloud(t: number, reach: number): void {
    const S = reach / 24, grow = ease(t / 2.6), top = (6 + 27 * grow) * S;
    for (let i = 0; i < PUFFS; i++) {
      const a = i * 2.39996, v = (i * 0.7548777) % 1, wob = Math.sin(t * 1.5 + i) * 0.35 * S;
      let r: number, y: number, size: number;
      if (i < 40) { r = (5 + 15 * grow * (0.6 + v * 0.6)) * S; y = (0.8 + v * 1.8) * S; size = (1.8 + v * 1.8) * S * grow; }
      else if (i < 95) { const h = (i - 40) / 55; r = (4.6 - 2.2 * Math.sin(h * Math.PI)) * S; y = h * top; size = (3 + v * 1.4) * S * Math.min(1, grow * 1.5); }
      else {
        // Around a thick ring, slowly turning outwards and down.
        const roll = v * Math.PI * 2 + t * 0.9, ring = (11.5 * grow + 1) * S, thick = 5.6 * S * grow;
        r = ring + Math.cos(roll) * thick * 1.1; y = top + 1.5 * S - Math.sin(roll) * thick * 0.75 + (i % 4 === 0 ? 5 * S * grow : 0); size = (3.8 + v * 2.2) * S * grow;
        if (i % 4 === 0) r *= 0.45;
      }
      const s = Math.max(0.001, size);
      this.puffs.setMatrixAt(i, this.m.makeScale(s, s * 0.92, s).setPosition(Math.cos(a) * r + wob, y + wob, Math.sin(a) * r));
    }
    this.puffs.instanceMatrix.needsUpdate = true;
  }
}
