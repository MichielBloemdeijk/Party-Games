import * as THREE from "three";
import { TILES } from "../../../core/shared/hex.ts";
import { SIZE, isOpen, wedgeOf } from "../map.ts";
import { DOUBT } from "../suns.ts";
import { FLOOR, SHARED, clamp, clock, shared } from "./look.ts";

export const MARK = { NONE: 0, MOVE: 1, ATTACK: 2, BUILD: 3, COVER: 4, CARD: 5, /** Yours already: a small dot. */ OWN: 7, JOIN: 8, /** Only light: everything else is darker. */ SPOT: 6 } as const;
export interface Paint {
  color: (owner: number) => THREE.Color; dead: Set<number>; marks: Map<number, number>; planned: Set<number>; hover: number; selected: number;
  /** The direction of a flare of the black hole that is near, and of the last one, or -1. */
  warn: number; lit: number;
  /** Systems that burn soon, and how soon: 1 is this round. */
  fire?: ReadonlyMap<number, number>;
  /** Burnt systems. */
  embers?: ReadonlySet<number>;
  /** What burnt earlier in this match. The cracks in it glow until the end. */
  scars?: ReadonlySet<number>;
  /** Where a film looks. Other stars go darker. */
  spot?: readonly number[];
  /** Everything without a mark goes darker. */
  focus?: boolean;
  /** Only in a campaign: the sector of every system, and the one where everybody plays now. */ sectors?: ArrayLike<number>; host?: number;
}
const N = 32, cell = (i: number) => (TILES[i].r + 16) * N + TILES[i].q + 16;
const map = () => { const t = new THREE.DataTexture(new Float32Array(N * N * 4), N, N, THREE.RGBAFormat, THREE.FloatType); t.needsUpdate = true; return t; };

const FIRE = { FRONT: "vec3(1., .5, .16)", CREST: "vec3(1., .85, .6)" }, SURF = { FRONT: "vec3(.18, .62, .68)", CREST: "vec3(.6, .95, .95)" };
/** Who owns what, as soft light on the floor of space: one plane, and a small picture with the facts of every system. */
export class Fields {
  readonly mesh: THREE.Mesh;
  private who = map(); private what = map(); private parts = map();
  private u = { who: { value: this.who }, what: { value: this.what }, parts: { value: this.parts }, campaign: { value: 0 }, dim: { value: 0 }, low: { value: 1 }, me: { value: 0 }, wide: { value: 20 }, shock: { value: new THREE.Vector4(0, 0, -1, 0) }, shock2: { value: new THREE.Vector4(0, 0, -1, 0) } };
  private owner = new Uint8Array(SIZE); private next = new Uint8Array(SIZE); private strength = new Float32Array(SIZE); private planned = new Uint8Array(SIZE); private heat = new Float32Array(SIZE); private goal = new Float32Array(SIZE); private burnt = new Float32Array(SIZE);
  private paint: Paint | null = null; private land: ArrayLike<number> = []; private fresh = true;

  constructor() {
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(TILES[TILES.length - 1].x * 2.4, TILES[TILES.length - 1].x * 2.4).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
      ...FLOOR, uniforms: { ...shared(), ...this.u }, defines: { ...FIRE },
      vertexShader: "varying vec2 w; void main() { w = position.xz; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }",
      fragmentShader: `varying vec2 w; uniform highp sampler2D who, what, parts; uniform float campaign, dim, low, me, wide; uniform vec4 shock, shock2; ${SHARED}
        const vec2 OFF[7] = vec2[7](vec2(0., 0.), vec2(1., 0.), vec2(0., 1.), vec2(-1., 1.), vec2(-1., 0.), vec2(0., -1.), vec2(1., -1.));
        vec2 mid(vec2 c) { return vec2(2. * (c.x + c.y * .5), 1.7320508 * c.y); }
        vec2 tile(vec2 p) { float r = p.y / 1.7320508, q = p.x * .5 - r * .5, s = -q - r, a = floor(q + .5), b = floor(r + .5), c = floor(s + .5); vec3 d = abs(vec3(a - q, b - r, c - s)); if (d.x > d.y && d.x > d.z) a = -b - c; else if (d.y > d.z) b = -a - c; return vec2(a, b); }
        vec4 get(highp sampler2D m, vec2 c) { return texelFetch(m, ivec2(c) + 16, 0); }
        float wave(vec4 k, vec2 p) { if (k.z < 0.) return 0.; float d = distance(p, k.xy) - k.z; return k.w * (exp(-abs(d) * 2.4) * 1.5 + step(d, 0.) * exp(d * .42) * .55); }
        // Stripes, dots, crosses, rings, waves and bars, one for each empire.
        float sign_(float o, vec2 p) {
          int k = int(o + .5) % 9; vec2 q = fract(p * .9) - .5; float a = fwidth(p.x) * 1.6 + .02, v = 0.;
          if (k == 1) v = abs(fract((p.x + p.y) * .55) - .5) - .36; else if (k == 2) v = length(q) - .2 > 0. ? -(length(q) - .2) : .1; else if (k == 3) v = .07 - min(abs(q.x), abs(q.y)) + min(0., .3 - max(abs(q.x), abs(q.y))) * 9.; else if (k == 4) v = abs(fract((p.x - p.y) * .55) - .5) - .36; else if (k == 5) v = .06 - abs(length(q) - .27);
          else if (k == 6) v = abs(fract(p.y * .7 + sin(p.x * 2.4) * .12) - .5) - .38; else if (k == 7) v = .06 - abs(abs(q.x) + abs(q.y) - .3); else if (k == 8) v = abs(fract(p.y * .8 + abs(fract(p.x * .5) - .5)) - .5) - .38; else v = abs(fract(p.x * .8) - .5) - .4;
          return smoothstep(-a, a, v) * smoothstep(.5, .12, a);
        }
        void main() {
          vec4 soft = n4(w * .045 + vec2(t * .0016, 0.)), fine = n4(w * .16 - vec2(t * .004, t * .002));
          vec2 p = w + (soft.rg - .5) * .95 + (fine.rg - .5) * .22, base = tile(w); float A[7], O[7]; vec3 C[7]; float zone = 0., soon = 0., grow = 0., all = 0., burnt = 0., live = 0., cut = 0., owned = 1e-4;
          for (int i = 0; i < 7; i++) {
            vec2 c = base + OFF[i], m = mid(c); vec4 a = get(who, c), b = get(what, c); float d = dot(p - m, p - m), d2 = dot(w - m, w - m);
            O[i] = floor(a.a); A[i] = exp(-d * 1.05) * fract(a.a) + 1e-5; C[i] = a.rgb;
            float k = exp(-d2 * 1.5); zone += k * b.b; vec4 pt = get(parts, c); soon += k * b.b * pt.b; grow += k * b.b * pt.a; burnt += k * b.a; live += k * min(1., b.r); all += k; float k2 = exp(-d * 2.6) * step(.5, O[i]); owned += k2; cut += k2 * mod(floor(b.g + .5), 2.);
          }
          soon /= max(1e-4, zone); grow /= max(1e-4, zone); zone /= all; burnt /= all; live /= all;
          float best = -1., second = 0., own = 0.; vec3 c = vec3(0.);
          for (int i = 0; i < 7; i++) { float s = 0.; for (int j = 0; j < 7; j++) if (O[j] == O[i]) s += A[j]; if (O[i] == own && best >= 0.) continue; if (s > best) { second = max(second, best); best = s; own = O[i]; c = C[i]; } else second = max(second, s); }
          float f = (best - second) / (best + second), seen = own > .5 ? 1. : 0., thick = smoothstep(.0, .22, best);
          vec3 col = vec3(0.); float a = 0.;
          vec4 facts = get(what, base); int flags = int(facts.g + .5), mark = int(facts.r + .5); vec2 at = w - mid(base); float r = length(at), ang = atan(at.y, at.x);
          if (seen > 0.) {
            float edge = exp(-f * 6.), line = smoothstep(.095, .035, f) * smoothstep(-.01, .02, f), mine = own == me ? 1. : 0.;
            float flow = pow(fine.b, 1.8) * .55 + soft.r * .4;
            // Cut off from the Capital: grey, with stripes.
            vec3 k = mix(c, mix(vec3(dot(c, vec3(.33))), c, .3) * (.6 + .2 * sin((w.x + w.y) * 5. + t)), smoothstep(.3, .7, cut / owned));
            // Light runs along your own border.
            float run = .72 + .5 * smoothstep(.35, .8, n4(vec2(w.x + w.y, w.x - w.y) * .06 + t * .035).g);
            col += k * thick * (.12 + .2 * flow + edge * (.2 + .3 * flow) + line * (.5 + .5 * mine * run)); col += k * line * thick * .12;
            // Every empire has a pattern of its own, so that nobody needs to see the colours.
            col += k * thick * sign_(own, w) * .085 * smoothstep(.12, .4, f);
            a = thick * (.46 + .2 * edge);
          }
          if ((flags & 64) > 0) { float s = smoothstep(.35, .65, sin((w.x - w.y) * 7. - t * 3.) * .5 + .5) * smoothstep(1.02, .7, r); col += c * .2 * s; }
          // What will burn. No empire has this look: scorched black, with embers in it, and an edge of flames with a black line around it. Every round there is more of it.
          if (zone > .02) {
            float lick = n4(w * .19 + vec2(t * .021, -t * .034)).r, tooth = n4(w * .5 - vec2(t * .03, t * .055)).g, z = zone + (lick - .5) * .3 + (tooth - .5) * .2, e = z - .5, last = smoothstep(.75, 1., soon), in_ = smoothstep(-.02, .06, e), beat = 1. - last * .3 * (.5 + .5 * sin(t * 13. + lick * 20.));
            // First there is the line, and then the fire creeps in.
            float line_ = smoothstep(.02, .35, grow), full = smoothstep(.45, .95, grow + (lick - .5) * .5);
            float fill = in_ * mix(.36, .92, smoothstep(.3, 1., soon)) * full; vec3 own_ = col;
            float crack = pow(n4(w * .27 + soft.rg * .2 + vec2(0., t * .01)).b, 3.2);
            col = mix(col, vec3(.028, .010, .008) + own_ * .22, fill * .92);
            // Slanted bars of heat, like the paint around something dangerous. They get lost in the fire later on.
            float bar = smoothstep(.12, .2, abs(fract((w.x - w.y) * .36 - t * .06 + (lick - .5) * .3) - .5)) * (1. - last * .8); col += vec3(1., .2, .03) * (1. - bar) * in_ * line_ * .15;
            col += (vec3(1., .22, .03) * crack * 1.5 + vec3(1., .55, .2) * crack * crack * 1.6) * fill * beat * mix(.62, 1., last);
            // Embers that drift away from the sun.
            for (int i = 0; i < 2; i++) { float f = float(i); vec2 g = w * (1.7 + f * 1.3) + vec2(sin(t * .23 + f) * .5, -t * (.22 + .1 * f)), id = floor(g); float h = h1(dot(id, vec2(3.71, 97.3)) + f * 7.); vec2 o = vec2(h1(h * 71.), h1(h * 37.)) * .6 + .2; col += vec3(1., .42, .1) * smoothstep(.09, 0., length(fract(g) - o)) * step(1. - .55 * fill, h) * (1. + sin(t * 6. + h * 50.)) * 1.5 * in_; }
            // The edge burns: white in the middle, red around it, thick and never still, with a black burnt band outside.
            float thick_ = mix(.7, 1.25, soon) * (.75 + .5 * tooth), flame = in_ * exp(-max(0., e) * mix(11., 5., soon)), red = exp(-pow(abs(e - .02) * 9. / thick_, 2.)), hotl = exp(-pow(abs(e - .03) * 24. / thick_, 2.)) * (.7 + .5 * smoothstep(.35, .7, lick)), black = smoothstep(-.3, -.12, e) * smoothstep(.0, -.07, e);
            col = mix(col, vec3(.012, .004, .005), black * .9 * line_); col += (vec3(1., .2, .02) * (flame * mix(.6, 1.6, soon) + red * .95) + vec3(1., .86, .62) * hotl * mix(1.3, 2.3, soon)) * beat * line_; a = max(a, max(fill * .9, max(black * .85, max(red, flame * .5)) * line_));
          }
          if (burnt > .02) { float k = smoothstep(.1, .7, burnt), crack = pow(n4(w * .3 + soft.gr * .3).b, 5.); col = mix(col, col * .25 + vec3(.012, .007, .008), k * .7) + vec3(1., .3, .06) * crack * k * (.5 + .3 * sin(t * 1.3 + w.x)); a = max(a, k * .55); }
          if (campaign > .5) {
            float s0 = get(parts, base).r, near = 9.; for (int i = 1; i < 7; i++) { float s = get(parts, base + OFF[i]).r; if (s >= 0. && s != s0) { vec2 o = mid(OFF[i]); near = min(near, 1. - dot(at, o) * .5); } }
            col += vec3(.6, .74, 1.) * (smoothstep(.075, .02, near) * .34 + smoothstep(.4, .0, near) * .07); if (get(parts, base).g > .5) col += vec3(.12, .1, .06) * (1. + .4 * sin(t * 4.));
          }
          if ((flags & 2) > 0) { float s = smoothstep(.35, .65, sin(length(w) * 2.6 - t * 3.) * .5 + .5); col += vec3(1., .34, .06) * (.06 + .15 * s) * fine.b; }
          if ((flags & 4) > 0) col += vec3(1., .7, .25) * (.1 + .06 * sin(length(w) * 1.5 - t * 2.)) * fine.r;
          if (dim > 0.) { float k = dim * smoothstep(.55, .15, live) * smoothstep(1.35, 1., length(w) / wide); col *= 1. - .6 * k; a = mix(a, max(a, .68), k); }
          // The light of its star keeps the middle of every system clear.
          col *= 1. - .35 * smoothstep(.55, .1, r); col *= low; a *= mix(1., low, .7);
          if (mark == 7) col += mix(c, vec3(1.), .5) * exp(-pow(abs(r - .62) * 34., 2.)) * .5;
          if (mark == 8) {
            // Paired blue arcs turn around a fleet that can join the selected one.
            float arc = smoothstep(.08, .16, abs(sin(ang - t * .7)));
            float pair = abs(abs(r - .82) - .065);
            col += vec3(.16, .78, 1.) * arc * (1. - smoothstep(.01, .045, pair)) * 1.7;
          }
          if (mark > 0 && mark < 6) {
            vec3 m = mark == 1 ? vec3(1., .86, .5) : mark == 2 ? vec3(1., .2, .13) : mark == 4 ? vec3(.7, .95, 1.) : mark == 5 ? vec3(.95, .6, 1.) : vec3(.35, 1., .65);
            float beat = fract(t * .55), ring = smoothstep(.05, .015, abs(r - .86)), out_ = smoothstep(.08, 0., abs(r - mix(.35, .95, beat))) * (1. - beat);
            float dash = mark == 2 ? step(.35, fract(ang * 1.9098 + t * .35)) : 1.;
            col = mix(col, vec3(.01, .01, .03), smoothstep(.12, .05, abs(r - .86)) * .7); a = max(a, smoothstep(.12, .05, abs(r - .86)) * .7); col += m * (ring * dash * 1.9 + out_ * .7 + smoothstep(.95, .2, r) * .16);
          }
          if ((flags & 8) > 0) col += vec3(.75, .85, 1.) * (smoothstep(.06, .02, abs(r - .93)) * .55 + smoothstep(.95, .5, r) * .06);
          if ((flags & 16) > 0) col += vec3(1., .9, .55) * (smoothstep(.07, .02, abs(r - .93)) * step(.3, fract(ang * 1.2732 - t * .4)) * 1.6 + smoothstep(1., .1, r) * .16);
          float s = wave(shock, w) + wave(shock2, w); col += FRONT * s * (.45 + 1.1 * fine.b) + CREST * s * s * .4;
          gl_FragColor = vec4(col, clamp(a, 0., .85));
        }`,
    }));
    // Outside the map there is no sector, so no border either.
    (this.parts.image.data as Float32Array).fill(-1);
    this.mesh.position.y = 0; this.mesh.renderOrder = -5; this.mesh.frustumCulled = false;
  }

  update(land: ArrayLike<number>, owners: ArrayLike<number>, o: Paint, me: number): void {
    this.land = land; this.paint = o; this.u.me.value = me; this.u.dim.value = o.focus ? 1 : 0; this.u.campaign.value = o.sectors ? 1 : 0;
    const w = this.what.image.data as Float32Array, s = this.parts.image.data as Float32Array;
    for (let i = 0; i < SIZE; i++) {
      const open = isOpen(land[i]), at = cell(i) * 4, dir = wedgeOf(i), left = o.fire?.get(i) ?? 0;
      this.next[i] = open ? owners[i] : 0; this.planned[i] = o.planned.has(i) ? 1 : 0; this.goal[i] = left ? 1 : 0; if (left) s[at + 2] = left === DOUBT ? 0.7 : [0, 1, 0.66, 0.33, 0.2][Math.min(4, left)]; this.burnt[i] = open && o.embers?.has(i) ? 1 : o.scars?.has(i) ? 0.45 : 0;
      if (this.fresh) { this.owner[i] = this.next[i]; this.strength[i] = 0.98; }
      w[at] = open ? o.marks.get(i) ?? 0 : 0;
      w[at + 1] = !open ? 0 : (o.dead.has(i) ? 1 : 0) | (o.warn === dir ? 2 : 0) | (o.lit === dir ? 4 : 0) | (o.hover === i ? 8 : 0) | (o.selected === i ? 16 : 0) | 32 | (o.planned.has(i) ? 64 : 0);
      if (o.sectors) { s[at] = open ? o.sectors[i] : -1; s[at + 1] = o.sectors[i] >= 0 && o.sectors[i] === o.host ? 1 : 0; }
    }
    this.fresh = false; let wide = 4; for (let i = 0; i < SIZE; i++) if (isOpen(land[i])) wide = Math.max(wide, Math.hypot(TILES[i].x, TILES[i].y)); this.u.wide.value = wide;
    this.parts.needsUpdate = true;
  }
  /** Under water the front of a burst is foam. What will burn looks the same everywhere, because it is danger. */
  wear(water: boolean): void { const m = this.mesh.material as THREE.ShaderMaterial, d = water ? SURF : FIRE; if (m.defines.FRONT === d.FRONT) return; m.defines = { ...d }; m.needsUpdate = true; }
  /** While the camera is low, in a battle, the map is only a shimmer. */
  set low(v: number) { this.u.low.value = v; }
  /** Shows everything as it is at once, without growing. */
  skip(): void { this.fresh = true; }
  /** A front of fire over the map. */
  shock(n: 0 | 1, x: number, z: number, radius: number, power: number): void { (n ? this.u.shock2 : this.u.shock).value.set(x, z, power > 0 ? radius : -1, power); }

  render(dt: number): void {
    const o = this.paint;
    if (!o) return;
    const a = this.who.image.data as Float32Array, w = this.what.image.data as Float32Array, s = this.parts.image.data as Float32Array, k = 1 - Math.exp(-dt * 4);
    for (let i = 0; i < SIZE; i++) {
      const at = cell(i) * 4;
      // The old colour shrinks away, and then the new one grows.
      if (this.owner[i] !== this.next[i]) { this.strength[i] -= dt * (this.owner[i] ? 5 : 40); if (this.strength[i] <= 0.03) { this.strength[i] = 0.03; this.owner[i] = this.next[i]; } }
      else this.strength[i] = Math.min(this.planned[i] ? 0.8 + 0.08 * Math.sin(clock.value * 3) : 0.98, this.strength[i] + dt * 2.2);
      const n = this.owner[i], c = n ? o.color(n) : null;
      a[at] = c?.r ?? 0; a[at + 1] = c?.g ?? 0; a[at + 2] = c?.b ?? 0; a[at + 3] = n + clamp(isOpen(this.land[i]) ? this.strength[i] : 0.7, 0, 0.98);
      this.heat[i] += (this.goal[i] - this.heat[i]) * k * 0.6; w[at + 2] = this.heat[i] > 0.02 ? 1 : 0; s[at + 3] = this.heat[i]; w[at + 3] += (this.burnt[i] - w[at + 3]) * k;
    }
    this.who.needsUpdate = this.what.needsUpdate = this.parts.needsUpdate = true;
  }
}
