import * as THREE from "three";
import { solid, software } from "../../../core/client/device.ts";
import type { Look } from "../../../core/client/light.ts";
import { dice, land, trees, water, type TreeKind } from "../../../core/client/nature.ts";
import { bevel, puck, surface } from "../../../core/client/surface.ts";
import { CELL, CUP, PIPE, SLOPES, THIN, groundAt, middle, millAt, sliderAt, type Hole, type Point } from "../course.ts";
import type { LevelDef } from "../spec.ts";

const HIGH = 0.5, DEEP = 0.75, EDGE = 0.42;

/** Flat pieces of floor in one mesh. */
class Sheet {
  private at: number[] = [];
  tri(a: Point, b: Point, c: Point, y = 0): void {
    // Always facing up, whichever way around the points go.
    const up = (b.y - a.y) * (c.x - a.x) - (b.x - a.x) * (c.y - a.y) > 0, list = up ? [a, b, c] : [a, c, b];
    for (const p of list) this.at.push(p.x, y, p.y);
  }
  quad(x: number, y: number, s = CELL / 2): void { const p = (u: number, v: number) => ({ x: x + u * s, y: y + v * s }); this.tri(p(-1, -1), p(-1, 1), p(1, 1)); this.tri(p(-1, -1), p(1, 1), p(1, -1)); }
  mesh(material: THREE.Material): THREE.Mesh | null {
    if (!this.at.length) return null;
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(this.at, 3)); g.computeVertexNormals();
    g.setAttribute("edge", new THREE.Float32BufferAttribute(new Float32Array(this.at.length / 3), 1));
    const m = new THREE.Mesh(g, material); m.receiveShadow = true; return m;
  }
}

/** One hole and everything around it. It only reads the shapes of course.ts. */
export class World {
  readonly obj = new THREE.Group();
  readonly hole: Hole;
  readonly level: LevelDef;
  private arms: { mesh: THREE.Object3D; turn: (t: number) => void }[] = [];
  private flag = new THREE.Group(); private cloth: THREE.Mesh;
  private chevrons: { mesh: THREE.Mesh; x: number; y: number; dx: number; dy: number; at: number }[] = [];
  private kicks = new Map<number, number>(); private bumpers: THREE.Object3D[] = [];

  constructor(hole: Hole, level: LevelDef, look: Look) {
    this.hole = hole; this.level = level;
    const h = hole, grass = new THREE.Color(level.grass), tone = (c: THREE.Color, l: number) => `#${c.clone().offsetHSL(0, 0, l).getHexString()}`;
    const a = new Sheet(), b = new Sheet(), sand = new Sheet(), ice = new Sheet(), slope = new Sheet(), tee = new Sheet(), sides: number[] = [];
    h.cells.forEach((k, i) => {
      if (k === " " || k === "#" || k === "~") return;
      const m = middle(h, i), side = h.half[i], even = ((i % h.cols) + Math.floor(i / h.cols)) % 2 ? a : b;
      const to = k === "," ? sand : k === "i" ? ice : SLOPES[k] ? slope : k === "T" ? tee : even;
      if (!side) { to.quad(m.x, m.y); return; }
      const x = m.x - 1, y = m.y - 1, line = k === "/" ? [{ x, y: y + CELL }, { x: x + CELL, y }] : [{ x, y }, { x: x + CELL, y: y + CELL }];
      to.tri(line[0], line[1], { x: m.x + Math.sign(side.x), y: m.y + Math.sign(side.y) });
    });
    const add = (o: THREE.Object3D | null) => { if (o) this.obj.add(o); return o; };
    add(a.mesh(surface("fabric", { color: tone(grass, 0) }))); add(b.mesh(surface("fabric", { color: tone(grass, 0.035) })));
    add(tee.mesh(surface("fabric", { color: tone(grass, -0.07) }))); add(slope.mesh(surface("fabric", { color: tone(grass, 0.1) })));
    add(sand.mesh(surface("sand", { color: "#ecd59a" }))); add(ice.mesh(solid({ color: "#c9f0ff", roughness: 0.12, metalness: 0.1 })));

    // Water, with an edge of earth down to it.
    const wet = h.cells.flatMap((k, i) => (k === "~" ? [i] : []));
    if (wet.length) {
      const xs = wet.map((i) => i % h.cols), ys = wet.map((i) => Math.floor(i / h.cols)), box = [Math.min(...xs), Math.min(...ys), Math.max(...xs) + 1, Math.max(...ys) + 1].map((v) => v * CELL);
      const deep = (x: number, z: number) => { let out = 9; for (const [u, v] of [[0.3, 0], [-0.3, 0], [0, 0.3], [0, -0.3]]) if (groundAt(h, x + u, z + v) !== "~") out = 0.12; return groundAt(h, x, z) === "~" || out > 1 ? (out > 1 ? 0.7 : 0.12) : -0.15; };
      add(water(box[0], box[1], box[2], box[3], -0.22, look, deep, { parts: Math.min(100, Math.round(Math.max(box[2] - box[0], box[3] - box[1]) * 3)), shallow: "#6fe0e6", deep: "#1f86c4" }));
      const bottom = new THREE.Mesh(new THREE.PlaneGeometry(box[2] - box[0], box[3] - box[1]).rotateX(-Math.PI / 2), solid({ color: "#2b86a8", roughness: 1 }));
      bottom.position.set((box[0] + box[2]) / 2, -DEEP + 0.02, (box[1] + box[3]) / 2); add(bottom);
      for (const i of wet) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const m = middle(h, i), k = groundAt(h, m.x + dx * CELL, m.y + dy * CELL); if (!k || k === "~") continue;
        const ax = m.x + dx + dy, ay = m.y + dy - dx, bx = m.x + dx - dy, by = m.y + dy + dx;
        sides.push(ax, 0, ay, ax, -DEEP, ay, bx, -DEEP, by, ax, 0, ay, bx, -DEEP, by, bx, 0, by);
      }
      const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(sides, 3)); g.computeVertexNormals();
      add(new THREE.Mesh(g, solid({ color: "#a9794f", roughness: 1, side: THREE.DoubleSide })));
    }

    // Walls stand just outside of the grass, so the ball touches them where you see them.
    const trim = surface("wood", { color: level.trim, own: true, size: 0.5 });
    const box = (w: number, high: number, d: number, m: THREE.Material, x: number, y: number, z: number, turn = 0) => { const o = new THREE.Mesh(bevel(w, high, d, 0.06), m); o.position.set(x, y, z); o.rotation.y = turn; o.castShadow = o.receiveShadow = true; this.obj.add(o); return o; };
    for (const w of h.walls) {
      const long = Math.hypot(w.bx - w.ax, w.by - w.ay), turn = -Math.atan2(w.by - w.ay, w.bx - w.ax), x = (w.ax + w.bx) / 2, z = (w.ay + w.by) / 2;
      if (w.r) box(long + w.r * 2, HIGH, w.r * 2, trim, x, HIGH / 2, z, turn);
      else box(long + EDGE * 0.8, HIGH + DEEP, EDGE, trim, x + (w.nx * EDGE) / 2, (HIGH - DEEP) / 2, z + (w.ny * EDGE) / 2, turn);
    }
    h.cells.forEach((k, i) => { if (k === "#") { const m = middle(h, i); box(CELL, HIGH + DEEP - 0.12, CELL, surface("bricks", { color: tone(new THREE.Color(level.trim), -0.14), size: 0.6 }), m.x, (HIGH - DEEP) / 2 - 0.06, m.y); } });

    for (const [n, p] of h.posts.entries()) {
      const g = new THREE.Group(); g.position.set(p.x, 0, p.y);
      const body = new THREE.Mesh(puck(p.r, p.bouncy ? 0.7 : 0.6), p.bouncy ? solid({ color: "#ff4f86", roughness: 0.35 }) : surface("wood", { color: level.trim, own: true })); body.position.y = p.bouncy ? 0.35 : 0.3; body.castShadow = true; g.add(body);
      if (p.bouncy) { const ring = new THREE.Mesh(new THREE.TorusGeometry(p.r * 0.72, 0.09, 8, 28).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color("#fff3b0").multiplyScalar(1.5) })); ring.position.y = 0.72; g.add(ring); }
      this.obj.add(g); this.bumpers[n] = g;
    }
    const red = solid({ color: "#ef476f", roughness: 0.5 }), white = solid({ color: "#fff8ee", roughness: 0.5 });
    for (const m of h.mills) {
      const g = new THREE.Group(); g.position.set(m.x, 0, m.y);
      for (let k = 0; k < m.arms; k++) {
        const arm = new THREE.Group(); arm.rotation.y = -(k * Math.PI * 2) / m.arms; g.add(arm);
        const parts = Math.max(2, Math.round(m.long / 0.7)), long = m.long / parts;
        for (let i = 0; i < parts; i++) { const o = new THREE.Mesh(bevel(long, 0.42, THIN * 2, 0.04), i % 2 ? white : red); o.position.set(long * (i + 0.5), 0.36, 0); o.castShadow = true; arm.add(o); }
      }
      const hub = new THREE.Mesh(puck(0.38, 0.8), white); hub.position.y = 0.4; hub.castShadow = true; g.add(hub);
      this.obj.add(g); this.arms.push({ mesh: g, turn: (t) => { g.rotation.y = -millAt(m, t); } });
    }
    for (const s of h.sliders) {
      const o = new THREE.Mesh(bevel(s.w, 0.75, s.h, 0.08), solid({ color: "#ffb703", roughness: 0.5 })); o.castShadow = true; this.obj.add(o);
      this.arms.push({ mesh: o, turn: (t) => { const p = sliderAt(s, t); o.position.set(p.x, 0.375, p.y); } });
    }
    const dark = new THREE.MeshBasicMaterial({ color: "#14121f" }), disc = (r: number, m: THREE.Material, x: number, y: number, z: number) => { const o = new THREE.Mesh(new THREE.CircleGeometry(r, 32).rotateX(-Math.PI / 2), m); o.position.set(x, y, z); this.obj.add(o); return o; };
    h.pipes.forEach((p, n) => {
      const color = ["#8f6bff", "#ff8c42", "#23c4b0", "#ff5fa8"][n % 4], ring = solid({ color, roughness: 0.3 });
      for (const [x, z] of [[p.x, p.y], [p.tx, p.ty]]) { disc(PIPE * 0.85, dark, x, 0.014, z); const o = new THREE.Mesh(new THREE.TorusGeometry(PIPE * 0.9, 0.13, 10, 32).rotateX(Math.PI / 2), ring); o.position.set(x, 0.05, z); this.obj.add(o); }
      this.arrow(p.tx + p.dx * 1.3, p.ty + p.dy * 1.3, p.dx, p.dy, color, 0);
    });
    for (const s of h.boosts) { disc(CELL * 0.48, solid({ color: "#3b2f6b" }), s.x, 0.01, s.y); for (let k = 0; k < 3; k++) this.arrow(s.x + s.dx * (k - 1) * 0.5, s.y + s.dy * (k - 1) * 0.5, s.dx, s.dy, "#ffe45c", k / 3); }
    h.cells.forEach((k, i) => { const d = SLOPES[k]; if (d) { const m = middle(h, i); this.arrow(m.x, m.y, d.x, d.y, "#fff6dc", (m.x * d.x + m.y * d.y) / 7); } });

    // The cup and its flag.
    disc(CUP + 0.1, new THREE.MeshBasicMaterial({ color: "#ffffff" }), h.cup.x, 0.012, h.cup.y); disc(CUP, dark, h.cup.x, 0.018, h.cup.y);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 3.4, 8), white); pole.position.y = 1.7; pole.castShadow = true;
    this.cloth = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.9, 8, 1).translate(0.75, 0, 0), solid({ color: "#ff3d5a", roughness: 0.7, side: THREE.DoubleSide })); this.cloth.position.y = 2.9; this.cloth.castShadow = true;
    this.flag.add(pole, this.cloth); this.flag.position.set(h.cup.x, 0, h.cup.y); this.obj.add(this.flag);

    // Land around it, a little lower, with trees that never stand in front of the hole.
    const out = 34, under = (x: number, z: number) => { const d = Math.hypot(Math.max(0, -x, x - h.w), Math.max(0, -z, z - h.h)); return -DEEP + 0.12 + Math.max(0, d - 6) * 0.09 * (1 + Math.sin(x * 0.21) * Math.cos(z * 0.17)); };
    // Not below the water, which would be hidden by it.
    add(land(-out, -out, h.w + out, h.h + out, (x, z) => (groundAt(h, x, z) ? -DEEP : under(x, z)), surface("grass", { color: level.land }), software ? 50 : 100));
    if (level.trees !== "none") {
      const rnd = dice(h.cols * 31 + h.rows), spots: { x: number; y: number; z: number; size: number }[] = [];
      for (let i = 0; i < 900 && spots.length < (software ? 26 : 60); i++) {
        const x = -out * 0.8 + rnd() * (h.w + out * 1.6), z = -out * 0.8 + rnd() * (h.h + out * 1.1);
        let free = true;
        // Something below the picture stands closer to the camera, so it needs more room there.
        for (let v = -2; v <= 5 && free; v++) for (let u = -2; u <= 2 && free; u++) if (groundAt(h, x + u * 1.2, z - v * 1.2)) free = false;
        if (free && spots.every((s) => Math.hypot(s.x - x, s.z - z) > 2.6)) spots.push({ x, z, y: under(x, z), size: 0.7 + rnd() * 0.5 });
      }
      add(trees(level.trees as TreeKind, spots, {}, 0.7));
    }
  }
  private arrow(x: number, y: number, dx: number, dy: number, color: string, at: number): void {
    const s = new THREE.Shape([[-0.18, -0.4], [0.18, 0], [-0.18, 0.4], [-0.42, 0.4], [-0.06, 0], [-0.42, -0.4]].map(([u, v]) => new THREE.Vector2(u, v)));
    const m = new THREE.Mesh(new THREE.ShapeGeometry(s).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color, transparent: true }));
    m.rotation.y = -Math.atan2(dy, dx); m.position.set(x, 0.025, y); this.obj.add(m); this.chevrons.push({ mesh: m, x, y, dx, dy, at });
  }
  /** The closest bumper jumps. */
  kick(x: number, y: number): void { let best = -1, far = 3; this.hole.posts.forEach((p, i) => { const d = Math.hypot(p.x - x, p.y - y); if (p.bouncy && d < far) { far = d; best = i; } }); if (best >= 0) this.kicks.set(best, 1); }
  /** `t` is the clock of the hole, and `near` how close the closest ball is to the cup. */
  update(t: number, dt: number, near: number): void {
    for (const a of this.arms) a.turn(t);
    for (const c of this.chevrons) { const k = (((t * 0.9 - c.at) % 1) + 1) % 1; c.mesh.position.set(c.x + c.dx * (k - 0.5) * 0.5, 0.025, c.y + c.dy * (k - 0.5) * 0.5); (c.mesh.material as THREE.MeshBasicMaterial).opacity = 0.35 + 0.6 * Math.sin(k * Math.PI); }
    for (const [i, k] of this.kicks) { const left = Math.max(0, k - dt * 4), s = 1 + left * 0.35; this.bumpers[i].scale.set(s, 1 + left * 0.15, s); if (left) this.kicks.set(i, left); else this.kicks.delete(i); }
    // Somebody lifts the flag out when a ball comes close.
    this.flag.position.y += ((near < 3.5 ? 2 : 0) - this.flag.position.y) * Math.min(1, dt * 7);
    const p = this.cloth.geometry.getAttribute("position"); for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(t * 5 - p.getX(i) * 3) * 0.13 * p.getX(i)); p.needsUpdate = true;
  }
  dispose(): void {
    this.obj.removeFromParent();
    // Shapes and surfaces of the kit are shared, so only what was made here goes.
    this.obj.traverse((o) => { const m = o as THREE.Mesh; if (m.geometry && !(m.geometry instanceof THREE.InstancedBufferGeometry) && ["CircleGeometry", "ShapeGeometry", "TorusGeometry", "PlaneGeometry", "CylinderGeometry"].includes(m.geometry.type)) m.geometry.dispose(); });
  }
}
