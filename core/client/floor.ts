import * as THREE from "three";
import { TILE, type FloorGrid } from "../shared/floor.ts";
import { software } from "./device.ts";

export const TILE_HEIGHT = 1.1;

/** How one look draws the floor. */
export interface FloorLook {
  /** One block of floor, and what it is made of. */
  tile: THREE.BufferGeometry;
  material: THREE.Material | THREE.Material[];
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

/** The same block with as few triangles as possible: a top, one slanted edge and the sides. Nobody sees the underside. */
function simpleTile(n: 4 | 6, size: number): THREE.BufferGeometry {
  const r = size * 0.97, off = n === 6 ? 0 : Math.PI / 4, angle = (i: number) => (i * Math.PI * 2) / n + off, top = TILE_HEIGHT / 2, pos: number[] = [], col: number[] = [];
  const at = (i: number, k: number, y: number): [number, number, number] => [Math.sin(angle(i)) * r * k, y, Math.cos(angle(i)) * r * k];
  const tri = (v: number[], ...p: [number, number, number][]) => p.forEach((q, i) => { pos.push(...q); col.push(v[i], v[i], v[i]); });
  for (let i = 0; i < n; i++) {
    const a = at(i, 0.93, top), b = at(i + 1, 0.93, top), c = at(i, 1, top - 0.07), d = at(i + 1, 1, top - 0.07), e = at(i, 1, -top), f = at(i + 1, 1, -top);
    if (i > 0 && i < n - 1) tri([1, 1, 1], at(0, 0.93, top), a, b);
    tri([1.45, 1.45, 1.45], a, c, d); tri([1.45, 1.45, 1.45], a, d, b);
    tri([0.6, 0.16, 0.16], c, e, f); tri([0.6, 0.16, 0.6], c, f, d);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  geo.computeVertexNormals();
  return geo;
}

/** A block of floor with soft edges. Vertex colours darken it towards the bottom. */
function softTile(sides: 4 | 6, size: number): THREE.BufferGeometry {
  const r = size * 0.93, bevel = 0.06, shape = new THREE.Shape();
  for (let i = 0; i < sides; i++) { const a = (i * Math.PI * 2) / sides + (sides === 6 ? Math.PI / 2 : Math.PI / 4); shape[i ? "lineTo" : "moveTo"](Math.cos(a) * r, Math.sin(a) * r); }
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: TILE_HEIGHT - bevel * 2, bevelEnabled: true, bevelSize: bevel * 0.7, bevelThickness: bevel, bevelSegments: 2, curveSegments: 1 });
  geo.rotateX(-Math.PI / 2).translate(0, -TILE_HEIGHT / 2 + bevel, 0);
  const p = geo.attributes.position, n = geo.attributes.normal, colors = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const h = p.getY(i) / TILE_HEIGHT + 0.5, up = n.getY(i), v = up > 0.98 ? 1 : up > 0.15 ? 1.45 : 0.16 + 0.5 * h * h;
    colors.set([v, v, v], i * 3);
  }
  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  return geo;
}

/** A block with 6 or 4 sides for the Modern look. `size` is from the middle to a corner. Use vertex colours with it. */
export const tileBlock = (sides: 4 | 6, size: number): THREE.BufferGeometry => (software ? simpleTile : softTile)(sides, size);

/** Visible instances fill the front of the buffer, even after a skipped draw. */
function uploadVisible(a: THREE.BufferAttribute, count: number): void {
  if (!count) return;
  a.clearUpdateRanges();
  a.addUpdateRange(0, count * a.itemSize);
  a.needsUpdate = true;
}

/** Draws a floor of tiles that crack, shake, drop and come back. */
export class Floor<G extends FloorGrid = FloorGrid> {
  /** Position and colour of every tile. `cull` copies the visible ones to the meshes. */
  private all: { position: Float32Array; color: Float32Array; cracks: Float32Array };
  protected floor: THREE.InstancedMesh;
  private cracks: THREE.InstancedMesh;
  /** Everything that shows whole tiles. */
  protected meshes: THREE.InstancedMesh[];
  protected grid: G;
  /** The camera always looks from the south, so southern tiles cover the ones behind them. */
  private nearFirst: number[] = [];
  private y: number[];
  protected state: number[];
  private age: number[];
  private speed: number[];
  private busy = new Set<number>();
  private color = new THREE.Color("#8fa8c8");
  private m = new THREE.Matrix4();
  private c = new THREE.Color();
  onDrop: (x: number, y: number) => void = () => {};
  private look: FloorLook;
  private scene: THREE.Scene;
  private max: number;

  /** `max` is the number of tiles of the largest grid it will ever show. */
  constructor(scene: THREE.Scene, look: FloorLook, grid: G, max = grid.tiles.length) {
    const fill = (v: number) => Array<number>(max).fill(v);
    this.look = look; this.scene = scene; this.grid = grid; this.max = max;
    this.all = { position: new Float32Array(max * 3), color: new Float32Array(max * 3), cracks: new Float32Array(max * 16) };
    this.y = fill(-30); this.state = fill(-1); this.age = fill(0); this.speed = fill(0);
    this.floor = this.blocks(look.tile, look.material);
    this.meshes = [this.floor];
    this.cracks = new THREE.InstancedMesh(new THREE.PlaneGeometry(1.8, 1.8).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: look.crack, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), max);
    this.cracks.frustumCulled = false;
    scene.add(this.cracks);
    this.sort();
  }

  /** A mesh with room for every tile. */
  protected blocks(geometry: THREE.BufferGeometry, material: THREE.Material | THREE.Material[]): THREE.InstancedMesh {
    const mesh = new THREE.InstancedMesh(geometry, material, this.max);
    mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(this.max * 3), 3);
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    this.scene.add(mesh);
    return mesh;
  }
  private sort(): void { const { tiles } = this.grid; this.nearFirst = tiles.map((_, i) => i).sort((a, b) => tiles[b].y - tiles[a].y); }

  setColor(floor: string): void {
    this.color.set(floor);
    this.grid.tiles.forEach((_, i) => this.paint(i));
  }

  /** Clears the field for a level with another kind of tiles. */
  protected setGrid(grid: G): void {
    this.grid = grid;
    this.sort();
    this.y.fill(-30);
    this.state.fill(-1);
    this.busy.clear();
  }

  // What games with more than a floor can change.
  /** The mesh that shows this tile. */
  protected meshOf(_i: number): THREE.InstancedMesh { return this.floor; }
  /** How much lighter this tile is than its darkest neighbour, in steps. */
  protected shade(i: number): number { const t = this.grid.tiles[i]; return (((t.q - t.r) % 3) + 3) % 3; }
  protected light(_i: number): number { return 1; }
  protected colorOf(i: number, c: THREE.Color): THREE.Color {
    const s = this.state[i];
    c.copy(this.color).offsetHSL(0, 0, this.shade(i) * this.look.contrast - this.look.contrast);
    if (s === TILE.CRACKED) c.multiplyScalar(0.72);
    if (s === TILE.FALLING) c.lerp(new THREE.Color("#ff5a3c"), 0.6);
    return c;
  }

  private paint(i: number): void { this.colorOf(i, this.c).toArray(this.all.color, i * 3); }

  private place(i: number, jitter: number): void {
    const t = this.grid.tiles[i], hidden = this.y[i] < -28;
    const snap = (v: number) => (this.look.grid ? Math.round(v / this.look.grid) * this.look.grid : v);
    const x = t.x + snap((Math.random() - 0.5) * jitter), z = t.y + snap((Math.random() - 0.5) * jitter), y = snap(this.y[i]);
    if (hidden) return;
    const p = this.all.position;
    p[i * 3] = x; p[i * 3 + 1] = y - TILE_HEIGHT / 2; p[i * 3 + 2] = z;
    this.m.makeRotationY(this.look.grid ? 0 : i * 1.7).setPosition(x, y + 0.012, z).toArray(this.all.cracks, i * 16);
  }

  private frustum = new THREE.Frustum();
  private ball = new THREE.Sphere(new THREE.Vector3(), 1.8);
  /** Hands only the tiles in view to the renderer, nearest first so that hidden pixels are skipped. */
  cull(camera: THREE.Camera): void {
    const { cracks, all } = this, { tiles } = this.grid, toCracks = cracks.instanceMatrix.array;
    this.frustum.setFromProjectionMatrix(this.m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    let c = 0;
    for (const mesh of this.meshes) mesh.count = 0;
    for (const i of this.nearFirst) {
      if (this.y[i] < -28) continue;
      this.ball.center.set(tiles[i].x, this.y[i] - TILE_HEIGHT / 2, tiles[i].y);
      if (!this.frustum.intersectsSphere(this.ball)) continue;
      const mesh = this.meshOf(i), n = mesh.count++, to = mesh.instanceMatrix.array, toColor = mesh.instanceColor!.array, light = this.light(i);
      // Block matrices start as identities and only translate. Cracks also rotate.
      for (let k = 0; k < 3; k++) to[n * 16 + 12 + k] = all.position[i * 3 + k];
      for (let k = 0; k < 3; k++) toColor[n * 3 + k] = all.color[i * 3 + k] * light;
      if (this.state[i] !== TILE.CRACKED && this.state[i] !== TILE.FALLING) continue;
      for (let k = 0; k < 16; k++) toCracks[c * 16 + k] = all.cracks[i * 16 + k];
      c++;
    }
    cracks.count = c;
    for (const mesh of this.meshes) {
      mesh.visible = mesh.count > 0;
      uploadVisible(mesh.instanceMatrix, mesh.count);
      uploadVisible(mesh.instanceColor!, mesh.count);
    }
    uploadVisible(cracks.instanceMatrix, c);
  }

  dispose(): void {
    for (const mesh of [...this.meshes, this.cracks]) { this.scene.remove(mesh); mesh.dispose(); }
    for (const v of [this.look.tile, this.look.material, this.cracks.geometry, this.cracks.material].flat()) v.dispose();
    this.look.crack.dispose();
  }

  update(grid: G, tiles: ArrayLike<number>, dt: number): void {
    if (grid !== this.grid) this.setGrid(grid);
    const places = grid.tiles;
    for (let i = 0; i < places.length; i++) {
      const s = tiles[i] ?? TILE.GONE;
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
