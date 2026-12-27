import * as THREE from "three";
import { colorOf, COLORS, TEAM_COLORS } from "../../../core/client/character.ts";
import { software, solid } from "../../../core/client/device.ts";
import { Effects } from "../../../core/client/effects.ts";
import { BLOCKS, CELL, isBuilt, teamOf } from "../cave.ts";
import type { BreachState, Player } from "../schema.ts";
import type { Content, LevelDef } from "../spec.ts";
import { Hazard, bridge } from "./hazard.ts";

const box = new THREE.BoxGeometry(1, 1, 1), ball = new THREE.SphereGeometry(1, 16, 12), can = new THREE.CylinderGeometry(1, 1, 1, 12), cone = new THREE.ConeGeometry(1, 1, 8), gemShape = new THREE.OctahedronGeometry(1);
/** Lies along z, so that the sawn end faces the camera. */
const log = new THREE.CylinderGeometry(1, 1, 1, 12).rotateX(Math.PI / 2);
const HIGH = 0.8;
const METAL = ["#6b5a48", "#9a8468", "#c3ccd8", "#4fe0d0"];
const some = (n: number) => { const v = Math.sin(n * 127.1) * 43758.5; return v - Math.floor(v); };
export interface Known { w: number; h: number; cells: Uint8Array }

function mesh(to: THREE.Object3D, geo: THREE.BufferGeometry, color: string, at: [number, number, number], size: [number, number, number], o: THREE.MeshStandardMaterialParameters = {}): THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial> {
  const m = new THREE.Mesh(geo, solid({ color, roughness: 0.75, ...o }) as THREE.MeshStandardMaterial);
  m.position.set(...at);
  m.scale.set(...size);
  m.castShadow = m.receiveShadow = true;
  to.add(m);
  return m;
}
/** Bark around it, and rings on the ends. */
function logMaterials(): THREE.Material[] {
  const c = document.createElement("canvas"), g = c.getContext("2d")!;
  c.width = c.height = 64;
  g.fillStyle = "#6b4526";
  g.fillRect(0, 0, 64, 64);
  for (const [r, color] of [[27, "#e3bd84"], [22, "#b98a50"], [19, "#e3bd84"], [14, "#b98a50"], [11, "#e3bd84"], [6, "#a87840"]] as const) { g.fillStyle = color; g.beginPath(); g.arc(32, 32, r, 0, 7); g.fill(); }
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  const end = solid({ map, roughness: 0.9 });
  return [solid({ color: "#8a5a33", roughness: 0.95 }), end, end];
}
function trash(o: THREE.Object3D): void { o.traverse((m) => { if (m instanceof THREE.Mesh) (m.material as THREE.Material).dispose(); }); o.removeFromParent(); }

/** A dwarf who faces +x. */
class Dwarf {
  readonly obj = new THREE.Group();
  private body = new THREE.Group();
  private arm = new THREE.Group();
  private pick = new THREE.Group();
  private sword = new THREE.Group();
  private bow = new THREE.Group();
  private feet: THREE.Mesh[] = [];
  private helmet; private plate; private pickHead; private blade; private horns: THREE.Mesh[] = [];
  private swings = -1; private swinging = 9; private walked = 0; private flash = 0;
  private coat: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  x = NaN; y = 0;

  constructor(coat: string, beard: string) {
    const B = this.body;
    this.coat = mesh(B, ball, coat, [0, 0.36, 0], [0.27, 0.29, 0.31]);
    mesh(B, can, "#3a2a1c", [0, 0.3, 0], [0.285, 0.07, 0.32]);
    mesh(B, box, "#ffcf5a", [0.28, 0.3, 0], [0.04, 0.09, 0.11]);
    this.plate = mesh(B, ball, "#c3ccd8", [0.09, 0.4, 0], [0.23, 0.17, 0.2], { metalness: 0.5, roughness: 0.4 });
    mesh(B, ball, "#e7b08a", [0.03, 0.7, 0], [0.19, 0.18, 0.2]);
    mesh(B, ball, beard, [0.13, 0.53, 0], [0.17, 0.22, 0.2]);
    mesh(B, ball, "#d98f6c", [0.23, 0.69, 0], [0.06, 0.055, 0.06]);
    for (const s of [-1, 1]) {
      mesh(B, ball, "#1b1310", [0.19, 0.745, s * 0.075], [0.028, 0.035, 0.028]);
      this.feet.push(mesh(this.obj, ball, "#33241a", [0.04, 0.07, s * 0.13], [0.14, 0.08, 0.09]));
      this.horns.push(mesh(B, cone, "#f3e6c8", [0, 0.93, s * 0.2], [0.045, 0.2, 0.045]));
      this.horns.at(-1)!.rotation.x = s * 0.6;
    }
    this.helmet = mesh(B, new THREE.SphereGeometry(1, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), "#6b5a48", [0, 0.75, 0], [0.225, 0.21, 0.235], { metalness: 0.4, roughness: 0.45 });
    mesh(B, box, coat, [0, 0.95, 0], [0.4, 0.1, 0.09]);
    for (const s of [-1, 1]) mesh(B, ball, coat, [0, 0.48, s * 0.27], [0.13, 0.12, 0.11]);
    // The arm that holds things, turning around the shoulder
    this.arm.position.set(0.02, 0.5, 0.28);
    mesh(this.arm, ball, coat, [0.1, -0.02, 0], [0.16, 0.08, 0.08]);
    for (const tool of [this.pick, this.sword]) { tool.position.set(0.24, 0, 0); this.arm.add(tool); }
    mesh(this.pick, can, "#7a5230", [0, 0.16, 0], [0.028, 0.5, 0.028]);
    this.pickHead = mesh(this.pick, box, "#9a8468", [0.02, 0.4, 0], [0.42, 0.07, 0.07], { metalness: 0.4, roughness: 0.4 });
    mesh(this.sword, box, "#5a3a22", [0, 0.02, 0], [0.05, 0.16, 0.05]);
    mesh(this.sword, box, "#ffcf5a", [0, 0.11, 0], [0.18, 0.04, 0.06]);
    this.blade = mesh(this.sword, box, "#c3ccd8", [0, 0.36, 0], [0.09, 0.48, 0.03], { metalness: 0.5, roughness: 0.3 });
    const curve = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.022, 6, 16, Math.PI * 1.1), solid({ color: "#8a5a2e" }));
    this.bow.add(curve);
    this.bow.position.set(-0.27, 0.48, 0);
    this.bow.rotation.set(0, Math.PI / 2, 0.6);
    B.add(this.arm, this.bow);
    this.obj.add(B);
    this.obj.scale.setScalar(1.25);
  }
  hit(): void { this.flash = 0.16; }
  update(p: Player, x: number, y: number, aim: number, fighting: boolean, dt: number): void {
    const moved = Number.isNaN(this.x) ? 0 : Math.hypot(x - this.x, y - this.y);
    this.walked += moved < 1 ? moved : 0;
    const pace = Math.min(1, moved / Math.max(dt, 0.001) / 3);
    this.x = x; this.y = y;
    if (p.swings !== this.swings) { if (this.swings >= 0) this.swinging = 0; this.swings = p.swings; }
    this.swinging += dt;
    this.flash -= dt;
    this.obj.position.set(x, 0, y);
    this.obj.rotation.y = -aim;
    const step = Math.sin(this.walked * 7) * pace;
    this.body.position.y = Math.abs(step) * 0.05;
    this.body.rotation.x = step * 0.09;
    this.feet.forEach((f, i) => { f.position.x = 0.04 + step * (i ? 0.14 : -0.14); f.position.y = 0.07 + Math.max(0, i ? step : -step) * 0.05; });
    const k = Math.min(1, this.swinging / 0.24);
    this.arm.rotation.z = -0.25 + (k < 1 ? (k < 0.25 ? k * 4 * 0.9 : 0.9 - (k - 0.25) / 0.75 * 0.9 - Math.sin((k - 0.25) / 0.75 * Math.PI) * 1.7) : 0);
    this.pick.visible = !fighting;
    this.sword.visible = fighting;
    this.bow.visible = p.bow > 0;
    this.pickHead.material.color.set(METAL[p.pick]);
    this.blade.material.color.set(METAL[p.sword]);
    this.helmet.material.color.set(METAL[p.armour]);
    this.plate.visible = p.armour > 0;
    this.plate.material.color.set(p.armour === 1 ? "#8b8f9b" : METAL[p.armour]);
    for (const h of this.horns) h.visible = p.armour > 1;
    this.coat.material.emissive?.set(this.flash > 0 ? "#ff5a4a" : "#000000");
  }
}

interface Flying { obj: THREE.Object3D; age: number }

export class BreachView {
  readonly renderer: THREE.WebGLRenderer;
  readonly fx: Effects;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(34, 1, 1, 160);
  private sun = new THREE.DirectionalLight("#fff0dc", 2.2);
  private lamp = new THREE.PointLight("#ffc080", 6, 8, 1.4);
  private rock: THREE.InstancedMesh | null = null;
  private bits: THREE.InstancedMesh | null = null;
  private logs: THREE.InstancedMesh | null = null;
  private floor: THREE.Mesh | null = null;
  private hazard = new Hazard();
  private things = new Map<number, { c: number; obj: THREE.Group }>();
  private dwarfs = new Map<string, { look: string; body: Dwarf }>();
  private flying = new Map<string, Flying>();
  private ghost: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private ring: THREE.Mesh;
  private doom: THREE.Mesh[] = [];
  private left = new Map<number, number>();
  private stale = true;
  private at = { x: 10, y: 10, zoom: 15 };
  private known: Known | null = null;
  private now = 0;
  private rocks: { level: LevelDef; content: Content } | null = null;
  zoom = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: !software });
    this.renderer.setPixelRatio(software ? 0.75 : Math.min(2, devicePixelRatio));
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.shadowMap.enabled = !software;
    this.scene.background = new THREE.Color("#0b0806");
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.bias = -0.0008;
    this.scene.add(new THREE.HemisphereLight("#eef0ff", "#5a4a46", 1.35), this.sun, this.sun.target, this.lamp);
    this.fx = new Effects(this.scene);
    this.scene.add(this.hazard.obj);
    this.ghost = new THREE.Mesh(box, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.45, depthWrite: false }));
    this.ghost.visible = false;
    this.scene.add(this.ghost);
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.5, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.8, depthWrite: false }));
    this.scene.add(this.ring);
    for (let i = 0; i < 4; i++) {
      const m = new THREE.Mesh(box, new THREE.MeshBasicMaterial({ color: "#ff2d12", transparent: true, opacity: 0.3, depthWrite: false }));
      m.visible = false;
      this.doom.push(m);
      this.scene.add(m);
    }
  }

  /** The map changed, or somebody edited the blocks. */
  setMap(known: Known, level: LevelDef, content: Content): void {
    if (!this.known || this.known.w !== known.w || this.known.h !== known.h) {
      for (const m of [this.rock, this.bits, this.logs]) if (m) { this.scene.remove(m); for (const one of [m.material].flat()) { (one as THREE.MeshStandardMaterial).map?.dispose(); one.dispose(); } m.dispose(); }
      const n = known.w * known.h;
      this.rock = new THREE.InstancedMesh(box, solid({ roughness: 0.95 }), n);
      this.bits = new THREE.InstancedMesh(gemShape, solid({ roughness: 0.35, metalness: 0.25 }), n * 4);
      this.logs = new THREE.InstancedMesh(log, logMaterials(), n * 4);
      for (const m of [this.rock, this.bits, this.logs]) { m.castShadow = m.receiveShadow = true; m.frustumCulled = false; this.scene.add(m); }
    }
    this.known = known;
    this.rocks = { level, content };
    this.left.clear();
    this.stale = true;
  }
  changed(at: number[]): void { for (const i of at) this.left.delete(i); this.stale = true; }
  chip(i: number, left: number): void { this.left.set(i, left); this.stale = true; }

  private layFloor(level: LevelDef, w: number, h: number): void {
    const key = `${w} ${h} ${level.floorColor}`;
    if (this.floor?.name === key) return;
    if (this.floor) { ((this.floor.material as THREE.MeshStandardMaterial).map)?.dispose(); trash(this.floor); }
    const c = document.createElement("canvas"), g = c.getContext("2d")!, P = 8;
    c.width = w * P; c.height = h * P;
    g.fillStyle = level.floorColor;
    g.fillRect(0, 0, c.width, c.height);
    for (let i = 0; i < w * h * 7; i++) { g.fillStyle = i % 2 ? "#00000018" : "#ffffff0d"; const s = 1 + Math.floor(Math.random() * 3); g.fillRect(Math.floor(Math.random() * c.width), Math.floor(Math.random() * c.height), s, s); }
    const map = new THREE.CanvasTexture(c);
    map.colorSpace = THREE.SRGBColorSpace;
    map.magFilter = THREE.NearestFilter;
    this.floor = new THREE.Mesh(new THREE.PlaneGeometry(w, h).rotateX(-Math.PI / 2), solid({ map, roughness: 1 }));
    this.floor.position.set(w / 2, 0, h / 2);
    this.floor.receiveShadow = true;
    this.floor.name = key;
    this.scene.add(this.floor);
  }

  private rebuild(): void {
    this.stale = false;
    const { w, h, cells } = this.known!, { level, content } = this.rocks!, m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3(), c = new THREE.Color();
    this.layFloor(level, w, h);
    this.hazard.set(this.known!);
    const open = (i: number) => cells[i] === CELL.FLOOR || cells[i] === CELL.HAZARD || (cells[i] >= 16 && cells[i] < CELL.UNKNOWN);
    let bit = 0, logs = 0;
    for (let i = 0; i < cells.length; i++) {
      const k = cells[i], x = i % w, y = Math.floor(i / w);
      if (open(i)) { this.rock!.setMatrixAt(i, m.makeScale(0, 0, 0)); continue; }
      const near = [-w - 1, -w, -w + 1, -1, 1, w - 1, w, w + 1].some((d) => open(i + d)), left = this.left.get(i) ?? 1, wall = k === CELL.WALL, high = (k === CELL.UNKNOWN ? 0.75 : wall ? 1.5 : HIGH + some(i) * 0.12) * (0.45 + 0.55 * left);
      const kind = BLOCKS[k], timber = kind === "wood";
      // Timber is a pile of logs, with only something dark in the gaps.
      this.rock!.setMatrixAt(i, m.compose(p.set(x + 0.5, high * (timber ? 0.4 : 0.5), y + 0.5), q.identity(), timber ? s.set(0.96, high * 0.8, 0.9) : s.set(1, high, 1)));
      if (k === CELL.UNKNOWN) c.set("#0d0a09");
      else if (wall) c.set((x + y) % 2 ? "#59606f" : "#69707f");
      else if (k === CELL.BEDROCK) c.set("#1d1816");
      else {
        c.set(kind === "stone" || kind === "chest" ? content.blocks[kind].blockColor : level.rockColor);
        c.offsetHSL(0, 0, (some(i + 7) - 0.5) * 0.06);
        if (!near) c.multiplyScalar(kind === "dirt" ? 0.5 : 0.75);
      }
      if (timber) c.set("#2a1a10");
      this.rock!.setColorAt(i, c);
      if (timber) for (let n = 0; n < 4; n++) {
        const r = some(i * 3 + n), up = high / 4;
        this.logs!.setMatrixAt(logs, m.compose(p.set(x + 0.25 + (n % 2) * 0.5, up + (n >> 1) * up * 2, y + 0.5 + (r - 0.5) * 0.05), q.setFromEuler(e.set(0, 0, r * 6)), s.set(0.25, 0.25 * high / 0.96, 0.98)));
        this.logs!.setColorAt(logs++, c.set("#ffffff").multiplyScalar((near ? 1 : 0.62) * (0.86 + r * 0.14)));
      }
      if (kind === "iron" || kind === "gem" || kind === "chest") for (let n = 0; n < 4; n++) {
        const r = some(i * 5 + n);
        m.compose(p.set(x + 0.25 + (n % 2) * 0.5 + (r - 0.5) * 0.2, high, y + 0.25 + (n >> 1) * 0.5 + (some(i + n * 3) - 0.5) * 0.2), q.setFromEuler(e.set(r * 3, r * 6, 0)), s.setScalar(kind === "gem" ? 0.12 + r * 0.1 : 0.11 + r * 0.06));
        this.bits!.setMatrixAt(bit, m);
        this.bits!.setColorAt(bit++, c.set(kind === "chest" ? "#fff0b0" : content.blocks[kind].blockColor));
      }
    }
    this.bits!.count = bit;
    this.logs!.count = logs;
    for (const r of [this.rock!, this.bits!, this.logs!]) { r.instanceMatrix.needsUpdate = true; if (r.instanceColor) r.instanceColor.needsUpdate = true; }
    for (const [i, t] of this.things) if (cells[i] !== t.c) { trash(t.obj); this.things.delete(i); }
    cells.forEach((k, i) => { if (teamOf(k) && !this.things.has(i)) this.things.set(i, { c: k, obj: this.furnish(k, i) }); });
  }

  private furnish(k: number, i: number): THREE.Group {
    const { w, cells } = this.known!, g = new THREE.Group(), color = TEAM_COLORS[teamOf(k)];
    g.position.set(i % w + 0.5, 0, Math.floor(i / w) + 0.5);
    this.scene.add(g);
    if (isBuilt(k, "barricade")) {
      for (let n = 0; n < 4; n++) mesh(g, box, n % 2 ? "#8a5c33" : "#9c6a3c", [-0.36 + n * 0.24, 0.34 + some(i + n) * 0.06, 0], [0.2, 0.7, 0.8]);
      mesh(g, box, color, [0, 0.74, 0], [1, 0.07, 0.16]);
    } else if (isBuilt(k, "bridge")) bridge(g, color, cells, i, w);
    else if (isBuilt(k, "spikes")) {
      mesh(g, box, color, [0, 0.02, 0], [0.9, 0.03, 0.9]);
      for (let n = 0; n < 9; n++) mesh(g, cone, "#c3ccd8", [-0.3 + (n % 3) * 0.3, 0.16, -0.3 + Math.floor(n / 3) * 0.3], [0.07, 0.3, 0.07], { metalness: 0.5, roughness: 0.35 });
    } else if (isBuilt(k, "turret")) {
      mesh(g, can, "#6b6f7b", [0, 0.25, 0], [0.4, 0.5, 0.4]);
      mesh(g, box, "#8a5c33", [0, 0.66, 0], [0.7, 0.1, 0.12]);
      mesh(g, box, "#c3ccd8", [0, 0.72, 0], [0.12, 0.1, 0.72]);
      mesh(g, can, color, [0, 0.55, 0], [0.3, 0.1, 0.3]);
    } else if (isBuilt(k, "forge")) {
      mesh(g, box, "#55504e", [0, 0.4, -0.1], [1, 0.8, 0.8]);
      mesh(g, box, "#ff8a2a", [0, 0.32, 0.31], [0.55, 0.4, 0.04], { emissive: "#ff6a10", emissiveIntensity: 1.6 });
      mesh(g, box, "#3b3d45", [0, 1, -0.2], [0.36, 0.5, 0.36]);
      mesh(g, box, "#9aa3b2", [0, 0.84, 0.15], [0.7, 0.12, 0.3], { metalness: 0.5, roughness: 0.4 });
    } else if (cells[i - 1] !== k && cells[i - w] !== k) {
      // The core covers two by two blocks. This is the first of them.
      mesh(g, box, "#4a4644", [0.5, 0.12, 0.5], [1.9, 0.24, 1.9]);
      const crystal = mesh(g, gemShape, color, [0.5, 0.95, 0.5], [0.52, 0.85, 0.52], { emissive: color, emissiveIntensity: 0.55, roughness: 0.2 });
      crystal.name = "crystal";
      for (const [x, z] of [[-0.25, -0.25], [1.25, -0.25], [-0.25, 1.25], [1.25, 1.25]]) mesh(g, box, "#5d5855", [x, 0.4, z], [0.26, 0.8, 0.26]);
    }
    return g;
  }

  /** Where on the floor the mouse points. */
  pointAt(px: number, py: number): { x: number; y: number } {
    const ray = new THREE.Raycaster(), out = new THREE.Vector3();
    ray.setFromCamera(new THREE.Vector2(px / innerWidth * 2 - 1, 1 - py / innerHeight * 2), this.camera);
    ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.3), out);
    return { x: out.x, y: out.z };
  }
  toScreen(x: number, y: number, up: number): { x: number; y: number } {
    const v = new THREE.Vector3(x, up, y).project(this.camera);
    return { x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight };
  }
  /** Shows where something would be built. */
  setGhost(at: { x: number; y: number; ok: boolean } | null): void {
    this.ghost.visible = !!at;
    if (!at) return;
    this.ghost.position.set(Math.floor(at.x) + 0.5, 0.4, Math.floor(at.y) + 0.5);
    this.ghost.scale.set(0.96, 0.8, 0.96);
    this.ghost.material.color.set(at.ok ? "#7dff8a" : "#ff5a4a");
  }
  hit(id: string): void { this.dwarfs.get(id)?.body.hit(); }

  update(state: BreachState, me: string, pos: (p: Player) => { x: number; y: number; aim: number }, dt: number, focus: { x: number; y: number }, wide: boolean, sees: (x: number, y: number) => boolean): void {
    if (!this.known || !this.rocks) return;
    this.now += dt;
    if (this.stale) this.rebuild();
    const { w, h } = this.known, self = state.players.get(me);
    this.ring.visible = !!self?.alive && self.inGame && !wide;
    this.ring.position.set(focus.x, 0.03, focus.y);

    for (const [id, p] of state.players) {
      const at = pos(p), shown = p.alive && p.inGame && sees(at.x, at.y), look = `${colorOf(p)} ${COLORS[p.color % COLORS.length]}`;
      let d = this.dwarfs.get(id);
      if (!shown || d?.look !== look) { if (d) { trash(d.body.obj); this.dwarfs.delete(id); d = undefined; } if (!shown) continue; }
      if (!d) { d = { look, body: new Dwarf(...look.split(" ") as [string, string]) }; this.scene.add(d.body.obj); this.dwarfs.set(id, d); }
      let foe = false;
      for (const o of state.players.values()) if (o.alive && o.inGame && o.team !== p.team && Math.hypot(o.x - p.x, o.y - p.y) < 3.2 && sees(o.x, o.y)) foe = true;
      d.body.update(p, at.x, at.y, at.aim, foe, dt);
    }
    for (const [id, d] of this.dwarfs) if (!state.players.has(id)) { trash(d.body.obj); this.dwarfs.delete(id); }

    for (const [id, a] of state.arrows) {
      const f = this.fly(id, () => { const g = new THREE.Group(); mesh(g, box, "#e9d7b0", [0, 0, 0], [0.5, 0.035, 0.035]); mesh(g, box, TEAM_COLORS[a.team], [-0.22, 0, 0], [0.12, 0.09, 0.09]); g.rotation.y = -Math.atan2(a.vy, a.vx); return g; }, dt);
      const x = a.x + a.vx * f.age, y = a.y + a.vy * f.age;
      f.obj.position.set(x, 0.5, y);
      f.obj.visible = sees(x, y);
    }
    for (const [id, b] of state.bombs) {
      const f = this.fly(id, () => { const g = new THREE.Group(); mesh(g, ball, "#23212a", [0, 0, 0], [0.17, 0.17, 0.17], { roughness: 0.3 }); mesh(g, ball, "#ffb347", [0, 0.2, 0], [0.05, 0.05, 0.05], { emissive: "#ff7a10", emissiveIntensity: 2 }); return g; }, dt);
      const k = Math.min(1, f.age / b.fly), x = b.x + (b.tx - b.x) * k, y = b.y + (b.ty - b.y) * k;
      f.obj.position.set(x, 0.18 + Math.sin(k * Math.PI) * 1.4, y);
      f.obj.scale.setScalar(k < 1 ? 1 : 1 + 0.25 * Math.abs(Math.sin((f.age - b.fly) * 14)));
      f.obj.visible = sees(x, y);
    }
    for (const [id, f] of this.flying) if (!state.arrows.has(id) && !state.bombs.has(id)) { trash(f.obj); this.flying.delete(id); }
    for (const t of this.things.values()) { const c = t.obj.getObjectByName("crystal"); if (c) { c.rotation.y = this.now * 0.7; c.position.y = 0.95 + Math.sin(this.now * 2) * 0.06; } }

    this.hazard.update(dt, this.fx, focus);
    // The part of the cave that is coming down
    const a = state.safe, bad = a < 1, x0 = w / 2 * (1 - a), x1 = w - x0, y0 = h / 2 * (1 - a), y1 = h - y0;
    ([[x0 / 2, h / 2, x0, h], [(x1 + w) / 2, h / 2, w - x1, h], [w / 2, y0 / 2, x1 - x0, y0], [w / 2, (y1 + h) / 2, x1 - x0, h - y1]] as const).forEach(([x, y, sx, sy], i) => {
      const m = this.doom[i];
      m.visible = bad && sx > 0.01 && sy > 0.01;
      m.position.set(x, 0.5, y);
      m.scale.set(Math.max(0.01, sx), 1, Math.max(0.01, sy));
      (m.material as THREE.MeshBasicMaterial).opacity = 0.26 + Math.sin(this.now * 5) * 0.06;
    });
    if (bad && Math.random() < dt * 25) {
      const x = Math.random() * w, y = Math.random() * h;
      if (x < x0 || x > x1 || y < y0 || y > y1) this.fx.burst(x, 3, y, 5, "#6e5846", { speed: 1, up: 0, size: 0.4, life: 0.9 });
    }

    const wideZoom = Math.max(h + 3, (w + 3) / Math.max(0.5, innerWidth / innerHeight)), zoom = wide ? wideZoom : this.zoom, k = 1 - Math.exp(-dt * (wide ? 4 : 9));
    this.at.x += ((wide ? w / 2 : focus.x) - this.at.x) * k;
    this.at.y += ((wide ? h / 2 : focus.y) - this.at.y) * k;
    this.at.zoom += (zoom - this.at.zoom) * (1 - Math.exp(-dt * 5));
    this.fx.update(dt);
    const width = innerWidth, height = innerHeight, r = this.renderer;
    if (r.domElement.width !== Math.floor(width * r.getPixelRatio()) || r.domElement.height !== Math.floor(height * r.getPixelRatio())) r.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    const far = this.at.zoom / 2 / Math.tan(this.camera.fov / 2 * Math.PI / 180), shake = this.fx.trauma ** 2 * 0.5 * this.shake, jx = Math.sin(this.now * 71) * shake, jy = Math.cos(this.now * 57) * shake;
    this.camera.position.set(this.at.x + jx, far * 0.87, this.at.y + far * 0.49 + jy);
    this.camera.lookAt(this.at.x + jx, 0, this.at.y + jy);
    this.lamp.position.set(focus.x, 1.7, focus.y);
    this.sun.position.set(this.at.x - 9, 20, this.at.y + 7);
    this.sun.target.position.set(this.at.x, 0, this.at.y);
    const s = Math.max(12, this.at.zoom), cam = this.sun.shadow.camera;
    if (Math.abs(cam.right - s) > 0.5) { Object.assign(cam, { left: -s, right: s, top: s, bottom: -s, near: 1, far: 60 }); cam.updateProjectionMatrix(); }
    r.render(this.scene, this.camera);
  }
  shake = 1;
  private fly(id: string, make: () => THREE.Object3D, dt: number): Flying {
    let f = this.flying.get(id);
    if (!f) { f = { obj: make(), age: 0 }; this.scene.add(f.obj); this.flying.set(id, f); } else f.age += dt;
    return f;
  }
}
