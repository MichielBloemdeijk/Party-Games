import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { TREE, UNIT, type Field } from "../level.ts";
import type { Solid } from "../solids.ts";
import type { LevelDef } from "../spec.ts";
import { software } from "../../../core/client/device.ts";
import { RAW, WHITE, simplePicture } from "./soft.ts";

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
const speckle = (g: CanvasRenderingContext2D, s: number, n: number, strength: number) => {
  for (let i = 0; i < n; i++) {
    g.fillStyle = `rgba(${Math.random() < 0.5 ? "0,0,0" : "255,255,255"},${Math.random() * strength})`;
    g.fillRect(Math.random() * s, Math.random() * s, 1 + Math.random() * 3, 1 + Math.random() * 3);
  }
};
/** One texture tile is one block level high, so the lines show how high something is. */
const panel = () => canvasTexture(256, (g, s) => {
  g.fillStyle = "#f4f4f4"; g.fillRect(0, 0, s, s);
  speckle(g, s, 500, 0.05);
  g.strokeStyle = "rgba(20,30,60,.28)"; g.lineWidth = 6; g.strokeRect(0, 0, s, s);
  g.strokeStyle = "rgba(255,255,255,.9)"; g.lineWidth = 3; g.strokeRect(6, 6, s - 12, s - 12);
  g.fillStyle = "rgba(20,30,60,.25)";
  for (const x of [22, s - 22]) for (const y of [22, s - 22]) { g.beginPath(); g.arc(x, y, 5, 0, 7); g.fill(); }
});
const stripes = () => canvasTexture(256, (g, s) => {
  g.fillStyle = "#fff"; g.fillRect(0, 0, s, s);
  g.fillStyle = "rgba(0,0,0,.12)";
  for (let i = 0; i < 4; i++) g.fillRect(0, i * (s / 4), s, s / 8);
  speckle(g, s, 400, 0.05);
});
const planks = () => canvasTexture(256, (g, s) => {
  g.fillStyle = "#c98f55"; g.fillRect(0, 0, s, s);
  for (let i = 0; i < 5; i++) { g.fillStyle = `rgba(70,35,5,${0.05 + (i % 3) * 0.07})`; g.fillRect(0, (i * s) / 5, s, s / 5); g.fillStyle = "rgba(50,25,5,.55)"; g.fillRect(0, (i * s) / 5, s, 4); }
  g.strokeStyle = "#8a5a2c"; g.lineWidth = 34; g.strokeRect(0, 0, s, s);
  speckle(g, s, 500, 0.07);
});
const turf = () => canvasTexture(512, (g, s) => {
  g.fillStyle = "#f0f0f0"; g.fillRect(0, 0, s, s);
  g.fillStyle = "rgba(0,0,0,.05)"; g.fillRect(0, 0, s / 2, s); 
  for (let i = 0; i < 5000; i++) { g.fillStyle = `rgba(${Math.random() < 0.6 ? "0,20,0" : "255,255,200"},${Math.random() * 0.13})`; g.fillRect(Math.random() * s, Math.random() * s, 2, 3 + Math.random() * 6); }
});
const net = () => canvasTexture(64, (g, s) => { g.clearRect(0, 0, s, s); g.strokeStyle = "rgba(255,255,255,.75)"; g.lineWidth = 3; g.beginPath(); g.moveTo(0, 0); g.lineTo(s, s); g.moveTo(s, 0); g.lineTo(0, s); g.stroke(); });

const leaves = () => canvasTexture(256, (g, s) => {
  g.fillStyle = "#d8d8d8"; g.fillRect(0, 0, s, s);
  for (let i = 0; i < 1500; i++) {
    const x = Math.random() * s, y = Math.random() * s, v = Math.random();
    g.fillStyle = v < 0.5 ? `rgba(0,30,0,${0.1 + v * 0.3})` : `rgba(255,255,220,${(v - 0.4) * 0.5})`;
    // Also on the other side, so that no seam shows.
    for (const dx of [-s, 0, s]) for (const dy of [-s, 0, s]) { g.beginPath(); g.ellipse(x + dx, y + dy, 9, 5, v * 40, 0, 7); g.fill(); }
  }
});
const bark = () => canvasTexture(128, (g, s) => {
  g.fillStyle = "#e6e6e6"; g.fillRect(0, 0, s, s);
  for (let i = 0; i < 60; i++) { g.fillStyle = `rgba(${Math.random() < 0.7 ? "30,15,0" : "255,240,220"},${0.1 + Math.random() * 0.2})`; g.fillRect(Math.random() * s, Math.random() * s, 2 + Math.random() * 4, 20 + Math.random() * 50); }
});

/** A block or wedge with texture coordinates in units, so that patterns keep their size. */
function shape(s: Solid): THREE.BufferGeometry {
  const high = s.z1 - s.z0;
  if (s.kind === "can") {
    const g = new THREE.CylinderGeometry(s.w / 2, s.w / 2, high, 28).toNonIndexed(), uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 4, (uv.getY(i) * high) / UNIT);
    return g.translate(s.x, s.z0 + high / 2, s.y);
  }
  const U = s.w / 2, V = s.d / 2, lo = s.kind === "ramp" ? s.lo : s.z1, pos: number[] = [], uv: number[] = [], b = s.z0;
  const crate = s.look === "crate";
  const quad = (p: [number, number, number][], su: number, sv: number) => {
    const t = crate ? [[0, 0], [1, 0], [1, 1], [0, 1]] : [[0, 0], [su, 0], [su, sv], [0, sv]];
    for (const i of [0, 1, 2, 0, 2, 3]) { pos.push(...p[i]); uv.push(t[i][0], t[i][1]); }
  };
  const wide = s.w / UNIT, deep = s.d / UNIT;
  quad([[-U, lo, V], [U, s.z1, V], [U, s.z1, -V], [-U, lo, -V]], Math.hypot(s.w, s.z1 - lo) / UNIT, deep); // top
  quad([[-U, b, -V], [U, b, -V], [U, b, V], [-U, b, V]], wide, deep); // bottom
  quad([[U, b, V], [U, b, -V], [U, s.z1, -V], [U, s.z1, V]], deep, high / UNIT);
  if (lo > b) quad([[-U, b, -V], [-U, b, V], [-U, lo, V], [-U, lo, -V]], deep, (lo - b) / UNIT);
  quad([[-U, b, V], [U, b, V], [U, s.z1, V], [-U, lo, V]], wide, high / UNIT);
  quad([[U, b, -V], [-U, b, -V], [-U, lo, -V], [U, s.z1, -V]], wide, high / UNIT);
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return g.rotateY(-s.a).translate(s.x, 0, s.y);
}

/** The grass of the whole field in one picture, with the shadows of everything that never moves. */
function shaded(f: Field, grass: THREE.CanvasTexture, sun: THREE.Vector3): THREE.CanvasTexture {
  const size = 2048, w = f.hx * 2, d = f.hy * 2;
  const t = canvasTexture(size, (g, s) => {
    const tile = 8;
    for (let x = 0; x < w; x += tile) for (let y = 0; y < d; y += tile) g.drawImage(grass.image as HTMLCanvasElement, (x / w) * s, (y / d) * s, (tile / w) * s, (tile / d) * s);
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
    g.globalAlpha = 0.3;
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

const T = { panel: panel(), stripes: stripes(), planks: planks(), net: net(), leaves: leaves(), bark: bark() };

/** Everything that stands still: blocks, floor, nets and the woods around them. */
export class FieldMesh {
  readonly obj = new THREE.Group();
  private own: { dispose(): void }[] = [];
  private paintable: { m: THREE.MeshLambertMaterial; from: THREE.Color }[] = [];
  private painted = 0;

  /** `sun` points towards the sun. */
  constructor(f: Field, l: LevelDef, sun: THREE.Vector3) {
    const keep = <X extends { dispose(): void }>(x: X): X => { this.own.push(x); return x; };
    const add = (g: THREE.BufferGeometry, m: THREE.Material, cast = true, receive = true) => {
      const mesh = new THREE.Mesh(keep(g), m);
      mesh.castShadow = cast; mesh.receiveShadow = receive;
      this.obj.add(mesh);
      return mesh;
    };
    const mat = (color: THREE.ColorRepresentation, map: THREE.Texture | null = null) => {
      const m = keep(new THREE.MeshLambertMaterial({ color, map }));
      if (map && RAW) m.defines = { ...m.defines, ...RAW };
      this.paintable.push({ m, from: m.color.clone() });
      return m;
    };
    const looks = { block: mat(l.blockColor, T.panel), accent: mat(l.accentColor, T.stripes), crate: mat("#ffffff", T.planks), hedge: mat(new THREE.Color(l.floorColor).lerp(new THREE.Color("#2f6b32"), 0.75), T.leaves), trunk: mat("#8a6444", T.bark) };
    for (const [look, m] of Object.entries(looks)) {
      const parts = f.solids.filter((s) => s.look === look).map((s) => { const g = shape(s); g.deleteAttribute("normal"); g.computeVertexNormals(); return g; });
      if (parts.length) add(mergeGeometries(parts)!, m);
      for (const p of parts) p.dispose();
    }

    const grass = turf(), ground = new THREE.Color(l.floorColor), floor = keep(software ? shaded(f, grass, sun) : grass);
    if (software) grass.dispose(); else floor.repeat.set(f.hx / 4, f.hy / 4);
    add(new THREE.PlaneGeometry(f.hx * 2, f.hy * 2).rotateX(-Math.PI / 2), mat(ground, floor), false);
    // Drawn after everything that stands on it, so that hidden parts cost nothing.
    add(new THREE.CircleGeometry(170, 48).rotateX(-Math.PI / 2).translate(0, -0.05, 0), mat(ground.clone().multiplyScalar(0.72)), false, false).renderOrder = 1;

    // A line through the middle and around the edge.
    const line = keep(new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.55, depthWrite: false }));
    const strip = (x: number, y: number, w: number, d: number) => add(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2).translate(x, 0.012, y), line, false, false);
    strip(0, 0, f.hx * 2, 0.12);
    for (const s of [-1, 1]) { strip(s * (f.hx - 0.3), 0, 0.12, f.hy * 2 - 0.6); strip(0, s * (f.hy - 0.3), f.hx * 2 - 0.6, 0.12); }

    // Nets between posts, with a padded edge below.
    const pad = mat(new THREE.Color(l.accentColor).lerp(new THREE.Color("#26324a"), 0.35), T.stripes), post = mat("#46506a");
    const mesh = keep(new THREE.MeshBasicMaterial({ map: T.net, transparent: true, opacity: 0.28, side: THREE.DoubleSide, depthWrite: false }));
    if (WHITE) mesh.defines = { ...mesh.defines, ...WHITE };
    for (const [along, half, off] of [[true, f.hx, f.hy], [false, f.hy, f.hx]] as const) for (const s of [-1, 1]) {
      const turn = along ? 0 : Math.PI / 2, x = along ? 0 : s * off, y = along ? s * off : 0;
      const base = new THREE.BoxGeometry(half * 2 + 0.3, 0.7, 0.3);
      for (let i = 0; i < base.attributes.uv.count; i++) base.attributes.uv.setX(i, base.attributes.uv.getX(i) * half);
      add(base.rotateY(turn).translate(x + (along ? 0 : s * 0.15), 0.35, y + (along ? s * 0.15 : 0)), pad);
      const g = new THREE.PlaneGeometry(half * 2, 5);
      for (let i = 0; i < 4; i++) g.attributes.uv.setXY(i, g.attributes.uv.getX(i) * half * 4, g.attributes.uv.getY(i) * 10);
      add(g.rotateY(turn).translate(x, 3.2, y), mesh, false, false);
      const n = Math.max(2, Math.round(half / 3)), posts = [];
      for (let i = 0; i <= n; i++) { const p = -half + (i * half * 2) / n; posts.push(new THREE.CylinderGeometry(0.07, 0.07, 5.8, 8).translate(along ? p : x + s * 0.2, 2.9, along ? y + s * 0.2 : p)); }
      add(mergeGeometries(posts)!, post);
      for (const p of posts) p.dispose();
    }

    // Branches of the trees on the field. They start above everybody's head and stop nothing.
    const tall = f.solids.filter((s) => s.look === "trunk");
    if (tall.length) {
      const cones: THREE.BufferGeometry[] = [];
      tall.forEach((s, i) => {
        const k = 0.9 + ((i * 7) % 5) * 0.05, tint = new THREE.Color("#4f8a45").offsetHSL(((i * 3) % 5) / 90 - 0.02, 0, ((i * 13) % 7) / 90 - 0.03);
        for (const [r, h, up] of [[2.1, 2.6, 5.2], [1.6, 2.3, 6.7], [1.05, 2, 8.1]]) {
          const g = new THREE.ConeGeometry(r * k, h, 8).rotateY(i * 1.7).translate(s.x, up, s.y).toNonIndexed(), n = g.attributes.position.count, a = new Float32Array(n * 3);
          g.computeVertexNormals();
          for (let v = 0; v < n; v++) tint.toArray(a, v * 3);
          g.setAttribute("color", new THREE.BufferAttribute(a, 3));
          cones.push(g);
        }
      });
      add(mergeGeometries(cones)!, keep(new THREE.MeshLambertMaterial({ vertexColors: true })));
      for (const g of cones) g.dispose();
    }

    // Trees around the field
    const spots: [number, number, number][] = [];
    for (let i = 0; i < 150; i++) {
      const a = i * 2.39996, r = 1.25 + ((i * 7.3) % 10) / 7;
      spots.push([Math.cos(a) * (f.hx + 5) * r, Math.sin(a) * (f.hy + 7) * r, 0.8 + ((i * 3.7) % 10) / 9]);
    }
    const inside = ([x, y]: [number, number, number]) => Math.abs(x) < f.hx + 3 && Math.abs(y) < f.hy + 3, trees = spots.filter((s) => !inside(s));
    const leaf = keep(new THREE.MeshLambertMaterial({ flatShading: true })), wood = mat("#6b4a2f"), m = new THREE.Matrix4(), c = new THREE.Color();
    if (software) { this.plantOnce(trees, ground, keep); return; }
    const crowns = keep(new THREE.InstancedMesh(keep(mergeGeometries([new THREE.ConeGeometry(2.2, 3.6, 7).translate(0, 3.4, 0), new THREE.ConeGeometry(1.7, 3, 7).translate(0, 5.3, 0), new THREE.ConeGeometry(1.1, 2.4, 7).translate(0, 7, 0)])!), leaf, trees.length));
    const trunks = keep(new THREE.InstancedMesh(keep(new THREE.CylinderGeometry(0.25, 0.35, 2, 6).translate(0, 1, 0)), wood, trees.length));
    trees.forEach(([x, y, s], i) => {
      m.makeRotationY(i).scale(new THREE.Vector3(s, s, s)).setPosition(x, 0, y);
      crowns.setMatrixAt(i, m); trunks.setMatrixAt(i, m);
      crowns.setColorAt(i, c.copy(ground).multiplyScalar(0.5).offsetHSL(0, 0.05, ((i * 13) % 10) / 160));
    });
    this.obj.add(crowns, trunks);
  }

  /** All trees as one object. Without graphics acceleration that is faster than many copies. */
  private plantOnce(trees: [number, number, number][], ground: THREE.Color, keep: <X extends { dispose(): void }>(x: X) => X): void {
    const parts: THREE.BufferGeometry[] = [], m = new THREE.Matrix4(), c = new THREE.Color();
    trees.forEach(([x, y, s], i) => {
      m.makeRotationY(i).scale(new THREE.Vector3(s, s, s)).setPosition(x, 0, y);
      const add = (from: THREE.BufferGeometry, color: THREE.Color, flat: boolean) => {
        const g = flat ? from.toNonIndexed() : from;
        g.deleteAttribute("uv");
        if (flat) g.computeVertexNormals();
        g.applyMatrix4(m);
        const n = g.attributes.position.count, a = new Float32Array(n * 3);
        for (let k = 0; k < n; k++) color.toArray(a, k * 3);
        g.setAttribute("color", new THREE.BufferAttribute(a, 3));
        parts.push(g);
      };
      c.copy(ground).multiplyScalar(0.5).offsetHSL(0, 0.05, ((i * 13) % 10) / 160);
      for (const [r, h, up] of [[2.2, 3.6, 3.4], [1.7, 3, 5.3], [1.1, 2.4, 7]]) add(new THREE.ConeGeometry(r, h, 7).translate(0, up, 0), c, true);
      add(new THREE.CylinderGeometry(0.25, 0.35, 2, 6, 1, true).translate(0, 1, 0).toNonIndexed(), new THREE.Color("#6b4a2f"), false);
    });
    const all = keep(mergeGeometries(parts)!), leaf = keep(new THREE.MeshLambertMaterial({ vertexColors: true }));
    for (const p of parts) p.dispose();
    this.obj.add(new THREE.Mesh(all, leaf));
  }

  /** Covers everything in one colour. `k` from 0 (clean) to 1. */
  cover(color: string, k: number): void {
    if (k === this.painted) return;
    this.painted = k;
    const c = new THREE.Color(color);
    this.paintable.forEach(({ m, from }, i) => m.color.copy(from).lerp(c.clone().offsetHSL(0, 0, ((i % 3) - 1) * 0.05), k * 0.8));
  }

  dispose(): void { for (const o of this.own) o.dispose(); }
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
