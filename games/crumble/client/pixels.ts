import * as THREE from "three";
import type { SkinDef } from "../../../core/shared/common.ts";
import { gunKind, type Act, type Body, type Pose } from "./look.ts";
import { DIRS, HERO, HERO_FEET, hero } from "./sprites.ts";

/** Pixels per unit. The same as in the pattern of the ground in that look, so that all squares are equally big. */
const PPU = 16;
const quad = new THREE.PlaneGeometry(HERO / PPU, HERO / PPU).translate(0, (HERO_FEET - HERO / 2) / PPU, 0);
const textures = new Map<HTMLCanvasElement, THREE.CanvasTexture>();
function tex(c: HTMLCanvasElement): THREE.CanvasTexture {
  let t = textures.get(c);
  if (!t) {
    if (textures.size > 900) { for (const old of textures.values()) old.dispose(); textures.clear(); }
    t = new THREE.CanvasTexture(c);
    t.magFilter = t.minFilter = THREE.NearestFilter;
    t.generateMipmaps = false;
    t.colorSpace = THREE.SRGBColorSpace;
    textures.set(c, t);
  }
  return t;
}

/** A player that is flat and made of squares in the look "Pixel stage", in a world that is not flat. In every other look it is the model. */
export class PixelBody implements Body {
  readonly obj: THREE.Object3D;
  private real: Body;
  private flat: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial> | null = null;
  private walk = 0;
  private time = Math.random();
  private throwT = 0;
  private color: string;
  private skin: SkinDef;
  private on: () => boolean;
  private camera: THREE.Camera;

  constructor(real: Body, color: string, skin: SkinDef, on: () => boolean, camera: THREE.Camera) {
    this.real = real; this.color = color; this.skin = skin; this.on = on; this.camera = camera;
    this.obj = new THREE.Group();
    this.obj.add(real.obj);
  }
  act(a: Act): void { this.real.act(a); if (a === "throw") this.throwT = 0.25; }
  pose(p: Pose): void {
    const on = this.on();
    this.real.obj.visible = !on;
    if (this.flat) this.flat.visible = on;
    if (!on) return this.real.pose(p);
    if (!this.flat) { this.flat = new THREE.Mesh(quad, new THREE.MeshBasicMaterial({ alphaTest: 0.5 })); this.flat.castShadow = true; this.obj.add(this.flat); }
    const speed = Math.hypot(p.vx, p.vy), mode = p.fall > 0 ? "fall" : p.dashing ? "dash" : p.cheer ? "cheer" : speed > 0.8 ? "run" : "idle";
    this.time += p.dt;
    this.throwT = Math.max(0, this.throwT - p.dt);
    this.walk += p.dt * Math.min(14, 3 + speed * 1.5);
    const frame = mode === "run" ? Math.floor(this.walk) & 3 : mode === "cheer" ? Math.floor(this.time * 6) & 1 : mode === "idle" ? (Math.floor(this.time * 1.6) & 1) * 2 : 0;
    const a = p.dashing ? p.dashDir : p.aim, dir = ((Math.round((Math.atan2(Math.sin(a) * 0.86, Math.cos(a)) / (Math.PI * 2)) * DIRS) % DIRS) + DIRS) % DIRS;
    const m = this.flat, map = tex(hero(this.color, this.skin, { dir, frame, mode, kick: p.kick > 0.35, flash: p.flash > 0.35, reload: p.reloading, throwing: this.throwT > 0, gun: gunKind(p.weapon), gunColor: p.weapon?.color ?? "#dddddd" }));
    if (m.material.map !== map) { const first = !m.material.map; m.material.map = map; if (first) m.material.needsUpdate = true; }
    m.quaternion.copy(this.camera.quaternion);
    // Falls away in quarter turns, as in old games.
    const k = Math.max(0.01, 1 - p.fall / 0.75);
    if (p.fall > 0) m.rotateZ(Math.floor(p.fall * 9) * (Math.PI / 2));
    m.scale.setScalar(p.size * (p.fall > 0 ? Math.ceil(k * 8) / 8 : 1));
    m.position.set(0, 0, 0.25).setY(p.fall > 0 ? -p.fall * 3 : 0.1);
  }
  dispose(): void { this.real.dispose(); this.flat?.material.dispose(); }
}
