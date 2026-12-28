import * as THREE from "three";
import { software } from "../../../core/client/device.ts";
import { noiseUniform, patch } from "../../../core/client/shade.ts";
import { CELL } from "../cave.ts";
import { bake, stuff } from "./bake.ts";
import type { LampMap } from "./lamplight.ts";
import { some, trash, type Look } from "./looks/shapes.ts";
import type { Rubble } from "./rubble.ts";

/** A piece of wall out of what `make` adds. Every stone in it knows its own middle and size, so that it can fall by itself. */
function stones(make: (g: THREE.Group) => void): THREE.BufferGeometry {
  const g = new THREE.Group(); make(g);
  const out = bake(g), n = out.attributes.position.count, P = out.attributes.position, middle = new Float32Array(n * 4), half = new Float32Array(n * 3), box = new THREE.Box3(), v = new THREE.Vector3();
  let from = 0, k = 0;
  for (const m of g.children) {
    if (!(m instanceof THREE.Mesh)) continue;
    const to = from + m.geometry.attributes.position.count; box.makeEmpty();
    for (let i = from; i < to; i++) box.expandByPoint(v.fromBufferAttribute(P, i));
    const seed = some(++k * 3.7), c = box.getCenter(new THREE.Vector3()), s = box.getSize(new THREE.Vector3()).multiplyScalar(0.5);
    for (let i = from; i < to; i++) { c.toArray(middle, i * 4); middle[i * 4 + 3] = seed; s.toArray(half, i * 3); }
    from = to;
  }
  out.setAttribute("middle", new THREE.BufferAttribute(middle, 4)); out.setAttribute("halfSize", new THREE.BufferAttribute(half, 3));
  trash(g);
  return out;
}
/** GLSL: where a stone of the wall is so many seconds after the fall, and how it lies. Every stone starts exactly where it stood. */
const FALL = `uniform float fell; uniform vec2 fallAt;
void fallen_(vec4 middle, vec3 half_, vec3 where, out vec3 at, out mat3 turn) {
  vec3 r = fract(sin(vec3(1., 2.3, 3.7) * (middle.w * 91.7 + where.x * 3.13 + where.z * 7.31)) * 4375.85);
  float big = smoothstep(.08, .3, half_.y + half_.z * .3), side = abs(middle.x) < .12 ? sign(r.x - .5) : sign(middle.x), t = max(0., fell - distance(where.xz, fallAt) * .045 - (2.5 - middle.y) * .07 - r.x * .13);
  float quarters = middle.y < .45 ? 0. : half_.x > half_.y * 1.25 ? 2. : 1., low = quarters == 1. ? half_.x : half_.y, up = .5 + r.y * 2.2, g = 15., drop_ = max(0., middle.y - low), tg = (up + sqrt(up * up + 2. * g * drop_)) / g, tt = min(t, tg), tb = max(0., t - tg), u = tt / tg, v = u * .86 + .14 * smoothstep(0., .4, tb);
  float hop = 1.4 + 2. * r.z;
  at = vec3(mix(middle.x, side * (.5 + r.y * mix(2.4, 1.35, big)), v), t < tg ? middle.y + up * tt - .5 * g * tt * tt : low + max(0., hop * tb - .5 * g * tb * tb), mix(middle.z, middle.z + (r.z - .5) * 1.3, v));
  // After a while they sink away, and only a few low ones stay.
  at.y -= smoothstep(1.7 + r.x * 1.6, 4.2 + r.x * 1.6, t) * low * (r.y > .72 ? 1.25 : 2.3);
  float a = -side * (quarters * 1.5708 * v + (r.x - .5) * .3 * u), b = (r.z - .5) * 1.5 * v, c = (r.y - .5) * .24 * u, s = sin(a), o = cos(a), sb = sin(b), cb = cos(b), sc = sin(c), cc = cos(c);
  turn = mat3(cb, 0., -sb, 0., 1., 0., sb, 0., cb) * mat3(o, s, 0., -s, o, 0., 0., 0., 1.) * mat3(1., 0., 0., 0., cc, sc, 0., -sc, cc);
}`;

/** The wall between the clans: a piece for every two blocks. It cracks, light comes through, and then the same stones fall. */
export class GreatWall {
  readonly obj = new THREE.Group();
  private material: THREE.MeshStandardMaterial; private shadow = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  private meshes: THREE.InstancedMesh[] = [];
  private pieces: { x: number; y: number; across: boolean; n: number }[] = [];
  /** What fell. It is still there for a while, but nobody can look for it. */
  private down: { x: number; y: number; across: boolean; n: number; puff: number }[] = [];
  private crack = { value: 0 }; private light = { value: new THREE.Color("#ffb347") }; private flash = { value: 0 };
  private fell = { value: -1 }; private fallAt = { value: new THREE.Vector2() };
  private look: Look | null = null; private tint = new THREE.Color();
  /** 0..1: how close it is to falling. */
  strain = 0;
  /** 1..0 after the fall: how hot the pieces still are. */
  readonly hot = { value: 0 };
  get heat(): { value: THREE.Color } { return this.light; }
  /** A big puff of dust, where a part of the wall just came down. */
  puff: (x: number, y: number, across: boolean) => void = () => {};

  constructor() {
    this.material = stuff(0.35);
    const uniforms = { noise: noiseUniform, crack: this.crack, crackLight: this.light, hot: this.hot, flash: this.flash, fell: this.fell, fallAt: this.fallAt }, attributes = "attribute vec4 middle; attribute vec3 halfSize;";
    const move = "vWas = (instanceMatrix * vec4(transformed, 1.)).xyz; vWasUp = mat3(instanceMatrix) * normal; if (fell > 0.) { vec3 at_f; mat3 turn_f; fallen_(middle, halfSize, instanceMatrix[3].xyz, at_f, turn_f); transformed = turn_f * (transformed - middle.xyz) + at_f; }";
    patch(this.material, { key: "greatwall", uniforms, attributes, head: `uniform sampler2D noise; uniform float crack, hot, flash; uniform vec3 crackLight; varying vec3 vWas, vWasUp; float crackAt; ${FALL}`,
      bend: "if (fell > 0.) { vec3 at_f; mat3 turn_f; fallen_(middle, halfSize, instanceMatrix[3].xyz, at_f, turn_f); objectNormal = turn_f * objectNormal; }", move,
      // The pattern belongs to the stone, so it goes along when that falls.
      color: `vec3 u_ = abs(vWasUp); vec2 q = u_.y > .6 ? vWas.xz : u_.x > u_.z ? vWas.zy : vWas.xy; vec4 n = texture2D(noise, q * .12), m = texture2D(noise, q * .31 + n.rg * .12), k = texture2D(noise, q * 1.1);
        diffuseColor.rgb *= (.72 + .42 * n.r) * (.86 + .3 * k.b); diffuseColor.rgb *= 1. - .35 * smoothstep(.75, .0, vWas.y);
        float w = crack * .062, line = abs(m.r - .5), open_ = smoothstep(1.02 - crack * .8, 1.12 - crack * .72, n.g + .12 + crack * .1);
        crackAt = smoothstep(w, w * .25, line) * open_ * step(.001, crack); diffuseColor.rgb *= 1. - .8 * smoothstep(w * 2.4 + .015, w, line) * max(open_, .35);`,
      light: "totalEmissiveRadiance += mix(crackLight, vec3(1.), flash * .4) * crackAt * (1.3 + 2.2 * crack * crack) * (fell > 0. ? hot : 1.) * (1. + flash * .9);" });
    patch(this.shadow, { key: "greatwall-shadow", uniforms, attributes, head: `varying vec3 vWas, vWasUp; ${FALL}`, move: move.replace(" vWasUp = mat3(instanceMatrix) * normal;", " vWasUp = vec3(0., 1., 0.);") });
  }
  /** Another skin or another mountain. */
  set(look: Look, cells: Uint8Array, w: number, h: number): void {
    if (look !== this.look) {
      for (const m of this.meshes) { m.geometry.dispose(); m.dispose(); m.removeFromParent(); }
      this.look = look; this.tint.set(look.wallLight.color);
      this.meshes = [0, 1, 2, 3].map((n) => { const m = new THREE.InstancedMesh(stones((g) => look.wall(g, n)), this.material, 40); if (!software) m.customDepthMaterial = this.shadow; m.castShadow = m.receiveShadow = true; m.frustumCulled = false; this.obj.add(m); return m; });
    }
    this.pieces = []; this.down = []; this.fell.value = -1; this.hot.value = this.flash.value = 0;
    const is = (x: number, y: number) => cells[y * w + x] === CELL.WALL, X = w / 2, Y = h / 2;
    for (let y = 0; y < h; y += 2) if (is(X - 1, y) || is(X - 1, Math.min(h - 1, y + 1))) this.pieces.push({ x: X, y: y + 1, across: false, n: (y / 2) % 4 });
    for (let x = 0; x < w; x += 2) if (Math.abs(x + 1 - X) > 1.5 && (is(x, Math.floor(Y) - 1) || is(Math.min(w - 1, x + 1), Math.floor(Y) - 1))) this.pieces.push({ x: x + 1, y: Y, across: true, n: (x / 2) % 4 });
    this.obj.visible = this.pieces.length > 0;
    this.place(0);
  }
  private m = new THREE.Matrix4(); private q = new THREE.Quaternion(); private e = new THREE.Euler(); private p = new THREE.Vector3(); private one = new THREE.Vector3(1, 1, 1);
  private place(now: number): void {
    const used = [0, 0, 0, 0], much = this.strain ** 2 * 0.05;
    for (const s of this.pieces) {
      const k = s.x * 3.1 + s.y * 1.7, j = Math.sin(now * 47 + k) * much, l = Math.cos(now * 39 + k * 2) * much;
      this.meshes[s.n].setMatrixAt(used[s.n]++, this.m.compose(this.p.set(s.x + j, 0, s.y + l), this.q.setFromEuler(this.e.set(l * 0.4, s.across ? Math.PI / 2 : 0, j * 0.4)), this.one));
    }
    this.meshes.forEach((m, n) => { m.count = used[n]; m.instanceMatrix.needsUpdate = true; });
  }
  get standing(): boolean { return this.pieces.length > 0; }
  /** How far it is from here to the wall, and where that is. `ok` says which places count as closer. */
  near(x: number, y: number, out: { x: number; y: number }, ok?: (s: { x: number; y: number; across: boolean }) => boolean): number {
    let best = Infinity, far = Infinity;
    for (const s of this.pieces) { const px = s.across ? Math.max(s.x - 1, Math.min(s.x + 1, x)) : s.x, py = s.across ? s.y : Math.max(s.y - 1, Math.min(s.y + 1, y)), d = Math.hypot(px - x, py - y), like = d + (ok && !ok(s) ? 7 : 0); if (like < best) { best = like; far = d; out.x = px; out.y = py; } }
    return far;
  }
  update(now: number, dt: number, strain: number, lamps: LampMap, at: { x: number; y: number }, reach: number): void {
    const close = (s: { x: number; y: number }) => Math.abs(s.x - at.x) < reach + 6 && Math.abs(s.y - at.y) < reach + 6;
    if (this.down.length) {
      const t = this.fell.value += dt; this.hot.value = Math.max(0, 1 - t / 2.4) ** 1.4; this.flash.value = Math.max(0, 1 - t / 0.13);
      if (t > 9) { this.down = []; this.obj.visible = false; this.fell.value = -1; return; }
      for (const s of this.down) {
        if (s.puff < t) { s.puff = Infinity; if (close(s)) this.puff(s.x, s.y, s.across); }
        if (this.hot.value > 0 && close(s)) lamps.add(s.x, s.y, 5.5, this.light.value, this.hot.value * 0.9 + this.flash.value * 0.5);
      }
      return;
    }
    this.strain = strain; this.crack.value = strain;
    if (!this.pieces.length) return;
    if (strain > 0) this.place(now);
    const L = this.look!.wallLight;
    for (const s of this.pieces) {
      if (!close(s)) continue;
      if (s.n % 2 === 0) { const f = 1 - (L.flicker ?? 0) * (0.5 + 0.5 * Math.sin(now * 9 + s.y * 3 + s.x)); for (const d of [-1.5, 1.5]) lamps.add(s.x + (s.across ? 0 : d), s.y + (s.across ? d : 0), L.r, this.tint, L.power * f); }
      if (strain > 0.05) { const f = strain ** 2 * (1.3 + Math.sin(now * 23 + s.x + s.y * 5) * 0.4); for (const d of [-1.3, 1.3]) lamps.add(s.x + (s.across ? 0 : d), s.y + (s.across ? d : 0), 3 + strain * 4, this.light.value, f); }
    }
  }
  /** It comes down, first where you look. */
  fall(rubble: Rubble, at: { x: number; y: number }): void {
    if (software) {
      const c = new THREE.Color("#80859a");
      let r = 0;
      for (const s of this.pieces) if (Math.hypot(s.x - at.x, s.y - at.y) < 12) for (const side of [-0.5, 0.5]) rubble.stand(s.x + (s.across ? 0 : side), 1, s.y + (s.across ? side : 0), 0.9, 0.9, 0.9, c, some(r++) * 0.3, s.across ? 0 : side * 4, s.across ? side * 4 : 0, 2);
      this.obj.visible = false; this.pieces = []; return;
    }
    this.fallAt.value.set(at.x, at.y); this.fell.value = 0.0001; this.crack.value = 1; this.hot.value = this.flash.value = 1;
    this.down = this.pieces.map((s) => ({ ...s, puff: 0.16 + Math.hypot(s.x - at.x, s.y - at.y) * 0.05 }));
    this.pieces = []; this.strain = 0;
  }
}
