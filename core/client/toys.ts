import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { solid } from "./device.ts";

/** A model: what the light falls on, and the parts that give light themselves. Both are shared, so never dispose of them. */
export interface Toy { body: THREE.BufferGeometry | null; glow: THREE.BufferGeometry | null }
/** Colours for the parts of a model that the game may choose, such as the one of a player. Most models have one. */
export type Dyes = string | readonly string[];

/** All toys take their colours from the points of the shape, so one material is enough, and many of them melt into one. */
export const toyMat = solid({ vertexColors: true, roughness: 0.62 });
export const glowMat = new THREE.MeshBasicMaterial({ vertexColors: true, color: new THREE.Color().setScalar(1.25) });

/**
 * The models of one game, made with the scripts in art/models. One small file has all of them.
 * Nothing waits for it: until it is here, or when it fails, `get` gives null, and the game draws the simple shape that it had.
 */
export class Toys {
  ready = false;
  /** They are here, or they will not come. */
  settled = false;
  private shapes = new Map<string, Toy>();
  private dyed = new Map<string, Toy>();
  private waiting: (() => void)[] = [];
  constructor(file: string) {
    new GLTFLoader().loadAsync(`/models/${file}.glb`).then((g) => {
      g.scene.updateMatrixWorld(true);
      g.scene.traverse((o) => {
        if (!(o instanceof THREE.Mesh)) return;
        const glow = o.name.endsWith("_glow"), name = glow ? o.name.slice(0, -5) : o.name, toy = this.shapes.get(name) ?? { body: null, glow: null };
        toy[glow ? "glow" : "body"] = unpack(o);
        this.shapes.set(name, toy);
        (o.material as THREE.Material).dispose();
      });
      this.ready = this.settled = true;
      for (const f of this.waiting.splice(0)) f();
    }).catch((e) => { this.settled = true; console.warn(`No models for ${file}`, e); });
  }
  /** Calls back once the models are here, or at once when they are. */
  whenReady(f: () => void): void { if (this.ready) f(); else this.waiting.push(f); }
  has(name: string): boolean { return this.shapes.has(name); }
  /** A model in these colours. `change` paints it another way, and `as` names that, so that it is only done once. */
  get(name: string, dyes: Dyes = [], change?: (c: THREE.Color) => void, as = ""): Toy | null {
    const toy = this.shapes.get(name);
    if (!toy) return null;
    const list = typeof dyes === "string" ? [dyes] : dyes, key = [name, as, ...list].join();
    let d = this.dyed.get(key);
    if (!d) this.dyed.set(key, (d = { body: toy.body && dye(toy.body, list, change), glow: toy.glow && dye(toy.glow, list, change) }));
    return d;
  }
  /** The same as objects that you can move. They keep no secrets: throw them away without disposing of anything. */
  make(name: string, dyes: Dyes = [], shadow = false): THREE.Group | null {
    const t = this.get(name, dyes);
    if (!t) return null;
    const g = new THREE.Group();
    if (t.body) { const m = new THREE.Mesh(t.body, toyMat); m.castShadow = m.receiveShadow = shadow; g.add(m); }
    if (t.glow) g.add(new THREE.Mesh(t.glow, glowMat));
    return g;
  }
}

/** The files are packed tightly. Here they become ordinary shapes, that can be moved and melted together. */
function unpack(o: THREE.Mesh): THREE.BufferGeometry {
  const from = o.geometry as THREE.BufferGeometry, g = new THREE.BufferGeometry(), { position, normal, color } = from.attributes, n = position.count, k = o.matrixWorld;
  const at = new Float32Array(n * 3), up = new Float32Array(n * 3), rgb = new Float32Array(n * 3), dyes = new Uint8Array(n), v = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    v.fromBufferAttribute(position, i).applyMatrix4(k).toArray(at, i * 3);
    v.fromBufferAttribute(normal, i).normalize().toArray(up, i * 3);
    rgb[i * 3] = color.getX(i); rgb[i * 3 + 1] = color.getY(i); rgb[i * 3 + 2] = color.getZ(i);
    dyes[i] = Math.round(color.getW(i) * 3);
  }
  g.setAttribute("position", new THREE.BufferAttribute(at, 3)); g.setAttribute("normal", new THREE.BufferAttribute(up, 3)); g.setAttribute("color", new THREE.BufferAttribute(rgb, 3));
  g.setIndex(from.index!.clone()); g.userData.dyes = dyes;
  g.computeBoundingSphere();
  from.dispose();
  return g;
}

/** Another colour for a shape. Only the colours are new, the rest is shared. */
function dye(from: THREE.BufferGeometry, list: readonly string[], change?: (c: THREE.Color) => void): THREE.BufferGeometry {
  const dyes = from.userData.dyes as Uint8Array;
  if (!change && !dyes.some((d) => d > 0)) return from;
  const g = new THREE.BufferGeometry(), old = from.attributes.color as THREE.BufferAttribute, rgb = new Float32Array(old.array), colors = list.map((c) => new THREE.Color(c)), c = new THREE.Color();
  for (let i = 0; i < dyes.length; i++) {
    c.fromArray(rgb, i * 3);
    const d = dyes[i] && (colors[dyes[i] - 1] ?? colors[0]);
    if (d) c.multiply(d);
    change?.(c);
    c.toArray(rgb, i * 3);
  }
  g.setAttribute("position", from.attributes.position); g.setAttribute("normal", from.attributes.normal); g.setAttribute("color", new THREE.BufferAttribute(rgb, 3));
  g.setIndex(from.index); g.userData.dyes = dyes; g.boundingSphere = from.boundingSphere;
  return g;
}

/** The part of a shape that takes a colour of the game, and the rest. For many at once, where every one has its own colour. */
export function split(from: THREE.BufferGeometry): [THREE.BufferGeometry, THREE.BufferGeometry] {
  const dyes = from.userData.dyes as Uint8Array, all = from.index!.array;
  return [true, false].map((want) => {
    const g = new THREE.BufferGeometry(), index: number[] = [];
    for (let i = 0; i < all.length; i += 3) if (dyes[all[i]] > 0 === want) index.push(all[i], all[i + 1], all[i + 2]);
    for (const k of ["position", "normal", "color"]) g.setAttribute(k, from.attributes[k]);
    g.setIndex(index); g.boundingSphere = from.boundingSphere;
    return g;
  }) as [THREE.BufferGeometry, THREE.BufferGeometry];
}

const files = new Map<string, Toys>();
/** The models of a game. Ask for them early: the first time starts the download. */
export function toys(file: string): Toys { let t = files.get(file); if (!t) files.set(file, (t = new Toys(file))); return t; }
