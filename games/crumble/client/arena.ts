import * as THREE from "three";
import { HEX, MAX_TILES, SQUARE, SQUARE_SIZE, type Grid } from "../grid.ts";
import { TILE } from "../schema.ts";

export const TILE_HEIGHT = 1.1;
/** How far walls stick out above the floor. */
export const WALL_HEIGHT = 1.15;

export interface ArenaLook {
  /** One block of floor for each kind of grid. */
  tile: Record<Grid["kind"], THREE.BufferGeometry>;
  material: Record<Grid["kind"], THREE.Material | THREE.Material[]>;
  /** A piece of wall that is as wide as a square tile. It stands on y = 0. */
  wall: THREE.BufferGeometry;
  wallMaterial: THREE.Material | THREE.Material[];
  crack: THREE.Texture;
  /** Brightness steps between neighbouring tiles. */
  contrast: number;
  /** Jitter and motion snap to this grid. 0 = smooth. */
  grid: number;
}

export function crackTexture(): THREE.Texture {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d")!;
  g.strokeStyle = "#1a2030"; g.lineCap = "round";
  for (let i = 0; i < 6; i++) {
    let a = (i / 6) * 6.283 + 0.35, x = 64, y = 64;
    g.lineWidth = 5;
    g.beginPath(); g.moveTo(x, y);
    for (let k = 0; k < 4; k++) {
      a += Math.sin(i * 7.3 + k * 4.1) * 0.6;
      x += Math.cos(a) * 14; y += Math.sin(a) * 14;
      g.lineTo(x, y);
    }
    g.stroke();
  }
  return new THREE.CanvasTexture(c);
}

/** The camera always looks from the south, so southern tiles cover the ones behind them. */
const nearFirst = ({ tiles }: Grid) => tiles.map((_, i) => i).sort((a, b) => tiles[b].y - tiles[a].y);
const NEAR_FIRST = { hex: nearFirst(HEX), square: nearFirst(SQUARE) };
const fill = (v: number) => Array<number>(MAX_TILES).fill(v);

export class Arena {
  /** Position and colour of every tile. `cull` copies the visible ones to the meshes. */
  private all = { floor: new Float32Array(MAX_TILES * 16), color: new Float32Array(MAX_TILES * 3), cracks: new Float32Array(MAX_TILES * 16) };
  private floor: THREE.InstancedMesh;
  private cracks: THREE.InstancedMesh;
  private walls: THREE.InstancedMesh;
  private grid: Grid = HEX;
  /** How well each tile is in view, and where that is heading. */
  private light = fill(1);
  private lit: ArrayLike<number> | null = null;
  private y = fill(-30);
  private state = fill(-1);
  private age = fill(0);
  private speed = fill(0);
  private busy = new Set<number>();
  private color = new THREE.Color("#8fa8c8");
  private wallColor = new THREE.Color("#6c7a9c");
  private m = new THREE.Matrix4();
  private c = new THREE.Color();
  onDrop: (x: number, y: number) => void = () => {};

  private look: ArenaLook;
  private scene: THREE.Scene;

  constructor(scene: THREE.Scene, look: ArenaLook) {
    this.look = look;
    this.scene = scene;
    this.floor = new THREE.InstancedMesh(look.tile.hex, look.material.hex, MAX_TILES);
    this.walls = new THREE.InstancedMesh(look.wall, look.wallMaterial, MAX_TILES);
    this.cracks = new THREE.InstancedMesh(new THREE.PlaneGeometry(1.8, 1.8).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: look.crack, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), MAX_TILES);
    for (const mesh of [this.floor, this.walls]) { mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAX_TILES * 3), 3); mesh.receiveShadow = true; }
    this.walls.castShadow = true;
    for (const mesh of [this.floor, this.walls, this.cracks]) { mesh.frustumCulled = false; scene.add(mesh); }
  }

  setColor(floor: string, wall: string): void {
    this.color.set(floor);
    this.wallColor.set(wall);
    this.grid.tiles.forEach((_, i) => this.paint(i));
  }

  /** Clears the field for a level with another kind of tiles. */
  private setGrid(grid: Grid): void {
    this.grid = grid;
    this.floor.geometry = this.look.tile[grid.kind];
    this.floor.material = this.look.material[grid.kind];
    this.y.fill(-30);
    this.state.fill(-1);
    this.busy.clear();
  }

  /** Darkens what is out of view. null = everything can be seen. */
  setSeen(seen: ArrayLike<number> | null): void { this.lit = seen; }

  private paint(i: number): void {
    const t = this.grid.tiles[i], s = this.state[i];
    if (s === TILE.WALL) return void this.wallColor.toArray(this.all.color, i * 3);
    const shade = this.grid.kind === "square" ? ((t.q + t.r) & 1) * 1.4 + 0.3 : (((t.q - t.r) % 3) + 3) % 3;
    this.c.copy(this.color).offsetHSL(0, 0, shade * this.look.contrast - this.look.contrast);
    if (s === TILE.CRACKED) this.c.multiplyScalar(0.72);
    if (s === TILE.FALLING) this.c.lerp(new THREE.Color("#ff5a3c"), 0.6);
    this.c.toArray(this.all.color, i * 3);
  }

  private place(i: number, jitter: number): void {
    const t = this.grid.tiles[i], hidden = this.y[i] < -28;
    const snap = (v: number) => (this.look.grid ? Math.round(v / this.look.grid) * this.look.grid : v);
    const x = t.x + snap((Math.random() - 0.5) * jitter), z = t.y + snap((Math.random() - 0.5) * jitter), y = snap(this.y[i]);
    if (hidden) return;
    this.m.makeTranslation(x, y - TILE_HEIGHT / 2, z).toArray(this.all.floor, i * 16);
    this.m.makeRotationY(this.look.grid ? 0 : i * 1.7).setPosition(x, y + 0.012, z).toArray(this.all.cracks, i * 16);
  }

  private frustum = new THREE.Frustum();
  private ball = new THREE.Sphere(new THREE.Vector3(), 1.8);
  /** Hands only the tiles in view to the renderer, nearest first so that hidden pixels are skipped. */
  cull(camera: THREE.Camera): void {
    const { floor, walls, cracks, all } = this, { tiles, kind } = this.grid, toCracks = cracks.instanceMatrix.array;
    this.frustum.setFromProjectionMatrix(this.m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    let c = 0;
    floor.count = walls.count = 0;
    for (const i of NEAR_FIRST[kind]) {
      if (this.y[i] < -28) continue;
      this.ball.center.set(tiles[i].x, this.y[i] - TILE_HEIGHT / 2, tiles[i].y);
      if (!this.frustum.intersectsSphere(this.ball)) continue;
      const mesh = this.state[i] === TILE.WALL ? walls : floor, n = mesh.count++, to = mesh.instanceMatrix.array, toColor = mesh.instanceColor!.array;
      for (let k = 0; k < 16; k++) to[n * 16 + k] = all.floor[i * 16 + k];
      for (let k = 0; k < 3; k++) toColor[n * 3 + k] = all.color[i * 3 + k] * this.light[i];
      if (this.state[i] !== TILE.CRACKED && this.state[i] !== TILE.FALLING) continue;
      for (let k = 0; k < 16; k++) toCracks[c * 16 + k] = all.cracks[i * 16 + k];
      c++;
    }
    cracks.count = c;
    for (const mesh of [floor, walls]) { mesh.visible = mesh.count > 0; mesh.instanceMatrix.needsUpdate = mesh.instanceColor!.needsUpdate = true; }
    cracks.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    for (const mesh of [this.floor, this.walls, this.cracks]) { this.scene.remove(mesh); mesh.dispose(); }
    const { tile, material, wall, wallMaterial } = this.look;
    for (const v of [tile.hex, tile.square, material.hex, material.square, wall, wallMaterial, this.cracks.geometry, this.cracks.material].flat()) v.dispose();
    this.look.crack.dispose();
  }

  update(grid: Grid, tiles: ArrayLike<number>, dt: number): void {
    if (grid !== this.grid) this.setGrid(grid);
    const places = grid.tiles, k = Math.min(1, dt * 9);
    for (let i = 0; i < places.length; i++) {
      const s = tiles[i] ?? TILE.GONE;
      this.light[i] += ((this.lit && !this.lit[i] ? 0.42 : 1) - this.light[i]) * k;
      if (s === this.state[i]) continue;
      const was = this.state[i];
      this.state[i] = s;
      this.age[i] = 0;
      this.speed[i] = 0;
      if (s === TILE.GONE && was === TILE.FALLING) this.onDrop(places[i].x, places[i].y);
      if (s !== TILE.GONE && s !== TILE.FALLING && this.y[i] < -8) this.y[i] = -8 - places[i].ring * 0.8;
      this.paint(i);
      this.busy.add(i);
    }
    if (!this.busy.size) return;
    for (const i of this.busy) {
      this.age[i] += dt;
      const s = this.state[i];
      let jitter = 0;
      if (s === TILE.GONE) {
        this.speed[i] += 34 * dt;
        this.y[i] = Math.max(-30, this.y[i] - this.speed[i] * dt);
        if (this.y[i] <= -30) this.busy.delete(i);
      } else {
        this.y[i] += (0 - this.y[i]) * Math.min(1, dt * 11);
        if (s === TILE.FALLING) { jitter = 0.13; this.y[i] = -0.05 - Math.random() * 0.06; }
        else if (s === TILE.CRACKED && this.age[i] < 0.2) jitter = 0.08;
        else if (this.y[i] > -0.004) { this.y[i] = 0; this.busy.delete(i); }
      }
      this.place(i, jitter);
    }
  }
}
