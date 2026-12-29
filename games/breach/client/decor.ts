import * as THREE from "three";
import { CELL } from "../cave.ts";
import { software } from "../../../core/client/device.ts";
import { stuff } from "./bake.ts";
import { many, mesh, glow as shine, slab, can, small, some, type Look } from "./looks/shapes.ts";
import type { LampMap } from "./lamplight.ts";
import { along, railsOf, type Rail } from "../rails.ts";
import { bend, buffer, cart, heap, lies, straight } from "./tracks.ts";
import { patch } from "../../../core/client/shade.ts";

type What = "frame" | "post" | "plant" | "stone" | "rail" | "bend" | "buffer" | "cart" | "heap";
interface Put { what: What; x: number; y: number; turn: number; size: number; high: number; tall: number; born: number; tint: number }
const MOST: Record<What, number> = { frame: 90, post: 60, plant: 120, stone: small ? 120 : 260, rail: 200, bend: 90, buffer: 4, cart: 4, heap: 4 };
const SMALL = 1.12, LARGE = 1.62;
interface Track { rails: Rail[]; s: number; full: number; at: { x: number; y: number; a: number }; joint: number; /** It is larger with somebody in it, because everybody is drawn larger than they are. */ size: number }
/** A cart as the server says it is: how far along the rails, how full, and where whoever sits in it is. */
export interface CartNow { team: number; s: number; full: number; rider?: { x: number; y: number } }
/** What you see of it. `clack` is when it just rolled over a joint of the rails. */
export interface CartSeen { team: number; x: number; y: number; a: number; full: number; clack: boolean }

/**
 * What makes a tunnel a place where somebody works: beams that hold the roof, an old railway, lamps, mushrooms and loose stones.
 * It follows from the shape of the tunnels alone, so everybody sees the same, and it appears while you dig.
 */
export class Decor {
  readonly obj = new THREE.Group();
  private look: Look | null = null; private meshes = new Map<What, THREE.InstancedMesh>(); private puts = new Map<string, Put>(); private young = 0; private stale = true;
  private lampColor = new THREE.Color(); private plantColor = new THREE.Color(); private rock = new THREE.Color();

  /** Where you are. A beam that you stand behind lets you through to the eye. */
  private you = { value: new THREE.Vector2(-99, -99) };
  private material = patch(stuff(0.25), { key: "decor", uniforms: { you: this.you }, head: "uniform vec2 you;", color: `vec2 b_ = vAt.xz - you; float hide_ = smoothstep(1.05, .55, abs(b_.x)) * smoothstep(-.1, .15, b_.y) * smoothstep(1.9, 1.3, b_.y) * smoothstep(.35, .6, vAt.y);
    diffuseColor.a *= 1. - hide_ * .82;` });
  /** You sit in a cart, so that never lets you through. */
  private firm = stuff(0.25);
  constructor() { this.material.transparent = !software; }
  /** The railway of each clan, with the cart on it. */
  private tracks = new Map<number, Track>(); private cells: Uint8Array = new Uint8Array(0); private w = 1;

  dress(look: Look, ore: string): void {
    if (look === this.look) return;
    this.look = look; this.puts.clear();
    for (const m of this.meshes.values()) { m.geometry.dispose(); m.dispose(); m.removeFromParent(); }
    this.meshes.clear();
    const D = look.decor, make: Partial<Record<What, (g: THREE.Group) => void>> = { frame: D.frame, plant: D.plant, stone: D.stone, rail: (g) => straight(g, ...D.rail), bend: (g) => bend(g, ...D.rail), buffer: (g) => buffer(g, ...D.rail), cart: (g) => cart(g, ...D.rail), heap: (g) => heap(g, ore), post: (g) => {
      mesh(g, slab, "#4b4038", [0, 0.05, 0], [0.3, 0.12, 0.3], { roughness: 0.9 }); mesh(g, can, "#5c4a3a", [0, 0.55, 0], [0.045, 1.1, 0.045], { roughness: 0.8 }); mesh(g, slab, "#3a3f4b", [0, 1.36, 0], [0.24, 0.07, 0.24], { metalness: 0.6, roughness: 0.4 }); mesh(g, slab, "#3a3f4b", [0, 1.1, 0], [0.2, 0.05, 0.2], { metalness: 0.6, roughness: 0.4 });
      mesh(g, slab, "#fff0cc", [0, 1.23, 0], [0.15, 0.2, 0.15], shine(D.lamp.color, 2.6)); for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) mesh(g, can, "#3a3f4b", [x * 0.085, 1.23, z * 0.085], [0.012, 0.24, 0.012], { metalness: 0.6, roughness: 0.4 });
    } };
    for (const k of Object.keys(MOST) as What[]) { const f = make[k]; if (!f) continue; const m = new THREE.InstancedMesh(many(f), k === "cart" || k === "heap" ? this.firm : this.material, MOST[k]); m.setColorAt(0, this.rock); m.castShadow = k !== "stone" && k !== "plant"; m.receiveShadow = true; m.frustumCulled = false; m.count = 0; m.renderOrder = -1; this.meshes.set(k, m); this.obj.add(m); }
    this.lampColor.set(D.lamp.color); this.plantColor.set(D.plantLight.color);
  }
  /** The tunnels changed. What was there stays, the rest grows. */
  set(cells: Uint8Array, w: number, h: number, rock: string, now: number, fresh: boolean, rails: readonly (readonly number[])[]): void {
    this.rock.set(rock); this.cells = cells; this.w = w; if (fresh) this.tracks.clear();
    rails.forEach((r, team) => { if (r.length > 3 && !this.tracks.has(team)) this.tracks.set(team, { rails: railsOf(r, w), s: -1, full: 0, at: { x: 0, y: 0, a: 0 }, joint: 0, size: SMALL }); });
    const open = (x: number, y: number) => { const c = x < 0 || y < 0 || x >= w || y >= h ? CELL.BEDROCK : cells[y * w + x]; return c === CELL.FLOOR; }, hard = (x: number, y: number) => { const c = x < 0 || y < 0 || x >= w || y >= h ? CELL.BEDROCK : cells[y * w + x]; return c > 0 && c < 9; };
    const next = new Map<string, Put>(), put = (what: What, x: number, y: number, turn: number, size: number, high = 0, tall = 1, tint = 0) => { const key = `${what}${x.toFixed(1)},${y.toFixed(1)}`; const old = this.puts.get(key); next.set(key, old ? { ...old, turn, size, high, tall } : { what, x, y, turn, size, high, tall, born: fresh ? -9 : now + some(x * 3 + y) * 0.15, tint }); };
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
      if (!open(x, y)) continue;
      const i = y * w + x, N = hard(x, y - 1), S = hard(x, y + 1), W = hard(x - 1, y), E = hard(x + 1, y), a = some(i * 1.31), b = some(i * 2.77 + 9), cx = x + 0.5, cy = y + 0.5;
      const alongX = N && S && !W && !E && open(x - 1, y) && open(x + 1, y), alongY = W && E && !N && !S && open(x, y - 1) && open(x, y + 1);
      if (alongX && x % 4 === (y * 3) % 4) put("frame", cx, cy, 0, 1, 0, 1.2);
      else if (alongY && y % 4 === (x * 3) % 4) put("frame", cx, cy, Math.PI / 2, 1, 0, 1.2);
      if (!alongX && !alongY) {
        if (N && x % 6 === 3 && !hard(x, y + 2)) put("post", cx, cy - 0.4, a, 1);
        else if ((N || W || E || S) && b < 0.13) put("plant", cx + (E ? 0.32 : W ? -0.32 : (a - 0.5) * 0.5), cy + (N ? -0.32 : S ? 0.3 : (a - 0.5) * 0.5), a * 6, 0.75 + a * 0.6);
      }
      if ((N || W || E || S) && a < 0.4) put("stone", cx + (E ? 0.28 : W ? -0.28 : (b - 0.5) * 0.7), cy + (S ? 0.3 : N ? -0.28 : (b - 0.5) * 0.7), b * 6, 0.6 + b * 0.75, 0, 1, 1);
    }
    for (const { rails } of this.tracks.values()) rails.forEach((r, n) => {
      if (cells[r.i] !== CELL.FLOOR) return;
      if (n === rails.length - 1) { put("buffer", r.x, r.y, -Math.atan2(r.from[1], r.from[0]), 1); return; }
      const l = lies(r); put(l.bend ? "bend" : "rail", r.x, r.y, l.turn, 1);
      // Where it goes into the rock there was a way through once: the beams are still there.
      const to = rails[n + 1], k = cells[to.i]; if (k > 0 && k < 9 && n > 0) put("frame", r.x + r.to[0] * 0.4, r.y + r.to[1] * 0.4, r.to[0] ? 0 : Math.PI / 2, 1, 0, 1.2);
    });
    this.puts = next; this.stale = true;
  }
  /** The roof comes down here: what stood there is gone. Says how many beams broke. */
  lose(x: number, y: number): number { let n = 0; for (const [k, p] of this.puts) if (Math.abs(p.x - x) < 0.51 && Math.abs(p.y - y) < 0.51) { if (p.what === "frame" || p.what === "post") n++; this.puts.delete(k); this.stale = true; } return n; }
  /** The carts that you can see now. */
  readonly seen: CartSeen[] = [];
  /** Puts every cart where it is. The server says how far it is, in steps, so here it glides. With somebody in it, it is where they are. */
  private roll(dt: number, carts: Iterable<CartNow>): void {
    const m = this.meshes.get("cart"), ore = this.meshes.get("heap"); if (!m || !ore) return; let count = 0, heaps = 0;
    this.seen.length = 0;
    for (const c of carts) {
      const t = this.tracks.get(c.team); if (!t) continue;
      const was = t.s, R = t.rails; let to = c.s;
      if (c.rider) { let near = Infinity; for (let s = Math.max(0.5, c.s - 2.5); s <= Math.min(R.length - 0.5, c.s + 2.5); s += 0.05) { along(R, s, t.at); const d = Math.hypot(t.at.x - c.rider.x, t.at.y - c.rider.y); if (d < near) { near = d; to = s; } } }
      t.s = c.rider || t.s < 0 || Math.abs(to - t.s) > 5 ? to : t.s + (to - t.s) * (1 - Math.exp(-dt * 14)); t.size += ((c.rider ? LARGE : SMALL) - t.size) * (1 - Math.exp(-dt * 14)); t.full += (c.full - t.full) * (1 - Math.exp(-dt * 8));
      along(R, t.s, t.at);
      const k = this.cells[Math.floor(t.at.y) * this.w + Math.floor(t.at.x)]; if (k === undefined || k === CELL.UNKNOWN) continue;
      const v = dt > 0 && was >= 0 ? Math.min(8, Math.abs(t.s - was) / dt) : 0, high = Math.abs(Math.sin(t.s * 12)) * Math.min(0.025, v * 0.004), joint = Math.floor(t.s * 1.5), clack = joint !== t.joint && v > 1; t.joint = joint;
      this.seen.push({ team: c.team, x: t.at.x, y: t.at.y, a: t.at.a, full: c.full, clack });
      m.setMatrixAt(count, this.m.compose(this.p.set(t.at.x, high, t.at.y), this.q.setFromAxisAngle(this.up, -t.at.a), this.s.setScalar(t.size))); m.setColorAt(count++, this.white);
      // Whoever sits in it, sits on top of what is in there.
      if (t.full > 0.01) { ore.setMatrixAt(heaps, this.m.compose(this.p.set(t.at.x, high - 0.34 * t.size * (1 - Math.min(1, t.full)), t.at.y), this.q, this.s.setScalar(t.size))); ore.setColorAt(heaps++, this.white); }
    }
    for (const [mesh, n] of [[m, count], [ore, heaps]] as const) { mesh.count = n; mesh.visible = n > 0; mesh.instanceMatrix.needsUpdate = true; if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true; }
  }
  private m = new THREE.Matrix4(); private q = new THREE.Quaternion(); private up = new THREE.Vector3(0, 1, 0); private p = new THREE.Vector3(); private s = new THREE.Vector3(); private white = new THREE.Color("#ffffff");
  update(now: number, lamps: LampMap, at: { x: number; y: number }, reach: number, dt: number, carts: Iterable<CartNow>, you: { x: number; y: number } | undefined): void {
    this.roll(dt, carts); if (you) this.you.value.set(you.x, you.y); else this.you.value.set(-99, -99);
    if (this.stale || now < this.young + 0.7) {
      if (this.stale) this.young = now;
      this.stale = false;
      const used = new Map<What, number>();
      for (const k of this.puts.values()) {
        const m = this.meshes.get(k.what), n = used.get(k.what) ?? 0; if (!m || n >= MOST[k.what]) continue;
        const t = Math.max(0, Math.min(1, (now - k.born) / 0.4)), g = t >= 1 ? 1 : Math.max(0.001, 1 + 2.2 * (t - 1) ** 3 + 1.2 * (t - 1) ** 2);
        m.setMatrixAt(n, this.m.compose(this.p.set(k.x, k.high, k.y), this.q.setFromAxisAngle(this.up, k.turn), this.s.set(k.size * g, k.size * g * k.tall, k.size * g))); m.setColorAt(n, k.tint ? this.rock : this.white); used.set(k.what, n + 1);
      }
      for (const [k, m] of this.meshes) { if (k === "cart" || k === "heap") continue; m.count = used.get(k) ?? 0; m.visible = m.count > 0; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
    }
    const D = this.look?.decor; if (!D) return;
    for (const k of this.puts.values()) {
      if ((k.what !== "plant" && k.what !== "frame" && k.what !== "post") || Math.abs(k.x - at.x) > reach + 5 || Math.abs(k.y - at.y) > reach + 5) continue;
      const L = k.what === "plant" ? D.plantLight : D.lamp, f = Math.min(1, Math.max(0, (now - k.born) * 2)) * (1 - (L.flicker ?? 0) * (0.5 + 0.5 * Math.sin(now * (k.what === "plant" ? 1.3 : 7) + k.x * 5 + k.y)));
      lamps.add(k.x + (k.what === "frame" ? 0.13 * Math.cos(k.turn) : 0), k.y, k.what === "post" ? L.r * 1.25 : L.r * (k.what === "plant" ? k.size : 1), k.what === "plant" ? this.plantColor : this.lampColor, L.power * f);
    }
  }
}
