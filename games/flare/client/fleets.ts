import * as THREE from "three";
import { ENGINES, makeShip } from "./art.ts";
import { ADD, Many, SHARED, VEIL, clock, shared } from "./look.ts";
import { bakeModel, modelMaterial } from "./models.ts";

/** A fleet somewhere on the map, moving or not. */
export interface Fleet {
  x: number; y: number; z: number; /** Where it looks, how far it leans over, and how far its nose is up. */ face: number; bank: number; pitch: number;
  strength: number; owner: number; size: number;
  /** How hard the engines burn: 0.4 is waiting. */ burn: number;
  /** Stretched along its way, during a jump. */ stretch: number;
  /** The star that shines on it. */ lampX: number; lampZ: number;
  /** 0 hides the marks for its strength, 1 is dim, 2 is bright, 3 calls for attention. */ marks: number;
  /** A number of its own, so that no two fleets move the same. */ seed: number;
}
/** Which ships fly together: kind, to the side, up, forward, size. */
const FORMATION: [kind: number, x: number, y: number, z: number, size: number][][] = [
  [], [[1, 0, 0, 0.16, 0.6], [1, -0.36, 0.03, -0.2, 0.44], [1, 0.36, -0.03, -0.2, 0.44]], [[2, 0, 0, 0.06, 0.6], [1, -0.5, 0.06, -0.24, 0.42], [1, 0.5, -0.02, -0.24, 0.42]],
  [[3, 0, 0, 0.05, 0.6], [1, -0.56, 0.08, 0.02, 0.42], [1, 0.56, 0, 0.02, 0.42]], [[4, 0, 0.02, 0.02, 0.62], [2, -0.72, -0.02, -0.14, 0.4], [2, 0.72, -0.02, -0.14, 0.4], [1, -0.4, 0.16, 0.62, 0.36], [1, 0.4, 0.12, 0.62, 0.36]],
];

export class Fleets {
  readonly obj = new THREE.Group();
  private ships: Many<"at" | "turn" | "tint" | "lamp">[];
  private flames: Many<"at" | "way" | "tint">; private pips: Many<"at" | "tint">; private spots: Many<"at" | "tint">;
  constructor() {
    this.ships = [1, 2, 3, 4].map((s) => new Many(bakeModel(makeShip(s)), modelMaterial(), s === 1 ? 420 : 160, { at: 4, turn: 4, tint: 4, lamp: 4 }, 0));
    this.flames = new Many(new THREE.PlaneGeometry(1, 1).translate(0, -0.5, 0), new THREE.ShaderMaterial({
      ...ADD, uniforms: shared(),
      vertexShader: "attribute vec4 at, way, tint; varying vec2 p; varying vec4 c; void main() { p = vec2(position.x * 2., -position.y); c = tint; vec3 v = normalize(cameraPosition - at.xyz), s = normalize(cross(way.xyz, v)); vec3 w = at.xyz + s * position.x * at.w * (2.6 - p.y) - way.xyz * p.y * way.w; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.); }",
      fragmentShader: `varying vec2 p; varying vec4 c; ${SHARED} void main() { float w = abs(p.x), h = clamp(1. - p.y, 0., 1.), k = exp(-w * w * (5. + p.y * 9.)) * pow(h, 1.6), core = exp(-w * w * 38.) * h * h * h; k *= .8 + .35 * n4(vec2(p.x * .3 + c.a, p.y * .5 - t * 1.6)).r; gl_FragColor = vec4(c.rgb * k * 1.6 + vec3(1., .96, .9) * core * 2.4, 1.) * smoothstep(1., .8, w); }`,
    }), 1200, { at: 4, way: 4, tint: 4 }, 6);
    this.pips = new Many(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
      ...VEIL, depthTest: false, uniforms: shared(),
      vertexShader: "attribute vec4 at, tint; varying vec2 p; varying vec4 c; void main() { p = position.xy * vec2(1., .42); c = tint; vec4 m = viewMatrix * vec4(at.xyz, 1.); float n = floor(tint.a); m.xy += p * .46 + vec2(0., -.36); m.z += .3; gl_Position = projectionMatrix * m; }",
      fragmentShader: `varying vec2 p; varying vec4 c; ${SHARED}
        void main() { float n = floor(c.a), on = fract(c.a) * 2., s = .36, x = p.x / s + (n - 1.) * .5, i = clamp(floor(x + .5), 0., n - 1.); vec2 q = vec2((x - i) * s, p.y); float d = abs(q.x) + abs(q.y) * .92, body = smoothstep(.17, .145, d), edge = smoothstep(.245, .2, d);
          float beat = on > 1.4 ? .75 + .45 * sin(t * 5.) : 1.; vec3 k = mix(c.rgb * .35, c.rgb * 1.1 + .3, step(.8, on)) * beat; gl_FragColor = vec4(k * body, max(body, edge * .85)); }`,
    }), 300, { at: 4, tint: 4 }, 12);
    // A soft pool of light below, so that a fleet stands out from its star.
    this.spots = new Many(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
      ...VEIL, uniforms: shared(), vertexShader: "attribute vec4 at, tint; varying vec2 p; varying vec4 c; void main() { p = position.xz; c = tint; gl_Position = projectionMatrix * viewMatrix * vec4(position * at.w + at.xyz, 1.); }",
      fragmentShader: "varying vec2 p; varying vec4 c; void main() { float r = length(p), k = exp(-r * r * 3.) * smoothstep(1., .7, r); gl_FragColor = vec4(c.rgb * k * .22 * c.a, k * .72); }",
    }), 300, { at: 4, tint: 4 }, 2);
    this.obj.add(this.spots.mesh, ...this.ships.map((m) => m.mesh), this.flames.mesh, this.pips.mesh);
  }

  draw(list: Iterable<Fleet>, color: (o: number) => THREE.Color): void {
    const T = clock.value, { flames, pips, spots } = this;
    for (const m of this.ships) m.clear();
    flames.clear(); pips.clear(); spots.clear();
    for (const f of list) {
      if (f.size <= 0.02) continue;
      const c = color(f.owner), s = Math.sin(f.face), k = Math.cos(f.face), kinds = FORMATION[Math.min(4, f.strength)];
      if (spots.room && f.marks) { spots.set("at", f.x, 0.03, f.z, 0.95 * f.size); spots.set("tint", c.r, c.g, c.b, 1); spots.next(); }
      kinds.forEach(([kind, dx, dy, dz, size], n) => {
        const m = this.ships[kind - 1];
        if (!m.room) return;
        const w = T * (0.8 + n * 0.13) + f.seed * 5 + n * 1.9, z0 = (dz + Math.sin(w * 0.7) * 0.03) * (1 + f.stretch * 0.4) * f.size, x0 = (dx + Math.sin(w) * 0.02) * f.size, y0 = (dy + Math.sin(w * 1.3) * 0.025) * f.size - Math.sin(f.bank) * x0;
        const x = f.x + x0 * k + z0 * s, z = f.z - x0 * s + z0 * k, y = f.y + y0 + Math.sin(f.pitch) * z0, g = size * f.size, bank = f.bank + Math.sin(w) * 0.05;
        m.set("at", x, y, z, g); m.set("turn", f.face, -f.pitch, bank, f.stretch); m.set("tint", c.r, c.g, c.b, 1); m.set("lamp", f.lampX, 0.1, f.lampZ, 0); m.next();
        for (const [ex, ey, ez, er] of ENGINES[kind]) {
          if (!flames.room) break;
          const X = ex * g * Math.cos(bank), Y = ey * g + ex * g * Math.sin(bank), Z = ez * g * (1 + f.stretch), long = er * g * (3 + 9 * f.burn) * (0.9 + 0.1 * Math.sin(T * 37 + ex * 9 + f.seed));
          flames.set("at", x + X * k + Z * s, y + Y + Math.sin(f.pitch) * Z, z - X * s + Z * k, er * g * (0.95 + 0.25 * f.burn)); flames.set("way", s, Math.sin(f.pitch), k, long * (1 + f.stretch * 2)); flames.set("tint", c.r * 0.7 + 0.2, c.g * 0.7 + 0.2, c.b * 0.7 + 0.25, f.seed); flames.next();
        }
      });
      if (f.marks && pips.room) { pips.set("at", f.x, f.y, f.z, 1); pips.set("tint", c.r, c.g, c.b, Math.min(4, f.strength) + (f.marks === 3 ? 0.8 : f.marks === 2 ? 0.5 : 0.2)); pips.next(); }
    }
    for (const m of [...this.ships, flames, pips, spots]) m.done();
  }
}
