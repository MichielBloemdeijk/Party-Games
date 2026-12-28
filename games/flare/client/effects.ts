import * as THREE from "three";
import { software } from "../../../core/client/device.ts";
import { softDot } from "./art.ts";
import { ADD, Many, SHARED, VEIL, clamp, clock, shared } from "./look.ts";
import { BEADS, FOAM, cards } from "./water.ts";

interface Spark { x: number; y: number; z: number; vx: number; vy: number; vz: number; life: number; max: number; size: number; r: number; g: number; b: number; drag: number }
interface Flash { x: number; y: number; z: number; at: number; long: number; size: number; r: number; g: number; b: number; kind: number }
interface Shot { x: number; y: number; z: number; tx: number; ty: number; tz: number; at: number; long: number; r: number; g: number; b: number; wide: number; /** How much of the way it fills. 1 is a beam that stays for a moment. */ tail: number; hit: boolean; land: () => void }
const MAX = software ? 250 : 900;

/** Everything that flies around for a moment: sparks, flashes, shots and rings. Nothing is made while it runs. */
export class Effects {
  readonly obj = new THREE.Group();
  private sparks: Spark[] = Array.from({ length: MAX }, () => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 0, max: 1, size: 0, r: 0, g: 0, b: 0, drag: 2.2 })); private at = 0;
  private flashes: Flash[] = []; private shots: Shot[] = [];
  private dots: THREE.Points; private cards: Many<"at" | "tint" | "look">; private beams: Many<"at" | "to" | "tint">; private rings: Many<"at" | "tint" | "look">;
  private k = { value: 1 };

  constructor() {
    const geo = new THREE.BufferGeometry();
    for (const [k, n] of [["position", 3], ["color", 3], ["size", 1]] as const) geo.setAttribute(k, new THREE.BufferAttribute(new Float32Array(MAX * n), n).setUsage(THREE.DynamicDrawUsage));
    this.dots = new THREE.Points(geo, new THREE.ShaderMaterial({
      ...ADD, uniforms: { map: { value: softDot() }, k: this.k },
      vertexShader: "attribute vec3 color; attribute float size; uniform float k; varying vec3 c; void main() { c = color; vec4 m = modelViewMatrix * vec4(position, 1.); gl_PointSize = max(1.5, size * k / -m.z); gl_Position = projectionMatrix * m; }",
      fragmentShader: "uniform sampler2D map; varying vec3 c; void main() { float a = texture2D(map, gl_PointCoord).a; gl_FragColor = vec4(c * a + c * pow(a, 6.) * 2., 1.); }",
    }));
    this.dots.frustumCulled = false; this.dots.renderOrder = 8;
    this.cards = new Many(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
      ...VEIL, uniforms: shared(),
      vertexShader: "attribute vec4 at, tint, look; varying vec2 p; varying vec4 c, k; void main() { p = position.xy; c = tint; k = look; vec4 m = viewMatrix * vec4(at.xyz, 1.); m.xy += position.xy * at.w; m.z += .2; gl_Position = projectionMatrix * m; vec4 d = projectionMatrix * vec4(m.xy, min(m.z + at.w * smoothstep(1.5, 2.6, at.w), -.5), 1.); gl_Position.z = d.z / d.w * gl_Position.w; }",
      // A big flash is a flat card, so it stands in front of the balls around it. Otherwise it cuts them in half.
      // Kinds: 0 a flash with rays, 1 a ball of fire that becomes smoke, 2 a shield that is hit, 3 a jump, 4 a puff of smoke.
      fragmentShader: `varying vec2 p; varying vec4 c, k; ${SHARED}
        void main() { float r = length(p), a = atan(p.y, p.x), f = k.x; if (r > 1.) discard; vec3 o; float dark = 0.;
          if (k.y < .5) { float ray = pow(n4(vec2(a * .8 + k.z, k.z)).b, 2.) * 1.6; o = mix(c.rgb, vec3(1., .97, .9), exp(-r * 4.)) * (exp(-r * (5. + 9. * f)) * 2.6 + ray * exp(-r * 3.4) * .9) * (1. - f) * (1. - f) * 2.; }
          else if (k.y < 1.5) { vec2 q = p * .32 / (.35 + f) + k.z; float n = n4(q + n4(q * 2.).rg * .2).r, edge = .35 + .6 * (1. - (1. - f) * (1. - f)), body = smoothstep(edge, edge - .38, r + (n - .5) * (.75 + .7 * f)), hot = clamp((1. - f * 1.35) * (1.3 - r / edge) + (n - .5), 0., 1.); o = mix(vec3(.4, .05, .02) * smoothstep(.75, .2, f), mix(vec3(1., .42, .08), vec3(1., .95, .75), smoothstep(.45, .95, hot)), smoothstep(.08, .5, hot)) * body * (.2 + 2.4 * hot * hot) * smoothstep(1., .55, f); dark = body * smoothstep(.12, .5, f) * smoothstep(1., .6, f) * .75; o += vec3(.02, .014, .02) * dark; }
          else if (k.y < 2.5) { vec2 b = vec2(p.x, p.y) * (6.5 - 1.8 * (1. - r * r)), h = vec2(1., 1.732), ga = mod(b, h) - h * .5, gb = mod(b - h * .5, h) - h * .5, g = abs(dot(ga, ga) < dot(gb, gb) ? ga : gb); float cell = smoothstep(.4, .5, max(g.x, dot(g, vec2(.5, .866)))), wave = smoothstep(.16, 0., abs(r - f * 1.1)); o = (c.rgb * .7 + .3) * (cell * exp(-r * 2.6) * 1.1 + wave * .8 + exp(-r * 7.) * 1.5) * (1. - f) * (1. - f); }
          else if (k.y > 3.5) { float n = n4(p * .3 + k.z + f * .08).r, body = smoothstep(.3 + .5 * f, .0, r + (n - .5) * .7 - .3 * f); dark = body * smoothstep(0., .1, f) * (1. - f) * .7; o = (vec3(.05, .035, .045) + vec3(1., .3, .06) * pow(max(0., 1. - f * 2.6), 2.) * n) * dark; }
          else { float s = exp(-abs(p.y) * (18. + 40. * f)) * exp(-abs(p.x) * 2.2) * 2.4; o = (c.rgb * .5 + .5) * (s + exp(-r * 9.) * 2.4) * (1. - f); }
          float cut = smoothstep(1., .8, r); gl_FragColor = vec4(o * c.a * cut, dark * cut); }`,
    }), 220, { at: 4, tint: 4, look: 4 }, 9);
    this.beams = new Many(new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0), new THREE.ShaderMaterial({
      ...ADD, vertexShader: "attribute vec4 at, to, tint; varying vec2 p; varying vec4 c; void main() { p = vec2(position.x * 2., position.y); c = tint; vec3 m = mix(at.xyz, to.xyz, position.y), way = normalize(to.xyz - at.xyz), s = normalize(cross(way, cameraPosition - m)); gl_Position = projectionMatrix * viewMatrix * vec4(m + s * position.x * at.w, 1.); }",
      fragmentShader: "varying vec2 p; varying vec4 c; void main() { float w = abs(p.x), end = mix(smoothstep(0., .35, p.y) * smoothstep(1., .9, p.y), smoothstep(0., .02, p.y), step(1.5, c.a)); gl_FragColor = vec4((c.rgb * exp(-w * w * 5.) * 2.6 + vec3(1.) * exp(-w * w * 60.) * 2.4) * end * fract(c.a) * 1.02, 1.); }",
    }), 220, { at: 4, to: 4, tint: 4 }, 9);
    this.rings = new Many(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
      // Below every star and ship, so that a ring never cuts a ball in half.
      ...ADD, transparent: false, depthTest: false, uniforms: shared(), side: THREE.DoubleSide,
      vertexShader: "attribute vec4 at, tint, look; varying vec2 p; varying vec4 c, k; void main() { p = position.xz; c = tint; k = look; gl_Position = projectionMatrix * viewMatrix * vec4(position * at.w + at.xyz, 1.); }",
      fragmentShader: `varying vec2 p; varying vec4 c, k; ${SHARED} void main() { float r = length(p), f = k.x, e = 1. - (1. - f) * (1. - f), n = n4(p * .4 + k.z).b, w = r - e * .92; float line = exp(-abs(w) * 42.) * 1.3 + step(w, 0.) * exp(w * 7.) * .55 * (.3 + n); gl_FragColor = vec4(mix(c.rgb, vec3(1.), exp(-abs(w) * 60.) * .5) * line * (1. - f) * c.a * smoothstep(1., .94, r), 1.); }`,
    }), 90, { at: 4, tint: 4, look: 4 }, 7);
    this.rings.mesh.renderOrder = -1;
    this.obj.add(this.dots, this.cards.mesh, this.beams.mesh, this.rings.mesh);
  }
  /** Under water everything that burns is foam and bubbles instead. */
  private water = false; private dry: Record<"dots" | "cards", string> | null = null;
  wear(water: boolean): void {
    if (water === this.water) return;
    const dots = this.dots.material as THREE.ShaderMaterial, card = this.cards.mesh.material as THREE.ShaderMaterial; this.dry ??= { dots: dots.fragmentShader, cards: card.fragmentShader };
    this.water = water; dots.fragmentShader = water ? BEADS : this.dry.dots; card.fragmentShader = water ? cards(this.dry.cards) : this.dry.cards; dots.needsUpdate = card.needsUpdate = true; this.clear();
  }
  private wet(c: THREE.Color): THREE.Color { return this.water && (c === FIRE || c === WHITE) ? FOAM : c; }
  resize(height: number, fov: number): void { this.k.value = height / Math.tan((fov * Math.PI) / 360) / 2; }

  spark(x: number, y: number, z: number, c: THREE.Color, vx: number, vy: number, vz: number, life: number, size: number, drag = 2.2): void {
    const p = this.sparks[(this.at = (this.at + 1) % MAX)]; c = this.wet(c); if (this.water) { life *= 1.5; drag += 1; }
    p.x = x; p.y = y; p.z = z; p.vx = vx; p.vy = vy; p.vz = vz; p.life = p.max = life; p.size = size; p.r = c.r; p.g = c.g; p.b = c.b; p.drag = drag;
  }
  burst(x: number, y: number, z: number, c: THREE.Color, n: number, power: number, size = 1): void {
    for (let i = 0; i < n * (software ? 0.35 : 1); i++) {
      const a = Math.random() * 7, u = Math.random() * 1.5 - 0.5, s = Math.sqrt(Math.max(0, 1 - u * u)), v = power * (0.15 + Math.random() ** 1.6);
      this.spark(x, y, z, c, Math.cos(a) * s * v, u * v, Math.sin(a) * s * v, 0.4 + Math.random() * 0.9, (0.07 + Math.random() ** 3 * 0.2) * size);
    }
  }
  flash(kind: 0 | 1 | 2 | 3 | 4, x: number, y: number, z: number, c: THREE.Color, size: number, long: number): void { c = this.wet(c); if (this.flashes.length < 210) this.flashes.push({ x, y, z, at: clock.value, long, size, r: c.r, g: c.g, b: c.b, kind }); }
  /** Nothing of somewhere else in the next picture. */
  clear(): void { this.flashes.length = this.shots.length = 0; for (const p of this.sparks) p.life = 0; }
  /** What burns stays behind, when everything else flies on. */
  readonly wind = new THREE.Vector3();
  ring(x: number, z: number, c: THREE.Color, size: number, long = 0.8, y = 0.06): void { c = this.wet(c); if (this.flashes.length < 210) this.flashes.push({ x, y, z, at: clock.value, long, size, r: c.r, g: c.g, b: c.b, kind: 9 }); }
  /** A shot that flies, and does something when it lands. */
  shot(x: number, y: number, z: number, tx: number, ty: number, tz: number, c: THREE.Color, wide: number, land: () => void = () => {}, speed = 9, tail = 0.32): void {
    if (this.shots.length < 200) this.shots.push({ x, y, z, tx, ty, tz, at: clock.value, long: Math.hypot(tx - x, ty - y, tz - z) / speed + 0.04, r: c.r, g: c.g, b: c.b, wide, tail, hit: false, land });
  }
  /** A ship that breaks. */
  boom(x: number, y: number, z: number, c: THREE.Color, size: number): void {
    this.flash(0, x, y, z, FIRE, 1.5 * size, 0.35); this.flash(1, x, y, z, FIRE, 0.95 * size, 1);
    this.burst(x, y, z, FIRE, 26 * size, 2.6 * size, 0.9 + 0.3 * size); this.burst(x, y, z, c, 14 * size, 1.8 * size); this.ring(x, z, FIRE, 1.6 * size, 0.7, y - 0.1);
  }

  render(dt: number): void {
    const T = clock.value, P = this.dots.geometry.attributes.position as THREE.BufferAttribute, C = this.dots.geometry.attributes.color as THREE.BufferAttribute, S = this.dots.geometry.attributes.size as THREE.BufferAttribute;
    let n = 0; const { wind } = this;
    for (const p of this.sparks) {
      if (p.life <= 0) continue;
      p.life -= dt;
      const k = Math.exp(-dt * p.drag), f = clamp(p.life / p.max);
      p.vx *= k; p.vy *= k; p.vz *= k; if (this.water) p.vy += dt * 2.6; p.x += (p.vx + wind.x) * dt; p.y += (p.vy + wind.y) * dt; p.z += (p.vz + wind.z) * dt;
      P.setXYZ(n, p.x, p.y, p.z); C.setXYZ(n, p.r * f * 2.2, p.g * f * 2.2, p.b * f * 2.2); S.setX(n, p.size * (0.5 + 0.7 * f)); n++;
    }
    this.dots.geometry.setDrawRange(0, n); this.dots.visible = n > 0; P.needsUpdate = C.needsUpdate = S.needsUpdate = n > 0;
    const { cards, beams, rings } = this;
    cards.clear(); beams.clear(); rings.clear();
    for (let i = this.flashes.length - 1; i >= 0; i--) {
      const f = this.flashes[i], u = (T - f.at) / f.long, m = f.kind === 9 ? rings : cards;
      if (u >= 1) { this.flashes[i] = this.flashes[this.flashes.length - 1]; this.flashes.pop(); continue; }
      if (f.kind !== 2) { f.x += wind.x * dt; f.y += wind.y * dt; f.z += wind.z * dt; }
      if (!m.room || u < 0) continue;
      m.set("at", f.x, f.y, f.z, f.size); m.set("tint", f.r, f.g, f.b, 1); m.set("look", u, f.kind, (f.at * 7.31) % 1, 0); m.next();
    }
    for (let i = this.shots.length - 1; i >= 0; i--) {
      const s = this.shots[i], u = (T - s.at) / s.long, a = clamp(u - s.tail), b = clamp(u), beam = s.tail >= 1;
      if (u >= 1 && !s.hit) { s.hit = true; s.land(); }
      if (beam ? T - s.at > 0.34 : u >= 1 + s.tail) { this.shots[i] = this.shots[this.shots.length - 1]; this.shots.pop(); continue; }
      if (!beams.room || !beam && b - a < 0.01) continue;
      const dx = s.tx - s.x, dy = s.ty - s.y, dz = s.tz - s.z;
      if (beam) { const v = clamp((0.34 - T + s.at) / 0.2) * (0.8 + 0.2 * Math.sin(T * 90)); beams.set("at", s.x, s.y, s.z, s.wide * (0.4 + 0.6 * v)); beams.set("to", s.x + dx * b, s.y + dy * b, s.z + dz * b); beams.set("tint", s.r, s.g, s.b, 2 + 0.98 * v); beams.next(); continue; }
      beams.set("at", s.x + dx * a, s.y + dy * a, s.z + dz * a, s.wide); beams.set("to", s.x + dx * b, s.y + dy * b, s.z + dz * b); beams.set("tint", s.r, s.g, s.b, 0.98); beams.next();
    }
    cards.done(); beams.done(); rings.done();
  }
}
export const FIRE = new THREE.Color("#ff8a35"), WHITE = new THREE.Color("#fff3da");
