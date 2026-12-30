import * as THREE from "three";
import type { RaceState } from "../../schema.ts";
import type { Drive } from "../../spec.ts";
import type { Track } from "../../track.ts";
import type { TrackId } from "../../tracks/index.ts";
import { canyon } from "./canyon.ts";
import { funfair } from "./funfair.ts";
import { harbour } from "./harbour.ts";
import { jungle } from "./jungle.ts";
import { airport } from "./airport.ts";
import { siesta } from "./siesta.ts";
import { deep } from "./deep.ts";
import { aisle } from "./aisle.ts";
import { house } from "./house.ts";
import { bath } from "./bath.ts";
import { nap } from "./nap.ts";
import { popup } from "./popup.ts";
import { soup } from "./soup.ts";
import { moon } from "./moon.ts";
import type { Steps } from "./kit.ts";
import { paper } from "./paper.ts";
import { Yard, glowsOf, lanesOf } from "./parts.ts";
import { balanced, type Place, type Site } from "./place.ts";
import { edgesOf, fenceOf, surfaceOf } from "./road.ts";
import { snow } from "./snow.ts";
import { volcano } from "./volcano.ts";

// Everything that stands still, and the light. One World per race. What a place has of its own is in a file with its name (see place.ts); this puts it together.

/** Only functions: nothing of a place is made before somebody drives there. */
const SITES: Record<TrackId, Site> = {
  airport, siesta, canyon, harbour,
  snow, jungle, deep, volcano,
  aisle, house, bath, nap,
  funfair, popup, soup, moon,
};

export class World {
  readonly obj = new THREE.Group(); readonly place: Place; private site: Site;
  private yard!: Yard; private lights!: THREE.InstancedMesh; private shown = -2; private time = 0; private color = new THREE.Color(); private work: Steps | null;

  /** Nothing is built yet: `build` does that, all at once or a little in every frame. */
  constructor(from: { track: Track; id: TrackId; rules: Drive }) { this.site = SITES[from.id] ?? harbour; this.place = balanced(this.site.look()); this.work = this.steps(from); }
  /** Goes on until this time, in ms. True when everything is there. */
  build(until = Infinity): boolean { while (this.work) { if (this.work.next().done) this.work = null; else if (performance.now() > until) return false; } return true; }

  private *steps({ track: t, id, rules }: { track: Track; id: TrackId; rules: Drive }): Steps {
    const { place, obj } = this, plan = this.site.plan(t); yield;
    const y = (this.yard = new Yard(t, id.length * 31 + 7, plan.ground)); y.light.grain = place.grain ?? 0.6; yield;
    // First everything that has lamps, because the road and the walls want to know how much light they get.
    this.lights = this.gate(place); yield; yield* plan.build(y);
    const edges = yield* edgesOf(t, place.road, y.kit, plan.ground, plan.sides); y.ends(edges.ends, place.tyres); yield;
    obj.add(...(yield* surfaceOf(t, place.road, rules, y.light)), ...(yield* y.kit.pieces()), ...y.extra); yield; obj.add(...lanesOf(t), ...glowsOf(y.glows, place.wet)); yield; if (edges.fence.length) obj.add(fenceOf(edges.fence, place.fence)); yield; const crowd = y.people.mesh(y.light, place.air); if (crowd) obj.add(crowd); yield;
    for (const m of y.moving) m(0, 0); obj.traverse((o) => { if (!o.matrixAutoUpdate) o.updateMatrix(); });
  }

  /** The arch at the line, with the five lights that tell when to go. */
  private gate(place: Place): THREE.InstancedMesh {
    const y = this.yard, s = 13, q = y.at(s, 0), k = y.kit, c = paper().cells; y.arch(s, c.start, { high: 9.4, tall: 2.5, ...place.gate });
    k.put(q.x, q.y, q.z, q.turn); k.box(-0.7, 7, 0, 0.7, 2.1, 10.2, { color: "#12152c", foot: 1 }, { under: true }); for (const e of [-4, 4]) k.box(-0.3, 9, e, 0.3, 0.6, 0.3, { color: "#12152c" }); for (let i = 0; i < 5; i++) k.box(-1.15, 8.75, (i - 2) * 1.95, 0.5, 0.14, 1.6, { color: "#262b4c", foot: 1 });
    const m = new THREE.InstancedMesh(new THREE.CircleGeometry(0.72, 24), new THREE.MeshBasicMaterial(), 5), o = new THREE.Object3D(); for (let i = 0; i < 5; i++) { const [x, h, z] = k.world(-1.08, 8.02, (i - 2) * 1.95); o.position.set(x, h, z); o.rotation.y = -q.turn - Math.PI / 2; o.updateMatrix(); m.setMatrixAt(i, o.matrix); m.setColorAt(i, this.color.set("#2a1520")); } m.computeBoundingSphere(); this.obj.add(m); return m;
  }

  update(state: RaceState, dt: number, camera: THREE.Camera): void {
    this.time += dt; for (const m of this.yard.moving) m(this.time, dt, state); for (const l of this.yard.looking) l(camera);
    const on = state.stage === "race" ? 0 : state.lights; if (on === this.shown) return; this.shown = on; // you go when they go out
    for (let i = 0; i < 5; i++) this.lights.setColorAt(i, on > i ? this.color.set("#ff2036").multiplyScalar(3.4) : this.color.set("#33151f")); this.lights.instanceColor!.needsUpdate = true;
  }
  dispose(): void {
    // A list first: some parts take themselves out of the scene.
    const all: THREE.Object3D[] = []; this.obj.removeFromParent(); this.obj.traverse((o) => all.push(o));
    for (const o of all) { const m = o as THREE.Mesh; if (o.userData.free) (o.userData.free as () => void)(); else { m.geometry?.dispose?.(); if (m instanceof THREE.InstancedMesh) m.dispose(); } }
  }
}
