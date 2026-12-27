import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { UNIT_IDS, sizeOf, type Army } from "../../../core/shared/finale.ts";
import { TILES } from "../../../core/shared/hex.ts";
import type { Front } from "../campaign-sim.ts";
import { clock, makeShip } from "./art.ts";

const MAX = 500, RING = new THREE.RingGeometry(0.78, 0.9, 40).rotateX(-Math.PI / 2), DISC = new THREE.CircleGeometry(0.78, 40).rotateX(-Math.PI / 2);
const glow = (color: THREE.ColorRepresentation, opacity = 1) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending });

/** The ships of the finale are the fleets of Flare: darts, bombers and tanks are strength 1 to 3. One shape each, so that hundreds fit on a phone. */
function shapeOf(strength: number): THREE.BufferGeometry {
  const ship = makeShip(strength, "#ffffff"), parts: THREE.BufferGeometry[] = [], flames = new Set(ship.userData.flames as THREE.Object3D[]);
  ship.updateMatrixWorld(true);
  ship.traverse((m) => {
    if (!(m instanceof THREE.Mesh) || flames.has(m)) return;
    const g = (m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone()) as THREE.BufferGeometry, c = (m.material as THREE.MeshStandardMaterial).color ?? new THREE.Color("#fff"), n = g.attributes.position.count, col = new Float32Array(n * 3);
    for (const k of Object.keys(g.attributes)) if (k !== "position" && k !== "normal") g.deleteAttribute(k);
    for (let i = 0; i < n; i++) col.set([Math.min(1, c.r), Math.min(1, c.g), Math.min(1, c.b)], i * 3);
    g.setAttribute("color", new THREE.BufferAttribute(col, 3));
    parts.push(g.applyMatrix4(m.matrixWorld));
  });
  return mergeGeometries(parts)!;
}

interface Spot { ring: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>; disc: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial> }

/** What a campaign adds to the galaxy: wonders, and everything of the finale. */
export class CampaignLayer {
  readonly obj = new THREE.Group();
  private wonders = new Map<number, { obj: THREE.Group; key: string }>();
  private spots: Spot[] = [];
  private lanes = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: "#9fb2ff", transparent: true, opacity: 0.55 }));
  private laneKey = "";
  private units: THREE.InstancedMesh[] | null = null;
  private front: Front | null = null;
  private colors: THREE.Color[] = [];
  private o = new THREE.Object3D();

  constructor() { this.obj.add(this.lanes); this.lanes.position.y = 0.12; }

  /** A golden ring around the star, with one tower for every part. */
  setWonders(all: Record<string, number>, hidden: boolean): void {
    for (const [i, w] of this.wonders) if (hidden || !all[i]) { this.obj.remove(w.obj); this.wonders.delete(i); }
    if (hidden) return;
    for (const [at, n] of Object.entries(all)) {
      const i = +at, key = String(n);
      if (this.wonders.get(i)?.key === key) continue;
      const old = this.wonders.get(i); if (old) this.obj.remove(old.obj);
      const g = new THREE.Group(), gold = new THREE.MeshStandardMaterial({ color: "#ffd166", metalness: 0.5, roughness: 0.3, emissive: "#7a4d00" });
      g.add(new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.03, 6, 40).rotateX(Math.PI / 2), gold));
      for (let k = 0; k < n; k++) { const a = (k / 5) * Math.PI * 2 + 0.6, tower = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.09, 0.6, 6), gold), top = new THREE.Mesh(new THREE.OctahedronGeometry(0.09), glow("#fff1b8")); tower.position.set(Math.cos(a) * 0.62, 0.3, Math.sin(a) * 0.62); top.position.copy(tower.position).setY(0.68); g.add(tower, top); }
      g.position.set(TILES[i].x, 0.05, TILES[i].y);
      this.obj.add(g); this.wonders.set(i, { obj: g, key });
    }
  }

  /** The finale as it is now, or nothing. */
  setFront(front: Front | null, colors: string[], selected: number, targets: Set<number>): void {
    this.front = front; this.colors = colors.map((c) => new THREE.Color(c));
    this.lanes.visible = !!front;
    if (!front) { for (const s of this.spots) s.ring.visible = s.disc.visible = false; for (const m of this.units ?? []) m.count = 0; return; }
    front.nodes.forEach((v, i) => {
      const s = (this.spots[i] ??= (() => { const x = { ring: new THREE.Mesh(RING, glow("#fff")), disc: new THREE.Mesh(DISC, glow("#fff", 0.16)) }; this.obj.add(x.ring, x.disc); return x; })()), t = TILES[front.tiles[i]];
      s.ring.visible = s.disc.visible = !v.gone;
      s.ring.position.set(t.x, 0.16, t.y); s.disc.position.set(t.x, 0.14, t.y);
      const own = v.owner >= 0 ? this.colors[v.owner] : new THREE.Color("#7f8bb0");
      s.disc.material.color.copy(v.doomed ? new THREE.Color("#ff3b2a") : own); s.disc.material.opacity = v.doomed ? 0.4 : 0.22;
      s.ring.material.color.copy(selected === i ? new THREE.Color("#fff3c0") : targets.has(i) ? new THREE.Color("#ffffff") : v.doomed ? new THREE.Color("#ff5a3d") : own);
      s.ring.userData = { base: v.home ? 1.15 : 0.95, live: selected === i || targets.has(i) };
    });
    for (let i = front.nodes.length; i < this.spots.length; i++) this.spots[i].ring.visible = this.spots[i].disc.visible = false;
    const key = front.nodes.map((v) => +v.gone).join("") + front.tiles.join();
    if (key === this.laneKey) return;
    this.laneKey = key;
    const pos: number[] = [];
    front.nodes.forEach((v, i) => { for (const j of v.next) if (j > i && !v.gone && !front.nodes[j].gone) { const a = TILES[front.tiles[i]], b = TILES[front.tiles[j]]; pos.push(a.x, 0, a.y, b.x, 0, b.y); } });
    this.lanes.geometry.dispose(); this.lanes.geometry = new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  }

  private put(u: number, x: number, z: number, y: number, face: number, side: number): void {
    const m = this.units![u];
    if (m.count >= MAX) return;
    this.o.position.set(x, y, z); this.o.rotation.set(0, face, 0); this.o.scale.setScalar([0.55, 0.42, 0.46][u]); this.o.updateMatrix();
    m.setMatrixAt(m.count, this.o.matrix); m.setColorAt(m.count, this.colors[side] ?? new THREE.Color("#fff")); m.count++;
  }
  render(dt: number): void {
    const T = clock.value, f = this.front;
    for (const w of this.wonders.values()) w.obj.rotation.y += dt * 0.15;
    if (!f) return;
    if (!this.units) {
      // Darts, tanks and bombers, in the order of UNIT_IDS.
      this.units = [1, 3, 2].map((s) => { const m = new THREE.InstancedMesh(shapeOf(s), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, emissive: "#222" }), MAX); m.frustumCulled = false; m.count = 0; this.obj.add(m); return m; });
    }
    for (const m of this.units) m.count = 0;
    for (const s of this.spots) if (s.ring.visible) { s.ring.scale.setScalar(s.ring.userData.base * (s.ring.userData.live ? 1 + Math.sin(T * 5) * 0.06 : 1)); s.disc.scale.setScalar(s.ring.userData.base); }
    const group = (army: Army, side: number, spot: (n: number, of: number) => [number, number, number]) => {
      const total = sizeOf(army), show = Math.min(10, Math.ceil(total)); let n = 0;
      UNIT_IDS.forEach((id, u) => { const k = Math.round(show * army[id] / Math.max(1, total)); for (let i = 0; i < k; i++, n++) { const [x, z, face] = spot(n, show); this.put(u, x, z, 0.55 + Math.sin(T * 3 + n * 2) * 0.05, face, side); } });
    };
    f.nodes.forEach((v, i) => {
      if (v.gone) return;
      const t = TILES[f.tiles[i]], sides = Object.keys(v.armies).map(Number), part = (Math.PI * 2) / Math.max(1, sides.length), fight = sides.length > 1;
      sides.forEach((s, k) => group(v.armies[s], s, (n, of) => { const a = T * (fight ? 1.1 : 0.35) + k * part + (n / of) * part, r = fight ? 0.72 : 0.95; return [t.x + Math.cos(a) * r, t.y + Math.sin(a) * r, fight ? -a - Math.PI / 2 : -a]; }));
    });
    for (const m of f.moves) {
      const a = TILES[f.tiles[m.from]], b = TILES[f.tiles[m.to]], x = a.x + (b.x - a.x) * m.at, z = a.y + (b.y - a.y) * m.at, face = Math.atan2(b.x - a.x, b.y - a.y), sx = Math.cos(face), sz = -Math.sin(face);
      group(m.army, m.side, (n) => { const row = Math.floor(n / 3), c = (n % 3) - 1; return [x + sx * c * 0.4 - Math.sin(face) * row * 0.45, z + sz * c * 0.4 - Math.cos(face) * row * 0.45, face]; });
    }
    for (const m of this.units) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
  }
}
