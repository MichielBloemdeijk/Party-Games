import * as THREE from "three";
import { solid, software } from "../../../core/client/device.ts";
import { TILES } from "../../../core/shared/hex.ts";
import { AROUND, LAND, PLANETS, SIZE, isOpen } from "../map.ts";
import { BIT, BUILD, type Improvement } from "../rules.ts";
import { SEEN, calm, clock, makeBuilding, softDot, type Building, type Kind } from "./art.ts";
import { rngFrom } from "../../../core/shared/random.ts";

const STARS: Record<number, { color: string; size: number; glow: number }> = {
  [LAND.SUN]: { color: "#ffd27a", size: 0.17, glow: 1.5 }, [LAND.GIANT]: { color: "#8fc4ff", size: 0.25, glow: 2.3 },
  [LAND.DWARF]: { color: "#ff6a45", size: 0.12, glow: 1.05 }, [LAND.NEBULA]: { color: "#e6c4ff", size: 0.09, glow: 1 },
};
const ORBITS = [0.42, 0.6, 0.78], ROCKS = ["#8d8a99", "#a08672", "#77889c", "#93a08a", "#b09a86"];
/** Where planets stay in the clear style: upper right, upper left and right. */
const SLOTS = [-0.75, -2.39, 0.2];
/** Grows from 0 to 1, a little too far on the way. */
const pop = (t: number) => 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2;
interface Planet { i: number; slot: number; core: boolean; radius: number; angle: number; speed: number; size: number; mesh: number; building?: Building }
type List = ArrayLike<number>;

/** The stars, their planets with whatever is built on them, and the hyperspace lanes between them. */
export class Systems {
  readonly obj = new THREE.Group();
  private still = new THREE.Group();
  private built = new THREE.Group();
  private rocks: THREE.InstancedMesh;
  private planets: Planet[] = [];
  private cores: Building[] = [];
  private lanes: THREE.Mesh;
  private laneGeo = new THREE.InstancedBufferGeometry();
  private key = "";
  /** When improvements appeared, so that new ones can grow. */
  private born = new Map<string, number>();
  private M = new THREE.Matrix4();

  constructor() {
    this.rocks = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), solid({ color: "#fff", roughness: 0.9, flatShading: true }), SIZE * 3);
    this.rocks.frustumCulled = false;
    const quad = new THREE.PlaneGeometry(1, 1);
    this.laneGeo.index = quad.index;
    this.laneGeo.setAttribute("position", quad.getAttribute("position"));
    for (const [k, n] of [["ends", 4], ["tint", 4]] as const) this.laneGeo.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(SIZE * 3 * n), n));
    this.lanes = new THREE.Mesh(this.laneGeo, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { t: clock, calm },
      vertexShader: "attribute vec4 ends, tint; varying vec2 u; varying vec4 c; void main() { u = position.xy + .5; c = tint; vec2 a = ends.xy, b = ends.zw, d = normalize(b - a), p = mix(a, b, u.x) + vec2(-d.y, d.x) * (u.y - .5) * .2; gl_Position = projectionMatrix * viewMatrix * vec4(p.x, .03, p.y, 1.); }",
      // Supplied lanes carry traffic in both directions.
      fragmentShader: SEEN + "varying vec2 u; varying vec4 c; uniform float t, calm; void main() { float y = abs(u.y - .5) * 2.; if (calm > .5) { vec3 k = seen(c.rgb); gl_FragColor = show(k * (c.a > .5 ? .62 : .5) * smoothstep(.42, .26, y), 1.); return; } float line = smoothstep(.34, .1, y), glow = exp(-y * 3.) * .35, ends = smoothstep(0., .12, u.x) * smoothstep(1., .88, u.x); float flow = c.a * (smoothstep(.9, 1., sin(u.x * 9. - t * 4.)) + smoothstep(.9, 1., sin(u.x * 9. + t * 3. + 2.))) * smoothstep(.6, .1, y); gl_FragColor = vec4(c.rgb * (line + glow) + mix(c.rgb, vec3(1.), .5) * flow * 1.4, ends); }",
    }));
    this.lanes.frustumCulled = false;
    this.obj.add(this.lanes, this.rocks, this.still, this.built);
  }

  /** Stars and empty orbits. Only needed for a new galaxy. */
  setGalaxy(land: List): void {
    this.still.traverse((o) => { if (o instanceof THREE.InstancedMesh || o instanceof THREE.Points) { o.geometry.dispose(); if (o.material !== this.starry) (o.material as THREE.Material).dispose(); } });
    this.still.clear();
    this.key = "";
    this.born.clear();
    const all = Array.from({ length: SIZE }, (_, i) => i).filter((i) => isOpen(land[i])), rng = rngFrom(all.length * 31 + 7), c = new THREE.Color(), M = this.M;
    const stars = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 3), this.starry, all.length);
    const rings = new THREE.InstancedMesh(new THREE.RingGeometry(0.985, 1, 64).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: "#9fb4e8", transparent: true, opacity: 0.3, depthWrite: false }), all.length * 3);
    const at: number[] = [], tint: number[] = [], size: number[] = [], clouds = ["#46c8c0", "#9a5cff", "#ff6fae"];
    const dust = (x: number, y: number, z: number, color: string, s: number, power: number) => { at.push(x, y, z); c.set(color).multiplyScalar(power); tint.push(c.r, c.g, c.b); size.push(s); };
    let n = 0;
    all.forEach((i, k) => {
      const t = TILES[i], s = STARS[land[i]], grow = 0.92 + rng() * 0.16;
      stars.setMatrixAt(k, M.makeScale(s.size * grow, s.size * grow, s.size * grow).setPosition(t.x, 0.1, t.y));
      stars.setColorAt(k, c.set(s.color).lerp(new THREE.Color("#fff"), 0.15).multiplyScalar(1.7));
      dust(t.x, 0.1, t.y, s.color, s.glow, 0.42);
      for (let p = 0; p < PLANETS[land[i]]; p++) rings.setMatrixAt(n++, M.makeScale(ORBITS[p], 1, ORBITS[p]).setPosition(t.x, 0.02, t.y));
      if (land[i] === LAND.NEBULA) for (let p = 0; p < (software ? 3 : 8); p++) dust(t.x + (rng() - 0.5) * 1.3, 0.05 + rng() * 0.3, t.y + (rng() - 0.5) * 1.3, clouds[p % 3], 0.9 + rng() * 0.9, 0.11);
    });
    rings.count = n;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(at, 3));
    geo.setAttribute("tint", new THREE.Float32BufferAttribute(tint, 3));
    geo.setAttribute("size", new THREE.Float32BufferAttribute(size, 1));
    const glows = new THREE.Points(geo, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { map: { value: softDot() }, k: this.scale, calm },
      vertexShader: "attribute vec3 tint; attribute float size; uniform float k; varying vec3 c; void main() { c = tint; vec4 m = modelViewMatrix * vec4(position, 1.); gl_PointSize = size * k / -m.z; gl_Position = projectionMatrix * m; }",
      fragmentShader: "uniform sampler2D map; uniform float calm; varying vec3 c; void main() { gl_FragColor = vec4(c * (1. - calm * .72), texture2D(map, gl_PointCoord).a); }",
    }));
    this.rings = rings;
    for (const o of [stars, rings, glows]) { o.frustumCulled = false; this.still.add(o); }
  }
  private starry = new THREE.MeshBasicMaterial();
  private rings: THREE.Object3D | null = null;
  /** Draws everything again after a change of style. */
  restyle(): void { this.key = ""; }
  /** Pixels per unit at distance 1, for the glows. */
  readonly scale = { value: 1 };

  update(land: List, links: List, owners: List, builds: List, hex: (o: number) => string, color: (o: number) => THREE.Color, dead: Set<number>): void {
    const key = JSON.stringify([Array.from(owners), Array.from(builds), [...dead], hex(1)]);
    if (key === this.key) return;
    this.key = key;
    this.starry.color.setScalar(calm.value ? 0.5 : 1);
    if (this.rings) this.rings.visible = !calm.value;
    // ---- lanes
    const ends = this.laneGeo.getAttribute("ends") as THREE.InstancedBufferAttribute, tint = this.laneGeo.getAttribute("tint") as THREE.InstancedBufferAttribute;
    let n = 0;
    for (let i = 0; i < SIZE; i++) for (let k = 0; k < 3; k++) {
      if (!((links[i] >> k) & 1)) continue;
      const j = AROUND[i][k], a = TILES[i], b = TILES[j], cut = 0.3, dx = (b.x - a.x) / 2, dy = (b.y - a.y) / 2, mine = owners[i] > 0 && owners[i] === owners[j], c = mine ? color(owners[i]) : null, live = mine && !dead.has(i) && !dead.has(j);
      ends.setXYZW(n, a.x + dx * cut, a.y + dy * cut, b.x - dx * cut, b.y - dy * cut);
      if (c) tint.setXYZW(n, c.r * 0.5 + 0.05, c.g * 0.5 + 0.05, c.b * 0.5 + 0.05, live ? 1 : 0); else tint.setXYZW(n, 0.14, 0.21, 0.38, 0);
      n++;
    }
    this.laneGeo.instanceCount = n;
    ends.needsUpdate = tint.needsUpdate = true;

    // ---- planets
    this.built.clear();
    this.planets = [];
    this.cores = [];
    const c = new THREE.Color(), now = performance.now(), alive = new Set<string>();
    let rocks = 0;
    const make = (i: number, kind: Kind): Building => {
      const b = makeBuilding(kind, hex(owners[i])), id = `${i}${kind}`;
      alive.add(id);
      if (!this.born.has(id)) this.born.set(id, now);
      b.obj.userData.born = this.born.get(id);
      this.built.add(b.obj);
      return b;
    };
    for (let i = 0; i < SIZE; i++) {
      if (!isOpen(land[i])) continue;
      const core = !!(builds[i] & BUILD.CORE), kinds = (Object.keys(BIT) as Improvement[]).filter((k) => builds[i] & BIT[k]);
      if (core) { const b = make(i, "core"); b.obj.position.set(TILES[i].x, 0.1, TILES[i].y); this.cores.push(b); }
      for (let p = 0; p < PLANETS[land[i]]; p++) {
        const radius = ORBITS[p] + (core ? 0.18 : 0), planet: Planet = { i, slot: p, core, radius, angle: (i * 2.4 + p * 2.1) % 6.28, speed: 0.2 / radius, size: 0.075 + ((i * 7 + p * 5) % 5) * 0.011, mesh: -1 };
        if (kinds[p]) planet.building = make(i, kinds[p]);
        else { planet.mesh = rocks; this.rocks.setColorAt(rocks++, c.set(calm.value ? "#4a5470" : ROCKS[(i * 3 + p) % ROCKS.length])); }
        this.planets.push(planet);
      }
    }
    for (const id of this.born.keys()) if (!alive.has(id)) this.born.delete(id);
    this.rocks.count = rocks;
    if (this.rocks.instanceColor) this.rocks.instanceColor.needsUpdate = true;
  }

  animate(dt: number): void {
    const small = calm.value ? 0.62 : 1;
    const now = performance.now(), T = clock.value, M = this.M, grow = (o: THREE.Object3D) => pop(Math.min(1, (now - o.userData.born) / 520)), still = calm.value > 0;
    for (const p of this.planets) {
      // In the clear style planets stay where they are, away from the marks of a fleet at the front.
      const a = still ? SLOTS[p.slot] : p.angle + T * p.speed, far = still ? (p.core ? 0.8 : 0.63) : p.radius, t = TILES[p.i], x = t.x + Math.cos(a) * far, z = t.y + Math.sin(a) * far;
      if (p.building) {
        const o = p.building.obj;
        o.position.set(x, still ? 0.2 : 0.12, z);
        o.scale.setScalar((still ? 1.75 : 1.4) * grow(o));
        for (const s of p.building.spin) s.rotation[s instanceof THREE.Group ? "y" : "z"] += dt * 0.8;
      } else this.rocks.setMatrixAt(p.mesh, M.makeScale(p.size * small, p.size * small, p.size * small).setPosition(x, 0.08, z));
    }
    this.rocks.instanceMatrix.needsUpdate = true;
    for (const b of this.cores) { b.obj.scale.setScalar((still ? 1.35 : 1) * grow(b.obj)); for (const s of b.spin) s.rotateY(dt * 0.35); }
  }
}
