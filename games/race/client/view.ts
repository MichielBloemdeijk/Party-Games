import * as THREE from "three";
import { software } from "../../../core/client/device.ts";
import { showLaws } from "../../../core/client/session.ts";
import { Studio } from "../../../core/client/studio.ts";
import { nextLevel } from "../cups.ts";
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
  private next: { id: TrackId; world: World; built: boolean; ready: boolean } | null = null; private key = ""; private phone = false; private time = 0; private w = 0; private h = 0; private p = new THREE.Vector3();
  /** Whose car the camera follows. */
  target = "";

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: software, powerPreference: "high-performance" });
    this.studio = new Studio(this.renderer, this.scene, this.camera, "night", { grade: { tilt: 0 } });
    this.cars = new Cars(this.scene); this.show = new Show(this.scene, this.cars); this.show.splashed = (o) => this.sounds.splash(o.mine ? 1 : 0.3);
  }
  setPhone(on: boolean): void { this.phone = on; this.w = 0; }

  /** Builds the world of this race when it is another one. In the menu that goes a little in every frame, and until it is there you look at the one before. */
  load(state: RaceState, content: Content): void {
    const id = (content.levels[state.track]?.track ?? "harbour") as TrackId, key = id + JSON.stringify(TRACKS[id]), lobby = state.phase === "lobby";
    if (key === this.key) { if (lobby) this.forget(); else this.ahead(state, content); return; }
    if (lobby && this.world && !this.prepare(id, content)) return;
    this.key = key; this.track = trackOf(TRACKS[id]);
    this.world?.dispose(); this.things?.dispose();
    if (this.next?.id !== id) this.forget();
    const next = this.next?.world ?? new World({ track: this.track, id, rules: content.drive.main }); this.next = null;
    next.build(); this.world = next; this.scene.add(next.obj); this.things = new Things(this.scene, this.track);
    this.studio.set(this.world.place.mood, { ...this.world.place.light, grade: { tilt: 0, ...this.world.place.light?.grade } });
    this.chase.cut(); this.show.clear(this.world.place.sea);
  }

  /** While you look at the points, the world of the next race is built, so that nothing stops when it starts. */
  private ahead(state: RaceState, content: Content): void {
    if (state.stage !== "table" || state.race + 1 >= state.races || state.phase !== "playing" || state.clock < 0.4) return;
    const id = (content.levels[nextLevel(content.levels, state.track)]?.track ?? "harbour") as TrackId;
    if (this.key !== id + JSON.stringify(TRACKS[id])) this.prepare(id, content);
  }

  /** Builds a world a little further, and then its shaders, which the browser makes beside the game. True when all of it is there. */
  private prepare(id: TrackId, content: Content): boolean {
    if (this.next?.id !== id) this.forget();
    const next = (this.next ??= { id, built: false, ready: false, world: new World({ track: trackOf(TRACKS[id]), id, rules: content.drive.main }) });
    if (!next.built && next.world.build(performance.now() + 6)) {
      next.built = true;
      // The film draws into a picture of its own, and that needs other shaders than the screen does.
      const r = this.renderer, was = r.getRenderTarget(), film = software ? null : new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType });
      r.setRenderTarget(film); void r.compileAsync(next.world.obj, this.camera, this.scene).catch(() => {}).then(() => { next.ready = true; }); r.setRenderTarget(was); film?.dispose();
    }
    return next.ready;
  }
  /** Somebody chose another track before this one was there. */
  private forget(): void { this.next?.world.dispose(); this.next = null; }

  update(state: RaceState, content: Content, list: readonly Seen[], dt: number, tour: boolean): void {
    if (innerWidth !== this.w || innerHeight !== this.h) { this.w = innerWidth; this.h = innerHeight; this.camera.aspect = this.w / Math.max(1, this.h); this.camera.updateProjectionMatrix(); this.studio.resize(this.w, this.h, this.phone); }
    this.time += dt;
    this.world?.update(state, dt, this.camera); this.things?.update(state, dt, this.camera.position);
    this.cars.update(list, state, content, dt, this.camera, this.track);
    const o = list.find((q) => q.id === this.target) ?? list[0];
    this.chase.beside = this.pictured || state.stage === "table" || state.phase === "results";
    this.chase.grid = !state.practice && state.stage === "lights"; this.chase.lit = state.lights > 0;
    if (tour || !o) this.chase.tour(this.camera, this.track, this.time, content); else this.chase.update(this.camera, o, content, dt, this.show.fx.trauma, this.track);
    this.show.finale = state.final && (state.stage === "race" || state.stage === "flag"); this.show.update(list, content, this.camera, dt, this.track); this.sounds.hear(list, this.cars, this.track, this.camera, state, this.target);
    if (o && !tour) this.studio.look(o.x, o.z, o.y, 30); else this.studio.look(this.camera.position.x, this.camera.position.y - 8, this.camera.position.z, 40);
    this.studio.render(dt);
    showLaws(this.camera, new Map(list.map((q) => [q.id, { x: q.x, y: q.y, z: q.z }])) as never, 1.6);
  }
  /** There is a large picture on the screen, next to your car. */
  pictured = false;
  event(f: Fx, get: (id: string) => Seen | undefined, state: RaceState, me: string): void { this.cars.event(f, get, me); this.chase.event(f, get, me); this.show.event(f, get, state, me); this.sounds.event(f, get, me); }
  /** Where a place in the world is on the screen, in pixels. */
  toScreen(x: number, y: number, z: number): { x: number; y: number; behind: boolean } {
    const p = this.p.set(x, z, y).project(this.camera);
    return { x: (p.x * 0.5 + 0.5) * innerWidth, y: (0.5 - p.y * 0.5) * innerHeight, behind: p.z > 1 };
  }
}
