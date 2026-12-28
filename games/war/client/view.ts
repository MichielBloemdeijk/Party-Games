import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { software } from "../../../core/client/device.ts";
import { planetTime } from "../../../core/client/planet.ts";
import { Space } from "../../../core/client/space.ts";
import { ModernBody } from "../../../core/client/models.ts";
import type { SkinDef } from "../../../core/shared/common.ts";
import { UNIT_IDS, type Army } from "../finale.ts";
import { homeAt } from "../map.ts";
import type { Front, Seen } from "../schema.ts";
import { R, SUN, clock, cruiser, makeBeam, makeGlobe, makeHole, makeHome, makePlanet, makeShield, makeSpiral, softDot, unitShape } from "./art.ts";
import { worldOf } from "../worlds.ts";
import type { Podium } from "./podium.ts";
import { formation } from "./fleets.ts";
import { MODELS, unitModel } from "./models.ts";

/** World units per unit of the map. */
const S = 5, MAX = 520, SPARKS = 400;
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
interface Spark { p: THREE.Vector3; v: THREE.Vector3; life: number; max: number; size: number; c: THREE.Color }
interface Globe { obj: THREE.Group; key: string; free: () => void; x: number; z: number; gone: number }
/** What the page adds to what everybody sees. */
export interface Marks { reach: Set<number>; mine: number; selected: number; targets: Set<number>;
  /** Where you and your fleets go, as lines. Homes are below zero. */
  routes: { from: number; to: number; you: boolean }[] }

export class WarView {
  readonly camera = new THREE.PerspectiveCamera(40, 1, 0.5, 400);
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private composer: EffectComposer | null = null;
  private globes: Globe[] = [];
  private homes: { key: string; obj: THREE.Group; free: () => void; bodies: { body: ModernBody; x: number }[]; x: number; z: number }[] = [];
  private lanes = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.6, depthWrite: false }));
  private laneKey = "";
  private rings: THREE.Mesh[] = [];
  private regions: THREE.Mesh[] = [];
  private shields: THREE.Mesh[] = [];
  private beam = makeBeam("#ffd166");
  private hole = makeHole("#ff9a4d", 1.25);
  private units = UNIT_IDS.map((u) => { const m = new THREE.InstancedMesh(unitShape(u), new THREE.MeshLambertMaterial({ color: "#fff", flatShading: true, emissive: "#30364a" }), MAX); m.frustumCulled = false; m.count = 0; return m; });
  /** The ships of the fleets: painted, not painted, and the light behind them. */
  private ships: THREE.InstancedMesh[] = [];
  /** The parts of the units that are the same for everybody, once the models are here. */
  private trims: THREE.InstancedMesh[] = [];
  private again: (() => void) | null = null;
  private sparks: Spark[] = [];
  private dots: THREE.Points;
  private ripples: { mesh: THREE.Mesh; at: number }[] = [];
  private flights: { from: THREE.Vector3; to: number; at: number; n: number; of: number; color: THREE.Color; fleet: boolean }[] = [];
  /** Fleets that stay where they are: above which planet or home, of whom, and how many. */
  private posts: { at: number; side: number; n: number }[] = [];
  private space: Space;
  private routes = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { t: clock },
    vertexShader: "attribute vec3 tint; attribute float far; varying vec3 c; varying float d; void main() { c = tint; d = far; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }",
    fragmentShader: "uniform float t; varying vec3 c; varying float d; void main() { gl_FragColor = vec4(c, .18 + .82 * smoothstep(.42, .5, abs(fract(d * .9 - t * .9) - .5) * 2.)); }" }));
  private routeKey = "";
  private quality = 0;
  private slow = 0;
  private look = { x: 0, z: 0, d: 48 };
  goal = { x: 0, z: 0, d: 48 };
  /** The part of the screen that nothing covers, in pixels from the sides. */
  inset = { left: 0, top: 90, right: 0, bottom: 90 };

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: !software, powerPreference: "high-performance" });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    const key = new THREE.DirectionalLight("#fff0dc", 2.6), rim = new THREE.DirectionalLight("#8fb0ff", 1.1);
    key.position.copy(SUN); rim.position.set(10, 5, -12);
    this.scene.add(new THREE.HemisphereLight("#c4d2ff", "#3a2f5c", 1.5), key, rim, this.lanes, this.hole.obj, this.beam, ...this.units);
    this.lanes.position.y = -0.9; this.lanes.renderOrder = 1; this.lanes.frustumCulled = false;
    this.hole.obj.position.y = -0.5;
    this.beam.visible = false;
    if (!software) {
      this.composer = new EffectComposer(this.renderer, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 }));
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      this.composer.addPass(new UnrealBloomPass(new THREE.Vector2(4, 4), 0.32, 0.45, 0.88));
      this.composer.addPass(new OutputPass());
    }
    this.space = new Space(this.renderer, { colors: { a: "#6a43c8", b: "#1d86b8", sun: "#ffb27a" }, seed: 12, near: 62, far: 260, clouds: 11, rocks: 90, sun: new THREE.Vector3(-0.5, -0.45, -0.75) });
    this.scene.background = this.space.background;
    this.scene.add(this.space.obj, this.routes);
    this.routes.frustumCulled = false; this.routes.visible = false; this.routes.renderOrder = 2;
    const disc = new THREE.Mesh(new THREE.PlaneGeometry(76, 76).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: makeSpiral(this.renderer, "#5b6cff", "#ffb36b", software ? 512 : 1024).texture, color: new THREE.Color().setScalar(0.16), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }));
    disc.position.y = -4; disc.renderOrder = -1;
    this.scene.add(disc);
    const geo = new THREE.BufferGeometry();
    for (const [k, n] of [["position", 3], ["color", 3], ["size", 1]] as const) geo.setAttribute(k, new THREE.BufferAttribute(new Float32Array(SPARKS * n), n));
    this.dots = new THREE.Points(geo, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { map: { value: softDot() }, k: { value: 1 } },
      vertexShader: "attribute vec3 color; attribute float size; uniform float k; varying vec3 c; void main() { c = color; vec4 m = modelViewMatrix * vec4(position, 1.); gl_PointSize = size * k / -m.z; gl_Position = projectionMatrix * m; }",
      fragmentShader: "uniform sampler2D map; varying vec3 c; void main() { gl_FragColor = vec4(c, texture2D(map, gl_PointCoord).a); }",
    }));
    this.dots.frustumCulled = false;
    this.scene.add(this.dots);
    this.resize();
    addEventListener("resize", () => this.resize());
    const { hull, rest } = cruiser(), steel = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0.25 });
    const trail = new THREE.ConeGeometry(0.08, 0.7, 8, 1, true).rotateX(-Math.PI / 2).translate(0, 0, -1.05);
    this.ships = [new THREE.InstancedMesh(hull, steel, MAX), new THREE.InstancedMesh(rest, steel, MAX), new THREE.InstancedMesh(mergeGeometries([trail.clone().translate(-0.2, 0, 0), trail.translate(0.2, 0, 0)])!, new THREE.MeshBasicMaterial({ color: "#58c8ff", transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false }), MAX)];
    for (const m of this.ships) { m.frustumCulled = false; m.count = 0; this.scene.add(m); }
    MODELS.whenReady(() => { this.useModels(); this.again?.(); });
  }
  private useModels(): void {
    UNIT_IDS.forEach((u, i) => {
      const parts = unitModel(u), m = this.units[i];
      if (!parts) return;
      m.geometry.dispose(); (m.material as THREE.Material).dispose();
      m.geometry = parts.dyed; m.material = parts.mat;
      const trim = new THREE.InstancedMesh(parts.rest, parts.mat, MAX);
      trim.instanceMatrix = m.instanceMatrix; trim.frustumCulled = false; trim.count = 0;
      this.scene.add(trim); this.trims.push(trim);
    });
  }
  private resize(): void {
    const w = innerWidth, h = innerHeight, ratio = Math.min(devicePixelRatio, [2, 1.25, 1, 0.7][this.quality]) * (software ? 0.6 : 1);
    this.renderer.setPixelRatio(ratio); this.renderer.setSize(w, h, false);
    this.composer?.setPixelRatio(ratio); this.composer?.setSize(w, h);
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
    (this.dots.material as THREE.ShaderMaterial).uniforms.k.value = (h * ratio) / Math.tan((this.camera.fov * Math.PI) / 360) / 2;
  }
  /** Lowers the quality in steps when the device cannot keep up. */
  pace(ms: number): void {
    if (document.hidden || ms > 400) return;
    this.slow = mix(this.slow, ms, 0.02);
    if (this.slow > 27 && this.quality < 3) { this.quality++; this.slow = 16; this.resize(); }
  }

  // ---------------------------------------------------------------- camera

  private place(x: number, z: number, d: number): void { this.camera.position.set(x, d * 0.8, z + d * 0.6); this.camera.lookAt(x, 0, z); }
  /** Moves the camera so that these places fit in the free part of the screen. */
  fit(at: { x: number; z: number }[], most = 90): void {
    if (!at.length) return;
    const free = { l: this.inset.left + 14, r: innerWidth - this.inset.right - 14, t: this.inset.top + 10, b: innerHeight - this.inset.bottom - 10 };
    let x = 0, z = 0, d = 20;
    for (const p of at) { x += p.x / at.length; z += p.z / at.length; }
    const pts = at.flatMap((p) => [[p.x - 2, 0, p.z], [p.x + 2, 0, p.z], [p.x, 2.4, p.z], [p.x, -1, p.z + 1.6]] as [number, number, number][]), v = new THREE.Vector3();
    for (let i = 0; i < 14; i++) {
      this.place(x, z, d); this.camera.updateMatrixWorld();
      let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
      for (const p of pts) { v.set(...p).project(this.camera); const sx = (v.x + 1) / 2 * innerWidth, sy = (1 - v.y) / 2 * innerHeight; x0 = Math.min(x0, sx); x1 = Math.max(x1, sx); y0 = Math.min(y0, sy); y1 = Math.max(y1, sy); }
      const need = Math.max((x1 - x0) / Math.max(60, free.r - free.l), (y1 - y0) / Math.max(60, free.b - free.t)), unit = d * 2 * Math.tan((this.camera.fov * Math.PI) / 360) / innerHeight;
      x += ((x0 + x1) / 2 - (free.l + free.r) / 2) * unit; z += ((y0 + y1) / 2 - (free.t + free.b) / 2) * unit * 1.25;
      d = Math.min(most, Math.max(17, d * mix(1, need, 0.8)));
    }
    this.goal = { x, z, d };
    this.place(this.look.x, this.look.z, this.look.d);
  }
  /** Everything, or only these planets and homes. Homes are below zero: -1 is the first side. */
  show(which?: number[]): void { this.fit((which ?? [...this.globes.map((_, i) => i).filter((i) => this.globes[i].gone < 0), ...this.homes.map((_, i) => -1 - i)]).map((i) => (i < 0 ? this.homes[-1 - i] : this.globes[i])).filter(Boolean)); }
  zoom(k: number): void { this.goal.d = Math.min(90, Math.max(13, this.goal.d * k)); }
  drag(x0: number, y0: number, x1: number, y1: number): void {
    const a = this.ground(x0, y0), b = this.ground(x1, y1);
    if (!a || !b) return;
    const far = 20;
    this.goal.x = this.look.x = Math.max(-far, Math.min(far, this.goal.x + a.x - b.x)); this.goal.z = this.look.z = Math.max(-far, Math.min(far, this.goal.z + a.z - b.z));
    this.place(this.look.x, this.look.z, this.look.d);
  }
  private ray = new THREE.Raycaster();
  private floor = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private ground(x: number, y: number): THREE.Vector3 | null { this.ray.setFromCamera(new THREE.Vector2((x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2), this.camera); return this.ray.ray.intersectPlane(this.floor, new THREE.Vector3()); }
  /** Where something is on the screen. Homes are below zero. */
  screen(i: number, up = 0, out = new THREE.Vector3()): THREE.Vector3 {
    const g = i < 0 ? this.homes[-1 - i] : this.globes[i];
    out.set(g?.x ?? 0, up, g?.z ?? 0).project(this.camera);
    return out.set((out.x + 1) / 2 * innerWidth, (1 - out.y) / 2 * innerHeight, out.z);
  }
  /** Approximate distance in pixels between neighbouring planets at the centre. */
  get laneWidth(): number { return S * innerHeight / (2 * Math.tan(this.camera.fov * Math.PI / 360) * this.look.d); }
  /** The planet under a finger, or the closest one next to it. In the finale homes count too, after the planets. */
  pick(x: number, y: number, homes = false): number {
    let best = -1, close = 1e9;
    const px = this.laneWidth * R / S, size = Math.max(30, px * 1.7), n = this.globes.length;
    for (let i = 0; i < n + (homes ? this.homes.length : 0); i++) {
      if (i < n && this.globes[i].gone >= 0) continue;
      const s = this.screen(i < n ? i : -1 - (i - n), 0.2), d = Math.hypot(s.x - x, s.y - y);
      if (d < size && d < close) { close = d; best = i; }
    }
    return best;
  }

  // ---------------------------------------------------------------- the map

  /** Shows this state of the war. In the finale `front` says who owns what. */
  update(seen: Seen, front: Front | null, colors: string[], skins: Record<string, SkinDef>, faces: Record<string, string>, marks: Marks): void {
    this.again = () => this.update(seen, front, colors, skins, faces, marks);
    const { war } = seen, still = seen.stage === "wait", n = war.sides.length, eco = war.rules.economy;
    // A new war has another map.
    if (this.globes.length !== war.planets.length || this.homes.length !== n || this.globes.some((g, i) => Math.abs(g.x - war.planets[i].x * S) > 0.01)) this.clear();
    war.planets.forEach((p, i) => {
      const f = front?.nodes[i], owner = f ? f.owner : p.owner, building = f ? f.building : p.building;
      const look = { seed: i, world: worldOf(eco ? p.kind : "", i), owner: owner >= 0 ? colors[owner] : "", grey: still, gold: war.gold === i && war.twists.includes("gold"), building, level: f ? f.level : p.level, wonder: p.wonder, laws: front ? 0 : p.laws.length, shield: !front && p.shield, dark: !front && p.dark };
      const key = JSON.stringify([look, MODELS.ready]), old = this.globes[i];
      if (f?.gone && old && old.gone < 0) { old.gone = 0; this.ripple(i, "#ff7a4d"); }
      if (old?.key === key) return;
      if (old) { this.scene.remove(old.obj); old.free(); }
      const { obj, free: drop } = makePlanet(look), globe = makeGlobe(look), free = () => { drop(); globe.dispose(); }, g: Globe = { obj, free, key, x: p.x * S, z: p.y * S, gone: old?.gone ?? (f?.gone ? 9 : -1) };
      obj.add(globe.obj);
      obj.position.set(g.x, 0, g.z);
      if (old) obj.rotation.y = old.obj.rotation.y;
      this.globes[i] = g;
      this.scene.add(obj);
    });
    war.sides.forEach((s, i) => {
      const at = homeAt(s.seat, n), paint = s.people.map((id) => seen.ship?.paint[id] ?? []).find((c) => c.length), key = JSON.stringify([colors[i], s.people.map((id) => [faces[id], seen.people[id]?.skin]), s.away, paint, MODELS.ready]), old = this.homes[i];
      if (old?.key === key) return;
      if (old) this.dropHome(old);
      const { obj, free } = makeHome(colors[i], paint), x = at.x * S, z = at.y * S;
      obj.position.set(x, 0, z);
      const bodies = s.away ? [] : s.people.map((id, k) => { const body = new ModernBody(faces[id], skins[seen.people[id].skin] ?? Object.values(skins)[0]), dx = (k - (s.people.length - 1) / 2) * 1.15; body.obj.position.set(x + dx, 0.15, z); body.obj.scale.setScalar(0.95); this.scene.add(body.obj); return { body, x: dx }; });
      this.homes[i] = { key, obj, free, bodies, x, z };
      this.scene.add(obj);
    });
    this.drawLanes(seen, front, colors);
    this.drawRoutes(front ? [] : marks.routes);
    const flown = [...seen.flights], posts = new Map<string, { at: number; side: number; n: number }>();
    if (!front) war.sides.forEach((s, side) => { for (const at of s.fleets) { const k = flown.findIndex((f) => f.side === side && f.from === at); if (k >= 0) { flown.splice(k, 1); continue; } const key = `${at}/${side}`; (posts.get(key) ?? posts.set(key, { at: at < 0 ? -1 - side : at, side, n: 0 }).get(key)!).n++; } });
    this.posts = [...posts.values()];
    // Who holds a region, for the rule that pays for that.
    for (const m of this.regions) if (m) m.visible = false;
    if (!front && war.twists.includes("regions")) war.planets.forEach((p, i) => { const m = (this.regions[i] ??= this.disc(R * 2.6, 0.13)); m.visible = true; m.position.set(p.x * S, -1.1, p.y * S); (m.material as THREE.MeshBasicMaterial).color.setHSL((p.region * 0.37) % 1, 0.8, 0.6); });
    for (const m of this.shields) if (m) m.visible = false;
    if (!front) war.planets.forEach((p, i) => { if (!p.shield) return; const m = (this.shields[i] ??= (() => { const s = makeShield(); this.scene.add(s); return s; })()); m.visible = true; m.position.set(p.x * S, 0, p.y * S); });
    // What you can tap.
    for (const m of this.rings) if (m) m.visible = false;
    war.planets.forEach((p, i) => {
      const kind = front?.nodes[i].doomed ? "#ff4d3d" : marks.selected === i || marks.mine === i ? "#ffd166" : marks.targets.has(i) || marks.reach.has(i) ? "#ffffff" : "";
      if (!kind) return;
      const m = (this.rings[i] ??= this.hoop());
      m.visible = true; m.position.set(p.x * S, -0.75, p.y * S); m.userData.strong = marks.selected === i || marks.mine === i;
      (m.material as THREE.MeshBasicMaterial).color.set(kind).multiplyScalar(kind === "#ffffff" ? 0.9 : 1.4);
    });
    this.homes.forEach((h, k) => {
      const i = war.planets.length + k;
      if (marks.selected !== i) return;
      const m = (this.rings[i] ??= this.hoop());
      m.visible = true; m.position.set(h.x, -0.75, h.z); m.userData.strong = true;
      (m.material as THREE.MeshBasicMaterial).color.set("#ffd166").multiplyScalar(1.4);
    });
    const host = war.host, busy = (seen.stage === "bell" || seen.stage === "play") && !front && host >= 0;
    this.beam.visible = busy;
    if (busy) this.beam.position.set(war.planets[host].x * S, -0.5, war.planets[host].y * S);
    this.hole.obj.scale.setScalar(front ? 1.2 + front.act * 0.28 : 1);
    this.front = front; this.colors = colors.map((c) => new THREE.Color(c));
    this.hosts = new Map(front ? front.nodes.map((v, i) => [i, new THREE.Vector3(v.x * S, 0, v.y * S)]) : []);
  }
  private front: Front | null = null;
  private colors: THREE.Color[] = [];
  private hosts = new Map<number, THREE.Vector3>();
  private disc(r: number, a: number): THREE.Mesh { const m = new THREE.Mesh(new THREE.CircleGeometry(r, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ transparent: true, opacity: a, depthWrite: false })); this.scene.add(m); return m; }
  private hoop(): THREE.Mesh { const m = new THREE.Mesh(new THREE.RingGeometry(R * 1.62, R * 1.86, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false })); this.scene.add(m); return m; }
  private dropHome(h: WarView["homes"][number]): void { this.scene.remove(h.obj); h.free(); for (const b of h.bodies) { this.scene.remove(b.body.obj); b.body.dispose(); } }
  clear(): void {
    for (const g of this.globes) { this.scene.remove(g.obj); g.free(); }
    for (const h of this.homes) this.dropHome(h);
    for (const m of [...this.rings, ...this.regions, ...this.shields]) if (m) m.visible = false;
    this.beam.visible = this.lanes.visible = this.routes.visible = false; this.routeKey = ""; this.posts = [];
    this.globes = []; this.homes = []; this.flights = []; this.laneKey = ""; this.front = null; this.again = null;
  }
  private drawLanes(seen: Seen, front: Front | null, colors: string[]): void {
    const { war } = seen, nodes = front?.nodes ?? war.planets.map((p) => ({ x: p.x, y: p.y, next: p.next, owner: p.owner, gone: false }));
    const homes = front ? [] : war.sides.map((s, i) => ({ ...homeAt(s.seat, war.sides.length), i }));
    const key = JSON.stringify([nodes.map((v) => [v.x, v.y, v.owner, v.gone, v.next.length]), colors, seen.stage === "wait"]);
    if (key === this.laneKey) return;
    this.laneKey = key; this.lanes.visible = true;
    const pos: number[] = [], col: number[] = [], c = new THREE.Color(), line = (ax: number, ay: number, bx: number, by: number, hex: string, w: number) => {
      const dx = bx - ax, dy = by - ay, l = Math.hypot(dx, dy) || 1, nx = -dy / l * w, ny = dx / l * w;
      for (const [x, y] of [[ax + nx, ay + ny], [bx + nx, by + ny], [bx - nx, by - ny], [ax + nx, ay + ny], [bx - nx, by - ny], [ax - nx, ay - ny]]) { pos.push(x * S, 0, y * S); c.set(hex); col.push(c.r, c.g, c.b); }
    };
    nodes.forEach((a, i) => { for (const j of a.next) { const b = nodes[j]; if (j < i || !b || a.gone || b.gone) continue; const same = a.owner >= 0 && a.owner === b.owner && seen.stage !== "wait"; line(a.x, a.y, b.x, b.y, same ? colors[a.owner] : "#7d8bc4", same ? 0.035 : 0.018); } });
    for (const h of homes) for (const j of h.next) line(h.x, h.y, nodes[j].x, nodes[j].y, colors[h.i], 0.012);
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
    this.lanes.geometry.dispose(); this.lanes.geometry = g; (this.lanes.material as THREE.MeshBasicMaterial).side = THREE.DoubleSide;
  }

  // ---------------------------------------------------------------- what happens

  /** Everybody flies from home to where they go. */
  fly(seen: Seen, choices: Record<string, number>, sideOf: (id: string) => number, instant = false): void {
    const at = new Map<number, string[]>();
    for (const [id, p] of Object.entries(choices)) at.set(p, [...(at.get(p) ?? []), id]);
    this.flights = [];
    for (const [p, ids] of at) ids.forEach((id, n) => { const s = sideOf(id), h = this.homes[s]; if (h) this.flights.push({ from: new THREE.Vector3(h.x, 0.5, h.z), to: p, at: instant ? 1 : -0.12 * n, n, of: ids.length, color: new THREE.Color(this.colors[s]), fleet: false }); });
    seen.flights.forEach((f, n) => { this.flights.push({ from: this.at(f.from < 0 ? -1 - f.side : f.from).setY(0.5), to: f.to < 0 ? -1 - f.side : f.to, at: instant ? 1 : -0.05 * n, n: n * 0.37 + 0.5, of: 3, color: new THREE.Color(this.colors[f.side]), fleet: true }); });
  }
  land(): void { this.flights = []; }
  private at(i: number): THREE.Vector3 { const g = i < 0 ? this.homes[-1 - i] : this.globes[i], h = this.hosts.get(i); return g ? new THREE.Vector3(g.x, 0, g.z) : h ?? new THREE.Vector3(); }
  ripple(i: number, color: string): void {
    const p = this.at(i), c = new THREE.Color(color), m = new THREE.Mesh(new THREE.RingGeometry(0.86, 1, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: c, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    m.position.set(p.x, 0.1, p.z); this.scene.add(m); this.ripples.push({ mesh: m, at: performance.now() });
    this.burst(p, c, 26);
  }
  private burst(p: THREE.Vector3, c: THREE.Color, n: number, up = 0): void {
    for (let i = 0; i < n && this.sparks.length < SPARKS; i++) { const a = Math.random() * 7, v = 1.5 + Math.random() * 4; this.sparks.push({ p: p.clone().add(new THREE.Vector3(0, up, 0)), v: new THREE.Vector3(Math.cos(a) * v, 2 + Math.random() * 4, Math.sin(a) * v), life: 0, max: 0.7 + Math.random() * 0.7, size: 0.3 + Math.random() * 0.4, c }); }
  }
  render(dt: number, podium?: Podium): void {
    if (podium) { podium.draw(dt, this.renderer, this.scene.background); return; }
    const now = performance.now(), T = (clock.value += dt), k = 1 - Math.exp(-dt * 5);
    this.look.x = mix(this.look.x, this.goal.x, k); this.look.z = mix(this.look.z, this.goal.z, k); this.look.d = mix(this.look.d, this.goal.d, k);
    this.place(this.look.x, this.look.z, this.look.d);
    this.camera.updateMatrixWorld();
    planetTime.value += dt; this.space.update(dt, this.camera, this.renderer.domElement.height);
    this.hole.face.quaternion.copy(this.camera.quaternion);
    this.globes.forEach((g, i) => {
      if (g.gone >= 0) {
        // Into the black hole, in a spiral.
        g.gone += dt; const e = Math.min(1, g.gone / 2.2), a = Math.atan2(g.z, g.x) + e * e * 4, r = Math.hypot(g.x, g.z) * (1 - e * e);
        g.obj.visible = e < 1; g.obj.position.set(Math.cos(a) * r, 0, Math.sin(a) * r); g.obj.scale.setScalar(1 - e * 0.9);
        return;
      }
      g.obj.position.y = Math.sin(T * 0.9 + i * 1.7) * 0.12;
      g.obj.rotation.y = Math.sin(T * 0.25 + i) * 0.35;
    });
    this.homes.forEach((h, i) => {
      h.obj.position.y = Math.sin(T * 1.1 + i * 2.1) * 0.15; h.obj.rotation.y += dt * 0.2;
      for (const b of h.bodies) { b.body.obj.position.y = h.obj.position.y + 0.15; b.body.pose({ dt, vx: 0, vy: 0, aim: Math.PI / 2 + Math.sin(T * 0.5 + i) * 0.4, dashing: false, dashDir: 0, fall: 0, flash: 0, kick: 0, reloading: false, cheer: false, weapon: undefined, size: 1 } as never); }
    });
    for (const m of this.rings) if (m?.visible) { const s = 1 + Math.sin(T * 4) * 0.05; m.scale.set(s, 1, s); (m.material as THREE.MeshBasicMaterial).opacity = m.userData.strong ? 0.95 : 0.5 + 0.28 * Math.sin(T * 4); }

    this.drawUnits(dt, T);
    for (const r of this.ripples) { const t = (now - r.at) / 1100; r.mesh.scale.setScalar(R + t * 5); (r.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 1 - t); if (t > 1) { this.scene.remove(r.mesh); r.mesh.geometry.dispose(); (r.mesh.material as THREE.Material).dispose(); } }
    this.ripples = this.ripples.filter((r) => now - r.at < 1100);
    const { position, color, size } = this.dots.geometry.attributes as Record<string, THREE.BufferAttribute>;
    this.sparks = this.sparks.filter((s) => (s.life += dt) < s.max);
    this.sparks.forEach((s, i) => { s.v.y -= dt * 6; s.p.addScaledVector(s.v, dt); const f = 1 - s.life / s.max; position.setXYZ(i, s.p.x, s.p.y, s.p.z); color.setXYZ(i, s.c.r * f * 1.5, s.c.g * f * 1.5, s.c.b * f * 1.5); size.setX(i, s.size); });
    this.dots.geometry.setDrawRange(0, this.sparks.length);
    position.needsUpdate = color.needsUpdate = size.needsUpdate = true;
    if (this.composer && this.quality < 3) this.composer.render(dt); else this.renderer.render(this.scene, this.camera);
  }
  // Armies are immutable between snapshots from the server.
  private formations = new WeakMap<Army, number[]>();
  private o = new THREE.Object3D();
  private put(u: number, x: number, y: number, z: number, face: number, size: number, c: THREE.Color): void {
    const m = this.units[u];
    if (m.count >= MAX) return;
    this.o.position.set(x, y, z); this.o.rotation.set(0, face, 0); this.o.scale.setScalar(size); this.o.updateMatrix();
    m.setMatrixAt(m.count, this.o.matrix); m.setColorAt(m.count, c); m.count++;
  }
  /** One fleet: a big ship in the middle and two small ones behind it. */
  private squad(x: number, y: number, z: number, face: number, c: THREE.Color): void {
    const s = Math.sin(face), k = Math.cos(face);
    this.sail(x, y, z, face, 0.95, c);
    for (const q of [-1, 1]) this.sail(x + k * q * 0.72 - s * 0.62, y - 0.06, z - s * q * 0.72 - k * 0.62, face, 0.42, c);
  }
  private sail(x: number, y: number, z: number, face: number, size: number, c: THREE.Color): void {
    const [hull] = this.ships, i = hull.count;
    if (i >= MAX) return;
    this.o.position.set(x, y, z); this.o.rotation.set(0, face, 0); this.o.scale.setScalar(size); this.o.updateMatrix();
    for (const m of this.ships) { m.setMatrixAt(i, this.o.matrix); m.count = i + 1; }
    hull.setColorAt(i, c);
  }
  private drawRoutes(all: Marks["routes"]): void {
    const key = JSON.stringify(all);
    if (key === this.routeKey) return;
    this.routeKey = key; this.routes.visible = all.length > 0;
    const pos: number[] = [], tint: number[] = [], far: number[] = [], up = new THREE.Vector3(0, 1, 0);
    for (const r of all) {
      const a = this.at(r.from), b = this.at(r.to), way = b.clone().sub(a), long = way.length(), c = new THREE.Color(r.you ? "#ffd166" : "#8fe3ff"), w = r.you ? 0.13 : 0.09, n = 24;
      if (long < 0.1) continue;
      const side = way.clone().normalize().cross(up).multiplyScalar(w), start = Math.min(0.4, R * 1.5 / long), at = (t: number) => { const q = start + (1 - start * 2) * t; return a.clone().addScaledVector(way, q).setY(0.3 + Math.sin(q * Math.PI) * (r.you ? 1.5 : 0.9)); };
      for (let i = 0; i < n; i++) {
        const p = at(i / n), q = at((i + 1) / n), quad = [[p, 1, i], [q, 1, i + 1], [q, -1, i + 1], [p, 1, i], [q, -1, i + 1], [p, -1, i]] as const;
        for (const [v, s, d] of quad) { pos.push(v.x + side.x * s, v.y, v.z + side.z * s); tint.push(c.r, c.g, c.b); far.push(d / n * long * (1 - start * 2)); }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("tint", new THREE.Float32BufferAttribute(tint, 3)); g.setAttribute("far", new THREE.Float32BufferAttribute(far, 1));
    this.routes.geometry.dispose(); this.routes.geometry = g;
  }
  /** Small ships: where everybody goes, and the armies of the finale. */
  private drawUnits(dt: number, T: number): void {
    for (const m of this.units) m.count = 0;
    for (const m of this.ships) m.count = 0;
    for (const f of this.flights) {
      f.at = Math.min(1, f.at + dt / 1.7);
      const to = this.at(f.to), a = (f.n / f.of) * Math.PI * 2 + T * 0.5, goal = new THREE.Vector3(to.x + Math.cos(a) * R * 1.75, 0.5, to.z + Math.sin(a) * R * 1.75), e = Math.max(0, f.at), s = e * e * (3 - 2 * e), p = f.from.clone().lerp(goal, s);
      p.y += Math.sin(s * Math.PI) * 2.2;
      const face = e < 1 ? Math.atan2(goal.x - f.from.x, goal.z - f.from.z) : -a;
      if (f.fleet) this.squad(p.x, p.y, p.z, face, f.color); else this.put(0, p.x, p.y, p.z, face, 1.7, f.color);
    }
    // Fleets with nothing to do fly slow rounds.
    if (!this.front) for (const q of this.posts) {
      const c = this.at(q.at), r = R * (q.at < 0 ? 1.9 : 1.72);
      for (let n = 0; n < q.n; n++) { const a = T * 0.35 + (n / q.n) * Math.PI * 2 + q.side; this.squad(c.x + Math.cos(a) * r, 0.35, c.z + Math.sin(a) * r, -a, this.colors[q.side]); }
    }
    const f = this.front;
    if (f) {
      const group = (army: Army, x: number, z: number, side: number, limit: number, size: number, spread: (n: number, of: number) => [number, number, number]) => {
        let ships = this.formations.get(army);
        if (!ships) { ships = formation(army, limit); this.formations.set(army, ships); }
        ships.forEach((u, n) => {
          const [dx, dz, face] = spread(n, ships.length);
          this.put(u, x + dx, 0.45 + Math.sin(T * 3 + n * 2) * 0.06, z + dz, face, size, this.colors[side]);
        });
      };
      f.nodes.forEach((v) => {
        if (v.gone) return;
        const sides = Object.keys(v.armies).map(Number), part = Math.PI * 2 / Math.max(1, sides.length);
        sides.forEach((s, k) => group(v.armies[s], v.x * S, v.y * S, s, Math.max(1, Math.floor(8 / sides.length)), 1.18, (n, of) => { const a = T * (sides.length > 1 ? 0.9 : 0.3) + k * part + (n / of) * part, r = R * (sides.length > 1 ? 1.75 : 1.95); return [Math.cos(a) * r, Math.sin(a) * r, sides.length > 1 ? -a - Math.PI / 2 : -a]; }));
        if (sides.length > 1 && Math.random() < dt * 9) this.burst(new THREE.Vector3(v.x * S + (Math.random() - 0.5) * 3, 0.4, v.y * S + (Math.random() - 0.5) * 3), new THREE.Color("#ffb04d"), 3);
      });
      for (const m of f.moves) {
        const a = f.nodes[m.from], b = f.nodes[m.to], x = mix(a.x, b.x, m.at) * S, z = mix(a.y, b.y, m.at) * S, face = Math.atan2(b.x - a.x, b.y - a.y), sx = Math.cos(face), sz = -Math.sin(face);
        group(m.army, x, z, m.side, 3, 1.75, (n) => {
          const wing = n === 0 ? 0 : n === 1 ? -1.2 : 1.2, back = n === 0 ? 0 : 1.35;
          return [sx * wing - Math.sin(face) * back, sz * wing - Math.cos(face) * back, face];
        });
      }
    }
    this.trims.forEach((m, i) => { m.count = this.units[i].count; });
    for (const m of this.ships) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
    for (const m of this.units) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
  }
}
