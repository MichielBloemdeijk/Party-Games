import * as THREE from "three";
import { clock } from "../../../core/client/shade.ts";
import { software } from "../../../core/client/device.ts";
import { YARD, type Country } from "../country.ts";
import { ADS_MANY, type Atlas, Kit, type SignRow } from "./kit.ts";
import type { Mover } from "./town.ts";

/** Something that moves by itself. `see` is where you are, for whoever wants to look at you. */
interface Alive { obj: THREE.Object3D; step(t: number, see: { x: number; y: number }, night: number, dt: number): void }
export interface LampSpot { x: number; h: number; y: number; color: string; size: number; pool: number; floor: number; power: number }

/** What the signs before a crossing say: for every way in, where the other ways go. */
export function signsOf(C: Country, color: (n: number) => string): { x: number; y: number; h: number; a: number; big: boolean; rows: SignRow[] }[] {
  const out: ReturnType<typeof signsOf> = [];
  for (const [id, n] of C.nodes.entries()) {
    if (n.out.length < 3) continue;
    for (const e of n.out) {
      const r = C.roads[e.road], way = Math.sign(e.s1 - e.s0) || 1, long = Math.abs(e.s1 - e.s0), o = r.half + (r.kind === "main" ? 2.4 : 2.9);
      let far = Math.min(long * 0.5, r.kind === "main" ? 48 : 36);
      // Not where trucks cut the corner into a yard.
      const tight = (s: number) => { const q = C.at(r, e.s0 + way * s), x = q.x + q.dy * way * o, y = q.y - q.dx * way * o; return C.depots.some((d) => { const c = Math.cos(d.a), n = Math.sin(d.a), dx = x - d.x, dy = y - d.y; return Math.abs(dx * c + dy * n) < YARD.deep / 2 + 7 && Math.abs(dy * c - dx * n) < YARD.wide / 2 + 20; }); };
      while (tight(far) && far < long - 12) far += 4;
      const q = C.at(r, e.s0 + way * far), dx = -q.dx * way, dy = -q.dy * way, p = C.at(r, e.s0 + way * 10), px = -p.dx * way, py = -p.dy * way, rows: (SignRow & { left: number })[] = [];
      for (const d of C.depots) {
        if (d.node === id) { rows.push({ name: d.name, color: color(d.n), turn: Math.atan2(px * (d.y - n.y) - py * (d.x - n.x), px * (d.x - n.x) + py * (d.y - n.y)), left: 0 }); continue; }
        const g = C.guide(p.x, p.y, Math.atan2(py, px), d.n, 34, 0), turn = Math.atan2(px * g.dy - py * g.dx, px * g.dx + py * g.dy);
        if (px * (g.x - p.x) + py * (g.y - p.y) < 0 && Math.abs(turn) > 2.4) continue;
        rows.push({ name: d.name, color: color(d.n), turn, left: g.left });
      }
      rows.sort((a, b) => a.left - b.left);
      if (!rows.length || q.bridge || q.ford) continue;
      const big = r.kind === "main", x = q.x - dy * o, y = q.y + dx * o;
      if (C.ground(x, y).depot >= 0 || C.ground(x, y).off < 1) continue;
      out.push({ x, y, h: C.height(x, y), a: Math.atan2(-dy, -dx), big, rows: rows.slice(0, 3).sort((a, b) => a.turn - b.turn) });
    }
  }
  return out;
}

/** Windmills, a lighthouse, a big wheel, signs, billboards, wires, boats and balloons: things to steer by and to laugh about. */
export class Landmarks {
  readonly obj = new THREE.Group(); readonly lamps: LampSpot[] = [];
  private alive: Alive[] = []; private gone: { dispose(): void }[] = []; private beam: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial> | null = null;
  constructor(private C: Country, private atlas: Atlas, k: Kit, moves: Mover[], signs: ReturnType<typeof signsOf>, clear: (x: number, y: number, gap: number) => boolean) {
    this.things(k); this.movers(moves); this.streets(k); this.boards(k, signs, clear); this.wires(k, clear); this.afloat(k);
  }
  /** A shape of its own that moves. */
  private part(draw: (k: Kit) => void, x: number, h: number, y: number, a: number, shadow = false): THREE.Group {
    const k = new Kit(this.atlas, 1e6), g = new THREE.Group(); draw(k); for (const s of k.make()) { const m = new THREE.Mesh(s, this.atlas.look); m.castShadow = shadow; g.add(m); this.gone.push(s); }
    g.position.set(x, h, y); g.rotation.y = -a; this.obj.add(g);
    return g;
  }
  private things(k: Kit): void {
    for (const t of this.C.things) {
      k.go(t.x, t.h, t.y, t.a);
      if (t.what === "windmill") {
        k.tube("#fff0d8", 0, 6, 0, 3.6, 14, { top: 2.2, sides: 8, cell: "stone" }); k.tube("#c9573f", 0, 14.4, 0, 2.7, 3, { top: 0.4, sides: 8 }); k.box("#7a4a3a", 3.4, 1.4, 0, 0.5, 2.8, 1.6); for (const y of [5, 9]) k.box("#ffffff", 3.05 - y * 0.075, y, 0, 0.4, 1.3, 1.1, { cell: "warm" }); k.tube("#a86a44", 0, 4.4, 0, 4.4, 0.4, { sides: 10 });
        const w = this.part((q) => { q.tube("#7a4a3a", 0, 0, 0, 0.5, 1.4, { way: "x", sides: 6 }); for (let i = 0; i < 4; i++) { const a = (i * Math.PI) / 2, c = Math.cos(a), s = Math.sin(a), p = (r: number, o: number): [number, number, number] => [0.5, c * r - s * o, s * r + c * o]; for (const f of [0, 1]) { const v = [p(1.4, -0.16), p(9.6, -0.16), p(9.6, 0.16), p(1.4, 0.16)], z = [p(2.2, 0.2), p(9.4, 0.2), p(9.4, 2), p(2.2, 2)]; if (f) { v.reverse(); z.reverse(); } q.quad(v, "#7a4a3a"); q.quad(z, "#fff6e6", "awning"); } } }, t.x + Math.cos(t.a) * 3.1, t.h + 13.6, t.y + Math.sin(t.a) * 3.1, t.a, true), turn = new THREE.Group();
        turn.add(...w.children.slice()); w.add(turn); this.alive.push({ obj: w, step: (time) => { turn.rotation.x = time * 0.55 + t.x; } });
      } else if (t.what === "lighthouse") {
        for (let i = 0; i < 5; i++) k.tube(i % 2 ? "#ffffff" : "#e2473c", 0, 2.2 + i * 4.4, 0, 3 - i * 0.28, 4.4, { top: 2.72 - i * 0.28, sides: 12 }); k.tube("#3a3648", 0, 22.3, 0, 2.5, 0.5, { sides: 12 }); k.tube("#ffffff", 0, 23.7, 0, 1.2, 2.4, { sides: 8, cell: "white" }); k.add(new THREE.ConeGeometry(1.9, 1.8, 10), "#e2473c", [0, 25.8, 0]); k.box("#ffffff", 3.6, 1.8, 3.4, 5, 3.6, 5, { cell: "plaster-lit" }); k.add(new THREE.ConeGeometry(4.2, 2.4, 4), "#e2473c", [3.6, 4.7, 3.4], [0, Math.PI / 4, 0]);
        const n = 14, at: number[] = [], rgb: number[] = []; for (let i = 0; i < n; i++) { const a = (i / n) * 6.2832, b = ((i + 1) / n) * 6.2832; const rings = [[0.6, 0, 1], [2, 26, 0.42], [4.8, 70, 0.12], [9, 135, 0]]; for (let q = 0; q < 3; q++) { const [r, x, c] = rings[q], [r2, x2, c2] = rings[q + 1]; for (const [R, u, X, K] of [[r, a, x, c], [r2, a, x2, c2], [r2, b, x2, c2], [r, a, x, c], [r2, b, x2, c2], [r, b, x, c]]) { at.push(X, Math.sin(u) * R, Math.cos(u) * R); rgb.push(K, K * 0.9, K * 0.65); } } }
        const g = new THREE.BufferGeometry(), m = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }); g.setAttribute("position", new THREE.Float32BufferAttribute(at, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(rgb, 3));
        const b = (this.beam = new THREE.Mesh(g, m)); b.position.set(t.x, t.h + 23.7, t.y); b.renderOrder = 5; this.obj.add(b); this.gone.push(g, m); this.alive.push({ obj: b, step: (time, _see, night) => { b.rotation.y = time * 0.7; m.opacity = (software ? 0.22 : 0.34) * night; b.visible = night > 0.05; } });
      } else if (t.what === "church") {
        k.box("#fff0dc", -1.5, 3.4, 0, 12, 7.4, 8.4, { cell: "plaster-lit", foot: 0.2 }); for (const s of [1, -1]) { k.quad(s > 0 ? [[-8, 7, 4.8], [4.8, 7, 4.8], [4.8, 12, 0], [-8, 12, 0]] : [[4.8, 7, -4.8], [-8, 7, -4.8], [-8, 12, 0], [4.8, 12, 0]], "#5a78a6", "tiles", 0, undefined, [4, 2]); k.tri(s > 0 ? [4.5, 7, 4.2] : [-7.5, 7, -4.2], s > 0 ? [4.5, 7, -4.2] : [-7.5, 7, 4.2], [s > 0 ? 4.5 : -7.5, 11.8, 0], "#fff0dc"); }
        k.box("#fff0dc", 6, 7.5, 0, 4, 16, 4, { cell: "plaster-blank", times: [1, 3], foot: 0.2 }); k.add(new THREE.ConeGeometry(3.2, 9, 4), "#5a78a6", [6, 20, 0], [0, Math.PI / 4, 0], [1, 1, 1], "tiles"); k.box("#ffffff", 8.02, 13, 0, 0.1, 1.9, 1.9, { cell: "warm" }); k.box("#6c3b34", 8.05, 1.6, 0, 0.2, 3.4, 2); k.ball("#ffd23f", 6, 24.9, 0, 0.5); for (const z of [-2.5, 0, 2.5]) for (const s of [1, -1]) k.box("#ffffff", -1.5 + z * 1.4, 4, s * 4.24, 0.9, 3, 0.1, { cell: ["blue", "amber", "pink"][(z / 2.5) + 1] });
      } else if (t.what === "tower") { for (const [x, z] of [[2.4, 2.4], [2.4, -2.4], [-2.4, 2.4], [-2.4, -2.4]]) k.box("#8d7a72", x, 4.6, z, 0.5, 11.4, 0.5); k.tube("#e88a6a", 0, 13, 0, 4, 5.4, { sides: 12 }); k.tube("#fff0d8", 0, 13, 0, 4.06, 1.6, { sides: 12, open: true }); k.add(new THREE.ConeGeometry(4.6, 2.6, 12), "#6f8f62", [0, 17, 0]); k.box("#8d7a72", 0, 5, 0, 5, 0.3, 0.3); k.box("#8d7a72", 0, 5, 0, 0.3, 0.3, 5); k.box("#ffffff", 0, 18.5, 0, 0.5, 0.5, 0.5, { cell: "red" }); }
      else if (t.what === "mast") { for (let i = 0; i < 6; i++) k.box(i % 2 ? "#ffffff" : "#e2473c", 0, 2.5 + i * 5, 0, 1.5 - i * 0.2, 5, 1.5 - i * 0.2); for (const y of [14, 21]) k.tube("#f4f1ea", 0.9, y, 0, 1.3, 0.5, { way: "x", sides: 10 }); k.box("#ffffff", 0, 30.4, 0, 0.7, 0.7, 0.7, { cell: "red" }); k.box("#8d8494", 2.6, 1.3, 1, 3, 2.8, 3); }
      else if (t.what === "silo") { for (const z of [-3.2, 3.2]) { k.tube("#e6e3ea", 0, 5.4, z, 3, 12.8, { sides: 12, cell: "corrugated", open: true }); k.ball("#c8ccd8", 0, 11.8, z, 3, [1, 0.6, 1], 10); } k.box("#e2473c", 0, 14.4, 0, 1.2, 0.5, 8); }
      else if (t.what === "barn") { k.box("#c9483c", 0, 3, 0, 11.6, 7, 17.6, { cell: "planks-blank", times: [2, 2], foot: 0.2 }); for (const s of [1, -1]) { k.quad(s > 0 ? [[6.4, 6.2, 9.4], [6.4, 6.2, -9.4], [3.6, 9.6, -9.4], [3.6, 9.6, 9.4]] : [[-6.4, 6.2, -9.4], [-6.4, 6.2, 9.4], [-3.6, 9.6, 9.4], [-3.6, 9.6, -9.4]], "#7f6a74", "tiles", 0, undefined, [6, 1]); k.quad(s > 0 ? [[3.6, 9.6, 9.4], [3.6, 9.6, -9.4], [0, 11.2, -9.4], [0, 11.2, 9.4]] : [[-3.6, 9.6, -9.4], [-3.6, 9.6, 9.4], [0, 11.2, 9.4], [0, 11.2, -9.4]], "#7f6a74", "tiles", 0, undefined, [6, 1]); k.quad([[-5.8 * s, 6.2, s * 8.8], [5.8 * s, 6.2, s * 8.8], [3.4 * s, 9.5, s * 8.8], [-3.4 * s, 9.5, s * 8.8]], "#c9483c"); k.tri([-3.4 * s, 9.5, s * 8.8], [3.4 * s, 9.5, s * 8.8], [0, 11, s * 8.8], "#c9483c"); } k.box("#fff6e6", 5.86, 2.6, 0, 0.12, 5, 5.4); k.box("#8a5a3a", 5.94, 2.5, 0, 0.12, 4.6, 5); k.box("#fff6e6", 6, 2.5, 0, 0.12, 0.3, 6.4, { turn: [0.75, 0, 0] }); k.box("#fff6e6", 6, 2.5, 0, 0.12, 0.3, 6.4, { turn: [-0.75, 0, 0] }); }
      else if (t.what === "wheel") {
        for (const z of [-2.6, 2.6]) for (const s of [1, -1]) k.box("#ffffff", s * 3.1, 7, z, 0.6, 15.4, 0.6, { turn: [0, 0, s * 0.42] }); k.box("#e2473c", 0, 0.4, 0, 11, 1.4, 8);
        const N = 12, w = this.part((q) => { q.tube("#ffd23f", 0, 0, 0, 1, 5.6, { way: "z", sides: 8 }); for (let i = 0; i < N; i++) { const a = (i / N) * 6.2832, b = ((i + 1) / N) * 6.2832; for (const z of [-1.5, 1.5]) { const p = (u: number, r: number): [number, number, number] => [Math.cos(u) * r, Math.sin(u) * r, z]; for (const f of [0, 1]) { const v = [p(a, 11.2), p(b, 11.2), p(b, 11.7), p(a, 11.7)], u = [[p(a, 0.6)[0] - Math.sin(a) * 0.12, p(a, 0.6)[1] + Math.cos(a) * 0.12, z], [p(a, 0.6)[0] + Math.sin(a) * 0.12, p(a, 0.6)[1] - Math.cos(a) * 0.12, z], p(a, 11.4), p(a, 11.4)] as [number, number, number][]; if (f) { v.reverse(); u.reverse(); } q.quad(v, "#ff7fb0"); q.quad(u, "#fff6e6"); } q.box("#ffffff", Math.cos(a) * 11.9, Math.sin(a) * 11.9, z, 0.45, 0.45, 0.45, { cell: ["yellow", "pink", "blue", "white"][i % 4], open: true }); q.box("#ffffff", Math.cos(a) * 6, Math.sin(a) * 6, z, 0.3, 0.3, 0.3, { cell: "warm", open: true }); } } }, t.x, t.h + 14, t.y, t.a), turn = new THREE.Group(), g = new Kit(this.atlas, 1e6);
        turn.add(...w.children.slice()); w.add(turn); g.box("#ffffff", 0, -1.6, 0, 1.9, 1.5, 2.2, { cell: "glass" }); g.box("#ffffff", 0, -0.7, 0, 2.2, 0.24, 2.5); g.box("#ffffff", 0, -2.4, 0, 2, 0.4, 2.3);
        const shape = g.make()[0], cars = new THREE.InstancedMesh(shape, this.atlas.look, N), M = new THREE.Matrix4(), col = new THREE.Color(); for (let i = 0; i < N; i++) cars.setColorAt(i, col.set(["#ff8a7a", "#ffe08a", "#9fe0c0", "#9fc8ff"][i % 4])); cars.frustumCulled = false; w.add(cars); this.gone.push(shape, cars);
        this.alive.push({ obj: w, step: (time) => { const a = time * 0.12; turn.rotation.z = a; for (let i = 0; i < N; i++) cars.setMatrixAt(i, M.makeTranslation(Math.cos(a + (i / N) * 6.2832) * 11.4, Math.sin(a + (i / N) * 6.2832) * 11.4, 0)); cars.instanceMatrix.needsUpdate = true; } });
      }
    }
  }
  /** On the roof of a yard. */
  private movers(moves: Mover[]): void {
    for (const m of moves) {
      if (m.what === "pudding") {
        const g = this.part((k) => { k.tube("#fff6e6", 0, 0.25, 0, 5.6, 0.5, { sides: 18 }); k.tube("#f6c765", 0, 3.4, 0, 4.7, 6, { top: 3.3, sides: 18, open: true }); k.tube("#9a4a2c", 0, 6.5, 0, 3.75, 0.9, { top: 3.4, sides: 18 }); for (let i = 0; i < 9; i++) { const a = (i / 9) * 6.28; k.ball("#9a4a2c", Math.cos(a) * 3.6, 5.6 - (i % 3) * 0.6, Math.sin(a) * 3.6, 0.62, [1, 1.7, 1], 6); } k.ball("#e2304a", 0, 7.8, 0, 1.1, [1, 1, 1], 9); k.tube("#5a8a44", 0.3, 9.2, 0, 0.1, 1.4, { sides: 4 }); for (const z of [-1.1, 1.1]) { k.ball("#3a2030", 4.25, 4, z, 0.42, [0.5, 1.3, 1], 7); k.ball("#ffffff", 4.42, 4.25, z + 0.12, 0.13, [1, 1, 1], 4); } k.ball("#c9423c", 4.4, 2.9, 0, 0.55, [0.4, 0.5, 1.2], 7); }, m.x, m.h, m.y, m.a, true);
        this.alive.push({ obj: g, step: (t) => { const w = Math.sin(t * 5.2) * Math.max(0.25, Math.sin(t * 0.7)) * 0.05; g.scale.set(1 + w, 1 - w * 1.3, 1 + w); g.rotation.z = Math.sin(t * 3.7) * 0.035; } });
      } else if (m.what === "pot") {
        const g = this.part((k) => { k.tube("#e2584a", 0, 3.4, 0, 4.4, 5, { top: 5, sides: 16 }); k.tube("#fff0d8", 0, 5.9, 0, 5.3, 0.5, { sides: 16 }); k.tube("#f2b04a", 0, 6.2, 0, 4.7, 0.3, { sides: 16 }); for (const s of [1, -1]) k.box("#fff0d8", 0, 4.8, s * 5.4, 2.4, 0.7, 1.6); for (const [x, z, c] of [[1.6, 1.4, "#e8743a"], [-1.5, 0.4, "#7ab04a"], [0.4, -2, "#e8743a"], [-0.6, 2.6, "#7ab04a"]] as const) k.box(c, x, 6.4, z, 1.1, 0.8, 1.1, { turn: [0.3, x, 0.2] }); k.box("#ffffff", 4.75, 3, 0, 0.1, 1.2, 4, { cell: "warm" }); k.box("#c08a5a", -2, 9, -1, 0.5, 7.5, 0.5, { turn: [0.2, 0, 0.35] }); }, m.x, m.h, m.y, m.a, true), spoon = g;
        const puffs = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshBasicMaterial({ color: "#fff2ea", transparent: true, opacity: 0.32, depthWrite: false }), 7), M = new THREE.Matrix4(); puffs.frustumCulled = false; puffs.renderOrder = 4; g.add(puffs); this.gone.push(puffs.geometry, puffs.material as THREE.Material, puffs);
        this.alive.push({ obj: g, step: (t) => { spoon.rotation.z = Math.sin(t * 9) * 0.006; for (let i = 0; i < 7; i++) { const k = (t * 0.22 + i / 7) % 1, s = (0.7 + k * 2.6) * Math.sin(k * Math.PI); puffs.setMatrixAt(i, M.makeScale(s, s, s).setPosition(Math.sin(i * 2.1 + t * 0.4) * (1 + k * 2), 7 + k * 13, Math.cos(i * 1.7) * 2 + k * 4)); } puffs.instanceMatrix.needsUpdate = true; } });
      } else {
        // Giraffes that keep an eye on you.
        const body = this.part((k) => { k.tube("#ffc95a", 0, 3.4, 0, 1, 7.4, { top: 0.7, sides: 9 }); for (let i = 0; i < 9; i++) { const a = i * 2.4; k.ball("#a8602c", Math.cos(a) * 0.72, 0.9 + i * 0.72, Math.sin(a) * 0.72, 0.42, [1, 1.2, 1], 5); } }, m.x, m.h, m.y, m.a, true), head = this.part((k) => { k.ball("#ffc95a", 0.4, 0.4, 0, 1.15, [1.25, 1, 0.9], 10); k.ball("#ffe6b0", 1.9, -0.1, 0, 0.85, [1.2, 0.8, 0.95], 9); for (const z of [-0.8, 0.8]) { k.ball("#ffffff", 1, 1, z, 0.42, [1, 1.1, 0.7], 7); k.ball("#241c28", 1.24, 1.05, z * 1.12, 0.22, [1, 1.2, 0.7], 6); k.box("#ffc95a", -0.3, 1, z * 1.7, 0.3, 0.6, 1.1); k.tube("#a8602c", 0, 1.8, z * 0.5, 0.13, 1, { sides: 5 }); k.ball("#6a3a20", 0, 2.4, z * 0.5, 0.26, [1, 1, 1], 6); k.ball("#8a5030", 2.7, 0.1, z * 0.4, 0.11, [1, 1, 1], 4); } }, m.x, m.h + 7.4, m.y, m.a, true);
        let look = m.a; this.alive.push({ obj: head, step: (t, see, _n, dt) => { const far = Math.hypot(see.x - m.x, see.y - m.y), want = far < 150 ? Math.atan2(see.y - m.y, see.x - m.x) : m.a + Math.sin(t * 0.4 + m.x) * 0.8; look += Math.atan2(Math.sin(want - look), Math.cos(want - look)) * Math.min(1, dt * 3); head.rotation.set(0, -look, far < 150 ? -Math.min(0.5, 8 / Math.max(8, far)) : Math.sin(t) * 0.08, "YXZ"); void body; } });
      }
    }
  }
  /** Lamps in the towns, along the big road and in the yards. */
  private streets(k: Kit): void {
    const C = this.C, post = (x: number, y: number, h: number, dx: number, dy: number, tall: number, color: string, pool: number) => { k.go(x, h, y, Math.atan2(dy, dx)); k.box("#4a4458", 0, tall / 2, 0, 0.2, tall, 0.2, { open: true }); k.box("#4a4458", 0.8, tall, 0, 1.8, 0.14, 0.18); k.box("#ffffff", 1.5, tall - 0.12, 0, 0.8, 0.14, 0.4, { cell: "warm" }); this.lamps.push({ x: x + dx * 1.5, h: h + tall - 0.25, y: y + dy * 1.5, color, size: 1.7, pool, floor: h + 0.2, power: 0.8 }); };
    for (const r of C.roads) {
      if (r.kind === "dirt") continue;
      for (let s = 16, n = 0; s < r.len - 10; s += r.kind === "main" ? 38 : 26, n++) {
        const p = C.at(r, s), o = (n % 2 ? 1 : -1) * (r.half + 1.5), x = p.x - p.dy * o, y = p.y + p.dx * o, g = C.ground(x, y);
        if (g.depot >= 0 || g.off < 0.9 || p.bridge || p.ford || this.lamps.length > 190 || (r.kind !== "main" && !C.boxesAt(x, y).some((b) => b.kind === "house") && !C.boxes.some((b) => b.kind === "house" && Math.hypot(b.x - x, b.y - y) < 26))) continue;
        post(x, y, C.height(x, y) - 0.1, p.dy * Math.sign(o), -p.dx * Math.sign(o), 6.4, "#ffc98a", 11);
      }
    }
    for (const d of C.depots) for (const [v, pool] of [[-20.2, 14], [-1, 12], [18, 16]]) { const p = C.out(d, -YARD.deep / 2 + 1.2, v); this.lamps.push({ x: p.x, y: p.y, h: d.h + 6.2, color: "#ffe0b0", size: 1.9, pool, floor: d.h + 0.14, power: 0.85 }); }
    for (const d of C.depots) for (const v of [-YARD.wide / 2 - 1.2, YARD.wide / 2 + 1.2]) { const p = C.out(d, 4, v), s = -Math.sign(v); post(p.x, p.y, C.height(p.x, p.y) - 0.1, -Math.sin(d.a) * s, Math.cos(d.a) * s, 8.4, "#ffe0b0", 17); }
  }
  private boards(k: Kit, signs: ReturnType<typeof signsOf>, clear: (x: number, y: number, gap: number) => boolean): void {
    signs.forEach((s, i) => {
      if (!this.atlas.has(`sign${i}`)) return;
      const w = s.big ? 7.6 : 5, h = w / 2, up = s.big ? 5.2 : 2.6;
      k.go(s.x, s.h, s.y, s.a);
      if (s.big) { k.box("#8d8a98", -0.2, up / 2, w / 2 - 6.6 + 6.4, 0.4, up + h, 0.4); k.box("#8d8a98", -0.2, up / 2 + 1, 0.4, 0.4, up + 2, 0.4); } else for (const z of [-w * 0.3, w * 0.3]) k.box("#8d8a98", -0.12, up / 2, z, 0.16, up + 0.6, 0.16);
      // On the big road it hangs above your lane.
      const z = s.big ? 3.2 : 0; if (s.big) { k.box("#8d8a98", -0.2, up + h * 0.5, z - 1, 0.3, 0.3, w + 2); }
      k.box("#7c7a86", -0.02, up + h / 2, z, 0.1, h + 0.14, w + 0.14); k.quad([[0.05, up, z + w / 2], [0.05, up, z - w / 2], [0.05, up + h, z - w / 2], [0.05, up + h, z + w / 2]], "#ffffff", `sign${i}`); k.quad([[-0.09, up, z - w / 2], [-0.09, up, z + w / 2], [-0.09, up + h, z + w / 2], [-0.09, up + h, z - w / 2]], "#ffffff", "back");
    });
    // Billboards where nothing else is.
    let n = 0;
    for (const r of this.C.roads) {
      if (r.kind === "dirt") continue;
      for (let s = 60; s < r.len - 60; s += 20) {
        const way = n % 2 ? -1 : 1, q = this.C.at(r, s), o = way * (r.half + 11), x = q.x - q.dy * o, y = q.y + q.dx * o;
        if (!clear(x, y, 8) || q.bridge) continue;
        k.go(x, this.C.land(x, y), y, Math.atan2(-q.dy * way, -q.dx * way) + way * 0.28 * way); for (const z of [-3.2, 3.2]) k.box("#6a5048", -0.3, 2.2, z, 0.4, 6.4, 0.4); k.box("#5a4a52", -0.1, 5.8, 0, 0.3, 5, 9.8); k.quad([[0.08, 3.4, 4.8], [0.08, 3.4, -4.8], [0.08, 8.2, -4.8], [0.08, 8.2, 4.8]], "#ffffff", `ad${n % ADS_MANY}`); k.quad([[-0.28, 3.4, -4.8], [-0.28, 3.4, 4.8], [-0.28, 8.2, 4.8], [-0.28, 8.2, -4.8]], "#ffffff", `ad${(n + 3) % ADS_MANY}`); for (const z of [-3, 0, 3]) k.box("#ffffff", 0.9, 8.6, z, 0.4, 0.2, 0.7, { cell: "warm" });
        n++; s += 130;
      }
    }
  }
  /** Poles with wires next to the long road. They make you feel how fast you go. */
  private wires(k: Kit, clear: (x: number, y: number, gap: number) => boolean): void {
    for (const r of this.C.roads) {
      if (r.kind !== "road" || r.len < 300) continue;
      let last: { x: number; h: number; y: number } | null = null;
      for (let s = 12; s < r.len - 12; s += 31) {
        const q = this.C.at(r, s), o = -(r.half + 7.4), x = q.x - q.dy * o, y = q.y + q.dx * o, h = this.C.land(x, y);
        if (!clear(x, y, 5) || q.bridge) { last = null; continue; }
        k.go(x, h, y, Math.atan2(q.dy, q.dx)); k.tube("#8a6248", 0, 3.7, 0, 0.17, 8, { sides: 5, open: true }); k.box("#8a6248", 0, 7.1, 0, 0.16, 0.18, 2.4); for (const z of [-1, 1]) k.box("#cfe0e8", 0, 7.3, z, 0.14, 0.26, 0.14);
        if (last) for (const z of [-1, 1]) for (let i = 0; i < 4; i++) { const p = (f: number, up: number): [number, number, number] => [last!.x + (x - last!.x) * f - q.dy * z - x, last!.h + (h - last!.h) * f + 7.4 - Math.sin(f * Math.PI) * 1.1 + up - h, last!.y + (y - last!.y) * f + q.dx * z - y], a = p(i / 4, 0), b = p((i + 1) / 4, 0), c = p((i + 1) / 4, 0.07), d = p(i / 4, 0.07); k.go(x, h, y); k.quad([a, b, c, d], "#3e3444"); k.quad([b, a, d, c], "#3e3444"); }
        last = { x, h, y };
      }
    }
  }
  /** Boats on the water and balloons above it all. */
  private afloat(k: Kit): void {
    const C = this.C; void k;
    const big = this.part((q) => { q.box("#2f4a70", 0, 1.4, 0, 46, 5, 10); q.box("#c9423c", 0, -0.9, 0, 45, 1, 9.6); q.add(new THREE.CylinderGeometry(5, 5, 5, 3), "#2f4a70", [24.4, 1.4, 0], [0, Math.PI / 2, 0]); q.box("#fff6e6", -17, 7, 0, 8, 7, 8.6, { cell: "plaster-lit", times: [1, 2] }); q.box("#e2473c", -18, 12.4, 0, 3, 4, 3); for (let i = 0; i < 5; i++) for (let j = 0; j < 2; j++) for (let l = 0; l < 1 + ((i + j) % 3); l++) q.box(["#ffb02e", "#4ea3ff", "#ff6fa3", "#7bd957", "#fff0d8"][(i + j * 2 + l) % 5], -8 + i * 6.4, 5.2 + l * 2.6, j ? 2.4 : -2.4, 6, 2.6, 4.2, { cell: "corrugated" }); q.box("#ffffff", -17, 15.4, 0, 0.5, 0.5, 0.5, { cell: "red" }); }, 196, -0.4, C.d - 2, -0.05);
    this.alive.push({ obj: big, step: (t) => { big.position.y = -0.4 + Math.sin(t * 0.6) * 0.14; big.rotation.x = Math.sin(t * 0.45) * 0.012; } });
    for (const [x, y, c, a] of [[330, C.d - 22, "#e2473c", 0.6], [575, C.d - 14, "#ffd23f", 2.4], [752, C.d - 26, "#7bd957", 1.2], [500, 236, "#4ea3ff", 1.4]] as const) { if (C.land(x, y) > -1) continue; const b = this.part((q) => { q.box(c, 0, 0.5, 0, 5, 1.3, 2); q.add(new THREE.CylinderGeometry(1, 1, 1.3, 3), c, [2.9, 0.5, 0], [0, Math.PI / 2, 0]); q.box("#fff6e6", -0.6, 1.2, 0, 4, 0.2, 1.6); q.tube("#7a4a3a", 0.4, 4, 0, 0.1, 6, { sides: 5 }); for (const f of [0, 1]) { const v: [number, number, number][] = [[-1.9, 1.7, 0], [0.3, 1.7, 0], [0.3, 6.8, 0]]; if (f) v.reverse(); q.tri(v[0], v[1], v[2], "#fffaf0"); } q.box("#ffffff", 0.4, 7.1, 0, 0.25, 0.25, 0.25, { cell: "warm" }); }, x, -0.4, y, a); this.alive.push({ obj: b, step: (t) => { b.position.y = -0.4 + Math.sin(t * 1.1 + x) * 0.18; b.rotation.x = Math.sin(t * 0.9 + x) * 0.07; b.rotation.y = -a + Math.sin(t * 0.12 + x) * 0.4; } }); }
    for (const [x, y, h, c, e] of [[180, 330, 62, "#ff8a5a", "#fff0d8"], [560, 180, 78, "#ff6fa3", "#ffe08a"], [660, 420, 58, "#5ac8b0", "#fff0d8"]] as const) {
      const b = this.part((q) => { for (let i = 0; i < 10; i++) q.add(new THREE.SphereGeometry(6, 2, 7, (i / 10) * 6.2832, 0.6284), i % 2 ? c : e, [0, 0, 0], [0, 0, 0], [1, 1.12, 1]); q.tube(c, 0, -6.6, 0, 1.2, 2, { top: 2.6, sides: 8, open: true }); q.box("#a8653c", 0, -10.2, 0, 1.7, 1.4, 1.7, { cell: "planks-blank" }); for (const [i, j] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) q.box("#5a4038", i * 0.75, -8.6, j * 0.75, 0.08, 2.4, 0.08); q.ball("#ffffff", 0, -7.6, 0, 0.5, [1, 1.6, 1], 6); }, x, h, y, 0);
      this.alive.push({ obj: b, step: (t) => { b.position.set(x + Math.sin(t * 0.03 + h) * 40, h + Math.sin(t * 0.21 + x) * 3, y + Math.cos(t * 0.024 + x) * 30); b.rotation.y = t * 0.05; } });
    }
  }
  update(see: { x: number; y: number }, camera: THREE.Vector3, night: number, dt: number): void {
    const t = clock.value as number;
    for (const a of this.alive) { const d = Math.hypot(a.obj.position.x - camera.x, a.obj.position.z - camera.z); if (a.obj !== this.beam) a.obj.visible = d < 620; if (d < 480 || a.obj === this.beam) a.step(t, see, night, dt); }
  }
  dispose(): void { this.obj.removeFromParent(); for (const g of this.gone) g.dispose(); }
}
