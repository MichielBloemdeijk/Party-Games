import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { software, solid } from "../../../../core/client/device.ts";
import type { BUILT } from "../../cave.ts";
import type { Gear } from "../../spec.ts";

/** A phone or tablet. */
export const small = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
/** Simpler shapes, for devices that are not that fast. */
export const simple = software || small;

// Shared by everything, so never disposed. Beads are for things that there are hundreds of.
export const box = new THREE.BoxGeometry(1, 1, 1), ball = new THREE.SphereGeometry(1, 16, 12), can = new THREE.CylinderGeometry(1, 1, 1, 12), cone = new THREE.ConeGeometry(1, 1, 8), bead = new THREE.SphereGeometry(1, 9, 6), gemShape = new THREE.OctahedronGeometry(1);
/** Lies along z, so that the sawn end faces the camera. */
export const log = new THREE.CylinderGeometry(1, 1, 1, 12).rotateX(Math.PI / 2);
export const dome = new THREE.SphereGeometry(1, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), hoop = new THREE.TorusGeometry(1, 0.22, 8, 20).rotateX(Math.PI / 2);
export const some = (n: number) => { const v = Math.sin(n * 127.1) * 43758.5; return v - Math.floor(v); };

export type Three = [number, number, number];
export type Lit = THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
export function mesh(to: THREE.Object3D, geo: THREE.BufferGeometry, color: string, at: Three, size: Three, o: THREE.MeshStandardMaterialParameters = {}, turn: Three = [0, 0, 0]): Lit {
  const m = new THREE.Mesh(geo, solid({ color, roughness: 0.75, ...o }) as THREE.MeshStandardMaterial);
  m.position.set(...at);
  m.rotation.set(...turn);
  m.scale.set(...size);
  m.castShadow = m.receiveShadow = true;
  to.add(m);
  return m;
}
/** Gives light by itself. */
export const glow = (color: string, much = 1): THREE.MeshStandardMaterialParameters => ({ emissive: color, emissiveIntensity: much });
export function trash(o: THREE.Object3D): void { o.traverse((m) => { if (m instanceof THREE.Points) m.geometry.dispose(); if (m instanceof THREE.Mesh || m instanceof THREE.Points) (m.material as THREE.Material).dispose(); }); o.removeFromParent(); }

/** One shape out of several, each with its own colour, for things that there are many of. */
export function join(...parts: [geo: THREE.BufferGeometry, color: string, at: Three, size: Three, turn?: Three][]): THREE.BufferGeometry {
  return mergeGeometries(parts.map(([geo, color, at, size, turn = [0, 0, 0]]) => {
    const g = geo.index ? geo.toNonIndexed() : geo.clone(), c = new THREE.Color(color), n = g.attributes.position.count, colors = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) c.toArray(colors, i * 3);
    g.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    return g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...turn)), new THREE.Vector3(...size)));
  }))!;
}

// ---------------------------------------------------------------- what a skin draws

/** Something that blocks are made of. There is one InstancedMesh for each. */
export interface Shape { geo: THREE.BufferGeometry; material: () => THREE.Material | THREE.Material[]; flat?: boolean }
export interface Block {
  i: number;
  /** The middle of the block, and how high it is. A block that is half gone is lower. */
  x: number; y: number; high: number;
  /** wall, edge, unknown, or a name in content.blocks. */
  kind: string;
  /** The colour of the rock here, and the colour of what is in it. */
  rock: THREE.Color; color: string;
  /** Next to somewhere you can walk. */
  near: boolean;
  /** This colour, darker where nobody can come. */
  shade(color: string, much?: number): THREE.Color;
}
export type Put = (shape: string, color: THREE.Color, x: number, up: number, y: number, sx: number, sy: number, sz: number, rx?: number, ry?: number, rz?: number) => void;
export type Building = keyof typeof BUILT;

export interface Look {
  shapes: Record<string, Shape>;
  /** These colour the whole block, instead of only what is in it. */
  whole: readonly string[];
  block(b: Block, put: Put): void;
  character(coat: string, own: string): Rig;
  /** Adds a building around 0, 0. The core gets the first of its two by two blocks. May return how it moves. */
  furnish(what: Building, g: THREE.Group, color: string, i: number): ((now: number) => void) | void;
  /** Both fly along x. */
  arrow(g: THREE.Group, color: string): void;
  bomb(g: THREE.Group): void;
  /** Details on the floor, with `P` pixels for every block. */
  grain: number;
  floor(g: CanvasRenderingContext2D, w: number, h: number, P: number): void;
  /** Whatever is around the map. */
  around?(w: number, h: number): THREE.Group;
}

// ---------------------------------------------------------------- characters

export type Worn = Record<Gear, number>;
/** The parts of a character who faces +x. Only looks: everybody is equally big for the rules. */
export interface Rig {
  body: THREE.Group; arm: THREE.Group; feet: THREE.Object3D[];
  pick: THREE.Object3D; sword: THREE.Object3D; bow: THREE.Object3D;
  /** Lights up when hit. */
  coat: Lit;
  /** Shows the levels of the gear. */
  wear(p: Worn): void;
  /** How much they rock from side to side, and how high they step. */
  sway: number; hop: number;
}
export class Character {
  readonly obj = new THREE.Group();
  private rig: Rig;
  private swings = -1; private swinging = 9; private walked = 0; private flash = 0;
  x = NaN; y = 0;

  constructor(rig: Rig) {
    this.rig = rig;
    rig.body.add(rig.arm, rig.bow);
    this.obj.add(rig.body, ...rig.feet);
    this.obj.scale.setScalar(1.25);
  }
  hit(): void { this.flash = 0.16; }
  update(p: Worn & { swings: number }, x: number, y: number, aim: number, fighting: boolean, dt: number): void {
    const R = this.rig, moved = Number.isNaN(this.x) ? 0 : Math.hypot(x - this.x, y - this.y);
    this.walked += moved < 1 ? moved : 0;
    const pace = Math.min(1, moved / Math.max(dt, 0.001) / 3);
    this.x = x; this.y = y;
    if (p.swings !== this.swings) { if (this.swings >= 0) this.swinging = 0; this.swings = p.swings; }
    this.swinging += dt;
    this.flash -= dt;
    this.obj.position.set(x, 0, y);
    this.obj.rotation.y = -aim;
    const step = Math.sin(this.walked * 7) * pace;
    R.body.position.y = Math.abs(step) * R.hop;
    R.body.rotation.x = step * R.sway;
    R.feet.forEach((f, i) => { f.position.x = 0.04 + step * (i ? 0.14 : -0.14); f.position.y = 0.07 + Math.max(0, i ? step : -step) * R.hop; });
    const k = Math.min(1, this.swinging / 0.24);
    R.arm.rotation.z = -0.25 + (k < 1 ? (k < 0.25 ? k * 4 * 0.9 : 0.9 - (k - 0.25) / 0.75 * 0.9 - Math.sin((k - 0.25) / 0.75 * Math.PI) * 1.7) : 0);
    R.pick.visible = !fighting;
    R.sword.visible = fighting;
    R.bow.visible = p.bow > 0;
    R.wear(p);
    R.coat.material.emissive?.set(this.flash > 0 ? "#ff5a4a" : "#000000");
  }
}
