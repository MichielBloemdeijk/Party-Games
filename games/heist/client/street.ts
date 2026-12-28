import * as THREE from "three";
import { Lamps } from "../../../core/client/light.ts";
import { trees } from "../../../core/client/nature.ts";
import { software, solid } from "../../../core/client/device.ts";
import { clock, noiseUniform, patch } from "../../../core/client/shade.ts";
import { Town } from "../../../core/client/town.ts";
import { LANE, OUTSIDE, lap, onRoad, onWay, wayOut, type Place } from "../place.ts";
import type { LevelDef } from "../spec.ts";
import { lit, type Light } from "./glow.ts";
import type { Mirror } from "./mirror.ts";
import { G, mat, put, some, soft, still, turned } from "./shapes.ts";

/** GLSL: how far it is to the middle of the road, and where along the dashes. */
const ROADS = `float ringAt(vec2 p, vec2 size, out float along) { vec2 half_ = size * .5 - 3., q = abs(p - size * .5) - (half_ - 3.); vec2 s = sign(p - size * .5);
    float d = length(max(q, 0.)) + min(max(q.x, q.y), 0.) - 3.; along = q.x > 0. && q.y > 0. ? atan(q.y, q.x) * 3. : q.x > q.y ? p.y : p.x; return abs(d); }`;
/** From where the scene at the car door is filmed: in front of the car, on the side of the road where the building is not. */
export function filmed(p: Place, c: Place["cars"][number]): number {
  const flat = Math.abs(Math.cos(c.a)) > 0.5, nx = flat ? 0 : Math.sign(c.x - p.w / 2), ny = flat ? Math.sign(c.y - p.h / 2) : 0, way = Math.cos(c.a + 0.75) * nx + Math.sin(c.a + 0.75) * ny > 0 ? 0.75 : -0.75;
  return Math.PI / 2 - c.a - way;
}
/** The street around the building with everything that is on it, and the town behind it. Most of it never moves, so it is a few draw calls. */
export class Street {
  readonly obj = new THREE.Group();
  readonly lights: Light[] = [];
  readonly lamps = new Lamps(90);
  /** Position and direction of each car, and the strength of its lights. */
  readonly beams = Array.from({ length: 4 }, () => new THREE.Vector4(0, 0, 0, 0));
  readonly power = new THREE.Vector4(0, 0, 0, 0);
  private free: (() => void)[] = [];
  /** Trees and bushes, which stand in the way of a low camera. */
  readonly green: THREE.Object3D[] = [];
  /** Steam comes out of these. */
  readonly drains: { x: number; y: number }[] = [];

  private shines: [number, number, number, number][] = [];

  constructor(p: Place, level: LevelDef, mirror: Mirror, colors: string[]) {
    // Nothing stands between a car and the camera that films who has no seat.
    const open = (x: number, y: number, room = 0) => p.cars.every((c) => { const a = filmed(p, c), dx = x - c.x, dy = y - c.y, on = dx * Math.sin(a) + dy * Math.cos(a), off = Math.abs(dx * Math.cos(a) - dy * Math.sin(a)); return on < 0 || on > 14 || off > 2.7 + room - on * 0.08; });
    this.ground(p, level, mirror, colors);
    // Keep the four exits clear. Each route continues past the edge of the playable street.
    const exits = p.cars.map((c) => { const out = wayOut(p, c.s); return onWay(p, out + 1, 0, out); });
    const onExit = (x: number, y: number) => exits.some((a) => {
      const dx = x - a.x, dy = y - a.y;
      return dx * Math.cos(a.a) + dy * Math.sin(a.a) > 0 && Math.abs(dx * Math.sin(a.a) - dy * Math.cos(a.a)) < 2.7;
    });
    const stuff = new THREE.Group(), round = lap(p), W = p.w, H = p.h, far = (x: number, y: number, k: number) => p.cars.every((c) => Math.hypot(c.x - x, c.y - y) > k) && p.doors.every((d) => Math.hypot(d.x + 0.5 - x, d.y + 0.5 - y) > 3);
    // Lamps and small trees on the pavement around the building.
    const green: { x: number; y: number; z: number; r: number; s: number }[] = [], box: typeof green = [];
    for (let s = 1, i = 0; s < round - 3; s += 5.6, i++) {
      const at = onRoad(p, s, -2.6);
      if (!far(at.x, at.y, i % 2 ? 5.4 : 3.4) || !open(at.x, at.y, 0.6)) continue;
      if (i % 2 === 0) this.lantern(stuff, at.x, at.y, at.a + Math.PI / 2);
      else { put(stuff, soft(0.9, 0.34, 0.9, 0.08), mat("#59606f", { rough: 0.9 }), at.x, 0.17, at.y); put(stuff, G.tube, mat("#2b2422"), at.x, 0.335, at.y, [0.36, 0.02, 0.36]); (some(i) < 0.55 ? green : box).push({ x: at.x, y: 0.3, z: at.y, r: some(i) * 6, s: some(i + 9) }); }
    }
    // And on the other side of the road.
    for (let s = 3, i = 0; s < round; s += 8.4, i++) {
      const at = onRoad(p, s, 3.1), clear = open(at.x, at.y, 0.6);
      if (!clear || onExit(at.x, at.y)) continue;
      if (some(i + 3) < 0.62) this.lantern(stuff, at.x, at.y, at.a - Math.PI / 2, 1); else if (some(i) < 0.5) { bench(stuff, at.x, at.y, -at.a); } else hydrant(stuff, at.x, at.y);
      if (some(i + 40) < 0.4) this.drains.push(onRoad(p, s + 3, some(i) < 0.5 ? 1.1 : -1.1));
    }
    for (let s = 7.2, i = 0; s < round; s += 4.2, i++) if (i % 2 === 1 || some(i + 5) < 0.5) {
      const at = onRoad(p, s, 3.5 + some(i) * 1.1), g = new THREE.Group(); if (onExit(at.x, at.y) || at.y > H + 1.6 || !open(at.x, at.y, 0.4)) continue;
      g.position.set(at.x, 0, at.y); g.rotation.y = -at.a; [mailbox, papers, flowers, bags, bike][Math.floor(some(i * 3 + 2) * 5)](g, i); stuff.add(g);
    }
    if (software) {
      for (let s = 0; s < round; s += 2.6) { const at = onRoad(p, s, 0); if (p.cars.every((c) => Math.hypot(c.x - at.x, c.y - at.y) > 3)) put(stuff, G.box, mat("#b98f3a"), at.x, 0.012, at.y, [1.1, 0.006, 0.1], [0, -at.a, 0]); }
      p.cars.forEach((c, i) => { const tint = mat(colors[i] ?? "#ffffff"), u = Math.cos(c.a), v = Math.sin(c.a); for (const k of [-1, 1]) { put(stuff, G.box, tint, c.x - v * 1.32 * k, 0.012, c.y + u * 1.32 * k, [5, 0.006, 0.12], [0, -c.a, 0]); put(stuff, G.box, tint, c.x + u * 2.5 * k, 0.012, c.y + v * 2.5 * k, [0.12, 0.006, 2.64], [0, -c.a, 0]); } });
    }
    // A ribbon of gold road studs and a striped crash rail lead to the bridge.
    const steel = mat("#78809d", { metal: 0.3 }), amber = mat("#ffb838", { glow: 2.2 }), paint = mat("#ffe6a1", { glow: 0.35 });
    for (const a of exits) {
      const g = new THREE.Group(); g.position.set(a.x, 0, a.y); g.rotation.y = -a.a; stuff.add(g);
      for (const side of [-1, 1]) {
        put(g, G.box, steel, 19, 0.44, side * 2.45, [22, 0.19, 0.11]);
        for (let x = 8; x <= 30; x += 2) {
          put(g, G.box, steel, x, 0.26, side * 2.45, [0.09, 0.52, 0.09]);
          put(g, G.box, amber, x, 0.56, side * 2.45, [0.22, 0.07, 0.13]);
          put(g, G.box, paint, x, 0.012, side * 1.88, [1.35, 0.014, 0.09]);
        }
        for (let x = 2; x <= 5; x += 1.2) put(g, G.box, paint, x, 0.012, side * 0.77, [0.24, 0.014, 1.75], [0, -side * 0.44, 0]);
      }
    }
    this.obj.add(still(stuff));
    // Houses all around, except where the camera is.
    const town = new Town({ street: -0.05, lit: 0.5, seed: Math.round(W * 7 + p.cars[0].s * 3), walls: ["#7a4a52", "#5d5c86", "#8f6a58", "#4b5a88", "#7d7486", "#5f4668"], haze: "#4a2614" }), E = LANE + 2 + 2.2;
    const row = (from: number, to: number, at: (u: number, w: number) => { x: number; z: number; w: number; d: number }, seed: number) => { for (let u = from, i = 0; u < to - 2.5; i++) { const w = Math.min(to - u, 4.6 + some(seed + i) * 3.2); town.house({ ...at(u + w / 2, w - 0.15), top: 4.6 + some(seed + i * 3) * 4.4, roof: some(seed + i * 5) < 0.45 ? "gable" : "flat" }); u += w; } };
    const back = LANE - E, D = 7;
    for (const k of [0, 1]) row(LANE + E, W - LANE - E, (u, w) => ({ x: u, z: back - D / 2 - k * (D + 2.4), w, d: D }), 3 + k * 50);
    for (const side of [-1, 1]) { const x = side < 0 ? back - 3.4 : W - back + 3.4; row(LANE + E, H - LANE - E, (u, w) => ({ x, z: u, w: 6.8, d: w }), side * 9 + 40); for (const k of [0, 1]) row(0, 17, (u, w) => ({ x: side < 0 ? back - u : W - back + u, z: back - D / 2 - k * (D + 2.4), w, d: D }), side * 13 + 90 + k * 31); }
    if (!software && this.shines.length) this.streaks(p);
    const houses = town.mesh(); shops(houses.material as THREE.Material); lit(houses.material as THREE.Material, { glow: "1." }); houses.layers.enable(1);
    this.obj.add(houses); this.free.push(houses.userData.free as () => void);
    // A park on the side of the camera.
    for (let i = 0; i < 15; i++) { const x = (i + 0.2 + some(i + 70) * 0.7) * (W + 14) / 15 - 7; green.push({ x, y: 0, z: H + 3.6 + some(i + 20) * 5, r: some(i) * 6, s: 0.5 + some(i + 33) }); if (onExit(x, green[green.length - 1].z) || !open(x, green[green.length - 1].z, 1)) green.pop(); }
    const tree = trees("round", green.map((g) => ({ x: g.x, y: g.y, z: g.z, turn: g.r, size: g.z > H ? 0.9 + g.s * 0.35 : 0.5 + g.s * 0.12 }))), bushes = box.length ? trees("bush", box.map((g) => ({ x: g.x, y: g.y, z: g.z, turn: g.r, size: 0.55 + g.s * 0.15 }))) : null;
    for (const t of [tree, bushes]) if (t) { this.obj.add(t); this.green.push(t); this.free.push(() => (t.userData.free as (() => void) | undefined)?.()); t.traverse((o) => { if (o instanceof THREE.Mesh) lit(o.material as THREE.Material); }); }
    this.obj.add(this.lamps.obj); this.lamps.obj.traverse((o) => o.layers.enable(1));
  }
  private lantern(to: THREE.Object3D, x: number, y: number, a: number, small = 0): void {
    const iron = mat("#1d2433", { rough: 0.45, metal: 0.6 }), h = 2.7 - small * 0.3, arm = small ? 0.6 : 0.95, ox = Math.cos(a) * arm, oy = Math.sin(a) * arm;
    put(to, turned([[0.17, 0], [0.17, 0.08], [0.1, 0.14], [0.085, 0.42], [0.05, 0.5], [0.042, h], [0, h]], 12), iron, x, 0, y);
    put(to, G.tube, iron, x + ox / 2, h - 0.04, y + oy / 2, [0.028, arm + 0.04, 0.028], [0, -a, Math.PI / 2]); put(to, G.tube, iron, x + ox * 0.22, h - 0.2, y + oy * 0.22, [0.016, 0.5, 0.016], [0, -a, Math.PI / 2 + 0.7]);
    put(to, turned([[0.2, 0], [0.16, 0.1], [0.05, 0.19], [0, 0.22]], 14), iron, x + ox, h - 0.12, y + oy);
    put(to, G.ball, mat("#ffd79a", { glow: 3.2 }), x + ox, h - 0.16, y + oy, [0.13, 0.1, 0.13]);
    this.lamps.add({ x: x + ox, y: h - 0.2, z: y + oy, color: "#ffb766", size: 0.95, pool: software ? 3.4 : 0, power: 1 });
    this.shines.push([x + ox, h - 0.2, y + oy, 1 - small * 0.25]);
    this.lights.push({ x: x + ox, y: y + oy, color: "#ffb060", reach: 7.5, power: 1.75, own: true });
  }

  /** What a wet road makes of a lamp: one long soft streak towards whoever looks, only on the road and never on the stones. */
  private streaks(p: Place): void {
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0], 3)); g.setIndex([0, 1, 2, 2, 1, 3]); g.instanceCount = this.shines.length;
    g.setAttribute("lamp", new THREE.InstancedBufferAttribute(new Float32Array(this.shines.flat()), 4));
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { size: { value: new THREE.Vector2(p.w, p.h) }, noise: noiseUniform, time: clock },
      vertexShader: `attribute vec4 lamp; varying vec2 vUv, vP; varying float vPow; void main() { vec2 to = cameraPosition.xz - lamp.xz; float far = length(to), k = lamp.y / (lamp.y + cameraPosition.y); vec2 dir = to / far, side = vec2(-dir.y, dir.x); float shift = far * k, len = .9 + shift * .62;
        vec2 at = lamp.xz + dir * (shift + position.y * len) + side * position.x * .75; vUv = position.xy; vP = at; vPow = lamp.w; gl_Position = projectionMatrix * viewMatrix * vec4(at.x, .03, at.y, 1.); }`,
      fragmentShader: `${ROADS} uniform vec2 size; uniform float time; uniform sampler2D noise; varying vec2 vUv, vP; varying float vPow;
        void main() { float al, ring = ringAt(vP, size, al), arms = min(min(abs(vP.y - 3.), abs(vP.y - size.y + 3.)), min(abs(vP.x - 3.), abs(vP.x - size.x + 3.))), out_ = max(max(-vP.x, vP.x - size.x), max(-vP.y, vP.y - size.y)), road = smoothstep(2., 1.8, out_ > -1.2 ? min(ring, arms) : ring);
        float x = vUv.x * (1. + .25 * vUv.y), core = exp(-x * x * 34.), wide = exp(-x * x * 7.), y = 1. - vUv.y * vUv.y, n = texture2D(noise, vP * vec2(.12, .5) + time * .004).r;
        float a = road * y * y * (core * .6 + wide * .42) * (.72 + .56 * n) * vPow; gl_FragColor = vec4(vec3(1., .6, .26) * a, 1.); }` });
    const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 1; this.obj.add(mesh); this.free.push(() => { g.dispose(); m.dispose(); });
  }

  private ground(p: Place, level: LevelDef, mirror: Mirror, colors: string[]): void {
    const g = new THREE.PlaneGeometry(p.w + 90, p.h + 80).rotateX(-Math.PI / 2);
    g.translate(p.w / 2, 0, p.h / 2);
    const m = solid({ color: software ? "#3d4660" : "#ffffff", roughness: 0.75 });
    const cars = [0, 1, 2, 3].map((i) => { const c = p.cars[i]; return c ? new THREE.Vector4(c.x, c.y, c.side % 2, 1) : new THREE.Vector4(0, 0, 0, 0); }), tints = [0, 1, 2, 3].map((i) => new THREE.Color(colors[i] ?? "#fff"));
    const ways = p.doors.filter((d) => d.rooms[1] < 0).slice(0, 6).map((d) => new THREE.Vector4(d.x + (d.flat ? 1 : 0.5), d.y + (d.flat ? 0.5 : 1), d.flat ? 0 : 1, 1)); while (ways.length < 6) ways.push(new THREE.Vector4());
    if (!software) patch(m, {
      key: "street", uniforms: { noise: noiseUniform, size: { value: new THREE.Vector2(p.w, p.h) }, time: clock, cars: { value: cars }, tints: { value: tints }, ways: { value: ways }, mirror: mirror.texture, mirrorAt: mirror.at, mirrorOn: mirror.on, inner: { value: OUTSIDE }, yard: { value: new THREE.Color("#5b6178").lerp(new THREE.Color(level.outColor), 0.3) } },
      head: `varying vec3 vAt; uniform mat4 mirrorAt; varying vec4 vMir; uniform sampler2D noise, mirror; uniform vec2 size; uniform float time, mirrorOn, inner; uniform vec4 cars[4], ways[6]; uniform vec3 tints[4], yard; float wet_, high_, ring_; ${ROADS}
        float rnd(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }`,
      vertex: "vAt = (modelMatrix * vec4(transformed, 1.)).xyz; vMir = mirrorAt * vec4(vAt, 1.);",
      color: `vec2 p = vAt.xz; vec4 n = texture2D(noise, p * .043), k = texture2D(noise, p * .31), f = texture2D(noise, p * 1.9); float al, e = length(fwidth(p)) + .004;
        float ring = ringAt(p, size, al), arms = min(min(abs(p.y - 3.), abs(p.y - size.y + 3.)), min(abs(p.x - 3.), abs(p.x - size.x + 3.))), out_ = max(max(-p.x, p.x - size.x), max(-p.y, p.y - size.y));
        float d = min(ring, arms); bool grid = arms < ring; ring_ = d; float road = smoothstep(2. + e, 2. - e, d), detail = 1. - smoothstep(.02, .09, e);
        // Asphalt: patches, cracks, tracks of tyres, a drain here and there.
        vec3 tar = vec3(.085, .095, .13) * (.72 + .5 * n.r) * (.8 + .4 * mix(.5, f.b, detail)); float patch_ = step(.8, rnd(floor(p / vec2(3.7, 2.9)))) * step(.35, k.r); tar *= 1. - .22 * patch_; float crack = smoothstep(.035, .0, abs(k.g - .5)) * smoothstep(.45, .6, n.b); tar *= 1. - .5 * crack * detail; tar += .035 * smoothstep(.93, 1., rnd(floor(p * 21.))) * detail;
        tar = mix(tar, tar * .8, smoothstep(.35, .1, abs(d - .95)));
        // The line in the middle, and zebras before the crossings.
        float cross_ = out_ > -1.2 ? 1. - smoothstep(-1.2, -1.1, out_) : 1.; vec3 white = vec3(.62, .62, .6) * (.55 + .7 * smoothstep(.3, .55, k.b)); float dash = step(.45, fract(al * .5)) * smoothstep(.07 + e, .06 - e * .5, ring) * step(out_, -.6); tar = mix(tar, vec3(.72, .55, .2) * (.5 + .7 * k.b), dash * .85);
        float zx = max(step(abs(p.y - 3.), 1.8) * step(1.2, max(-p.x, p.x - size.x)) * step(max(-p.x, p.x - size.x), 2.7), step(abs(p.x - 3.) - 1.8, 0.) * 0.); zx *= step(.5, fract(p.y * 1.1)); tar = mix(tar, white, zx * .8);
        for (int i = 0; i < 6; i++) { if (ways[i].w < .5) continue; vec2 q = p - ways[i].xy; if (ways[i].z > .5) q = q.yx; q.y = abs(q.y); float z = step(abs(q.x), 1.35) * step(.5, fract(q.x * 1.12 + .25)) * step(ring, 1.85) * step(q.y, 8.); if (z > 0.) tar = mix(tar, white, .62 * step(.3, k.r + .25)); }
        // A bay in the colour of the crew under every car.
        float bay = 0.; vec3 tint = vec3(0.); for (int i = 0; i < 4; i++) { if (cars[i].w < .5) continue; vec2 q = p - cars[i].xy; if (cars[i].z > .5) q = q.yx; q = abs(q) - vec2(2.5, 1.32); float b = max(q.x, q.y), l = smoothstep(.1 + e, .1 - e, abs(b + .1)) * step(.0, max(step(1.2, abs(q.x + 2.5)), 0.) + .0) , fill = step(b, 0.) * .3 * step(.5, fract((p.x + p.y) * .9)); if (l + fill > bay) { bay = max(l, fill); tint = tints[i]; } } tar = mix(tar, tint * .55 * (.65 + .6 * k.b), clamp(bay, 0., 1.) * .9);
        // Slabs of stone, with a kerb.
        // Rows of different widths with long and short stones in them, and joints that you hardly see.
        float ry = p.y / 3.1, rr = fract(ry), bandN = floor(ry) * 3. + (rr < .29 ? 0. : rr < .68 ? 1. : 2.); vec2 rowAt = rr < .29 ? vec2(0., .29) : rr < .68 ? vec2(.29, .68) : vec2(.68, 1.); float rh = (rowAt.y - rowAt.x) * 3.1, sl = 1.05 + .75 * rnd(vec2(bandN, 4.)), px = p.x / sl + rnd(vec2(bandN, 9.)) * 5.; vec2 slab = vec2(sl, rh), id = vec2(floor(px), bandN), q = vec2(fract(px), (rr * 3.1 - rowAt.x * 3.1) / rh) - .5, a = .5 - max(vec2(0.), (abs(q) * slab - slab * .5 + .5)) * 0. - (.5 - abs(q)) * slab;
        float gap = smoothstep(.49, .465 - e, max(a.x, a.y)), t = rnd(id); vec3 stone = yard * (.66 + .13 * t) * (.8 + .35 * n.g) * (.88 + .24 * mix(.5, f.g, detail)); stone = mix(stone * .72, stone, gap); stone *= 1. + .16 * smoothstep(.46, .4, max(a.x, a.y)) * (1. - smoothstep(.4, .3, max(a.x, a.y))) * detail;
        float kerb = smoothstep(2.32 + e, 2.3, d) * (1. - road); vec3 edge = vec3(.42, .43, .5) * (.7 + .35 * k.r) * (1. - .5 * smoothstep(.02 + e, .0, abs(fract(al * .8) - .5) * 1.25 - .0)); stone = mix(stone, edge, kerb);
        vec3 c = mix(stone, tar, road); c *= 1. - .55 * smoothstep(.5, .0, abs(d - 2.) * 3.) * road;
        // The park.
        float park = smoothstep(size.y + 2.1, size.y + 2.3, p.y) * step(5., d); vec3 lawn = vec3(.075, .15, .085) * (.6 + .5 * n.r + .35 * k.g) * (.8 + .4 * f.b); c = mix(c, lawn, park);
        // Rain lies in the low places. It mirrors, and the rest is only damp.
        float low = n.r * .62 + k.r * .2 + n.b * .22; wet_ = smoothstep(.5, .56, low + (1. - road) * -.2) * (1. - park); wet_ = max(wet_, smoothstep(1.72, 1.94, d) * road * smoothstep(.42, .6, k.g + .1)); high_ = (gap * .02 * (1. - road) + f.b * .012 * detail) * (1. - wet_); c *= 1. - .45 * wet_; diffuseColor.rgb = c;`,
      rough: "roughnessFactor = mix(mix(.62, .5, texture2D(noise, vAt.xz * .4).g), .07, wet_);",
      normal: "vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), a = cross(sy, normal), b = cross(normal, sx); float det = dot(sx, a); vec2 dh = vec2(dFdx(high_), dFdy(high_)) * 1.4; normal = normalize(max(abs(det), 1e-9) * normal - sign(det) * (dh.x * a + dh.y * b));",
    });
    lit(m);
    if (!software) patch(m, {
      key: "street-mirror", uniforms: { lampsAt: { value: this.beams }, beamsOn: { value: this.power } },
      head: "uniform vec4 lampsAt[4], beamsOn;",
      end: `vec4 w1 = texture2D(noise, vAt.xz * .9 + time * .012), w2 = texture2D(noise, vAt.xz * .27); vec2 uv = vMir.xy / vMir.w, bump = vec2(w1.r - .5, 0.) * mix(.006, .004, wet_) + (w2.rg - .5) * vec2(.005, .003); float jit = fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(.0671, .00584))));
        // Wet asphalt smears what it mirrors downwards, puddles hardly do.
        vec3 r = vec3(0.); float sm = mix(.034, .006, wet_), sum = 0., dry = smoothstep(1.9, 2.4, ring_); for (int i = 0; i < 9; i++) { float o = float(i) - 4.5 + mix(jit, .5, wet_ * .8), w = exp(-o * o * .11); r += w * min(texture2D(mirror, uv + bump + vec2(o * sm * .05, o * sm)).rgb, vec3(mix(1.1, 2.6, wet_))); sum += w; } r /= sum;
        float face = 1. - abs(dot(normalize(vViewPosition), normal)); outgoingLight += wet_ * (1. - dry) * vec3(.03, .034, .085) * (.7 + .6 * w1.g); outgoingLight += r * mirrorOn * mix(.2 * (1. - dry), .6, wet_) * (.55 + .6 * face);
        // Twin headlights on wet paving and a soft red wash behind the bumper.
        if (ring_ < 3.) for (int i = 0; i < 4; i++) {
          vec4 lamp = lampsAt[i]; vec2 q = vAt.xz - lamp.xy;
          if (beamsOn[i] <= 0. || dot(q,q) > 81.) continue;
          float x = dot(q, lamp.zw), z = abs(dot(q, vec2(-lamp.w, lamp.z)));
          float beam = smoothstep(1.7, 2.65, x) * (1. - smoothstep(3., 8., x));
          float width = .24 + max(0., x - 2.) * .25;
          beam *= 1. - smoothstep(.18 * width, width, abs(z - .56));
          float tail = max(0., 1. - length(vec2((x + 2.42) * .85, (z - .65) * 1.5)));
          outgoingLight += beamsOn[i] * (1. - smoothstep(2., 3., ring_)) * (.56 + .48 * wet_) * (vec3(.62, .46, .22) * beam + vec3(.9, .025, .02) * tail);
        }`,
    });
    if (software) {
      // Without a graphics card the road is one flat ring.
      const round = (o: THREE.Path, d: number, r: number) => { const X = p.w - d, Y = p.h - d; o.moveTo(d + r, d); o.lineTo(X - r, d); o.absarc(X - r, d + r, r, -Math.PI / 2, 0, false); o.lineTo(X, Y - r); o.absarc(X - r, Y - r, r, 0, Math.PI / 2, false); o.lineTo(d + r, Y); o.absarc(d + r, Y - r, r, Math.PI / 2, Math.PI, false); o.lineTo(d, d + r); o.absarc(d + r, d + r, r, Math.PI, Math.PI * 1.5, false); return o; };
      const shape = round(new THREE.Shape(), LANE - 2, 5) as THREE.Shape; shape.holes.push(round(new THREE.Path(), LANE + 2, 1));
      const ring = new THREE.ShapeGeometry(shape, 8).rotateX(Math.PI / 2), dark = solid({ color: "#262d47" }), road = new THREE.Mesh(ring, dark); ring.setIndex([...ring.index!.array].reverse()); ring.setAttribute("normal", new THREE.Float32BufferAttribute(Array.from({ length: ring.getAttribute("position").count * 3 }, (_, i) => (i % 3 === 1 ? 1 : 0)), 3));
      road.position.y = 0.006; this.obj.add(road); this.free.push(() => { ring.dispose(); dark.dispose(); });
    }
    const mesh = new THREE.Mesh(g, m); mesh.receiveShadow = true;
    this.obj.add(mesh); this.free.push(() => { g.dispose(); m.dispose(); });
  }
  dispose(): void { for (const f of this.free) f(); this.lamps.dispose(); }
}

function bench(to: THREE.Object3D, x: number, y: number, a: number): void {
  const g = new THREE.Group(), wood = mat("#7d5233", { rough: 0.7 }), iron = mat("#1d2433", { rough: 0.5, metal: 0.5 });
  for (let i = 0; i < 3; i++) put(g, G.box, wood, 0, 0.42, -0.12 + i * 0.15, [1.5, 0.05, 0.12]);
  for (let i = 0; i < 2; i++) put(g, G.box, wood, 0, 0.62 + i * 0.16, -0.24 - i * 0.03, [1.5, 0.12, 0.05]);
  for (const s of [-1, 1]) { put(g, G.box, iron, s * 0.62, 0.21, 0, [0.06, 0.42, 0.4]); put(g, G.box, iron, s * 0.62, 0.62, -0.26, [0.06, 0.45, 0.05]); }
  g.position.set(x, 0, y); g.rotation.y = a; to.add(g);
}
function hydrant(to: THREE.Object3D, x: number, y: number): void {
  const red = mat("#c23b32", { rough: 0.4 });
  put(to, turned([[0.17, 0], [0.17, 0.06], [0.12, 0.08], [0.12, 0.44], [0.15, 0.46], [0.15, 0.5], [0.1, 0.6], [0.03, 0.66], [0, 0.67]], 14), red, x, 0, y);
  put(to, G.tube, red, x, 0.34, y, [0.06, 0.42, 0.06], [0, 0, Math.PI / 2]);
}

function mailbox(g: THREE.Object3D): void { const c = mat("#c8402f", { rough: 0.3 }); put(g, soft(0.56, 0.86, 0.5, 0.06), c, 0, 0.62, 0); put(g, G.tube, c, 0, 1.05, 0, [0.28, 0.5, 0.25], [Math.PI / 2, 0, 0]); put(g, G.box, mat("#fff3dc", { rough: 0.5 }), 0, 0.82, 0.26, [0.36, 0.2, 0.01]); put(g, G.box, mat("#1a1722"), 0, 1.04, 0.25, [0.34, 0.05, 0.02]); for (const x of [-1, 1]) for (const z of [-1, 1]) put(g, G.box, mat("#1d2433"), x * 0.22, 0.1, z * 0.18, [0.07, 0.2, 0.07]); }
function papers(g: THREE.Object3D, n: number): void { for (let i = 0; i < 3; i++) { const c = ["#e0a92e", "#2f78b8", "#4a9a5e"][(i + n) % 3], x = (i - 1) * 0.56; put(g, soft(0.5, 0.5, 0.42, 0.04), mat(c, { rough: 0.35 }), x, 0.78, 0); put(g, G.box, mat("#bfe2f5", { glow: 0.35, rough: 0.1 }), x, 0.84, 0.215, [0.38, 0.28, 0.01]); put(g, G.box, mat("#fffdf4"), x, 0.82, 0.222, [0.28, 0.2, 0.004]); put(g, G.box, mat("#22202a"), x, 0.87, 0.226, [0.24, 0.05, 0.004]); put(g, G.box, mat("#1d2433", { metal: 0.5 }), x, 0.27, 0, [0.09, 0.54, 0.09]); } put(g, G.box, mat("#1d2433"), 0, 0.03, 0, [1.7, 0.06, 0.4]); }
function flowers(g: THREE.Object3D, n: number): void { put(g, soft(1.5, 0.42, 0.62, 0.06), mat("#8d8794", { rough: 0.85 }), 0, 0.21, 0); put(g, G.box, mat("#2b2422"), 0, 0.425, 0, [1.36, 0.02, 0.48]); for (let i = 0; i < 12; i++) { const x = -0.6 + (i % 6) * 0.24, z = i < 6 ? -0.11 : 0.12; put(g, G.low, mat(["#2f7a4c", "#3f8f57", "#2a6b48"][i % 3], { rough: 0.9 }), x, 0.52 + some(n + i) * 0.08, z, [0.16, 0.15, 0.15]); put(g, G.low, mat(["#ff6f8d", "#ffd05a", "#f4f0ff"][(n + i) % 3], { rough: 0.8 }), x + 0.04, 0.69 + some(n + i) * 0.08, z + 0.03, 0.065); } }
function bags(g: THREE.Object3D, n: number): void { for (let i = 0; i < 4; i++) { const x = (some(n + i) - 0.5) * 0.9, z = (some(n + i * 3) - 0.5) * 0.5; put(g, turned([[0, 0], [0.24, 0.02], [0.28, 0.14], [0.22, 0.32], [0.06, 0.42], [0.09, 0.5], [0, 0.46]], 14), mat(i % 2 ? "#2a2f42" : "#3a4058", { rough: 0.35 }), x, 0, z, 0.9 + some(i) * 0.3); } put(g, G.box, mat("#b98a4e", { rough: 0.9 }), 0.55, 0.18, 0.05, [0.46, 0.36, 0.4], [0, 0.4, 0]); put(g, G.box, mat("#b98a4e", { rough: 0.9 }), 0.62, 0.4, 0.24, [0.4, 0.02, 0.2], [0.6, 0.4, 0]); }
function bike(g: THREE.Object3D, n: number): void { const c = mat(["#3fa7a0", "#d85a43", "#e0a92e"][n % 3], { rough: 0.3 }), k = mat("#1a1822", { rough: 0.8 }), H = Math.PI / 2, bar = (x1: number, y1: number, x2: number, y2: number, m: THREE.Material, r = 0.025) => put(g, G.tube, m, (x1 + x2) / 2, (y1 + y2) / 2, 0, [r, Math.hypot(x2 - x1, y2 - y1), r], [0, 0, Math.atan2(y2 - y1, x2 - x1) - H]);
  for (const x of [-0.5, 0.5]) { put(g, G.thin, k, x, 0.33, 0, [0.32, 0.5, 0.32], [H, 0, 0]); for (let i = 0; i < 4; i++) put(g, G.tube, mat("#c9d0dc", { metal: 0.8 }), x, 0.33, 0, [0.006, 0.62, 0.006], [0, 0, i * 0.785]); }
  bar(-0.5, 0.33, -0.2, 0.75, c); bar(-0.5, 0.33, -0.05, 0.33, c); bar(-0.05, 0.33, -0.22, 0.82, c); bar(-0.05, 0.33, 0.36, 0.75, c); bar(-0.2, 0.72, 0.36, 0.76, c); bar(0.5, 0.33, 0.34, 0.92, c); put(g, soft(0.24, 0.07, 0.16, 0.03), k, -0.23, 0.86, 0); put(g, G.tube, k, 0.33, 0.95, 0, [0.02, 0.46, 0.02], [H, 0, 0]); put(g, G.cup, mat("#b07a45", { rough: 0.95 }), 0.56, 0.82, 0, [0.17, 0.2, 0.17]); g.rotation.z = 0.05; }

/** Behind the windows of the shops there are shelves with things, lamps and somebody who works late. */
function shops(m: THREE.Material): void {
  patch(m, { key: "shops", end: `if (vKind.x < .5 && vWall.y < 2.3) {
    vec2 q = vWall.xy; float s = vKind.y, e = length(fwidth(q)), x = q.x, y = q.y - .35, shelf = floor(y / .55), cell = floor(x / .3), h = rnd(vec2(cell + s, shelf)), fx = abs(fract(x / .3) - .5) * .3, fy = mod(y, .55);
    float thing = step(.25, h) * smoothstep(e, -e, max(fx - .06 - .07 * fract(h * 7.), fy - .16 - .26 * fract(h * 13.))), board = smoothstep(.05 + e, .05, fy), post = smoothstep(.05 + e, .03, abs(fract(x / 1.5) - .5) * 1.5), lamp = smoothstep(.5, 0., length(vec2(fract(x / 1.5) - .25, (y - 1.75) * .8)));
    vec3 g = totalEmissiveRadiance; float k = .16 + .3 * smoothstep(0., 1.8, y) + 1.1 * lamp; vec3 tint = .5 + .5 * cos(6.28 * (fract(h * 5.) + vec3(0., .33, .67)));
    vec3 o = g * k * mix(vec3(1.), tint * .35 + .1, thing * .85) * (1. - .75 * board) * (1. - .9 * post); outgoingLight += o - g; totalEmissiveRadiance = o; }` });
}
