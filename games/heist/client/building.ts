import * as THREE from "three";
import { software } from "../../../core/client/device.ts";
import { CELL, DOOR, OUTSIDE, type Door, type Place } from "../place.ts";
import type { LevelDef } from "../spec.ts";
import { LOW, TALL, banner, chandelier, clutter, curtain, picture, pipes, sconce, screens, shelf, wreck, type Tones } from "./furniture.ts";
import { SUNK, WALL, shine, sinks, type Light } from "./glow.ts";
import type { Mirror } from "./mirror.ts";
import { GAP, floors, themesOf, windowsOf, type Theme } from "./rooms.ts";
import { G, drop, mat, put, shade, soft, some, still, turned } from "./shapes.ts";
import { Street } from "./street.ts";
import { SHOWPIECES } from "./showpieces.ts";
import { cameraModel, fuseModel, phoneModel } from "./things.ts";
import { Movers, walls, type Clear } from "./walls.ts";

const H = Math.PI / 2, BRASS = () => mat("#e0ae4e", { metal: 0.75, rough: 0.28 });
/** How high the chandeliers hang. */
const LAMP = 3.3;
/** Makes four shapes of a group, one for each corner of the building, so that what is out of sight costs nothing. */
function quarters(g: THREE.Group, p: Place, hung: boolean): void {
  const parts = [0, 1, 2, 3].map(() => new THREE.Group());
  for (const o of [...g.children]) parts[(o.position.x > p.w / 2 ? 1 : 0) + (o.position.z > p.h / 2 ? 2 : 0)].add(o);
  for (const q of parts) if (q.children.length) { still(q, { hung }); g.add(q); }
  g.userData.lose = (tag: string) => { for (const q of parts) (q.userData.lose as ((t: string) => void) | undefined)?.(tag); };
}
/** The chain of a chandelier, that fades away where the ceiling would be. */
let links: THREE.Mesh | null = null;
function chain(): THREE.Object3D {
  if (!links) {
    const c = document.createElement("canvas"), g = c.getContext("2d")!; c.width = 32; c.height = 512; g.lineWidth = 5;
    for (let i = 0; i < 20; i++) { g.strokeStyle = i % 2 ? "#ffd98a" : "#c8913c"; g.globalAlpha = Math.min(1, i / 13); g.beginPath(); g.ellipse(16, 12 + i * 25.6, i % 2 ? 4 : 9, 17, 0, 0, 7); g.stroke(); }
    const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; links = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 3).translate(0, 2, 0), new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false }));
  }
  return links.clone();
}
/** A door that can open: how far it is, and how far it wants to be. */
interface Gate { obj: THREE.Group; left: THREE.Group; right: THREE.Group | null; wheel: THREE.Group | null; bolts: THREE.Object3D[] | null; kind: number; open: number; want: number; speed: number; turn: number }

/** The building, the street around it and what stands in the rooms. */
export class Building {
  readonly obj = new THREE.Group();
  readonly gates: (Gate | null)[] = [];
  readonly cameras: THREE.Group[] = [];
  readonly phone = phoneModel();
  readonly fuse = fuseModel();
  readonly street: Street;
  readonly themes: Theme[];
  readonly lamps: { obj: THREE.Group; x: number; y: number; up: number }[] = [];
  /** Red lamps that turn when there is an alarm. */
  readonly beacons: { x: number; y: number }[] = [];
  /** What goes down when it stands in the way. */
  readonly movers: Movers;
  private low = new THREE.Group(); private tall = new THREE.Group(); private rooms_ = new THREE.Group();
  private broken = new Set<number>();
  private free: (() => void)[] = [];
  private place: Place;
  private tones = new Map<number, Tones>();

  constructor(p: Place, level: LevelDef, id: string, mirror: Mirror, colors: string[]) {
    this.place = p;
    const themes = (this.themes = themesOf(p, id, level)), windows = windowsOf(p), lights: Light[] = [], words = this.front(p, level), movers = (this.movers = new Movers(p));
    for (let x = Math.floor(words.x - words.w / 2 - 0.6); x < words.x + words.w / 2 + 0.6; x++) windows.delete(words.y * p.w + x);
    this.street = new Street(p, level, mirror, colors);
    const f = floors(p, themes, mirror), w = walls(p, themes, level, id, windows, movers, { y: words.y, x0: words.x - words.w / 2 - 0.5, x1: words.x + words.w / 2 + 0.5 });
    this.obj.add(this.street.obj, f.mesh, w.mesh); this.free.push(f.free, w.free);
    lights.push(...this.street.lights); for (const c of p.cars) lights.push({ x: c.x, y: c.y, color: "#ffd9a8", reach: 6, power: 1.15, own: true });
    const at = (x: number, y: number) => (x < 0 || y < 0 || x >= p.w || y >= p.h ? 0 : p.cells[y * p.w + x]), roomAt = (x: number, y: number) => p.rooms.findIndex((r) => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h);

    // ------------------------------------------------ what stands in the rooms
    const tall = this.tall, hung = new THREE.Group(), isle = new Set<number>();
    // One big piece in the middle of a room, over several squares.
    p.islands.forEach((i, k) => {
      const t = themes[roomAt(i.x, i.y)] ?? themes[0], s = SHOWPIECES[t.name], g = new THREE.Group(), cells: number[] = [], x = i.x + i.w / 2, y = i.y + i.h / 2;
      for (let v = i.y; v < i.y + i.h; v++) for (let u = i.x; u < i.x + i.w; u++) { const n = v * p.w + u; cells.push(n); isle.add(n); this.tones.set(n, s ? { ...t, wood: s.bits } : t); }
      g.position.set(x, 0.01, y); g.rotation.y = i.h > i.w ? -H : 0; g.userData.tag = `i${k}`; s?.draw(g, Math.max(i.w, i.h), t);
      if (s?.high) { g.userData.cell = [i.x, i.y]; movers.add(cells, i.y + i.h - 0.2, 1.7); (g.userData as { high?: boolean }).high = true; }
      (s?.high ? tall : this.low).add(g); lights.push({ x, y, color: s?.light ?? t.lamp, reach: 3.4, power: 0.42 });
    });
    for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) {
      const c = at(x, y), n = y * p.w + x;
      if ((c !== CELL.TALL && c !== CELL.LOW) || isle.has(n)) continue;
      const t = themes[roomAt(x, y)] ?? themes[0], g = new THREE.Group(), list = c === CELL.TALL ? t.tall : t.low, kind = list[Math.floor(some(n * 1.7 + 3) * list.length)];
      // The back goes against the wall.
      const back = at(x, y - 1) === CELL.WALL ? 0 : at(x - 1, y) === CELL.WALL ? H : at(x + 1, y) === CELL.WALL ? -H : at(x, y + 1) === CELL.WALL ? 0 : some(n) < 0.5 ? 0 : (Math.floor(some(n + 5) * 4) - 1) * H;
      const wallBehind = back === 0 ? at(x, y - 1) === CELL.WALL : back === H ? at(x - 1, y) === CELL.WALL : back === -H ? at(x + 1, y) === CELL.WALL : false, near = wallBehind ? GAP - 0.03 : 0;
      g.position.set(x + 0.5 - Math.sin(back) * near, 0.01, y + 0.5 - Math.cos(back) * near); g.rotation.y = back; g.userData.tag = String(n);
      if (c === CELL.TALL) { g.userData.cell = [x, y]; movers.add([n], y + 0.95, 1.7); }
      (c === CELL.TALL ? TALL : LOW)[kind]?.(g, n, t);
      this.tones.set(n, t);
      (c === CELL.TALL ? tall : this.low).add(g);
      if (kind === "lamp" || kind === "desk") lights.push({ x: x + 0.5, y: y + (back === 0 ? 0.75 : 0.5), color: "#ffc070", reach: 3.4, power: 0.5 });
    }
    // ------------------------------------------------ what hangs on the walls
    p.rooms.forEach((r, i) => {
      const t = themes[i], off = (x: number, y: number, far: number) => p.doors.every((d) => Math.hypot(d.x + (d.flat ? 1 : 0.5) - x, d.y + (d.flat ? 0.5 : 1) - y) > far) && p.cameras.every((c) => Math.hypot(c.x - x, c.y - y) > 1) && Math.hypot(p.fuse.x - x, p.fuse.y - y) > 1.7;
      const hang = (x: number, y: number, a: number, _n: number, high = 1.32) => { const g = new THREE.Group(); g.position.set(x - Math.sin(a) * GAP, high, y - Math.cos(a) * GAP); g.rotation.y = a; g.userData.cell = [Math.floor(x - Math.sin(a) * 0.5), Math.floor(y - Math.cos(a) * 0.5)]; hung.add(g); return g; };
      const sides: { at: (u: number) => [number, number, number]; long: number; cell: (u: number) => [number, number] }[] = [
        { at: (u) => [r.x + u, r.y, 0], long: r.w, cell: (u) => [r.x + Math.floor(u), r.y - 1] }, { at: (u) => [r.x, r.y + r.h - u, H], long: r.h, cell: (u) => [r.x - 1, r.y + r.h - 1 - Math.floor(u)] }, { at: (u) => [r.x + r.w, r.y + u, -H], long: r.h, cell: (u) => [r.x + r.w, r.y + Math.floor(u)] },
      ];
      sides.forEach((s, k) => {
        const taken: number[] = [];
        for (let u = 0.5; u < s.long; u++) { const [cx, cy] = s.cell(u); if (windows.has(cy * p.w + cx)) { const [x, y, a] = s.at(u); taken.push(u); if (t.art !== "none" || !t.floor) curtain(hang(x, y, a, u), t.cloth); } }
        for (let u = 1 + some(i * 7 + k) * 0.6, n = 0; u < s.long - 0.7; n++) {
          const [x, y, a] = s.at(u), seed = i * 31 + k * 11 + n, tallBehind = at(Math.floor(x + Math.sin(a) * 0.5), Math.floor(y + Math.cos(a) * 0.5)) === CELL.TALL;
          if (!off(x, y, 1.75) || taken.some((v) => Math.abs(v - u) < 1.35) || (tallBehind && t.art !== "banners")) { u += 0.5; continue; }
          if (n % 2 === 1 && !software) { sconce(hang(x, y, a, seed, 1.5)); lights.push({ x: x + Math.sin(a) * 0.45, y: y + Math.cos(a) * 0.45, color: t.lamp, reach: 3.2, power: 0.55 }); u += 1.05; continue; }
          if (t.art === "pictures") { const wide = 0.75 + some(seed) * 0.65; picture(hang(x, y, a, seed, 1.36), seed, wide, 0.66 + some(seed + 3) * 0.3); }
          else if (t.art === "shelves") shelf(hang(x, y, a, seed), seed, t); else if (t.art === "banners") banner(hang(x, y, a, seed, 1.25), some(seed) < 0.6 ? t.cloth : t.accent); else if (t.art === "screens") screens(hang(x, y, a, seed), seed); else if (t.art === "pipes") pipes(hang(x, y, a, seed));
          u += t.art === "pipes" ? 1 : 1.25;
        }
      });
      // The lamp of the room: a chandelier where it fits, and otherwise the light just comes from above.
      const cx = r.x + r.w / 2, cy = r.y + r.h / 2, many = r.w > 9 || r.h > 9 ? 2 : 1;
      for (let n = 0; n < many; n++) {
        const x = cx + (many > 1 && r.w >= r.h ? (n - 0.5) * r.w * 0.5 : 0), y = cy + (many > 1 && r.h > r.w ? (n - 0.5) * r.h * 0.5 : 0);
        lights.push({ x, y, color: t.lamp, reach: Math.max(5.5, Math.min(9, Math.hypot(r.w, r.h) * 0.72)), power: 1.18 * t.power });
        if (r.w >= 6 && r.h >= 6 && !r.vault && ["salon", "lobby", "hall", "gallery", "restaurant", "board"].includes(t.name) && many < 2 && this.lamps.length < 3 && !software) { const g = new THREE.Group(); chandelier(g, r.w * r.h > 48); still(g, { shadow: false }); g.add(chain()); g.position.set(x, LAMP, y); this.obj.add(g); this.lamps.push({ obj: g, x, y, up: 0 }); }
      }
      // A red lamp on the back wall, next to a door and never above it.
      let bx = r.x + r.w / 2; { let least = 99; for (let x = r.x + 0.7; x <= r.x + r.w - 0.7; x += 0.35) { const free = p.doors.every((d) => !d.flat || Math.abs(d.y + 0.5 - r.y) > 1.2 || Math.abs(d.x + 1 - x) > 1.35), far = Math.abs(x - r.x - r.w / 2 - 0.8); if (free && at(Math.floor(x), r.y - 1) === CELL.WALL && far < least) { least = far; bx = x; } } }
      this.beacons.push({ x: bx, y: r.y + 0.5 });
      const red = hang(bx, r.y, 0, i, WALL - 0.22); put(red, G.box, mat("#2a2f3f", { metal: 0.5, rough: 0.4 }), 0, 0, 0.06, [0.24, 0.12, 0.14]); put(red, G.half, mat("#ff3b30", { glow: 0.7, rough: 0.2 }), 0, 0.06, 0.08, [0.09, 0.14, 0.09]);
    });
    // Small things in the corners and along the walls.
    for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) {
      const n = y * p.w + x, i = at(x, y) === CELL.FLOOR ? roomAt(x, y) : -1;
      if (i < 0) continue;
      const [a, u, v] = at(x, y - 1) === CELL.WALL ? [0, 0, -0.5] : at(x - 1, y) === CELL.WALL ? [H, -0.5, 0] : at(x + 1, y) === CELL.WALL ? [-H, 0.5, 0] : [9, 0, 0], corner = Number(at(x, y - 1) === CELL.WALL) + Number(at(x - 1, y) === CELL.WALL || at(x + 1, y) === CELL.WALL) > 1;
      if (a > 8 || some(n * 2.3 + 1) > (corner ? 0.95 : software ? 0.12 : 0.4) || p.doors.some((d) => Math.hypot(d.x + (d.flat ? 1 : 0.5) - x - 0.5, d.y + (d.flat ? 0.5 : 1) - y - 0.5) < 2.1) || Math.hypot(p.phone.x - x - 0.5, p.phone.y - y - 0.5) < 1.6 || Math.hypot(p.fuse.x - x - 0.5, p.fuse.y - y - 0.5) < 1.6) continue;
      const g = new THREE.Group(); g.position.set(x + 0.5 + u * (1 + GAP * 2) + (corner && !a ? (at(x - 1, y) === CELL.WALL ? -0.25 : 0.25) : 0), 0.01, y + 0.5 + v * (1 + GAP * 2)); g.rotation.y = a; clutter(g, n, themes[i]); tall.add(g);
    }
    // ------------------------------------------------ doors
    const wood = mat("#6d4229", { rough: 0.42 }), trim = mat("#8b5a37", { rough: 0.45 });
    this.gates = p.doors.map((d, n) => {
      const flat = d.flat, cx = d.x + (flat ? 1 : 0.5), cy = d.y + (flat ? 0.5 : 1), street = d.rooms[1] < 0;
      movers.add(flat ? [d.y * p.w + d.x, d.y * p.w + d.x + 1] : [d.y * p.w + d.x, (d.y + 1) * p.w + d.x], cy, WALL - SUNK, flat);
      if (street) this.entrance(hung, p, d, cx, cy, level, lights);
      if (d.kind === DOOR.OPEN) return null;
      const g = new THREE.Group(); g.position.set(cx, 0, cy); g.rotation.y = flat ? 0 : H; g.userData.cell = [d.x, d.y];
      this.obj.add(g);
      if (d.kind === DOOR.VAULT) return this.vault(g, d);
      const leaf = (s: number) => {
        const l = new THREE.Group(), m = new THREE.Group(); l.position.set(s * 1, 0, 0); g.add(l); l.add(m);
        put(m, G.box, wood, -s * 0.5, 0.98, 0, [0.98, 1.92, 0.12]);
        for (const z of [-1, 1]) { for (const y of [0.52, 1.42]) { put(m, G.box, trim, -s * 0.5, y, z * 0.065, [0.7, y < 1 ? 0.7 : 0.72, 0.03]); put(m, G.box, wood, -s * 0.5, y, z * 0.075, [0.52, y < 1 ? 0.52 : 0.54, 0.03]); } put(m, G.ball, BRASS(), -s * 0.9, 1.0, z * 0.11, 0.05); put(m, G.box, BRASS(), -s * 0.9, 1.0, z * 0.07, [0.09, 0.26, 0.02]); }
        if (s > 0) for (const z of [-1, 1]) { put(m, G.box, mat("#ffc247", { glow: 0.55, metal: 0.4, rough: 0.35 }), -0.98, 0.72, z * 0.12, [0.26, 0.22, 0.09]); put(m, G.thin, mat("#dfe5ee", { metal: 0.9, rough: 0.2 }), -0.98, 0.85, z * 0.12, [0.08, 0.08, 0.1], [H, 0, 0]); put(m, G.ball, mat("#2b2220"), -0.98, 0.73, z * 0.168, [0.03, 0.04, 0.01]); }
        still(m, { hung: true });
        return l;
      };
      void n;
      return { obj: g, left: leaf(-1), right: leaf(1), wheel: null, bolts: null, kind: d.kind, open: 0, want: 0, speed: 0, turn: 0 };
    });
    for (const [g, sunk] of [[tall, true], [hung, true], [this.low, false]] as const) quarters(g, p, sunk);
    this.rooms_.add(tall, this.low); this.obj.add(this.rooms_, hung);
    this.sign(p, words);

    for (const c of p.cameras) { const g = cameraModel(); g.position.set(c.x, 0, c.y); this.cameras.push(g); this.obj.add(g); }
    this.phone.position.set(p.phone.x - Math.cos(p.phone.a) * (0.3 + GAP), 0, p.phone.y - Math.sin(p.phone.a) * (0.3 + GAP)); this.phone.rotation.y = -p.phone.a + H;
    this.fuse.position.set(p.fuse.x - Math.cos(p.fuse.a) * (0.98 + GAP), 0, p.fuse.y - Math.sin(p.fuse.a) * (0.98 + GAP)); this.fuse.rotation.y = -p.fuse.a;
    this.obj.add(this.phone, this.fuse);
    // Light falls into the building through its windows, and out of it.
    for (const i of windows) { const x = i % p.w + 0.5, y = Math.floor(i / p.w) + 0.5, dx = x < OUTSIDE + 1 ? -1 : x > p.w - OUTSIDE - 1 ? 1 : 0, dy = dx ? 0 : y < OUTSIDE + 1 ? -1 : 1; lights.push({ x: x + dx * 1.1, y: y + dy * 1.1, color: "#ffb768", reach: 3.6, power: 0.75 }); }
    this.free.push(shine(p, lights, this.beacons, new Set()));
  }

  /** The way in from the street: a carpet, an awning and two lamps. */
  private entrance(to: THREE.Group, p: Place, d: Door, cx: number, cy: number, level: LevelDef, lights: Light[]): void {
    const g = new THREE.Group(), out = d.flat ? (d.y === OUTSIDE ? Math.PI : 0) : d.x === OUTSIDE ? -H : H, c = level.rugColor;
    g.position.set(cx - Math.sin(out) * 0.18, 0, cy - Math.cos(out) * 0.18); g.rotation.y = out; g.userData.cell = [d.x, d.y]; to.add(g);
    for (let i = 0; i < 7; i++) put(g, soft(0.36, 0.05, 1.05, 0.02), mat(i % 2 ? "#f3ead6" : c, { rough: 0.9 }), -1.08 + i * 0.36, 1.82 + 0.0, 0.98, 1, [0.42, 0, 0]);
    for (let i = 0; i < 7; i++) put(g, G.box, mat(i % 2 ? "#f3ead6" : c, { rough: 0.9 }), -1.08 + i * 0.36, 1.52, 1.46, [0.35, 0.2, 0.03]);
    for (const s of [-1, 1]) {
      put(g, G.box, mat("#efe6d2", { rough: 0.5 }), s * 1.12, 1.02, 0.55, [0.2, 2.04, 0.16]); put(g, G.tube, BRASS(), s * 1.42, 1.3, 0.62, [0.03, 0.2, 0.03]); put(g, soft(0.2, 0.3, 0.2, 0.04), mat("#ffd592", { glow: 2.8 }), s * 1.42, 1.5, 0.66); put(g, G.cone, BRASS(), s * 1.42, 1.71, 0.66, [0.16, 0.12, 0.16]);
      // Doors that stand open, and two little trees.
      if (d.kind === DOOR.OPEN) put(g, G.box, mat(shade(c, -0.08), { rough: 0.45 }), s * 1.0, 0.95, 0.98, [0.09, 1.86, 0.9]);
      put(g, turned([[0.16, 0], [0.24, 0.3], [0.25, 0.34], [0, 0.33]], 14), mat("#4d5468", { rough: 0.6 }), s * 1.75, 0, 0.95); for (const [y, r] of [[0.62, 0.27], [1.02, 0.2]]) put(g, G.low, mat("#2f7a4c", { rough: 0.9 }), s * 1.75, y, 0.95, r); put(g, G.tube, mat("#5b4030"), s * 1.75, 0.6, 0.95, [0.03, 0.6, 0.03]);
    }
    put(g, G.box, mat(c, { rough: 0.95 }), 0, 0.012, 1.55, [1.5, 0.024, 2.1]); for (const s of [-1, 1]) put(g, G.box, mat("#e2b65a", { rough: 0.7 }), s * 0.68, 0.014, 1.55, [0.06, 0.026, 2.1]);
    lights.push({ x: cx + Math.sin(out) * 1.3, y: cy + Math.cos(out) * 1.3, color: "#ffc27a", reach: 5, power: 1.25, own: true });
    void p;
  }

  /** Where the name of the building goes: on the longest piece of the front, away from the doors. */
  private front(p: Place, level: LevelDef): { x: number; y: number; w: number; h: number; text: string } {
    const y = p.h - OUTSIDE - 1; let best = [OUTSIDE + 1, OUTSIDE + 6];
    for (let x = OUTSIDE + 1, from = x; x <= p.w - OUTSIDE - 1; x++) if (x === p.w - OUTSIDE - 1 || p.cells[y * p.w + x] !== CELL.WALL) { if (x - from > best[1] - best[0]) best = [from, x]; from = x + 1; }
    const text = level.name.toUpperCase(), room = best[1] - best[0] - 1.6, w = Math.min(room, text.length * 0.78 + 0.6);
    return { x: (best[0] + best[1]) / 2, y, w, h: 1.1, text };
  }
  /** The name of the building in lights, flat on the front. There it never hides anybody. */
  private sign(p: Place, at: { x: number; y: number; w: number; h: number; text: string }): void {
    const c = document.createElement("canvas"), g = c.getContext("2d")!, face = getComputedStyle(document.documentElement).getPropertyValue("--title") || "system-ui, sans-serif"; c.height = 170; c.width = Math.round(170 * at.w / at.h);
    let size = 128; const font = () => `900 ${size}px ${face}`; g.font = font(); while (g.measureText(at.text).width > c.width - 60) { size -= 4; g.font = font(); }
    g.textBaseline = "middle"; g.textAlign = "center"; g.lineJoin = "round"; g.shadowColor = "#ff9a3c"; g.shadowBlur = 18; g.fillStyle = "#ffd98f"; g.fillText(at.text, c.width / 2, 92);
    const map = new THREE.CanvasTexture(c), geo = new THREE.PlaneGeometry(at.w, at.h), m = new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false }), mesh = new THREE.Mesh(geo, m), cell = [Math.floor(at.x), at.y]; geo.setAttribute("cell", new THREE.Float32BufferAttribute([...cell, ...cell, ...cell, ...cell], 2));
    map.colorSpace = THREE.SRGBColorSpace; m.color.setScalar(1.15); map.anisotropy = 8; sinks(m); const z = at.y + 1 - GAP; mesh.position.set(at.x, 1.22, z + 0.13); mesh.layers.enable(1);
    const board = new THREE.Group(); board.userData.cell = cell; put(board, soft(at.w + 0.3, at.h * 0.96, 0.08, 0.03), mat("#1b1f30", { rough: 0.5, metal: 0.3 }), at.x, 1.22, z + 0.05); for (const v of [-1, 1]) put(board, G.box, BRASS(), at.x, 1.22 + v * at.h * 0.48, z + 0.08, [at.w + 0.34, 0.05, 0.1]);
    for (let i = 0, n = Math.round(at.w / 0.42); i <= n; i++) for (const v of [-1, 1]) put(board, G.ball, mat("#ffe2a0", { glow: 2.6 }), at.x - at.w / 2 + i * at.w / n, 1.22 + v * at.h * 0.48, z + 0.14, 0.035);
    this.obj.add(still(board, { hung: true, shadow: false }), mesh);
    this.free.push(() => { map.dispose(); m.dispose(); geo.dispose(); }); void p;
  }

  /** A round door of steel, far bigger than the hole behind it, with a wheel, bolts and a lot of weight. */
  private vault(g: THREE.Group, d: Door): Gate {
    const steel = mat("#b4c0d2", { metal: 0.85, rough: 0.24 }), dark = mat("#56627a", { metal: 0.8, rough: 0.35 }), gold = mat("#f0b83c", { metal: 0.8, rough: 0.22 }), R = 1.42, up = 1.5, hinge = new THREE.Group(), body = new THREE.Group(), wheel = new THREE.Group(), frame = new THREE.Group(), bolts: THREE.Object3D[] = [];
    // The side that people come from.
    const way = this.place.rooms[d.rooms[0]]?.vault === (d.flat ? d.y > this.place.rooms[d.rooms[0]].y : d.x > this.place.rooms[d.rooms[0]].x) ? 1 : -1, face = new THREE.Group(); face.rotation.y = way > 0 ? 0 : Math.PI; g.add(face);
    face.userData.cell = g.userData.cell;
    // A front of steel plates around a round hole, with rings that get smaller.
    const hole = new THREE.Shape(); hole.moveTo(-1.95, 0); hole.lineTo(-1.95, 2.9); hole.lineTo(-1.6, 3.2); hole.lineTo(1.6, 3.2); hole.lineTo(1.95, 2.9); hole.lineTo(1.95, 0); hole.lineTo(-1.95, 0); { const r = new THREE.Path(); r.absarc(0, up, R + 0.04, 0, Math.PI * 2, true); hole.holes.push(r); }
    const plate = new THREE.ExtrudeGeometry(hole, { depth: 0.34, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 1, curveSegments: 28 }); put(frame, plate, dark, 0, 0, 0.28);
    for (const [r, z] of [[R + 0.12, 0.66], [R - 0.12, 0.4], [R - 0.3, 0.2]]) { const t = new THREE.TorusGeometry(r, 0.08, 8, 44); put(frame, t, r > R ? gold : steel, 0, up, z); }
    for (let i = 0; i < 16; i++) { const a = i * Math.PI / 8; put(frame, G.half, steel, Math.cos(a) * (R + 0.32), Math.min(3.05, Math.max(0.12, up + Math.sin(a) * (R + 0.32))), 0.67, 0.07, [H, 0, 0]); }
    put(frame, G.box, mat("#ffcf3a", { rough: 0.5 }), 0, 0.02, 1.0, [3, 0.02, 0.6]); for (let i = 0; i < 9; i++) put(frame, G.box, mat("#1c1f2b", { rough: 0.6 }), -1.32 + i * 0.33, 0.024, 1.0, [0.15, 0.024, 0.6], [0, 0.4, 0]);
    for (const s of [-1, 1]) { put(frame, G.tube, gold, s * 2.15, 1.0, 0.5, [0.05, 0.3, 0.05]); put(frame, soft(0.2, 0.34, 0.2, 0.05), mat("#ffd592", { glow: 2.4 }), s * 2.15, 1.28, 0.5); }
    face.add(still(frame, { hung: true }));
    hinge.position.set(-R - 0.1, up, 0.72); face.add(hinge); body.position.set(R + 0.1, 0, -0.18); hinge.add(body);
    for (const [r, z, m] of [[R, 0.12, steel], [R * 0.93, 0.2, dark], [R * 0.84, 0.25, steel], [R * 0.5, 0.29, dark], [R * 0.9, -0.12, dark], [R * 0.76, -0.3, steel]] as const) put(body, turned([[0, -0.1], [r - 0.03, -0.1], [r, -0.07], [r, 0.07], [r - 0.03, 0.1], [0, 0.1]], 44), m, 0, 0, z, 1, [H, 0, 0]);
    for (let i = 0; i < 16; i++) { const a = i * Math.PI / 8; put(body, G.ball, gold, Math.cos(a) * R * 0.68, Math.sin(a) * R * 0.68, 0.35, 0.06); put(body, G.tube, steel, Math.cos(a) * R * 0.76, Math.sin(a) * R * 0.76, -0.12, [0.07, 0.42, 0.07], [H, 0, 0]); }
    put(body, soft(0.34, 1.5, 0.3, 0.06), dark, -R - 0.02, 0, 0.08); for (const y of [-0.5, 0.5]) put(body, G.tube, gold, -R - 0.12, y, 0.1, [0.13, 0.34, 0.13]);
    put(wheel, G.ring, gold, 0, 0, 0.52, 0.5, [H, 0, 0]); for (let i = 0; i < 5; i++) { const a = i * Math.PI * 0.4; put(wheel, G.tube, gold, Math.cos(a) * 0.27, Math.sin(a) * 0.27, 0.52, [0.045, 0.54, 0.045], [0, 0, a - H]); put(wheel, G.ball, gold, Math.cos(a) * 0.62, Math.sin(a) * 0.62, 0.52, 0.085); } put(wheel, G.tube, steel, 0, 0, 0.44, [0.14, 0.3, 0.14], [H, 0, 0]);
    // Eight bolts, that let go one after the other.
    for (let i = 0; i < 8; i++) { const a = H - i * Math.PI / 4, b = new THREE.Group(), m = new THREE.Group(); b.rotation.z = a; body.add(b); b.add(m); put(m, G.tube, steel, R - 0.02, 0, 0.32, [0.085, 0.5, 0.085], [0, 0, H]); put(m, soft(0.3, 0.26, 0.16, 0.04), gold, R * 0.78, 0, 0.34); still(m, { hung: true }); bolts.push(m); }
    for (const x of [body, wheel]) still(x, { hung: true });
    body.add(wheel);
    return { obj: g, left: hinge, right: null, wheel, bolts, kind: DOOR.VAULT, open: 0, want: 0, speed: 0, turn: 0 };
  }

  /** What is broken cannot be made whole again. The big piece in the middle of a room goes as a whole, and says its name. */
  smash(cell: number): { x: number; y: number; tones: Tones; name: string } | null {
    if (this.broken.has(cell)) return null;
    const p = this.place, W = p.w, x = cell % W, y = Math.floor(cell / W), k = p.islands.findIndex((i) => x >= i.x && x < i.x + i.w && y >= i.y && y < i.y + i.h), i = p.islands[k], tones = this.tones.get(cell) ?? this.themes[0], g = new THREE.Group(), all: number[] = [];
    if (i) for (let v = i.y; v < i.y + i.h; v++) for (let u = i.x; u < i.x + i.w; u++) all.push(v * W + u); else all.push(cell);
    for (const n of all) { this.broken.add(n); const o = new THREE.Group(); wreck(o, n, tones); o.position.set(n % W + 0.5, 0, Math.floor(n / W) + 0.5); g.add(o); }
    for (const from of [this.low, this.tall]) (from.userData.lose as (t: string) => void)(i ? `i${k}` : String(cell));
    still(g); g.position.y = 0.01; this.obj.add(g);
    return i ? { x: i.x + i.w / 2, y: i.y + i.h / 2, tones, name: SHOWPIECES[this.themes[p.rooms.findIndex((r) => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h)]?.name]?.name ?? "" } : { x: x + 0.5, y: y + 0.5, tones, name: "" };
  }

  /** For the door of the vault: how long ago it was unlocked, in seconds. */
  private show: number[] = [];
  /** Starts the opening of the vault at x, y. */
  unlock(x: number, y: number): void { let best = -1, near = 9; this.place.doors.forEach((d, n) => { const far = Math.hypot(d.x + (d.flat ? 1 : 0.5) - x, d.y + (d.flat ? 0.5 : 1) - y); if (d.kind === DOOR.VAULT && far < near) { near = far; best = n; } }); if (best >= 0) this.show[best] = 0.001; }
  step(dt: number, now: number, lock: (n: number) => number, shut: boolean, me: Clear | null, high: number): void {
    this.movers.step(dt, me, high); this.rooms_.visible = !me?.all; for (const c of this.cameras) c.visible = !me?.all; this.phone.visible = this.fuse.visible = !me?.all; for (const g of this.gates) if (g) g.obj.visible = !me?.all;
    this.gates.forEach((g, n) => {
      if (!g) return;
      const l = lock(n);
      g.want = l > 0 ? 0 : 1;
      if (g.kind === DOOR.VAULT) {
        // The wheel turns while somebody works at it. Then every bolt lets go, it waits for a breath, and then the door swings.
        if (this.show[n] > 0) { this.show[n] += dt; } const t = this.show[n] ?? 0, open = t > 0 || g.want ? 1 : 0;
        g.turn += ((1 - l / 100) * 9 + open * 7 - g.turn) * Math.min(1, dt * (open ? 5 : 3)); g.wheel!.rotation.z = -g.turn;
        g.bolts!.forEach((b, i) => { const k = open ? (t ? Math.max(0, Math.min(1, (t - 0.45 - i * 0.09) / 0.07)) : 1) : 0; b.position.x = -0.3 * k; });
        const s = open ? (t ? Math.max(0, Math.min(1, (t - 1.35) / 1.25)) : 1) : 0; g.open = s * s * (3 - 2 * s) * 1.95 + (s > 0.9 ? Math.sin((s - 0.9) * 31) * 0.02 : 0);
        g.left.rotation.y = -g.open;
      } else {
        g.speed += ((g.want * 1.85 - g.open) * 60 - g.speed * 7) * dt; g.open = Math.max(-0.05, g.open + g.speed * dt);
        const j = l > 0 && l < 100 ? Math.sin(now * 40) * 0.01 : 0;
        g.left.rotation.y = g.open + j; g.right!.rotation.y = -g.open - j;
      }
    });
    for (const l of this.lamps) {
      // A lamp between you and the camera goes up, out of the way.
      const near = shut || (!!me && me.all) || (!!me && Math.abs(me.x - l.x) < 2 && me.y - l.y < 1.4 && me.y - l.y > -3.6) ? 1 : 0; l.up += (near - l.up) * Math.min(1, dt * 5);
      l.obj.position.y = LAMP + l.up * 5; l.obj.visible = l.up < 0.96; l.obj.rotation.set(Math.sin(now * 0.9 + l.x) * 0.03, 0, Math.cos(now * 0.7 + l.y) * 0.03);
    }
  }
  dispose(): void { for (const f of this.free) f(); this.movers.free(); this.street.dispose(); drop(this.obj); }
}
