import * as THREE from "three";
import { software } from "../../../../core/client/device.ts";
import { dice } from "../../../../core/client/nature.ts";
import { clock, noiseUniform, patch } from "../../../../core/client/shade.ts";
import { MIRROR, SKY } from "./dawnwet.ts";
import { lamplit, type V3 } from "./kit.ts";

// What makes the airport more than boxes, all for graphics on Max only: round planes that mirror the sunrise, the glass of the terminal, concrete and
// grass, mountains and a town behind them, and birds. Each of these is one draw call, however many there are of it.

// ---------------------------------------------------------------- planes

/** 0 and 1 are shiny paint (1 is the body, with windows and stripes), 2 is matte, 3 gives light itself, 4 is the fan of an engine, 5 the underside of a bridge. Of the jumbo: 6 is the body, 7 the belly between its wings, 8 a wing. */
type Kind = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;
/** Round shapes with smooth sides, all in one mesh. */
export class Fleet {
  private at: number[] = []; private up: number[] = []; private col: number[] = []; private trim: number[] = []; private on: number[] = []; private index: number[] = [];
  private m = new THREE.Matrix4(); private n = new THREE.Matrix3(); private c = new THREE.Color(); private t = new THREE.Color(); private v = new THREE.Vector3();
  /** Where the next shapes go: the same as `put` of a kit. */
  put(x: number, y: number, z: number, turn = 0, size = 1): void { this.m.makeRotationY(-turn).scale(this.v.set(size, size, size)).setPosition(x, y, z); this.n.getNormalMatrix(this.m); }
  private point(p: V3, normal: V3, color: string, kind: Kind, trim = color, lx = 0, lh = 0): number {
    this.v.set(...p).applyMatrix4(this.m); this.at.push(this.v.x, this.v.y, this.v.z); this.v.set(...normal).applyMatrix3(this.n).normalize(); this.up.push(this.v.x, this.v.y, this.v.z);
    this.c.set(color); this.col.push(this.c.r, this.c.g, this.c.b); this.t.set(trim); this.trim.push(this.t.r, this.t.g, this.t.b); this.on.push(lx, lh, kind); return this.at.length / 3 - 1;
  }
  /** Round around a line along x: [x, height of the middle, radius], from the front to the back. */
  lathe(line: readonly (readonly [number, number, number])[], z: number, sides: number, color: string, kind: Kind = 0, trim = color, flat = 1): void {
    const first = this.at.length / 3, S = sides + 1;
    line.forEach(([x, y, r], i) => {
      const a = line[Math.max(0, i - 1)], b = line[Math.min(line.length - 1, i + 1)], dx = a[0] - b[0] || 1e-4, slope = (a[2] - b[2]) / dx;
      for (let j = 0; j <= sides; j++) { const g = (j / sides) * Math.PI * 2, c = Math.cos(g), s = Math.sin(g); this.point([x, y + c * r * flat, z + s * r], [-slope, c / flat, s], color, kind, trim, x, c); }
    });
    for (let i = 0; i + 1 < line.length; i++) for (let j = 0; j < sides; j++) { const a = first + i * S + j, b = a + S; this.index.push(a, b, b + 1, a, b + 1, a + 1); }
  }
  /** A flat piece with some thickness. Its corners go round; the order does not matter. */
  slab(p: readonly [V3, V3, V3, V3], thick: number, color: string, kind: Kind = 0): void { // For a wing, `on` is where along the plane and how far out.
    const [a, b, , d] = p, u = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), n = u.cross(new THREE.Vector3(d[0] - a[0], d[1] - a[1], d[2] - a[2])).normalize(), h = thick / 2;
    const f = p.map((w): V3 => [w[0] + n.x * h, w[1] + n.y * h, w[2] + n.z * h]), g = p.map((w): V3 => [w[0] - n.x * h, w[1] - n.y * h, w[2] - n.z * h]);
    const face = (q: V3[], normal: V3) => { const i = q.map((w) => this.point(w, normal, color, kind, color, w[0], w[2])); this.index.push(i[0], i[1], i[2], i[0], i[2], i[3]); };
    face(f, [n.x, n.y, n.z]); face([g[1], g[0], g[3], g[2]], [-n.x, -n.y, -n.z]);
    for (let i = 0; i < 4; i++) { const j = (i + 1) % 4, e = new THREE.Vector3(p[j][0] - p[i][0], p[j][1] - p[i][1], p[j][2] - p[i][2]).cross(n).normalize(); face([g[i], g[j], f[j], f[i]], [e.x, e.y, e.z]); }
  }
  /** The underside of something flat over the road, in metres of the world: girders, lamps, and the light that the wet road throws up. */
  under(a: V3, b: V3, c: V3, d: V3, along = Math.hypot(b[0] - a[0], b[2] - a[2]), wide = Math.hypot(d[0] - a[0], d[2] - a[2]), start = 0): void {
    this.m.identity(); this.n.identity(); const i = ([[a, start, 0], [b, start + along, 0], [c, start + along, wide], [d, start, wide]] as const).map(([p, u, v]) => this.point(p, [0, -1, 0], "#5d6488", 5, "#5d6488", u, v - wide / 2)); this.index.push(i[0], i[1], i[2], i[0], i[2], i[3]);
  }
  /** An engine, looking along x: a lip of bare metal, a dark mouth with a fan, and a pipe at the back. */
  private engine(x: number, y: number, z: number, color: string): void {
    this.lathe([[x + 1.5, y, 0.16], [x + 2.05, y, 0.02]], z, 12, "#e8e9f0", 0);
    const mid = this.point([x + 1.46, y, z], [1, 0, 0], "#aeb6cc", 4), first = mid + 1; for (let i = 0; i <= 12; i++) { const a = (i / 12) * 6.2832; this.point([x + 1.46, y + Math.cos(a) * 0.98, z + Math.sin(a) * 0.98], [1, 0, 0], "#aeb6cc", 4, "#aeb6cc", Math.cos(a), Math.sin(a)); if (i) this.index.push(mid, first + i - 1, first + i); }
    this.lathe([[x + 2, y, 0.98], [x + 1.45, y, 0.96]], z, 14, "#383d55", 2);
    this.lathe([[x + 2, y, 0.98], [x + 2.22, y, 1.1], [x + 2.02, y, 1.27]], z, 14, "#e4e6f0");
    this.lathe([[x + 2.02, y, 1.27], [x + 1, y, 1.36], [x - 0.6, y, 1.2], [x - 1.5, y, 0.95]], z, 14, color);
    this.lathe([[x - 1.5, y, 0.95], [x - 1.5, y, 0.66], [x - 2.5, y, 0.42], [x - 2.5, y, 0]], z, 12, "#9a9fb4");
  }
  /** A chubby plane of 36 m that looks along x: the same shape as the plane of boxes that Low still has. */
  plane(o: { body?: string; tail: string; engines?: boolean; wheels?: boolean; size?: number; span?: number; tall?: number }): void {
    const big = (o.size ?? 1) > 2, R = 2.7, Y = 4.4 + (o.tall ?? 0), body = o.body ?? "#f4f1ea", tail = o.tail, A = o.span ?? 17, B = o.span ? 1 : 1.5;
    const line: [number, number, number][] = [];
    for (const t of [0, 0.004, 0.014, 0.03, 0.055, 0.085, 0.12, 0.16, 0.24, 0.34, 0.44, 0.54, 0.62, 0.68, 0.74, 0.8, 0.86, 0.92, 0.97, 1]) {
      const r = t < 0.16 ? R * Math.sqrt(Math.max(0, 1 - (1 - t / 0.16) ** 2)) : t > 0.62 ? R * (1 - 0.88 * ((t - 0.62) / 0.38) ** 1.4) : R, lift = t > 0.62 ? ((t - 0.62) / 0.38) ** 2 * 1.7 : 0;
      line.push([18 - t * 36, Y + lift, r]);
    }
    line.push([-18.3, Y + 1.72, 0]); this.lathe(line, 0, big ? 40 : 24, body, big ? 6 : 1, tail);
    // A round belly where the wings meet.
    this.lathe([[7, Y - 1.3, 0], [5.6, Y - 1.5, 1.3], [2.5, Y - 1.6, 1.7], [-2.5, Y - 1.6, 1.7], [-6, Y - 1.4, 1.2], [-8, Y - 1.1, 0]], 0, big ? 24 : 14, "#c4c8da", big ? 7 : 0, tail, 0.85);
    for (const e of [-1, 1]) {
      this.slab([[4.6, Y - 1, e * 2], [-4.6, Y - 1, e * 2], [-7, Y + B, e * A], [-4.4, Y + B, e * A]], 0.42, "#d3d7e6", big ? 8 : 0);
      this.slab([[-4.4, Y + B, e * A], [-7, Y + B, e * A], [-7.6, Y + B + 2.3, e * (A + 0.7)], [-6.2, Y + B + 2.3, e * (A + 0.7)]], 0.2, tail);
      this.slab([[-13.4, Y + 1.9, e * 0.6], [-17.4, Y + 1.9, e * 0.4], [-18.8, Y + 2.7, e * 6.6], [-16.8, Y + 2.7, e * 6.6]], 0.26, tail);
      if (o.engines !== false) for (const [x, z] of (o.size ?? 1) > 2 ? [[2.4, 5.4], [-1.4, 10]] : [[1.8, 6.2]]) {
        const y = Y - 1.9 + z * 0.13; this.engine(x, y, e * z, tail); this.slab([[x + 0.6, y + 1.2, e * z], [x - 1.6, y + 1, e * z], [x - 2.4, y + 2.1, e * z], [x - 0.6, y + 2.2, e * z]], 0.22, "#c4c8da");
      }
      if (o.wheels !== false && big) for (const [x, z] of [[-3.4, 1.5], [-4.6, 3.2]] as const) {
        // Two legs on each side with six wheels, a strut, and the doors that they came out of.
        this.slab([[x + 0.2, Y - 1.6, e * z], [x - 0.2, Y - 1.6, e * z], [x - 0.2, 0.7, e * z], [x + 0.2, 0.7, e * z]], 0.4, "#aab0c4"); this.slab([[x + 0.1, 0.9, e * z], [x - 0.1, 0.9, e * z], [x - 1.9, Y - 1.7, e * z], [x - 1.6, Y - 1.7, e * z]], 0.16, "#ffd23d");
        this.slab([[x + 0.9, Y - 1.8, e * (z + 0.75)], [x - 0.9, Y - 1.8, e * (z + 0.75)], [x - 0.7, Y - 2.9, e * (z + 0.95)], [x + 0.7, Y - 2.9, e * (z + 0.95)]], 0.08, "#8088a6"); this.slab([[x + 1.1, 0.62, e * z - 0.1], [x + 1.1, 0.62, e * z + 0.1], [x - 1.1, 0.62, e * z + 0.1], [x - 1.1, 0.62, e * z - 0.1]], 0.2, "#aab0c4");
        for (const a of [-1, 0, 1]) for (const f of [-0.38, 0.38]) this.wheel(x + a, 0.48, e * z + f, 0.48);
      } else if (o.wheels !== false) { this.lathe([[-2.45, 2.6, 0.2], [-2.75, 2.6, 0.2]], e * 2, 6, "#9a9fb4"); this.slab([[-2.4, Y - 2, e * 1.9], [-2.8, Y - 2, e * 1.9], [-2.8, 1, e * 2.2], [-2.4, 1, e * 2.2]], 0.3, "#9a9fb4"); for (const x of [-1.9, -3.3]) this.wheel(x, 0.65, e * 2.2, 0.65); }
    }
    this.slab([[-11.6, Y + 2, 0], [-18.4, Y + 1.9, 0], [-19.8, Y + 9.7, 0], [-16.6, Y + 9.7, 0]], 0.36, tail);
    this.slab([[-14.6, Y + 6, 0], [-18.7, Y + 6, 0], [-19.1, Y + 8, 0], [-15.8, Y + 8, 0]], 0.42, "#ffd23d");
    // The lamps at the ends of the wings and on the fin.
    for (const [x, y, z, c] of [[-5.6, Y + B, A + 0.1, "#7dffa0"], [-5.6, Y + B, -A - 0.1, "#ff5060"], [-18.2, Y + 9.85, 0, "#ff5060"]] as const) this.lathe([[x + 0.3, y, 0], [x, y, 0.22], [x - 0.3, y, 0]], z, 6, c, 3);
    if (big) { for (const [x, h] of [[10.6, Y - 2.72], [7.4, Y - 2.74], [-9.4, Y - 2.62]] as const) this.lathe([[x + 0.2, h, 0], [x, h, 0.17], [x - 0.2, h, 0]], 0, 8, "#ff4030", 3); this.slab([[13.5, 0.55, 0.62], [12.3, 0.55, 0.62], [12.3, 0.55, -0.62], [13.5, 0.55, -0.62]], 0.12, "#ffd23d"); this.lathe([[13.05, 1.7, 0.3], [13, 1.7, 0.3], [12.95, 1.7, 0]], 0, 10, "#fff1c8", 3); }
    if (o.wheels !== false) { this.slab([[12.6, Y - 2, 0], [12.2, Y - 2, 0], [12.2, 0.9, 0], [12.6, 0.9, 0]], 0.3, "#9a9fb4"); for (const e of [-0.45, 0.45]) this.wheel(12.4, 0.55, e, 0.55); }
  }
  /** A round tyre with a bright hub, its axle across. */
  private wheel(x: number, y: number, z: number, r: number): void {
    const N = 10, ring = (rad: number, off: number, color: string) => Array.from({ length: N }, (_, i) => { const a = (i / N) * 6.2832; return this.point([x + Math.cos(a) * rad, y + Math.sin(a) * rad, z + off], off > 0.3 || off < -0.3 ? [0, 0, Math.sign(off)] : [Math.cos(a), Math.sin(a), Math.sign(off) * 0.4], color, 2); });
    const a = ring(r, -0.25, "#23232f"), b = ring(r, 0.25, "#23232f");
    for (let i = 0; i < N; i++) { const j = (i + 1) % N; this.index.push(a[i], a[j], b[j], a[i], b[j], b[i]); }
    for (const e of [-1, 1]) { const rim = ring(r * 0.98, e * 0.31, "#2d2e3e"), mid = this.point([x, y, z + e * 0.34], [0, 0, e], "#c9ccda", 0); for (let i = 0; i < N; i++) { const j = (i + 1) % N; if (e > 0) this.index.push(mid, rim[i], rim[j]); else this.index.push(mid, rim[j], rim[i]); } }
  }
  mesh(shadow = true): THREE.Mesh {
    const g = new THREE.BufferGeometry(), f = (a: number[]) => new THREE.Float32BufferAttribute(a, 3);
    g.setAttribute("position", f(this.at)); g.setAttribute("normal", f(this.up)); g.setAttribute("color", f(this.col)); g.setAttribute("trim", f(this.trim)); g.setAttribute("on", f(this.on)); g.setIndex(this.index); g.computeBoundingSphere();
    const m = new THREE.Mesh(g, paintwork()); m.castShadow = shadow; m.receiveShadow = shadow; m.matrixAutoUpdate = false; return m;
  }
}
let coat: THREE.Material | undefined;
/** Glossy paint of a plane. Windows, stripes and the belly are painted here, so they stay sharp on a round body. */
const paintwork = (): THREE.Material => (coat ??= patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, side: THREE.DoubleSide }), {
  key: "airpaint", uniforms: { noise: noiseUniform, time: clock }, attributes: "attribute vec3 trim; attribute vec3 on;", head: `varying vec3 vTrim, vOn, vAt; uniform sampler2D noise; uniform float time; float gloss; vec3 own; ${SKY}
    float box2(vec2 p, vec2 b, float r) { return length(max(abs(p) - b, 0.)) - r; } float rnd1(float a) { return fract(sin(a * 91.7) * 4375.5); }`, vertex: "vTrim = trim; vOn = on; vAt = (modelMatrix * vec4(transformed, 1.)).xyz;",
  color: `int kind = int(vOn.z + .5); gloss = kind < 2 || kind > 5 ? 1. : 0.; own = vec3(0.); vec3 c = diffuseColor.rgb;
    float x = vOn.x, h = vOn.y, fx = fwidth(x) + 1e-4, fh = fwidth(h) + 1e-4;
    if (kind == 3) own = c * 2.2;
    else if (kind == 1) {
      c = mix(c, vec3(.42, .45, .57), smoothstep(-.42 + fh, -.42 - fh, h));
      c = mix(c, vTrim, smoothstep(-.3 - fh, -.3 + fh, h) * smoothstep(-.04 + fh, -.04 - fh, h));
      c = mix(c, vec3(.96, .6, .1), smoothstep(-.4 - fh, -.4 + fh, h) * smoothstep(-.33 + fh, -.33 - fh, h));
      c = mix(c, vTrim, smoothstep(-12.6 + fx, -12.6 - fx, x + h * 2.6));
      vec2 w = vec2(fract(x / 1.25) - .5, (h - .3) * 2.7 / 1.25); float d = length(max(abs(w) - vec2(.08, .14), 0.)) - .17, win = smoothstep(fx * .8, -fx * .8, d) * step(-10.4, x) * step(x, 11.6) * (1. - smoothstep(.5, 1.6, fx));
      float lit = step(.45, rnd1(floor(x / 1.25)));
      c = mix(c, mix(vec3(.02, .04, .1), vec3(.9, .55, .2), lit), win); own += vec3(1., .62, .25) * win * lit * .7;
      float cock = smoothstep(13.6 - fx, 13.6 + fx, x) * smoothstep(16.1 + fx, 16.1 - fx, x) * smoothstep(.3 - fh, .3 + fh, h) * smoothstep(.74 + fh, .74 - fh, h);
      c = mix(c, vec3(.015, .025, .07), cock); gloss += cock * 1.5;
      float door = max(smoothstep(.09 + fx, .09 - fx, abs(abs(x - 12.4) - .65)), smoothstep(.09 + fx, .09 - fx, abs(abs(x + 11.6) - .65))) * step(-.28, h) * step(h, .55);
      c *= 1. - .35 * door * (1. - smoothstep(.2, .8, fx));
    } else if (kind == 6 || kind == 7) {
      // The jumbo, in metres round its body: a above the middle, two rows of windows, and a belly that you drive below.
      float a = asin(clamp(h, -1., 1.)) * 2.7, fa = fwidth(a) + 1e-4, e = max(fx, fa), near = 1. - smoothstep(.05, .22, e); bool body = kind == 6;
      float belly = body ? smoothstep(-1.5 + fa, -1.5 - fa, a) : 1.;
      if (body) {
        float wave = -.75 + .28 * sin(x * .22 + 1.); c = mix(c, vec3(.95, .42, .1), smoothstep(wave + .34 + fa, wave + .34 - fa, a) * (1. - belly)); c = mix(c, vTrim, smoothstep(wave + .2 + fa, wave + .2 - fa, a) * (1. - belly));
        c = mix(c, vTrim, smoothstep(-11.4 + fx, -11.4 - fx, x + a * .9)); c = mix(c, vec3(.95, .42, .1), smoothstep(.22 + fx, .22 - fx, abs(x + a * .9 + 11.)));
        for (int i = 0; i < 2; i++) { float at = i == 0 ? .42 : 1.62, from = i == 0 ? -9.8 : 4.4; vec2 w = vec2((fract(x / .62) - .5) * .62, a - at); float win = smoothstep(e * .7, -e * .7, box2(w, vec2(.05, .1), .1)) * step(from, x) * step(x, 12.6), lit = step(.3, rnd1(floor(x / .62) + float(i) * 31.)); win = mix(win, .3 * step(from, x) * step(x, 12.6) * smoothstep(.22, .1, abs(w.y)), smoothstep(.2, .6, e));
          c = mix(c, mix(vec3(.03, .05, .12), vec3(1., .6, .22), lit), win); own += vec3(1., .6, .24) * win * lit * 1.15; }
        float cock = smoothstep(14.4 - fx, 14.4 + fx, x) * smoothstep(16.6 + fx, 16.6 - fx, x) * smoothstep(1.15 - fa, 1.15 + fa, a) * smoothstep(2.1 + fa, 2.1 - fa, a); c = mix(c, vec3(.02, .03, .09), cock); gloss += cock * 1.5;
        float door = min(abs(x - 13.), min(abs(x - 1.4), abs(x + 10.6))), rim = smoothstep(.03 + e, .03 - e, abs(box2(vec2(door, a - .35), vec2(.28, .55), .08))); c *= 1. - .5 * rim * near;
      }
      // The belly: plates of metal in slightly other tones, seams with rivets, hatches, and a stripe of lamps on both sides of the keel.
      float side = a + 4.24, tone = rnd1(floor(x / 1.5) * 7. + floor(side / .85) * 3.1); vec3 metal = mix(vec3(.17, .22, .42), vec3(.4, .46, .68), tone);
      metal = mix(metal, vTrim * .75, smoothstep(.34 + fa, .34 - fa, side)); metal = mix(metal, vec3(.85, .36, .1), smoothstep(.07 + fa, .07 - fa, abs(side - .42)));
      vec2 seam = abs(fract(vec2(x / 1.5, side / .85)) - .5) * vec2(1.5, .85); float line = max(smoothstep(.73 - e, .74, seam.x), smoothstep(.405 - e, .415, seam.y)); metal *= 1. - .55 * line * near;
      float rivet = smoothstep(.028 + e, .02, length(vec2(seam.x - .68, (fract(side / .17) - .5) * .17))); metal *= 1. + .5 * rivet * (1. - smoothstep(.02, .06, e));
      float hatch = box2(vec2(abs(x - 3.) - 6.1, side - .95), vec2(.42, .3), .06); metal = mix(metal, vec3(.86, .87, .9), smoothstep(.09 + e, .09 - e, abs(hatch - .04)) * near); metal = mix(metal, vec3(.95, .72, .12), smoothstep(e, -e, hatch) * step(.5, fract((x + side) * 2.6)) * near);
      float bulb = length(vec2((fract(x / 1.5 + .5) - .5) * 1.5, side - .68)); metal = mix(metal, vec3(1., .86, .6), smoothstep(.13 + e, .13 - e, bulb)); vec3 shine = vec3(1.9, 1.35, .75) * smoothstep(.13 + e, .13 - e, bulb) + vec3(.7, .4, .16) * exp(-bulb * bulb * 5.);
      if (body) { float bay = box2(vec2(x - 9.6, side), vec2(.75, .5), .05), in_ = smoothstep(e, -e, bay); metal = mix(metal, vec3(.95, .6, .28), in_); shine += vec3(1.2, .72, .3) * in_ * (.7 + .5 * step(.5, fract(x * 1.6))) + vec3(.5, .28, .1) * exp(-max(bay, 0.) * 3.); }
      c = mix(c, metal, belly); own += shine * belly; gloss = mix(gloss, .7, belly);
    } else if (kind == 8) {
      // A wing: x is along the plane, h how far out. Plates, flaps that are out, and a broad band at its end.
      float z = abs(h), fz = fwidth(z) + 1e-4, u = z / 25., front = mix(4.6, -4.4, u), back = mix(-4.6, -7., u), v = (x - back) / max(front - back, .1), fv = fwidth(v) + 1e-4, near = 1. - smoothstep(.06, .3, fz);
      float tone = rnd1(floor(z / 1.9) * 3. + floor(v * 4.) * 7.7); c = mix(vec3(.4, .42, .56), vec3(.55, .56, .68), tone); c = mix(c, vec3(.72, .74, .82), smoothstep(.27 + fv, .27 - fv, v));
      c *= 1. - .5 * near * max(smoothstep(.92 - fz, .94, abs(fract(z / 1.9) - .5) * 1.9), max(smoothstep(.012 + fv, .008, abs(v - .27)), smoothstep(.012 + fv, .008, abs(fract(v * 4.) - .5) * -.25 + .125)));
      c = mix(c, vec3(.08, .5, .46), smoothstep(20.4 - fz, 20.4 + fz, z)); c = mix(c, vec3(.95, .42, .1), smoothstep(.4 + fz, .4 - fz, abs(z - 19.8))); c = mix(c, vec3(.95, .96, 1.), smoothstep(.92 - fv, .92 + fv, v));
      float bulb = length(vec2((fract(z / 2.6) - .5) * 2.6, (v - .33) * (front - back))); own += vec3(1.7, 1.15, .6) * smoothstep(.09 + fz, .07, bulb) + vec3(.45, .25, .1) * exp(-bulb * bulb * 9.);
    } else if (kind == 4) {
      // The fan turns, with a white curl on its nose that says so.
      float r = length(vOn.xy), a = atan(h, x) + time * 4.5, blade = fract(a / 6.2832 * 16. + r * 1.1); vec3 metal = mix(vec3(.05, .06, .13), vec3(.62, .66, .82), smoothstep(0., .8, blade)) * (.45 + .7 * smoothstep(1., .5, r)); metal += vec3(.55, .28, .1) * smoothstep(.75, 1., blade) * r;
      c = mix(metal, mix(vec3(.05, .06, .12), vec3(.95), smoothstep(.0, .06, .22 - abs(fract((a + r * 14.) / 6.2832) - .5))), smoothstep(.3, .28, r)); own = c * .25 + vec3(1., .5, .16) * smoothstep(.9, 1., r) * .8;
    } else if (kind == 5) {
      // The underside of a bridge: girders both ways, a bay between them, and a lamp in every other bay.
      vec2 q = vec2(x, h), cell = vec2(4., 3.6), i = floor(q / cell), p = (fract(q / cell) - .5) * cell; float e = max(fx, fh);
      c = mix(vec3(.13, .15, .27), vec3(.2, .2, .34), rnd1(i.x * 3. + i.y * 11.)); vec2 g = cell * .5 - abs(p); c *= .55 + .45 * smoothstep(.3, 1.3, min(g.x, g.y));
      c = mix(c, vec3(.42, .36, .46), smoothstep(.34 + e, .34 - e, g.x)); c = mix(c, vec3(.78, .34, .16), smoothstep(.3 + e, .3 - e, g.y)); c *= 1. - .4 * smoothstep(.05 + e, .03, abs(g.y - .3));
      float on_ = step(.5, fract((i.x + i.y) * .5 + .1)), d = box2(p, vec2(.7, .1), .06); own = on_ * (vec3(2.1, 1.5, .8) * smoothstep(e, -e, d) + vec3(.55, .3, .12) * exp(-max(d, 0.) * 1.7));
    }
    // What the wet runway throws back at everything above it: gold that moves.
    diffuseColor.rgb = c;`,
  end: `{ vec3 wn = inverseTransformDirection(normal, viewMatrix), wv = inverseTransformDirection(normalize(vViewPosition), viewMatrix), r = reflect(-wv, wn); r.y = abs(r.y) * sign(r.y + .12);
    float fres = .07 + .6 * pow(1. - saturate(dot(wn, wv)), 3.); vec3 sk = skyAt(r); outgoingLight = mix(outgoingLight, sk, saturate(fres * gloss)) + vec3(1., .7, .4) * pow(max(dot(r, SUN), 0.), 60.) * 1.6 * gloss;
    outgoingLight += vec3(1., .5, .28) * pow(1. - saturate(dot(wn, wv)), 2.5) * saturate(dot(wn, SUN) + .35) * .55 * gloss + own;
    float down = saturate(-wn.y + .1); if (down > 0. && (vOn.z > 3.5 || vOn.z < .5)) { vec2 q = vAt.xz * .07 + vAt.y * .03; float a = texture2D(noise, q + time * vec2(.011, .006)).g, b = texture2D(noise, q * 1.27 - time * vec2(.008, .01)).g, net = smoothstep(.2, .0, abs(a - b)); outgoingLight += (diffuseColor.rgb * .8 + .06) * vec3(1.3, .6, .24) * down * down * (.14 + .85 * net * net); } }`,
}));

// ---------------------------------------------------------------- glass

/** Walls of glass: warm light and people who wait behind it, and the sunrise on it. */
export class Glass {
  private at: number[] = []; private up: number[] = []; private on: number[] = []; private index: number[] = [];
  /** Left low, right low, right high, left high, as you look at it from outside. */
  quad(a: V3, b: V3, c: V3, d: V3): void {
    const n = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).cross(new THREE.Vector3(d[0] - a[0], d[1] - a[1], d[2] - a[2])).normalize(), i = this.at.length / 3, w = Math.hypot(b[0] - a[0], b[2] - a[2]), seed = Math.abs(a[0] * 7.3 + a[2] * 3.1) % 97;
    for (const [p, u] of [[a, 0], [b, w], [c, w], [d, 0]] as const) { this.at.push(...p); this.up.push(n.x, n.y, n.z); this.on.push(u, p[1] - a[1], seed); }
    this.index.push(i, i + 1, i + 2, i, i + 2, i + 3);
  }
  mesh(): THREE.Mesh {
    const g = new THREE.BufferGeometry(), f = (a: number[]) => new THREE.Float32BufferAttribute(a, 3); g.setAttribute("position", f(this.at)); g.setAttribute("normal", f(this.up)); g.setAttribute("on", f(this.on)); g.setIndex(this.index); g.computeBoundingSphere();
    const mat = new THREE.ShaderMaterial({ uniforms: { time: clock }, vertexShader: "attribute vec3 on; varying vec3 o, p, n; void main() { o = on; p = (modelMatrix * vec4(position, 1.)).xyz; n = normal; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }",
      fragmentShader: `varying vec3 o, p, n; uniform float time; ${SKY}
      float rnd(vec2 q) { return fract(sin(dot(q, vec2(91.7, 37.3))) * 4375.5); }
      void main() {
        vec3 v = normalize(cameraPosition - p), r = reflect(-v, normalize(n)); float fx = fwidth(o.x) + 1e-3, fy = fwidth(o.y) + 1e-3, soft = smoothstep(.1, .9, fx);
        // Inside: a warm hall with a floor, lamps under the ceiling, and people.
        vec3 c = mix(vec3(.42, .17, .09), vec3(1.05, .66, .3), smoothstep(0., 3.6, o.y)); c *= .8 + .35 * rnd(vec2(floor(o.x / 6.), o.z));
        c += vec3(1.3, 1., .6) * smoothstep(.34, .06, length(vec2((fract(o.x / 2.6) - .5) * 2.6, (o.y - 3.9) * 2.2))) * (1. - soft);
        float i = floor(o.x / 1.5), here = step(.45, rnd(vec2(i, o.z))), tall = 1.35 + .35 * rnd(vec2(i, 5.)), x = (fract(o.x / 1.5) - .5) * 1.5 + (rnd(vec2(i, 9.)) - .5) * .5;
        float body = smoothstep(fx, -fx, max(abs(x) - (.27 - .08 * smoothstep(.5, 1., o.y / tall)), o.y - tall + .34)), head = smoothstep(fx, -fx, length(vec2(x, o.y - tall - .06)) - .2);
        c = mix(c, mix(vec3(.13, .05, .09), vec3(.3, .1, .12), rnd(vec2(i, 3.))), max(body, head) * here * (1. - soft));
        c *= 1. - .45 * smoothstep(.5 + fy, .5 - fy, o.y);
        // Outside: the sky in the glass, more at a flat angle, and a soft slant of light across the panes.
        float fres = .2 + .7 * pow(1. - abs(dot(v, normalize(n))), 3.) + .22 * smoothstep(1., 4.5, o.y); vec3 sk = skyAt(vec3(r.x, abs(r.y) + .05, r.z));
        c = mix(c, sk, clamp(fres, 0., .92)); c += vec3(1., .85, .7) * .12 * smoothstep(.65, 1., sin((o.x + o.y * 1.4) * .32 + o.z)) ;
        // Frames of steel.
        float fr = max(smoothstep(.07 + fx, .07 - fx, abs(fract(o.x / 2. + .5) - .5) * 2.), smoothstep(.07 + fy, .07 - fy, min(o.y, abs(o.y - 3.2)))); c = mix(c, vec3(.11, .12, .22), fr * (1. - .6 * soft));
        gl_FragColor = vec4(c, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
    const m = new THREE.Mesh(g, mat); m.matrixAutoUpdate = false; m.userData.free = () => { g.dispose(); mat.dispose(); }; return m;
  }
}

// ---------------------------------------------------------------- the ground

const NOISE = "varying vec3 vAt; uniform sampler2D noise; vec4 nz(vec2 p) { return texture2D(noise, p); } float rnd(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }";
let concrete: THREE.Material | undefined, meadow: THREE.Material | undefined;
/** Concrete of an airport: large slabs with joints, rubber of many wheels, oil, and puddles that hold the sky. */
export const concreteMaterial = (): THREE.Material => (concrete ??= lamplit(patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }), {
  key: "airslabs", uniforms: { noise: noiseUniform }, head: `${NOISE} ${MIRROR} float wet;`, vertex: "vAt = (modelMatrix * vec4(transformed, 1.)).xyz;",
  color: `vec2 q = vAt.xz; vec4 n = nz(q * .019), m = nz(q * .11), g = nz(q * .7); float e = fwidth(q.x) + fwidth(q.y), fade = 1. - smoothstep(.2, 2., e);
    vec3 c = diffuseColor.rgb * vec3(.5, .44, .5) * (.82 + .3 * n.r) * mix(1., .86 + .28 * g.g, fade);
    vec2 slab = q / 7.5, f = abs(fract(slab) - .5) * 7.5; float tone = rnd(floor(slab));
    c *= mix(1., .92 + .16 * tone, fade); c = mix(c, c * vec3(1.12, 1.02, .9), step(.9, rnd(floor(slab) + 7.)) * fade);
    float joint = smoothstep(3.62 - e * .5, 3.68 + e * .5, max(f.x, f.y)); c = mix(c, c * .42, joint * (1. - smoothstep(.3, 1.6, e)));
    // Tyres: pairs of dark tracks that wander, along both ways.
    for (int i = 0; i < 2; i++) { vec2 p = i == 0 ? q : q.yx; float way = p.y + sin(p.x * .045 + float(i) * 2.) * 7. + nz(p * .006).g * 14., lane = floor(way / 23.), d = abs(abs((fract(way / 23.) - .5) * 23.) - 1.6);
      float run = smoothstep(.42, .62, nz(vec2(p.x * .006, lane * .137 + float(i) * .4)).r); c *= 1. - .42 * run * smoothstep(.75, .1, d) * (.55 + .6 * m.b) * (1. - smoothstep(.5, 2.5, e)); }
    c = mix(c, c * vec3(.5, .46, .45), smoothstep(.66, .78, m.g * .6 + n.b * .4) * .8);
    wet = smoothstep(.49, .56, texture2D(noise, q * .0145 + .37, 2.5).g * .75 + texture2D(noise, q * .08, 2.).r * .25);
    c = mix(c, c * vec3(.45, .47, .56), max(wet, smoothstep(.4, .5, texture2D(noise, q * .0145 + .37, 2.5).g * .75 + m.r * .25) * .4));
    diffuseColor.rgb = c;`,
  rough: "roughnessFactor = mix(roughnessFactor, .25, wet);",
  end: "{ vec3 wv = inverseTransformDirection(normalize(vViewPosition), viewMatrix); vec2 b = (texture2D(noise, vAt.xz * .5).rg - .5) * mix(.2, .012, wet); vec3 r = normalize(vec3(-wv.x + b.x, abs(wv.y) + .02, -wv.z + b.y)); float fl = pow(1. - saturate(wv.y), 4.); outgoingLight = mix(outgoingLight, min(mirrorAt(vAt, r, 1. - wet), vec3(1.7, 1.2, .9)), mix(.05 + .3 * fl, .32 + .55 * fl, wet)); }",
})));
/** Grass of an airport: mown in stripes, with clover, daisies, and the mist of the morning lying in it far away. */
export const meadowMaterial = (): THREE.Material => (meadow ??= lamplit(patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }), {
  key: "airgrass", uniforms: { noise: noiseUniform, time: clock }, head: `${NOISE} uniform float time;`, vertex: "vAt = (modelMatrix * vec4(transformed, 1.)).xyz;",
  color: `vec2 q = vAt.xz; vec4 n = nz(q * .009), m = nz(q * .05), g = nz(q * .4), s = nz(q * 1.7); float e = fwidth(q.x) + fwidth(q.y), fade = 1. - smoothstep(.2, 1.6, e);
    vec3 c = diffuseColor.rgb * mix(vec3(.42, .76, .68), vec3(.98, 1.04, .52), smoothstep(.3, .72, n.r * .55 + m.g * .45));
    c *= mix(1., (.7 + .6 * g.b) * (.8 + .4 * s.r), fade);
    c *= 1. + .13 * (smoothstep(-.25, .25, sin((q.x * .8 + q.y * .6) * .42)) - .5) * (1. - smoothstep(1., 5., e));
    c = mix(c, c * vec3(.55, .84, .7), smoothstep(.56, .66, g.r * .6 + m.b * .4) * .7 * fade);
    c = mix(c, vec3(.82, .7, .52), step(.8, s.g) * step(.56, m.r) * fade);
    c = mix(c, vec3(.95, .42, .5), step(.82, nz(q * 1.3 + .5).b) * step(.62, n.g) * fade);
    diffuseColor.rgb = c;`,
  end: "{ float far = distance(vAt, cameraPosition), low = nz(vAt.xz * .0038 + time * vec2(.0022, .0008)).r * .7 + nz(vAt.xz * .013 - time * .001).g * .3; outgoingLight = mix(outgoingLight, vec3(1., .72, .66), smoothstep(.56, .78, low) * smoothstep(60., 200., far) * (1. - smoothstep(280., 440., far)) * .6); }",
})));

// ---------------------------------------------------------------- far away

/** Mountains in three rows with a town before them, and mist at their feet. The sun comes up behind the eastern ones. */
export function horizon(): THREE.Mesh {
  const at: number[] = [], on: number[] = [], index: number[] = [], rnd = dice(11), N = 300;
  // on: metres along, how far below the top (or height on a house), which row (3 is the town), and how much this flank faces the sun.
  const rows = [[960, 150, 2], [820, 108, 1], [690, 62, 0]] as const;
  for (const [r, high, row] of rows) {
    const p = [rnd() * 9, rnd() * 9, rnd() * 9, rnd() * 9];
    const top = (a: number) => { const sharp = (f: number, q: number) => 1 - Math.abs(Math.sin(a * f + q)); const h = 0.16 + 0.42 * sharp(2.5 + row * 0.5, p[0]) ** 1.6 + 0.24 * sharp(6 + row, p[1]) + 0.12 * sharp(13, p[2]) + 0.06 * sharp(31, p[3]); return -12 + high * h * (row === 2 ? 1 : 0.95); };
    const first = at.length / 3;
    for (let i = 0; i <= N; i++) {
      const a = (i / N) * Math.PI * 2, b = (i % N) / N * Math.PI * 2, h = top(b), slope = (top(b + 0.02) - top(b - 0.02)) / (0.04 * r), lit = THREE.MathUtils.clamp(slope * Math.sin(a) * 3.2, -1, 1);
      for (const [f, rr] of [[1, r + 30], [0.62, r], [0.28, r - 24], [0, r - 46]] as const) { const y = -22 + (h + 22) * f; at.push(Math.cos(a) * rr, y, Math.sin(a) * rr); on.push(a * r, h - y, row, lit); }
    }
    for (let i = 0; i < N; i++) for (let k = 0; k < 3; k++) { const v = first + i * 4 + k; index.push(v, v + 4, v + 1, v + 1, v + 4, v + 5); }
  }
  // The town: two groups of towers, west and north, where the morning light falls on them.
  for (const [from, to, many] of [[2.5, 3.7, 46], [4.25, 4.95, 26], [1.35, 1.95, 22]] as const) for (let i = 0; i < many; i++) {
    const a = from + ((i + rnd() * 0.8) / many) * (to - from), r = 630 + rnd() * 25, mid = 1 - Math.abs((a - (from + to) / 2) / ((to - from) / 2)), w = 7 + rnd() * 11, h = 8 + rnd() * 22 + mid * mid * rnd() * 46, da = w / 2 / r;
    for (const [a0, a1, side, lit] of [[a - da, a + da * 0.35, 0, -0.2], [a + da * 0.35, a + da, 1, 0.8]] as const) { const v = at.length / 3; for (const [aa, y, u] of [[a0, -22, 0], [a1, -22, 1], [a1, h, 1], [a0, h, 0]] as const) { at.push(Math.cos(aa) * r, y, Math.sin(aa) * r); on.push(i * 40 + side * 17 + u * w * (side ? 0.32 : 0.68), y, 3 + h / 1000, lit); } index.push(v, v + 2, v + 1, v, v + 3, v + 2); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(at, 3)); g.setAttribute("on", new THREE.Float32BufferAttribute(on, 4)); g.setIndex(index);
  const mat = new THREE.ShaderMaterial({ side: THREE.DoubleSide, fog: false, uniforms: { time: clock, noise: noiseUniform }, vertexShader: "attribute vec4 on; varying vec4 o; varying vec3 p; void main() { o = on; p = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }",
    fragmentShader: `varying vec4 o; varying vec3 p; uniform float time; uniform sampler2D noise;
    float rnd(vec2 q) { return fract(sin(dot(q, vec2(91.7, 37.3))) * 4375.5); }
    void main() {
      float sun = pow(max(dot(normalize(p.xz), vec2(.995, -.099)), 0.), 3.); vec3 air = mix(vec3(.88, .5, .55), vec3(1., .66, .34), sun), c;
      if (o.z < 2.5) {
        // Gullies run down from the ridge, and the side that looks at the sun is warm.
        float g = texture2D(noise, vec2(o.x * .006 + o.y * .0022, o.y * .0016)).r, g2 = texture2D(noise, vec2(o.x * .017 - o.y * .009, o.y * .006)).g;
        float lit = smoothstep(-.14, .14, o.w * .5 + (g - .5) * 1.5 + (g2 - .5) * .6);
        vec3 shade = o.z < .5 ? vec3(.075, .095, .16) : vec3(.17, .14, .33), warm = o.z < .5 ? vec3(.34, .24, .17) : vec3(.72, .29, .27);
        c = mix(shade, warm, lit);
        if (o.z < .5) c = mix(c, c * vec3(.55, .9, .7), smoothstep(.46, .6, texture2D(noise, vec2(o.x * .03, p.y * .05)).b));
        if (o.z > 1.5) { float snow = smoothstep(34., 12., o.y + (g2 - .5) * 34.) * smoothstep(34., 62., p.y); c = mix(c, mix(vec3(.42, .4, .72), vec3(1.05, .68, .55), lit), snow); }
        c = mix(c, air, o.z < .5 ? .08 : o.z < 1.5 ? .22 : .38);
        c += vec3(1., .55, .25) * smoothstep(5., 0., o.y) * sun * .8;
      } else {
        vec3 wall = mix(vec3(.22, .19, .42), vec3(.9, .45, .35), step(.3, o.w)) * (.85 + .3 * rnd(vec2(floor(o.x / 40.), 2.)));
        vec2 q = vec2(o.x / 3., p.y / 3.6), f = fract(q); float e = fwidth(q.x) + fwidth(q.y), on = step(.74, rnd(floor(q))) * step(.2, f.x) * step(f.x, .8) * step(.25, f.y) * step(f.y, .75);
        c = mix(wall, vec3(1.3, .95, .55), mix(on, .06, smoothstep(.35, .9, e))); c = mix(c, air, .34);
        float tip = (o.z - 3.) * 1000.; c += vec3(1.5, .2, .2) * step(52., tip) * step(tip - 1.6, p.y) * step(.5, fract(time * .5 + o.x * .01));
      }
      // Mist lies in the valleys and drifts.
      float n = texture2D(noise, vec2(o.x * .0016 + time * .0012, p.y * .006)).g, low = smoothstep(30. + o.z * 5., -6., p.y + (n - .5) * 40.);
      c = mix(c, mix(vec3(.98, .72, .7), vec3(1.12, .8, .52), sun), low * .9);
      gl_FragColor = vec4(c, 1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }` });
  const mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; mesh.renderOrder = -9; mesh.userData.free = () => { g.dispose(); mat.dispose(); }; return mesh;
}

/** A flight of birds that goes round above a place for ever. One draw call, and none while it is out of sight. */
export function birds(x: number, y: number, z: number, round: number, many = 17): THREE.Mesh {
  const g = new THREE.InstancedBufferGeometry(), rnd = dice(9), at: number[] = [];
  for (let i = 0; i < many; i++) { const k = Math.ceil(i / 2), e = i % 2 ? 1 : -1; at.push(-k * 2.6 - rnd(), rnd() * 1.6, e * k * 1.9 + rnd(), rnd() * 6.3); }
  // A body in the middle and two wings: only the tips of the wings move.
  g.setAttribute("position", new THREE.Float32BufferAttribute([0.7, 0, 0, -0.5, 0, 0, -0.35, 0, 1.5, 0.7, 0, 0, -0.35, 0, -1.5, -0.5, 0, 0], 3)); g.setAttribute("at", new THREE.InstancedBufferAttribute(new Float32Array(at), 4)); g.instanceCount = many; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(x, y, z), round + 60);
  const m = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { time: clock, mid: { value: new THREE.Vector3(x, y, z) }, round: { value: round } },
    vertexShader: "attribute vec4 at; uniform float time, round; uniform vec3 mid; void main() { float a = time * 11. / round, c = cos(a), s = sin(a); vec3 v = position; v.y += abs(v.z) * sin(time * 7. + at.w) * .6; v += at.xyz; v.y += sin(time * 1.3 + at.w) * .5; vec3 p = mid + vec3(c * round, sin(a * 3.) * 4., s * round) + vec3(-s * v.x - c * v.z, v.y, c * v.x - s * v.z); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }",
    fragmentShader: "void main() { gl_FragColor = vec4(.09, .06, .14, 1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}" });
  const mesh = new THREE.Mesh(g, m); mesh.matrixAutoUpdate = false; mesh.userData.free = () => { g.dispose(); m.dispose(); }; return mesh;
}
