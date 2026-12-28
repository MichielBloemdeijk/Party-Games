import * as THREE from "three";
import { software } from "../../../core/client/device.ts";
import { Lamps } from "../../../core/client/light.ts";
import { bevel, surface } from "../../../core/client/surface.ts";
import { SQUARE_SIZE, type Grid } from "../grid.ts";
import { TILE } from "../schema.ts";
import type { ThemeId } from "./themes.ts";

export interface Room { x: number; z: number; w: number; h: number; tiles: number[]; color: string }
const S = SQUARE_SIZE, NIGHT = ["#36e6ff", "#ff5fb0", "#ffb03a", "#8b7dff", "#5dff9e", "#ff6f4e", "#d67bff", "#ffe25a", "#4f9dff"], DAY = ["#2b8fb0", "#c2416b", "#c97a1c", "#5b55b8", "#3a8a4e", "#b8492c", "#8a48a8", "#a88a18", "#2f62b0"];

/** Divides a building into its rooms: floor that you can reach without going through anything narrow. Counted from the top left, as you read. */
export function roomsOf(grid: Grid, base: ArrayLike<number>, night: boolean): { rooms: Room[]; of: Int16Array } {
  const T = grid.tiles, of = new Int16Array(T.length).fill(-1), rooms: Room[] = []; if (grid.kind !== "square") return { rooms, of };
  const floor = (i: number) => i >= 0 && base[i] !== TILE.WALL && base[i] !== TILE.GONE, run = (i: number, dx: number, dz: number) => { let n = 1; for (const s of [-1, 1]) for (let k = 1; k < 5 && floor(grid.at(T[i].x + dx * S * k * s, T[i].y + dz * S * k * s)); k++) n++; return n; };
  const open = T.map((_, i) => floor(i) && run(i, 1, 0) > 3 && run(i, 0, 1) > 3);
  for (let i = 0; i < T.length; i++) {
    if (!open[i] || of[i] >= 0) continue; const tiles = [i], at = rooms.length; of[i] = at; for (let k = 0; k < tiles.length; k++) for (const n of T[tiles[k]].neighbors) if (open[n] && of[n] < 0) { of[n] = at; tiles.push(n); }
    if (tiles.length < 9) { for (const n of tiles) of[n] = -2; continue; }
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const n of tiles) { x0 = Math.min(x0, T[n].x); x1 = Math.max(x1, T[n].x); z0 = Math.min(z0, T[n].y); z1 = Math.max(z1, T[n].y); }
    rooms.push({ x: (x0 + x1) / 2, z: (z0 + z1) / 2, w: x1 - x0 + S, h: z1 - z0 + S, tiles, color: (night ? NIGHT : DAY)[at % 9] });
  }
  return { rooms, of };
}

let sheet: THREE.CanvasTexture | null = null;
/** The numbers 1 to 9 as they are sprayed on a floor. */
function numbers(): THREE.CanvasTexture {
  if (sheet) return sheet; const c = document.createElement("canvas"), k = 170; c.width = c.height = k * 3; const g = c.getContext("2d")!, t = (sheet = new THREE.CanvasTexture(c)); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  const draw = () => {
    g.clearRect(0, 0, c.width, c.height); g.fillStyle = g.strokeStyle = "#fff"; g.textAlign = "center"; g.textBaseline = "middle"; g.font = `900 ${k * 0.66}px ${getComputedStyle(document.documentElement).getPropertyValue("--title") || "sans-serif"}`;
    for (let i = 0; i < 9; i++) { const x = ((i % 3) + 0.5) * k, y = (Math.floor(i / 3) + 0.5) * k; g.fillText(String(i + 1), x, y + k * 0.035); g.lineWidth = k * 0.035; for (let q = 0; q < 4; q++) { g.beginPath(); g.arc(x, y, k * 0.43, q * 1.5708 + 0.16, q * 1.5708 + 1.41); g.stroke(); } }
    t.needsUpdate = true;
  };
  draw(); void document.fonts?.ready.then(draw); return t;
}

/** What makes one room different from the next: the colour of its light, lamps on the wall, and a number on the floor to shout at each other. */
export class Rooms {
  private group: THREE.Group | null = null; private free: (() => void)[] = []; private paint: THREE.MeshBasicMaterial | null = null; private age = 0;
  rooms: Room[] = []; of: Int16Array = new Int16Array(0);
  constructor(private scene: THREE.Scene) {}

  set(grid: Grid, base: ArrayLike<number>, theme: ThemeId, taken: (i: number) => boolean): void {
    if (this.group) this.scene.remove(this.group); for (const f of this.free) f(); this.free = []; this.group = this.paint = null; this.age = 0;
    const night = theme === "city" || theme === "ice", { rooms, of } = roomsOf(grid, base, night); this.rooms = rooms; this.of = of; if (rooms.length < 2) { this.rooms = []; return; }
    const g = (this.group = new THREE.Group()), T = grid.tiles, at: number[] = [], uv: number[] = [], col: number[] = [], index: number[] = [], c = new THREE.Color(), lamps = new Lamps(96); let lit = 0;
    const lamp = (l: Parameters<Lamps["add"]>[0]) => { if (lit++ < 96) lamps.add(l); }, metal = surface("metal", { color: "#4a5078", own: true, size: 3, wear: 1 }), boxes: { x: number; z: number; c: string }[] = [];
    rooms.forEach((r, n) => {
      // The number lies on free floor, as near to the middle as it can.
      let best = -1, bd = 1e9; for (const i of r.tiles) { if (taken(i) || T[i].neighbors.some((k) => taken(k) || base[k] !== TILE.SOLID)) continue; const d = Math.hypot(T[i].x - r.x, T[i].y - r.z); if (d < bd) { bd = d; best = i; } }
      if (n < 9 && best >= 0) { const s = 1.35, x = T[best].x, z = T[best].y, u = (n % 3) / 3, v = 1 - Math.floor(n / 3) / 3, b = at.length / 3; at.push(x - s, 0.035, z - s, x + s, 0.035, z - s, x - s, 0.035, z + s, x + s, 0.035, z + s); uv.push(u, v, u + 1 / 3, v, u, v - 1 / 3, u + 1 / 3, v - 1 / 3); c.set(r.color); if (!night) c.lerp(WHITE, 0.5); for (let k = 0; k < 4; k++) col.push(c.r, c.g, c.b); index.push(b, b + 2, b + 1, b + 1, b + 2, b + 3); }
      if (!night) return;
      // A big room has more than one lamp, so that the light stays round.
      const nx = Math.max(1, Math.round(r.w / 10)), nz = Math.max(1, Math.round(r.h / 10)), pool = Math.min(8.5, Math.max(r.w / nx, r.h / nz) * 0.72); for (let i = 0; i < nx; i++) for (let k = 0; k < nz; k++) lamp({ x: r.x + ((i + 0.5) / nx - 0.5) * r.w, y: -3, z: r.z + ((k + 0.5) / nz - 0.5) * r.h, size: 0.01, color: r.color, pool, power: theme === "ice" ? 0.16 : 0.62 });
      // Lamps on the wall at the back, which is the one that you see.
      const wall = r.tiles.filter((i) => base[grid.at(T[i].x, T[i].y - S)] === TILE.WALL).sort((a, b) => T[a].x - T[b].x), every = Math.max(3, Math.round(wall.length / 3)); wall.forEach((i, k) => { if (k % every === every >> 1) { const x = T[i].x, z = T[i].y - S / 2; boxes.push({ x, z, c: r.color }); lamp({ x, y: 1.05, z: z + 0.22, size: 0.95, color: r.color, pool: 2.4, power: theme === "ice" ? 0.45 : 0.8, flicker: 0.04 }); } });
    });
    if (index.length) {
      const q = new THREE.BufferGeometry(); q.setAttribute("position", new THREE.Float32BufferAttribute(at, 3)); q.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); q.setAttribute("color", new THREE.Float32BufferAttribute(col, 3)); q.setIndex(index);
      const m = (this.paint = new THREE.MeshBasicMaterial({ map: numbers(), vertexColors: true, transparent: true, depthWrite: false, opacity: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })), mesh = new THREE.Mesh(q, m); mesh.renderOrder = 0.5; mesh.frustumCulled = false; g.add(mesh); this.free.push(() => { q.dispose(); m.dispose(); });
    }
    if (boxes.length) {
      const bar = new THREE.MeshBasicMaterial(), a = new THREE.InstancedMesh(bevel(0.92, 0.34, 0.14, 0.05), metal, boxes.length), b = new THREE.InstancedMesh(bevel(0.72, 0.13, 0.12, 0.05), bar, boxes.length), m = new THREE.Matrix4();
      boxes.forEach((o, i) => { a.setMatrixAt(i, m.makeTranslation(o.x, 1.05, o.z + 0.06)); b.setMatrixAt(i, m.makeTranslation(o.x, 1.05, o.z + 0.13)); b.setColorAt(i, c.set(o.c).lerp(WHITE, 0.35).multiplyScalar(software ? 1 : 1.9)); });
      a.frustumCulled = b.frustumCulled = false; g.add(a, b); this.free.push(() => { a.dispose(); b.dispose(); a.geometry.dispose(); b.geometry.dispose(); bar.dispose(); });
    }
    if (lit) g.add(lamps.obj); this.free.push(() => lamps.dispose()); g.visible = false; this.scene.add(g);
    this.night = night;
  }
  private night = false;
  /** It comes on when the floor has settled. */
  update(dt: number): void { if (!this.group) return; this.age += dt; this.group.visible = this.age > 0.9; if (this.paint) this.paint.opacity = Math.min(1, Math.max(0, this.age - 1.1) * 2) * (this.night ? 0.62 : 0.8); }

  /** The colour of the light on a wall: that of the room in front of it. */
  wall(grid: Grid, i: number): string | null {
    const t = grid.tiles[i]; for (const [x, z] of [[0, 1], [0, 2], [1, 0], [-1, 0], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]]) { const n = this.of[grid.at(t.x + x * S, t.y + z * S)]; if (n >= 0) return this.rooms[n]?.color ?? null; }
    return null;
  }
}
const WHITE = new THREE.Color("#fff");
