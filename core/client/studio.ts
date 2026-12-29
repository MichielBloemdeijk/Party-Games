import type * as THREE from "three";
import { software } from "./device.ts";
import { Film, GRADES, type Grade, type Mood } from "./film.ts";
import { LOOKS, Rig, type Look } from "./light.ts";
import { outdoorShade } from "./shade.ts";
import { Sky, type Below } from "./sky.ts";

export interface StudioOptions {
  /** Change some of the colours or the light of the mood. */ look?: Partial<Look>;
  /** And of the film. */ grade?: Partial<Grade>;
  /** What is below the edge of the world, and how deep. */ below?: Below; depth?: number;
}
/**
 * Light, sky and film together, for a game that has a renderer, a scene and a camera already.
 *
 *     const studio = new Studio(renderer, scene, camera, "dusk", { below: "clouds" });
 *     studio.resize(innerWidth, innerHeight, phone);
 *     // every frame, instead of renderer.render: where the shadows are, and how far around it
 *     studio.pace(milliseconds); studio.look(x, y, z, 14); studio.render(dt);
 *
 * Take your own lights and background away first. `studio.set("night")` changes everything at once.
 */
export class Studio {
  readonly film: Film; readonly rig: Rig; readonly sky: Sky;
  private camera: THREE.PerspectiveCamera;
  /** True when there are real shadows. Otherwise draw a round spot below everybody. */
  shadows = !software;
  private phone = false;
  constructor(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera, mood: Mood = "day", o: StudioOptions = {}) {
    const look = { ...LOOKS[mood], ...o.look };
    this.camera = camera; renderer.shadowMap.enabled = !software;
    this.film = new Film(renderer, scene, camera, { ...GRADES[mood](), ...o.grade }); this.rig = new Rig(renderer, scene, look); this.sky = new Sky(look, o.below, o.depth);
    this.film.onStep = () => this.light();
    scene.background = null; scene.add(this.sky.obj);
  }
  private light(): void { const q = this.film.step + (this.phone ? 1 : 0); this.rig.quality(q > 2 ? 2 : q ? 1 : 0); this.shadows = this.rig.key.castShadow; }
  set(mood: Mood, o: StudioOptions = {}): void {
    const look = { ...LOOKS[mood], ...o.look };
    this.film.set({ ...GRADES[mood](), ...o.grade }); this.rig.set(look); this.sky.set(look, o.below ?? "none", o.depth ?? 30);
  }
  resize(w: number, h: number, phone = false): void { this.phone = phone; this.film.resize(w, h, phone); this.light(); }
  pace(ms: number): void { this.film.pace(ms); }
  /** What it is about: shadows fall around it, and it stays sharp. */
  look(x: number, y: number, z: number, reach?: number): void { this.rig.follow(x, y, z, reach); const p = this.camera.position; this.film.focus = Math.hypot(p.x - x, p.y - y, p.z - z); }
  render(dt: number): void {
    // Share the drifting shade across fields and plants. Keep each canvas's weather to itself.
    if (software) return this.film.render(dt);
    const { clouds, power } = this.rig.look, old = outdoorShade.daylight;
    outdoorShade.daylight = clouds * Math.min(0.14, Math.max(0, power - 2.2) * 0.08);
    try { this.film.render(dt); } finally { outdoorShade.daylight = old; }
  }
  dispose(): void { this.film.dispose(); this.rig.dispose(); this.sky.dispose(); }
}
