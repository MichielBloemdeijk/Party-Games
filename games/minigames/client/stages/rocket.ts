import * as THREE from "three";
import { play } from "../../../../core/client/audio.ts";
import type { Mood } from "../../../../core/client/film.ts";
import { LOOKS, Lamps } from "../../../../core/client/light.ts";
import { dice } from "../../../../core/client/nature.ts";
import { skyline } from "../../../../core/client/sky.ts";
import type { StudioOptions } from "../../../../core/client/studio.ts";
import { bevel, puck, surface } from "../../../../core/client/surface.ts";
import { Town, Traffic, streets, washing, type Cloth } from "../../../../core/client/town.ts";
import { FLYING, LIT, TAPED } from "../../rules/rocket.ts";
import type { Fx, Player, Thing } from "../../schema.ts";
import type { HeroPose } from "../hero.ts";
import { G, mat, paint, put, shade, still } from "../shapes.ts";
import { model } from "../models.ts";
import { sound } from "../sounds.ts";
import { Stage, type Actor } from "../stage.ts";

const OFF = { x: 0, y: -99, z: 0, color: "#000000", power: 0 };
/** How far below the roof the street is, and the big flat roof around the round one. */
const STREET = -17, LOW = -1.5;

/** The roof of a round tower in the old town, at night: chimneys, washing lines, a string of lamps, and traffic far below. */
export class RocketStage extends Stage {
  override readonly fixed = true;
  override readonly mood: [Mood, StudioOptions] = ["night", { look: { key: "#d9ddff", power: 2.5, sky: "#9a9cd6", ground: "#7a4a5a", fill: 1.25, haze: "#4d3f86", hazeFrom: 22, hazeTo: 95 } }];
  private lights!: Lamps;
  private traffic!: Traffic;
  private bulbs = 0;
  private puffs: [number, number, number][] = [];
  private puff = 0;
  private beep = 0;

  build(): void {
    const m = this.k.mode(), r = this.k.state().r, root = this.root, light = this.k.mobile, wide = r + 3.4;
    const tar = surface("tar", { color: shade(m.floorColor, -0.13), size: 3.1 }), brick = surface("bricks", { color: "#9a5550" }), stone = surface("paint", { color: "#94849c", wear: 1 }), dark = surface("metal", { color: "#4d5272" }), wood = surface("wood", { color: "#a8764c", size: 0.24 });
    const solid = (geo: THREE.BufferGeometry, mt: THREE.Material, x: number, y: number, z: number, turn = 0, to: THREE.Object3D = things) => { const o = new THREE.Mesh(geo, mt); o.position.set(x, y, z); o.rotation.y = turn; o.castShadow = o.receiveShadow = true; to.add(o); return o; };
    const things = new THREE.Group();

    // The round roof with a low wall around it, on top of the big one.
    const top = new THREE.Mesh(puck(r + 0.45, 0.2, 0.02, 72), tar); top.position.y = -0.1; top.receiveShadow = true; root.add(top);
    solid(puck(r + 0.42, -LOW, 0.02, 72), brick, 0, LOW / 2 - 0.06, 0);
    const lip = (r0: number, r1: number, y0: number, y1: number, e: number) => { const g = new THREE.LatheGeometry([[r1, y0], [r1, y1 - e], [r1 - e, y1], [r0 + e, y1], [r0, y1 - e], [r0, y0]].map(([a, b]) => new THREE.Vector2(a, b)), 96); g.setAttribute("edge", new THREE.Float32BufferAttribute(Array.from({ length: g.getAttribute("position").count }, (_, i) => (i % 6 > 0 && i % 6 < 5 ? 0.6 : 0)), 1)); return g; };
    const own: THREE.BufferGeometry[] = [lip(r + 0.12, r + 0.46, -0.1, 0.3, 0.03), lip(r + 0.02, r + 0.6, 0.3, 0.45, 0.05), lip(r + 0.3, r + 0.62, -0.75, -0.5, 0.05)];
    own.forEach((g, i) => { const o = new THREE.Mesh(g, i ? stone : brick); o.castShadow = o.receiveShadow = true; root.add(o); });
    root.userData.free = () => own.forEach((g) => g.dispose());
    // Old paint, a drain and patches, so that the floor has something to tell.
    const line = paint("#d8cfe6", 0.16); for (const [a, b] of [[r * 0.2, r * 0.215], [r * 0.7, r * 0.712]]) { const g = new THREE.RingGeometry(a, b, 80).rotateX(-Math.PI / 2), o = new THREE.Mesh(g, line); o.position.y = 0.012; o.renderOrder = 1; o.userData.free = () => g.dispose(); root.add(o); }

    // The flat roof below, full of what people keep on roofs.
    const deck = new THREE.Mesh(bevel(wide * 2, 0.4, wide * 2, 0.04), surface("tar", { color: shade(m.floorColor, -0.2), size: 2.2 })); deck.position.y = LOW - 0.2; deck.receiveShadow = true; root.add(deck);
    for (const s of [-1, 1]) { solid(bevel(0.36, 0.7, wide * 2 + 0.7, 0.05), stone, s * (wide + 0.17), LOW + 0.1, 0); solid(bevel(wide * 2, 0.7, 0.36, 0.05), stone, 0, LOW + 0.1, s * (wide + 0.17)); }
    const c = wide - 1.5, cloth: Cloth[] = [], colors = ["#f3e8d8", "#e2604f", "#58b0c8", "#f0b94a", "#7ac58a", "#b98ad8", "#f3e8d8"], rnd = dice(5);
    const lineOf = (x0: number, z0: number, x1: number, z1: number, h: number, kinds: Cloth["kind"][]) => {
      for (const [x, z] of [[x0, z0], [x1, z1]]) { solid(puck(0.05, h, 0.02, 8), wood, x, LOW + h / 2, z); solid(bevel(0.5, 0.06, 0.08, 0.02), wood, x, LOW + h - 0.1, z, Math.atan2(x1 - x0, z1 - z0)); }
      const n = kinds.length, turn = -Math.atan2(z1 - z0, x1 - x0), long = Math.hypot(x1 - x0, z1 - z0); solid(puck(0.012, long, 0.002, 5), mat("#e8e2f0"), (x0 + x1) / 2, LOW + h - 0.08, (z0 + z1) / 2).rotation.set(0, turn, Math.PI / 2);
      kinds.forEach((kind, i) => { const t = (i + 0.7) / (n + 0.4), w = kind === "sheet" ? 0.92 : 0.6; cloth.push({ x: x0 + (x1 - x0) * t, y: LOW + h - 0.08, z: z0 + (z1 - z0) * t, w, h: kind === "sheet" ? 1.15 : kind === "trousers" ? 0.95 : 0.72, color: colors[(i * 2 + (x0 > 0 ? 1 : 0)) % colors.length], turn, kind }); });
    };
    lineOf(-wide + 0.7, -c + 1.6, -c + 1.9, -wide + 0.6, 2.7, ["sheet", "shirt", "trousers", "shirt"]);
    lineOf(wide - 3.6, 8.3, wide - 0.4, 5.6, 1.9, ["shirt", "sheet", "trousers", "shirt"]);

    // A water tank on legs, behind on the right.
    const tx = c - 0.1, tz = -c + 0.1;
    for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) solid(bevel(0.12, 1.4, 0.12, 0.02), dark, tx + x * 0.6, LOW + 0.7, tz + z * 0.6);
    solid(puck(1.05, 1.5, 0.05, 28), wood, tx, LOW + 2.15, tz); for (const y of [1.6, 2.1, 2.65]) solid(puck(1.08, 0.07, 0.02, 28), dark, tx, LOW + y, tz); const hat = solid(new THREE.ConeGeometry(1.25, 0.75, 28), mat("#6d4a6a"), tx, LOW + 3.25, tz); hat.userData.free = () => hat.geometry.dispose();
    const SX = -wide + 1.6, SZ = 6.2;
    // A glass roof with light below it, in front on the left, and machines that hum.
    solid(bevel(2, 0.5, 1.5, 0.05), stone, SX, LOW + 0.25, SZ);
    for (const s of [-1, 1]) { const o = solid(bevel(1.74, 0.05, 0.78, 0.02), mat("#ffc46a", { glow: 1.5 }), SX, LOW + 0.68, SZ + s * 0.34); o.rotation.x = s * 0.5; for (const x of [-0.5, 0, 0.5]) { const b = solid(bevel(0.07, 0.08, 0.84, 0.02), dark, SX + x, LOW + 0.7, SZ + s * 0.34); b.rotation.x = s * 0.5; } }
    for (const [x, z, t] of [[c + 0.5, 0.8, 0], [c + 0.5, -0.9, 0], [-c - 0.4, 1.4, 0]]) { solid(bevel(0.9, 0.8, 1.2, 0.06), dark, x, LOW + 0.42, z, t); solid(puck(0.36, 0.08, 0.02, 20), mat("#23263d"), x, LOW + 0.84, z); }
    // Aerials.
    for (const [x, z, h] of [[-c - 0.5, -0.8, 3.4], [2.2, -wide + 0.4, 2.6], [c + 0.9, 1.9, 2.2]]) { solid(puck(0.035, h, 0.01, 6), dark, x, LOW + h / 2, z); for (let i = 0; i < 4; i++) solid(bevel(0.9 - i * 0.16, 0.03, 0.03, 0.01), dark, x, LOW + h - 0.12 - i * 0.2, z, 0.5); }
    // Plants in pots, a deck chair, boxes.
    for (const [x, z, s] of [[-wide + 0.7, 3.4, 1], [-wide + 1.5, 3.7, 0.7], [3.4, wide - 0.6, 0.9], [2.6, wide - 0.55, 0.65]]) { solid(puck(0.3 * s, 0.4 * s, 0.03, 14, 0.22 * s), mat("#c4694a"), x, LOW + 0.2 * s, z); for (let i = 0; i < 5; i++) { const a = i * 2.4; put(things, G.low, mat(i % 2 ? "#4f9a62" : "#3c7f58"), x + Math.cos(a) * 0.17 * s, LOW + (0.55 + (i % 3) * 0.1) * s, z + Math.sin(a) * 0.17 * s, 0.24 * s); } }
    for (const [x, z, s, t] of [[-3, wide - 0.7, 0.7, 0.3], [-3.7, wide - 0.8, 0.5, -0.2], [-3.2, wide - 0.65, 0.42, 0.9]]) solid(bevel(s, s, s, 0.04), wood, x, LOW + s / 2 + (s < 0.45 ? 0.7 : 0), z, t);

    // Lamps on a string, over the far half where nobody hides behind them.
    this.lights = new Lamps(64); root.add(this.lights.obj);
    const poles = 7, ph = 2.5, pr = r + 0.36, bulb = new THREE.SphereGeometry(0.085, 10, 8), glass = ["#ffcf7a", "#ff8f6a", "#ffd98a", "#9fe0d0", "#ffb0c8"], spots: THREE.Vector3[] = []; let prev: THREE.Vector3 | null = null;
    for (let i = 0; i < poles; i++) { const a = Math.PI + 0.12 + (i / (poles - 1)) * (Math.PI - 0.24), p = new THREE.Vector3(Math.cos(a) * pr, ph, Math.sin(a) * pr); solid(puck(0.045, ph - 0.4, 0.01, 8), dark, p.x, 0.4 + (ph - 0.4) / 2, p.z); if (prev) { const n = 6, pts: THREE.Vector3[] = []; for (let k = 0; k <= n * 2; k++) { const t = k / (n * 2), q = prev.clone().lerp(p, t); q.y -= Math.sin(t * Math.PI) * 0.5; pts.push(q); if (k % 2) spots.push(q.clone().setY(q.y - 0.1)); } const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 16, 0.016, 4), o = solid(g, mat("#23263d"), 0, 0, 0); o.userData.free = () => g.dispose(); } prev = p; }
    spots.forEach((p, i) => { const color = glass[i % glass.length], o = solid(bulb, mat(color, { glow: 2.2 }), p.x, p.y, p.z); o.castShadow = false; if (i % 3 === 1) this.lights.add({ x: p.x * 0.94, y: p.y, z: p.z * 0.94, color, size: 0.9, pool: 3.2, power: 0.55, floor: 0 }); });
    this.lights.add({ x: SX, y: LOW + 0.8, z: SZ, color: "#ffb45e", size: 2.2, pool: 3.4, power: 0.8, floor: LOW });
    // Light from the stairs, in the corner, and in the middle of the roof a warm one from above.
    this.lights.add({ x: wide - 1.2, y: LOW + 1.5, z: 1.4, color: "#ffb45e", size: 1.6, pool: 3, power: 0.7, floor: LOW }); this.lights.add({ x: 0, y: -60, z: 0.5, color: "#ffc890", size: 0, pool: r * 1.05, power: 0.16, floor: 0 });
    // A red light on the tank, for the planes.
    solid(bulb, mat("#ff4a3a", { glow: 3 }), tx, LOW + 3.75, tz); this.lights.add({ x: tx, y: LOW + 3.75, z: tz, color: "#ff3a2a", size: 1.4, pool: 0, power: 0.9, flicker: 0.6 });
    this.bulbs = this.lights.add({ x: 0, y: -99, z: 0, color: "#ffb03b", power: 0 });
    for (let i = 1; i < 16; i++) this.lights.add({ x: 0, y: -99, z: 0, color: "#ffb03b", power: 0 });
    root.add(still(things), washing(cloth));

    // The town: a grid of streets, with this house in the middle.
    const gap = 5, block = wide * 2 + 0.7, step = 21, first = block / 2 + gap / 2, xs = [-first - step, -first, first, first + step], zs = [-first - step * 2, -first - step, -first, first, first + step];
    const town = new Town({ street: STREET, lit: 0.42, haze: "#8a4a5a", seed: 11 });
    town.walls(0, 0, block, block, STREET, LOW - 0.25, "#8a5560"); town.box(0, LOW - 0.55, 0, block + 0.5, 0.3, block + 0.5, "#8d80a8");
    const edges = (s: number[], end: number) => [s[0] - end, ...s, s[s.length - 1] + end], X = edges(xs, step), Z = edges(zs, step);
    for (let i = 0; i + 1 < X.length; i++) for (let j = 0; j + 1 < Z.length; j++) {
      const x0 = X[i] + gap / 2 + 0.7, x1 = X[i + 1] - gap / 2 - 0.7, z0 = Z[j] + gap / 2 + 0.7, z1 = Z[j + 1] - gap / 2 - 0.7, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
      if (Math.hypot(cx, cz) < 4) continue;
      const nx = 2, nz = 2, w = (x1 - x0) / nx, d = (z1 - z0) / nz;
      for (let a = 0; a < nx; a++) for (let b = 0; b < nz; b++) {
        const x = x0 + w * (a + 0.5), z = z0 + d * (b + 0.5), front = z > first - 2, side = Math.abs(z) < first; const h = front ? -11 + rnd() * 3 : side ? -8.5 + rnd() * 4 : -8 + rnd() * 5.5 + (z < -40 ? 5 : 0);
        town.house({ x, z, w: w - 0.25 - rnd() * 0.5, d: d - 0.25 - rnd() * 0.5, top: h });
        if (rnd() < 0.45) this.puffs.push([x + (rnd() - 0.5) * 3, h + 3, z]);
      }
    }
    root.add(town.mesh(), streets(STREET, xs, zs, gap), skyline("city", { ...LOOKS.night, haze: "#4d3f86" }, { near: 75, far: 120, layers: 3, high: 4, foot: STREET }));
    this.traffic = new Traffic(STREET, xs, zs, gap, light ? 26 : 54, 64); root.add(this.traffic.obj);
  }

  override thing(t: Thing): THREE.Object3D | null {
    if (t.kind !== "chimney") return null;
    const g = new THREE.Group();
    if (model(g, t.n % 2 ? "chimney2" : "chimney1", [], 0, 0, 0, 1.04, (t.n % 4) * Math.PI / 2)) return g;
    put(g, G.box, mat("#b8604d"), 0, 0.7, 0, [1.25, 1.4, 1.25]);
    put(g, G.box, mat("#e8dcc8"), 0, 1.45, 0, [1.5, 0.2, 1.5]);
    for (const s of t.n % 2 ? [-0.3, 0.3] : [0]) put(g, G.tube, mat("#8c4638"), s, 1.75, 0, [0.22, 0.45, 0.22]);
    return still(g);
  }

  private rocket(): THREE.Group {
    const g = new THREE.Group(), r = new THREE.Group();
    g.userData.rocket = r; g.add(r);
    if (model(r, "taped", [], 0, 0, 0, 1.08)) { r.position.set(-0.42, 1.02, 0); model(g, "tape", [], 0, 0.88, 0); return g; }
    put(r, G.tube, mat("#e8413c"), 0, 0, 0, [0.2, 0.95, 0.2]);
    put(r, G.tube, mat("#fff3dc"), 0, 0.12, 0, [0.208, 0.16, 0.208]);
    put(r, G.tube, mat("#fff3dc"), 0, -0.2, 0, [0.208, 0.16, 0.208]);
    put(r, G.cone, mat("#ffd23e"), 0, 0.68, 0, [0.29, 0.42, 0.29]);
    put(r, G.tube, mat("#c99b62"), 0.05, -0.5, 0.16, [0.035, 1.5, 0.035]);
    r.position.set(-0.42, 1.02, 0);
    put(g, G.ring, mat("#d8dde6"), 0, 0.92, 0, [0.4, 0.5, 0.36]);
    return g;
  }

  override player(a: Actor, p: Player, pose: HeroPose, dt: number): void {
    const own = a.own;
    if (p.tag && !own.rocket) {
      own.rocket = this.rocket();
      own.mark = new THREE.Mesh(G.flat, paint("#ff4b3e", 0.9));
      a.hero.gear.add(own.rocket); this.root.add(own.mark);
    }
    if (!own.rocket) return;
    own.rocket.visible = p.tag > 0; own.mark.visible = p.tag > 0;
    if (!p.tag) return;
    const t = [...this.k.state().things.values()].find((o) => o.kind === "rocket" && o.owner === a.id), left = t ? t.v / Math.max(0.1, t.a) : 0, F = this.k.fx, r = own.rocket.userData.rocket as THREE.Group;
    const hurry = p.tag === TAPED ? 1 - left : 1, blink = Math.sin(this.time * (6 + hurry * 26)) > 0;
    own.mark.position.set(a.x, 0.05, a.y);
    own.mark.scale.setScalar(1.05 + hurry * 0.25 + (blink ? 0.1 : 0));
    own.mark.material.opacity = blink ? 0.95 : 0.45;
    r.rotation.z = p.tag === TAPED ? 0.12 : -1.2;
    r.position.set(p.tag === TAPED ? -0.42 : -0.3, p.tag === TAPED ? 1.02 : 1.3, 0);
    const bx = a.x - Math.cos(a.aim) * 0.55, by = a.y - Math.sin(a.aim) * 0.55;
    if (p.tag === FLYING) {
      pose.body = "fall"; pose.lean = 1.25;
      a.hero.obj.position.y = 0.55;
      F.sparks(bx, 0.9, by, 2, "#ffc04a", { a: a.aim + Math.PI, cone: 0.7, speed: 10, up: 1.5, life: 0.35 });
      F.glow(bx, 0.9, by, 1.3, "#ff9a3b", 0.09, 1.4);
      F.smoke(bx, 0.85, by, 1, "#c9c2dc", { a: a.aim + Math.PI, cone: 0.7, speed: 2.4, up: 0.7, size: 0.62, life: 0.8, alpha: 0.7 });
    } else if (p.tag === LIT) {
      pose.lean = 0.5; pose.arms = "up"; pose.spin = Math.sin(this.time * 60) * 0.12;
      F.sparks(bx, 0.5, by, 2, "#ffd23e", { a: a.aim + Math.PI, cone: 1.2, speed: 6, up: 3, life: 0.35 });
      if (Math.random() < dt * 30) F.smoke(bx, 0.3, by, 1, "#d8d0e4", { a: a.aim + Math.PI, cone: 1.6, speed: 2.5, up: 0.4, size: 0.5, life: 0.6, alpha: 0.7 });
    } else {
      pose.arms = "up";
      if (Math.random() < dt * (12 + hurry * 40)) F.sparks(bx, 0.45, by, 1, blink ? "#fff2b0" : "#ffb03b", { speed: 3, up: 3, life: 0.35 });
    }
    // What burns gives light.
    const n = this.shown++; if (n < 16) this.lights.set(this.bulbs + n, { x: bx, y: p.tag === FLYING ? 0.95 : 0.5, z: by, color: hurry > 0.7 && blink ? "#ff5a3a" : "#ffa040", size: 1 + hurry * 0.7, pool: 2 + hurry * 1.6, power: 0.35 + hurry * 0.5, flicker: 0.4 });
    if (a.id === this.k.me && p.tag === TAPED && this.k.state().phase === "playing" && (this.beep -= dt) < 0) { this.beep = 0.12 + left * 0.75; play("chip", 0.5 + hurry * 0.4); }
  }

  override away(a: Actor): void { if (a.own.mark) a.own.mark.visible = false; }
  private shown = 0;
  override update(dt: number): void {
    super.update(dt);
    for (let i = this.shown; i < 16; i++) this.lights.set(this.bulbs + i, OFF);
    this.shown = 0;
    this.traffic.update(dt);
    // Somebody is cooking, everywhere.
    if ((this.puff -= dt) < 0 && this.puffs.length) { this.puff = this.k.mobile ? 0.3 : 0.12; const [x, y, z] = this.puffs[Math.floor(Math.random() * this.puffs.length)]; this.k.fx.smoke(x, y, z, 1, "#7d74a8", { speed: 0.3, up: 1.1, size: 1.1, life: 3, alpha: 0.4 }); }
  }
  override event(f: Fx): boolean {
    if (f.k !== "do") return false;
    const near = f.id === this.k.me ? 1 : this.k.near(f.x, f.y) * 0.6;
    if (f.what === "tape") { play("throw", near); this.k.fx.burst(f.x, 1, f.y, 8, "#d8dde6", { speed: 4, size: 0.14 }); if (f.id === this.k.me) { this.k.fx.shake(0.2); navigator.vibrate?.(60); } }
    if (f.what === "light") play("wall", near);
    if (f.what === "joust") { sound("ding", 1, 0.75); sound("whoom", 0.9, 1.2); this.k.fx.shake(0.25); }
    if (f.what === "fly") { play("dash", 1, 2); play("shot", near * 0.5); }
    return true;
  }
  override buttons(p: Player): [string, string] { return !p.alive || p.tag >= LIT ? ["", ""] : ["Dash", p.tag === TAPED ? "Launch" : ""]; }
  override how(): [string, string] { return ["Dash", "Launch your rocket"]; }
  override ready(p: Player, b: 0 | 1): number { return b ? 1 : super.ready(p, b); }
  override status(p?: Player): string {
    if (!p?.alive) return "";
    // Two left, and both have one.
    const up = [...this.k.state().players.values()].filter((q) => q.inGame && q.alive);
    if (up.length === 2 && up.every((q) => q.tag)) return p.tag === TAPED ? "Duel! Launch and hit first!" : "Steer into them!";
    return p.tag === TAPED ? "Touch somebody, or launch yourself at them!" : p.tag ? "Steer into somebody!" : "";
  }
}
