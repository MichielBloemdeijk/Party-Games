import * as THREE from "three";
import { TREE, type Field } from "../level.ts";
import type { LevelDef } from "../spec.ts";
import { software } from "../../../core/client/device.ts";
import { Fragments } from "./fragments.ts";
import { Builder } from "./builder.ts";
import type { Paintwork } from "./paintwork.ts";
import { placeOf, type Alive, type PlaceKind } from "./places.ts";
import { WHITE, simplePicture } from "./soft.ts";

export function canvasTexture(size: number, draw: (g: CanvasRenderingContext2D, s: number) => void, repeat = true): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  draw(c.getContext("2d")!, size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  simplePicture(t);
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

/** The shadows of everything that never moves, in one picture. For when there are no real ones. */
function shaded(f: Field, sun: THREE.Vector3): THREE.CanvasTexture {
  const size = 1024, w = f.hx * 2, d = f.hy * 2;
  const t = canvasTexture(size, (g, s) => {
    const mask = document.createElement("canvas");
    mask.width = mask.height = s;
    const p = mask.getContext("2d")!;
    p.fillStyle = "#000";
    for (const b of f.solids) {
      const round = b.kind === "can", corners: [number, number][] = [];
      const n = round ? 20 : 4;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2, u = round ? (Math.cos(a) * b.w) / 2 : ((i === 1 || i === 2 ? 1 : -1) * b.w) / 2, v = round ? (Math.sin(a) * b.w) / 2 : ((i > 1 ? 1 : -1) * b.d) / 2;
        const x = b.x + u * Math.cos(b.a) - v * Math.sin(b.a), y = b.y + u * Math.sin(b.a) + v * Math.cos(b.a);
        // Light comes from the sun, so a point lands on the ground on the other side.
        for (const z of [b.z0, b.kind === "ramp" && u < 0 ? b.lo : b.z1]) corners.push([x - (sun.x / sun.y) * z, y - (sun.z / sun.y) * z]);
      }
      p.beginPath();
      for (const [x, y] of around(corners)) p.lineTo(((x + f.hx) / w) * s, ((y + f.hy) / d) * s);
      p.fill();
      if (b.look !== "trunk") continue;
      p.beginPath();
      p.ellipse(((b.x - (sun.x / sun.y) * (TREE + 0.6) + f.hx) / w) * s, ((b.y - (sun.z / sun.y) * (TREE + 0.6) + f.hy) / d) * s, (1.8 / w) * s, (1.8 / d) * s, 0, 0, 7);
      p.fill();
    }
    g.globalAlpha = 0.34;
    g.filter = "blur(3px)";
    g.drawImage(mask, 0, 0);
  }, false);
  t.generateMipmaps = true;
  return t;
}
/** The outline around points. */
function around(points: [number, number][]): [number, number][] {
  const p = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const half = (list: [number, number][]) => {
    const out: [number, number][] = [];
    for (const q of list) {
      while (out.length > 1) { const [a, b] = out.slice(-2); if ((b[0] - a[0]) * (q[1] - a[1]) - (b[1] - a[1]) * (q[0] - a[0]) > 0) break; out.pop(); }
      out.push(q);
    }
    return out.slice(0, -1);
  };
  return [...half(p), ...half(p.reverse())];
}

const free = (root: THREE.Object3D) => root.traverse((o) => { (o.userData.free as (() => void) | undefined)?.(); });

/** Everything that stands still: the field as a real place, and the world around it. */
export class FieldMesh {
  readonly obj: THREE.Group;
  readonly place: PlaceKind;
  private alive: Alive | void;
  readonly fragments: Fragments;

  constructor(f: Field, l: LevelDef, work: Paintwork, phone: boolean, sun: THREE.Vector3) {
    this.place = placeOf(l);
    const b = new Builder(f, l, work);
    this.alive = this.place.build(b, phone);
    this.obj = b.done();
    this.fragments = new Fragments(f, this.obj, b.braces);
    if (!software) return;
    const map = shaded(f, sun), g = new THREE.PlaneGeometry(f.hx * 2, f.hy * 2).rotateX(-Math.PI / 2), m = new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), o = new THREE.Mesh(g, m);
    o.position.y = 0.01; o.userData.free = () => { map.dispose(); g.dispose(); m.dispose(); }; this.obj.add(o);
  }
  update(dt: number, t: number, smoke: (x: number, y: number, z: number, n: number, color: string, size: number) => void): void { this.alive?.update(dt, t, smoke); }
  dispose(): void { free(this.obj); }
}

const MARKS = 260;
interface Mark { bunker?: string }
/** Paint on walls and floors. The oldest marks make room for new ones. */
export class Splats {
  private meshes: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>[];
  private marks: (Mark | undefined)[][] = [[], [], []];
  private next = 0;
  private m = new THREE.Matrix4();
  private c = new THREE.Color();
  readonly textures: THREE.CanvasTexture[];

  constructor(scene: THREE.Scene) {
    this.textures = [0, 1, 2].map(() => canvasTexture(128, (g, s) => {
      g.fillStyle = "#fff";
      const blob = (x: number, y: number, r: number) => { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
      blob(s / 2, s / 2, s * 0.2);
      for (let i = 0; i < 15; i++) {
        const a = Math.random() * 7, r = s * (0.16 + Math.random() * 0.27), big = s * (0.075 - (r / s) * 0.12);
        for (let k = 0; k < 6; k++) blob(s / 2 + (Math.cos(a) * r * k) / 6, s / 2 + (Math.sin(a) * r * k) / 6, Math.max(1.5, s * 0.055 * (1 - k / 7)));
        blob(s / 2 + Math.cos(a) * r, s / 2 + Math.sin(a) * r, Math.max(2.5, big));
      }
    }, false));
    this.meshes = this.textures.map((map) => {
      // One object with room for all marks: much faster than a copy per mark without graphics acceleration.
      const geo = new THREE.BufferGeometry(), index: number[] = [], uv: number[] = [];
      for (let i = 0; i < MARKS; i++) { index.push(...[0, 1, 2, 0, 2, 3].map((k) => i * 4 + k)); uv.push(0, 0, 1, 0, 1, 1, 0, 1); }
      geo.setIndex(index);
      geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
      for (const name of ["position", "color"]) geo.setAttribute(name, new THREE.BufferAttribute(new Float32Array(MARKS * 12), 3).setUsage(THREE.DynamicDrawUsage));
      geo.setDrawRange(0, 0);
      const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map, vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
      if (WHITE) mesh.material.defines = { ...mesh.material.defines, ...WHITE };
      mesh.frustumCulled = false;
      scene.add(mesh);
      return mesh;
    });
    this.clear();
  }

  /** `fits` says whether a point lies on a surface, so that paint does not hang over edges. */
  add(at: THREE.Vector3, normal: THREE.Vector3, size: number, color: string, fits: (p: THREE.Vector3) => boolean, bunker?: string): void {
    const spin = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.random() * 7), turn = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal).multiply(spin);
    const corner = new THREE.Vector3();
    for (; size > 0.12; size *= 0.7) {
      let ok = true;
      for (const [x, y] of [[1, 1], [-1, 1], [1, -1], [-1, -1], [1.2, 0], [-1.2, 0], [0, 1.2], [0, -1.2]]) {
        corner.set(x * size * 0.32, y * size * 0.32, 0).applyQuaternion(turn).add(at).addScaledVector(normal, -0.06);
        if (!fits(corner)) { ok = false; break; }
      }
      if (ok) break;
    }
    const k = this.next++, set = k % 3, i = Math.floor(k / 3) % MARKS, mesh = this.meshes[set];
    this.m.compose(at.clone().addScaledVector(normal, 0.012 + (k % 9) * 0.0012), turn, new THREE.Vector3(size, size, 1));
    const { position, color: tint } = mesh.geometry.attributes as Record<string, THREE.BufferAttribute>;
    this.c.set(color);
    [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]].forEach(([x, y], n) => {
      corner.set(x, y, 0).applyMatrix4(this.m).toArray(position.array, (i * 4 + n) * 3);
      this.c.toArray(tint.array, (i * 4 + n) * 3);
    });
    for (const a of [position, tint]) { a.addUpdateRange(i * 12, 12); a.needsUpdate = true; }
    mesh.geometry.setDrawRange(0, Math.max(mesh.geometry.drawRange.count, (i + 1) * 6));
    this.marks[set][i] = { bunker };
  }

  /** Removes the paint that was on a bunker. */
  drop(bunker: string): void {
    this.marks.forEach((list, set) => list.forEach((mark, i) => { if (mark?.bunker === bunker) this.hide(set, i); }));
  }
  private hide(set: number, i: number): void {
    const { position } = this.meshes[set].geometry.attributes as Record<string, THREE.BufferAttribute>;
    position.array.fill(0, i * 12, i * 12 + 12);
    position.addUpdateRange(i * 12, 12);
    position.needsUpdate = true;
    this.marks[set][i] = undefined;
  }
  clear(): void {
    this.next = 0;
    this.marks = [[], [], []];
    for (const mesh of this.meshes) mesh.geometry.setDrawRange(0, 0);
  }
}
