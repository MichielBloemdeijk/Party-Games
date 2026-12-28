import * as THREE from "three";
import type { SkinDef } from "../../../core/shared/common.ts";
import { Cinema, sunlight } from "../../../core/client/cinema.ts";
import { solid } from "../../../core/client/device.ts";
import { ModernBody } from "../../../core/client/models.ts";
import { Planet, planetTime } from "../../../core/client/planet.ts";
import { still } from "../../../core/client/portraits.ts";
import { Space } from "../../../core/client/space.ts";

export interface Actor { id: string; color: string; skin: SkinDef; /** How high their pillar is, from 0 to 1. */ high: number; happy: boolean; away: boolean; first: boolean }
/** A part of the screen, in pixels. */
export interface Box { left: number; top: number; width: number; height: number }
interface Pillar { group: THREE.Group; shaft: THREE.Mesh; cap: THREE.Group; body: ModernBody; /** On top of their hat, and it moves along with their head. */ head: THREE.Object3D; hat: number; key: string; born: number; high: number; x: number; z: number; ring: THREE.MeshStandardMaterial; crown: THREE.Mesh; /** Seconds since it came. */ worn: number; /** Where they walk to another place from, and how far along they are. */ from: number; to: number; walk: number; /** Just got a point: 1, and then less. */ bump: number }

/** In metres: between two people, the lowest and highest pillar, how far every row is behind the one in front of it, and the highest pillar when there are rows. FROM is how far the camera looks down, with one row and with more. */
const GAP = 1.62, LOW = 0.35, HIGH = 3.3, BACK = 4.7, ROWS = 1.7, FROM = [0.13, 0.8], FALL = 0.5;
const shaftGeo = new THREE.CylinderGeometry(0.56, 0.62, 1, 40).translate(0, -0.5, 0), capGeo = new THREE.CylinderGeometry(0.68, 0.64, 0.14, 48), ringGeo = new THREE.TorusGeometry(0.655, 0.035, 12, 56).rotateX(Math.PI / 2);
const steel = solid({ color: "#3a4468", roughness: 0.45, metalness: 0.45 }), dark = solid({ color: "#232a45", roughness: 0.6, metalness: 0.35 }), plate = solid({ color: "#59658a", roughness: 0.5, metalness: 0.4 }), gold = solid({ color: "#ffc34d", roughness: 0.28, metalness: 0.55, side: THREE.DoubleSide });
const lamp = new THREE.MeshStandardMaterial({ color: "#1b2036" }), lights = [new THREE.Color("#5fd4ff"), new THREE.Color("#ffb14d")];
// Each instance carries the light it gives off. The casing stays the same colour.
lamp.onBeforeCompile = (shader) => {
  shader.fragmentShader = shader.fragmentShader.replace("#include <color_fragment>", "totalEmissiveRadiance = vColor.rgb;");
};
/** A crown: a band whose upper edge goes up and down. */
const crownGeo = (() => {
  const g = new THREE.CylinderGeometry(0.28, 0.22, 0.2, 40, 1, true), v = g.getAttribute("position");
  for (let i = 0; i < v.count; i++) if (v.getY(i) > 0) v.setY(i, 0.02 + 0.2 * Math.abs(Math.cos(Math.atan2(v.getZ(i), v.getX(i)) * 2.5)));
  g.computeVertexNormals();
  return g;
})();

/** Rows of nearly the same length, so nobody stands alone at the back as if they won. */
const even = (n: number, cols: number): number => Math.ceil(n / Math.ceil(n / cols));
/** Everybody on a pillar that grows with their points, on a platform high above a planet. */
export class Stage {
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(27, 1, 0.1, 900);
  readonly film: Cinema;
  private space: Space;
  private floor = new THREE.Group();
  private lamps?: THREE.InstancedMesh;
  private glow = new THREE.Color();
  private pillars = new Map<string, Pillar>();
  private time = 0;
  /** Where the camera is, and where the picture is on the screen. It glides to a new place. */
  private view = { far: 30, x: 0, y: 0, high: 2, aim: 1.5, from: FROM[0] };
  private set = false;
  private size = { w: 6, d: 1 };

  constructor(canvas: HTMLCanvasElement) {
    this.film = new Cinema(canvas, this.scene, this.camera);
    this.space = new Space(this.film.renderer, { colors: { a: "#7a3fd0", b: "#2f7fe0", sun: "#ffc27a" }, seed: 9, near: 46, far: 280, clouds: 9, rocks: 60, sun: new THREE.Vector3(-0.6, 0.2, -0.75) });
    this.scene.background = this.space.background;
    this.scene.add(this.space.obj);
    const light = new THREE.Vector3(-0.5, 0.45, 0.35), big = new Planet("ocean", 70, 6, light), small = new Planet("desert", 9, 2, light), moon = new Planet("ice", 3, 4, light);
    big.obj.position.set(-24, -84, -70); big.obj.rotation.set(1.1, 0, 0.5); small.obj.position.set(52, 30, -130); small.ring(1.4, 2.1, "#ffd9a8", 0.4); small.obj.rotation.z = -0.4; moon.obj.position.set(-44, 26, -120);
    this.scene.add(big.obj, small.obj, moon.obj);
    sunlight(this.scene, new THREE.Vector3(-0.4, 0.75, 0.8), 11, "#8fb4ff");
    this.scene.add(this.floor);
    addEventListener("resize", () => { this.set = false; });
  }

  /** The platform, as wide as it has to be. */
  private build(w: number, d: number): void {
    this.size = { w, d };
    this.floor.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose(); });
    this.lamps?.dispose(); this.floor.clear();
    const rx = w / 2 + 1.5, rz = d / 2 + 1.9, slab = (grow: number, y: number, h: number, mat: THREE.Material) => {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, h, 96), mat);
      m.scale.set(rx + grow, 1, rz + grow); m.position.y = y - h / 2; m.receiveShadow = true; this.floor.add(m); return m;
    };
    slab(0, 0, 0.3, plate); slab(-0.22, 0.02, 0.1, dark); slab(-0.6, -0.3, 0.5, dark); slab(-1.1, -0.8, 0.6, steel);
    for (const grow of [-0.42, -0.5]) { const r = new THREE.Mesh(new THREE.TorusGeometry(1, 0.012, 8, 120).rotateX(Math.PI / 2), gold); r.scale.set(rx + grow, 1, rz + grow); r.position.y = 0.025; this.floor.add(r); }
    const n = Math.round((rx + rz) * 3.4), m = new THREE.Object3D();
    this.lamps = new THREE.InstancedMesh(new THREE.BoxGeometry(0.3, 0.1, 0.09), lamp, n);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      m.position.set(Math.cos(a) * rx, -0.13, Math.sin(a) * rz); m.lookAt(m.position.x + Math.cos(a) / rx, -0.13, m.position.z + Math.sin(a) / rz);
      m.updateMatrix(); this.lamps.setMatrixAt(i, m.matrix);
    }
    this.floor.add(this.lamps);
  }

  private make(a: Actor, key: string): Pillar {
    const group = new THREE.Group(), shaft = new THREE.Mesh(shaftGeo, steel), cap = new THREE.Group(), body = new ModernBody(a.color, a.skin);
    const ring = new THREE.MeshStandardMaterial({ color: a.color, emissive: a.color, emissiveIntensity: 0.9, roughness: 0.4 }), top = new THREE.Mesh(capGeo, plate), light = new THREE.Mesh(ringGeo, ring), crown = new THREE.Mesh(crownGeo, gold), head = body.obj.getObjectByName("head")!;
    top.position.y = -0.07; light.position.y = -0.02; crown.visible = false;
    for (const m of [shaft, top]) m.castShadow = m.receiveShadow = true;
    body.obj.traverse((o) => { if (o instanceof THREE.Mesh) o.castShadow = true; });
    // How high their own hat is, measured from the neck.
    body.obj.updateMatrixWorld(true);
    const at = head.getWorldPosition(new THREE.Vector3()), size = head.getWorldScale(new THREE.Vector3()).y, hat = (new THREE.Box3().setFromObject(head).max.y - at.y) / size;
    crown.scale.setScalar(1.15 / size); head.add(crown); cap.add(top, light, body.obj); group.add(shaft, cap); this.scene.add(group);
    return { group, shaft, cap, body, head, hat, key, born: this.time, high: 0, x: NaN, z: 0, ring, crown, worn: 0, from: 0, to: 0, walk: 1, bump: 0 };
  }
  private drop(id: string): void {
    const p = this.pillars.get(id)!;
    this.scene.remove(p.group); p.body.dispose(); p.ring.dispose(); this.pillars.delete(id);
  }

  /** `at` is where everybody has to fit. */
  draw(dt: number, all: Actor[], at: Box): void {
    this.time += dt; planetTime.value += dt;
    // ---- who stands where: in rows when the place is narrow
    const n = all.length, shape = at.width / Math.max(1, at.height);
    const cols = n <= 3 || shape > n * 0.21 ? n : even(n, Math.max(3, Math.min(n, Math.ceil(Math.sqrt(n * shape * 1.7))))), rows = Math.max(1, Math.ceil(n / Math.max(1, cols)));
    /** From left to right, and forwards. All pillars stand on the same floor, so a higher one always means more points. The best are in the last row, and the camera looks down over the others. */
    const spots = all.map((_, i): [number, number] => {
      const row = Math.floor(i / cols), many = Math.min(cols, n - row * cols), shift = row % 2 && many === cols ? GAP / 2 : 0, back = rows - 1 - row;
      return [(i % cols - (many - 1) / 2) * GAP + shift, -back * BACK];
    });
    const grow = rows > 1 ? ROWS : HIGH - LOW;
    const deep = (rows - 1) * BACK, from = FROM[rows > 1 ? 1 : 0], cos = rows > 1 ? 1 / Math.hypot(1, from) : 1, wide = Math.max(1, ...spots.map((s) => Math.abs(s[0]) * 2)) + GAP;
    if (Math.abs(this.size.w - wide) > 0.1 || Math.abs(this.size.d - deep) > 0.1 || !this.floor.children.length) this.build(wide, deep);
    this.floor.position.z = -deep / 2;
    // ---- the people
    const gone = new Set(this.pillars.keys()), k = 1 - Math.exp(-dt * 5);
    all.forEach((a, i) => {
      gone.delete(a.id);
      const key = a.color + JSON.stringify(a.skin); let p = this.pillars.get(a.id);
      if (p && p.key !== key) { this.drop(a.id); p = undefined; }
      if (!p) this.pillars.set(a.id, (p = this.make(a, key)));
      const [x, z] = spots[i], aside = this.stars.length > 0 && !this.stars.includes(a.id), to = aside ? -2.8 : LOW + a.high * grow;
      // In a shot of its own the others go down into the floor for a moment.
      if (!this.set || Number.isNaN(p.x)) { p.x = p.from = p.to = x; p.z = z; p.high = to; p.walk = 1; }
      if (Math.abs(p.to - x) > 0.3) { p.from = p.x; p.to = x; p.walk = 0; }
      // Whoever goes up in the order passes in front, and the others make room behind.
      p.walk = Math.min(1, p.walk + dt / 0.9); p.bump *= Math.exp(-dt * 7);
      const step = p.walk * p.walk * (3 - 2 * p.walk), arc = Math.sin(Math.PI * step) * (p.to < p.from ? 1 : -0.75);
      p.x = p.from + (x - p.from) * step; p.z += (z - p.z) * k; p.high += (to - p.high) * (1 - Math.exp(-dt * (aside ? 7 : 3.2)));
      p.group.position.set(p.x, 0, p.z + arc * 1.35); p.cap.position.y = p.high; p.shaft.position.y = p.high - 0.1; p.shaft.scale.y = Math.max(0.05, p.high - 0.1);
      // It falls out of the sky, and from then on it belongs to the head.
      p.worn = a.first ? p.worn + dt : 0; p.crown.visible = a.first; const drop = Math.max(0, 1 - p.worn / FALL); p.crown.position.y = p.hat + (0.1 + drop * drop * 3.4) * p.crown.scale.y / 1.15; p.crown.rotation.y = p.worn * 0.9 + drop * 9;
      p.ring.emissiveIntensity = a.away ? 0.1 : 0.9 + (a.happy ? 0.8 * Math.sin(this.time * 6) ** 2 : 0) + p.bump * 3;
      p.body.obj.visible = !a.away;
      p.body.pose({ ...still, dt, aim: Math.PI / 2 + Math.sin(this.time * 0.6 + i * 2.1) * 0.3 - x * 0.035, cheer: a.happy });
      p.body.obj.position.y = a.happy ? Math.abs(Math.sin(this.time * 5 + i)) * 0.16 : 0;
      p.body.obj.position.y += p.walk < 1 ? Math.abs(Math.sin(p.walk * Math.PI * 2)) * 0.3 : 0; p.body.obj.scale.set(1 + p.bump * 0.1, 1 - p.bump * 0.13, 1 + p.bump * 0.1);
    });
    for (const id of gone) this.drop(id);
    // ---- the camera: as far away as needed, with the platform in its part of the screen
    const w = wide + 0.7, high = LOW + grow * Math.max(0.35, ...all.map((a) => a.high)) + 2.75 + 1.15, tall = (high + deep * from) * cos + (rows > 1 ? 1 : 0), tan = Math.tan(this.camera.fov * Math.PI / 360);
    const far = innerHeight / (2 * tan) * Math.max(w / Math.max(60, at.width), tall / Math.max(60, at.height)), v = this.view, e = this.set ? 1 - Math.exp(-dt * 2.6) : 1;
    this.set = true;
    v.far += (far - v.far) * e; v.x += (at.left + at.width / 2 - innerWidth / 2 - v.x) * e; v.y += (at.top + at.height / 2 - innerHeight / 2 - v.y) * e; v.aim += (high / 2 - (rows > 1 ? 1.75 : 1.45) - v.aim) * e; v.from += (from - v.from) * e;
    // ---- a shot of its own: only these people, and all of them, in one part of the screen
    const star = this.stars.map((id) => this.pillars.get(id)).filter((p): p is Pillar => !!p);
    this.near = Math.max(0, Math.min(1, this.near + (this.stars.length && star.length ? dt : -dt) / 0.45));
    const L = this.look.set(0, v.aim, -deep / 2); let dist = v.far, sx = v.x, sy = v.y, rise = v.from;
    if (this.near > 0) {
      if (star.length) {
        const xs = star.map((p) => p.x), ys = star.map((p) => p.high), low = Math.min(...ys) - 1.4, high = Math.max(...ys) + 2.95, b = this.box, m = Math.max((high - low) / b.height, (Math.max(...xs) - Math.min(...xs) + 1.9) / b.width);
        this.shot.set((Math.max(...xs) + Math.min(...xs)) / 2, (low + high) / 2, star[0].z); this.close = innerHeight / (2 * tan) * m;
      }
      const n = this.near * this.near * (3 - 2 * this.near), b = this.box;
      L.lerp(this.shot, n); dist = Math.exp(Math.log(dist) + (Math.log(this.close) - Math.log(dist)) * n); sx += (b.left + b.width / 2 - innerWidth / 2 - sx) * n; sy += (b.top + b.height / 2 - innerHeight / 2 - sy) * n; rise += (0.04 - rise) * n;
    }
    this.camera.setViewOffset(innerWidth, innerHeight, -sx, -sy, innerWidth, innerHeight);
    const sway = Math.sin(this.time * 0.14) * 0.05 + (this.near > 0 ? Math.sin(this.time * 0.9) * 0.05 * this.near : 0);
    this.camera.position.set(L.x + Math.sin(sway) * dist, L.y + dist * rise, L.z + Math.cos(sway) * dist).sub(L).setLength(dist).add(L); this.camera.lookAt(L);
    this.camera.updateMatrixWorld();
    // ---- everything else
    this.space.update(dt, this.camera, this.film.height);
    if (this.lamps) {
      for (let i = 0; i < this.lamps.count; i++) {
        const intensity = 0.9 + 1.7 * Math.max(0, Math.sin(this.time * 2 - i * 0.8)) ** 4;
        this.lamps.setColorAt(i, this.glow.copy(lights[i % 2]).multiplyScalar(intensity));
      }
      this.lamps.instanceColor!.needsUpdate = true;
    }
    this.film.render(dt);
  }

  /** Seconds until a crown is on somebody's head. */
  static readonly fall = FALL;
  private near = 0; private close = 10; private stars: string[] = []; private box: Box = { left: 0, top: 0, width: 1, height: 1 };
  private look = new THREE.Vector3(); private shot = new THREE.Vector3();
  /** Fills this part of the screen with these people, from their plate to a crown above their hat. Nobody: back to everybody. */
  frame(who: string[], at?: Box): void { this.stars = who; if (at) this.box = at; }
  /** A point lands on somebody. */
  bump(id: string): void { const p = this.pillars.get(id); if (p) p.bump = 1; }
  private spot = new THREE.Vector3();
  /** Where the name of somebody belongs: just below their feet. */
  label(id: string): { x: number; y: number; scale: number } | null {
    const p = this.pillars.get(id);
    if (!p) return null;
    const v = this.spot.set(p.x, p.high - 0.3, p.group.position.z + 0.7).project(this.camera);
    return { x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight, scale: innerHeight / (2 * Math.tan(this.camera.fov * Math.PI / 360)) / this.camera.position.distanceTo(p.group.position) };
  }
}
