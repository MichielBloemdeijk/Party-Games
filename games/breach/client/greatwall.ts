import * as THREE from "three";
import { software } from "../../../core/client/device.ts";
import { noiseUniform, patch } from "../../../core/client/shade.ts";
import { CELL } from "../cave.ts";
import { stuff } from "./bake.ts";
import type { LampMap } from "./lamplight.ts";
import { many, some, type Look } from "./looks/shapes.ts";
import type { Rubble } from "./rubble.ts";

/** The wall between the clans: a piece for every two blocks. It cracks, light comes through, and then it falls. */
export class GreatWall {
  readonly obj = new THREE.Group();
  private material: THREE.MeshStandardMaterial;
  private meshes: THREE.InstancedMesh[] = [];
  private pieces: { x: number; y: number; across: boolean; n: number }[] = [];
  private crack = { value: 0 }; private light = { value: new THREE.Color("#ffb347") };
  private look: Look | null = null; private tint = new THREE.Color(); private cool = new THREE.Color();
  /** 0..1: how close it is to falling. */
  strain = 0;
  /** 1..0 after the fall: how hot the pieces still are. */
  readonly hot = { value: 0 };
  get heat(): { value: THREE.Color } { return this.light; }

  constructor() {
    this.material = stuff(0.35);
    patch(this.material, { key: "greatwall", uniforms: { noise: noiseUniform, crack: this.crack, crackLight: this.light }, head: "uniform sampler2D noise; uniform float crack; uniform vec3 crackLight; float crackAt;",
      color: `vec3 u_ = abs(vUp); vec2 q = u_.y > .6 ? vAt.xz : u_.x > u_.z ? vAt.zy : vAt.xy; vec4 n = texture2D(noise, q * .12), m = texture2D(noise, q * .31 + n.rg * .12), k = texture2D(noise, q * 1.1);
        diffuseColor.rgb *= (.72 + .42 * n.r) * (.86 + .3 * k.b); diffuseColor.rgb *= 1. - .35 * smoothstep(.75, .0, vAt.y);
        float w = crack * .085, line = abs(m.r - .5), open_ = smoothstep(1.02 - crack * 1.15, .95 - crack * .7, n.g + .12);
        crackAt = smoothstep(w, w * .25, line) * open_ * step(.001, crack); diffuseColor.rgb *= 1. - .8 * smoothstep(w * 2.4 + .015, w, line) * max(open_, .35);`,
      light: "totalEmissiveRadiance += crackLight * crackAt * (1.5 + 4. * crack * crack);" });
  }
  /** Another skin or another mountain. */
  set(look: Look, cells: Uint8Array, w: number, h: number): void {
    if (look !== this.look) {
      for (const m of this.meshes) { m.geometry.dispose(); m.dispose(); m.removeFromParent(); }
      this.look = look; this.tint.set(look.wallLight.color);
      this.meshes = [0, 1, 2, 3].map((n) => { const m = new THREE.InstancedMesh(many((g) => look.wall(g, n)), this.material, 40); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; this.obj.add(m); return m; });
    }
    this.pieces = [];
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
  /** How far it is from here to the wall, and where that is. */
  near(x: number, y: number, out: { x: number; y: number }): number {
    let best = Infinity;
    for (const s of this.pieces) { const px = s.across ? Math.max(s.x - 1, Math.min(s.x + 1, x)) : s.x, py = s.across ? s.y : Math.max(s.y - 1, Math.min(s.y + 1, y)), d = Math.hypot(px - x, py - y); if (d < best) { best = d; out.x = px; out.y = py; } }
    return best;
  }
  update(now: number, strain: number, lamps: LampMap, at: { x: number; y: number }, reach: number): void {
    this.strain = strain; this.crack.value = strain;
    if (!this.pieces.length) return;
    if (strain > 0) this.place(now);
    const L = this.look!.wallLight; this.cool.set("#fff0d0");
    for (const s of this.pieces) {
      if (Math.abs(s.x - at.x) > reach + 6 || Math.abs(s.y - at.y) > reach + 6) continue;
      if (s.n % 2 === 0) { const f = 1 - (L.flicker ?? 0) * (0.5 + 0.5 * Math.sin(now * 9 + s.y * 3 + s.x)); for (const d of [-1.5, 1.5]) lamps.add(s.x + (s.across ? 0 : d), s.y + (s.across ? d : 0), L.r, this.tint, L.power * f); }
      if (strain > 0.05) { const f = strain ** 2 * (1.3 + Math.sin(now * 23 + s.x + s.y * 5) * 0.4); for (const d of [-1.3, 1.3]) lamps.add(s.x + (s.across ? 0 : d), s.y + (s.across ? d : 0), 3 + strain * 4, this.light.value, f); }
    }
  }
  /** It comes down, first where you are. */
  fall(rubble: Rubble, at: { x: number; y: number }): void {
    const c = new THREE.Color(), base = this.look!.cut.sharp < 0.4 ? "#a8dcf2" : this.look!.floor.kind === "moon" ? "#64708c" : "#80859a", rows = software ? 2 : 4;
    let r = 0;
    for (const s of this.pieces) {
      const d = Math.hypot(s.x - at.x, s.y - at.y); if (d > 19) continue;
      for (let row = 0; row < rows; row++) for (const side of [-1, 1]) for (const along of [-0.5, 0.5]) {
        const h = 2.1 / rows, out = side * 0.45, v = side * (1.2 + some(r++) * 3.4) * (0.5 + row * 0.35), w = (some(r++) - 0.5) * 2.4, x = s.across ? along : out, y = s.across ? out : along;
        c.set(base).offsetHSL((some(r++) - 0.5) * 0.03, 0, (some(r++) - 0.5) * 0.12);
        rubble.stand(s.x + x, h * (row + 0.5), s.y + y, s.across ? 0.95 : 0.86, h * 0.96, s.across ? 0.86 : 0.95, c, d * 0.06 + (rows - 1 - row) * 0.09 + some(r++) * 0.12, s.across ? w : v, s.across ? v : w, 3.2);
      }
    }
    this.pieces = []; this.obj.visible = false; this.strain = this.crack.value = 0; this.hot.value = 1;
  }
}
