import * as THREE from "three";
import { colorOf, COLORS, TEAM_COLORS } from "../../../core/client/character.ts";
import { software, solid } from "../../../core/client/device.ts";
import { Effects } from "../../../core/client/effects.ts";
import { Looks } from "../../../core/client/looks/index.ts";
import { BLOCKS, BUILT, CELL, teamOf } from "../cave.ts";
import type { BreachState, Player } from "../schema.ts";
import type { Content, LevelDef, SkinId } from "../spec.ts";
import { Hazard, bridge } from "./hazard.ts";
import { LOOKS } from "./looks/index.ts";
import { Character, box, small, some, trash, type Block, type Building, type Look, type Put } from "./looks/shapes.ts";
import { SKINS, skinOf } from "./skins.ts";

const HIGH = 0.8;
/** How much is drawn without a graphics card, from good to fast. */
const SOFT_PIXELS = [960 * 540, 800 * 450, 640 * 360];
const BUILDINGS = Object.keys(BUILT) as Building[];
export interface Known { w: number; h: number; cells: Uint8Array }

interface Flying { obj: THREE.Group; age: number }

export class BreachView {
  readonly renderer: THREE.WebGLRenderer;
  readonly looks: Looks;
  readonly fx: Effects;
  private scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(34, 1, 1, 160);
  private sun = new THREE.DirectionalLight();
  private lamp = new THREE.PointLight("#ffffff", 0, 8, 1.4);
  private sky = new THREE.HemisphereLight();
  private skin: SkinId | null = null;
  private look!: Look;
  /** What the blocks are made of, by the names in the look. */
  private layers = new Map<string, THREE.InstancedMesh>();
  private floor: THREE.Mesh | null = null;
  private hazard = new Hazard();
  private planks = SKINS.dwarves.bridge.planks;
  private around: THREE.Group | null = null;
  private things = new Map<number, { c: number; obj: THREE.Group; move: ((now: number) => void) | void }>();
  private bodies = new Map<string, { look: string; body: Character }>();
  private flying = new Map<string, Flying>();
  private ghost: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private ring: THREE.Mesh;
  private way: THREE.Mesh;
  private spot: THREE.Mesh;
  private doom: THREE.Mesh[] = [];
  private left = new Map<number, number>();
  private stale = true;
  private at = { x: 10, y: 10, zoom: 15 };
  private known: Known | null = null;
  private now = 0;
  private rocks: { level: LevelDef; content: Content } | null = null;
  zoom = 0;
  private quality = 0;
  private pace = { frames: 0, time: -4, before: 0 };
  /** Draws less when this device can't keep up, and goes back if that didn't help. */
  private keepUp(dt: number): void {
    const p = this.pace;
    if (p.before < 0) return;
    // The first seconds are always slow.
    p.time += dt;
    if (p.time < 0) return;
    p.frames++;
    if (p.time < 2) return;
    const each = p.time / p.frames;
    if (p.before && each > p.before * 0.92) { this.quality--; p.before = -1; }
    else if (each > 1 / 45 && this.quality < 2) { this.quality++; p.before = each; }
    p.frames = p.time = 0;
  }
  private ratio(): number {
    if (software) return Math.min(1, Math.sqrt(SOFT_PIXELS[this.quality] / Math.max(1, innerWidth * innerHeight)));
    return Math.min([small ? 1.5 : 2, small ? 1.25 : 1.5, 1][this.quality], devicePixelRatio);
  }

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: !software });
    this.looks = new Looks(this.renderer);
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.shadowMap.enabled = !software;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.bias = -0.0008;
    this.scene.add(this.sky, this.sun, this.sun.target, this.lamp);
    this.fx = new Effects(this.scene);
    this.scene.add(this.hazard.obj);
    this.ghost = new THREE.Mesh(box, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.45, depthWrite: false }));
    this.ghost.visible = false;
    this.scene.add(this.ghost);
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.5, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.8, depthWrite: false }));
    this.scene.add(this.ring);
    // Over everything, because a bomb goes over rock.
    const aim = new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.55, depthWrite: false, depthTest: false });
    this.way = new THREE.Mesh(new THREE.PlaneGeometry(1, 0.12).rotateX(-Math.PI / 2).translate(0.5, 0, 0), aim);
    this.spot = new THREE.Mesh(new THREE.RingGeometry(0.93, 1, 40).rotateX(-Math.PI / 2), aim);
    this.way.visible = this.spot.visible = false;
    this.way.renderOrder = this.spot.renderOrder = 9;
    this.scene.add(this.way, this.spot);
    for (let i = 0; i < 4; i++) {
      const m = new THREE.Mesh(box, new THREE.MeshBasicMaterial({ color: "#ff2d12", transparent: true, opacity: 0.3, depthWrite: false }));
      m.visible = false;
      this.doom.push(m);
      this.scene.add(m);
    }
  }

  /** The map changed, or somebody edited the blocks. */
  setMap(known: Known, level: LevelDef, content: Content): void {
    this.dress(skinOf(content));
    this.known = known;
    this.rocks = { level, content };
    this.left.clear();
    this.stale = true;
  }
  /** Throws away everything that was made for another skin. */
  private dress(skin: SkinId): void {
    if (skin === this.skin) return;
    this.skin = skin;
    this.look = LOOKS[skin];
    for (const m of this.layers.values()) this.drop(m);
    this.layers.clear();
    for (const m of [...this.things.values(), ...this.flying.values()]) trash(m.obj);
    for (const d of this.bodies.values()) trash(d.body.obj);
    this.things.clear(); this.flying.clear(); this.bodies.clear();
    this.layFloor(null, 0, 0);
    if (this.model) { trash(this.model.obj); this.model = null; }
    const { colors, light, hazard, bridge } = SKINS[skin];
    this.hazard.restyle(hazard);
    this.planks = bridge.planks;
    this.scene.background = new THREE.Color(colors.background);
    this.stage.background = new THREE.Color(colors.stage);
    this.sky.color.set(light.sky); this.sky.groundColor.set(light.ground); this.sky.intensity = light.much;
    this.sun.color.set(light.sun); this.sun.intensity = light.bright;
    this.lamp.color.set(light.lamp); this.lamp.intensity = light.glow;
  }
  private drop(m: THREE.InstancedMesh): void {
    this.scene.remove(m);
    for (const one of [m.material].flat()) { (one as THREE.MeshStandardMaterial).map?.dispose(); one.dispose(); }
    m.dispose();
  }
  changed(at: number[]): void { for (const i of at) this.left.delete(i); this.stale = true; }
  chip(i: number, left: number): void { this.left.set(i, left); this.stale = true; }

  private layFloor(level: LevelDef | null, w: number, h: number): void {
    const key = level ? `${w} ${h} ${level.floorColor}` : "";
    if (this.floor?.name === key) return;
    if (this.floor) { (this.floor.material as THREE.MeshStandardMaterial).map?.dispose(); this.floor.geometry.dispose(); trash(this.floor); this.floor = null; }
    if (this.around) { trash(this.around); this.around = null; }
    if (!level) return;
    const c = document.createElement("canvas"), g = c.getContext("2d")!, P = this.look.grain;
    c.width = w * P; c.height = h * P;
    g.fillStyle = level.floorColor;
    g.fillRect(0, 0, c.width, c.height);
    this.look.floor(g, w, h, P);
    const map = new THREE.CanvasTexture(c);
    map.colorSpace = THREE.SRGBColorSpace;
    if (P <= 8) map.magFilter = THREE.NearestFilter;
    this.floor = new THREE.Mesh(new THREE.PlaneGeometry(w, h).rotateX(-Math.PI / 2), solid({ map, roughness: 1 }));
    this.floor.position.set(w / 2, 0, h / 2);
    this.floor.receiveShadow = true;
    this.floor.name = key;
    this.around = this.look.around?.(w, h) ?? null;
    this.scene.add(this.floor, ...(this.around ? [this.around] : []));
  }

  private rebuild(): void {
    this.stale = false;
    const { w, h, cells } = this.known!, { level, content } = this.rocks!, { colors } = SKINS[this.skin!], m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3();
    this.layFloor(level, w, h);
    this.hazard.set(this.known!);
    const open = (i: number) => cells[i] === CELL.FLOOR || cells[i] === CELL.HAZARD || (cells[i] >= 16 && cells[i] < CELL.UNKNOWN), used = new Map<string, number>();
    const put: Put = (shape, color, x, up, y, sx, sy, sz, rx = 0, ry = 0, rz = 0) => {
      const n = used.get(shape) ?? 0, r = this.layer(shape, n);
      r.setMatrixAt(n, m.compose(p.set(x, up, y), rx || ry || rz ? q.setFromEuler(e.set(rx, ry, rz)) : q.identity(), s.set(sx, sy, sz)));
      r.setColorAt(n, color);
      used.set(shape, n + 1);
    };
    const rock = new THREE.Color(), other = new THREE.Color();
    for (let i = 0; i < cells.length; i++) {
      const k = cells[i], x = i % w, y = Math.floor(i / w);
      if (open(i)) continue;
      const near = [-w - 1, -w, -w + 1, -1, 1, w - 1, w, w + 1].some((d) => open(i + d)), left = this.left.get(i) ?? 1, wall = k === CELL.WALL;
      const kind: string = BLOCKS[k] ?? (wall ? "wall" : k === CELL.UNKNOWN ? "unknown" : "edge"), own = content.blocks[kind]?.blockColor, dim = near ? 1 : colors.deep[kind === "dirt" ? 0 : 1];
      const high = (k === CELL.UNKNOWN ? 0.75 : wall ? 1.5 : HIGH + some(i) * 0.12) * (0.45 + 0.55 * left);
      if (own) rock.set(this.look.whole.includes(kind) ? own : level.rockColor).offsetHSL(0, 0, (some(i + 7) - 0.5) * 0.06).multiplyScalar(dim);
      else rock.set(wall ? colors.wall[(x + y) % 2 ? 0 : 1] : kind === "edge" ? colors.bedrock : colors.unknown);
      this.look.block({ i, x: x + 0.5, y: y + 0.5, high, kind, rock, color: own ?? "", near, shade: (c, much = dim) => other.set(c).multiplyScalar(much) } satisfies Block, put);
    }
    for (const [name, r] of this.layers) { r.count = used.get(name) ?? 0; r.instanceMatrix.needsUpdate = true; if (r.instanceColor) r.instanceColor.needsUpdate = true; }
    for (const [i, t] of this.things) if (cells[i] !== t.c) { trash(t.obj); this.things.delete(i); }
    cells.forEach((k, i) => { if (teamOf(k) && !this.things.has(i)) this.things.set(i, { c: k, ...this.furnish(k, i) }); });
  }
  /** The mesh of this shape, with room for one more than `n`. It grows when it is full. */
  private layer(name: string, n: number): THREE.InstancedMesh {
    const old = this.layers.get(name);
    if (old && n < old.instanceMatrix.count) return old;
    const shape = this.look.shapes[name], size = old ? n * 2 : 256, r = new THREE.InstancedMesh(shape.geo, old?.material ?? shape.material(), size);
    r.setColorAt(0, new THREE.Color());
    if (old) { r.instanceMatrix.array.set(old.instanceMatrix.array); r.instanceColor!.array.set(old.instanceColor!.array); this.scene.remove(old); old.dispose(); }
    r.castShadow = r.receiveShadow = !shape.flat;
    r.frustumCulled = false;
    this.layers.set(name, r);
    this.scene.add(r);
    return r;
  }

  private furnish(k: number, i: number): { obj: THREE.Group; move: ((now: number) => void) | void } {
    const { w, cells } = this.known!, obj = new THREE.Group(), color = TEAM_COLORS[teamOf(k)], what = BUILDINGS.find((b) => BUILT[b] === (k & 15))!;
    obj.position.set(i % w + 0.5, 0, Math.floor(i / w) + 0.5);
    this.scene.add(obj);
    if (what === "bridge") { bridge(obj, color, this.planks, cells, i, w); return { obj, move: undefined }; }
    // The core covers two by two blocks, and the first of them draws it.
    if (what === "core" && (cells[i - 1] === k || cells[i - w] === k)) return { obj, move: undefined };
    return { obj, move: this.look.furnish(what, obj, color, i) };
  }

  /** Where on the floor the mouse points. */
  pointAt(px: number, py: number): { x: number; y: number } {
    const ray = new THREE.Raycaster(), out = new THREE.Vector3();
    ray.setFromCamera(new THREE.Vector2(px / innerWidth * 2 - 1, 1 - py / innerHeight * 2), this.camera);
    ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.3), out);
    return { x: out.x, y: out.z };
  }
  toScreen(x: number, y: number, up: number): { x: number; y: number } {
    const v = new THREE.Vector3(x, up, y).project(this.camera);
    return { x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight };
  }
  /** Shows where something would be built. */
  setGhost(at: { x: number; y: number; ok: boolean } | null): void {
    this.ghost.visible = !!at;
    if (!at) return;
    this.ghost.position.set(Math.floor(at.x) + 0.5, 0.4, Math.floor(at.y) + 0.5);
    this.ghost.scale.set(0.96, 0.8, 0.96);
    this.ghost.material.color.set(at.ok ? "#7dff8a" : "#ff5a4a");
  }
  /** A line that shows where a shot goes, with a circle for how wide a bomb blows up. */
  setAim(from: { x: number; y: number }, shot: { angle: number; far: number; wide: number } | null): void {
    this.way.visible = !!shot;
    this.spot.visible = !!shot?.wide;
    if (!shot) return;
    this.way.position.set(from.x, 0.3, from.y);
    this.way.rotation.y = -shot.angle;
    this.way.scale.x = Math.max(0.01, shot.far);
    this.spot.position.set(from.x + Math.cos(shot.angle) * shot.far, 0.3, from.y + Math.sin(shot.angle) * shot.far);
    this.spot.scale.setScalar(shot.wide || 1);
  }
  hit(id: string): void { this.bodies.get(id)?.body.hit(); }

  update(state: BreachState, me: string, pos: (p: Player) => { x: number; y: number; aim: number }, dt: number, focus: { x: number; y: number }, wide: boolean, sees: (x: number, y: number) => boolean): void {
    if (!this.known || !this.rocks) return;
    this.now += dt;
    if (this.stale) this.rebuild();
    const { w, h } = this.known, self = state.players.get(me);
    this.ring.visible = !!self?.alive && self.inGame && !wide;
    this.ring.position.set(focus.x, 0.03, focus.y);

    for (const [id, p] of state.players) {
      const at = pos(p), shown = p.alive && p.inGame && sees(at.x, at.y), look = `${colorOf(p)} ${COLORS[p.color % COLORS.length]}`;
      let d = this.bodies.get(id);
      if (!shown || d?.look !== look) { if (d) { trash(d.body.obj); this.bodies.delete(id); d = undefined; } if (!shown) continue; }
      if (!d) { d = { look, body: new Character(this.look.character(...look.split(" ") as [string, string])) }; this.scene.add(d.body.obj); this.bodies.set(id, d); }
      let foe = false;
      for (const o of state.players.values()) if (o.alive && o.inGame && o.team !== p.team && Math.hypot(o.x - p.x, o.y - p.y) < 3.2 && sees(o.x, o.y)) foe = true;
      d.body.update(p, at.x, at.y, at.aim, foe, dt);
    }
    for (const [id, d] of this.bodies) if (!state.players.has(id)) { trash(d.body.obj); this.bodies.delete(id); }

    for (const [id, a] of state.arrows) {
      const f = this.fly(id, (g) => { this.look.arrow(g, TEAM_COLORS[a.team]); g.rotation.y = -Math.atan2(a.vy, a.vx); }, dt);
      const x = a.x + a.vx * f.age, y = a.y + a.vy * f.age;
      f.obj.position.set(x, 0.5, y);
      f.obj.visible = sees(x, y);
    }
    for (const [id, b] of state.bombs) {
      const f = this.fly(id, (g) => this.look.bomb(g), dt);
      const k = Math.min(1, f.age / b.fly), x = b.x + (b.tx - b.x) * k, y = b.y + (b.ty - b.y) * k;
      f.obj.position.set(x, 0.18 + Math.sin(k * Math.PI) * 1.4, y);
      f.obj.scale.setScalar(k < 1 ? 1 : 1 + 0.25 * Math.abs(Math.sin((f.age - b.fly) * 14)));
      f.obj.visible = sees(x, y);
    }
    for (const [id, f] of this.flying) if (!state.arrows.has(id) && !state.bombs.has(id)) { trash(f.obj); this.flying.delete(id); }
    for (const t of this.things.values()) t.move?.(this.now);

    this.hazard.update(dt, this.fx, focus);
    // The part of the cave that is coming down
    const a = state.safe, bad = a < 1, x0 = w / 2 * (1 - a), x1 = w - x0, y0 = h / 2 * (1 - a), y1 = h - y0;
    ([[x0 / 2, h / 2, x0, h], [(x1 + w) / 2, h / 2, w - x1, h], [w / 2, y0 / 2, x1 - x0, y0], [w / 2, (y1 + h) / 2, x1 - x0, h - y1]] as const).forEach(([x, y, sx, sy], i) => {
      const m = this.doom[i];
      m.visible = bad && sx > 0.01 && sy > 0.01;
      m.position.set(x, 0.5, y);
      m.scale.set(Math.max(0.01, sx), 1, Math.max(0.01, sy));
      (m.material as THREE.MeshBasicMaterial).opacity = 0.26 + Math.sin(this.now * 5) * 0.06;
    });
    if (bad && Math.random() < dt * 25) {
      const x = Math.random() * w, y = Math.random() * h;
      if (x < x0 || x > x1 || y < y0 || y > y1) this.fx.burst(x, 3, y, 5, SKINS[this.skin!].colors.falling, { speed: 1, up: 0, size: 0.4, life: 0.9 });
    }

    const wideZoom = Math.max(h + 3, (w + 3) / Math.max(0.5, innerWidth / innerHeight)), zoom = wide ? wideZoom : this.zoom * (small ? 0.8 : 1) * Math.max(1, Math.min(1.7, innerHeight / innerWidth)), k = 1 - Math.exp(-dt * (wide ? 4 : 9));
    this.at.x += ((wide ? w / 2 : focus.x) - this.at.x) * k;
    this.at.y += ((wide ? h / 2 : focus.y) - this.at.y) * k;
    this.at.zoom += (zoom - this.at.zoom) * (1 - Math.exp(-dt * 5));
    this.fx.update(dt);
    this.keepUp(dt);
    const width = innerWidth, height = innerHeight, r = this.renderer;
    if (r.getPixelRatio() !== this.ratio()) r.setPixelRatio(this.ratio());
    this.sun.castShadow = !software && !small && this.quality < 1;
    if (r.domElement.width !== Math.floor(width * r.getPixelRatio()) || r.domElement.height !== Math.floor(height * r.getPixelRatio())) r.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    const far = this.at.zoom / 2 / Math.tan(this.camera.fov / 2 * Math.PI / 180), shake = this.fx.trauma ** 2 * 0.5 * this.shake, jx = Math.sin(this.now * 71) * shake, jy = Math.cos(this.now * 57) * shake;
    this.camera.position.set(this.at.x + jx, far * 0.87, this.at.y + far * 0.49 + jy);
    this.camera.lookAt(this.at.x + jx, 0, this.at.y + jy);
    this.lamp.position.set(focus.x, 1.7, focus.y);
    this.sun.position.set(this.at.x - 9, 20, this.at.y + 7);
    this.sun.target.position.set(this.at.x, 0, this.at.y);
    const s = Math.max(12, this.at.zoom), cam = this.sun.shadow.camera;
    if (Math.abs(cam.right - s) > 0.5) { Object.assign(cam, { left: -s, right: s, top: s, bottom: -s, near: 1, far: 60 }); cam.updateProjectionMatrix(); }
    this.looks.use("breach");
    if (!this.looks.render(this.scene, this.camera, { focus: new THREE.Vector3(this.at.x, 0, this.at.y), me: self?.alive && !wide ? { x: focus.x, y: 0.5, z: focus.y, aim: pos(self).aim } : null, sky: "#2a2430" })) r.render(this.scene, this.camera);
  }
  shake = 1;

  // ---------------------------------------------------------------- the menu

  private stage = new THREE.Scene();
  private lens = new THREE.PerspectiveCamera(30, 1.7, 0.1, 20);
  private skipped = 0;
  private model: { look: string; obj: THREE.Group; body: Character } | null = null;
  /** Draws somebody of this clan for the menu, with one level of gear after another. Call before `update`, which draws over it. */
  portrait(to: HTMLCanvasElement, coat: string, own: string, now: number): void {
    const look = `${coat} ${own}`, r = this.renderer, size = r.getSize(new THREE.Vector2()), W = 272, H = 160, n = r.getPixelRatio(), t = now / 1000;
    // Without graphics acceleration, every fourth frame is enough.
    if (!this.skin || size.x < W || size.y < H || (software && this.skipped++ % 4)) return;
    if (!this.stage.children.length) {
      const sun = new THREE.DirectionalLight("#fff3dd", 2.6);
      sun.position.set(3, 5, 4);
      this.stage.add(new THREE.HemisphereLight("#dfe8ff", "#5a4f58", 1.6), sun);
      this.lens.position.set(0, 1.9, 3.3);
      this.lens.lookAt(0, 0.74, 0);
    }
    if (this.model?.look !== look) {
      if (this.model) trash(this.model.obj);
      const body = new Character(this.look.character(coat, own)), obj = new THREE.Group().add(body.obj);
      this.model = { look, obj, body };
      this.stage.add(obj);
    }
    const level = 1 + Math.floor(t / 3) % 3, fights = Math.floor(t / 9) % 2 > 0;
    this.model.body.update({ pick: level, sword: level, bow: level, armour: level, swings: Math.floor(t / 1.5) % 256 }, 0, 0, 1.1 + Math.sin(t / 1.5) * 0.7, fights, 1 / 60);
    r.setViewport(0, 0, W, H); r.setScissor(0, 0, W, H); r.setScissorTest(true);
    r.render(this.stage, this.lens);
    r.setScissorTest(false); r.setViewport(0, 0, size.x, size.y);
    if (to.width !== W * n) { to.width = W * n; to.height = H * n; }
    to.getContext("2d")!.drawImage(r.domElement, 0, r.domElement.height - H * n, W * n, H * n, 0, 0, W * n, H * n);
  }

  private fly(id: string, make: (g: THREE.Group) => void, dt: number): Flying {
    let f = this.flying.get(id);
    if (!f) { f = { obj: new THREE.Group(), age: 0 }; make(f.obj); this.scene.add(f.obj); this.flying.set(id, f); } else f.age += dt;
    return f;
  }
}
