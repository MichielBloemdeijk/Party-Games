import * as THREE from "three";
import { software } from "../../../core/client/device.ts";
import { showLaws } from "../../../core/client/session.ts";
import { Studio } from "../../../core/client/studio.ts";
import type { Fx, RaceState } from "../schema.ts";
import type { Content } from "../spec.ts";
import { trackOf, type Track } from "../track.ts";
import { TRACKS, type TrackId } from "../tracks/index.ts";
import { Chase } from "./camera.ts";
import { Cars } from "./cars/index.ts";
import { Show } from "./effects.ts";
import type { Seen } from "./seen.ts";
import { Sounds } from "./sounds.ts";
import { Things } from "./things.ts";
import { World } from "./world/index.ts";

/** Puts the world, the cars, the things on the road, the effects and the camera together. It only reads the state of the game and never changes it. */
export class View {
  readonly renderer: THREE.WebGLRenderer; readonly scene = new THREE.Scene(); readonly camera = new THREE.PerspectiveCamera(66, 1, 0.3, 1400);
  readonly studio: Studio; readonly chase = new Chase(); readonly cars: Cars; readonly show: Show; readonly sounds = new Sounds();
  world: World | null = null; things: Things | null = null; track: Track = trackOf(TRACKS.harbour);
  private key = ""; private phone = false; private time = 0; private w = 0; private h = 0; private p = new THREE.Vector3();
  /** Whose car the camera follows. */
  target = "";

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: software, powerPreference: "high-performance" });
    this.studio = new Studio(this.renderer, this.scene, this.camera, "night", { grade: { tilt: 0 } });
    this.cars = new Cars(this.scene); this.show = new Show(this.scene, this.cars);
  }
  setPhone(on: boolean): void { this.phone = on; this.w = 0; }

  /** Builds the world of this race when it is another one. */
  load(state: RaceState, content: Content): void {
    const id = (content.levels[state.track]?.track ?? "harbour") as TrackId, key = id + JSON.stringify(TRACKS[id]);
    if (key === this.key) return;
    this.key = key; this.track = trackOf(TRACKS[id]);
    this.world?.dispose(); this.things?.dispose();
    this.world = new World(this.scene, { track: this.track, id, rules: content.drive.main }); this.things = new Things(this.scene, this.track);
    this.studio.set(this.world.place.mood, { ...this.world.place.light, grade: { tilt: 0, ...this.world.place.light?.grade } });
    this.chase.cut(); this.show.clear(id);
  }

  update(state: RaceState, content: Content, list: readonly Seen[], dt: number, tour: boolean): void {
    if (innerWidth !== this.w || innerHeight !== this.h) { this.w = innerWidth; this.h = innerHeight; this.camera.aspect = this.w / Math.max(1, this.h); this.camera.updateProjectionMatrix(); this.studio.resize(this.w, this.h, this.phone); }
    this.time += dt;
    this.world?.update(state, dt); this.things?.update(state, dt, this.camera.position);
    this.cars.update(list, state, content, dt, this.camera, this.track);
    const o = list.find((q) => q.id === this.target) ?? list[0];
    if (tour || !o) this.chase.tour(this.camera, this.track, this.time, content); else this.chase.update(this.camera, o, content, dt, this.show.fx.trauma, this.track);
    this.show.update(list, content, this.camera, dt, this.track); this.sounds.hear(list, this.cars, this.track, this.camera);
    if (o && !tour) this.studio.look(o.x, o.z, o.y, 30); else this.studio.look(this.camera.position.x, this.camera.position.y - 8, this.camera.position.z, 40);
    this.studio.render(dt);
    showLaws(this.camera, new Map(list.map((q) => [q.id, { x: q.x, y: q.y, z: q.z }])) as never, 1.6);
  }
  event(f: Fx, get: (id: string) => Seen | undefined, state: RaceState, me: string): void { this.show.event(f, get, state, me); this.sounds.event(f, get, me); }
  /** Where a place in the world is on the screen, in pixels. */
  toScreen(x: number, y: number, z: number): { x: number; y: number; behind: boolean } {
    const p = this.p.set(x, z, y).project(this.camera);
    return { x: (p.x * 0.5 + 0.5) * innerWidth, y: (0.5 - p.y * 0.5) * innerHeight, behind: p.z > 1 };
  }
}
