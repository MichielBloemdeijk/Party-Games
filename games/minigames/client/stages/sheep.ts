import * as THREE from "three";
import { crowded, play } from "../../../../core/client/audio.ts";
import { software } from "../../../../core/client/device.ts";
import type { Mood } from "../../../../core/client/film.ts";
import { LOOKS } from "../../../../core/client/light.ts";
import { dice, feet, fence as paling, flowers, grass, land, rocks, scatter, trees, water, type PlantSpot, type TreeSpot } from "../../../../core/client/nature.ts";
import { cloudShade } from "../../../../core/client/shade.ts";
import { skyline } from "../../../../core/client/sky.ts";
import { bevel, puck, surface } from "../../../../core/client/surface.ts";
import { sizeOf } from "../../move.ts";
import { CALM, EATS, EMPTY, SCARED, inFront, shotLine } from "../../rules/sheep.ts";
import type { Fx, Player, Thing } from "../../schema.ts";
import { G, mat, paint, put, shade, sign, sprite, still } from "../shapes.ts";
import { Circle, Flock, model } from "../models.ts";
import { sound } from "../sounds.ts";
import { Stage } from "../stage.ts";

/** Where the buildings of the farm stand, and how far they are turned. */
const BARN = [-10.5, -25.5, 0.42] as const, SILO = [-15.6, -26.6, 0] as const, HOME = [1.6, -24.6, -0.3] as const, MILL = [19.5, -20, -0.5] as const;
const smooth = (a: number, b: number, v: number) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

/** A meadow on top of a hill with a farm in the valley behind it, and sheep that somebody gave a shotgun. */
export class SheepStage extends Stage {
  override readonly fixed = true; override readonly closes = true;
  override readonly mood: [Mood] = ["day"];
  private shots: { m: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>; t: number }[] = [];
  private sails = new THREE.Group();
  private tractor = new THREE.Group();
  private flies!: THREE.InstancedMesh;
  private o = new THREE.Object3D();
  private high = (_x: number, _z: number) => 0;

  build(): void {
    const m = this.k.mode(), root = this.root, r = this.k.state().r, rnd = dice(7), light = this.k.mobile, part = software ? 0 : light ? 0.28 : 1, E = r + 1.5;
    // The green of the mode, a little warmer and less loud, because players have to be the brightest thing here.
    const tone = (light: number, warm: number) => `#${new THREE.Color(m.floorColor).offsetHSL(-warm, -0.13, light).getHexString()}`;
    cloudShade.value = 0.28;
    // The hill is flat where people play, and falls away to the valley.
    // The river comes out of the hill, past the garden of the house and the mill, and winds away between the fields.
    const river = (x: number, z: number) => { const mid = 11.8 + Math.sin(z * 0.17) * 0.8 - Math.sin((z + 27) * 0.1) * 6 * smooth(-27, -40, z); return smooth(3.4, 0.6, Math.abs(x - mid)) * smooth(-E - 7, -E - 11, z); };
    const PX = E + 3.2, PZ = -8.6, pond = (x: number, z: number) => 1 - Math.hypot((x - PX) / 3.6, (z - PZ) / 2.5);
    /** Every building stands on a flat piece of land: where, and how far it goes. */
    const bases: [number, number, number][] = [[BARN[0], BARN[1], 4.6], [SILO[0], SILO[1], 1.9], [HOME[0], HOME[1], 4], [MILL[0], MILL[1], 2.6]], deepest = new Map<number[], number>();
    const hill = (x: number, z: number) => {
      const d = Math.hypot(x, z), down = smooth(E, E + 15, d), roll = Math.sin(x * 0.13 + 1) * Math.cos(z * 0.11) + 0.5 * Math.sin(x * 0.31 + z * 0.23);
      return -7.5 * down + roll * smooth(E, E + 6, d) * 0.8 * (1 - 0.6 * smooth(20, 30, d)) + smooth(48, 80, d) * 9 - river(x, z) * 1.1;
    };
    for (const b of bases) deepest.set(b, hill(b[0], b[1]));
    const level = hill(PX, PZ); this.high = (x, z) => { const p = pond(x, z); let h = hill(x, z); for (const b of bases) { const d = Math.hypot(x - b[0], z - b[1]); if (d < b[2] + 2) h += (deepest.get(b)! - h) * smooth(b[2] + 2, b[2], d); } return h + (level - h) * smooth(-0.55, -0.05, p) - smooth(-0.05, 0.4, p) * 0.9; };
    const high = this.high, ground = surface("grass", { color: tone(-0.05, 0.02), second: tone(-0.12, 0.01) });
    root.add(land(-70, -80, 70, 34, high, ground, light ? 64 : 90));

    // Fields in the valley, laid over the land.
    const fields: [number, number, number, number, string, string][] = [[-34, -36, -20, -25, "wheat", "#d9b24e"], [-18, -44, -4, -33, "earth", "#8a6242"], [-36, -50, -21, -39, "green", "#8fbf55"], [18, -34, 32, -23, "wheat", "#e2bb55"], [24, -50, 40, -38, "earth", "#94694a"], [-17, -58, -3, -47, "wheat", "#cfae52"]];
    for (const [x0, z0, x1, z1, kind, color] of fields) root.add(land(x0, z0, x1, z1, (x, z) => high(x, z) + 0.05, kind === "earth" ? surface("dirt", { color, size: 1.1 }) : surface("grass", { color }), 14));
    const wheat: PlantSpot[] = [];
    if (part > 0.2) for (const [x0, z0, x1, z1, kind] of fields) if (kind !== "earth") for (let z = z0 + 0.5; z < z1; z += kind === "wheat" ? 0.55 : 1.1) for (let x = x0 + 0.4; x < x1; x += light ? 1 : 0.55) wheat.push({ x: x + (rnd() - 0.5) * 0.3, z, y: high(x, z), s: 0.9 + rnd() * 0.4 });
    if (wheat.length) root.add(grass(wheat, { color: "#b98a35", tip: "#f3d57a", high: 0.75, wide: 0.12, seed: 5 }));

    root.add(paling([[-20, -36], [-34, -36], [-34, -25], [-20, -25]], { high }), paling([[17.5, -23], [17.5, -34.5], [32.5, -34.5]], { high }), paling([[-18.5, -32.5], [-3.5, -32.5], [-3.5, -44]], { high }));
    // The path from the gate down to the farm.
    const way: [number, number][] = [[-r * 0.4, -r * 0.93], [-r * 0.55, -E - 1.2], [-8, -E - 5], [-6.8, -E - 8.6], [-11, -E - 9.3], [-17.5, -E - 11.5], [-26, -E - 13.4], [-60, -E - 14]], curve = new THREE.CatmullRomCurve3(way.map(([x, z]) => new THREE.Vector3(x, 0, z)));
    const earth = surface("dirt", { color: "#c29a68", second: "#a9804f" }), door = [HOME[0] - Math.sin(-HOME[2]) * 3, HOME[1] + Math.cos(HOME[2]) * 3], home = new THREE.CatmullRomCurve3([[-7.4, -E - 8.5], [-4.6, -E - 9.2], [-1.6, -E - 10.6], [door[0] - 0.4, door[1] + 1.3], [door[0], door[1] - 0.2]].map(([x, z]) => new THREE.Vector3(x, 0, z)));
    root.add(this.path(curve, 1.5, earth), this.path(home, 1, earth));
    const track = [...Array.from({ length: 50 }, (_, i) => curve.getPoint(i / 49)), ...Array.from({ length: 24 }, (_, i) => home.getPoint(i / 23))], onPath = (x: number, z: number, wide: number) => track.some((p) => Math.abs(p.x - x) < wide && Math.abs(p.z - z) < wide);
    const field = (x: number, z: number) => fields.some(([a, b, c, d]) => x > a - 0.5 && x < c + 0.5 && z > b - 0.5 && z < d + 0.5);

    // Grass: short where people play, long next to it.
    root.add(grass(scatter(Math.round(5200 * part), -r, -r, r, r, (x, z, k) => (Math.hypot(x, z) < r - 0.1 && !onPath(x, z, 0.8) ? 0.7 + k() * 0.5 : 0), 3), { color: tone(-0.1, 0.02), tip: tone(0.06, 0.05), high: 0.17, wide: 0.04, blades: 6 }));
    const long = scatter(Math.round(11500 * part), -24, -27, 24, 17, (x, z, k) => { const d = Math.hypot(x, z); return d < r + 0.25 || onPath(x, z, 1) || field(x, z) || pond(x, z) > -0.06 || river(x, z) > 0.2 || (z < -E - 8 && k() < 0.4) ? 0 : 0.7 + k() * 0.8 - Math.max(0, 0.3 - (d - r) * 0.6); }, 5);
    for (const p of long) p.y = high(p.x, p.z);
    root.add(grass(long, { color: tone(-0.16, 0.01), tip: tone(0.03, 0.03), high: 0.37, wide: 0.052, blades: 6, seed: 2 }));
    const tint = ["#ffffff", "#ffd84a", "#ff8fb4", "#b9a0ff", "#ff6a55"], patch = (x: number, z: number) => Math.sin(x * 0.7 + 2) * Math.cos(z * 0.8) > 0.05;
    const bloom = scatter(Math.round(900 * Math.max(0.12, part)), -20, -17, 20, 17, (x, z, k) => { const d = Math.hypot(x, z); return (d < r - 0.4 ? k() < 0.12 : d > r + 0.5 && patch(x, z)) && !onPath(x, z, 1) && pond(x, z) < -0.1 ? 0.8 + k() * 0.5 : 0; }, 9);
    bloom.forEach((p, i) => { p.y = high(p.x, p.z); p.color = tint[(i + Math.floor(p.x * 0.4 + p.z * 0.2) * 3) % 5 < 0 ? 0 : Math.abs(i + Math.floor(p.x * 0.4) * 3) % 5]; });
    root.add(flowers(bloom, 0.34));

    // Water: a pond close by and the river in the valley.
    root.add(land(PX - 4.6, PZ - 3.4, PX + 4.6, PZ + 3.4, (x, z) => high(x, z) + (pond(x, z) > -0.16 - 0.05 * Math.sin(x * 3) ? 0.03 : -0.2), surface("dirt", { color: "#cdb183", second: "#b99e6c", wet: level - 0.1 }), 40), water(PX - 3.8, PZ - 2.8, PX + 3.8, PZ + 2.8, level - 0.1, LOOKS.day, (x, z) => pond(x, z) * 1.5 - 0.06));
    root.add(water(-6, -80, 40, -E - 7, -8.15, LOOKS.day, (x, z) => river(x, z) * 1.4 - 0.45, { parts: 70, flow: [0, 0.6] }));

    const at = (x: number, z: number, size = 1): TreeSpot => ({ x, z, y: high(x, z) - 0.05, size, turn: rnd() * 7 });
    // What is behind the fence has all its leaves and a shadow. In the valley it has a third of them, and no shadow.
    const near = light ? 0.26 : 0.62, far = light ? 0.18 : 0.3, calm = <T extends THREE.Object3D>(o: T) => { o.traverse((c) => { c.castShadow = false; }); return o; };
    root.add(trees("round", [at(-E - 3.6, -4.5, 1.05), at(-E - 5.6, -1, 1.25), at(E + 4.6, -3.4, 1.15), at(-E - 5.2, 6, 1.1), at(5, -E - 6, 1)], {}, near));
    root.add(calm(trees("round", [at(E + 7.5, -1, 1), at(-16, -E - 6, 1.2), at(-22, -E - 9.5, 1.2), at(15.5, -25, 1.3), at(-3.4, -29.5, 1.2), at(5.6, -30.5, 1.1), at(-19, -31, 1.3), at(34, -26, 1.4)], {}, far, 6)));
    root.add(trees("round", [at(E + 7.6, -10.5, 1.05), at(-E - 2.2, -8.2, 0.85)], { dark: "#b8557f", light: "#ffc0d6" }, near, 4));
    root.add(calm(trees("tall", [at(16.6, -E - 14.5), at(17.9, -E - 15.3), at(16.9, -E - 16.6, 0.9), at(-33, -E - 11, 1.3), at(-31, -E - 11.2, 1.2)], {}, far)));
    root.add((light ? calm : <T extends THREE.Object3D>(o: T) => o)(trees("bush", [at(-E - 1.4, 3.6, 0.9), at(-E - 2.4, 4.6, 1.15), at(E + 1.2, 1, 0.9), at(E + 1.5, -2.2, 1.05), at(-6.5, E + 1.6, 0.9), at(7.2, E + 1.2, 1), at(-E - 0.9, -3.6, 0.8), at(2.6, -E - 1.6, 0.9)], { dots: "#ff5f6d" }, light ? 0.26 : 0.5)));
    root.add(rocks([at(PX - 3.4, PZ + 1.6, 0.7), at(PX - 2.5, PZ + 2.3, 0.45), at(PX + 3.6, PZ + 1.2, 0.6), at(PX - 2.6, PZ - 2.2, 0.5), at(-E - 1.1, 0.8, 0.6), at(-E - 1.7, 1.5, 0.38), at(8.5, -E - 1.6, 0.6)], "#a3a3ad", 3, "#86ad58"));

    this.wool = new Flock("sheep", light); this.heads = new Flock("sheephead", light); this.guns = new Flock("shotgun", light); this.hay = new Flock("bale", false, 16); root.add(this.wool.obj, this.heads.obj, this.guns.obj, this.hay.obj);
    // The fence.
    const fence = new THREE.Group(), n = 30, wide = (2 * Math.PI * (r + 0.15)) / n;
    this.at = r; if (this.posts.build(root)) { this.rails.build(root); this.fenced = true; this.wide = wide; this.fence(r); }
    else for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2, b = ((i + 0.5) / n) * Math.PI * 2, R = r + 0.15; put(fence, G.box, mat("#f4eee0"), Math.cos(a) * R, 0.35, Math.sin(a) * R, [0.16, 0.95, 0.16]).rotation.y = -a; for (const h of [0.3, 0.6]) put(fence, G.box, mat("#e6dfcd"), Math.cos(b) * R, h, Math.sin(b) * R, [0.07, 0.12, wide]).rotation.y = -b; }
    root.add(still(fence));
    // The farm is too far away for the shadows of the light, so it does not try.
    const before = root.children.length; this.farm(at); this.garden(at, part); for (const o of root.children.slice(before)) o.traverse((c) => { c.castShadow = false; });
    root.add(skyline("hills", LOOKS.day, { near: 85, far: 150, layers: 4, high: 13, foot: -9 }));

    // Butterflies.
    const wings = new THREE.BufferGeometry(); wings.setAttribute("position", new THREE.Float32BufferAttribute([0, 0, -0.09, 0, 0, 0.09, 0.2, 0, -0.12, 0, 0, 0.09, 0.22, 0, 0.1, 0.2, 0, -0.12], 3)); wings.computeVertexNormals();
    this.flies = new THREE.InstancedMesh(wings, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), 20); this.flies.frustumCulled = false; for (let i = 0; i < 20; i++) this.flies.setColorAt(i, new THREE.Color(["#ffd23e", "#ffffff", "#ff9ac0", "#8fd0ff", "#ffa04a"][Math.floor(i / 2) % 5]));
    this.flies.userData.free = () => { wings.dispose(); (this.flies.material as THREE.Material).dispose(); this.flies.dispose(); }; root.add(this.flies);
    for (let i = 0; i < 8; i++) { const s = new THREE.Mesh(G.box, paint("#fff3b0", 0, true)); s.visible = false; root.add(s); this.shots.push({ m: s, t: 0 }); }
  }
  override dispose(): void { cloudShade.value = 0; }

  /** What grows around the house: a hedge around the garden, long grass and flowers up to the wall. */
  private garden(at: (x: number, z: number) => TreeSpot, part: number): void {
    const [hx, hz, turn] = HOME, c = Math.cos(turn), s = Math.sin(turn), spot = (x: number, z: number) => [hx + x * c + z * s, hz - x * s + z * c] as const, rnd = dice(21), rows: TreeSpot[] = [];
    for (const [x, z, side] of [[-3.5, 4.6, 0], [-2.1, 4.6, 0], [2.1, 4.6, 0], [3.5, 4.6, 0], [-4.4, 3.6, 1], [-4.4, 2.2, 1], [4.4, 3.6, 1], [4.4, 2.2, 1], [4.4, 0.8, 1]] as const) { const [a, b] = spot(x, z); rows.push({ ...at(a, b), turn: turn + (side * Math.PI) / 2, size: 0.8 }); }
    const quiet = (o: THREE.Object3D) => { o.traverse((m) => { m.castShadow = false; }); this.root.add(o); }; quiet(trees("hedge", rows, {}, 0.4));
    const [bx, bz] = spot(-2.9, -1.4), [cx, cz] = spot(2.8, 1.7); quiet(trees("bush", [at(bx, bz), at(cx, cz)].map((t) => ({ ...t, size: 0.7 })), { dots: "#ff8fb4" }, 0.35));
    if (!part) return;
    const green: PlantSpot[] = [], bloom: PlantSpot[] = [], colors = ["#ff8fb4", "#ffd84a", "#ffffff", "#ff6a55", "#b9a0ff"];
    // All along the foot of every wall, so that no wall just ends in the ground.
    const along = (x: number, z: number, t: number, w: number, d: number, open: number) => { const k = Math.cos(t), l = Math.sin(t), n = Math.round((w + d) * 9 * Math.max(0.4, part)); for (let i = 0; i < n; i++) { const u = rnd() * 2 * (w + d), a = u < w ? [u - w / 2, d / 2] : u < w * 2 ? [u - w * 1.5, -d / 2] : u < w * 2 + d ? [w / 2, u - w * 2 - d / 2] : [-w / 2, u - w * 2 - d * 1.5], far = 0.08 + rnd() ** 2 * 0.5, px = a[0] + Math.sign(a[0]) * (Math.abs(a[0]) > w / 2 - 0.01 ? far : 0), pz = a[1] + Math.sign(a[1]) * (Math.abs(a[1]) > d / 2 - 0.01 ? far : 0); if (pz > d / 2 && Math.abs(px) < open) continue; const X = x + px * k + pz * l, Z = z - px * l + pz * k; (x === hx && i % 4 === 0 ? bloom : green).push({ x: X, z: Z, y: this.high(X, Z), s: 0.7 + rnd() * 0.7, ...(x === hx && i % 4 === 0 ? { color: colors[i % 5] } : {}) }); } };
    along(hx, hz, turn, 4, 5, 0.75); along(BARN[0], BARN[1], BARN[2], 6, 7, 1.5); along(SILO[0], SILO[1], 0, 2.5, 2.5, 0); along(MILL[0], MILL[1], MILL[2], 3.4, 3.4, 0.5);
    this.root.add(grass(green, { color: "#5f8a3c", tip: "#a9c95e", high: 0.42, wide: 0.06, blades: 6, seed: 8 }), flowers(bloom, 0.42));
  }
  /** A strip that follows the land. */
  private path(curve: THREE.CatmullRomCurve3, wide: number, material: THREE.Material): THREE.Mesh {
    const n = 120, at: number[] = [], index: number[] = [];
    for (let i = 0; i <= n; i++) { const p = curve.getPoint(i / n), d = curve.getTangent(i / n), w = (wide / 2) * (0.88 + 0.12 * Math.sin(i * 1.1)); for (let k = 0; k <= 4; k++) { const s = (k / 2 - 1) * w, x = p.x - d.z * s, z = p.z + d.x * s; at.push(x, this.high(x, z) + 0.05 - (k % 4 ? 0 : 0.08), z); } if (i < n) for (let k = 0; k < 4; k++) { const a = i * 5 + k; index.push(a, a + 1, a + 5, a + 1, a + 6, a + 5); } }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(at, 3)); g.setIndex(index); g.computeVertexNormals();
    const o = new THREE.Mesh(g, material); o.receiveShadow = true; o.userData.free = () => g.dispose();
    return o;
  }
  /** A barn with a silo, a farmhouse, a windmill, hay, and a tractor that never stops. */
  private farm(at: (x: number, z: number) => TreeSpot): void {
    const things = new THREE.Group(), red = surface("wood", { color: "#c2473c", size: 0.36 }), white = surface("paint", { color: "#fbf3e4" }), roof = surface("wood", { color: "#8a6a70", size: 0.5, turn: Math.PI / 2 }), tile = surface("bricks", { color: "#d06a4a", size: 0.5 }), plaster = surface("plaster", { color: "#fff3dc", second: "#c99a78", foot: at(HOME[0], HOME[1]).y! }), white2 = surface("plaster", { color: "#fff3dc", second: "#c99a78", foot: at(MILL[0], MILL[1]).y! }), wood = surface("wood", { color: "#9a6c46" });
    const own: THREE.BufferGeometry[] = [], group = (x: number, z: number, turn: number) => { const g = new THREE.Group(); g.position.set(x, at(x, z).y! - 0.15, z); g.rotation.y = turn; things.add(g); return g; };
    const add = (to: THREE.Object3D, geo: THREE.BufferGeometry, mt: THREE.Material, x: number, y: number, z: number) => put(to, geo, mt, x, y, z);
    /** Walls with a pointed end, and a roof on it. */
    const house = (to: THREE.Object3D, w: number, d: number, h: number, up: number, wall: THREE.Material, top: THREE.Material) => {
      const s = new THREE.Shape(); s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(w / 2, h); s.lineTo(0, h + up); s.lineTo(-w / 2, h); s.closePath();
      const g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false }).translate(0, 0, -d / 2); g.setAttribute("edge", new THREE.Float32BufferAttribute(new Float32Array(g.getAttribute("position").count), 1)); own.push(g); add(to, g, wall, 0, 0, 0);
      const long = Math.hypot(w / 2, up) + 0.45, tilt = Math.atan2(up, w / 2);
      for (const k of [-1, 1]) { const o = add(to, bevel(long, 0.18, d + 0.7, 0.05), top, k * (Math.cos(tilt) * long / 2 - 0.02), h + up - Math.sin(tilt) * long / 2 + 0.12, 0); o.rotation.z = -k * tilt; for (const e of [-1, 1]) { const b = add(to, bevel(long, 0.22, 0.1, 0.02), white, k * (Math.cos(tilt) * long / 2), h + up - Math.sin(tilt) * long / 2 + 0.03, e * (d / 2 + 0.36)); b.rotation.z = -k * tilt; } }
    };
    const barn = group(...BARN); house(barn, 6, 7, 3, 2.4, red, roof);
    add(barn, bevel(2.6, 2.6, 0.12), white, 0, 1.3, 3.5); add(barn, bevel(2.3, 2.35, 0.14), red, 0, 1.22, 3.52); for (const t of [-1, 1]) add(barn, bevel(0.16, 3.1, 0.1, 0.02), white, 0, 1.25, 3.6).rotation.z = t * 0.76; add(barn, bevel(1.1, 1.1, 0.12), white, 0, 3.7, 3.5); add(barn, bevel(0.85, 0.85, 0.14), mat("#4a2f38"), 0, 3.7, 3.52); for (const x of [-3, 3]) for (const z of [-3.5, 3.5]) add(barn, bevel(0.2, 3, 0.2, 0.03), white, x, 1.5, z);
    const silo = group(...SILO); add(silo, puck(1.35, 5.4, 0.05, 24), surface("metal", { color: "#c4ced8" }), 0, 2.7, 0); add(silo, G.half, mat("#d9574a", { rough: 0.45 }), 0, 5.4, 0).scale.set(1.4, 1.05, 1.4); for (const y of [1.2, 2.8, 4.4]) add(silo, puck(1.39, 0.12, 0.03, 24), white, 0, y, 0);
    const home = group(...HOME); house(home, 4, 5, 2.4, 1.9, plaster, tile); add(home, bevel(0.6, 1.8, 0.6), surface("bricks", { color: "#a8584a" }), 1.1, 4.2, -1);
    // A door with a frame, a step and a small roof, windows with shutters and flowers, and one in the attic.
    const blue = surface("wood", { color: "#3f86ad", size: 0.2, turn: Math.PI / 2 }), step = surface("tiles", { color: "#cbbfae", size: 0.6 }), panes = mat("#ffdf9a", { glow: 0.35 });
    add(home, bevel(1.24, 2.05, 0.14, 0.03), white, 0, 1.08, 2.5); add(home, bevel(0.94, 1.8, 0.14, 0.02), blue, 0, 1.02, 2.54); add(home, bevel(0.5, 0.42, 0.06, 0.01), panes, 0, 1.52, 2.6); add(home, G.ball, mat("#f0c050", { metal: 0.5, rough: 0.3 }), 0.34, 0.98, 2.66).scale.setScalar(0.06); add(home, bevel(1.5, 0.22, 0.75, 0.04), step, 0, 0.14, 2.92); add(home, bevel(1.2, 0.12, 0.45, 0.03), step, 0, 0.05, 3.42);
    for (const k of [-1, 1]) { const o = add(home, bevel(0.98, 0.09, 0.85, 0.03), tile, k * 0.41, 2.42, 2.86); o.rotation.z = -k * 0.5; add(home, bevel(0.09, 0.7, 0.09, 0.02), white, k * 0.62, 1.95, 3).rotation.x = 0.7; }
    const pane = (x: number, y: number, w: number, h: number, shutters: boolean) => {
      add(home, bevel(w + 0.22, h + 0.22, 0.12, 0.03), white, x, y, 2.5); add(home, bevel(w, h, 0.14, 0.02), panes, x, y, 2.52); add(home, bevel(0.05, h, 0.17, 0.01), white, x, y, 2.53); add(home, bevel(w, 0.05, 0.17, 0.01), white, x, y + h * 0.12, 2.53);
      if (!shutters) return; for (const k of [-1, 1]) add(home, bevel(w * 0.5, h + 0.12, 0.07, 0.02), blue, x + k * (w * 0.78 + 0.1), y, 2.55); add(home, bevel(w + 0.3, 0.2, 0.28, 0.03), wood, x, y - h / 2 - 0.16, 2.66); for (let i = 0; i < 5; i++) add(home, G.low, mat(["#ff6a7a", "#ffd84a", "#ff8fb4", "#ffffff", "#ff6a7a"][i]), x + (i - 2) * w * 0.24, y - h / 2 - 0.01 + (i % 2) * 0.05, 2.7).scale.setScalar(0.09);
    };
    pane(-1.22, 1.45, 0.52, 0.74, true); pane(1.22, 1.45, 0.52, 0.74, true); pane(0, 3.15, 0.55, 0.6, false); for (const z of [-1.2, 1.2]) { add(home, bevel(0.12, 1, 1.1), white, -2, 1.35, z); add(home, bevel(0.14, 0.78, 0.86), mat("#8fb6d0", { rough: 0.2 }), -2.02, 1.35, z); }
    const mill = group(...MILL); add(mill, puck(1.15, 5.4, 0.05, 12, 1.9), white2, 0, 2.7, 0); add(mill, puck(1.95, 0.5, 0.05, 12), tile, 0, 0.25, 0); add(mill, G.half, mat("#b5533f"), 0, 5.35, 0).scale.set(1.3, 1.2, 1.3); add(mill, bevel(0.8, 1.4, 0.12), wood, 0, 1.1, 1.82); add(mill, bevel(0.5, 0.6, 0.12), mat("#4a3a48"), 0, 3.4, 1.4);
    const wing = new THREE.Group(); for (let i = 0; i < 4; i++) { const w = new THREE.Group(); w.rotation.z = (i * Math.PI) / 2; put(w, bevel(0.12, 3.6, 0.1, 0.02), wood, 0, 1.9, 0); put(w, bevel(0.8, 2.7, 0.04, 0.01), white, 0.44, 2.2, 0); for (let k = 0; k < 5; k++) put(w, bevel(0.86, 0.05, 0.07, 0.01), wood, 0.44, 1 + k * 0.6, 0.02); wing.add(w); } put(wing, puck(0.26, 0.3, 0.05, 12), wood, 0, 0, 0).rotation.x = Math.PI / 2; this.sails.add(still(wing));
    this.sails.position.set(19.5 + Math.sin(-0.5) * 1.75, at(19.5, -20).y! + 5.2, -20 + Math.cos(-0.5) * 1.75); this.sails.rotation.order = "YXZ"; this.sails.rotation.y = -0.5; this.root.add(this.sails);
    for (const [x, z] of [[-14.4, -19.6], [-3.9, -22.6], [22, -27], [25, -30], [-27, -28]] as const) { const y = at(x, z).y! + 0.05; if (!model(things, "bale", [], x, y, z, 1.15, x)) put(things, G.tube, mat("#e0b955"), x, y + 0.8, z, [0.8, 1.3, 0.8]).rotation.set(Math.PI / 2, 0, x); }
    const all = still(things); all.traverse((c) => { c.castShadow = false; }); this.root.add(all); own.forEach((g) => g.dispose());
    const t = new THREE.Group(), green = mat("#3f9a4c", { rough: 0.4 }), black = mat("#2b2830", { rough: 0.9 }), yellow = mat("#ffd23e"); put(t, bevel(1.5, 0.6, 0.8, 0.08), green, 0.35, 0.95, 0); put(t, bevel(0.9, 0.9, 1, 0.08), mat("#bfe3ee", { rough: 0.2 }), -0.55, 1.6, 0); put(t, bevel(1.05, 0.1, 1.15, 0.04), green, -0.55, 2.1, 0); put(t, bevel(0.95, 0.6, 1.05, 0.06), green, -0.55, 0.95, 0); put(t, puck(0.05, 0.7, 0.01, 8), black, 0.75, 1.5, 0.2); for (const z of [-0.62, 0.62]) { for (const [x, k] of [[-0.6, 0.68], [0.8, 0.42]]) { put(t, puck(k, 0.3, 0.06, 18), black, x, k, z).rotation.x = Math.PI / 2; put(t, puck(k * 0.5, 0.33, 0.02, 12), yellow, x, k, z).rotation.x = Math.PI / 2; } } put(t, bevel(2, 0.7, 1.2, 0.05), wood, -2.6, 0.95, 0); put(t, bevel(1.9, 0.4, 1.1, 0.15), mat("#e3bd58"), -2.6, 1.4, 0); for (const z of [-0.62, 0.62]) put(t, puck(0.4, 0.2, 0.04, 16), black, -2.6, 0.4, z).rotation.x = Math.PI / 2;
    const tr = still(t); tr.traverse((c) => { c.castShadow = false; }); this.tractor.add(tr); this.root.add(this.tractor);
    this.smoke = [home.position.x + 1.3, home.position.y + 5.4, home.position.z - 1];
  }
  private smoke: [number, number, number] = [0, 0, 0];
  private puff = 0;
  private stormy = 0;
  private fenced = false; private wide = 1; private at = 0;
  /** Puts the fence around an arena of this size. */
  private fence(r: number): void { const k = this.wide * (r / this.madeFor); this.at = r; this.posts.spread(r + 0.15); this.rails.spread(r + 0.15, (o) => { o.scale.z = k; }); }
  /** In the last part the fence walks inwards, with dust at its feet. */
  private close(dt: number): void {
    const s = this.k.state(), r = s.phase === "playing" || s.phase === "results" ? s.r : this.madeFor; if (!this.fenced || Math.abs(r - this.at) < 0.004) return;
    if (r < this.at && dt > 0) for (let i = 0; i < 2; i++) if (Math.random() < dt * 30) { const a = Math.random() * 6.283; this.k.fx.dust(Math.cos(a) * (r + 0.2), Math.sin(a) * (r + 0.2), 2, { color: "#d9c49a", a: a, cone: 1.4, size: 0.4 }); }
    this.fence(this.at + (r - this.at) * (Math.abs(r - this.at) > 1 ? 1 : Math.min(1, dt * 10)));
  }
  private posts = new Circle("post", 30);
  private rails = new Circle("rail", 30, 0.5);

  /** Sheep and bales in a few draw calls, however many there are. */
  private wool!: Flock; private heads!: Flock; private guns!: Flock; private hay!: Flock;
  override thing(t: Thing): THREE.Object3D {
    const g = new THREE.Group();
    if (t.kind === "bale") {
      if (this.hay.ok) return g;
      const roll = new THREE.Group();
      put(roll, G.tube, mat("#e0b955"), 0, 0.72, 0, [0.72, 1.25, 0.72]).rotation.x = Math.PI / 2;
      put(roll, G.tube, mat("#c99b3c"), 0, 0.72, 0, [0.52, 1.28, 0.52]).rotation.x = Math.PI / 2;
      put(roll, G.tube, mat("#e8c76c"), 0, 0.72, 0, [0.3, 1.3, 0.3]).rotation.x = Math.PI / 2;
      return still(roll);
    }
    const body = new THREE.Group(), head = new THREE.Group(), holder = new THREE.Group();
    head.position.set(0.56, 0.82, 0); holder.position.set(0.05, 1.22, 0);
    if (this.wool.ok) head.scale.setScalar(1.12); else this.simple(body, head, holder);
    const mark = sprite(1); mark.position.y = 2.1;
    body.add(head, holder); g.add(body, mark);
    g.userData = { body, head, holder, mark, jump: 0, a: t.a, x: 0, y: 0, squash: 0 };
    return g;
  }
  /** A sheep without the models. */
  private simple(g: THREE.Group, head: THREE.Group, holder: THREE.Group): void {
    const wool = new THREE.Group(), white = mat("#f7f3ea", { rough: 1 }), dark = mat("#3b3440");
    put(wool, G.low, white, -0.05, 0.62, 0, [0.52, 0.42, 0.42]);
    for (const [x, y, z, s] of [[-0.42, 0.68, 0.12, 0.26], [-0.4, 0.62, -0.18, 0.25], [0.24, 0.74, 0.2, 0.25], [0.24, 0.74, -0.2, 0.25], [-0.08, 0.92, 0.12, 0.27], [-0.12, 0.9, -0.14, 0.26], [0, 0.56, 0.34, 0.24], [0, 0.56, -0.34, 0.24], [-0.6, 0.66, 0, 0.16]]) put(wool, G.low, white, x, y, z, s);
    for (const [x, z] of [[-0.3, 0.2], [-0.3, -0.2], [0.25, 0.2], [0.25, -0.2]]) put(wool, G.tube, dark, x, 0.15, z, [0.07, 0.35, 0.07]);
    g.add(still(wool));
    const face = new THREE.Group();
    put(face, G.ball, dark, 0.1, 0, 0, [0.27, 0.22, 0.2]);
    put(face, G.low, white, -0.02, 0.17, 0, 0.17);
    for (const s of [-1, 1]) { put(face, G.ball, dark, -0.04, 0.03, s * 0.24, [0.07, 0.05, 0.14]); put(face, G.ball, mat("#ffffff", { rough: 0.3 }), 0.27, 0.07, s * 0.1, 0.075, false); put(face, G.ball, mat("#141018"), 0.33, 0.07, s * 0.1, 0.036, false); }
    head.add(still(face));
    // The shotgun lies on its back.
    const gun = new THREE.Group();
    for (const s of [-0.05, 0.05]) put(gun, G.tube, mat("#59606f", { metal: 0.5, rough: 0.35 }), 0.36, 0, s, [0.05, 0.95, 0.05]).rotation.z = Math.PI / 2;
    put(gun, G.box, mat("#8a5530"), -0.32, -0.05, 0, [0.55, 0.16, 0.11]);
    holder.add(still(gun));
  }
  override moveThing(t: Thing, o: THREE.Object3D, dt: number): void {
    if (t.kind === "bale") { if (this.hay.ok) { o.updateMatrixWorld(); this.hay.put(o.matrixWorld); } return; }
    const u = o.userData, me = t.target === this.k.me, body = u.body as THREE.Group, M = this.k.marks, S = this.k.content().sheep.main;
    if (t.n === SCARED && t.v <= S.fixed) u.a = t.a;
    else u.a += Math.atan2(Math.sin(t.a - u.a), Math.cos(t.a - u.a)) * Math.min(1, dt * 14);
    body.rotation.y = -u.a;
    if (this.hop.delete(t)) u.jump = 1;
    u.jump = Math.max(0, u.jump - dt * 2.4);
    // New ones come over the fence in one big jump. And at the end all of them shoot in the air.
    if (this.leap.delete(t)) u.leap = 1; u.leap = Math.max(0, (u.leap ?? 0) - dt * 1.5);
    const over = this.k.state().phase === "results"; if (over && (u.salute = (u.salute ?? Math.random() * 1.5) - dt) < 0) { u.salute = 0.7 + Math.random() * 1.1; u.jump = 1; const F = this.k.fx; F.sparks(t.x, 2.2, t.y, 8, "#ffd08a", { speed: 4, up: 13, life: 0.35 }); F.star(t.x, 2.3, t.y, 0.7, "#ffd86a", 0.12); F.burst(t.x, 3, t.y, 7, ["#ff5a6a", "#ffd23e", "#5fc8ff", "#ffffff"][Math.floor(Math.random() * 4)], { speed: 3, up: 7, size: 0.34, life: 1.1 }); play("shot", 0.22, 1.8 + Math.random() * 0.5); }
    const eats = t.n === EATS ? 1 : 0; u.eat = (u.eat ?? eats) + (eats - (u.eat ?? eats)) * Math.min(1, dt * 9);
    // Wool is wider than what the rules count with, so a sheep makes room for hay, for others and for people.
    let ax = 0, ay = 0; const away = (x: number, y: number, r: number) => { const dx = t.x + ax - x, dy = t.y + ay - y, d = Math.hypot(dx, dy) || 0.01; if (d < r) { ax += (dx / d) * (r - d); ay += (dy / d) * (r - d); } };
    for (let i = 0; i < 2; i++) for (const q of this.k.state().things.values()) if (q !== t) { if (q.kind === "bale") away(q.x, q.y, 1.72); else if (i === 0) { const dx = t.x - q.x, dy = t.y - q.y, d = Math.hypot(dx, dy) || 0.01; if (d < 1.55) { ax += (dx / d) * (1.55 - d) * 0.5; ay += (dy / d) * (1.55 - d) * 0.5; } } }
    const k = Math.min(1, dt * 12); u.x += (ax - u.x) * k; u.y += (ay - u.y) * k; body.position.x = u.x; body.position.z = u.y;
    const scared = t.n === SCARED, fear = scared ? 1 - Math.min(1, t.v / Math.max(0.1, S.fright)) : 0, walk = Math.sin(this.time * 9 + t.x * 3);
    body.position.y = Math.sin(u.jump * Math.PI) * 0.9 + (t.n === CALM ? Math.abs(walk) * 0.05 : 0) + Math.sin(u.leap * Math.PI) * 2.6;
    // It crouches before the shot, and the kick stretches it.
    const tall = scared ? 1 - fear * 0.2 : 1 + Math.sin(u.jump * Math.PI) * 0.22 - Math.max(0, 0.25 - Math.abs(u.jump - 0.08)) * 0.6; body.scale.set(1 / Math.sqrt(tall), tall, 1 / Math.sqrt(tall));
    body.rotation.z = scared ? Math.sin(this.time * 60) * 0.07 : u.jump * 0.35; body.rotation.x = t.n === CALM ? walk * 0.05 : 0;
    u.head.rotation.z = (t.n === EMPTY ? -0.5 : scared ? 0.16 : 0) - u.eat * (0.85 + Math.sin(this.time * 7 + t.x * 5) * 0.12); u.head.position.y = 0.82 - u.eat * 0.34; u.head.position.x = 0.56 + u.eat * 0.1;
    u.holder.rotation.z = over ? 1.35 : t.n === EMPTY ? 0.5 : -u.eat * 0.12;
    if (this.wool.ok) { o.updateMatrixWorld(); this.wool.put(body.matrixWorld); this.heads.put(u.head.matrixWorld); this.guns.put(u.holder.matrixWorld); }
    u.mark.visible = !over && (scared || (t.n === CALM && me)); u.mark.position.x = u.x; u.mark.position.z = u.y;
    if (u.mark.visible) { u.mark.material = scared ? sign("!!", "#ff5a4b") : sign("!", "#ffd23e"); u.mark.scale.setScalar(scared ? 1.5 + Math.sin(this.time * 40) * 0.15 : 0.9); u.mark.position.y = 2.1 + body.position.y; }
    const state = this.k.state(), self = state.players.get(this.k.me);
    if (state.phase !== "playing" || t.n === EMPTY) return;
    const ready = self?.alive && self.meter <= 0 && state.timer >= S.calm && Math.hypot(self.x - t.x, self.y - t.y) < S.shout;
    const x = t.x + u.x, z = t.y + u.y, c = Math.cos(t.a), sn = Math.sin(t.a);
    // Gold means the sheep sees your face. Mint means it will shoot away from you.
    if (ready && t.n === CALM) {
      const bad = inFront(t, self, S.face) || me;
      M.ring(x, z, 0.96, bad ? "#ff8c35" : "#45ffb3", { width: 0.16 });
      if (!bad) M.line(x - c * 1.65, z - sn * 1.65, x - c * 0.45, z - sn * 0.45, "#45ffb3", { width: 0.26 });
    }
    if (scared && ready && t.v <= S.blink) {
      u.mark.material = sign("BOO!", "#3fd68a"); u.mark.scale.set(3, 1.5, 1);
      M.ring(x, z, 1.14, "#3fd68a", { width: 0.14, urgent: 1 });
    }
    if (!scared && (t.n !== CALM || !t.target)) return;
    const ray = shotLine(state, t, sizeOf(this.k.content().world.main), S.range, S.spread);
    const along = t.x * c + t.y * sn, side = t.x * sn - t.y * c;
    const edge = Math.sqrt(Math.max(0, state.r ** 2 - side ** 2)) - along;
    const far = Math.min(edge, ray.far, scared || me || ready ? S.range : 2.6);
    const mine = ray.hit === this.k.me, color = scared ? mine ? "#ff271b" : "#ff752e" : me ? "#ff5a3a" : ready ? "#37da98" : "#7a3b26";
    if (far > 0.8) M.line(x + c * 0.65, z + sn * 0.65, t.x + c * far, t.y + sn * far, color,
      { width: scared ? 0.26 : me || ready ? 0.16 : 0.1, urgent: scared ? fear : 0, alpha: scared || me || ready ? 0.94 : 0.4 });
    const victim = scared && ray.hit && this.k.actor(ray.hit);
    if (victim) M.ring(victim.x, victim.y, 0.96 - fear * 0.12, color, { width: 0.16, urgent: 1 });
  }

  override threats(): { x: number; y: number; color: string }[] {
    const s = this.k.state(), C = this.k.content().sheep.main, radius = sizeOf(this.k.content().world.main);
    return [...s.things.values()].filter((t) => t.kind === "sheep" && t.n === SCARED && shotLine(s, t, radius, C.range, C.spread).hit === this.k.me)
      .map((t) => ({ x: t.x, y: t.y, color: "#ff2f26" }));
  }
  override update(dt: number): void {
    super.update(dt);
    const state = this.k.state(), self = state.players.get(this.k.me), actor = this.k.actor(this.k.me), C = this.k.content().sheep.main;
    if (self?.alive && actor && state.phase === "playing" && state.timer >= C.calm) {
      const ready = Math.max(0, 1 - self.meter / C.shoutPause);
      this.k.marks.ring(actor.x, actor.y, C.shout, "#fffaca", { width: 0.08, alpha: 0.12 + ready * 0.55 });
    }
    const t = this.time, o = this.o; for (const f of [this.wool, this.heads, this.guns, this.hay]) f.draw();
    this.close(dt); this.sails.rotation.z = t * 0.7;
    // Up and down between the fields, on a long round.
    const a = t * 0.12, x = -12 + Math.cos(a) * 17, z = -30.5 + Math.sin(a) * 2.6 - Math.cos(a * 2) * 1, y = this.high(x, z);
    this.tractor.position.set(x, y + 0.05 + Math.sin(t * 17) * 0.015, z); this.tractor.rotation.y = Math.atan2(-Math.cos(a) * 2.6 - Math.sin(a * 2) * 2, -Math.sin(a) * 17);
    if ((this.puff -= dt) < 0) { this.puff = 0.22; const F = this.k.fx; F.smoke(...this.smoke, 1, "#f4f0ea", { speed: 0.25, up: 1.2, size: 0.8, life: 2.6, alpha: 0.6 }); F.smoke(x + 0.5, y + 2, z, 1, "#8c8790", { speed: 0.3, up: 1.4, size: 0.45, life: 1, alpha: 0.6 }); }
    for (let i = 0; i < 20; i += 2) {
      const s = i * 5.3, R = 4 + (i % 7) * 2, bx = Math.cos(s + t * 0.11) * R + Math.sin(t * 1.3 + s) * 0.9, bz = Math.sin(s * 1.7 + t * 0.09) * R + Math.cos(t * 1.1 + s) * 0.9, by = Math.max(0, this.high(bx, bz)) + 0.8 + Math.sin(t * 2.1 + s) * 0.35, flap = 0.25 + Math.abs(Math.sin(t * 13 + s)) * 1.1;
      for (const k of [0, 1]) { o.position.set(bx, by, bz); o.rotation.set(0, s + t * 0.6 + k * Math.PI, 0); o.rotateZ(flap); o.scale.setScalar(0.85); o.updateMatrix(); this.flies.setMatrixAt(i + k, o.matrix); }
    }
    this.flies.instanceMatrix.needsUpdate = true;
    for (const p of this.k.state().things.values()) if (p.kind === "sheep") feet.add(p.x, p.z, p.y, 0.7); else if (p.kind === "bale") feet.add(p.x, p.z, p.y, 0.9);
    for (const s of this.shots) { s.t = Math.max(0, s.t - dt * 9); s.m.visible = s.t > 0; s.m.material.opacity = s.t; }
  }
  override event(f: Fx): boolean {
    if (f.k !== "do") return false;
    const F = this.k.fx, mine = f.id === this.k.me, near = 0.3 + this.k.near(f.x, f.y) * 0.5;
    if (f.what === "shout" && mine) this.loud = this.k.state().timer;
    if (f.what === "wake") { sound("plop", crowded(near * 0.7), 1.9); F.star(f.x, 1.7, f.y, 0.5, "#ffffff", 0.14); }
    if (f.what === "hop") { play("dash", near + 0.2, 0.7); F.dust(f.x, f.y, 8, { color: "#cdbb7d", speed: 4 }); for (const o of this.k.state().things.values()) if (o.kind === "sheep" && Math.hypot(o.x - f.x, o.y - f.y) < 1.2) this.leap.add(o); }
    if (f.what === "revenge") { sound("ding", mine ? 1 : 0.6, 1.4); F.ring(f.x, f.y, 2.2, "#fff1a8", 0.6); F.burst(f.x, 1, f.y, 14, "#ffe37a", { speed: 4, up: 6, size: 0.22, life: 0.7, glow: 1.5 }); }
    if (f.what === "shout") { F.flash(f.x, f.y, this.k.content().sheep.main.shout, "#ffffff", 0.3); play("boo", mine ? 0.9 : near * 0.6); this.k.actor(f.id)?.hero.act("throw"); }
    if (f.what === "chain") { sound("plop", crowded(near * 0.8), 1.5); F.star(f.x, 1.5, f.y, 0.7, "#ffffff", 0.16); F.burst(f.x, 0.9, f.y, 12, "#ffffff", { speed: 4, up: 4, size: 0.24, life: 0.7 }); }
    if (f.what === "seen" || f.what === "quiet" || f.what === "nobody") { if (mine) { this.told = { what: f.what, at: this.time }; if (f.what === "nobody") sound("plop", 0.8, 0.5); } return true; }
    if (f.what === "flip") { sound("whoom", near + 0.2, 1.7); sound("ding", mine ? 1 : 0.4, 1.6); F.ring(f.x, f.y, 2, "#3fd68a", 0.35); F.star(f.x, 1.3, f.y, 1.4, "#c8ffe0", 0.18); if (mine) { F.shake(0.2); this.told = { what: "flip", at: this.time }; } }
    if (f.what === "close") { this.stormy = this.time; sound("whoom", 0.8, 0.8); F.shake(0.2); }
    if (f.what === "salvo") { sound("ding", 0.8, 0.6); }
    if (f.what === "scared") play("wall", near * 0.7, 1.6);
    if (f.what === "shot") {
      const s = this.shots.sort((a, b) => a.t - b.t)[0];
      s.t = 1; s.m.position.set(f.x + (Math.cos(f.a) * f.n) / 2, 1, f.y + (Math.sin(f.a) * f.n) / 2); s.m.rotation.y = -f.a; s.m.scale.set(f.n, 0.05, 0.05);
      const mx = f.x + Math.cos(f.a) * 0.9, mz = f.y + Math.sin(f.a) * 0.9; F.sparks(mx, 1.15, mz, 16, "#ffd08a", { a: f.a, cone: 0.6, speed: 15, up: 2, life: 0.3 }); F.star(mx, 1.2, mz, 0.9, "#ffd86a", 0.12); F.glow(mx, 1.2, mz, 2.2, "#ffb04a", 0.16); for (let i = 0; i < 4; i++) F.smoke(mx + Math.cos(f.a) * i * 0.3, 1.2, mz + Math.sin(f.a) * i * 0.3, 2, "#f6f1e6", { a: f.a, cone: 0.8, speed: 6, up: 1.2, size: 0.5 - i * 0.08, life: 0.6 }); for (let d = 1; d < f.n; d += 0.8) F.sparks(f.x + Math.cos(f.a) * d, 1.1, f.y + Math.sin(f.a) * d, 1, "#ffe09a", { a: f.a, cone: 0.3, speed: 16, up: 1, life: 0.16 }); this.k.fx.dust(f.x - Math.cos(f.a) * 0.4, f.y - Math.sin(f.a) * 0.4, 3);
      F.burst(f.x - Math.cos(f.a) * 0.3, 0.9, f.y - Math.sin(f.a) * 0.3, 14, "#fbf6ea", { a: f.a + Math.PI, cone: 2.6, speed: 5, up: 4, size: 0.3, life: 0.7, gravity: 8, kind: "wool" });
      F.shake(0.2 * near); play("shot", mine ? 1 : near * 0.8, 2.2);
      for (const [, o] of [...this.k.state().things].filter(([, t]) => t.kind === "sheep" && Math.hypot(t.x - f.x, t.y - f.y) < 0.8)) this.hop.add(o);
    }
    return true;
  }
  /** What just happened to you, for the line below the clock. */
  private told = { what: "", at: -9 };
  private hop = new Set<Thing>(); private leap = new Set<Thing>(); private loud = 0;
  /** The rules count from the last shout. */
  private get still(): number { const s = this.k.state(), C = this.k.content().sheep.main; if (s.timer < this.loud) this.loud = 0; return s.timer - Math.max(this.loud, C.calm) - C.quiet; }
  override haunt(): [string, string] { return ["Boo!", "Scare a sheep. If it hits somebody, you are back"]; }
  override buttons(): [string, string] { return ["Boo!", "Dodge"]; }
  override how(): [string, string] { return ["Scare the sheep near you", "Dodge a shot"]; }
  override ready(p: Player, b: 0 | 1): number {
    const C = this.k.content().sheep.main;
    return b ? super.ready(p, 0) : this.k.state().timer < C.calm ? 0 : 1 - p.meter / C.shoutPause;
  }
  override status(p?: Player): string {
    if (!p?.alive) return "";
    const s = this.k.state();
    const C = this.k.content().sheep.main, left = C.time - s.timer;
    if (this.time - this.told.at < 1.3) return { seen: "It saw you! Shout from behind", quiet: "Too quiet! Shout near a sheep", nobody: "Nobody heard that", flip: "You turned it around!" }[this.told.what] ?? "";
    if (this.threats().length) return p.meter > 0 ? "Dodge!" : "Dodge or shout on BOO!";
    if (s.phase !== "playing") return ""; if (s.timer < C.calm) return "They are still eating. Get behind one";
    if (left < C.storm && left > C.storm - 5) return "The fence closes in, and all of them shoot!";
    if (this.still > -1.5) return "Too quiet! They look at you. Shout!";
    return s.timer > C.panicFrom && s.timer < C.panicFrom + 4 ? "The sheep get nervous" : "";
  }
}
