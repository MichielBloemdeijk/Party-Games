import * as THREE from "three";
import { Clay, ball, hoop, lathe, rod, star } from "../../../core/client/clay.ts";
import { dice } from "../../../core/client/nature.ts";
import { bevel, puck, surface } from "../../../core/client/surface.ts";
import { PIPE, THIN, millAt, sliderAt, type Boost, type Hole, type Mill, type Pipe, type Post, type Slider, type Wall } from "../course.ts";
import { SQUARE, Strip } from "./kerb.ts";
import type { Place } from "./place.ts";
import { Signs } from "./signs.ts";

/** Red and cream always means: this moves, and it hits you. Pink that glows kicks you away. */
export const DANGER: [string, string] = ["#f2364f", "#fff3dc"];
const KICK: [string, string] = ["#ff3f8e", "#ffd1e4"];

/** A block that slides, with its middle at 0, 0. What a ball touches is the striped part, exactly `w` by `h`. */
export function drawSlider(s: Slider, place: Place, i = 0): THREE.Group {
  const c = new Clay(), high = place.block ?? 0.62, [a, b] = place.stripes ?? DANGER, along = s.w >= s.h, long = along ? s.w : s.h, n = Math.max(3, Math.round(long / 0.34) | 1), step = long / n;
  for (let k = 0; k < n; k++) { const u = -long / 2 + step * (k + 0.5); c.add(along ? bevel(step, high, s.h, 0.05) : bevel(s.w, high, step, 0.05), k % 2 ? b : a, along ? u : 0, high / 2 + 0.03, along ? 0 : u); }
  // Dark below, so that it stands on the floor.
  c.add(bevel(s.w * 0.94, 0.06, s.h * 0.94, 0.02), "#241a30", 0, 0.03, 0);
  place.slider?.(c, s.w, s.h, high + 0.03, i, s);
  return c.bake();
}
/** Arms around 0, 0, that point along x at the angle 0. */
export function drawMill(m: Mill, place: Place): THREE.Group {
  const c = new Clay(), [a, b] = place.stripes ?? DANGER;
  for (let i = 0; i < m.arms; i++) {
    const old = c.frame.clone(); c.frame.multiply(new THREE.Matrix4().makeRotationY(-(i * Math.PI * 2) / m.arms));
    if (place.arm) place.arm(c, m.long, i, m);
    else { const n = Math.max(3, Math.round(m.long / 0.55)), step = m.long / n; for (let k = 0; k < n; k++) c.add(rod(THIN, step, THIN, 14), k % 2 ? b : a, step * (k + 0.5), 0.36, 0, { turn: [0, 0, Math.PI / 2], size: [1.45, 1, 1] }); c.add(ball(14), a, m.long, 0.36, 0, { size: [THIN, THIN * 1.45, THIN] }); }
    c.frame.copy(old);
  }
  if (place.hub) place.hub(c, m); else { c.add(lathe([[0.2, 0], [0.22, 0.5], [0.34, 0.66], [0.3, 0.86], [0, 0.98]], 24, false), b, 0, 0, 0); c.add(ball(10), "#ffcf3f", 0, 1, 0, { size: 0.13 }); }
  return c.bake();
}
/** Something round that stands still. */
export function drawPost(c: Clay, p: Post, place: Place, rnd = dice(3)): void {
  const old = c.frame.clone(); c.frame.multiply(new THREE.Matrix4().makeTranslation(p.x, 0, p.y));
  if (place.post) place.post(c, p, rnd); else c.add(puck(p.r, 0.7, 0.08, 28), place.kerb.colors[0], 0, 0.35, 0);
  c.frame.copy(old);
}
export function drawPipe(c: Clay, signs: Signs, p: Pipe, place: Place, n = 0): void {
  const list = place.pipes ?? ["#8f5bff", "#ff8c2e", "#12c2ae", "#ff5fa8"], color = list[n % list.length], flat = { turn: [Math.PI / 2, 0, 0] as [number, number, number] };
  // In: a wide mouth that lies in the grass. Out: a smaller one, with an arrow in front of it.
  signs.mouth(p.x, p.y, PIPE + 0.03, color); c.add(hoop(PIPE + 0.06, 0.13, Math.PI * 2, 32), color, p.x, 0.04, p.y, { ...flat, size: [1, 1, 1.25] }); c.add(hoop(PIPE + 0.06, 0.05, Math.PI * 2, 32), "#fff8ee", p.x, 0.17, p.y, flat);
  signs.mouth(p.tx, p.ty, PIPE * 0.74, color, true); c.add(hoop(PIPE * 0.78, 0.1, Math.PI * 2, 28), color, p.tx, 0.03, p.ty, flat);
  signs.arrow(p.tx + p.dx * 1.55, p.ty + p.dy * 1.55, p.dx, p.dy, color);
}
/** Thin straight walls, at any angle. */
export function drawWall(strip: Strip, w: Wall, place: Place): void {
  const dx = w.bx - w.ax, dy = w.by - w.ay, l = Math.hypot(dx, dy) || 1, x = (dx / l) * w.r, y = (dy / l) * w.r, high = 0.5;
  strip.along([{ x: w.ax - x - (dy / l) * w.r, y: w.ay - y + (dx / l) * w.r }, { x: w.bx + x - (dy / l) * w.r, y: w.by + y + (dx / l) * w.r }], false, { colors: place.kerb.colors, piece: place.kerb.piece, gap: place.kerb.gap, uneven: place.kerb.uneven, ...place.wall, shape: SQUARE(w.r * 2, high, 0, 0.08).map(([o, h]) => [o, h]) });
}

/** All bumpers of a hole, in two draw calls. Each jumps when somebody hits it. */
class Bumpers {
  readonly obj = new THREE.Group(); private meshes: THREE.InstancedMesh[] = []; private kicks: number[]; private m = new THREE.Matrix4();
  readonly list: Post[];
  constructor(list: Post[], place: Place) {
    this.list = list; this.kicks = list.map(() => 0); if (!list.length) return;
    const c = new Clay(), r = list[0].r, [side, top] = place.bump ?? KICK;
    c.add(lathe([[r * 0.93, 0], [r, 0.12], [r, 0.46], [r * 0.9, 0.56]], 32, false), side, 0, 0, 0, { top: side }); c.add(hoop(r * 0.93, 0.07, Math.PI * 2, 32), "#fff3b0", 0, 0.52, 0, { turn: [Math.PI / 2, 0, 0], glow: 1.5 });
    if (place.bumper) { c.add(puck(r * 0.88, 0.1, 0.04, 28), top, 0, 0.53, 0); place.bumper(c, r, 0.58); } else { c.add(ball(20), top, 0, 0.5, 0, { size: [r * 0.86, 0.26, r * 0.86], top }); c.add(star(r * 0.46, 0.1), side, 0, 0.76, 0, { turn: [-Math.PI / 2, 0, 0], top: side }); }
    for (const o of c.bake().children as THREE.Mesh[]) { const m = new THREE.InstancedMesh(o.geometry, o.material, list.length); m.castShadow = o.castShadow; m.receiveShadow = o.receiveShadow; m.frustumCulled = false; m.userData.own = true; this.meshes.push(m); this.obj.add(m); }
    this.place(0);
  }
  private place(dt: number): void { this.list.forEach((p, i) => { const k = (this.kicks[i] = Math.max(0, this.kicks[i] - dt * 4)), s = 1 + Math.sin(k * Math.PI) * 0.3 + k * 0.1; this.m.makeScale(s, 1 + k * 0.2, s).setPosition(p.x, 0, p.y); for (const m of this.meshes) m.setMatrixAt(i, this.m); }); for (const m of this.meshes) m.instanceMatrix.needsUpdate = true; }
  /** The closest one jumps. */
  kick(x: number, y: number): void { let best = -1, far = 3; this.list.forEach((p, i) => { const d = Math.hypot(p.x - x, p.y - y); if (d < far) { far = d; best = i; } }); if (best >= 0) this.kicks[best] = 1; }
  tick(dt: number): void { if (this.kicks.some((k) => k > 0)) this.place(dt); }
}

export interface ObstacleList { posts?: Post[]; mills?: Mill[]; sliders?: Slider[]; pipes?: Pipe[]; boosts?: Boost[]; /** Only thin walls count. */ walls?: Wall[] }
/**
 * Everything that stands in the way on a hole, or something that is added later: `new Obstacles({ mills: [mill] }, place)`.
 * It draws what `course.ts` says and nothing else, so what you see is what you hit. What stands still melts into one shape.
 */
export class Obstacles {
  readonly obj = new THREE.Group();
  private moving: ((t: number) => void)[] = []; private bumpers: Bumpers;
  constructor(list: ObstacleList | Hole, place: Place) {
    const c = new Clay(), signs = new Signs(), rnd = dice(11), rail = "#2c2438", posts = list.posts ?? [];
    this.bumpers = new Bumpers(posts.filter((p) => p.bouncy), place); this.obj.add(this.bumpers.obj);
    for (const p of posts) if (!p.bouncy) drawPost(c, p, place, rnd);
    (list.pipes ?? []).forEach((p, i) => drawPipe(c, signs, p, place, i));
    for (const b of list.boosts ?? []) signs.pad(b.x, b.y, b.dx, b.dy);
    for (const m of list.mills ?? []) {
      const g = drawMill(m, place); g.position.set(m.x, 0, m.y); this.obj.add(g); this.moving.push((t) => { g.rotation.y = -millAt(m, t); });
      signs.ring(m.x, m.y, m.long + THIN, "#fff3dc", m.turn);
    }
    (list.sliders ?? []).forEach((s, i) => {
      const g = drawSlider(s, place, i); this.obj.add(g); this.moving.push((t) => { const p = sliderAt(s, t); g.position.set(p.x, 0, p.y); });
      // The rail that it runs on shows where it goes.
      const dx = s.bx - s.ax, dy = s.by - s.ay, l = Math.hypot(dx, dy); if (l < 0.1) return;
      c.add(bevel(l + 0.3, 0.03, 0.17, 0.01), rail, (s.ax + s.bx) / 2, 0.008, (s.ay + s.by) / 2, { turn: [0, -Math.atan2(dy, dx), 0] }); for (const [x, y] of [[s.ax, s.ay], [s.bx, s.by]]) c.add(puck(0.2, 0.05, 0.02, 16), rail, x, 0.015, y);
    });
    const thin = (list.walls ?? []).filter((w) => w.r);
    if (thin.length) { const strip = new Strip(); for (const w of thin) drawWall(strip, w, place); this.obj.add(strip.mesh(kerbStuff(place))); }
    this.obj.add(c.bake()); this.obj.add(signs.done());
  }
  kick(x: number, y: number): void { this.bumpers.kick(x, y); }
  /** `t` is the clock of the hole. */
  update(t: number, dt: number): void { for (const f of this.moving) f(t); this.bumpers.tick(dt); }
}
export const kerbStuff = (place: Place): THREE.Material => surface(place.stuff ?? "paint", { color: "#ffffff", vertexColors: true, wear: 0.4, rough: place.stuff === "metal" ? 0.45 : 0.6 });
