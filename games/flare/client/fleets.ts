import * as THREE from "three";
import { ENGINES, makeShip } from "./art.ts";
import { ADD, Many, SHARED, VEIL, clock, screen, shared } from "./look.ts";
import type { Skin } from "./skins/skin.ts";
import { bakeModel, filmMaterial, modelMaterial, release } from "./models.ts";

/** A fleet somewhere on the map, moving or not. */
export interface Fleet {
  x: number; y: number; z: number; /** Where it looks, how far it leans over, and how far its nose is up. */ face: number; bank: number; pitch: number;
  strength: number; owner: number; size: number;
  /** How hard the engines burn: 0.4 is waiting. */ burn: number;
  /** Stretched along its way, during a jump. */ stretch: number;
  /** The star that shines on it. */ lampX: number; lampZ: number;
  /** The plate with its strength. 0 hides it, 1 has its orders, 2 is somebody else, 3 is yours and waits for you. */ marks: number;
  /** A number of its own, so that no two fleets move the same. */ seed: number;
  /** One ship of this kind instead of a fleet, and only a third of it when it broke: 0 the back, 2 the front. */ only?: number; part?: number; /** Light comes from this high. */ lampY?: number; /** How badly it is hit, 0..1. */ hurt?: number;
  /** Only a promise: it is not there yet. 0..1 is how bright. */ ghost?: number;
}
/** The numbers 0 to 9 next to each other, in the letters of the screen. */
function digits(): THREE.CanvasTexture {
  const h = 96, c = document.createElement("canvas"); c.width = h * 10; c.height = h;
  const g = c.getContext("2d")!; g.fillStyle = "#000"; g.fillRect(0, 0, c.width, h); g.fillStyle = "#fff"; g.textAlign = "center"; g.textBaseline = "alphabetic"; g.font = `900 ${h * 0.92}px ${getComputedStyle(document.documentElement).getPropertyValue("--title") || "sans-serif"}`;
  for (let i = 0; i < 10; i++) g.fillText(String(i), h * (i + 0.5), h * 0.82);
  const t = new THREE.CanvasTexture(c); t.anisotropy = 4; return t;
}
/** Which ships fly together: kind, to the side, up, forward, size. */
const FORMATION: [kind: number, x: number, y: number, z: number, size: number][][] = [
  [], [[1, 0, 0, 0.16, 0.6], [1, -0.36, 0.03, -0.2, 0.44], [1, 0.36, -0.03, -0.2, 0.44]], [[2, 0, 0, 0.06, 0.6], [1, -0.5, 0.06, -0.24, 0.42], [1, 0.5, -0.02, -0.24, 0.42]],
  [[3, 0, 0, 0.05, 0.6], [1, -0.56, 0.08, 0.02, 0.42], [1, 0.56, 0, 0.02, 0.42]], [[4, 0, 0.02, 0.02, 0.62], [2, -0.72, -0.02, -0.14, 0.4], [2, 0.72, -0.02, -0.14, 0.4], [1, -0.4, 0.16, 0.62, 0.36], [1, 0.4, 0.12, 0.62, 0.36]],
];
const SOLO = [1, 1, 2, 3, 4].map((k): [number, number, number, number, number][] => [[k, 0, 0, 0, 1]]);
/** Where the three parts of a ship have their middle, by kind: as far to the front as this. */
export const BITS = [[0, 0, 0], [-0.25, 0.05, 0.38], [-0.4, 0.15, 0.7], [-0.55, 0.05, 0.65], [-0.85, 0.2, 1.1]];
/** Breaks a ship in three: every triangle goes to the part where its middle is. */
function torn(g: THREE.BufferGeometry, kind: number): THREE.BufferGeometry[] {
  const p = g.attributes.position, nose = Array.from({ length: p.count }, (_, i) => p.getZ(i)), back = nose.reduce((a, b) => Math.min(a, b)), long = nose.reduce((a, b) => Math.max(a, b)) - back;
  return [0, 1, 2].map((part) => {
    const list: number[] = []; for (let i = 0; i < p.count; i += 3) { const u = ((nose[i] + nose[i + 1] + nose[i + 2]) / 3 - back) / long + (i % 9) * 0.008; if (Math.min(2, Math.floor((u - 0.02) * 3)) === part || (part === 0 && u < 0.02)) list.push(i, i + 1, i + 2); }
    const out = new THREE.BufferGeometry();
    for (const k of ["position", "normal", "ink"]) { const a = g.attributes[k], v = new Float32Array(list.length * a.itemSize); list.forEach((from, n) => { for (let j = 0; j < a.itemSize; j++) v[n * a.itemSize + j] = a.getComponent(from, j); }); out.setAttribute(k, new THREE.BufferAttribute(v, a.itemSize)); }
    return out.translate(0, 0, -BITS[kind][part]);
  });
}

/** Instead of a flame: bubbles that stay behind, get smaller and burst. They stay round, however long the flame would have been. */
const BUBBLES = `varying vec2 p; varying vec4 c; ${SHARED} void main() { vec2 px = vec2(length(vec2(dFdx(p.x), dFdy(p.x))), length(vec2(dFdx(p.y), dFdy(p.y)))); vec3 col = vec3(0.);
  for (int i = 0; i < 2; i++) { float f = float(i), v = p.y * 5. - t * (2.6 + f) + c.a + f * .5, id = floor(v), a = h1(id + f * 17.), age = clamp((id + .5 + t * (2.6 + f) - c.a - f * .5) / 5., 0., 1.);
    vec2 o = vec2((p.x - (a - .5) * (.5 + age)) / px.x, (fract(v) - .5) / 5. / px.y); float r = min((.2 + .3 * h1(id * 3. + f)) / px.x, .09 / px.y) * (1. - .55 * age), d = length(o) / r, e = 1.5 / r;
    col += (vec3(.3, .75, .85) * (.25 + 1.1 * d * d * d) + 1.6 * smoothstep(.4, .1, length(o / r - vec2(-.35, -.35)))) * smoothstep(1. + e, 1., d) * smoothstep(1., .75, age) * (.12 + .88 * smoothstep(1.5, 7., r)); }
  gl_FragColor = vec4(col * (.4 + c.rgb) * 1.3, 1.); }`;

export class Fleets {
  readonly obj = new THREE.Group();
  private ships: Many<"at" | "turn" | "tint" | "lamp">[]; private stars: Many<"at" | "turn" | "tint" | "lamp">[]; private bits: Many<"at" | "turn" | "tint" | "lamp">[][];
  private flames: Many<"at" | "way" | "tint">; private pips: Many<"at" | "tint">; private ghosts: Many<"at" | "turn" | "tint">[]; private spots: Many<"at" | "tint">;
  private readonly numbers = digits();
  private engines: typeof ENGINES; private flame: number;
  constructor(skin: Skin | null = null) {
    this.engines = skin?.engines ?? ENGINES; this.flame = skin?.flame ?? 1;
    const model = [0, 1, 2, 3, 4].map((s) => (s ? bakeModel(skin ? skin.ship(s) : makeShip(s)) : new THREE.BufferGeometry()));
    this.ships = [1, 2, 3, 4].map((s) => new Many(model[s], modelMaterial(skin), s === 1 ? 420 : 160, { at: 4, turn: 4, tint: 4, lamp: 4 }, 0));
    // The heroes of a film are drawn with much more detail than the ships on the map.
    this.stars = this.ships.map((m) => new Many(m.mesh.geometry, filmMaterial(skin), 16, { at: 4, turn: 4, tint: 4, lamp: 4 }, 0));
    this.bits = [1, 2, 3, 4].map((s) => torn(this.ships[s - 1].mesh.geometry, s).map((g) => new Many(g, filmMaterial(skin), 40, { at: 4, turn: 4, tint: 4, lamp: 4 }, 0)));
    this.flames = new Many(new THREE.PlaneGeometry(1, 1).translate(0, -0.5, 0), new THREE.ShaderMaterial({
      ...ADD, uniforms: shared(),
      vertexShader: "attribute vec4 at, way, tint; varying vec2 p; varying vec4 c; void main() { p = vec2(position.x * 2., -position.y); c = tint; vec3 v = normalize(cameraPosition - at.xyz), s = normalize(cross(way.xyz, v)); vec3 w = at.xyz + s * position.x * at.w * (2.6 - p.y) - way.xyz * p.y * way.w; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.); }",
      fragmentShader: skin?.bubbles ? BUBBLES : `varying vec2 p; varying vec4 c; ${SHARED} void main() { float w = abs(p.x), h = clamp(1. - p.y, 0., 1.), k = exp(-w * w * (5. + p.y * 9.)) * pow(h, 1.6), core = exp(-w * w * 38.) * h * h * h; k *= .8 + .35 * n4(vec2(p.x * .3 + c.a, p.y * .5 - t * 1.6)).r; gl_FragColor = vec4(c.rgb * k * 1.6 + vec3(1., .96, .9) * core * 2.4, 1.) * smoothstep(1., .8, w); }`,
    }), 1200, { at: 4, way: 4, tint: 4 }, 6);
    // How strong it is: a number that is as big from far away as from close by. White: it can still go somewhere.
    // In a skin a fleet hangs lower, see berth in view.ts, and its number a little higher, so that a finger on it still means its own place.
    this.pips = new Many(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
      ...VEIL, depthTest: false, uniforms: { ...shared(), scr: screen, num: { value: this.numbers } },
      vertexShader: `uniform vec3 scr; uniform float t; attribute vec4 at, tint; varying vec2 p; varying vec4 c; void main() { float on = fract(tint.a) * 10., n = floor(tint.a); vec2 h = vec2(n > 9.5 ? 34. : 24., 22.) * (on > 2.5 ? 1.06 + .06 * sin(t * 5.) : on < 1.5 ? .86 : 1.); p = position.xy * vec2(h.x / 20., 1.); c = tint; vec4 m = projectionMatrix * viewMatrix * vec4(at.xyz, 1.); vec2 o = position.xy * h; m.xy += (o + vec2(33., ${skin ? "6." : "-26."})) * scr.z / (scr.xy * .5) * m.w; gl_Position = m; }`,
      fragmentShader: `varying vec2 p; varying vec4 c; uniform sampler2D num;
        float dig(vec2 q, float d) { if (abs(q.x) > .5 || abs(q.y) > .5) return 0.; return texture2D(num, vec2((d + q.x + .5) / 10., q.y + .5)).r; }
        void main() { float n = floor(c.a), on = fract(c.a) * 10., wide = n > 9.5 ? 1.5 : 1.05; vec2 q = vec2(p.x - p.y * .16, p.y); vec2 d2 = abs(q) - vec2(wide - .32, .68) + .14; float d = length(max(d2, 0.)) + min(0., max(d2.x, d2.y)) - .14;
          float box = smoothstep(.17, .13, d), in_ = smoothstep(.03, -.01, d); vec3 ink = vec3(.012, .016, .05), face = on > 2.5 ? vec3(1.) : on < 1.5 ? c.rgb * .22 + .01 : c.rgb * .8, text = on > 2.5 ? ink : on < 1.5 ? mix(c.rgb, vec3(1.), .45) * .8 : vec3(1.);
          float edge = on > 2.5 ? smoothstep(-.09, -.05, d) : 0.; face = mix(face, c.rgb, edge); if (on < 1.5) face = mix(face, c.rgb * .7, smoothstep(-.06, -.03, d)); face *= .86 + .14 * smoothstep(-.6, -.3, p.y);
          vec2 g = vec2(q.x, p.y) / vec2(1.4, 1.5); float k = n > 9.5 ? dig(g + vec2(.235, 0.), floor(n / 10.)) + dig(g - vec2(.235, 0.), mod(n, 10.)) : dig(g, n), out_ = on > 1.5 && on < 2.5 ? n > 9.5 ? 0. : dig(g + vec2(.0, .06), n) : 0.;
          vec3 col = mix(ink, face, in_); col = mix(col, ink, out_ * .8); col = mix(col, text, clamp(k, 0., 1.)); gl_FragColor = vec4(col * box, box); }`,
    }), 300, { at: 4, tint: 4 }, 13);
    // Where a fleet will be when everything goes well: only light.
    this.ghosts = [1, 2, 3, 4].map((s) => new Many(model[s], new THREE.ShaderMaterial({
      ...ADD, uniforms: shared(),
      vertexShader: `attribute vec4 at, turn, tint; varying vec3 v, n; varying vec4 c; varying float y; void main() { float s = sin(turn.x), k = cos(turn.x); mat3 r = mat3(k, 0., -s, 0., 1., 0., s, 0., k); vec3 w = r * (position * at.w) + at.xyz; n = r * normal; v = normalize(cameraPosition - w); c = tint; y = w.y; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.); }`,
      fragmentShader: "varying vec3 v, n; varying vec4 c; varying float y; uniform float t; void main() { float rim = pow(1. - abs(dot(normalize(n), v)), 1.6); gl_FragColor = vec4((c.rgb * .75 + .25) * (.16 + .6 * rim) * c.a, 1.); }",
    }), 60, { at: 4, turn: 4, tint: 4 }, 5));
    // A soft pool of light below, so that a fleet stands out from its star.
    this.spots = new Many(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
      ...VEIL, uniforms: shared(), vertexShader: "attribute vec4 at, tint; varying vec2 p; varying vec4 c; void main() { p = position.xz; c = tint; gl_Position = projectionMatrix * viewMatrix * vec4(position * at.w + at.xyz, 1.); }",
      fragmentShader: "varying vec2 p; varying vec4 c; void main() { float r = length(p), k = exp(-r * r * 3.) * smoothstep(1., .7, r); gl_FragColor = vec4(c.rgb * k * .22 * c.a, k * .72); }",
    }), 300, { at: 4, tint: 4 }, 2);
    this.obj.add(...this.stars.map((m) => m.mesh), ...this.bits.flat().map((m) => m.mesh), this.spots.mesh, ...this.ships.map((m) => m.mesh), this.flames.mesh, this.pips.mesh, ...this.ghosts.map((m) => m.mesh));
  }

  release(): void { release(this.obj); this.numbers.dispose(); }
  dispose(): void { this.obj.removeFromParent(); this.release(); }

  draw(list: Iterable<Fleet>, color: (o: number) => THREE.Color, plates = true): void {
    const T = clock.value, { flames, pips, spots } = this;
    for (const m of this.ships) m.clear(); for (const m of this.stars) m.clear(); for (const m of this.ghosts) m.clear(); for (const b of this.bits) for (const m of b) m.clear();
    flames.clear(); pips.clear(); spots.clear();
    for (const f of list) {
      if (f.size <= 0.02) continue;
      const c = color(f.owner), s = Math.sin(f.face), k = Math.cos(f.face), solo = f.only ? SOLO[f.only] : null, kinds = solo ?? FORMATION[Math.min(4, f.strength)];
      if (f.only && f.part !== undefined) { const m = this.bits[f.only - 1][f.part]; if (m.room) { m.set("at", f.x, f.y, f.z, f.size); m.set("turn", f.face, -f.pitch, f.bank, 0); m.set("tint", c.r, c.g, c.b, 0.8); m.set("lamp", f.lampX, f.lampY ?? 0.1, f.lampZ, f.hurt ?? 0.9); m.next(); } continue; }
      if (f.ghost) { for (const [kind, dx, dy, dz, size] of kinds) { const m = this.ghosts[kind - 1]; if (!m.room) continue; const x0 = dx * f.size, z0 = dz * f.size; m.set("at", f.x + x0 * k + z0 * s, f.y + dy * f.size + 0.05 * Math.sin(T * 1.7 + dx * 3), f.z - x0 * s + z0 * k, size * f.size); m.set("turn", f.face); m.set("tint", c.r, c.g, c.b, f.ghost); m.next(); } continue; }
      if (spots.room && f.marks) { spots.set("at", f.x, 0.03, f.z, 0.95 * f.size); spots.set("tint", c.r, c.g, c.b, 1); spots.next(); }
      kinds.forEach(([kind, dx, dy, dz, size], n) => {
        const m = (solo ? this.stars : this.ships)[kind - 1];
        if (!m.room) return;
        const w = T * (0.8 + n * 0.13) + f.seed * 5 + n * 1.9, sway = solo ? 0 : 1, z0 = (dz + Math.sin(w * 0.7) * 0.03 * sway) * (1 + f.stretch * 0.4) * f.size, x0 = (dx + Math.sin(w) * 0.02 * sway) * f.size, y0 = (dy + Math.sin(w * 1.3) * 0.025 * sway) * f.size - Math.sin(f.bank) * x0;
        const x = f.x + x0 * k + z0 * s, z = f.z - x0 * s + z0 * k, y = f.y + y0 + Math.sin(f.pitch) * z0, g = size * f.size, bank = f.bank + Math.sin(w) * 0.05 * sway;
        m.set("at", x, y, z, g); m.set("turn", f.face, -f.pitch, bank, f.stretch); m.set("tint", c.r, c.g, c.b, 1); m.set("lamp", f.lampX, f.lampY ?? 0.1, f.lampZ, solo ? f.hurt ?? 0 : 0); m.next();
        for (const [ex, ey, ez, er] of this.engines[kind]) {
          if (!flames.room || !this.flame) break;
          const X = ex * g * Math.cos(bank), Y = ey * g + ex * g * Math.sin(bank), Z = ez * g * (1 + f.stretch), long = er * g * (3 + 9 * f.burn) * (0.9 + 0.1 * Math.sin(T * 37 + ex * 9 + f.seed));
          flames.set("at", x + X * k + Z * s, y + Y + Math.sin(f.pitch) * Z, z - X * s + Z * k, er * g * (0.95 + 0.25 * f.burn)); flames.set("way", s, Math.sin(f.pitch), k, long * (1 + f.stretch * 2)); const l = this.flame; flames.set("tint", (c.r * 0.7 + 0.2) * l, (c.g * 0.7 + 0.2) * l, (c.b * 0.7 + 0.25) * l, f.seed); flames.next();
        }
      });
      if (f.marks && plates && pips.room) { pips.set("at", f.x, f.y, f.z, 1); pips.set("tint", c.r, c.g, c.b, Math.min(99, f.strength) + f.marks * 0.1 + 0.02); pips.next(); }
    }
    for (const m of [...this.ships, ...this.stars, ...this.ghosts, ...this.bits.flat(), flames, pips, spots]) m.done();
  }
}
