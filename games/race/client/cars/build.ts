import * as THREE from "three";
import { patch } from "../../../../core/client/shade.ts";
import { solid, software, type Solid } from "../../../../core/client/device.ts";

// A small set of tools to model a car in code. Everything ends up in one mesh, with bones for what moves.
// A car drives towards +x, y is up, and +z is its right side. Metres.

/** What a part is made of. */
export interface Stuff { rough: number; metal: number; /** How bright it shines by itself. */ glow: number; /** Lacquer: a soft window in it, like in a photo of a new car. */ coat: number }
export const LACQUER: Stuff = { rough: 0.3, metal: 0.15, glow: 0, coat: 1 }, CARBON: Stuff = { rough: 0.5, metal: 0.35, glow: 0, coat: 0.25 }, RUBBER: Stuff = { rough: 0.92, metal: 0, glow: 0, coat: 0 }, STEEL: Stuff = { rough: 0.3, metal: 0.8, glow: 0, coat: 0.2 };
export const LAMP: Stuff = { rough: 0.5, metal: 0, glow: 1, coat: 0 };

/** The bones of a car. Everything on a bone moves as one stiff piece. */
export const BONE = { body: 0, wheel: 1, flap: 5, head: 6, torso: 7, armL: 8, armR: 9, charge: 10, stop: 11, rim: 12 } as const;
export const BONES = 13;

export type V3 = [number, number, number];
/** A cross-section at one place along the car: how high its middle is, half its width, half its height, and how square (2 is round, 5 nearly a box). */
export interface Ring { x: number; y: number; w: number; h: number; n?: number; /** To the side. */ z?: number; /** How much lower the outside is, in metres. */ drop?: number }
type Tint = string | THREE.Color | ((ring: number, angle: number, side: V3) => string);

const WHITE_UV = 1 / 64;
/** The texture has 8 by 4 pictures, see paint.ts. The first is white. */
export const CELLS = [8, 4] as const;

export class Shaper {
  private at: number[] = []; private nor: number[] = []; private rgb: number[] = []; private uv: number[] = []; private stuff: number[] = []; private bones: number[] = []; index: number[] = [];
  private c = new THREE.Color();
  /** What comes next hangs on this bone. */
  bone: number = BONE.body;
  mat: Stuff = LACQUER;
  /** 0 is close by, 1 far away: fewer sides, and no small parts. */
  readonly far: boolean;
  constructor(far = false) { this.far = far; }
  get triangles(): number { return this.index.length / 3; }

  point(p: V3, n: V3, color: THREE.ColorRepresentation, u = WHITE_UV, v = WHITE_UV, shade = 1): number {
    this.at.push(...p); this.nor.push(...n); this.c.set(color).multiplyScalar(shade * (software && this.mat.glow ? 1.9 : 1)); this.rgb.push(this.c.r, this.c.g, this.c.b); this.uv.push(u, v);
    this.stuff.push(this.mat.rough, this.mat.metal, this.mat.glow, this.mat.coat); this.bones.push(this.bone, 0, 0, 0);
    return this.at.length / 3 - 1;
  }
  /** Something from another mesh, point by point. */
  raw(p: V3, n: V3, rgb: V3, bone: number, m: Stuff): number { this.at.push(...p); this.nor.push(...n); this.rgb.push(...rgb); this.uv.push(WHITE_UV, WHITE_UV); this.stuff.push(m.rough, m.metal, m.glow, m.coat); this.bones.push(bone, 0, 0, 0); return this.at.length / 3 - 1; }

  /** Darker towards the ground and under things: there the light does not come. */
  private shade(y: number, up: number): number { return this.mat.glow ? 1 : (0.62 + 0.38 * Math.min(1, Math.max(0, (y - 0.05) / 0.5))) * (up < -0.3 ? 0.55 : 1); }

  /** A flat face with hard edges. The points go round against the clock when you look at it. */
  face(points: V3[], color: THREE.ColorRepresentation, uv?: [number, number][]): void {
    const [a, b, c] = points, u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    let n: V3 = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; const l = Math.hypot(...n) || 1; n = [n[0] / l, n[1] / l, n[2] / l];
    const i = points.map((p, k) => this.point(p, n, color, uv?.[k][0], uv?.[k][1], this.shade(p[1], n[1])));
    for (let k = 2; k < i.length; k++) this.index.push(i[0], i[k - 1], i[k]);
  }

  /** A smooth skin around cross-sections, from back to front. Colours change in hard lines, like tape on a car. */
  loft(rings: Ring[], sides: number, color: Tint, o: { back?: boolean; front?: boolean } = {}): void {
    const S = this.far ? Math.max(5, Math.round(sides * 0.5)) : sides, P: V3[][] = rings.map((r) => Array.from({ length: S }, (_, k) => {
      const a = ((k + 0.5) / S) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), e = 2 / (r.n ?? 2.6), dz = Math.sign(c) * Math.abs(c) ** e, dy = Math.sign(s) * Math.abs(s) ** e;
      return [r.x, r.y + dy * r.h - (r.drop ?? 0) * dz * dz * (dz * (r.z ?? 0) >= 0 ? 1 : 0), (r.z ?? 0) + dz * r.w] as V3;
    }));
    const N = P.map((ring, i) => ring.map((_, k) => {
      const a = P[Math.min(P.length - 1, i + 1)][k], b = P[Math.max(0, i - 1)][k], c = ring[(k + 1) % S], d = ring[(k + S - 1) % S], u = [a[0] - b[0], a[1] - b[1], a[2] - b[2]], v = [c[0] - d[0], c[1] - d[1], c[2] - d[2]];
      const n = [u[2] * v[1] - u[1] * v[2], u[0] * v[2] - u[2] * v[0], u[1] * v[0] - u[0] * v[1]], l = Math.hypot(...n) || 1; return [n[0] / l, n[1] / l, n[2] / l] as V3;
    }));
    const flip = N[0][Math.floor(S / 4)][1] < 0 ? -1 : 1;
    for (let i = 0; i < P.length - 1; i++) for (let k = 0; k < S; k++) {
      const j = (k + 1) % S, a = ((k + 1) / S) * Math.PI * 2, tint = typeof color === "function" ? color(i, a, P[i][k]) : color, q = ([[i, k], [i, j], [i + 1, j], [i + 1, k]] as const).map(([x, y]) => this.point(P[x][y], N[x][y].map((v) => v * flip) as V3, tint, undefined, undefined, this.shade(P[x][y][1], N[x][y][1] * flip)));
      this.index.push(q[0], q[2], q[1], q[0], q[3], q[2]);
    }
    const tint = (i: number) => (typeof color === "function" ? color(i, Math.PI / 2, P[i][0]) : color);
    if (o.back !== false) this.face(P[0], tint(0)); if (o.front !== false) this.face([...P.at(-1)!].reverse(), tint(P.length - 2));
  }

  /** A box with its corners taken off, from one place to another. `w0` and `w1` make it narrower at one end. */
  bar(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, color: THREE.ColorRepresentation, o: { nose?: number; lift?: number } = {}): void {
    const zm = (z0 + z1) / 2, k = o.nose ?? 1, up = o.lift ?? 0, f0 = zm + (z0 - zm) * k, f1 = zm + (z1 - zm) * k;
    const b: V3[] = [[x0, y0, z0], [x0, y1, z0], [x0, y1, z1], [x0, y0, z1]], f: V3[] = [[x1, y0 + up, f0], [x1, y1 + up, f0], [x1, y1 + up, f1], [x1, y0 + up, f1]];
    this.face([b[0], b[3], b[2], b[1]], color); this.face([f[0], f[1], f[2], f[3]], color);
    this.face([b[1], b[2], f[2], f[1]], color); this.face([b[3], b[0], f[0], f[3]], color); this.face([b[2], b[3], f[3], f[2]], color); this.face([b[0], b[1], f[1], f[0]], color);
  }

  /** A round stick from one place to another. */
  stick(a: V3, b: V3, r: number, color: THREE.ColorRepresentation, sides = 5): void {
    const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(), u = new THREE.Vector3(Math.abs(d.y) > 0.9 ? 1 : 0, Math.abs(d.y) > 0.9 ? 0 : 1, 0).cross(d).normalize(), v = new THREE.Vector3().crossVectors(d, u), S = this.far ? 3 : sides, i: number[] = [];
    for (let k = 0; k < S; k++) { const t = (k / S) * Math.PI * 2, n: V3 = [u.x * Math.cos(t) + v.x * Math.sin(t), u.y * Math.cos(t) + v.y * Math.sin(t), u.z * Math.cos(t) + v.z * Math.sin(t)]; for (const p of [a, b]) i.push(this.point([p[0] + n[0] * r, p[1] + n[1] * r, p[2] + n[2] * r], n, color)); }
    for (let k = 0; k < S; k++) { const j = (k + 1) % S; this.index.push(i[k * 2], i[j * 2], i[j * 2 + 1], i[k * 2], i[j * 2 + 1], i[k * 2 + 1]); }
  }

  /**
   * A wing across the car. `line` is its shape from the side, as x and y going round, and `span` is for each place along its width how far
   * it moves back, up, and how much smaller it is there. So one call makes straight, swept and bent wings.
   */
  wing(line: [number, number][], span: { z: number; x?: number; y?: number; k?: number }[], color: THREE.ColorRepresentation | ((part: number) => string)): void {
    const P = span.map((s) => line.map(([x, y]) => [(s.x ?? 0) + x * (s.k ?? 1), (s.y ?? 0) + y * (s.k ?? 1), s.z] as V3)), n = line.length;
    let area = 0; line.forEach(([x, y], i) => { const [a, b] = line[(i + 1) % n]; area += x * b - a * y; });
    const way = area > 0, tint = (i: number) => (typeof color === "function" ? color(i) : color);
    for (let i = 0; i < P.length - 1; i++) for (let k = 0; k < n; k++) { const j = (k + 1) % n, q = [P[i][k], P[i][j], P[i + 1][j], P[i + 1][k]]; this.face(way ? q : q.reverse(), tint(i)); }
    this.face(way ? [...P[0]].reverse() : P[0], tint(0)); this.face(way ? P.at(-1)! : [...P.at(-1)!].reverse(), tint(P.length - 2));
  }
  /** A thin plate that stands up along the car, seen from the side as a line of points. */
  plate(line: [number, number][], z: number, thick: number, color: THREE.ColorRepresentation): void { this.wing(line, [{ z: z - thick / 2 }, { z: z + thick / 2 }], color); }

  /** Something round that turns: a shape of radius and width, swung around the z axis. */
  lathe(line: [r: number, z: number, color: string, m: Stuff][], sides: number, x: number, y: number, z: number, tint?: (part: number, side: number) => string | null): void {
    const S = this.far ? Math.max(8, Math.round(sides * 0.5)) : sides;
    for (let i = 0; i < line.length - 1; i++) {
      const [r0, z0, color, m] = line[i], [r1, z1] = line[i + 1], l = Math.hypot(r1 - r0, z1 - z0) || 1, nr = (z1 - z0) / l, nz = -(r1 - r0) / l; this.mat = m;
      for (let k = 0; k < S; k++) {
        const a = (k / S) * Math.PI * 2, b = ((k + 1) / S) * Math.PI * 2, c = tint?.(i, k / S) ?? color, q = ([[r0, z0, a], [r1, z1, a], [r1, z1, b], [r0, z0, b]] as const).map(([r, w, t]) => this.point([x + Math.cos(t) * r, y + Math.sin(t) * r, z + w], [Math.cos(t) * nr, Math.sin(t) * nr, nz], c));
        if (r0 > 1e-4) this.index.push(q[0], q[2], q[1], q[0], q[3], q[2]); else this.index.push(q[0], q[2], q[1]);
      }
    }
  }

  /** A picture out of the texture. `u` goes to its right and `v` up, both half of the size. */
  picture(cell: number, cells: number, mid: V3, u: V3, v: V3, color: THREE.ColorRepresentation = "#ffffff", round = false): void {
    const [C, R] = CELLS, u0 = (cell % C) / C + 0.002, u1 = ((cell % C) + cells) / C - 0.002, v1 = 1 - Math.floor(cell / C) / R - 0.004, v0 = v1 - 1 / R + 0.008, P = (a: number, b: number): V3 => [mid[0] + u[0] * a + v[0] * b, mid[1] + u[1] * a + v[1] * b, mid[2] + u[2] * a + v[2] * b];
    const list: [number, number][] = round ? Array.from({ length: 14 }, (_, k) => [Math.cos((k / 14) * Math.PI * 2), Math.sin((k / 14) * Math.PI * 2)]) : [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    this.face(list.map(([a, b]) => P(a, b)), color, list.map(([a, b]) => [u0 + (u1 - u0) * (a / 2 + 0.5), v0 + (v1 - v0) * (b / 2 + 0.5)]));
  }

  /** Two versions in one shape: close by, and far away or in the shadow. */
  static join(near: Shaper, far: Shaper): { geo: THREE.BufferGeometry; near: [number, number]; far: [number, number] } {
    const g = new THREE.BufferGeometry(), shift = near.at.length / 3, f = (k: string, a: number[], b: number[], n: number) => g.setAttribute(k, new THREE.Float32BufferAttribute([...a, ...b], n));
    // Without the full graphics nothing shines by itself, so lamps and paint are painted brighter.
    if (software) for (const s of [near, far]) for (let i = 0; i < s.rgb.length / 3; i++) { const k = 1 + s.stuff[i * 4 + 2] * 2.4 + s.stuff[i * 4 + 3] * 0.2; for (let j = 0; j < 3; j++) s.rgb[i * 3 + j] *= k; }
    f("position", near.at, far.at, 3); f("normal", near.nor, far.nor, 3); f("color", near.rgb, far.rgb, 3); f("uv", near.uv, far.uv, 2);
    g.setAttribute("stuff", new THREE.Uint8BufferAttribute(new Uint8Array([...near.stuff, ...far.stuff].map((v) => Math.round(Math.min(1, v) * 255))), 4, true));
    const bones = [...near.bones, ...far.bones]; g.setAttribute("skinIndex", new THREE.Uint8BufferAttribute(new Uint8Array(bones), 4)); g.setAttribute("skinWeight", new THREE.Uint8BufferAttribute(new Uint8Array(bones.length).map((_, i) => (i % 4 ? 0 : 255)), 4, true));
    g.setIndex([...near.index, ...far.index.map((i) => i + shift)]);
    return { geo: g, near: [0, near.index.length], far: [near.index.length, far.index.length] };
  }
}

/** The one material of all cars. What a part is made of comes from its points. */
export function carMaterial(map: THREE.Texture): Solid {
  return patch(solid({ vertexColors: true, map, roughness: 1, metalness: 1 }), {
    key: "race-car", attributes: "attribute vec4 stuff;", head: "varying vec4 vStuff;", move: "vStuff = stuff;", rough: "roughnessFactor = vStuff.x;", normal: "metalnessFactor = vStuff.y;",
    light: "totalEmissiveRadiance += diffuseColor.rgb * (vStuff.z * 2.6 + vStuff.w * .14);",
    end: `vec3 cv = normalize(vViewPosition); float cf = 1. - saturate(dot(normal, cv)), cs = dot(reflect(-cv, normal), normalize(vec3(-.35, .78, .5)));
      outgoingLight += vStuff.w * ((.35 + .65 * diffuseColor.rgb) * cf * cf * cf * .22 + vec3(.9, .95, 1.) * (smoothstep(.86, .96, cs) * .06 + smoothstep(.955, .975, cs) * .2));`,
  });
}

/** The depth of a car that you look through. It hides nothing itself, but keeps the wheels behind its body out of sight. */
export const veilDepth = new THREE.MeshBasicMaterial({ colorWrite: false, transparent: true });
/** The same car as thin glass with a clear edge in the colour of its driver. `opacity` says how thin. */
export function veilMaterial(map: THREE.Texture, own: THREE.Color): THREE.Material {
  const m = new THREE.MeshBasicMaterial({ vertexColors: true, map, transparent: true, depthWrite: false }), edge = { value: own.clone().lerp(new THREE.Color("#ffffff"), 0.25) };
  m.onBeforeCompile = (s) => {
    s.uniforms.edge = edge;
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vN, vV;").replace("#include <project_vertex>", "#include <project_vertex>\nvec3 gn = normal; mat4 gs = bindMatrixInverse * boneMatX * bindMatrix; vN = normalize(normalMatrix * mat3(gs) * gn); vV = -mvPosition.xyz;");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nuniform vec3 edge; varying vec3 vN, vV;").replace("#include <opaque_fragment>", "float ge = pow(1. - abs(dot(normalize(vN), normalize(vV))), 2.2); outgoingLight = mix(outgoingLight * (.55 + .4 * vN.y), edge * 1.25, ge); diffuseColor.a = mix(diffuseColor.a, 1., ge * .55 * (1. - step(.98, diffuseColor.a)));\n#include <opaque_fragment>");
  };
  m.customProgramCacheKey = () => "race-veil"; return m;
}
