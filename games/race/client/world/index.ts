import * as THREE from "three";
import type { Mood } from "../../../../core/client/film.ts";
import type { StudioOptions } from "../../../../core/client/studio.ts";
import type { RaceState } from "../../schema.ts";
import type { Drive } from "../../spec.ts";
import type { Track } from "../../track.ts";
import type { TrackId } from "../../tracks/index.ts";
import * as canyon from "./canyon.ts";
import * as funfair from "./funfair.ts";
import * as harbour from "./harbour.ts";
import type { Steps } from "./kit.ts";
import { paper } from "./paper.ts";
import { Yard, glowsOf, lanesOf } from "./parts.ts";
import { edgesOf, fenceOf, surfaceOf, type RoadLook } from "./road.ts";

// Everything that stands still, and the light. One World per race. What a place has of its own is in a file with its name; this puts it together.

export interface Place { mood: Mood; light?: StudioOptions; road: RoadLook; /** How bright people are without lamps, and how much the road shines. */ air: number; wet: number; fence: string; tyres: [string, string] }
const cells = () => paper().cells;
const places: Record<TrackId, () => Place> = {
  harbour: () => ({ mood: "night", light: { below: "none", look: harbour.LOOK }, air: 0.34, wet: 1, fence: "#5f6aa6", tyres: ["#f4f6ff", "#ff4d6d"], road: { style: 0, road: "#54586a", kerb: ["#ff3f60", "#f4f6ff"], line: "#eef1ff", ground: { tarmac: "#646a80", grass: "#4f8a4a", sand: "#c98d55", snow: "#dfe8f5" }, wall: { tall: 1.15, color: "#aeb8e6", cap: "#dfe5ff", strip: "#46b8ff", back: "#4d578a", boards: 0.7, fence: true }, deck: { color: "#59649c", leg: "#6a76b0", every: 26 }, sign: cells().turnneon } }),
  canyon: () => ({ mood: "dusk", light: { below: "none", look: canyon.LOOK }, air: 0.8, wet: 0, fence: "#6a4a44", tyres: ["#fff2dc", "#e8503a"], road: { style: 1, road: "#41566a", kerb: ["#e8432f", "#fff2dc"], line: "#fff0d4", ground: { tarmac: "#5a6274", grass: "#8f8a4a", sand: "#e2bd7c", snow: "#dfe8f5" }, wall: { tall: 0.95, color: "#e9d3bb", cap: "#e8503a", back: "#a06a50", boards: 0.4 }, deck: { color: "#8a5a44", leg: "#7a4a36", every: 22 }, sign: cells().turn } }),
  funfair: () => ({ mood: "night", light: { below: "none", look: funfair.LOOK }, air: 0.42, wet: 0.35, fence: "#c8a8ff", tyres: ["#ffd23d", "#ff4fa0"], road: { style: 2, road: "#a5865a", kerb: ["#ff3f7f", "#fff3dc"], line: "#fff3c8", ground: { tarmac: "#8a6a42", grass: "#4f8a4a", sand: "#c98d55", snow: "#dfe8f5" }, wall: { tall: 1, color: "#3a56c8", cap: "#ffe6b0", strip: "#ffc24a", back: "#2c3f98", boards: 0.5 }, deck: { color: "#7a5230", leg: "#f0e6ff", every: 20 }, sign: cells().turn } }),
};

export class World {
  readonly obj = new THREE.Group(); readonly place: Place;
  private yard!: Yard; private lights!: THREE.InstancedMesh; private shown = -2; private time = 0; private color = new THREE.Color(); private work: Steps | null;

  /** Nothing is built yet: `build` does that, all at once or a little in every frame. */
  constructor(from: { track: Track; id: TrackId; rules: Drive }) { this.place = (places[from.id] ?? places.harbour)(); this.work = this.steps(from); }
  /** Goes on until this time, in ms. True when everything is there. */
  build(until = Infinity): boolean { while (this.work) { if (this.work.next().done) this.work = null; else if (performance.now() > until) return false; } return true; }

  private *steps({ track: t, id, rules }: { track: Track; id: TrackId; rules: Drive }): Steps {
    const { place, obj } = this, pier = id === "funfair" ? funfair.pierOf({ main: t.paths[0], t }) : null; yield;
    const high = id === "canyon" ? canyon.shapeOf(t) : pier ? funfair.ground(pier) : harbour.groundOf(t), y = (this.yard = new Yard(t, id.length * 31 + 7, high)); yield;
    // First everything that has lamps, because the road and the walls want to know how much light they get.
    this.lights = this.gate(place); yield; if (id === "canyon") yield* canyon.build(y, high); else if (pier) yield* funfair.build(y, pier); else yield* harbour.build(y);
    const mine = id === "canyon" ? canyon.MINE : null, edges = yield* edgesOf(t, place.road, y.kit, high, { skip: (path, s) => path === 1 && !!mine && s > mine.from + 1 && s < mine.to - 1, low: id === "harbour" ? harbour.low(t) : undefined }); y.ends(edges.ends, place.tyres); yield;
    obj.add(...(yield* surfaceOf(t, place.road, rules, y.light)), ...(yield* y.kit.pieces()), ...y.extra); yield; obj.add(...lanesOf(t), ...glowsOf(y.glows, place.wet)); yield; if (edges.fence.length) obj.add(fenceOf(edges.fence, place.fence)); yield; const crowd = y.people.mesh(y.light, place.air); if (crowd) obj.add(crowd); yield;
    for (const m of y.moving) m(0, 0); obj.traverse((o) => { if (!o.matrixAutoUpdate) o.updateMatrix(); });
  }

  /** The arch at the line, with the five lights that tell when to go. */
  private gate(place: Place): THREE.InstancedMesh {
    const y = this.yard, s = 13, q = y.at(s, 0), k = y.kit, c = paper().cells, dusk = place.mood === "dusk"; y.arch(s, c.start, { high: 9.4, tall: 2.5, glow: dusk ? 0.35 : 0.75, color: dusk ? "#5a3a34" : "#2a3058", lamp: dusk ? "#ffd08a" : "#fff0d0" });
    k.put(q.x, q.y, q.z, q.turn); k.box(-0.7, 7, 0, 0.7, 2.1, 10.2, { color: "#12152c", foot: 1 }, { under: true }); for (const e of [-4, 4]) k.box(-0.3, 9, e, 0.3, 0.6, 0.3, { color: "#12152c" }); for (let i = 0; i < 5; i++) k.box(-1.15, 8.75, (i - 2) * 1.95, 0.5, 0.14, 1.6, { color: "#262b4c", foot: 1 });
    const m = new THREE.InstancedMesh(new THREE.CircleGeometry(0.72, 24), new THREE.MeshBasicMaterial(), 5), o = new THREE.Object3D(); for (let i = 0; i < 5; i++) { const [x, h, z] = k.world(-1.08, 8.02, (i - 2) * 1.95); o.position.set(x, h, z); o.rotation.y = -q.turn - Math.PI / 2; o.updateMatrix(); m.setMatrixAt(i, o.matrix); m.setColorAt(i, this.color.set("#2a1520")); } m.computeBoundingSphere(); this.obj.add(m); return m;
  }

  update(state: RaceState, dt: number): void {
    this.time += dt; for (const m of this.yard.moving) m(this.time, dt);
    const on = state.stage === "race" ? 0 : state.lights; if (on === this.shown) return; this.shown = on; // you go when they go out
    for (let i = 0; i < 5; i++) this.lights.setColorAt(i, on > i ? this.color.set("#ff2036").multiplyScalar(3.4) : this.color.set("#33151f")); this.lights.instanceColor!.needsUpdate = true;
  }
  dispose(): void {
    // A list first: some parts take themselves out of the scene.
    const all: THREE.Object3D[] = []; this.obj.removeFromParent(); this.obj.traverse((o) => all.push(o));
    for (const o of all) { const m = o as THREE.Mesh; if (o.userData.free) (o.userData.free as () => void)(); else { m.geometry?.dispose?.(); if (m instanceof THREE.InstancedMesh) m.dispose(); } }
  }
}
