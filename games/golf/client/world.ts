import * as THREE from "three";
import { software, solid } from "../../../core/client/device.ts";
import { Lamps, type Look } from "../../../core/client/light.ts";
import { land, water } from "../../../core/client/nature.ts";
import { surface } from "../../../core/client/surface.ts";
import { CUP, type Hole } from "../course.ts";
import type { LevelDef } from "../spec.ts";
import { Cup } from "./cup.ts";
import { Cups } from "./jackpot.ts";
import { bank, fieldsOf, plate, turning } from "./fields.ts";
import { floorMaterial, landMaterial } from "./ground.ts";
import { Strip } from "./kerb.ts";
import { LAND, WATER, Yard, type Place } from "./place.ts";
import { placeOf } from "./places/index.ts";
import { Obstacles, kerbStuff } from "./obstacles.ts";

/** How far the land goes on around the hole, and how much of it is flat. */
const OUT = 34, FLAT = 5;

/** One hole and everything around it. It only reads the shapes of course.ts and round.ts, and the look of its course in places/. */
export class World {
  readonly obj = new THREE.Group();
  readonly hole: Hole; readonly level: LevelDef; readonly place: Place;
  private obstacles: Obstacles; private cup: Cup | null = null; /** On a field of Jackpot, instead of the one cup. */ readonly cups: Cups | null = null; private ticks: Yard["ticks"]; private free: (() => void)[] = [];

  constructor(hole: Hole, level: LevelDef, look: Look) {
    this.hole = hole; this.level = level; const h = hole, place = (this.place = placeOf(level)), f = fieldsOf(h), add = <T extends THREE.Object3D>(o: T): T => { this.obj.add(o); return o; };
    const own = (g: THREE.BufferGeometry | null, m: THREE.Material, shadow = false) => { if (!g) return null; const o = new THREE.Mesh(g, m); o.receiveShadow = true; o.castShadow = shadow; o.userData.own = true; return add(o); };

    // The floor, with a real hole in it for the cup.
    const floor = floorMaterial(h, f, level.grass, place.ground), g = plate(f.dryRings, 0, (h.spots ?? [h.cup]).map(({ x, y }) => ({ x, y, r: CUP })))!;
    if (software) { const p = g.getAttribute("position"), uv = new Float32Array(p.count * 2); for (let i = 0; i < p.count; i++) uv.set([p.getX(i) / h.w, p.getZ(i) / h.h], i * 2); g.setAttribute("uv", new THREE.BufferAttribute(uv, 2)); }
    own(g, floor); this.free.push(() => { floor.dispose(); (floor.userData.map as THREE.Texture | undefined)?.dispose(); f.dispose(); });

    // Water, with a soft bank of earth down to its bottom.
    const [earth, bottom] = place.ground.bank ?? ["#b98a5a", "#3f8f9e"], deep = place.water;
    if (f.pools.length) {
      own(bank(f.dryRings.length && place.sea ? f.dryRings.map((r) => [...r].reverse()) : f.pools, [[-0.02, 0], [0.05, -0.05], [0.16, -0.22], [0.45, -0.5], [1, -0.78]]), surface("dirt", { color: earth, wet: WATER }));
      if (!place.sea) own(plate(f.pools, -0.74), solid({ color: bottom, roughness: 1 }));
    }
    const isles = place.isles?.(h) ?? [], isle = (x: number, z: number) => { let high = -9; for (const i of isles) { const k = Math.hypot(x - i.x, z - i.z) / i.r + 0.09 * Math.sin(Math.atan2(z - i.z, x - i.x) * 3 + i.x); if (k < 2) high = Math.max(high, (1 - k * k) * 0.85); } return high; };
    const seaDepth = (x: number, z: number) => Math.min(-f.dry(x, z) * 0.4, -isle(x, z) * 1.4), pool = (x: number, z: number) => (f.edge(x, z) < -0.36 ? -0.3 : Math.min(f.water(x, z) * 0.62, 0.95 + 0.25 * Math.sin(x * 1.3 + z * 0.6) * Math.cos(z * 1.1))), colors = { shallow: deep?.shallow ?? "#6fe0e6", deep: deep?.deep ?? "#1a7fc0", foam: deep?.foam, flow: deep?.flow, waves: deep?.waves };
    const wet = (x0: number, z0: number, x1: number, z1: number, at: (x: number, z: number) => number, most: number) => { const o = add(water(x0, z0, x1, z1, WATER, look, at, { ...colors, parts: Math.min(software ? 40 : most, Math.round(Math.max(x1 - x0, z1 - z0) * 2.6)) })); this.free.push(o.userData.free); };
    if (place.sea) wet(-OUT, -OUT, h.w + OUT, h.h + OUT, seaDepth, 110);
    else if (f.pools.length) {
      // One piece for all of it, no larger than it has to be.
      const all = f.pools.flat(), xs = all.map((p) => p.x), zs = all.map((p) => p.y); wet(Math.min(...xs) - 0.2, Math.min(...zs) - 0.2, Math.max(...xs) + 0.2, Math.max(...zs) + 0.2, pool, 80);
    }

    // The edge that balls bounce off.
    const strip = new Strip(), skip = place.sea ? (p: { x: number; y: number }) => f.water(p.x, p.y) > -0.35 : place.kerb.skip;
    for (const ring of f.rings) { strip.along(ring, true, { ...place.kerb, skip }); if (place.cap) strip.along(ring, true, { ...place.cap, skip }); }
    if (!strip.empty) add(strip.mesh(kerbStuff(place)));
    // Pieces of nothing in the middle are filled up to the top of their edge.
    const top = (place.kerb.shape ? Math.max(...place.kerb.shape.map((p) => p[1])) : 0.46) - 0.1; if (f.rings.length > 1) own(plate(f.rings, top, [], true), surface("dirt", { color: place.bed ?? "#7a5a3e" }));

    // Land around it.
    const soil = landMaterial(f, place.land), hills = (x: number, z: number) => { const d = -f.edge(x, z); return LAND + (place.high && d > FLAT ? place.high(x, z, d) * Math.min(1, (d - FLAT) / 4) : 0); };
    const beach = (x: number, z: number) => { const d = -f.dry(x, z); return d < 0 ? Math.max(-1.5, LAND - 0.2 + Math.min(0, d + 0.3) * 1.6) : Math.max(isles.length ? WATER + isle(x, z) : -9, LAND - 0.06 - Math.min(2.2, d * 0.34) * Math.min(1, d)); }, high = place.sea ? beach : hills;
    if (!place.sea) {
      const m = FLAT - 0.5, box = [{ x: -m, y: -m }, { x: h.w + m, y: -m }, { x: h.w + m, y: h.h + m }, { x: -m, y: h.h + m }]; own(plate([turning(f.rings.reduce((a, b) => (Math.abs(turning(b)) > Math.abs(turning(a)) ? b : a))) > 0 ? box.reverse() : box, ...f.rings], LAND), soil);
      // The flat piece in the middle covers what lies below it there.
      const far = land(-OUT, -OUT, h.w + OUT, h.h + OUT, (x, z) => (x > -m && z > -m && x < h.w + m && z < h.h + m ? LAND - 1.3 : hills(x, z)), soil, software ? 40 : 64); add(far); this.free.push(far.userData.free);
      this.seam(far.geometry, -m, -m, h.w + m, h.h + m);
    } else { const all = land(-OUT, -OUT, h.w + OUT, h.h + OUT, beach, soil, software ? 60 : 110); add(all); this.free.push(all.userData.free); }
    this.free.push(() => soil.dispose());

    this.obstacles = new Obstacles(h, place); add(this.obstacles.obj);
    if (h.spots) { const all = (this.cups = new Cups(h.spots)); add(all.obj); this.free.push(() => all.dispose()); } else add((this.cup = new Cup(h)).obj);
    let lamps: Lamps | null = null;
    const yard = new Yard(h, this.obj, f, look, high, () => { if (!lamps) { lamps = new Lamps(64); add(lamps.obj); this.free.push(() => lamps!.dispose()); } return lamps; }); place.dress(yard); const all = add(yard.clay.bake()); all.traverse((o) => { o.userData.own = true; });
    this.ticks = yard.ticks;
  }
  /** The points of the land closest to the flat piece move onto its edge, so that nothing is open between them. */
  private seam(g: THREE.BufferGeometry, x0: number, z0: number, x1: number, z1: number): void {
    const p = g.getAttribute("position") as THREE.BufferAttribute, n = Math.round(Math.sqrt(p.count)) - 1, step = p.getX(1) - p.getX(0), deep = Math.abs(p.getZ(n + 1) - p.getZ(0)), flat: number[] = [];
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i); if (x > x0 && x < x1 && z > z0 && z < z1) continue; const a = x <= x0 && x > x0 - step ? x0 : x >= x1 && x < x1 + step ? x1 : x, b = z <= z0 && z > z0 - deep ? z0 : z >= z1 && z < z1 + deep ? z1 : z, near = x > x0 - step && x < x1 + step && z > z0 - deep && z < z1 + deep; if (near) { p.setXYZ(i, a, LAND, b); flat.push(i); } }
    // What lies below the flat piece may not tilt the light at its edge.
    g.computeVertexNormals(); const up = g.getAttribute("normal"); for (const i of flat) up.setXYZ(i, 0, 1, 0);
  }
  /** The closest bumper jumps. */
  kick(x: number, y: number): void { this.obstacles.kick(x, y); }
  /** `t` is the clock of the hole, and `near` how close the closest ball is to the cup. */
  update(t: number, dt: number, near: number): void { this.obstacles.update(t, dt); this.cup?.update(t, dt, near); for (const f of this.ticks) f(t, dt); }
  dispose(): void {
    this.obj.removeFromParent(); for (const f of this.free) f();
    // Shapes of the kit and of the course are shared, so only what was made for this hole goes.
    this.obstacles.obj.traverse((o) => { o.userData.own = true; });
    this.obj.traverse((o) => { if (o.userData.free) o.userData.free(); else if (o.userData.own) (o as THREE.Mesh).geometry?.dispose(); if ((o.userData.own || o.userData.shared) && o instanceof THREE.InstancedMesh) o.dispose(); });
  }
}
