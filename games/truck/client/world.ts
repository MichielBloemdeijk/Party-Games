import * as THREE from "three";
import { graphics, software } from "../../../core/client/device.ts";
import { Lamps, type Look } from "../../../core/client/light.ts";
import { water } from "../../../core/client/nature.ts";
import { surface } from "../../../core/client/surface.ts";
import { YARD, type Country, type Depot, type Road } from "../country.ts";
import type { LevelDef } from "../spec.ts";
import { Mold, glowing, paint } from "./shapes.ts";

/** A colour for every yard, the same on its signs, on the map and in the arrows on the road. */
export const YARD_COLORS = ["#4ea3ff", "#ff6fa3", "#b9a2ff", "#ffb02e", "#ff7a3c", "#7bd957", "#ff5147", "#38d6c4"];
export const yardColor = (n: number) => YARD_COLORS[n % YARD_COLORS.length];
const TILE = 6, few = graphics === "low" || software;

/** The country, once: land, roads, water, yards, houses and trees. */
export class World {
  readonly obj = new THREE.Group();
  readonly lamps = new Lamps(320);
  private gone: { dispose(): void }[] = [];
  /** Things that only glow when it is dark. */
  private night: THREE.Mesh[] = [];
  constructor(C: Country, level: LevelDef, look: Look) {
    this.land(C, level); this.roads(C, level); this.yards(C); this.houses(C); this.trees(C, level); this.lights(C);
    const sea = water(-60, -60, C.w + 60, C.d + 60, -0.35, look, (x, z) => (x < 0 || z < 0 || x > C.w || z > C.d ? -3 : -0.35 - C.land(x, z)), { shallow: level.waterColor, deep: "#23546c", parts: few ? 60 : 150, waves: 0.6, flow: [0.1, 0.6] });
    this.obj.add(sea, this.lamps.obj);
  }
  private put(g: THREE.BufferGeometry, m: THREE.Material, shadow: boolean): THREE.Mesh {
    const o = new THREE.Mesh(g, m); o.castShadow = shadow; o.receiveShadow = true; o.matrixAutoUpdate = false; this.obj.add(o); this.gone.push(g);
    return o;
  }

  private land(C: Country, level: LevelDef): void {
    const grass = new THREE.Color(level.grassColor), dry = grass.clone().offsetHSL(-0.045, 0.02, 0.05), rock = new THREE.Color("#8d8494"), sand = new THREE.Color("#cdb07c"), c = new THREE.Color(), out = 60;
    const m = software ? paint({ roughness: 0.95 }) : surface("grass", { color: "#ffffff", second: "#e4dcc0", vertexColors: true, size: 3 });
    const PARTS = [6, 4], w = (C.w + out * 2) / PARTS[0], d = (C.d + out * 2) / PARTS[1];
    // In pieces, so that what is behind you costs nothing.
    for (let i = 0; i < PARTS[0]; i++) for (let j = 0; j < PARTS[1]; j++) {
      const nx = Math.round(w / TILE), nz = Math.round(d / TILE), g = new THREE.PlaneGeometry(w, d, nx, nz).rotateX(-Math.PI / 2).translate(-out + w * (i + 0.5), 0, -out + d * (j + 0.5)), p = g.getAttribute("position"), rgb = new Float32Array(p.count * 3), nor = g.getAttribute("normal");
      for (let k = 0; k < p.count; k++) {
        const x = p.getX(k), z = p.getZ(k), q = C.ground(x, z), h = C.land(x, z), low = q.bridge ? 0 : q.off < 3.5 ? 0.5 : q.depot >= 0 ? 0.4 : 0;
        // Beyond the edge it goes up, so nobody sees where the world ends.
        const past = Math.max(0, -x, -z, x - C.w, z - C.d);
        p.setY(k, (q.bridge ? h : q.off < 3.5 || q.depot >= 0 ? Math.min(h, q.h) : h) - low + past * 0.5);
        const e = 3, sx = (C.land(x + e, z) - C.land(x - e, z)) / (2 * e), sz = (C.land(x, z + e) - C.land(x, z - e)) / (2 * e), l = Math.hypot(sx, 1, sz);
        nor.setXYZ(k, -sx / l, 1 / l, -sz / l);
        const n = Math.sin(x * 0.05 + Math.sin(z * 0.031) * 2) * Math.cos(z * 0.043) * 0.5 + 0.5;
        c.copy(grass).lerp(dry, n * 0.8).lerp(rock, Math.min(1, Math.max(0, (h - 24) / 12) + Math.max(0, Math.hypot(sx, sz) - 0.45) * 2)).lerp(sand, h < 1.4 && q.depot < 0 ? Math.min(1, (1.4 - h) / 1.2) : 0);
        c.toArray(rgb, k * 3);
      }
      g.setAttribute("color", new THREE.BufferAttribute(rgb, 3));
      this.put(g, m, false);
    }
  }

  /** A ribbon along a road. Each strip goes from one distance to the middle to another. */
  private strip(r: Road, lines: [from: number, to: number, up: number, color: string, dash?: number][]): THREE.BufferGeometry {
    const pos: number[] = [], nor: number[] = [], rgb: number[] = [], c = new THREE.Color();
    for (const [a, b, up, color, dash] of lines) {
      c.set(color);
      for (let i = 0; i < r.pts.length - 1; i++) {
        if (dash && i % dash) continue;
        const p = r.pts[i], q = r.pts[i + 1], end = dash ? 0.6 : 1, qx = p.x + (q.x - p.x) * end, qy = p.y + (q.y - p.y) * end, qh = p.h + (q.h - p.h) * end;
        const at = (x: number, y: number, h: number, dx: number, dy: number, o: number) => [x - dy * o, h + up - (Math.abs(o) > r.half ? 0.75 : 0), y + dx * o];
        const A = at(p.x, p.y, p.h, p.dx, p.dy, a), B = at(p.x, p.y, p.h, p.dx, p.dy, b), D = at(qx, qy, qh, q.dx, q.dy, a), F = at(qx, qy, qh, q.dx, q.dy, b);
        pos.push(...A, ...D, ...B, ...B, ...D, ...F);
        for (let k = 0; k < 6; k++) { nor.push(0, 1, 0); rgb.push(c.r, c.g, c.b); }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(rgb, 3));
    return g;
  }
  private roads(C: Country, level: LevelDef): void {
    const tar = paint({ roughness: 0.82, side: THREE.DoubleSide }), rails = new Mold();
    let some = false;
    for (const r of C.roads) {
      const dirt = r.kind === "dirt", main = r.kind === "main", base = dirt ? level.dirtColor : level.roadColor, H = r.half, edge = new THREE.Color(base).offsetHSL(0, 0, dirt ? -0.06 : -0.05).getStyle(), side = dirt ? level.dirtColor : "#9a8a68", up = dirt ? 0.03 : 0.05 + r.n * 0.004, lines: [number, number, number, string, number?][] = [[-H, H, up, base], [-H - 1.6, -H, up, side], [H, H + 1.6, up, side]];
      if (dirt) lines.push([-H * 0.62, -H * 0.3, up + 0.012, edge], [H * 0.3, H * 0.62, up + 0.012, edge]);
      else { lines.push([-H + 0.35, -H + 0.6, up + 0.015, "#efe6d2"], [H - 0.6, H - 0.35, up + 0.015, "#efe6d2"], [-0.13, 0.13, up + 0.015, "#ffd98a", 3]); if (main) lines.push([-H * 0.5 - 0.1, -H * 0.5 + 0.1, up + 0.015, "#efe6d2", 3], [H * 0.5 - 0.1, H * 0.5 + 0.1, up + 0.015, "#efe6d2", 3], [-0.5, -0.3, up + 0.016, "#ffd98a"], [0.3, 0.5, up + 0.016, "#ffd98a"]); }
      this.put(this.strip(r, lines), tar, false);
      for (let i = 0; i < r.pts.length - 1; i++) {
        const p = r.pts[i], q = r.pts[i + 1];
        if (!p.bridge && !q.bridge) continue;
        some = true;
        const x = (p.x + q.x) / 2, z = (p.y + q.y) / 2, h = (p.h + q.h) / 2, long = Math.hypot(q.x - p.x, q.y - p.y) + 0.3, a = -Math.atan2(q.y - p.y, q.x - p.x), tilt = Math.atan2(q.h - p.h, long), dx = p.dx, dy = p.dy;
        rails.box("#8a6f64", x, h - 0.55, z, long, 0.9, H * 2 + 2.6, 0.1, [0, a, tilt]);
        for (const o of [H + 0.9, -H - 0.9]) { rails.box("#e2d6c4", x - dy * o, h + 1, z + dx * o, long, 0.22, 0.26, 0.06, [0, a, tilt]); rails.box("#c7483c", x - dy * o, h + 0.55, z + dx * o, 0.3, 1.1, 0.3, 0.05, [0, a, 0]); }
        if (i % 4 === 0) rails.box("#76605a", x, h - 5, z, 1.4, 9, H * 1.5, 0.2, [0, a, 0]);
      }
    }
    if (some) this.put(rails.make(), paint({ roughness: 0.75 }), true);
  }

  private yards(C: Country): void {
    const m = new Mold(), glow = new Mold(), flat = (color: string, d: Depot, u: number, v: number, w: number, l: number, up: number) => { const p = C.out(d, u, v); m.add(new THREE.PlaneGeometry(w, l).rotateX(-Math.PI / 2), color, [p.x, d.h + up, p.y], [0, -d.a, 0]); };
    const names = document.createElement("canvas"), ctx = names.getContext("2d")!, rows = Math.max(1, C.depots.length);
    names.width = 1024; names.height = 128 * rows;
    const signs: THREE.BufferGeometry[] = [];
    for (const d of C.depots) {
      const own = yardColor(d.n), back = -YARD.deep / 2;
      flat("#6a6874", d, 0, 0, YARD.deep + 1.5, YARD.wide, 0.075); flat("#5d5b68", d, back + 6, -15.5, 12, 30, 0.082);
      for (const k of d.docks) {
        const v = -25 + k.n * 9.5, at = (u: number, side: number) => C.out(d, u, v + side);
        // Four lines, a fat stop line, and a gate that lights up
        for (const s of [-2.35, 2.35]) flat("#ffd23f", d, back + 7.2, v + s, 14.4, 0.24, 0.1);
        flat(own, d, back + 0.9, v, 1.2, 4.4, 0.1); for (let i = 0; i < 3; i++) flat("#ffffff", d, back + 5 + i * 3.6, v, 1.6, 0.18, 0.1);
        const g = at(back - 0.2, 0); m.box("#3a3744", g.x, d.h + 2.5, g.y, 0.5, 4.6, 4.6, 0.1, [0, -d.a, 0]); m.box("#d9dde6", g.x + Math.cos(d.a) * 0.12, d.h + 2.3, g.y + Math.sin(d.a) * 0.12, 0.4, 3.9, 3.6, 0.05, [0, -d.a, 0]);
        for (const s of [-1.5, 1.5]) { const b = at(back + 0.35, s); m.box("#23202b", b.x, d.h + 1.05, b.y, 0.5, 0.7, 0.45, 0.1, [0, -d.a, 0]); }
        const l = at(back + 0.1, 0); glow.box(own, l.x, d.h + 5, l.y, 0.3, 0.3, 3.6, 0.08, [0, -d.a, 0]);
      }
      for (const k of d.stands) { const v = 10.5 + k.n * 8.5; for (const s of [-1.9, 1.9]) flat("#d9d4c6", d, back + 13, v + s, 12, 0.14, 0.1); }
      const s = C.out(d, back - 0.1, 0), g = new THREE.PlaneGeometry(26, 3.25), uv = g.getAttribute("uv");
      for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - (d.n + 1 - uv.getY(i)) / rows);
      g.rotateY(Math.PI / 2); g.applyMatrix4(new THREE.Matrix4().makeRotationY(-d.a).setPosition(s.x + Math.cos(d.a) * 0.5, d.h + 7.6, s.y + Math.sin(d.a) * 0.5));
      signs.push(g);
      ctx.fillStyle = own; ctx.fillRect(0, d.n * 128, 1024, 128); ctx.fillStyle = "#17142a"; ctx.fillRect(8, d.n * 128 + 8, 1008, 112);
      ctx.fillStyle = "#fff"; ctx.font = "900 84px system-ui, sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(d.name.toUpperCase(), 512, d.n * 128 + 68, 960);
      for (let v = -24; v <= 24; v += 16) { const p = C.out(d, back + 0.8, v); this.lamps.add({ x: p.x, y: d.h + 7.4, z: p.y, color: "#ffd9a0", size: 1.6, pool: 13, floor: d.h + 0.1, power: 0.9 }); }
    }
    if (C.depots.length) {
      this.put(m.make(), paint({ roughness: 0.85 }), false); this.put(glow.make(), glowing(1.6), false);
      const map = new THREE.CanvasTexture(names); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
      const look = new THREE.MeshBasicMaterial({ map }); this.gone.push(map, look);
      for (const g of signs) this.put(g, look, false);
    }
  }

  private houses(C: Country): void {
    const m = new Mold(), glow = new Mold(), WALLS = ["#e8d3b0", "#d99f7c", "#cf8272", "#a9bcc9", "#efe3cf", "#c9b06d"], ROOFS = ["#8c4238", "#6b4a5e", "#4d5a73", "#94573a"];
    for (const b of C.boxes) {
      const t: [number, number, number] = [0, -b.a, 0], c = Math.cos(b.a), s = Math.sin(b.a), r = (n: number) => ((b.seed * (n * 2 + 1) * 7919) % 997) / 997, at = (u: number, v: number) => [b.x + c * u - s * v, b.y + s * u + c * v] as const;
      if (b.kind === "shed") { m.box("#7c5560", b.x, b.h + b.tall / 2 - 1, b.y, b.hx * 2, b.tall + 2, b.hy * 2, 0.2, t); m.box("#54394a", b.x, b.h + b.tall + 0.35, b.y, b.hx * 2 + 1, 0.7, b.hy * 2 + 1, 0.2, t); continue; }
      m.box(WALLS[Math.floor(r(1) * WALLS.length)], b.x, b.h + b.tall / 2 - 1, b.y, b.hx * 2, b.tall + 2, b.hy * 2, 0.15, t);
      const roof = new THREE.CylinderGeometry(1, 1, 1, 3, 1).rotateZ(Math.PI / 2).rotateX(Math.PI / 6 * 0), high = b.hy * 0.85, shape = new THREE.Shape([new THREE.Vector2(-b.hy - 0.6, 0), new THREE.Vector2(b.hy + 0.6, 0), new THREE.Vector2(0, high)]);
      roof.dispose();
      m.add(new THREE.ExtrudeGeometry(shape, { depth: b.hx * 2 + 0.9, bevelEnabled: false }).translate(0, 0, -b.hx - 0.45).rotateY(Math.PI / 2), ROOFS[Math.floor(r(2) * ROOFS.length)], [b.x, b.h + b.tall, b.y], t);
      const [px, py] = at(b.hx * 0.5, b.hy * 0.4); m.box("#7a4a40", px, b.h + b.tall + high * 0.75, py, 0.9, 1.8, 0.9, 0.08, t);
      for (let f = 1.7; f < b.tall - 0.6; f += 2.6) for (const side of [1, -1]) for (const v of [-0.5, 0.5]) { const [x, y] = at(side * (b.hx + 0.02), v * b.hy); (r(f * 3 + v + side) > 0.4 ? glow : m).box(r(f + v) > 0.4 ? "#ffcf7a" : "#4a5468", x, b.h + f, y, 0.12, 1.25, 1.1, 0.03, t); }
      const [dx, dy] = at(b.hx + 0.03, 0); m.box("#5e3a30", dx, b.h + 1.1, dy, 0.14, 2.2, 1.1, 0.03, t);
    }
    if (C.boxes.length) this.put(m.make(), paint({ roughness: 0.85 }), true);
    if (C.boxes.some((b) => b.kind === "house")) this.night.push(this.put(glow.make(), glowing(1.3), false));
  }

  private trees(C: Country, level: LevelDef): void {
    const pine = new Mold(), round = new Mold(), leaf = "#ffffff";
    pine.tube("#8a5a3a", 0, 0.9, 0, 0.28, 1.8, "y", 6); for (const [y, r, h] of [[2.3, 1.9, 2.4], [3.9, 1.5, 2.2], [5.4, 1, 2]]) pine.tube(leaf, 0, y, 0, r, h, "y", 8, 0.05);
    round.tube("#8a5a3a", 0, 1.1, 0, 0.3, 2.2, "y", 6); for (const [x, y, z, r] of [[0, 3.3, 0, 1.6], [0.9, 2.8, 0.5, 1.1], [-0.8, 3, -0.6, 1.2], [0.1, 4.3, -0.2, 1.1]]) round.add(new THREE.IcosahedronGeometry(r, 1), leaf, [x, y, z]);
    const shapes = { pine: pine.make(), round: round.make() }, c = new THREE.Color(), o = new THREE.Object3D(), base = new THREE.Color(level.treeColor), side = 240;
    for (const kind of ["pine", "round"] as const) {
      const groups = new Map<number, typeof C.trees>();
      for (const t of C.trees) if (t.kind === kind) { const k = Math.floor(t.y / side) * 64 + Math.floor(t.x / side); groups.set(k, [...(groups.get(k) ?? []), t]); }
      for (const list of groups.values()) {
        const m = new THREE.InstancedMesh(shapes[kind], paint({ roughness: 0.9 }), list.length);
        list.forEach((t, i) => { o.position.set(t.x, t.h - 0.2, t.y); o.rotation.y = t.x * 7; o.scale.setScalar(t.size); o.updateMatrix(); m.setMatrixAt(i, o.matrix); const k = Math.sin(t.x * 12.9 + t.y * 78.2); m.setColorAt(i, c.copy(base).offsetHSL(k * 0.03 - (kind === "round" ? 0.03 : -0.02), 0.04, k * 0.05 + (kind === "round" ? 0.05 : 0))); });
        m.castShadow = true; m.receiveShadow = !few; m.computeBoundingSphere(); this.obj.add(m); this.gone.push(m);
      }
    }
    this.gone.push(...Object.values(shapes));
  }

  /** Lamps along the big road and in the towns. */
  private lights(C: Country): void {
    const posts = new Mold();
    let some = 0;
    const put = (x: number, y: number, h: number, dx: number, dy: number) => { if (some > 190) return; some++; posts.tube("#3a3648", x, h + 3.2, y, 0.13, 6.8, "y", 6); posts.box("#3a3648", x + dx * 0.9, h + 6.5, y + dy * 0.9, 1.9, 0.16, 0.22, 0.04, [0, -Math.atan2(dy, dx), 0]); this.lamps.add({ x: x + dx * 1.7, y: h + 6.3, z: y + dy * 1.7, color: "#ffc98a", size: 1.5, pool: 10, floor: h + 0.12, power: 0.8 }); };
    for (const r of C.roads) {
      if (r.kind === "dirt") continue;
      for (let s = 20, n = 0; s < r.len - 10; s += r.kind === "main" ? 44 : 30, n++) {
        const p = C.at(r, s), o = (n % 2 ? 1 : -1) * (r.half + 1.5), x = p.x - p.dy * o, y = p.y + p.dx * o, g = C.ground(x, y);
        if (g.depot >= 0 || g.off < 0.6 || p.bridge || p.ford) continue;
        if (r.kind !== "main" && !C.boxes.some((b) => b.kind === "house" && Math.hypot(b.x - x, b.y - y) < 32)) continue;
        put(x, y, p.h - 0.3, p.dy * Math.sign(o), -p.dx * Math.sign(o));
      }
    }
    if (some) this.put(posts.make(), paint({ roughness: 0.6 }), false);
  }
  dispose(): void { this.obj.removeFromParent(); this.lamps.dispose(); for (const g of this.gone) g.dispose(); }
}
