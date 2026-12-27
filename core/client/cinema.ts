import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { software } from "./device.ts";

/** The picture of a whole screen: soft shadows, film colours, and lamps that glow. It keeps the size of the window. */
export class Cinema {
  readonly renderer: THREE.WebGLRenderer;
  private composer: EffectComposer | null = null;
  private bloom: UnrealBloomPass | null = null;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;

  constructor(canvas: HTMLCanvasElement, scene: THREE.Scene, camera: THREE.PerspectiveCamera, bloom = 0.22) {
    this.scene = scene; this.camera = camera;
    const r = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: !software, powerPreference: "high-performance" });
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 1.15;
    r.shadowMap.enabled = !software;
    if (!software) {
      this.composer = new EffectComposer(r, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 }));
      this.bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), bloom, 0.55, 1);
      for (const pass of [new RenderPass(scene, camera), this.bloom, new OutputPass()]) this.composer.addPass(pass);
    }
    const size = () => {
      const ratio = Math.min(2, devicePixelRatio) * (software ? 0.6 : 1);
      r.setPixelRatio(ratio); r.setSize(innerWidth, innerHeight, false);
      this.composer?.setPixelRatio(ratio); this.composer?.setSize(innerWidth, innerHeight);
      camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
    };
    size(); addEventListener("resize", size);
  }
  set glow(strength: number) { if (this.bloom) this.bloom.strength = strength; }
  /** How many pixels the picture is high. */
  get height(): number { return this.renderer.domElement.height; }
  render(dt: number): void { if (this.composer) this.composer.render(dt); else this.renderer.render(this.scene, this.camera); }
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
