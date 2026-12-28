import * as THREE from "three";
import { solid } from "../../../../core/client/device.ts";
import { Lamps } from "../../../../core/client/light.ts";
import type { StudioOptions } from "../../../../core/client/studio.ts";
import type { Mood } from "../../../../core/client/film.ts";
import type { RaceState } from "../../schema.ts";
import type { Drive } from "../../spec.ts";
import { along, heightAt, nearest, spot, type Track } from "../../track.ts";
import type { TrackId } from "../../tracks/index.ts";
import { roadOf, type RoadLook } from "./road.ts";

// Everything that stands still, and the light. One World per race. This is a first rough version: the road is right, the rest is only there to see how fast you go.

export interface Place { mood: Mood; light?: StudioOptions; road: RoadLook; land: string; /** Height of the land or the water. */ low: number; lamp: string; block: string[]; tall: [number, number]; neon: string }
const GROUND = { tarmac: "#565d80", grass: "#4f8a4a", sand: "#c98d55", snow: "#dfe8f5" };
export const PLACES: Record<TrackId, Place> = {
  harbour: { mood: "night", light: { below: "none", look: { power: 3.2, fill: 2, hazeFrom: 70, hazeTo: 440 } }, road: { road: "#636b8c", rubber: "#454c69", kerb: ["#ff4d6d", "#f4f6ff"], ground: GROUND, wall: ["#4b8dff", "#f4f6ff"], tall: 1.15, side: "#23263a" }, land: "#2a3260", low: -0.7, lamp: "#ffb765", block: ["#4a56a0", "#6450a8", "#3a6aa0", "#7a55a0"], tall: [9, 34], neon: "#35e6ff" },
  canyon: { mood: "dusk", light: { below: "none", look: { hazeFrom: 90, hazeTo: 620 } }, road: { road: "#5a4d55", rubber: "#3c333c", kerb: ["#e8503a", "#fff2dc"], ground: { ...GROUND, sand: "#c8794a" }, wall: ["#d8683c", "#9c4530"], tall: 0.9, side: "#8a4a34" }, land: "#b0623d", low: -2, lamp: "#ffd08a", block: ["#b4573a", "#c4693f", "#9c4736", "#a9503a"], tall: [6, 26], neon: "#ffb24a" },
  funfair: { mood: "night", light: { below: "none", look: { power: 3.2, fill: 2.1, hazeFrom: 70, hazeTo: 440 } }, road: { road: "#71649c", rubber: "#53487a", kerb: ["#ffcf3d", "#ff4fa0"], ground: { ...GROUND, tarmac: "#6b4f8f" }, wall: ["#ff5fa8", "#7b4be0"], tall: 1, side: "#5b3a78" }, land: "#14284f", low: -5, lamp: "#ff9ad8", block: ["#e0447c", "#5a4be0", "#2fa7c9", "#f0a030"], tall: [5, 20], neon: "#ffe14a" },
};

export class World {
  readonly obj = new THREE.Group();
  readonly place: Place;
  private lamps = new Lamps(220);
  private lights: THREE.Mesh[] = [];
  private pads: THREE.MeshBasicMaterial;

  constructor(scene: THREE.Scene, from: { track: Track; id: TrackId; rules: Drive }) {
    const { track: t, id, rules } = from, look = (this.place = PLACES[id] ?? PLACES.harbour), main = t.paths[0];
    this.obj.add(roadOf(t, look.road, rules), this.lamps.obj);
    const land = new THREE.Mesh(new THREE.PlaneGeometry(2400, 2400).rotateX(-Math.PI / 2), solid({ color: look.land, roughness: id === "funfair" ? 0.25 : 0.9 })); land.position.y = look.low; land.receiveShadow = true; this.obj.add(land);

    // Lamps, and blocks behind them, so that something goes by.
    let s0 = (id.length * 7919) % 2147483647; const rnd = () => ((s0 = (s0 * 16807) % 2147483647) / 2147483647);
    const posts: THREE.Matrix4[] = [], blocks: { m: THREE.Matrix4; c: string }[] = [], m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
    const clear = (x: number, y: number, r: number) => t.paths.every((p) => { for (let i = 0; i < p.n; i += 3) if (Math.hypot(p.x[i] - x, p.y[i] - y) < r + p.half[i] + Math.max(p.left[i], p.right[i])) return false; return true; });
    for (let s = 0, n = 0; s < t.length; s += 22, n++) {
      const w = spot(main, s), i = nearest(main, s), side = n % 2 ? 1 : -1, lat = side * (main.half[i] + (side > 0 ? main.right[i] : main.left[i]) + 0.8), x = w.x - Math.sin(w.a) * lat, y = w.y + Math.cos(w.a) * lat, z = main.z[i];
      if (!main.hole[i]) { posts.push(new THREE.Matrix4().makeTranslation(x, z + 2.6, y)); if (n < 200) this.lamps.add({ x: x + Math.sin(w.a) * side * 1.2, y: z + 5.6, z: y - Math.cos(w.a) * side * 1.2, color: look.lamp, size: 1.7, pool: 8, floor: z + 0.02, power: 0.75 }); }
      for (const k of [-1, 1]) { const far = 13 + rnd() * 14, wide = 8 + rnd() * 9, l = k * (main.half[i] + 8 + far), bx = w.x - Math.sin(w.a) * l, by = w.y + Math.cos(w.a) * l; if (!clear(bx, by, wide * 0.75 + 1)) continue; const h = look.tall[0] + rnd() ** 2 * (look.tall[1] - look.tall[0]); q.setFromAxisAngle(up, -w.a); blocks.push({ m: m.clone().compose(new THREE.Vector3(bx, look.low + h / 2, by), q, new THREE.Vector3(wide, h, wide * (0.6 + rnd() * 0.6))), c: look.block[Math.floor(rnd() * look.block.length)] }); }
    }
    const poles = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.09, 0.13, 6, 6), solid({ color: "#2c3048" }), posts.length); posts.forEach((x, i) => poles.setMatrixAt(i, x)); poles.frustumCulled = false; this.obj.add(poles);
    const houses = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), solid({ color: "#ffffff", roughness: 0.8 }), blocks.length), c = new THREE.Color(); blocks.forEach((b, i) => { houses.setMatrixAt(i, b.m); houses.setColorAt(i, c.set(b.c)); }); houses.frustumCulled = false; this.obj.add(houses);

    // Strips that push, and the Surge lane.
    this.pads = new THREE.MeshBasicMaterial({ color: new THREE.Color("#25e8ff").multiplyScalar(1.7), side: THREE.DoubleSide });
    for (const p of t.pads) { const g = new THREE.Group(); for (let k = 0; k < 3; k++) { const a = new THREE.Mesh(chevron(3.4), this.pads); a.position.z = k * 1.6 - 1.6; g.add(a); } g.position.set(p.x, p.z + 0.06, p.y); g.rotation.y = -p.a - Math.PI / 2; const pt = t.paths[p.path], i = nearest(pt, p.s), j = Math.max(0, i - 1); g.rotation.order = "YXZ"; g.rotation.x = Math.atan((pt.z[i] - pt.z[j]) / pt.step); this.obj.add(g); }
    const pink = new THREE.MeshBasicMaterial({ color: new THREE.Color("#ff3df0").multiplyScalar(1.5), side: THREE.DoubleSide });
    for (const z of t.surges) for (let d = -z.long / 2; d < z.long / 2; d += 3.4) { const s = z.s + d, w = spot(main, s), lat = z.lat * along(main, main.half, z.s), a = new THREE.Mesh(chevron(d > 0 ? 3.6 : 2.2), pink); a.position.set(w.x - Math.sin(w.a) * lat, heightAt(main, s, lat) + 0.07, w.y + Math.cos(w.a) * lat); a.rotation.y = -w.a - Math.PI / 2; this.obj.add(a); }

    // The line, and the lights above it.
    const w = spot(main, 0), half = main.half[0], gate = new THREE.Group(), dark = solid({ color: "#1c2036" });
    const cells = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial(), Math.floor(half * 2) * 3); let n = 0; for (let a = 0; a < 3; a++) for (let b = 0; b < Math.floor(half * 2); b++) { cells.setMatrixAt(n, m.makeTranslation(b - half + 0.5, 0.05, a - 1)); cells.setColorAt(n++, c.set((a + b) % 2 ? "#f4f6ff" : "#15182a")); } gate.add(cells);
    const beam = new THREE.Mesh(new THREE.BoxGeometry(half * 2 + 6, 1.5, 0.8), dark); beam.position.y = 7.2; gate.add(beam);
    for (const k of [-1, 1]) { const leg = new THREE.Mesh(new THREE.BoxGeometry(0.6, 7, 0.6), dark); leg.position.set(k * (half + 2.7), 3.6, 0); gate.add(leg); }
    for (let k = 0; k < 5; k++) { const l = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.52, 0.3, 20).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: "#2a1520" })); l.position.set((k - 2) * 1.5, 7.2, 0.45); gate.add(l); this.lights.push(l); }
    gate.position.set(w.x, main.z[0], w.y); gate.rotation.y = -w.a - Math.PI / 2; this.obj.add(gate);
    scene.add(this.obj);
  }

  update(state: RaceState, _dt: number): void {
    const on = new THREE.Color("#ff2a3c").multiplyScalar(3), go = new THREE.Color("#35ff6e").multiplyScalar(2.4), off = new THREE.Color("#2a1520"), green = state.stage === "race" && state.clock < 2.5;
    this.lights.forEach((l, i) => (l.material as THREE.MeshBasicMaterial).color.copy(green ? go : state.lights > i ? on : off));
    this.pads.color.set("#25e8ff").multiplyScalar(1.3 + 0.7 * Math.sin(performance.now() / 90));
  }
  dispose(): void { this.obj.removeFromParent(); this.lamps.dispose(); this.obj.traverse((o) => { const m = o as THREE.Mesh; m.geometry?.dispose?.(); }); }
}
function chevron(wide: number): THREE.BufferGeometry { const g = new THREE.BufferGeometry(), h = wide / 2; g.setAttribute("position", new THREE.Float32BufferAttribute([-h, 0, 0.9, 0, 0, -0.5, 0, 0, 0.3, -h, 0, 1.7, h, 0, 0.9, h, 0, 1.7], 3)); g.setIndex([0, 1, 2, 0, 2, 3, 1, 4, 5, 1, 5, 2]); return g; }
