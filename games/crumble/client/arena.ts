import * as THREE from "three";
import { Floor, type FloorLook } from "../../../core/client/floor.ts";
import { HEX, MAX_TILES, type Grid } from "../grid.ts";
import { TILE } from "../schema.ts";

/** How far walls stick out above the floor. */
export const WALL_HEIGHT = 1.15;

export interface ArenaLook extends Omit<FloorLook, "tile" | "material"> {
  /** One block of floor for each kind of grid. */
  tile: Record<Grid["kind"], THREE.BufferGeometry>;
  material: Record<Grid["kind"], THREE.Material | THREE.Material[]>;
  /** A piece of wall that is as wide as a square tile. It stands on y = 0. */
  wall: THREE.BufferGeometry;
  wallMaterial: THREE.Material | THREE.Material[];
}

/** The floor that breaks, and for rooms also square tiles, walls and what is out of view. */
export class Arena extends Floor<Grid> {
  private walls: THREE.InstancedMesh;
  private wallColor = new THREE.Color("#6c7a9c");
  /** How well each tile is in view, and where that is heading. */
  private lights = Array<number>(MAX_TILES).fill(1);
  private lit: ArrayLike<number> | null = null;
  private art: ArenaLook;

  constructor(scene: THREE.Scene, look: ArenaLook) {
    super(scene, { ...look, tile: look.tile.hex, material: look.material.hex }, HEX, MAX_TILES);
    this.art = look;
    this.walls = this.blocks(look.wall, look.wallMaterial);
    this.walls.castShadow = true;
    this.meshes.push(this.walls);
  }

  setColors(floor: string, wall: string): void { this.wallColor.set(wall); this.setColor(floor); }

  protected override setGrid(grid: Grid): void {
    super.setGrid(grid);
    this.floor.geometry = this.art.tile[grid.kind];
    this.floor.material = this.art.material[grid.kind];
  }

  /** Darkens what is out of view. null = everything can be seen. */
  setSeen(seen: ArrayLike<number> | null): void { this.lit = seen; }

  protected override light(i: number): number { return this.lights[i]; }
  protected override meshOf(i: number): THREE.InstancedMesh { return this.state[i] === TILE.WALL ? this.walls : this.floor; }
  protected override shade(i: number): number { const t = this.grid.tiles[i]; return this.grid.kind === "square" ? ((t.q + t.r) & 1) * 1.4 + 0.3 : super.shade(i); }
  protected override colorOf(i: number, c: THREE.Color): THREE.Color { return this.state[i] === TILE.WALL ? c.copy(this.wallColor) : super.colorOf(i, c); }

  override update(grid: Grid, tiles: ArrayLike<number>, dt: number): void {
    const k = Math.min(1, dt * 9);
    for (let i = 0; i < grid.tiles.length; i++) this.lights[i] += ((this.lit && !this.lit[i] ? 0.42 : 1) - this.lights[i]) * k;
    super.update(grid, tiles, dt);
  }

  override dispose(): void {
    super.dispose();
    const { tile, material, wall, wallMaterial } = this.art;
    for (const v of [tile.hex, tile.square, material.hex, material.square, wall, wallMaterial].flat()) v.dispose();
  }
}
