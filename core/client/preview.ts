import * as THREE from "three";
import { ModernBody } from "./models.ts";
import { software } from "./device.ts";
import type { SkinDef } from "../shared/common.ts";
import type { GunLook, Style } from "./look.ts";

/** Draws the character on a canvas. `aim` is where it looks, `now` the time in seconds. */
export type Painter = (canvas: HTMLCanvasElement, color: string, skin: SkinDef, weapon: GunLook | undefined, now: number, aim: number) => void;

/** The slowly turning character in the menu, in the current look. */
export class Preview {
  readonly modern = document.createElement("canvas");
  readonly retro = document.createElement("canvas");
  private renderer: THREE.WebGLRenderer | null = null;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(30, 1.7, 0.1, 20);
  private model: ModernBody | null = null;
  private key = "";
  private last = 0;
  private skip = 0;
  private painter?: Painter;

  constructor(painter?: Painter) { this.painter = painter; }

  show(style: Style, color: string, skin: SkinDef, weapon: GunLook | undefined): void {
    this.modern.hidden = style !== "modern";
    this.retro.hidden = style !== "retro";
    const now = performance.now() / 1000, dt = Math.min(0.05, now - this.last), aim = 1.15 + Math.sin(now / 1.5) * 0.7;
    this.last = now;
    if (style === "retro") {
      this.painter?.(this.retro, color, skin, weapon, now, aim);
      return;
    }
    if (!this.renderer) {
      this.renderer = new THREE.WebGLRenderer({ canvas: this.modern, antialias: !software, alpha: true });
      this.renderer.setPixelRatio(Math.min(2, devicePixelRatio));
      this.renderer.setSize(272, 160, false);
      this.renderer.toneMapping = THREE.NeutralToneMapping;
      const sun = new THREE.DirectionalLight("#fff3dd", 2.6), rim = new THREE.DirectionalLight("#8fb8ff", 1.6);
      sun.position.set(3, 5, 4);
      rim.position.set(-4, 3, -4);
      this.scene.add(new THREE.HemisphereLight("#d5e4ff", "#454a70", 1.7), sun, rim);
      this.camera.position.set(0, 1.9, 4.6);
      this.camera.lookAt(0, 0.92, 0);
    }
    const key = color + JSON.stringify(skin);
    if (key !== this.key) {
      this.key = key;
      if (this.model) { this.scene.remove(this.model.obj); this.model.dispose(); }
      this.model = new ModernBody(color, skin);
      this.scene.add(this.model.obj);
    }
    // Drawn on the processor, every third frame is enough for a slowly turning figure.
    if (software && this.skip++ % 3) return;
    this.model!.pose({ dt: software ? dt * 3 : dt, vx: 0, vy: 0, aim, dashing: false, dashDir: 0, fall: 0, flash: 0, kick: 0, reloading: false, cheer: false, weapon, size: 1 });
    this.renderer.render(this.scene, this.camera);
  }
}
