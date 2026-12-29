import * as THREE from "three";
import { dice } from "./nature.ts";
import { clock, noiseUniform, patch, wind } from "./shade.ts";

export interface House {
  x: number; z: number; /** Width, depth, and how high the top of the walls is. */ w: number; d: number; top: number;
  color?: string; roof?: "flat" | "gable" | "none"; roofColor?: string;
}
export interface TownOptions { /** Height of the street. */ street: number; /** How many windows have light, 0..1. */ lit?: number; /** Colours of the walls. */ walls?: string[]; roofs?: string[]; /** What the light of the street does with walls close to it. */ haze?: THREE.ColorRepresentation; seed?: number }

/** WALL has windows, FLAT is a roof with gravel, TILE a roof with tiles, TRIM one colour. */
const WALL = 0, FLAT = 1, TILE = 2, TRIM = 3;
/**
 * Houses with windows, ledges, shops and roofs, all in one draw call. The windows are drawn in the shader, some with light behind
 * the curtains, so a whole city costs as much as one house. `Town.box` and `Town.wall` add your own parts in the same style.
 */
export class Town {
  private at: number[] = []; private up: number[] = []; private col: number[] = []; private wall_: number[] = []; private kind: number[] = [];
  private rnd: () => number; private o: Required<Omit<TownOptions, "haze" | "seed">> & TownOptions; private c = new THREE.Color();
  constructor(o: TownOptions) { this.o = { lit: 0.35, walls: ["#8a5a62", "#7a6a8c", "#a8785e", "#5e6590", "#9a8a86", "#6e4f6e"], roofs: ["#7d4048", "#54507c", "#8a5648", "#46557a"], ...o }; this.rnd = dice(o.seed ?? 4); }

  /** One flat piece with four corners, in the order left low, right low, right high, left high as you look at it. `u` and `v` are metres along the wall and up from its foot. */
  quad(p: [number, number, number][], kind: number, color: THREE.ColorRepresentation, seed = 0, u = 0, v = 0, wide = 0, tall = 0): void {
    const [a, b, , d] = p, x = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], y = [d[0] - a[0], d[1] - a[1], d[2] - a[2]], n = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]], l = Math.hypot(...n) || 1, W = wide || Math.hypot(...x), H = tall || Math.hypot(...y), uv = [[u, v], [u + W, v], [u + W, v + H], [u, v + H]];
    this.c.set(color);
    for (const i of [0, 1, 2, 0, 2, 3]) { this.at.push(...p[i]); this.up.push(n[0] / l, n[1] / l, n[2] / l); this.col.push(this.c.r, this.c.g, this.c.b); this.wall_.push(uv[i][0], uv[i][1], W, H); this.kind.push(kind, seed); }
  }
  /** Four walls with windows. */
  walls(x: number, z: number, w: number, d: number, foot: number, top: number, color: THREE.ColorRepresentation, kind = WALL): void {
    const X = w / 2, Z = d / 2, c = [[x - X, z + Z], [x + X, z + Z], [x + X, z - Z], [x - X, z - Z]];
    for (let i = 0; i < 4; i++) { const a = c[i], b = c[(i + 1) % 4]; this.quad([[a[0], foot, a[1]], [b[0], foot, b[1]], [b[0], top, b[1]], [a[0], top, a[1]]], kind, color, this.rnd() * 90); }
  }
  /** A block of one colour. */
  box(x: number, y: number, z: number, w: number, h: number, d: number, color: THREE.ColorRepresentation, kind = TRIM): void { this.walls(x, z, w, d, y - h / 2, y + h / 2, color, TRIM); this.top(x, z, w, d, y + h / 2, color, kind); }
  top(x: number, z: number, w: number, d: number, y: number, color: THREE.ColorRepresentation, kind = FLAT): void { const X = w / 2, Z = d / 2; this.quad([[x - X, y, z + Z], [x + X, y, z + Z], [x + X, y, z - Z], [x - X, y, z - Z]], kind, color, this.rnd() * 90); }

  house(h: House): void {
    const { street, walls, roofs } = this.o, rnd = this.rnd, color = h.color ?? walls[Math.floor(rnd() * walls.length)], dark = this.c.set(color).offsetHSL(0, 0, -0.08).getHexString(), light = `#${new THREE.Color(color).lerp(new THREE.Color("#d9c9c9"), 0.4).getHexString()}`, { x, z, w, d, top } = h, roof = h.roof ?? (rnd() < 0.45 ? "gable" : "flat");
    this.walls(x, z, w, d, street, top, color);
    this.box(x, top - 0.12, z, w + 0.5, 0.34, d + 0.5, light);
    if (roof === "gable") {
      const c = h.roofColor ?? roofs[Math.floor(rnd() * roofs.length)], along = w > d, W = (along ? w : d) / 2 + 0.35, D = (along ? d : w) / 2 + 0.45, up = D * (0.75 + rnd() * 0.35), y = top + 0.05, p = (a: number, b: number, e: number): [number, number, number] => (along ? [x + a, y + e, z + b] : [x - b, y + e, z + a]);
      for (const s of [1, -1]) this.quad([p(-W * s, D * s, 0), p(W * s, D * s, 0), p(W * s, 0, up), p(-W * s, 0, up)], TILE, c, rnd() * 90);
      for (const s of [1, -1]) this.quad([p(W * s, D * s, 0), p(W * s, -D * s, 0), p(W * s, 0, up), p(W * s, 0, up)], TRIM, color, 0);
      this.box(x + (along ? W * 0.5 : 0.4), y + up, z + (along ? 0.4 : W * 0.5), 0.55, 1.5, 0.55, "#8a4f48");
    } else if (roof === "flat") {
      this.top(x, z, w, d, top - 0.02, `#${dark}`); const t = 0.22;
      for (const s of [-1, 1]) { this.box(x + s * w / 2, top + 0.2, z, t, 0.42, d + t, light); this.box(x, top + 0.2, z + s * d / 2, w + t, 0.42, t, light); }
      // What stands on roofs: a box for the lift, machines that blow, pipes and aerials.
      const put = (k: number) => [(rnd() - 0.5) * (w - k), (rnd() - 0.5) * (d - k)] as const;
      if (w > 4 && d > 4) { const [a, b] = put(3); this.box(x + a, top + 0.8, z + b, 1.8, 1.6, 1.6, light, FLAT); }
      for (let i = 0; i < 3; i++) { const [a, b] = put(1.2), k = 0.4 + rnd() * 0.5; this.box(x + a, top + k * 0.4, z + b, k * 1.5, k * 0.8, k, "#8d93a8"); }
      if (rnd() < 0.6) { const [a, b] = put(1), t2 = 1.8 + rnd() * 2; this.box(x + a, top + t2 / 2, z + b, 0.06, t2, 0.06, "#3a3b52"); for (let i = 0; i < 3; i++) this.box(x + a, top + t2 - i * 0.3, z + b, 0.9 - i * 0.2, 0.04, 0.04, "#3a3b52"); }
    }
  }

  mesh(shadow = false): THREE.Mesh {
    const g = new THREE.BufferGeometry(), F = (a: number[], n: number) => new THREE.Float32BufferAttribute(a, n);
    g.setAttribute("position", F(this.at, 3)); g.setAttribute("normal", F(this.up, 3)); g.setAttribute("color", F(this.col, 3)); g.setAttribute("wall", F(this.wall_, 4)); g.setAttribute("kind", F(this.kind, 2));
    g.computeBoundingSphere();
    const m = patch(new THREE.MeshLambertMaterial({ vertexColors: true }), {
      key: "town", uniforms: { noise: noiseUniform, time: clock, lit: { value: this.o.lit }, street: { value: this.o.street }, haze: { value: new THREE.Color(this.o.haze ?? "#000000") } }, attributes: "attribute vec4 wall; attribute vec2 kind;",
      head: `varying vec2 vWall; flat varying vec2 vSize, vKind; varying vec3 vAt; uniform sampler2D noise; uniform float lit, street, time; uniform vec3 haze; float rnd(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
        float box(vec2 p, vec2 b) { vec2 q = abs(p) - b; return length(max(q, 0.)) + min(max(q.x, q.y), 0.); } vec3 townGlow;`,
      // Which windows have light hangs on `vKind.y`. Smooth, it is a tiny bit different in every pixel, and on some graphics cards one window gets light and dark specks.
      vertex: "vWall = wall.xy; vSize = wall.zw; vKind = kind; vAt = (modelMatrix * vec4(transformed, 1.)).xyz;",
      color: `vec3 c = diffuseColor.rgb; townGlow = vec3(0.); vec2 q = vWall; float e = length(fwidth(q)), s = vKind.y; vec4 n = texture2D(noise, q * .07 + s), m = texture2D(noise, q * .6 + s); c *= .84 + .3 * n.r; c *= .95 + .1 * m.b;
        if (vKind.x < .5) {
          // Bricks here and there, and then windows in rows, with a frame, a sill, and people at home.
          float many = max(1., floor((vSize.x - .5) / 1.45)), wide = vSize.x / many; vec2 cell = vec2(wide, 1.9), id = floor(q / cell), f = (fract(q / cell) - .5) * cell; float fromTop = vSize.y - q.y, h = rnd(id + s), style = floor(rnd(vec2(s, 2.)) * 3.);
          vec2 half_ = style < 1. ? vec2(.34, .56) : style < 2. ? vec2(.44, .46) : vec2(.28, .62); float d = box(f, half_), on = step(.55, fromTop) * step(.1, vSize.x - 1.);
          c = mix(c, c * .82, smoothstep(.62, .7, n.g) * .8); float band = smoothstep(.06, .03, abs(fract(q.y / cell.y) * cell.y - .1)); c *= 1. + .22 * band;
          if (q.y > 3.) {
            c = mix(c, c * 1.55 + .05, smoothstep(.13 + e, .11, d) * on); c = mix(c, c * .5, smoothstep(.0, .05, -(f.y + half_.y + .02)) * smoothstep(.45, .35, abs(f.x)) * smoothstep(-.35, -.05, f.y + half_.y) * on * .6);
            float in_ = smoothstep(e * .5 + .005, -e * .5, d) * on, bars = max(smoothstep(.035 + e * .4, .02, abs(f.x)), smoothstep(.03 + e * .4, .015, abs(f.y - .12)));
            vec3 glass = mix(vec3(.05, .07, .16), vec3(.16, .2, .38), smoothstep(-.5, .6, f.y + f.x * .5)); float light = step(1. - lit, h);
            vec3 warm = mix(vec3(1., .55, .2), h > .985 ? vec3(.4, .75, 1.) : vec3(1., .78, .42), fract(h * 37.)); float curtain = smoothstep(.02, .0, half_.x * (.35 + .4 * fract(h * 91.)) - abs(f.x)), low = smoothstep(half_.y, -half_.y, f.y);
            c = mix(c, mix(glass, vec3(.03), bars), in_); townGlow = warm * light * in_ * (1. - bars * .85) * (.55 + .5 * low) * (1. - .55 * curtain) * (.6 + .9 * fract(h * 53.)) * 1.5;
          } else { // Shops
            float g_ = box(vec2(f.x, q.y - 1.2), vec2(wide * .5 - .12, .85)), in_ = smoothstep(e, -e, g_); float open = step(.35, rnd(vec2(floor(id.x / 3.), s))); vec3 sign_ = .5 + .5 * cos(6.28 * (rnd(vec2(floor(id.x / 3.), s + 1.)) + vec3(0., .33, .67)));
            c = mix(c * .7, vec3(.06), in_); townGlow = vec3(1., .74, .4) * in_ * open * 1.1 + sign_ * open * smoothstep(.16, .12, abs(q.y - 2.45)) * 1.2; }
        } else if (vKind.x < 1.5) { c *= .8 + .35 * texture2D(noise, q * 1.7).b; c = mix(c, c * .6, smoothstep(.62, .72, n.r)); }
        else if (vKind.x < 2.5) { vec2 z = vec2(.34, .4), p = q + vec2(mod(floor(q.y / z.y), 2.) * .17, 0.), id = floor(p / z), f = fract(p / z); float fade = 1. - smoothstep(.1, .35, e); c *= .8 + .3 * rnd(id + s) * fade + .15 * (1. - fade); c *= mix(1., (.62 + .5 * smoothstep(0., .45, f.y)) * (1. - .25 * smoothstep(.3, .5, abs(f.x - .5))), fade); }
        // The street lights the foot of the houses.
        float low = 1. - smoothstep(0., 11., vAt.y - street); c *= 1. - low * .25; townGlow += haze * low * low * (.35 + .65 * step(vKind.x, .5)); diffuseColor.rgb = c;`,
      light: "totalEmissiveRadiance += townGlow;",
    });
    const mesh = new THREE.Mesh(g, m); mesh.receiveShadow = shadow; mesh.castShadow = shadow; mesh.userData.free = () => { g.dispose(); m.dispose(); };
    return mesh;
  }
}

/** Streets in a grid below a town, with pools of light, lines on the road and pavements. `xs` and `zs` are the middles of the streets. One draw call. */
export function streets(y: number, xs: number[], zs: number[], wide = 4, color = "#3b3658", light = "#ffb066", reach = 130): THREE.Mesh {
  const g = new THREE.PlaneGeometry(reach * 2, reach * 2).rotateX(-Math.PI / 2), eight = (a: number[]) => Array.from({ length: 10 }, (_, i) => a[i] ?? 1e5);
  const m = patch(new THREE.MeshLambertMaterial({ color }), { key: "streets", uniforms: { noise: noiseUniform, xs: { value: eight(xs) }, zs: { value: eight(zs) }, wide: { value: wide }, lamp: { value: new THREE.Color(light) } }, head: "varying vec3 vAt; uniform sampler2D noise; uniform float xs[10], zs[10], wide; uniform vec3 lamp; vec3 glow_;",
    vertex: "vAt = (modelMatrix * vec4(transformed, 1.)).xyz;",
    color: `float dx = 1e4, dz = 1e4; for (int i = 0; i < 10; i++) { dx = min(dx, abs(vAt.x - xs[i])); dz = min(dz, abs(vAt.z - zs[i])); } float d = min(dx, dz), e = fwidth(d) + .01; vec4 n = texture2D(noise, vAt.xz * .06), k = texture2D(noise, vAt.xz * .9);
      vec3 c = diffuseColor.rgb * (.8 + .4 * n.r) * (.9 + .2 * k.b); float road = smoothstep(wide * .5 + e, wide * .5, d), edge = smoothstep(e, 0., abs(d - wide * .5) - .07); c = mix(c * 1.7, c * .85, road); c = mix(c, c * 1.8, edge);
      float cross_ = step(dx, wide * .5) * step(dz, wide * .5), along = dx < dz ? vAt.z : vAt.x; c = mix(c, vec3(.75, .7, .62), smoothstep(.09 + e, .06, d) * step(.5, fract(along * .4)) * (1. - cross_) * road * .8);
      float far = max(dx, dz); c = mix(c, vec3(.75, .7, .66), step(.5, fract(d * 1.1 + .25)) * road * step(wide * .5 + .3, far) * step(far, wide * .5 + 1.5) * .7);
      // A lamp every nine metres, on both sides.
      float a = (fract(along / 9.) - .5) * 9., b = d - wide * .5 - .3, r = a * a + b * b; glow_ = lamp * (1.5 / (1. + r * .55) + .1 * road) * c * 2.4; diffuseColor.rgb = c;`,
    light: "totalEmissiveRadiance += glow_;" });
  const o = new THREE.Mesh(g, m); o.position.y = y; o.userData.free = () => { g.dispose(); m.dispose(); };
  return o;
}

/** Cars that drive through those streets, on the right side of the road, with lamps on. Two draw calls. */
export class Traffic {
  readonly obj = new THREE.Group();
  private body: THREE.InstancedMesh; private lamps: THREE.InstancedMesh; private cars: { along: boolean; at: number; way: number; speed: number; p: number }[] = []; private o = new THREE.Object3D(); private reach: number; private y: number;
  constructor(y: number, xs: number[], zs: number[], wide = 4, many = 40, reach = 70, seed = 9) {
    const rnd = dice(seed), c = new THREE.Color(), geo = carShape(), glow = lampShape(), colors = ["#d9584f", "#e8b84a", "#5a8fd0", "#e6e2ea", "#58a08a", "#8a6ac0", "#3f4668"]; this.reach = reach; this.y = y;
    this.body = new THREE.InstancedMesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true }), many); this.lamps = new THREE.InstancedMesh(glow, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }), many);
    for (let i = 0; i < many; i++) { const along = rnd() < 0.5, list = along ? zs : xs, way = rnd() < 0.5 ? 1 : -1; this.cars.push({ along, at: list[Math.floor(rnd() * list.length)] + (along ? way : -way) * wide * 0.24, way, speed: 3.5 + rnd() * 3, p: rnd() * reach * 2 }); this.body.setColorAt(i, c.set(colors[i % colors.length])); }
    for (const m of [this.body, this.lamps]) { m.frustumCulled = false; this.obj.add(m); }
    this.obj.userData.free = () => { for (const m of [this.body, this.lamps]) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); m.dispose(); } };
  }
  update(dt: number): void {
    const o = this.o;
    this.cars.forEach((c, i) => { c.p = (c.p + c.speed * dt) % (this.reach * 2); const p = (c.p - this.reach) * c.way; o.position.set(c.along ? p : c.at, this.y, c.along ? c.at : p); o.rotation.y = c.along ? (c.way > 0 ? 0 : Math.PI) : c.way > 0 ? -Math.PI / 2 : Math.PI / 2; o.updateMatrix(); this.body.setMatrixAt(i, o.matrix); this.lamps.setMatrixAt(i, o.matrix); });
    this.body.instanceMatrix.needsUpdate = this.lamps.instanceMatrix.needsUpdate = true;
  }
}
function carShape(): THREE.BufferGeometry {
  const at: number[] = [], up: number[] = [], col: number[] = [], b = new THREE.BoxGeometry(1, 1, 1).toNonIndexed(), p = b.getAttribute("position"), n = b.getAttribute("normal");
  for (const [x, y, w, h, d, c, tip] of [[0, 0.42, 1.9, 0.44, 0.86, 1, 0.06], [-0.1, 0.8, 1.05, 0.38, 0.74, 0.14, 0.2], [-0.1, 1, 0.82, 0.05, 0.66, 1, 0], [0.6, 0.2, 0.36, 0.36, 0.9, 0.05, 0], [-0.6, 0.2, 0.36, 0.36, 0.9, 0.05, 0]]) for (let i = 0; i < p.count; i++) { const k = p.getY(i) > 0 ? 1 - tip : 1; at.push(x + p.getX(i) * w * k, y + p.getY(i) * h, p.getZ(i) * d * k); up.push(n.getX(i), n.getY(i), n.getZ(i)); col.push(c, c, c); }
  b.dispose();
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(at, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(up, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  return g;
}
/** White in front with a cone of light on the road, red behind. */
function lampShape(): THREE.BufferGeometry {
  const at: number[] = [], col: number[] = [], dot = (x: number, y: number, z: number, r: number, c: number[]) => { for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.283, b = ((i + 1) / 8) * 6.283; for (const [k, s] of [[0, 0], [b, 1], [a, 1]] as const) { at.push(x, y + Math.sin(k) * r * s * 0.7, z + Math.cos(k) * r * s, x, y, z); at.splice(-3, 3); col.push(...(s ? [0, 0, 0] : c)); } for (const [k, s] of [[0, 0], [a, 1], [b, 1]] as const) { at.push(x + Math.cos(k) * r * s, y, z + Math.sin(k) * r * s); col.push(...(s ? [0, 0, 0] : c)); } } };
  for (const z of [-0.28, 0.28]) { dot(0.98, 0.45, z, 0.3, [3, 2.6, 1.8]); dot(-0.98, 0.5, z, 0.26, [3, 0.3, 0.2]); }
  const v = (x: number, z: number, k: number) => { at.push(x, 0.06, z); col.push(0.75 * k, 0.6 * k, 0.36 * k); }; v(1, -0.3, 1); v(1, 0.3, 1); v(4.6, 1.3, 0); v(1, -0.3, 1); v(4.6, 1.3, 0); v(4.6, -1.3, 0);
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(at, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  return g;
}

export interface Cloth { x: number; y: number; z: number; w: number; h: number; color: string; /** Which way the line runs, in radians. */ turn?: number; kind?: "sheet" | "shirt" | "trousers" | "flag" }
/** Washing on a line, or flags: pieces of cloth that hang and wave. One draw call. */
export function washing(all: Cloth[]): THREE.Mesh {
  const at: number[] = [], up: number[] = [], col: number[] = [], hang: number[] = [], index: number[] = [], c = new THREE.Color(), n = 7;
  for (const k of all) {
    const cos = Math.cos(k.turn ?? 0), sin = Math.sin(k.turn ?? 0), first = at.length / 3; c.set(k.color);
    // How wide the cloth is at each height: that makes it a shirt or a pair of trousers.
    const cut = (u: number, v: number) => k.kind === "shirt" ? (v < 0.32 ? 1 : 0.62) : k.kind === "trousers" ? 0.72 : k.kind === "flag" ? 1 - v : 1;
    for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { const u = i / n - 0.5, v = j / n, w = u * k.w * cut(u, v), sag = k.kind === "shirt" && v < 0.32 ? Math.max(0, Math.abs(u) - 0.3) * k.h * 0.5 : 0; at.push(k.x + cos * w, k.y - v * k.h - sag, k.z - sin * w); up.push(sin, 0.15, cos); const s = 0.9 + 0.1 * Math.sin(u * 19 + v * 3) - (v > 0.9 ? 0.08 : 0); col.push(c.r * s, c.g * s, c.b * s); hang.push(v, k.x * 1.7 + k.z); }
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { if (k.kind === "trousers" && j > 2 && i === 3) continue; const a = first + j * (n + 1) + i; index.push(a, a + n + 1, a + 1, a + 1, a + n + 1, a + n + 2); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(at, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(up, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3)); g.setAttribute("hang", new THREE.Float32BufferAttribute(hang, 2)); g.setIndex(index);
  const m = patch(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), { key: "washing", uniforms: { time: clock, wind }, attributes: "attribute vec2 hang;", head: "uniform float time; uniform vec3 wind; varying float vWave;",
    move: "float k = hang.x, w = sin(time * 2.6 + hang.y - k * 2.4 + dot(position.xz, vec2(1.9, 1.3))) * .5 + .5 * sin(time * 1.3 + hang.y); vWave = w * k; transformed += normal * (w * .34 + .1) * k * wind.z; transformed.y += w * w * k * k * .12;", color: "diffuseColor.rgb *= 1. + vWave * .22;", end: "outgoingLight += diffuseColor.rgb * .1;" });
  const o = new THREE.Mesh(g, m); o.castShadow = o.receiveShadow = true; o.frustumCulled = false; o.userData.free = () => { g.dispose(); m.dispose(); };
  return o;
}
