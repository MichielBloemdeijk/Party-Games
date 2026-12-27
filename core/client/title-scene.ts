import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import type { SkinDef } from "../shared/common.ts";
import { software, solid } from "./device.ts";
import { ModernBody, loadModels } from "./models.ts";
import { Planet, planetTime } from "./planet.ts";
import { still } from "./portraits.ts";
import { Space } from "./space.ts";

const SUN = new THREE.Vector3(-0.35, 0.42, 0.62).normalize();
/** Behind the main menu: you on a landing pad next to your rocket, high above a planet. */
export class TitleScene {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(34, 1, 0.1, 900);
  private composer: EffectComposer | null = null;
  private space: Space;
  private planets: Planet[] = [];
  private pad = new THREE.Group();
  private rocket = new THREE.Group();
  private paint = solid({ color: "#4cc9f0", roughness: 0.35, metalness: 0.15 });
  private lamps: THREE.MeshStandardMaterial[] = [];
  private body: ModernBody | null = null;
  private key = "";
  private last = performance.now() / 1000;
  private near = 0;
  private spin = 0; private pull = 0;
  private born = 0;
  /** Close to your character, for choosing clothes. */
  close = false;

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: !software, powerPreference: "high-performance" });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    this.renderer.shadowMap.enabled = !software;
    this.space = new Space(this.renderer, { colors: { a: "#3b4fd8", b: "#d8468f", sun: "#ffb36b" }, seed: 4, near: 30, far: 260, clouds: 8, rocks: 70, sun: new THREE.Vector3(0.75, 0.12, -0.8) });
    this.scene.background = this.space.background;
    this.scene.backgroundIntensity = 1.1;
    this.scene.add(this.space.obj);

    const world = new Planet("green", 62, 2, new THREE.Vector3(0.55, 0.6, 0.15)), gas = new Planet("gas", 13, 5, new THREE.Vector3(0.5, 0.4, 0.5)), moon = new Planet("toxic", 2.6, 3, new THREE.Vector3(0.5, 0.4, 0.5));
    world.obj.position.set(18, -72, -46); gas.obj.position.set(48, 27, -118); gas.ring(1.35, 2.25, "#ffdcb0", 0.42); gas.obj.rotation.z = 0.32; moon.obj.position.set(-14, 17, -70);
    this.planets.push(world, gas, moon);
    this.scene.add(world.obj, gas.obj, moon.obj);

    const key = new THREE.DirectionalLight("#fff0dc", 3.1), back = new THREE.DirectionalLight("#ff8fb0", 2.2);
    key.position.copy(SUN).multiplyScalar(14); back.position.set(8, 4, -9);
    key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.normalBias = 0.03; key.shadow.radius = 5;
    Object.assign(key.shadow.camera, { left: -6, right: 6, top: 7, bottom: -4, near: 1, far: 32 });
    this.scene.add(key, back, new THREE.HemisphereLight("#9db7ff", "#38285a", 1.25));
    this.buildPad(); this.buildRocket();
    this.scene.add(this.pad);

    if (!software) {
      this.composer = new EffectComposer(this.renderer, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 }));
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      this.composer.addPass(new UnrealBloomPass(new THREE.Vector2(4, 4), 0.22, 0.55, 1));
      this.composer.addPass(new OutputPass());
    }
    const size = () => {
      const ratio = Math.min(2, devicePixelRatio) * (software ? 0.6 : 1);
      this.renderer.setPixelRatio(ratio); this.renderer.setSize(innerWidth, innerHeight, false);
      this.composer?.setPixelRatio(ratio); this.composer?.setSize(innerWidth, innerHeight);
      this.camera.aspect = innerWidth / innerHeight; this.camera.updateProjectionMatrix();
    };
    size(); addEventListener("resize", size);
    // Drag to turn your character.
    let from: number | null = null;
    canvas.addEventListener("pointerdown", (e) => { from = e.clientX; canvas.setPointerCapture(e.pointerId); });
    canvas.addEventListener("pointermove", (e) => { if (from === null) return; this.pull = (e.clientX - from) * 0.012; this.spin += this.pull; from = e.clientX; });
    for (const end of ["pointerup", "pointercancel"]) canvas.addEventListener(end, () => { from = null; });
  }

  private add(geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, to: THREE.Object3D): THREE.Mesh {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; to.add(m);
    return m;
  }

  private buildPad(): void {
    const steel = solid({ color: "#55607f", roughness: 0.55, metalness: 0.4 }), dark = solid({ color: "#262d47", roughness: 0.7, metalness: 0.3 }), light = solid({ color: "#8c98ba", roughness: 0.5, metalness: 0.35 }), gold = solid({ color: "#ffc34d", roughness: 0.45 });
    const g = this.pad;
    this.add(new THREE.CylinderGeometry(4.2, 4, 0.34, 64), steel, 0, -0.17, 0, g);
    this.add(new THREE.CylinderGeometry(3.7, 3.7, 0.05, 64), dark, 0, 0.012, 0, g);
    this.add(new THREE.RingGeometry(2.05, 2.2, 64).rotateX(-Math.PI / 2), gold, 0, 0.042, 0, g);
    this.add(new THREE.CylinderGeometry(3.5, 1.5, 1.3, 32), dark, 0, -1, 0, g);
    this.add(new THREE.CylinderGeometry(0.7, 0.35, 5, 20), steel, 0, -4, 0, g);
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2, x = Math.cos(a), z = Math.sin(a);
      const lamp = new THREE.MeshStandardMaterial({ color: "#1b2036", emissive: i % 2 ? "#ffb14d" : "#5fd4ff", emissiveIntensity: 2 });
      this.lamps.push(lamp);
      this.add(new THREE.BoxGeometry(0.34, 0.09, 0.1), lamp, x * 3.94, 0.03, z * 3.94, g).rotation.y = -a + Math.PI / 2;
      if (i % 2) this.add(new THREE.BoxGeometry(0.22, 0.9, 0.3), light, x * 3.75, -0.7, z * 3.75, g).rotation.set(0, -a, 0);
      // Plates in the floor.
      if (i % 2 === 0) { const line = this.add(new THREE.BoxGeometry(1.4, 0.02, 0.03), steel, x * 2.95, 0.045, z * 2.95, g); line.rotation.y = -a; }
    }
    // A few boxes that still have to go aboard.
    const crate = solid({ color: "#c98a4b", roughness: 0.8 }), strap = solid({ color: "#7d4c25", roughness: 0.8 });
    for (const [x, y, z, s, r] of [[-2.35, 0, -1.7, 0.72, 0.3], [-1.55, 0, -2.25, 0.62, -0.2], [-2.0, 0.72, -1.95, 0.5, 0.7]]) {
      const box = this.add(new THREE.BoxGeometry(s, s, s), crate, x, y + s / 2 + 0.03, z, g); box.rotation.y = r;
      for (const d of [-0.32, 0.32]) this.add(new THREE.BoxGeometry(s * 1.03, s * 1.03, s * 0.12), strap, 0, 0, d * s, box);
    }
  }

  private buildRocket(): void {
    const g = this.rocket, white = solid({ color: "#eef1fb", roughness: 0.35, metalness: 0.1 }), dark = solid({ color: "#2b3352", roughness: 0.4, metalness: 0.5 }), gold = solid({ color: "#ffc34d", roughness: 0.3, metalness: 0.5 });
    const line = (all: [number, number][]) => new THREE.LatheGeometry(new THREE.SplineCurve(all.map(([x, y]) => new THREE.Vector2(x, y))).getPoints(32), 48);
    this.add(line([[0.62, 0.7], [0.94, 1.3], [1.06, 2.2], [0.98, 3.1], [0.74, 3.9]]), white, 0, 0, 0, g);
    this.add(line([[0.745, 3.88], [0.52, 4.5], [0.24, 5], [0.001, 5.25]]), this.paint, 0, 0, 0, g);
    this.add(new THREE.TorusGeometry(0.755, 0.05, 12, 48).rotateX(Math.PI / 2), gold, 0, 3.88, 0, g);
    this.add(new THREE.TorusGeometry(1.0, 0.045, 12, 48).rotateX(Math.PI / 2), this.paint, 0, 1.55, 0, g);
    this.add(new THREE.CylinderGeometry(0.55, 0.72, 0.45, 32, 1, true), dark, 0, 0.55, 0, g).castShadow = false;
    const glow = new THREE.MeshStandardMaterial({ color: "#ffd9a0", emissive: "#ffb765", emissiveIntensity: 1.5 });
    for (const [y, r] of [[2.95, 0.3], [2.1, 0.2]]) {
      const at = new THREE.Vector3(0, y, y > 2.5 ? 0.99 : 1.055);
      this.add(new THREE.TorusGeometry(r, 0.075, 14, 36), gold, at.x, at.y, at.z, g).rotation.x = y > 2.5 ? -0.14 : 0;
      this.add(new THREE.SphereGeometry(r, 24, 16, 0, 6.3, 0, 1.2).rotateX(Math.PI / 2).scale(1, 1, 0.3), glow, at.x, at.y, at.z - 0.06, g);
    }
    const fin = new THREE.Shape(); fin.moveTo(0, 0.1); fin.bezierCurveTo(0.5, 0, 0.75, -0.6, 0.85, -1.25); fin.lineTo(0.62, -1.3); fin.bezierCurveTo(0.45, -0.95, 0.2, -0.85, -0.1, -0.85); fin.closePath();
    const plate = new THREE.ExtrudeGeometry(fin, { depth: 0.1, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 3, curveSegments: 16 }).translate(0, 0, -0.05);
    for (let i = 0; i < 3; i++) { const holder = new THREE.Group(); holder.rotation.y = (i / 3) * Math.PI * 2 + 0.5; this.add(plate, this.paint, 0.88, 1.55, 0, holder); this.add(new THREE.CylinderGeometry(0.1, 0.16, 0.12, 16), dark, 1.62, 0.21, 0, holder); g.add(holder); }
    g.position.set(1.75, -0.02, -1.25); g.rotation.y = -0.35; g.scale.setScalar(0.92);
    this.pad.add(g);
  }

  /** Who stands there. */
  wear(color: string, skin: SkinDef): void {
    const key = color + JSON.stringify(skin);
    if (key === this.key) return;
    this.key = key;
    this.paint.color.set(color);
    void loadModels().then(() => {
      if (key !== this.key) return;
      if (this.body) { this.pad.remove(this.body.obj); this.body.dispose(); }
      this.body = new ModernBody(color, skin);
      this.body.obj.traverse((o) => { if (o instanceof THREE.Mesh) o.castShadow = true; });
      this.born = performance.now() / 1000;
      this.pad.add(this.body.obj);
    });
  }

  draw(): void {
    const now = performance.now() / 1000, dt = Math.min(0.05, now - this.last), tall = innerHeight > innerWidth;
    this.last = now; planetTime.value += dt;
    this.near += ((this.close ? 1 : 0) - this.near) * (1 - Math.exp(-dt * 4.5));
    if (!this.close) this.spin *= Math.exp(-dt * 2);
    this.space.update(dt, this.camera, this.renderer.domElement.height);
    const k = this.near, sway = Math.sin(now * 0.12), mix = THREE.MathUtils.lerp, wide = Math.min(1, innerWidth / innerHeight / 1.6);
    // On a wide screen the menu is on the left, so everything stands on the right. On a phone the menu is below.
    if (tall) this.camera.position.set(mix(1.2, 0.2, k) + sway * 0.4, mix(2.9, 1.7, k), mix(14.5, 7.4, k));
    else this.camera.position.set(mix(-0.9, -0.55, k) + sway * mix(0.5, 0.08, k), mix(1.75, 1.45, k) + Math.sin(now * 0.17) * 0.1, mix(9.8, 5.3, k) / (0.55 + 0.45 * wide));
    const aim = tall ? new THREE.Vector3(mix(0.55, 0, k), mix(-0.3, -0.35, k), 0) : new THREE.Vector3(mix(-1.55, -1.05, k), mix(2, 1.05, k), 0);
    this.camera.lookAt(aim);
    if (this.body) {
      const age = now - this.born;
      this.body.obj.position.set(mix(-0.15, 0, k), 0.04 + Math.max(0, 0.5 - age * 3) * (this.close ? 0.6 : 0), 1.15);
      this.body.pose({ ...still, dt, aim: 1.45 + this.spin + Math.sin(now * 0.5) * 0.12, cheer: this.close && age < 0.9 && age > 0.05 });
    }
    this.lamps.forEach((l, i) => { l.emissiveIntensity = 1.1 + 1.5 * Math.max(0, Math.sin(now * 2 - i * 0.8)) ** 4; });
    this.pad.position.y = Math.sin(now * 0.4) * 0.05;
    if (this.composer) this.composer.render(dt); else this.renderer.render(this.scene, this.camera);
  }
}
