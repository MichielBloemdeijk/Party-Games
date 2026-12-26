import * as THREE from "three";
import { TILES } from "../../../core/shared/hex.ts";
import { TILE } from "../schema.ts";

export const TILE_HEIGHT = 1.1;

export interface ArenaLook {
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

/** The camera always looks from the south, so southern tiles cover the ones behind them. */
const NEAR_FIRST = TILES.map((_, i) => i).sort((a, b) => TILES[b].y - TILES[a].y);

export class Arena {
  /** Position and colour of every tile. `cull` copies the visible ones to the meshes. */
  private all = { floor: new Float32Array(TILES.length * 16), color: new Float32Array(TILES.length * 3), cracks: new Float32Array(TILES.length * 16) };
  private floor: THREE.InstancedMesh;
  private cracks: THREE.InstancedMesh;
  private y = TILES.map(() => -30);
  private state = TILES.map(() => -1);
  private age = TILES.map(() => 0);
  private speed = TILES.map(() => 0);
  private busy = new Set(TILES.keys());
  private color = new THREE.Color("#8fa8c8");
  private m = new THREE.Matrix4();
  private c = new THREE.Color();
  onDrop: (x: number, y: number) => void = () => {};

  private look: ArenaLook;
  private scene: THREE.Scene;

  constructor(scene: THREE.Scene, look: ArenaLook) {
    this.look = look;
    this.scene = scene;
    this.floor = new THREE.InstancedMesh(look.tile, look.material, TILES.length);
    this.cracks = new THREE.InstancedMesh(new THREE.PlaneGeometry(1.8, 1.8).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: look.crack, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), TILES.length);
    this.floor.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(TILES.length * 3), 3);
    this.floor.receiveShadow = true;
    for (const mesh of [this.floor, this.cracks]) { mesh.frustumCulled = false; scene.add(mesh); }
    TILES.forEach((_, i) => { this.paint(i); this.place(i, 0); });
  }

  setColor(hex: string): void {
    this.color.set(hex);
    TILES.forEach((_, i) => this.paint(i));
  }

  private paint(i: number): void {
    const t = TILES[i], s = this.state[i];
    this.c.copy(this.color).offsetHSL(0, 0, ((((t.q - t.r) % 3) + 3) % 3) * this.look.contrast - this.look.contrast);
    if (s === TILE.CRACKED) this.c.multiplyScalar(0.72);
    if (s === TILE.FALLING) this.c.lerp(new THREE.Color("#ff5a3c"), 0.6);
    this.c.toArray(this.all.color, i * 3);
  }

  private place(i: number, jitter: number): void {
    const t = TILES[i], hidden = this.y[i] < -28;
    const snap = (v: number) => (this.look.grid ? Math.round(v / this.look.grid) * this.look.grid : v);
    const x = t.x + snap((Math.random() - 0.5) * jitter), z = t.y + snap((Math.random() - 0.5) * jitter), y = snap(this.y[i]);
    if (hidden) return;
    this.m.makeTranslation(x, y - TILE_HEIGHT / 2, z).toArray(this.all.floor, i * 16);
    this.m.makeRotationY(this.look.grid ? 0 : i * 1.7).setPosition(x, y + 0.012, z).toArray(this.all.cracks, i * 16);
  }

  private frustum = new THREE.Frustum();
  private ball = new THREE.Sphere(new THREE.Vector3(), 1.3);
  /** Hands only the tiles in view to the renderer, nearest first so that hidden pixels are skipped. */
  cull(camera: THREE.Camera): void {
    const { floor, cracks, all } = this, to = floor.instanceMatrix.array, toColor = floor.instanceColor!.array, toCracks = cracks.instanceMatrix.array;
    this.frustum.setFromProjectionMatrix(this.m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    let n = 0, c = 0;
    for (const i of NEAR_FIRST) {
      if (this.y[i] < -28) continue;
      this.ball.center.set(TILES[i].x, this.y[i] - TILE_HEIGHT / 2, TILES[i].y);
      if (!this.frustum.intersectsSphere(this.ball)) continue;
      for (let k = 0; k < 16; k++) to[n * 16 + k] = all.floor[i * 16 + k];
      for (let k = 0; k < 3; k++) toColor[n * 3 + k] = all.color[i * 3 + k];
      n++;
      if (this.state[i] !== TILE.CRACKED && this.state[i] !== TILE.FALLING) continue;
      for (let k = 0; k < 16; k++) toCracks[c * 16 + k] = all.cracks[i * 16 + k];
      c++;
    }
    floor.count = n; cracks.count = c;
    floor.instanceMatrix.needsUpdate = floor.instanceColor!.needsUpdate = cracks.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    for (const mesh of [this.floor, this.cracks]) {
      this.scene.remove(mesh);
      mesh.geometry.dispose();
      for (const m of [mesh.material].flat()) m.dispose();
      mesh.dispose();
    }
    this.look.crack.dispose();
  }

  update(tiles: ArrayLike<number>, dt: number): void {
    for (let i = 0; i < TILES.length; i++) {
      const s = tiles[i] ?? TILE.GONE;
      if (s === this.state[i]) continue;
      const was = this.state[i];
      this.state[i] = s;
      this.age[i] = 0;
      this.speed[i] = 0;
      if (s === TILE.GONE && was === TILE.FALLING) this.onDrop(TILES[i].x, TILES[i].y);
      if (s < TILE.FALLING && this.y[i] < -8) this.y[i] = -8 - TILES[i].ring * 0.8;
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
