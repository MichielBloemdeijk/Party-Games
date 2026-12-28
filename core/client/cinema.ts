import * as THREE from "three";
import { software } from "./device.ts";
import { Film, GRADES } from "./film.ts";

/** The picture of a whole screen, for a page that has no renderer yet: soft shadows, film colours, and lamps that glow. It keeps the size of the window. A game with its own renderer uses `Film` or `Studio`. */
export class Cinema {
  readonly renderer: THREE.WebGLRenderer;
  readonly film: Film;
  constructor(canvas: HTMLCanvasElement, scene: THREE.Scene, camera: THREE.PerspectiveCamera, bloom = 0.22) {
    const r = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance" });
    r.shadowMap.enabled = !software;
    this.film = new Film(r, scene, camera, { ...GRADES.plain(), exposure: 1.15, bloom: bloom * 1.5, glowFrom: 1.15, ao: 0.7 }, "film");
    const size = () => this.film.resize(innerWidth, innerHeight, matchMedia("(pointer: coarse)").matches);
    size(); addEventListener("resize", size);
  }
  set glow(strength: number) { this.film.grade.bloom = strength * 1.5; }
  /** How many pixels the picture is high. */
  get height(): number { return this.film.height; }
  render(dt: number): void { if (dt > 0) this.film.pace(dt * 1000); this.film.render(dt); }
}

/** Sunlight from the front with soft shadows over `reach` metres, coloured light from behind, and a little from everywhere. */
export function sunlight(scene: THREE.Scene, from: THREE.Vector3, reach: number, back: THREE.ColorRepresentation = "#ff8fb0"): THREE.DirectionalLight {
  const key = new THREE.DirectionalLight("#fff0dc", 3.1), rim = new THREE.DirectionalLight(back, 2.2);
  key.position.copy(from).normalize().multiplyScalar(reach * 2.4); rim.position.set(8, 4, -9);
  key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.normalBias = 0.03; key.shadow.radius = 5;
  Object.assign(key.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 1, far: reach * 6 });
  scene.add(key, rim, new THREE.HemisphereLight("#9db7ff", "#38285a", 1.25));
  return key;
}
