import * as THREE from "three";
import { play } from "../../../core/client/audio.ts";
import { software } from "../../../core/client/device.ts";
import { dice } from "../../../core/client/nature.ts";
import { CELL, CRATE, WINDOW, nodeSpot, type Field, type Pane } from "../level.ts";
import { braceKey, braceSlope } from "../scenery.ts";
import type { Breakage, PaintState } from "../schema.ts";
import type { Builder } from "./builder.ts";

const HALF = CELL / 2 - WINDOW.post, { sill, top } = WINDOW;
const CAP = software ? 48 : 144, GRAVITY = 16;
const glass = new THREE.Color("#91dcfa"), glint = new THREE.Color("#e5fcff");
type V = THREE.Vector3;
interface Fragment {
  at: V; corners: V[]; speed: V; spin: V; color: THREE.Color; glass: boolean;
  age: number; life: number; land: number;
}

/** One transparent batch for the panes, the teeth left in the frame and the pieces in flight. */
export class Fragments {
  private gone = new Set<number>();
  private first?: Breakage;
  private seen = 0;
  private live = false;
  private pieces: Fragment[] = [];
  private mesh: THREE.Mesh;
  private at: THREE.BufferAttribute;
  private tint: THREE.BufferAttribute;
  private next = 0;
  private fixed = 0;
  private turn = new THREE.Euler();
  private v = new THREE.Vector3();

  constructor(private field: Field, root: THREE.Group, private braces: Builder["braces"]) {
    const size = (field.windows.size * 16 + CAP) * 3, geo = new THREE.BufferGeometry();
    this.at = new THREE.BufferAttribute(new Float32Array(size * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.tint = new THREE.BufferAttribute(new Float32Array(size * 4), 4).setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute("position", this.at); geo.setAttribute("color", this.tint);
    const mat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, side: THREE.DoubleSide, depthWrite: false, forceSinglePass: true });
    const m = this.mesh = new THREE.Mesh(geo, mat);
    m.frustumCulled = false; m.userData.free = () => { geo.dispose(); mat.dispose(); };
    root.add(m);
    this.panes();
  }

  private vertex(p: V, c: THREE.Color, a: number): void {
    this.at.setXYZ(this.next, p.x, p.y, p.z);
    this.tint.setXYZW(this.next++, c.r, c.g, c.b, a);
  }
  private draw(from: number): void {
    this.mesh.geometry.setDrawRange(0, this.next);
    this.mesh.visible = this.next > 0;
    for (const a of [this.at, this.tint]) if (this.next > from) {
      a.addUpdateRange(from * a.itemSize, (this.next - from) * a.itemSize); a.needsUpdate = true;
    }
  }

  /** A field with crates alone still needs the material ready for the first hit. */
  warm(): void {
    if (this.next || !this.braces.size) return;
    this.mesh.geometry.setDrawRange(0, 3);
    this.mesh.visible = true;
  }
  private panes(): void {
    this.next = 0;
    for (const [cell, p] of this.field.windows) {
      const point = (u: number, z: number) => new THREE.Vector3(p.x + (p.alongX ? u : 0), z, p.y + (p.alongX ? 0 : u));
      if (this.gone.has(cell)) {
        const rnd = dice(cell);
        for (const edge of [sill, top]) for (const sign of [-1, 1]) {
          let u = sign * HALF;
          const n = 1 + Math.floor(rnd() * 3);
          for (let i = 0; i < n; i++) {
            const w = sign * (0.07 + rnd() * 0.15);
            this.vertex(point(u, edge), glass, 0.28); this.vertex(point(u - w, edge), glass, 0.48);
            this.vertex(point(u - w * rnd(), edge + (edge === sill ? 1 : -1) * (0.03 + rnd() * 0.13)), glint, 0.82);
            u -= w + sign * rnd() * 0.06;
          }
        }
        continue;
      }
      const strip = (x: number, y: number, w: number, h: number, lean: number, c: THREE.Color, a: number) => {
        const l = point(x, y), r = point(x + w, y), b = point(x + lean, y + h), t = point(x + w + lean, y + h);
        for (const v of [l, r, b, b, r, t]) this.vertex(v, c, a);
      };
      strip(-HALF, sill, HALF * 2, top - sill, 0, glass, 0.115);
      for (const x of [-HALF, HALF - 0.018]) strip(x, sill, 0.018, top - sill, 0, glint, 0.46);
      for (const y of [sill, top - 0.016]) strip(-HALF, y, HALF * 2, 0.016, 0, glint, 0.5);
      const shift = (cell % 3) * 0.09;
      strip(-0.68 + shift, sill, 0.15, top - sill, 0.47, glint, 0.2);
      strip(-0.46 + shift, sill, 0.045, top - sill, 0.47, glint, 0.28);
      strip(0.33, sill, 0.06, 0.65, 0.3, glint, 0.16);
    }
    this.fixed = this.next;
    this.draw(0);
  }

  /** Radial cracks meet a second irregular ring. All pieces start in their actual place. */
  private fracture(b: Breakage, p: Pane, color?: string): void {
    const rnd = dice(1 + braceKey(b.cell, b.side)), outward = b.side < 2 ? 1 : -1;
    const point = (u: number, h: number, d = 0) => new THREE.Vector3(p.x + (p.alongX ? u : d), h, p.y + (p.alongX ? d : u));
    const launch = (a: V, v: V, c: V) => {
      const at = a.clone().add(v).add(c).multiplyScalar(1 / 3), corners = [a, v, c].map((k) => k.clone().sub(at));
      const away = (p.alongX ? at.x - p.x : at.z - p.y) - b.u;
      const side = away * 2.2 + rnd() - 0.5, speed = (1.65 + rnd() * 2.4) * outward;
      const up = 0.5 + (at.y - b.z) * 1.8 + rnd() * 2.3;
      const spin = new THREE.Vector3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).multiplyScalar(22);
      const land = (up + Math.sqrt(up * up + 2 * GRAVITY * at.y)) / GRAVITY;
      const tint = color ? new THREE.Color(color).multiplyScalar(0.9 + rnd() * 0.8) : glass.clone().lerp(glint, rnd());
      if (this.pieces.length >= CAP) this.pieces.shift();
      this.pieces.push({ at, corners, speed: new THREE.Vector3(p.alongX ? side : speed, up, p.alongX ? speed : side), spin, color: tint, glass: !color, age: 0, life: land + 0.28 + rnd() * 0.4, land });
    };
    if (color) {
      const half = CRATE.width / 2 - CRATE.trim;
      const board = (u: number, offset: number) => point(u, CRATE.height / 2 + u * braceSlope(b.side) + offset, (CRATE.width / 2 - 0.025) * outward);
      for (const end of [-half, half]) {
        const split = b.u + (end - b.u) * 0.26;
        launch(board(b.u, 0), board(end, -0.07), board(end, 0.07));
        launch(board(b.u, -0.07), board(end, -0.07), board(split, 0.02));
        launch(board(b.u, 0.07), board(end, 0.07), board(split, -0.02));
      }
      return;
    }
    const hit = point(b.u, b.z), outside: V[] = [], inner: V[] = [];
    const corners = [point(-HALF, sill), point(HALF, sill), point(HALF, top), point(-HALF, top)];
    const count = software ? 2 : 4;
    for (let i = 0; i < 4; i++) for (let k = 0; k < count; k++) {
      const edge = corners[i].clone().lerp(corners[(i + 1) % 4], k ? (k + rnd() * 0.6 - 0.3) / count : 0);
      outside.push(edge); inner.push(hit.clone().lerp(edge, 0.3 + rnd() * 0.34));
    }
    for (let i = 0; i < outside.length; i++) {
      const j = (i + 1) % outside.length;
      launch(hit, inner[i], inner[j]); launch(inner[i], outside[i], outside[j]); launch(inner[i], outside[j], inner[j]);
    }
  }

  update(list: PaintState["broken"], eye: V, dt: number): void {
    // The first snapshot can contain the history of the whole round. Rebuild it quietly.
    const reset = this.seen > list.length || this.seen > 0 && this.first !== list[0];
    if (reset) {
      this.seen = 0; this.gone.clear(); this.pieces.length = 0;
      for (const board of this.braces.values()) board.hide(false);
    }
    let changed = reset, wood = 0, shards = 0;
    for (; this.seen < list.length; this.seen++) {
      const b = list[this.seen], pane = this.field.windows.get(b.cell), board = this.braces.get(braceKey(b.cell, b.side));
      if (pane) { this.gone.add(b.cell); changed = true; }
      else if (board) board.hide(true);
      else continue;
      if (!this.live || reset) continue;
      const p = pane ?? { ...nodeSpot(this.field, b.cell), alongX: !!(b.side % 2) };
      const near = 1 - Math.hypot(p.x - eye.x, p.y - eye.z, b.z - eye.y) / 35;
      if (near <= 0) continue;
      this.fracture(b, p, board?.color);
      if (pane) shards = Math.max(shards, near); else wood = Math.max(wood, near);
    }
    if (shards) play("break", shards * shards * 0.62);
    if (wood) play("smash", wood * wood * 0.62);
    if (this.live && !this.next && this.mesh.visible) this.draw(0);
    this.first = list[0]; this.live = true;
    if (changed) this.panes();
    if (!this.pieces.length) return;
    this.next = this.fixed;
    for (let i = this.pieces.length - 1; i >= 0; i--) {
      const f = this.pieces[i], t = f.age += dt;
      if (t >= f.life) { this.pieces.splice(i, 1); continue; }
      const after = Math.max(0, t - f.land), drift = t - after * 0.65;
      const y = after ? Math.max(0.015, after * ((GRAVITY * f.land - f.speed.y) * 0.28 - GRAVITY * after / 2)) : f.at.y + t * (f.speed.y - GRAVITY * t / 2);
      const x = f.at.x + f.speed.x * drift, z = f.at.z + f.speed.z * drift;
      const scale = Math.min(0.96, (f.life - t) * 4, Math.hypot(x - eye.x, y - eye.y, z - eye.z) * 0.8);
      this.turn.set(f.spin.x * drift, f.spin.y * drift, f.spin.z * drift);
      const alpha = f.glass ? 0.46 + 0.22 * Math.sin(t * f.spin.y * 3) : 1;
      for (const k of f.corners) {
        const v = this.v.copy(k).multiplyScalar(scale).applyEuler(this.turn);
        v.x += x; v.z += z; v.y = Math.max(0.012, y + v.y);
        this.vertex(v, f.color, alpha);
      }
    }
    this.draw(this.fixed);
  }
}
