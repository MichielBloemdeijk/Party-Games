import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { software } from "../../../core/client/device.ts";
import { Looks } from "../../../core/client/looks/index.ts";
import { TILES, tileAt } from "../../../core/shared/hex.ts";
import { LAND, SIZE, isOpen } from "../map.ts";
import { BUILD, isStorm, type Cells } from "../rules.ts";
import type { FlareState, Fx } from "../schema.ts";
import type { Content } from "../spec.ts";
import { calm, clock, makeBase, makeHole, makeShip, makeSky, makeSpiral, makeStorm, makeWreck, setBase, softDot, type Style } from "./art.ts";
import { BoardMesh, type Paint } from "./board.ts";
import { Systems } from "./systems.ts";

interface ShipModel { obj: THREE.Group; size: number; base: THREE.Mesh | null; color: THREE.Color; key: string; at: number; x: number; z: number; fromX: number; fromZ: number; t: number; face: number; born: number }
/** The galaxy as you see it: what everybody knows, or your own plan. */
export interface Seen { owners: Cells; ships: Cells; done: Cells; builds: Cells; wrecks: Cells }
interface Spark { x: number; y: number; z: number; vx: number; vy: number; vz: number; life: number; max: number; size: number; c: THREE.Color }
const MAX_SPARKS = 700, RING = new THREE.RingGeometry(0.86, 1, 48).rotateX(-Math.PI / 2);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

export class FlareView {
  readonly camera = new THREE.PerspectiveCamera(42, 1, 0.5, 400);
  private renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  private composer: EffectComposer | null = null;
  readonly looks: Looks;
  private arm = "#5b3fd6";
  private bloom: UnrealBloomPass | null = null;
  private board = new BoardMesh();
  private systems = new Systems();
  private spiral: { mesh: THREE.Mesh; target: THREE.WebGLRenderTarget } | null = null;
  private sky: THREE.WebGLRenderTarget | null = null;
  private hole: { obj: THREE.Group; face: THREE.Object3D } | null = null;
  private starLight = new THREE.PointLight("#ffd9a0", 90, 60, 1.6);
  private landKey = "";
  private skyKey = "";
  private ships = new Map<number, ShipModel>();
  private wrecks = new Map<number, THREE.Object3D>();
  private rings: { mesh: THREE.Mesh; at: number; size: number }[] = [];
  private jumps: { from: number; to: number; at: number }[] = [];
  private sparks: Spark[] = [];
  private dots: THREE.Points;
  private wave: THREE.Mesh;
  private waveAt = -99;
  private shake = 0;
  private quality = 0;
  private slow = 0;
  /** Where the camera looks, and how far away it is. The goals are followed smoothly. */
  private look = { x: 0, z: 0, d: 30 };
  goal = { x: 0, z: 0, d: 30 };
  private size = 7;

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: !software, powerPreference: "high-performance" });
    this.looks = new Looks(this.renderer);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    const key = new THREE.DirectionalLight("#dfe8ff", 2.4);
    key.position.set(-8, 16, 10);
    this.starLight.position.set(0, 2.2, 0);
    this.scene.add(new THREE.HemisphereLight("#a9bcff", "#2b2146", 1.3), key, this.starLight, this.board.obj, this.systems.obj);
    if (!software) {
      this.composer = new EffectComposer(this.renderer, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 }));
      this.bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.28, 0.45, 0.85);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      this.composer.addPass(this.bloom);
      this.composer.addPass(new OutputPass());
    }
    const geo = new THREE.BufferGeometry();
    for (const [k, n] of [["position", 3], ["color", 3], ["size", 1]] as const) geo.setAttribute(k, new THREE.BufferAttribute(new Float32Array(MAX_SPARKS * n), n));
    this.dots = new THREE.Points(geo, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { map: { value: softDot() }, k: { value: 1 } },
      vertexShader: "attribute vec3 color; attribute float size; uniform float k; varying vec3 c; void main() { c = color; vec4 m = modelViewMatrix * vec4(position, 1.); gl_PointSize = size * k / -m.z; gl_Position = projectionMatrix * m; }",
      fragmentShader: "uniform sampler2D map; varying vec3 c; void main() { gl_FragColor = vec4(c, texture2D(map, gl_PointCoord).a); }",
    }));
    this.dots.frustumCulled = false;
    this.wave = new THREE.Mesh(new THREE.CircleGeometry(1, 48, -Math.PI / 6, Math.PI / 3).rotateX(Math.PI / 2), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { t: { value: 0 }, c: { value: new THREE.Color("#ff9a3d") }, clock },
      vertexShader: "varying vec2 p; void main() { p = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }",
      fragmentShader: "varying vec2 p; uniform float t, clock; uniform vec3 c; void main() { float r = length(p), a = atan(p.y, p.x), f = t * 1.25; float front = smoothstep(f, f - .04, r) * exp(-(f - r) * 5.); float streak = .65 + .35 * sin(a * 60. + sin(r * 30. - clock * 20.)); gl_FragColor = vec4(mix(c, vec3(1.), front * .6) * 2., front * streak * smoothstep(.524, .47, abs(a)) * (1. - t * t)); }",
    }));
    this.wave.position.y = 0.5;
    this.wave.visible = false;
    this.scene.add(this.dots, this.wave);
    this.resize();
    addEventListener("resize", () => this.resize());
  }

  /** Changes the look. Call update() afterwards. */
  setStyle(style: Style): void {
    calm.value = style === "clear" ? 1 : 0;
    for (const m of this.ships.values()) this.drop(m);
    this.ships.clear();
    this.systems.restyle();
    this.dim();
  }
  /** The scenery steps back in the clear style. */
  private dim(): void {
    const quiet = calm.value > 0;
    this.scene.backgroundIntensity = quiet ? 0.22 : 1;
    if (this.spiral) (this.spiral.mesh.material as THREE.MeshBasicMaterial).color.setScalar(quiet ? 0.055 : 0.254);
    this.starLight.intensity = quiet ? 25 : 90;
  }
  private drop(m: ShipModel): void { this.scene.remove(m.obj); if (m.base) { this.scene.remove(m.base); (m.base.material as THREE.Material).dispose(); } }
  /** A ring that spreads over a system, to show that something happened there. */
  private ripple(i: number, c: THREE.Color, size = 1): void {
    if (i < 0) return;
    const mesh = new THREE.Mesh(RING, new THREE.MeshBasicMaterial({ color: c, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    mesh.position.set(TILES[i].x, 0.25, TILES[i].y);
    this.scene.add(mesh);
    this.rings.push({ mesh, at: performance.now(), size });
  }

  private resize(): void {
    const w = innerWidth, h = innerHeight, ratio = Math.min(devicePixelRatio, [2, 1.25, 1, 0.7][this.quality]) * (software ? 0.6 : 1);
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(w, h, false);
    this.composer?.setPixelRatio(ratio);
    this.composer?.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    ((this.dots.material as THREE.ShaderMaterial).uniforms.k).value = (h * ratio) / Math.tan((this.camera.fov * Math.PI) / 360) / 2;
    this.systems.scale.value = ((this.dots.material as THREE.ShaderMaterial).uniforms.k).value;
  }
  /** Lowers the quality in steps when the device cannot keep up. */
  pace(ms: number): void {
    if (document.hidden || ms > 400) return;
    this.slow = mix(this.slow, ms, 0.02);
    if (this.slow > 27 && this.quality < 3) { this.quality++; this.slow = 16; this.resize(); }
  }

  /** The system under a point of the screen, or -1. */
  pick(x: number, y: number): number {
    const p = this.ground(x, y), i = p ? tileAt(p.x, p.z) : -1;
    return i >= 0 && isOpen(this.land[i]) ? i : -1;
  }
  private land: ArrayLike<number> = [];
  private ray = new THREE.Raycaster();
  private floor = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private ground(x: number, y: number): THREE.Vector3 | null {
    this.ray.setFromCamera(new THREE.Vector2((x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2), this.camera);
    return this.ray.ray.intersectPlane(this.floor, new THREE.Vector3());
  }
  /** Where a system is on the screen. */
  project(i: number): { x: number; y: number } {
    const v = new THREE.Vector3(TILES[i].x, 0, TILES[i].y).project(this.camera);
    return { x: (v.x + 1) * innerWidth / 2, y: (1 - v.y) * innerHeight / 2 };
  }
  drag(x0: number, y0: number, x1: number, y1: number): void {
    const a = this.ground(x0, y0), b = this.ground(x1, y1);
    if (!a || !b) return;
    const lim = this.size * 1.1, clamp = (v: number) => Math.max(-lim, Math.min(lim, v));
    this.goal.x = clamp(this.goal.x + a.x - b.x); this.goal.z = clamp(this.goal.z + a.z - b.z);
    this.look.x = this.goal.x; this.look.z = this.goal.z;
  }
  zoom(by: number): void { this.goal.d = Math.max(9, Math.min(this.size * 4.2, this.goal.d * by)); }
  focus(i: number, d = this.goal.d): void { this.goal = { x: TILES[i].x, z: TILES[i].y, d }; }
  /** How far the whole galaxy sits above the middle, as a part of its size. */
  lift = 0.16;
  /** Shows the whole galaxy. */
  overview(): void { this.goal = { x: 0, z: this.size * this.lift, d: this.size * 2.75 * Math.max(1, 1.25 / this.camera.aspect) }; }

  // ---------------------------------------------------------------- what is where

  event(f: Fx, color: (o: number) => THREE.Color, content: Content): void {
    const now = performance.now(), hit = (at: number, c: THREE.Color, n: number, power: number) => this.burst(TILES[at].x, 0.5, TILES[at].y, c, n, power);
    const shake = (v: number) => { this.shake = Math.max(this.shake, v * content.view.main.shake); };
    if (f.k === "move") this.jumps.push({ from: f.from, to: f.to, at: now });
    if (f.k === "take") { this.ripple(f.at, color(f.by)); hit(f.at, color(f.by), 10, 2.5); if (f.lost) { hit(f.at, new THREE.Color("#ffb060"), 24 + f.lost * 14, 3 + f.lost); shake(0.1 + f.lost * 0.06); } }
    if (f.k === "place") { this.ripple(f.at, color(f.by), 0.8); hit(f.at, color(f.by), 16, 2); }
    if (f.k === "clash") { this.ripple(f.at, new THREE.Color("#fff2c0"), 1.5); hit(f.at, new THREE.Color("#fff2c0"), 45, 4); shake(0.25); }
    if (f.k === "bounce") this.jumps.push({ from: f.from, to: f.to, at: now });
    if (f.k === "end") { hit(TILES.findIndex((t) => !t.ring), new THREE.Color("#ffffff"), 300, 22); shake(1); }
    if (f.k === "wreck") hit(f.at, new THREE.Color("#ff8040"), 26, 3.5);
    if (f.k === "salvage") hit(f.at, new THREE.Color("#8dffb0"), 18, 2);
    if (f.k === "fall") { this.ripple(f.at, new THREE.Color("#ff9a50"), 3.5); hit(f.at, new THREE.Color("#ffffff"), 150, 10); hit(f.at, new THREE.Color("#ff7a30"), 120, 6); shake(0.9); }
    if (f.k === "flare") { this.waveAt = now; this.wave.rotation.y = (-f.dir * Math.PI) / 3; shake(0.6); }
  }
  private burst(x: number, y: number, z: number, c: THREE.Color, n: number, power: number): void {
    for (let i = 0; i < n * (software ? 0.4 : 1) && this.sparks.length < MAX_SPARKS; i++) {
      const a = Math.random() * 7, u = Math.random() * 1.4 - 0.4, s = Math.sqrt(Math.max(0, 1 - u * u)), v = power * (0.3 + Math.random()), max = 0.5 + Math.random() * 0.8;
      this.sparks.push({ x, y, z, vx: Math.cos(a) * s * v, vy: u * v, vz: Math.sin(a) * s * v, life: max, max, size: 0.18 + Math.random() * 0.3, c });
    }
  }

  private setLand(s: FlareState, content: Content): void {
    const level = content.levels[s.level] ?? Object.values(content.levels)[0], land = [...s.land], key = land.join("") + level.holeColor, look = level.armColor + level.holeColor;
    this.land = land;
    if (this.skyKey === look && key === this.landKey) return;
    this.landKey = key;
    this.size = 4;
    let hole = 0;
    for (let i = 0; i < SIZE; i++) {
      if (land[i] === LAND.HOLE) hole = Math.max(hole, TILES[i].ring + 0.8);
      if (isOpen(land[i])) this.size = Math.max(this.size, Math.hypot(TILES[i].x, TILES[i].y));
    }
    if (this.skyKey !== look) {
      this.skyKey = look;
      this.sky?.dispose();
      this.arm = level.armColor;
      this.sky = makeSky(this.renderer, level.armColor, software ? 512 : 1024);
      this.scene.background = this.sky.texture;
      if (this.spiral) { this.scene.remove(this.spiral.mesh); this.spiral.target.dispose(); (this.spiral.mesh.material as THREE.Material).dispose(); }
      const target = makeSpiral(this.renderer, level.armColor, level.holeColor, software ? 512 : 2048);
      const mesh = new THREE.Mesh(new THREE.CircleGeometry(1, 64).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: target.texture, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: "#8a8a8a" }));
      mesh.position.y = -1.6;
      mesh.renderOrder = -1;
      this.scene.add(mesh);
      this.spiral = { mesh, target };
    }
    this.spiral!.mesh.scale.setScalar(this.size * 1.75);
    if (this.hole) this.scene.remove(this.hole.obj);
    this.hole = makeHole(level.holeColor, Math.max(0.5, hole * 0.72));
    this.scene.add(this.hole.obj);
    this.systems.setGalaxy(land);
    this.starLight.color.set(level.holeColor);
    (this.wave.material as THREE.ShaderMaterial).uniforms.c.value.set(level.holeColor);
    this.dim();
    this.overview();
  }

  /** `mine` is you while you are planning, and otherwise 0. */
  update(state: FlareState, s: Seen, content: Content, hex: (o: number) => string, paint: Paint, mine: number): void {
    const now = performance.now();
    this.setLand(state, content);
    this.board.update(this.land, s.owners as unknown as ArrayLike<number>, paint);
    this.systems.update(this.land, state.lanes as unknown as ArrayLike<number>, s.owners as unknown as ArrayLike<number>, s.builds as unknown as ArrayLike<number>, hex, paint.color, paint.dead);
    this.jumps = this.jumps.filter((j) => now - j.at < 1200);

    const old = new Map(this.ships);
    this.ships.clear();
    const place = (i: number, m: ShipModel) => this.ships.set(i, m);
    for (let i = 0; i < SIZE; i++) {
      if (!s.ships[i]) continue;
      const key = s.ships[i] + hex(s.owners[i]), j = this.jumps.findLast((x) => x.to === i), t = TILES[i], from = j ? old.get(j.from) : undefined;
      let m = old.get(i);
      if (from && !(s.ships[j!.from] && from.key === s.ships[j!.from] + hex(s.owners[j!.from]))) {
        if (m) this.drop(m);
        old.delete(j!.from);
        m = from;
        Object.assign(m, { fromX: m.x, fromZ: m.z, t: 0, face: Math.atan2(t.x - m.x, t.y - m.z), at: i });
        this.jumps.splice(this.jumps.indexOf(j!), 1);
      }
      old.delete(i);
      if (!m) {
        const face = Math.atan2(-t.x, -t.y);
        m = { base: null, size: 1, color: paint.color(s.owners[i]), obj: makeShip(s.ships[i], hex(s.owners[i])), key, at: i, x: t.x, z: t.y, fromX: t.x, fromZ: t.y, t: 1, face, born: now };
        m.obj.rotation.y = face;
        this.scene.add(m.obj);
      } else if (m.key !== key) {
        this.scene.remove(m.obj);
        const turnTo = m.obj.rotation.y;
        m.obj = makeShip(s.ships[i], hex(s.owners[i]));
        m.obj.rotation.y = turnTo;
        m.key = key;
        m.color = paint.color(s.owners[i]);
        this.scene.add(m.obj);
      }
      place(i, m);
    }
    for (const m of old.values()) this.drop(m);
    for (const [i, m] of this.ships) {
      const yours = mine > 0 && s.owners[i] === mine;
      // Large in the clear style, but the long ones should not cover their neighbours.
      m.size = calm.value ? 1.36 - 0.07 * s.ships[i] : 1.12;
      m.obj.userData.ready = yours && !s.done[i];
      if (!calm.value) continue;
      if (!m.base) this.scene.add((m.base = makeBase()));
      setBase(m.base, hex(s.owners[i]), s.ships[i], yours ? (s.done[i] ? 1 : 2) : 0);
    }

    for (let i = 0; i < SIZE; i++) {
      const w = this.wrecks.get(i), kind = !s.wrecks[i] ? "" : isStorm(s.wrecks[i]) ? "storm" : "wreck";
      if ((w?.name ?? "") !== kind) {
        if (w) { this.scene.remove(w); this.wrecks.delete(i); }
        if (kind) { const n = kind === "storm" ? makeStorm() : makeWreck(); n.name = kind; n.position.x = TILES[i].x; n.position.z = TILES[i].y; n.rotation.y = i; this.scene.add(n); this.wrecks.set(i, n); }
      }
    }
    // Fleets hover above the star.
    for (const [i, m] of this.ships) m.obj.userData.high = s.builds[i] & BUILD.CORE ? 0.75 : 0.6;
  }

  render(dt: number, content: Content): void {
    const now = performance.now(), T = (clock.value += dt);
    for (const m of this.ships.values()) {
      const t = TILES[m.at];
      m.t = Math.min(1, m.t + dt / 0.38);
      const e = m.t * m.t * (3 - 2 * m.t), arc = Math.sin(e * Math.PI);
      m.x = mix(m.fromX, t.x, e); m.z = mix(m.fromZ, t.y, e);
      const ready = m.obj.userData.ready as boolean, high = m.obj.userData.high as number, grow = Math.min(1, (now - m.born) / 250);
      m.obj.position.set(m.x, high + arc * 0.7 + Math.sin(T * (ready ? 4 : 1.3) + m.at) * (ready ? 0.09 : 0.03), m.z);
      const d = Math.atan2(Math.sin(m.face - m.obj.rotation.y), Math.cos(m.face - m.obj.rotation.y));
      m.obj.rotation.y += d * Math.min(1, dt * 14);
      m.obj.rotation.z = -d * 0.5;
      m.obj.scale.setScalar(m.size * (0.3 + 0.7 * grow));
      m.base?.position.set(m.x, 0.06, m.z);
      const going = m.t < 1, burn = going ? 1.5 : ready ? 0.75 : 0.35;
      (m.obj.userData.flames as THREE.Object3D[]).forEach((f, n) => f.scale.set(1, 1, burn * (0.85 + 0.15 * Math.sin(T * 40 + m.at + n * 2))));
      if (going && m.t > 0 && Math.random() < 0.8) { const a = m.obj.rotation.y; this.burst(m.x - Math.sin(a) * 0.6, m.obj.position.y, m.z - Math.cos(a) * 0.6, m.color, 1, 0.25); }
    }
    this.systems.animate(dt);
    this.rings = this.rings.filter(({ mesh, at, size }) => {
      const f = (now - at) / 650, mat = mesh.material as THREE.MeshBasicMaterial;
      if (f >= 1) { this.scene.remove(mesh); mat.dispose(); return false; }
      mesh.scale.setScalar(size * (0.25 + 0.75 * (1 - (1 - f) ** 3)));
      mat.opacity = 1 - f;
      return true;
    });
    for (const w of this.wrecks.values()) if (w.name === "wreck") w.rotation.y += dt * 0.12;
    if (this.spiral) this.spiral.mesh.rotation.y += dt * 0.006;
    this.hole?.face.quaternion.copy(this.camera.quaternion);

    const P = this.dots.geometry.attributes.position as THREE.BufferAttribute, C = this.dots.geometry.attributes.color as THREE.BufferAttribute, S = this.dots.geometry.attributes.size as THREE.BufferAttribute;
    this.sparks = this.sparks.filter((p) => (p.life -= dt) > 0);
    this.sparks.forEach((p, i) => {
      const k = Math.exp(-dt * 2.2), f = p.life / p.max;
      p.vx *= k; p.vy *= k; p.vz *= k;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      P.setXYZ(i, p.x, p.y, p.z); C.setXYZ(i, p.c.r * f * 1.6, p.c.g * f * 1.6, p.c.b * f * 1.6); S.setX(i, p.size * (0.4 + f));
    });
    this.dots.geometry.setDrawRange(0, this.sparks.length);
    P.needsUpdate = C.needsUpdate = S.needsUpdate = true;

    const age = (now - this.waveAt) / 1900;
    this.wave.visible = age < 1;
    if (age < 1) { this.wave.scale.setScalar(this.size + 3); (this.wave.material as THREE.ShaderMaterial).uniforms.t.value = age; }

    const k = 1 - Math.exp(-dt * 7);
    this.look.x = mix(this.look.x, this.goal.x, k); this.look.z = mix(this.look.z, this.goal.z, k); this.look.d = mix(this.look.d, this.goal.d, k);
    this.shake = Math.max(0, this.shake - dt * 1.6);
    const j = this.shake * this.shake * 0.5, { x, z, d } = this.look;
    this.camera.position.set(x + (Math.random() - 0.5) * j, d * 0.82 + (Math.random() - 0.5) * j, z + d * 0.6);
    this.camera.lookAt(x, 0, z);
    if (this.bloom) this.bloom.strength = content.view.main.bloom * (calm.value ? 0.45 : 1);
    this.looks.use("flare");
    if (this.looks.render(this.scene, this.camera, { focus: new THREE.Vector3(this.look.x, 0, this.look.z), sky: this.arm, hide: [this.spiral?.mesh] })) return;
    if (this.composer && this.quality < 3) this.composer.render(dt); else this.renderer.render(this.scene, this.camera);
  }
}
