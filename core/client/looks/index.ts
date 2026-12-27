import * as THREE from "three";
import { isLook, type LookId } from "../../shared/looks.ts";
import { software } from "../device.ts";
import { bang } from "./bang.ts";
import { LOOKS } from "./defs.ts";
import { looked } from "./picked.ts";
import { Screen, type Scene } from "./screen.ts";
import { refresh, setSurface } from "./surface.ts";

export type { Scene };

/** Draws a game in one of the looks. In the look of now this does nothing, so that a game stays exactly as it was made. */
export class Looks {
  private renderer: THREE.WebGLRenderer;
  private screen: Screen | null = null;
  /** What it draws at this moment. */
  now: LookId | "" = "";
  /** What a page shows for a moment, for comparing. */
  try: LookId | "" | null = null;
  /** 2 is everything. Goes down by itself when frames come late. */
  effort = 2;
  private last = 0;
  private gaps: number[] = [];

  constructor(renderer: THREE.WebGLRenderer) { this.renderer = renderer; }

  /** The look for this game, or "" for the look of now. Cheap, so call it every frame. With more names, the first one that somebody picked a look for counts. */
  use(...keys: string[]): LookId | "" {
    const want = software ? "" : this.try ?? looked(...keys);
    if (want !== this.now) {
      this.now = want;
      this.gaps = [];
      const def = isLook(want) ? LOOKS[want] : null;
      setSurface(want, def?.surface ?? null);
      bang.on = want === "print";
      if (def) { this.screen ??= new Screen(this.renderer); this.screen.set(def.finish); }
      document.documentElement.dataset.look = want || "now";
    }
    return want;
  }

  /** Draws the scene. Returns false in the look of now: then the game has to draw it by itself. */
  render(scene: THREE.Scene, camera: THREE.PerspectiveCamera, about: Scene = {}, over?: [THREE.Scene, THREE.PerspectiveCamera] | null): boolean {
    refresh(scene);
    if (over) refresh(over[0]);
    if (!this.now) return false;
    this.pace();
    this.screen!.render(scene, camera, about, this.effort, over);
    return true;
  }

  private pace(): void {
    const t = performance.now(), ms = t - this.last;
    this.last = t;
    if (ms > 400 || document.hidden) { this.gaps = []; return; }
    this.gaps.push(ms);
    if (this.gaps.length < 70) return;
    const usual = this.gaps.sort((a, b) => a - b)[35];
    this.gaps = [];
    if (usual > 18.5 && this.effort > 0) this.effort--;
  }
}
