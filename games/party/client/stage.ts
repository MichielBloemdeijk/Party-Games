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
interface Pillar { group: THREE.Group; shaft: THREE.Mesh; cap: THREE.Group; body: ModernBody; key: string; born: number; high: number; x: number; z: number; ring: THREE.MeshStandardMaterial; crown: THREE.Mesh; /** Where they walk to another place from, and how far along they are. */ from: number; to: number; walk: number; /** Just got a point: 1, and then less. */ bump: number }

/** In metres: between two people, the lowest and highest pillar, and how much a second row is behind and above the first. */
const GAP = 1.62, LOW = 0.35, HIGH = 3.3, BACK = 1.7, STEP = 2.45, ROWS = 0.75;
const shaftGeo = new THREE.CylinderGeometry(0.56, 0.62, 1, 40).translate(0, -0.5, 0), capGeo = new THREE.CylinderGeometry(0.68, 0.64, 0.14, 48), ringGeo = new THREE.TorusGeometry(0.655, 0.035, 12, 56).rotateX(Math.PI / 2);
const steel = solid({ color: "#3a4468", roughness: 0.45, metalness: 0.45 }), dark = solid({ color: "#232a45", roughness: 0.6, metalness: 0.35 }), plate = solid({ color: "#59658a", roughness: 0.5, metalness: 0.4 }), gold = solid({ color: "#ffc34d", roughness: 0.28, metalness: 0.55, side: THREE.DoubleSide });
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
  private lamps: THREE.MeshStandardMaterial[] = [];
  private pillars = new Map<string, Pillar>();
  private confetti = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.12, 0.2), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), 220);
  private bit = new THREE.Object3D();
  private time = 0;
  private fell = 0;
  /** Where the camera is, and where the picture is on the screen. It glides to a new place. */
  private view = { far: 30, x: 0, y: 0, high: 2, aim: 1.5 };
  private set = false;
  private size = { w: 6, d: 1 };
  party = false;
  /** People stand in rows, so there is little room for names. */
  crowded = false;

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
    const paint = ["#ffbf43", "#ff6b81", "#6fe8ff", "#fff3c1", "#b58aff", "#80ed99"];
    for (let i = 0; i < this.confetti.count; i++) this.confetti.setColorAt(i, new THREE.Color(paint[i % paint.length]));
    this.confetti.frustumCulled = false; this.confetti.visible = false;
    this.scene.add(this.confetti);
    addEventListener("resize", () => { this.set = false; });
  }

  /** The platform, as wide as it has to be. */
  private build(w: number, d: number): void {
    this.size = { w, d };
    this.floor.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose(); });
    this.floor.clear(); this.lamps = [];
    const rx = w / 2 + 1.5, rz = d / 2 + 1.9, slab = (grow: number, y: number, h: number, mat: THREE.Material) => {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, h, 96), mat);
      m.scale.set(rx + grow, 1, rz + grow); m.position.y = y - h / 2; m.receiveShadow = true; this.floor.add(m); return m;
    };
    slab(0, 0, 0.3, plate); slab(-0.22, 0.02, 0.1, dark); slab(-0.6, -0.3, 0.5, dark); slab(-1.1, -0.8, 0.6, steel);
    for (const grow of [-0.42, -0.5]) { const r = new THREE.Mesh(new THREE.TorusGeometry(1, 0.012, 8, 120).rotateX(Math.PI / 2), gold); r.scale.set(rx + grow, 1, rz + grow); r.position.y = 0.025; this.floor.add(r); }
    const n = Math.round((rx + rz) * 3.4);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2, lamp = new THREE.MeshStandardMaterial({ color: "#1b2036", emissive: i % 2 ? "#ffb14d" : "#5fd4ff", emissiveIntensity: 2 }), m = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.1, 0.09), lamp);
      m.position.set(Math.cos(a) * rx, -0.13, Math.sin(a) * rz); m.lookAt(m.position.x + Math.cos(a) / rx, -0.13, m.position.z + Math.sin(a) / rz);
      this.lamps.push(lamp); this.floor.add(m);
    }
  }

  private make(a: Actor, key: string): Pillar {
    const group = new THREE.Group(), shaft = new THREE.Mesh(shaftGeo, steel), cap = new THREE.Group(), body = new ModernBody(a.color, a.skin);
    const ring = new THREE.MeshStandardMaterial({ color: a.color, emissive: a.color, emissiveIntensity: 0.9, roughness: 0.4 }), top = new THREE.Mesh(capGeo, plate), light = new THREE.Mesh(ringGeo, ring), crown = new THREE.Mesh(crownGeo, gold);
    top.position.y = -0.07; light.position.y = -0.02; crown.position.y = 2; crown.visible = false;
    for (const m of [shaft, top]) m.castShadow = m.receiveShadow = true;
    body.obj.traverse((o) => { if (o instanceof THREE.Mesh) o.castShadow = true; });
    cap.add(top, light, body.obj, crown); group.add(shaft, cap); this.scene.add(group);
    return { group, shaft, cap, body, key, born: this.time, high: 0, x: NaN, z: 0, ring, crown, from: 0, to: 0, walk: 1, bump: 0 };
  }
  private drop(id: string): void {
    const p = this.pillars.get(id)!;
    this.scene.remove(p.group); p.body.dispose(); p.ring.dispose(); this.pillars.delete(id);
  }

  /** `at` is where everybody has to fit, and `podium` puts the first three in the middle in front. */
  draw(dt: number, all: Actor[], at: Box, podium: boolean): void {
    this.time += dt; planetTime.value += dt;
    // ---- who stands where: in rows when the place is narrow
    const n = all.length, shape = at.width / Math.max(1, at.height), rest = podium ? Math.max(0, n - 3) : n;
    const cols = podium ? Math.max(4, Math.ceil(rest / (shape < 1 ? 2 : 1))) : n <= 3 || shape > n * 0.21 ? n : even(n, Math.max(3, Math.min(n, Math.ceil(Math.sqrt(n * shape * 1.7))))), rows = Math.max(1, Math.ceil(rest / Math.max(1, cols)));
    /** From left to right, forwards, and up. A second row stands between the people of the first. */
    const spots = all.map((_, i): [number, number, number] => {
      if (podium && i < 3) return [[0, -1, 1][i] * GAP * 1.12, 0, 0];
      const k = podium ? i - 3 : i, row = Math.floor(k / cols), many = Math.min(cols, rest - row * cols), shift = row % 2 && many === cols ? GAP / 2 : 0;
      return [(k % cols - (many - 1) / 2) * GAP + shift, podium ? (row + 1) * BACK : -row * BACK, podium ? (rows - 1 - row) * 0.6 : row * STEP];
    });
    // The first three rise above whoever stands in front of them.
    this.crowded = (rows > 1 && !podium) || at.height < 260;
    const steps = rest && podium ? [3.9, 3.1, 2.6] : [HIGH, HIGH * 0.68, HIGH * 0.45], grow = rows > 1 ? ROWS : HIGH - LOW;
    const back = Math.max(0, ...spots.map((s) => -s[1])), front = Math.max(0, ...spots.map((s) => s[1])), deep = back + front, up = Math.max(0, ...spots.map((s) => s[2])), wide = Math.max(1, ...spots.map((s) => Math.abs(s[0]) * 2)) + GAP;
    if (Math.abs(this.size.w - wide) > 0.1 || Math.abs(this.size.d - deep) > 0.1 || !this.floor.children.length) this.build(wide, deep);
    this.floor.position.z = (front - back) / 2;
    // ---- the people
    const gone = new Set(this.pillars.keys()), k = 1 - Math.exp(-dt * 5);
    all.forEach((a, i) => {
      gone.delete(a.id);
      const key = a.color + JSON.stringify(a.skin); let p = this.pillars.get(a.id);
      if (p && p.key !== key) { this.drop(a.id); p = undefined; }
      if (!p) this.pillars.set(a.id, (p = this.make(a, key)));
      const [x, z, lift] = spots[i], to = podium ? steps[i] ?? LOW + lift : LOW + lift + a.high * grow;
      if (Number.isNaN(p.x)) { p.x = p.from = p.to = x; p.z = z; }
      if (Math.abs(p.to - x) > 0.3) { p.from = p.x; p.to = x; p.walk = 0; }
      // Whoever goes up in the order passes in front, and the others make room behind.
      p.walk = Math.min(1, p.walk + dt / 0.9); p.bump *= Math.exp(-dt * 7);
      const step = p.walk * p.walk * (3 - 2 * p.walk), arc = Math.sin(Math.PI * step) * (p.to < p.from ? 1 : -0.75);
      p.x = p.from + (x - p.from) * step; p.z += (z - p.z) * k; p.high += (to - p.high) * (1 - Math.exp(-dt * 3.2));
      p.group.position.set(p.x, 0, p.z + arc * 1.35); p.cap.position.y = p.high; p.shaft.position.y = p.high - 0.1; p.shaft.scale.y = Math.max(0.05, p.high - 0.1);
      p.crown.visible = a.first; p.crown.rotation.y = this.time; p.crown.position.y = 1.98 + Math.sin(this.time * 2.2) * 0.05;
      p.ring.emissiveIntensity = a.away ? 0.1 : 0.9 + (a.happy ? 0.8 * Math.sin(this.time * 6) ** 2 : 0) + p.bump * 3;
      p.body.obj.visible = !a.away;
      p.body.pose({ ...still, dt, aim: Math.PI / 2 + Math.sin(this.time * 0.6 + i * 2.1) * 0.3 - x * 0.035, cheer: a.happy });
      p.body.obj.position.y = a.happy ? Math.abs(Math.sin(this.time * 5 + i)) * 0.16 : 0;
      p.body.obj.position.y += p.walk < 1 ? Math.abs(Math.sin(p.walk * Math.PI * 2)) * 0.3 : 0; p.body.obj.scale.set(1 + p.bump * 0.1, 1 - p.bump * 0.13, 1 + p.bump * 0.1);
    });
    for (const id of gone) this.drop(id);
    // ---- the camera: as far away as needed, with the platform in its part of the screen
    const w = wide + 0.7, tall = up + (podium ? steps[0] : LOW + grow * Math.max(0.35, ...all.map((a) => a.high))) + 2.75 + (this.crowded ? 0.1 : 0.5), tan = Math.tan(this.camera.fov * Math.PI / 360);
    const far = innerHeight / (2 * tan) * Math.max(w / Math.max(60, at.width), tall / Math.max(60, at.height)) + front, v = this.view, e = this.set ? 1 - Math.exp(-dt * 2.6) : 1;
    this.set = true;
    v.far += (far - v.far) * e; v.x += (at.left + at.width / 2 - innerWidth / 2 - v.x) * e; v.y += (at.top + at.height / 2 - innerHeight / 2 - v.y) * e; v.aim += (tall / 2 - (this.crowded ? 0.5 : 0.85) - v.aim) * e;
    this.camera.setViewOffset(innerWidth, innerHeight, -v.x, -v.y, innerWidth, innerHeight);
    const sway = Math.sin(this.time * 0.14) * 0.05;
    this.camera.position.set(Math.sin(sway) * v.far, v.aim + v.far * 0.13, Math.cos(sway) * v.far); this.camera.lookAt(0, v.aim, (front - back) / 2);
    // Close to the two who change places, and then back to everybody.
    const [one, two] = this.pair.map((id) => this.pillars.get(id));
    this.zoom = Math.max(0, this.zoom - dt); this.near += ((this.zoom > 0 && one && two ? 1 : 0) - this.near) * (1 - Math.exp(-dt * 5));
    if (this.near > 0.004 && one && two) {
      const n = this.near * 0.62, x = (one.x + two.x) / 2, y = (one.high + two.high) / 2 + 0.7, p = this.camera.position, z = (one.z + two.z) / 2;
      p.set(p.x + (x - p.x) * n, p.y + (y - p.y) * n, p.z + (z - p.z) * n);
    }
    this.camera.updateMatrixWorld();
    // ---- everything else
    this.space.update(dt, this.camera, this.film.height);
    this.lamps.forEach((l, i) => { l.emissiveIntensity = 0.9 + 1.7 * Math.max(0, Math.sin(this.time * (this.party ? 5 : 2) - i * 0.8)) ** 4; });
    this.confetti.visible = this.party; this.fell = this.party ? this.fell + dt : 0;
    if (this.party) {
      for (let i = 0; i < this.confetti.count; i++) {
        const a = i * 73.1, y = 9 - ((this.fell * (1 + (i % 7) * 0.13) + (i * 0.618 % 1) * 10) % 10);
        this.bit.position.set(((i * 0.7548 % 1) - 0.5) * (wide + 9) + Math.sin(a + this.time * 2) * 0.3, y, ((i * 0.5698 % 1) - 0.5) * 7 - 1);
        this.bit.rotation.set(a + 4 * this.time, i + this.time * 2, i); this.bit.scale.setScalar(Math.min(1, this.fell));
        this.bit.updateMatrix(); this.confetti.setMatrixAt(i, this.bit.matrix);
      }
      this.confetti.instanceMatrix.needsUpdate = true;
    }
    this.film.render(dt);
  }

  private zoom = 0; private near = 0; private pair: [string, string] = ["", ""];
  /** Goes closer to two people who change places, for a moment. */
  watch(a: string, b: string): void { this.pair = [a, b]; this.zoom = 1.5; }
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
