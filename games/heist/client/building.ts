import * as THREE from "three";
import { software, solid } from "../../../core/client/device.ts";
import { CELL, DOOR, OUTSIDE, lap, onRoad, type Place } from "../place.ts";
import type { LevelDef } from "../spec.ts";
import { G, mat, put, shade, some, still } from "./shapes.ts";
import { cameraModel, fuseModel, phoneModel } from "./things.ts";

const WALL = 1.05, H = Math.PI / 2;

/** The building, the street around it and what stands in the rooms. Everything that never moves is one shape per colour. */
export class Building {
  readonly obj = new THREE.Group();
  readonly doors: (THREE.Group | null)[] = [];
  readonly cameras: THREE.Group[] = [];
  readonly phone = phoneModel();
  readonly fuse = fuseModel();
  private free: (() => void)[] = [];

  constructor(p: Place, level: LevelDef) {
    this.floor(p, level);
    const walls = new THREE.Group(), side = mat(shade(level.wallColor, -0.06), { rough: 0.9 }), top = mat("#3b3346", { rough: 0.9 }), vault = mat("#7d8a9c", { metal: 0.4, rough: 0.4 });
    const at = (x: number, y: number) => (x < 0 || y < 0 || x >= p.w || y >= p.h ? 0 : p.cells[y * p.w + x]), safe = p.rooms.find((r) => r.vault), isVault = (x: number, y: number) => !!safe && x >= safe.x - 1 && x <= safe.x + safe.w && y >= safe.y - 1 && y <= safe.y + safe.h;
    // Walls in as few and as long pieces as possible.
    const done = new Set<number>();
    for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) {
      if (at(x, y) !== CELL.WALL || done.has(y * p.w + x)) continue;
      const kind = isVault(x, y), same = (a: number, b: number) => at(a, b) === CELL.WALL && !done.has(b * p.w + a) && isVault(a, b) === kind;
      let w = 1, h = 1;
      while (same(x + w, y)) w++;
      if (w === 1) while (same(x, y + h)) h++;
      for (let b = 0; b < h; b++) for (let a = 0; a < w; a++) done.add((y + b) * p.w + x + a);
      put(walls, G.box, kind ? vault : side, x + w / 2, WALL / 2, y + h / 2, [w, WALL, h]);
      put(walls, G.box, top, x + w / 2, WALL + 0.02, y + h / 2, [w - (w > 1 ? 0 : 0.16), 0.06, h - (h > 1 ? 0 : 0.16)]);
    }
    // Whatever stands in the rooms
    for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) {
      const c = at(x, y), n = y * p.w + x, r = some(n), cx = x + 0.5, cy = y + 0.5;
      if (c === CELL.TALL) {
        if (r < 0.35) { put(walls, G.tube, mat("#f0ece2"), cx, 0.62, cy, [0.3, 1.24, 0.3]); put(walls, G.box, mat("#d8d2c4"), cx, 0.08, cy, [0.86, 0.16, 0.86]); put(walls, G.box, mat("#d8d2c4"), cx, 1.26, cy, [0.8, 0.12, 0.8]); }
        else if (r < 0.7) { put(walls, G.cup, mat("#c06a45"), cx, 0.24, cy, [0.34, 0.48, 0.34]); for (let i = 0; i < 7; i++) put(walls, G.low, mat(i % 2 ? "#3f8f57" : "#57ac66"), cx + Math.cos(i * 2.4) * 0.2, 0.68 + i * 0.09, cy + Math.sin(i * 2.4) * 0.2, 0.22 - i * 0.01); }
        else { put(walls, G.box, mat("#6e4a33"), cx, 0.6, cy, [0.92, 1.2, 0.92]); for (let i = 0; i < 6; i++) put(walls, G.box, mat(["#d85a4a", "#4a8fb8", "#e0b84a", "#5fa86f"][Math.floor(some(n + i) * 4)]), cx - 0.32 + (i % 3) * 0.32, 0.4 + Math.floor(i / 3) * 0.46, cy + 0.46, [0.24, 0.32, 0.08]); }
      } else if (c === CELL.LOW) {
        if (r < 0.4) { put(walls, G.box, mat("#8a5f3f"), cx, 0.4, cy, [0.94, 0.09, 0.94]); for (const a of [-1, 1]) for (const b of [-1, 1]) put(walls, G.box, mat("#6e4a33"), cx + a * 0.38, 0.19, cy + b * 0.38, [0.09, 0.38, 0.09]); put(walls, G.half, mat("#ffe2a0", { glow: 0.7 }), cx, 0.6, cy, [0.2, 0.18, 0.2]); put(walls, G.tube, mat("#caa24a"), cx, 0.52, cy, [0.03, 0.18, 0.03]); }
        else if (r < 0.7) { put(walls, G.box, mat("#b98a52"), cx, 0.27, cy, [0.8, 0.54, 0.8], [0, r, 0]); put(walls, G.box, mat("#8a6238"), cx, 0.55, cy, [0.84, 0.05, 0.1], [0, r, 0]); put(walls, G.box, mat("#8a6238"), cx, 0.55, cy, [0.1, 0.05, 0.84], [0, r, 0]); }
        else { put(walls, G.tube, mat(shade(level.rugColor, 0.08), { rough: 0.95 }), cx, 0.24, cy, [0.42, 0.4, 0.42]); put(walls, G.tube, mat("#5b4433"), cx, 0.03, cy, [0.36, 0.06, 0.36]); }
      }
    }
    // The street: lamps and trees on the pavement, away from the cars and the ways in.
    const round = lap(p), clear = (x: number, y: number) => p.cars.every((c) => Math.hypot(c.x - x, c.y - y) > 4) && p.doors.every((d) => Math.hypot(d.x + 0.5 - x, d.y + 0.5 - y) > 3);
    for (let s = 0, i = 0; s < round - 3; s += 5.2, i++) {
      const at = onRoad(p, s, 2.35);
      if (!clear(at.x, at.y)) continue;
      if (i % 2) { put(walls, G.tube, mat("#2c3040"), at.x, 0.8, at.y, [0.05, 1.6, 0.05]); put(walls, G.ball, mat("#ffdf9a", { glow: 1.6 }), at.x, 1.66, at.y, 0.17); }
      else { put(walls, G.tube, mat("#5a4030"), at.x, 0.3, at.y, [0.1, 0.6, 0.1]); put(walls, G.low, mat(some(i) < 0.5 ? "#2f7d5a" : "#3a8f5f"), at.x, 0.95, at.y, 0.55); put(walls, G.low, mat("#4aa56c"), at.x + 0.15, 1.3, at.y - 0.05, 0.36); }
    }
    this.obj.add(still(walls));
    this.doors = p.doors.map((d) => {
      if (d.kind === DOOR.OPEN) return null;
      const g = new THREE.Group(), flat = d.flat, big = d.kind === DOOR.VAULT;
      put(g, G.box, big ? mat("#a9b4c4", { metal: 0.5, rough: 0.3 }) : mat("#8a4f34"), 0, 0.48, 0, [2, 0.96, big ? 0.5 : 0.22]);
      if (big) { put(g, G.ring, mat("#e8c34a", { metal: 0.5, rough: 0.3 }), 0, 1.02, 0, 0.36); for (let i = 0; i < 3; i++) put(g, G.box, mat("#e8c34a", { metal: 0.5, rough: 0.3 }), 0, 1.02, 0, [0.7, 0.07, 0.07], [0, i * Math.PI / 3, 0]); }
      else { put(g, G.box, mat("#6d3b26"), 0, 0.5, 0, [0.05, 0.98, 0.26]); put(g, G.box, mat("#e8c34a", { metal: 0.5, rough: 0.3 }), 0, 1.02, 0, [0.34, 0.12, 0.3]); put(g, G.ring, mat("#d5dae4", { metal: 0.5, rough: 0.3 }), 0, 1.08, -0.16, 0.12); put(g, G.box, mat("#2a2632"), 0, 1.09, 0.02, [0.07, 0.02, 0.12]); }
      g.position.set(d.x + (flat ? 1 : 0.5), 0, d.y + (flat ? 0.5 : 1));
      g.rotation.y = flat ? 0 : H;
      this.obj.add(still(g));
      return g;
    });
    for (const c of p.cameras) { const g = cameraModel(); g.position.set(c.x, 0, c.y); this.cameras.push(g); this.obj.add(g); }
    this.phone.position.set(p.phone.x - Math.cos(p.phone.a) * 0.3, 0, p.phone.y - Math.sin(p.phone.a) * 0.3);
    this.fuse.position.set(p.fuse.x - Math.cos(p.fuse.a) * 0.5, 0, p.fuse.y - Math.sin(p.fuse.a) * 0.5); this.fuse.rotation.y = -p.fuse.a;
    this.obj.add(this.phone, this.fuse);
  }

  /** Everything flat is one picture: the road, the pavement, and another floor in every room. */
  private floor(p: Place, level: LevelDef): void {
    const P = software ? 14 : 26, c = document.createElement("canvas"), g = (c.width = p.w * P, c.height = p.h * P, c.getContext("2d")!);
    g.fillStyle = "#20273b"; g.fillRect(0, 0, c.width, c.height);
    g.fillStyle = "#39415a"; g.fillRect(P, P, (p.w - 2) * P, (p.h - 2) * P);
    for (let i = 0; i < p.w * p.h; i++) { g.fillStyle = some(i) < 0.5 ? "#ffffff07" : "#00000012"; g.fillRect((i % p.w) * P, Math.floor(i / p.w) * P, P, P); }
    // The line in the middle of the road
    g.strokeStyle = "#f3d98a"; g.lineWidth = P * 0.14; g.setLineDash([P * 1.1, P * 0.9]); g.beginPath();
    for (let s = 0; s <= lap(p); s += 0.4) { const q = onRoad(p, s); g.lineTo(q.x * P, q.y * P); }
    g.stroke(); g.setLineDash([]);
    const k = 5, inner = OUTSIDE;
    g.fillStyle = "#8b8fa3"; g.fillRect(k * P, k * P, (p.w - 2 * k) * P, (p.h - 2 * k) * P);
    for (let y = k; y < p.h - k; y++) for (let x = k; x < p.w - k; x++) { g.fillStyle = (x + y) % 2 ? "#8389a0" : "#767c95"; g.fillRect(x * P + 1, y * P + 1, P - 2, P - 2); }
    g.fillStyle = "#c9cede"; for (const [x, y, w, h] of [[k, k, p.w - 2 * k, 0.16], [k, p.h - k - 0.16, p.w - 2 * k, 0.16], [k, k, 0.16, p.h - 2 * k], [p.w - k - 0.16, k, 0.16, p.h - 2 * k]]) g.fillRect(x * P, y * P, w * P, h * P);
    g.fillStyle = level.floorColor; g.fillRect(inner * P, inner * P, (p.w - 2 * inner) * P, (p.h - 2 * inner) * P);
    p.rooms.forEach((r, n) => {
      const how = r.vault ? 3 : Math.floor(some(n * 7 + r.x) * 3), hue = new THREE.Color(level.floorColor).offsetHSL((some(n + 40) - 0.5) * 0.05, 0, (some(n + 9) - 0.5) * 0.09), base = `#${hue.getHexString()}`;
      for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) {
        if (how === 0) for (let i = 0; i < 3; i++) { g.fillStyle = shade(base, (some(y * 31 + i * 7 + Math.floor((x + (i + y) % 2) / 2) * 3) - 0.5) * 0.07); g.fillRect(x * P, (y + i / 3) * P, P, P / 3 - 1); }
        else if (how === 1) { g.fillStyle = shade(base, (x + y) % 2 ? 0.09 : -0.03); g.fillRect(x * P, y * P, P, P); }
        else if (how === 2) { g.fillStyle = shade(base, 0.02 + (some(x * 3 + y * 57) - 0.5) * 0.04); g.fillRect(x * P, y * P, P - 1, P - 1); }
        else { g.fillStyle = (x + y) % 2 ? "#8391a6" : "#74829a"; g.fillRect(x * P, y * P, P - 1, P - 1); }
      }
      // A rug in most rooms
      if (!r.vault && some(n + 3) < 0.75 && r.w > 4 && r.h > 4) {
        const m = 1.1, X = (r.x + m) * P, Y = (r.y + m) * P, W = (r.w - 2 * m) * P, D = (r.h - 2 * m) * P, rug = shade(level.rugColor, (some(n + 5) - 0.5) * 0.12);
        g.fillStyle = shade(rug, 0.16); g.fillRect(X, Y, W, D); g.fillStyle = rug; g.fillRect(X + P * 0.2, Y + P * 0.2, W - P * 0.4, D - P * 0.4); g.strokeStyle = shade(rug, 0.16); g.lineWidth = P * 0.08; g.strokeRect(X + P * 0.42, Y + P * 0.42, W - P * 0.84, D - P * 0.84);
        g.save(); g.translate(X + W / 2, Y + D / 2); g.rotate(Math.PI / 4); g.fillStyle = shade(rug, 0.12); const q = Math.min(W, D) * 0.26; g.fillRect(-q / 2, -q / 2, q, q); g.fillStyle = rug; g.fillRect(-q / 3.4, -q / 3.4, q / 1.7, q / 1.7); g.restore();
      }
      // A soft shadow along the walls
      g.fillStyle = "#00000022"; g.fillRect(r.x * P, r.y * P, r.w * P, P * 0.22); g.fillRect(r.x * P, r.y * P, P * 0.14, r.h * P);
    });
    for (const d of p.doors) { g.fillStyle = "#5d4b45"; g.fillRect(d.x * P, d.y * P, (d.flat ? 2 : 1) * P, (d.flat ? 1 : 2) * P); if (d.rooms[1] < 0) { g.fillStyle = "#c9a46a"; g.fillRect((d.x + (d.flat ? 0.2 : 0.3)) * P, (d.y + (d.flat ? 0.3 : 0.2)) * P, (d.flat ? 1.6 : 0.4) * P, (d.flat ? 0.4 : 1.6) * P); } }
    const map = new THREE.CanvasTexture(c);
    map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(p.w, p.h).rotateX(-H), solid({ map, roughness: 0.95 }));
    m.position.set(p.w / 2, 0, p.h / 2);
    m.receiveShadow = true;
    this.obj.add(m);
    this.free.push(() => { map.dispose(); m.geometry.dispose(); (m.material as THREE.Material).dispose(); });
  }
  dispose(): void { for (const f of this.free) f(); }
}
