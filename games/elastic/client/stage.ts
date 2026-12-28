import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { software } from "../../../core/client/device.ts";
import { Floor, crackTexture, tileBlock } from "../../../core/client/floor.ts";
import { HEX_FLOOR } from "../../../core/shared/floor.ts";
import { HEX_SIZE } from "../../../core/shared/hex.ts";
import type { LevelDef } from "../spec.ts";

/** A round picture that changes colour from the middle to the edge. */
export function radial(stops: [number, string][], size = 256): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const g = c.getContext("2d")!, f = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  for (const [at, color] of stops) f.addColorStop(at, color);
  g.fillStyle = f;
  g.fillRect(0, 0, size, size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Pixels per frame at each quality step when the processor does the drawing. */
const SOFT_PIXELS = [1280 * 720, 1024 * 576, 800 * 450, 640 * 360];

/** Everything around the players: the floor, light, sky and camera. It draws less by itself on a device that can't keep up. */
export class Stage {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(48, 1, 0.1, 200);
  readonly floor = new Floor(this.scene, { tile: tileBlock(6, HEX_SIZE), material: new THREE.MeshLambertMaterial({ vertexColors: true }), crack: crackTexture(), contrast: 0.03, grid: 0 }, HEX_FLOOR);
  /** Soft spots under the characters, for when real shadows are off. */
  readonly blob = new THREE.MeshBasicMaterial({ map: radial([[0, "rgba(10,14,34,.6)"], [0.45, "rgba(10,14,34,.4)"], [1, "rgba(10,14,34,0)"]], 64), transparent: true, depthWrite: false, fog: false, visible: false });
  private renderer: THREE.WebGLRenderer;
  private sun = new THREE.DirectionalLight("#fff1dc", 2.5);
  private glow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: radial([[0, "#ffffff"], [0.35, "#8a8a8a"], [1, "#000000"]]), blending: THREE.AdditiveBlending, transparent: true, opacity: 0.4, depthWrite: false, fog: false }));
  private rocks = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 0.7, 1.2, 6), new THREE.MeshLambertMaterial({ flatShading: true }), software ? 24 : 46);
  /** Fills the picture behind everything. Drawn after the solid things, so covered pixels cost nothing. */
  private sky = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms: { map: { value: null as THREE.Texture | null } }, depthWrite: false,
    vertexShader: "varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.99999, 1.0); }",
    fragmentShader: "uniform sampler2D map; varying vec2 vUv; void main() { gl_FragColor = texture2D(map, vUv); }",
  }));
  private time = 0;
  private height = 20;
  private m = new THREE.Matrix4();
  private mobile = false;
  /** 0 is best, 3 is fastest. */
  private quality = 0;
  private gaps: number[] = [];
  private span = 0;
  private refresh = 1000;

  constructor(canvas: HTMLCanvasElement) {
    const { scene, sun, glow, rocks, sky } = this, renderer = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: !software });
    renderer.shadowMap.enabled = true;
    renderer.toneMapping = software ? THREE.NoToneMapping : THREE.NeutralToneMapping;
    renderer.toneMappingExposure = 1.05;
    if (!software) {
      const pmrem = new THREE.PMREMGenerator(renderer), room = new RoomEnvironment();
      scene.environment = pmrem.fromScene(room, 0.04).texture;
      scene.environmentIntensity = 0.35;
      pmrem.dispose();
      room.dispose();
    }
    sun.castShadow = true;
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = 0.03;
    sun.shadow.radius = 3;
    Object.assign(sun.shadow.camera, { left: -28, right: 28, top: 28, bottom: -28, near: 1, far: 80 });
    sun.position.set(-9, 26, 7);
    glow.scale.setScalar(66);
    glow.position.y = -9;
    glow.visible = !software;
    rocks.renderOrder = 10;
    rocks.frustumCulled = sky.frustumCulled = false;
    sky.renderOrder = 20;
    scene.add(sky, new THREE.HemisphereLight("#d5e4ff", "#3d4270", 0.95), sun, sun.target, glow, rocks);
    addEventListener("resize", () => this.resize());
    this.resize();
  }

  level(l: LevelDef): void {
    const sky = new THREE.Color(l.skyColor), floor = new THREE.Color(l.floorColor), { map } = this.sky.material.uniforms, mix = (k: number) => `#${sky.clone().lerp(floor, k).getHexString()}`;
    map.value?.dispose();
    const picture = map.value = radial([[0, mix(0.42)], [0.55, mix(0.14)], [1, mix(0)]]);
    // Copied to the screen as it is, so it needs no colour conversion.
    picture.colorSpace = THREE.NoColorSpace;
    picture.generateMipmaps = false;
    picture.minFilter = THREE.LinearFilter;
    this.scene.fog = new THREE.Fog(sky.clone().lerp(floor, 0.12));
    // Light adds a lot of white, so start from a deeper tone to end up at the chosen colour.
    this.floor.setColor(`#${floor.clone().offsetHSL(0, 0.14, -0.1).getHexString()}`);
    this.glow.material.color.copy(floor);
    this.rocks.material.color.copy(floor).lerp(sky, 0.55);
  }

  /** Looks at a point on the floor from this high up, and this far to the south. */
  aim(x: number, y: number, height: number, back: number): void {
    this.height = height;
    this.camera.position.set(x, height, y + back);
    this.camera.lookAt(x, 0, y);
    this.camera.updateMatrixWorld();
    this.glow.position.x = x * 0.5;
    this.glow.position.z = y * 0.5;
  }
  toScreen(x: number, h: number, y: number): { x: number; y: number } {
    const v = new THREE.Vector3(x, h, y).project(this.camera);
    return { x: ((v.x + 1) / 2) * innerWidth, y: ((1 - v.y) / 2) * innerHeight };
  }

  /** Lighter rendering for phones. */
  setMobile(on: boolean): void { this.mobile = on; this.resize(); }
  private resize(): void {
    const { renderer, sun, mobile, quality } = this, size = mobile ? 1024 : 2048;
    let ratio = Math.min(mobile ? 1.5 : 2, devicePixelRatio) * [1, 0.8, 0.8, 0.6][quality];
    // Without graphics acceleration every pixel counts, so draw a fixed number and stretch the picture.
    if (software) ratio = Math.min(ratio, Math.sqrt(SOFT_PIXELS[quality] / (innerWidth * Math.max(1, innerHeight))));
    renderer.setPixelRatio(ratio);
    sun.castShadow = !software && quality < 2;
    this.blob.visible = !sun.castShadow;
    renderer.setSize(innerWidth, innerHeight, false);
    this.camera.aspect = innerWidth / Math.max(1, innerHeight);
    this.camera.updateProjectionMatrix();
    if (sun.shadow.mapSize.x === size) return;
    sun.shadow.mapSize.setScalar(size);
    sun.shadow.map?.dispose();
    sun.shadow.map = null;
  }

  /** Call every frame with the milliseconds since the last one. Lowers the quality when frames keep coming late. */
  pace(ms: number): void {
    // A very long gap means the tab was hidden or something else blocked the browser.
    if (ms > 1000 || document.hidden) { this.gaps = []; this.span = 0; return; }
    this.gaps.push(ms);
    this.span += ms;
    // Judge after 120 frames, or sooner when they are so slow that waiting for 120 would take long.
    if (this.gaps.length < 120 && (this.span < 1500 || this.gaps.length < 5)) return;
    const s = this.gaps.sort((a, b) => a - b), usual = s[s.length >> 1];
    // The faster frames show how quickly this screen can refresh.
    this.refresh = Math.min(this.refresh, Math.max(4, s[s.length >> 2]));
    this.gaps = [];
    this.span = 0;
    if (this.quality < 3 && (usual > 19 || (!software && usual > 9 && usual > this.refresh * 1.45))) { this.quality++; this.resize(); }
  }

  render(dt: number): void {
    this.time += dt;
    for (let i = 0; i < this.rocks.count; i++) {
      const a = i * 2.4 + this.time * 0.012 * (1 + (i % 3)), r = 17 + ((i * 7.7) % 17), s = 0.4 + ((i * 3.1) % 1.3);
      this.m.makeRotationFromEuler(new THREE.Euler(Math.sin(this.time * 0.2 + i) * 0.3, i + this.time * 0.05, 0)).scale(new THREE.Vector3(s, s, s)).setPosition(Math.cos(a) * r, -6 - ((i * 5.3) % 9) + Math.sin(this.time * 0.5 + i) * 0.5, Math.sin(a) * r);
      this.rocks.setMatrixAt(i, this.m);
    }
    this.rocks.instanceMatrix.needsUpdate = true;
    const fog = this.scene.fog as THREE.Fog | null;
    if (fog) { fog.near = this.height + 14; fog.far = this.height + 45; }
    this.floor.cull(this.camera);
    this.renderer.render(this.scene, this.camera);
  }
}
