import * as THREE from "three";
import { colorOf } from "../../../core/client/character.ts";
import { hanging, matesOf, strandsOf, tension, tied, type Point, type Strand } from "../group.ts";
import type { ElasticState, Player } from "../schema.ts";
import type { ModeDef } from "../spec.ts";

const PARTS = 24;
/** How far below the floor somebody dangles. */
export const DANGLE = 1.3;
/** The height of a band above the feet. */
const HOLD = 0.6;
type Flat = THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
interface Strip { mesh: Flat; pos: Float32Array }

/** Draws the rubber bands. Loose: a thin, wavy string. Tight: thick, straight and bright. Red with a shrinking ring: somebody dangles. */
export class BandsView {
  private strips = new Map<string, { inner: Strip; outer: Strip }>();
  private rings = new Map<string, { ring: Flat; disc: Flat }>();
  private scene: THREE.Scene;
  private ringGeo = new THREE.RingGeometry(0.86, 1, 40).rotateX(-Math.PI / 2);
  private discGeo = new THREE.CircleGeometry(1, 40).rotateX(-Math.PI / 2);
  constructor(scene: THREE.Scene) { this.scene = scene; }

  private strip(order: number): Strip {
    const geo = new THREE.BufferGeometry(), pos = new Float32Array((PARTS + 1) * 6), index: number[] = [];
    for (let i = 0; i < PARTS; i++) { const a = i * 2; index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    geo.setIndex(index);
    const mesh: Flat = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, toneMapped: false, fog: false }));
    mesh.frustumCulled = false;
    mesh.renderOrder = order;
    this.scene.add(mesh);
    return { mesh, pos };
  }
  private flat(geo: THREE.BufferGeometry, color: string): Flat {
    const mesh: Flat = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, depthWrite: false, depthTest: false, toneMapped: false, fog: false }));
    mesh.renderOrder = 30;
    this.scene.add(mesh);
    return mesh;
  }

  /** Without a mode there are no bands, for example in the lobby. */
  update(state: ElasticState, mode: ModeDef | undefined, pos: (p: Player) => Point): void {
    const strips = new Set<string>(), rings = new Set<string>(), now = performance.now() / 1000;
    if (mode) for (const [id, p] of state.players) {
      if (!tied(p)) continue;
      if (hanging(p)) { rings.add(id); this.time(id, pos(p), Math.min(1, p.hang / mode.hangTime), now); }
      const mates = matesOf<Player>(state.players as never, id, mode.groupSize).filter(([, q]) => tied(q));
      // Every group once.
      if (mates.some(([other]) => other < id)) continue;
      const all = [p, ...mates.map(([, q]) => q)], low = (q: Player) => (hanging(q) ? HOLD - DANGLE : HOLD), knot = all.reduce((n, q) => n + low(q), 0) / all.length;
      strandsOf(all, pos).forEach((s, i) => { const key = `${id} ${i}`; strips.add(key); this.draw(key, s, low(s.from), s.to ? low(s.to) : knot, mode, now); });
    }
    for (const [key, { inner, outer }] of this.strips) if (!strips.has(key)) { for (const { mesh } of [inner, outer]) { this.scene.remove(mesh); mesh.geometry.dispose(); mesh.material.dispose(); } this.strips.delete(key); }
    for (const [id, { ring, disc }] of this.rings) if (!rings.has(id)) { for (const mesh of [ring, disc]) { this.scene.remove(mesh); mesh.material.dispose(); } this.rings.delete(id); }
  }

  private draw(key: string, s: Strand<Player>, ha: number, hb: number, mode: ModeDef, now: number): void {
    let strip = this.strips.get(key);
    if (!strip) this.strips.set(key, (strip = { outer: this.strip(3), inner: this.strip(4) }));
    const { inner, outer } = strip, { a, b } = s, dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1, ux = dx / d, uy = dy / d;
    const low = hanging(s.from) || (!!s.to && hanging(s.to)), pulled = tension(s, mode), taut = low || pulled > 0, tight = Math.max(0, Math.min(1, pulled)), blink = Math.sin(now * 16) > 0;
    // The slack becomes waves.
    const wave = taut ? 0 : Math.min(0.75, 0.16 * (mode.bandLength * s.part - d) + 0.06), width = low ? 0.13 : taut ? 0.17 - 0.06 * tight : 0.065, buzz = taut ? 0.05 * Math.sin(now * 70) : 0;
    const team = colorOf(s.from), color = new THREE.Color(team), white = new THREE.Color("#ffffff");
    if (low) color.set(blink ? "#ff2b2b" : "#ffffff"); else if (taut) color.lerp(white, 0.45 + 0.35 * tight);
    inner.mesh.material.color.copy(color);
    outer.mesh.material.color.set(taut && !low ? team : "#161b29");
    for (const [{ mesh, pos }, half, drop] of [[inner, width, 0], [outer, width + (taut ? 0.09 : 0.05), 0.02]] as const) {
      for (let i = 0; i <= PARTS; i++) {
        const t = i / PARTS, end = Math.sin(t * Math.PI), off = end * (wave * Math.sin(t * Math.PI * 4 + now * 2.5) + buzz), x = a.x + dx * t - uy * off, y = a.y + dy * t + ux * off;
        // Stretched rubber is thinner in the middle.
        const w = half * (taut ? 1 - 0.3 * end * tight : 1), h = ha + (hb - ha) * t - drop - (taut ? 0 : 0.35 * end);
        pos.set([x - uy * w, h, y + ux * w, x + uy * w, h, y - ux * w], i * 6);
      }
      mesh.geometry.attributes.position.needsUpdate = true;
      mesh.material.depthTest = !low;
    }
  }

  /** The time somebody who dangles has left, as a red disc that shrinks. */
  private time(id: string, at: Point, left: number, now: number): void {
    let r = this.rings.get(id);
    if (!r) this.rings.set(id, (r = { ring: this.flat(this.ringGeo, "#ffffff"), disc: this.flat(this.discGeo, "#ff2b2b") }));
    r.ring.position.set(at.x, 0.1, at.y);
    r.ring.scale.setScalar(Math.sin(now * 16) > 0 ? 2.02 : 1.9);
    r.disc.position.set(at.x, 0.08, at.y);
    r.disc.scale.setScalar(Math.max(0.001, 1.75 * left));
    r.disc.material.opacity = 0.4;
  }
}
