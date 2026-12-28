import * as THREE from "three";
import { software } from "../../../core/client/device.ts";
import { AROUND, LAND, PLANETS, SIZE, distance, isOpen } from "../map.ts";
import { BIT, BUILD, type Cells, type Improvement } from "../rules.ts";
import { makeBuilding, type Kind } from "./art.ts";
import { ADD, FLOOR, LIGHT, Many, SHARED, X, Z, clamp, clock, ease, grainMap, mix, pop, shared } from "./look.ts";
import { bakeModel, bodyMaterial, modelMaterial } from "./models.ts";
import type { Place, Skin } from "./skins/skin.ts";

/** Each kind of star is different in kind, not only in colour. */
interface Kin { size: number; color: THREE.Color; /** Towards the edge of the ball. */ edge: THREE.Color; /** How bright the surface is. */ power: number; /** Dark spots, 0..1. */ spots: number; /** How deep the grains are. */ grain: number; /** How far the light reaches, and how strong. */ wide: number; halo: number; /** Arcs of fire. */ arcs: number }
const KINDS: Record<number, Kin> = {
  [LAND.SUN]: { size: 0.4, color: new THREE.Color("#ffb52e"), edge: new THREE.Color("#f2560a"), power: 1.08, spots: 0.25, grain: 1, wide: 2.7, halo: 1, arcs: 1 },
  [LAND.NEBULA]: { size: 0.25, color: new THREE.Color("#ff9fdc"), edge: new THREE.Color("#c8327f"), power: 1.05, spots: 0, grain: 0.5, wide: 3.1, halo: 0.8, arcs: 0 },
  [LAND.GIANT]: { size: 0.54, color: new THREE.Color("#a9d2ff"), edge: new THREE.Color("#2468f2"), power: 1.2, spots: 0, grain: 0.55, wide: 3.3, halo: 1.35, arcs: 2 },
  [LAND.DWARF]: { size: 0.27, color: new THREE.Color("#e8431c"), edge: new THREE.Color("#8c0f0c"), power: 0.82, spots: 1, grain: 0.8, wide: 2.3, halo: 0.6, arcs: 0 },
};
/** A sun that somebody cooled down. */
const FROST: Kin = { size: 0.4, color: new THREE.Color("#d6f2ff"), edge: new THREE.Color("#58b4e8"), power: 1, spots: 0, grain: 0.4, wide: 2.4, halo: 0.7, arcs: 0 };
/** Nebulas and dwarfs are small lights in space. As a model in a skin they need more room to be recognised. */
const SMALL = 1.35;
export const starSize = (land: number): number => KINDS[land]?.size ?? 0.3;
export const ORBITS = [0.66, 0.84, 0.99];
/** Colours of planets: two of the ground, and whether it has stripes. */
const PALETTES: [string, string, number][] = [["#8fa7b8", "#4c5a70", 0], ["#3f8fd0", "#58b06a", 0], ["#d8b48a", "#a0623c", 1], ["#b98ac8", "#6a4a9a", 1], ["#d8e4ea", "#86a8bc", 0], ["#c06a48", "#6e3426", 0], ["#e8c878", "#b87a3a", 1]];
const WORLDS = PALETTES.map(([a, b, stripes]) => ({ a: new THREE.Color(a), b: new THREE.Color(b), stripes }));
const PLACE: Record<number, Place> = { [LAND.SUN]: "sun", [LAND.NEBULA]: "nebula", [LAND.GIANT]: "giant", [LAND.DWARF]: "dwarf" };
const PARTS: Record<Improvement, Kind> = { mine: "mine", shield: "shield", fort: "fort", gate: "gate" };

interface World { i: number; radius: number; angle: number; speed: number; size: number; look: number; built: Improvement | null; born: number }
/** The place where a film has its set: one star becomes huge, the ones around it leave, and the rest is far away in the dark. */
export interface Set3 { at: number; /** Where it hangs, and how big it is. */ x: number; y: number; z: number; r: number; /** It rolls by below the ships: around which line, and how fast. */ ax: number; az: number; spin: number; since: number; /** Everything this close to it is gone. */ clear: number }

/** Every star, its light, its planets and what is built there. */
export class Stars {
  readonly obj = new THREE.Group();
  private balls: Many<"at" | "tint" | "edge" | "kin">; private halos: Many<"at" | "tint" | "edge" | "look">; private worlds: Many<"at" | "a" | "b">; private orbits: Many<"at">; private gas: Many<"at" | "tint">; private domes: Many<"at" | "tint">; private fires: Many<"at" | "look">; private ghosts: Many<"at" | "tint">;
  private built: Record<Kind, Many<"at" | "turn" | "tint" | "lamp">>;
  private planets: World[] = [];
  private cores: { i: number; born: number }[] = [];
  private shields: { i: number; born: number; strong: boolean }[] = [];
  private born = new Map<string, number>();
  private key = "";
  private land: ArrayLike<number> = [];
  private color: (o: number) => THREE.Color = () => new THREE.Color();
  private owners: ArrayLike<number> = [];
  /** How far each sun has swollen: 0 calm, 1 about to burst. */
  heat = new Float32Array(SIZE); private shown = new Float32Array(SIZE); private beat = new Float32Array(SIZE);
  /** How big each star is, for a sun that collapses. */
  scale = new Float32Array(SIZE).fill(1);
  /** How much light each star gives. Everything else goes darker when there is something to look at. */
  bright = new Float32Array(SIZE).fill(1); private lit = new Float32Array(SIZE).fill(1);
  /** Systems that burnt: the star is a coal, and its planets are gone. */
  burnt: ReadonlySet<number> = new Set(); private ash = new Float32Array(SIZE);
  /** Suns that somebody cooled down for good. */
  frost: ReadonlySet<number> = new Set(); private cold = new Float32Array(SIZE);
  /** Where suns burst in this match. What is left of them glows until the end. */
  scars: ReadonlySet<number> = new Set();
  /** The time at which a front of fire arrived, and where it came from. The planets fly away, and the star goes white and then black. */
  struck = new Map<number, { at: number; x: number; z: number }>();
  /** Shields that hold against that front light up. */
  held = new Map<number, number>();
  /** Planets are only drawn around this place, and from close by. */
  pointer = -1; near = 0; private show = new Float32Array(SIZE);
  /** A defence station on the stage of a battle, when no fleet protects a system. */
  station: { x: number; y: number; z: number; size: number; owner: number; shield: boolean } | null = null;
  set: Set3 | null = null; private last: Set3 = { at: -1, x: 0, y: 0, z: 0, r: 1, ax: 0, az: 1, spin: 0, since: 0, clear: 0 }; /** 1 while a film has its set. */ staged = 0; private roll = { value: new THREE.Vector4(0, 0, 1, 0) };
  /** The light of the star below a battle. */ readonly glow = new THREE.Color();
  private c = new THREE.Color(); private e = new THREE.Color();

  /** In a skin a place is a model instead of a ball of fire. */
  private bodies: Record<Place | "hot", Many<"at" | "turn" | "tint" | "state">> | null = null; private spots: Many<"at" | "turn" | "tint" | "lamp"> | null = null;
  constructor(private skin: Skin | null = null) {
    const card = new THREE.PlaneGeometry(2, 2);
    // A star is one flat card that looks at the camera, and every pixel works out where it hits the ball. So it is perfectly round from any distance.
    const FACE = "vec3 V = cameraPosition - at.xyz; float D = length(V); V /= D; vec3 R = normalize(cross(vec3(0., 1., 0.), V)), U = cross(V, R);";
    this.balls = new Many(card, new THREE.ShaderMaterial({
      uniforms: { ...shared(), gr: grainMap, roll: this.roll },
      vertexShader: `attribute vec4 at, tint, edge, kin; varying vec2 p; varying vec3 w; varying vec4 c, e, k; flat varying vec4 b; void main() { ${FACE} p = position.xy * 1.02; c = tint; e = edge; k = kin; b = at; float s = at.w / sqrt(max(.002, 1. - at.w * at.w / (D * D))); w = at.xyz + (R * p.x + U * p.y) * s - cameraPosition; gl_Position = projectionMatrix * viewMatrix * vec4(w + cameraPosition, 1.); }`,
      fragmentShader: `varying vec2 p; varying vec3 w; varying vec4 c, e, k; flat varying vec4 b; uniform sampler2D gr; uniform vec4 roll; ${SHARED}
        // k: a number of its own, spots, depth of the grains, frost. e.a: how far it has swollen. c.a: light.
        vec4 skin(vec3 o, vec3 w, float s, vec2 go) { return texture2D(gr, o.yz * s + go) * w.x + texture2D(gr, o.zx * s + go.yx) * w.y + texture2D(gr, o.xy * s - go) * w.z; }
        void main() {
          if (dot(p, p) > 1.) discard; vec3 d = normalize(w), m0 = cameraPosition - b.xyz; float h = dot(m0, d), q = sqrt(max(0., h * h - dot(m0, m0) + b.w * b.w)); vec3 n = normalize(m0 + d * (-h - q)); float mu = clamp(-dot(n, d), 0., 1.), own = fract(k.x + 1.), near = max(0., b.w - 1.) * step(k.x, 0.);
          // Every star turns around its own axis.
          float a1 = own * 6.28, a2 = own * 17.; vec3 ax = normalize(vec3(sin(a1) * .6, 1., cos(a2) * .6)); float wd = a2 + t * .05; if (k.x < 0.) { ax = roll.xyz; wd = roll.w; } float cs = cos(wd), sn = sin(wd); vec3 o = n * cs + cross(ax, n) * sn + ax * dot(ax, n) * (1. - cs);
          float hot = e.a; vec3 B = pow(abs(o), vec3(5.)); B /= B.x + B.y + B.z;
          // Boiling: the skin slides over itself twice, and fades from one to the other.
          vec4 flow = n4(o.xy * .23 + o.z * .17 + k.x + t * .004); vec2 f = (flow.rg - .5) * .34; float p1 = fract(t * .11 + k.x), p2 = fract(p1 + .5), m = abs(p1 * 2. - 1.), S = (.62 - .2 * min(1., hot)) * (1. + near * .19);
          vec4 g = mix(skin(o, B, S, f * p1 + own), skin(o, B, S, f * p2 + own + .37), m);
          // From close by: the big cells, with smaller ones in them.
          if (near > 0.) { vec4 h2 = skin(o, B, S * .27, f * .4 + own), h3 = skin(o, B, S * 3.1, vec2(own)); g = vec4(g.r * (.55 + .5 * h3.r), g.g * (.5 + .7 * h2.g), h2.b, mix(g.a, h2.a, .5)); }
          float cell = mix(1., .34 + .66 * g.r, k.z), big = mix(1., .6 + .5 * g.g, k.z), spot = g.b * k.y * smoothstep(.95, .5, abs(dot(ax, n)));
          float v0 = cell * big * (.86 + .3 * g.a) * (1. - .82 * spot);
          float limb = pow(mu, .52);
          // From dark to hot: the seams, the edge colour, the colour itself, and almost white in the middle. The brightness goes through these colours, so nothing turns pink.
          float x = (.02 + 1.02 * pow(mu, .7)) * (.46 + .62 * v0); vec3 hotc = mix(mix(c.rgb, vec3(1., .97, .88), .62), c.rgb + vec3(.12, .2, .03), k.y);
          vec3 col = mix(e.rgb * .3, e.rgb, smoothstep(.06, .36, x)); col = mix(col, c.rgb, smoothstep(.3, .62, x)); col = mix(col, hotc, smoothstep(.6, .98, x));
          col *= .82 + .36 * limb;
          // The thin bright skin at the edge, where you look along it.
          col += mix(e.rgb, c.rgb, .4) * pow(1. - mu, 3.2) * .55;
          // A sun that will burst: dark crust with white fire in the cracks.
          if (hot > .02) { float net = 1. - smoothstep(.02, .34 + .1 * sin(t * 3. + o.y * 5.), g.g), vein = pow(1. - g.r, 3.), h = min(1., hot); col = mix(col, e.rgb * (.42 + .5 * g.a) * (.5 + .7 * limb), h * .72); col = mix(col, vec3(1., .3, .03), vein * h * .9); col = mix(col, vec3(1.3, .8, .28), clamp(net * h * 1.3, 0., 1.)); }
          // Frost: clear plates with white seams.
          if (k.w > .01) { float seam = 1. - smoothstep(.0, .26, g.g), fine = 1. - smoothstep(.0, .3, g.r); vec3 ice = mix(vec3(.2, .5, .74), vec3(.72, .93, 1.), .25 + .55 * limb * g.a) + vec3(.9, 1., 1.) * (seam * .75 + fine * .12); col = mix(col, ice * (.55 + .5 * limb), k.w); }
          col = max(vec3(0.), col) * c.a; float top = max(col.r, max(col.g, col.b)); gl_FragColor = vec4(col * min(1., 1.35 / max(top, .001)), 1.);
        }`,
    }), 480, { at: 4, tint: 4, edge: 4, kin: 4 }, 0);
    this.halos = new Many(card, new THREE.ShaderMaterial({
      ...ADD, uniforms: shared(),
      vertexShader: `attribute vec4 at, tint, edge, look; varying vec2 p; varying vec4 c, e, k; void main() { ${FACE} p = position.xy * edge.a; c = tint; e = edge; k = look; float s = at.w / sqrt(max(.002, 1. - at.w * at.w / (D * D))) * (1. - .12 * at.w / D); gl_Position = projectionMatrix * viewMatrix * vec4(at.xyz + V * at.w * .12 + (R * p.x + U * p.y) * s, 1.); }`,
      fragmentShader: `varying vec2 p; varying vec4 c, e, k; ${SHARED}
        // p in sizes of the star. k: a number of its own, arcs, how far it has swollen, a bright lens. e.a: how far the card goes. c.a: light.
        void main() {
          float r = length(p), R = e.a; if (r > R) discard; float a = atan(p.y, p.x) / 6.2831853, hot = k.z, d = max(0., r - 1.), out_ = smoothstep(R, R * .45, r);
          // Tongues of fire that leave the edge, long ones and short ones.
          float n1 = n4(vec2(a * 2. + k.x, d * .16 - t * (.012 + .03 * hot) + k.x)).r, n2 = n4(vec2(a * 5. - k.x, d * .3 - t * (.03 + .06 * hot))).g, n3 = n4(vec2(a * 9. + k.x * 3., d * .22 - t * .05)).b;
          float len = .05 + (.62 + .5 * hot) * pow(smoothstep(.34, .85, n1), 1.6) + .2 * n2 * n2, tongue = exp(-d / len * 1.7) * (.2 + 1.7 * n3 * n3 + .5 * n2);
          float skin = exp(-abs(r - 1.) * (r < 1. ? 34. : 13.)), wide = exp(-d * 1.25) * .07 + exp(-d * 3.4) * .17;
          vec3 warm = mix(e.rgb, c.rgb, .45), col = warm * tongue * step(.965, r) * .85 + mix(c.rgb, vec3(1., .97, .9), .35) * skin * .75 + c.rgb * wide * step(.97, r) * (.7 + .5 * n1);
          // Arcs: loops of fire that stand on the edge.
          for (int i = 0; i < 3; i++) {
            float f = float(i), on = clamp(k.y - f, 0., 1.); if (on <= 0.) break; float at0 = (k.x * 7. + f * 2.17) + sin(t * .05 + f + k.x * 9.) * .35, life = .55 + .45 * sin(t * (.22 + .07 * f) + k.x * 40. + f * 2.); vec2 u = vec2(cos(at0), sin(at0)), s = vec2(-u.y, u.x); vec2 q = vec2(dot(p, u) - .97, dot(p, s)); q.x /= 1.25 + .5 * hot;
            float rad = (.17 + .1 * fract(k.x * 13. + f * .37)) * (1. + 1.1 * hot) * (.7 + .4 * life), ring = abs(length(q) - rad), th = .022 + .02 * hot; col += mix(warm, vec3(1., .9, .7), .35) * (exp(-ring * ring / (th * th)) * 1.5 + exp(-ring * 16.) * .35) * step(0., q.x) * step(.97, r) * life * on * (.55 + .8 * n4(vec2(atan(q.y, q.x) * .5 + t * .06, f + k.x)).r);
          }
          // Only very bright stars: a soft line of light through the lens.
          col += c.rgb * k.w * (exp(-abs(p.y) * 26.) * exp(-abs(p.x) * 1.15) * .5 + exp(-abs(p.x) * 34.) * exp(-abs(p.y) * 2.1) * .22) * step(.9, r);
          col *= c.a * out_; float top = max(col.r, max(col.g, col.b)); gl_FragColor = vec4(col / (1. + top * .75), 1.);
        }`,
    }), 480, { at: 4, tint: 4, edge: 4, look: 4 }, 3);
    // Arcs of fire from a sun that will burst to the systems it is going to take. They get there in the last round.
    this.fires = new Many(new THREE.PlaneGeometry(1, 1, 1, software ? 8 : 18).translate(0, 0.5, 0), new THREE.ShaderMaterial({
      ...ADD, uniforms: shared(), side: THREE.DoubleSide,
      vertexShader: `attribute vec4 at, look; varying vec2 p; varying vec4 k; vec3 way(float u) { vec2 d = at.zw - at.xy; float l = length(d); vec2 s = vec2(-d.y, d.x) / l; float b = 4. * u * (1. - u); return vec3(at.xy + d * u + s * b * look.w * .32, .1 + b * (.3 + .16 * look.z)).xzy; }
        void main() { float u = position.y; p = vec2(position.x * 2., u); k = look; vec3 m = way(u), n = normalize(way(u + .02) - way(u - .02)), s = normalize(cross(n, cameraPosition - m)); gl_Position = projectionMatrix * viewMatrix * vec4(m + s * position.x * (.34 + .22 * look.x), 1.); }`,
      fragmentShader: `varying vec2 p; varying vec4 k; ${SHARED} void main() { float w = abs(p.x), end = k.x, u = p.y; vec4 n = n4(vec2(p.x * .22 + k.y, u * .9 - t * .22 + k.y)); float core = exp(-pow(abs(p.x + (n.r - .5) * 1.3), 2.) * (16. - 8. * n.g)), on = smoothstep(end, end - .3, u) * smoothstep(.3, .46, u); gl_FragColor = vec4((vec3(1., .33, .06) * core + vec3(1., .85, .5) * pow(core, 4.)) * on * (.5 + n.b * 1.3) * k.z * smoothstep(1., .7, w), 1.); }`,
    }), 60, { at: 4, look: 4 }, 4);
    // What is left where a sun burst: a thin shell of coloured gas with a tiny white star.
    this.ghosts = new Many(card, new THREE.ShaderMaterial({
      ...ADD, uniforms: shared(),
      vertexShader: "attribute vec4 at, tint; varying vec2 p; varying float k; void main() { p = position.xy; k = tint.x; vec3 w = at.xyz + vec3(position.x, 0., -position.y) * at.w; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.); }",
      fragmentShader: `varying vec2 p; varying float k; ${SHARED} void main() { float r = length(p); if (r > 1.) discard; vec4 a = n4(p * .32 + k), b = n4(p * .8 + a.rg * .3 - k + t * .003); float w = r + (a.r - .5) * .42, shell = exp(-pow(abs(w - .56) * 6.5, 2.)), inner = exp(-pow(abs(w - .36) * 7., 2.)), wisp = pow(b.b, 2.2); vec3 col = (${skin?.water ? "vec3(.16, .52, .55) * shell * .7 + vec3(.8, .22, .06) * inner * .45" : "vec3(1., .34, .1) * shell + vec3(.12, .5, .62) * inner * .8"}) * (.12 + 1.5 * wisp) + vec3(.8, .92, 1.) * (exp(-r * 70.) * 3. + exp(-r * 22.) * .3) * (.8 + .2 * sin(t * 5. + k * 9.)); gl_FragColor = vec4(col * smoothstep(1., .75, r) * .8, 1.); }`,
    }), 40, { at: 4, tint: 4 }, 1);
    this.worlds = new Many(new THREE.SphereGeometry(1, software ? 8 : 14, software ? 6 : 10), new THREE.ShaderMaterial({
      uniforms: shared(),
      vertexShader: "attribute vec4 at, a, b; varying vec3 n, o, v, l; varying vec4 c, d; void main() { n = normal; o = normal + at.xyz; c = a; d = b; vec3 p = position * at.w + at.xyz; l = normalize(vec3(b.w - at.x, .04, a.w - at.z)); v = normalize(cameraPosition - p); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }",
      fragmentShader: `varying vec3 n, o, v, l; varying vec4 c, d; ${SHARED}
        void main() {
          float stripes = step(d.r, -.5); vec3 two = vec3(d.r + stripes * 2., d.g, d.b);
          vec4 a = n4(stripes > .5 ? vec2(o.y * .9, o.x * .04) : vec2(o.x + o.z * .6, o.y + o.z * .4) * .33);
          vec3 ground = mix(c.rgb, two, smoothstep(.42, .58, a.r)) * (.7 + .6 * a.b);
          float day = smoothstep(-.15, .5, dot(n, l)), rim = pow(max(0., 1. - max(0., dot(n, v))), 2.6);
          gl_FragColor = vec4(ground * (vec3(1.5, 1.28, 1.) * day + vec3(.05, .09, .19)) + mix(vec3(.12, .24, .5), vec3(.9, .8, .7), day) * rim * .5, 1.);
        }`,
    }), SIZE * ORBITS.length, { at: 4, a: 4, b: 4 }, 0);
    this.orbits = new Many(new THREE.RingGeometry(0.985, 1, 40).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
      ...ADD, vertexShader: "attribute vec4 at; varying float a; void main() { a = at.y; vec3 p = position * at.w; gl_Position = projectionMatrix * viewMatrix * vec4(p.x + at.x, .02, p.z + at.z, 1.); }", fragmentShader: "varying float a; void main() { gl_FragColor = vec4(vec3(.28, .4, .62) * .3 * a, 1.); }",
    }), SIZE * ORBITS.length, { at: 4 }, 1);
    // Clouds around young stars.
    this.gas = new Many(card, new THREE.ShaderMaterial({
      ...FLOOR, uniforms: { ...shared(), dim: this.dim },
      vertexShader: "attribute vec4 at, tint; varying vec2 p; varying vec4 c; void main() { p = position.xy; c = tint; vec4 m = viewMatrix * vec4(at.xyz, 1.); m.xy += position.xy * at.w; gl_Position = projectionMatrix * m; }",
      fragmentShader: `varying vec2 p; varying vec4 c; uniform float dim; ${SHARED}
        void main() { float r = length(p); vec4 a = n4(p * .3 + c.a + vec2(t * .004, 0.)), b = n4(p * .8 + a.rg * .3 + c.a * 3.); float k = smoothstep(.3, .8, a.r * .6 + b.g * .5 + (.55 - r) * .5) * smoothstep(1., .5, r); gl_FragColor = vec4(c.rgb * k * (.1 + .5 * b.r * b.b), k * .3) * dim; }`,
    }), 500, { at: 4, tint: 4 }, -3);
    this.domes = new Many(new THREE.SphereGeometry(1, 26, 12, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.ShaderMaterial({
      ...ADD, side: THREE.DoubleSide, uniforms: shared(),
      vertexShader: "attribute vec4 at, tint; varying vec3 n, v; varying vec4 c; void main() { n = normal; c = tint; vec3 p = position * vec3(at.w, at.w * .8, at.w) + at.xyz; v = normalize(cameraPosition - p); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }",
      fragmentShader: `varying vec3 n, v; varying vec4 c; ${SHARED}
        // Alpha is how much it shines, and more than 2 is a shield that fights back.
        void main() { float war = max(0., c.a - 2.), rim = pow(max(0., 1. - abs(dot(n, v))), 2.6); vec2 q = vec2(atan(n.z, n.x) * 3., n.y * 5.); q.x += step(1., mod(q.y, 2.)) * .5; vec2 g = abs(fract(q) - .5); float cell = smoothstep(.4, .5, max(g.x, g.y));
          float foot = smoothstep(.16, 0., n.y), sweep = pow(.5 + .5 * sin(n.y * 5. - t * 1.6), 8.);
          gl_FragColor = vec4((c.rgb * .8 + .2) * (rim * .75 + cell * .06 + foot * .7 + sweep * .05) * min(c.a, 1.4) + vec3(.35, .75, 1.) * war * (rim * 2.2 + cell * (.5 + .5 * n4(q * .1 + t * .2).r) + foot), 1.); }`,
    }), 160, { at: 4, tint: 4 }, 4);
    this.built = Object.fromEntries((["core", "mine", "shield", "fort", "gate"] as Kind[]).map((k) => [k, new Many(bakeModel(skin ? skin.building(k) : makeBuilding(k).obj), modelMaterial(skin), k === "core" ? 24 : 200, { at: 4, turn: 4, tint: 4, lamp: 4 }, 0)])) as never;
    this.obj.add(this.orbits.mesh, this.ghosts.mesh, this.balls.mesh, this.worlds.mesh, this.gas.mesh, this.halos.mesh, this.fires.mesh, this.domes.mesh, ...Object.values(this.built).map((m) => m.mesh));
    if (skin) {
      this.bodies = Object.fromEntries((["sun", "nebula", "giant", "dwarf", "hot"] as const).map((k) => [k, new Many(bakeModel(k === "hot" ? skin.hot() : skin.place(k)), bodyMaterial(skin), k === "hot" ? 60 : SIZE, { at: 4, turn: 4, tint: 4, state: 4 }, 0)])) as never;
      this.spots = new Many(bakeModel(skin.spot()), modelMaterial(skin), SIZE * ORBITS.length, { at: 4, turn: 4, tint: 4, lamp: 4 }, 0);
      this.obj.add(this.spots.mesh, ...(Object.values(this.bodies!) as Many<"at">[]).map((m) => m.mesh));
    }
  }
  private dim = { value: 1 };

  update(land: ArrayLike<number>, owners: ArrayLike<number>, builds: Cells, color: (o: number) => THREE.Color): void {
    this.land = land; this.owners = owners; this.color = color;
    let key = ""; for (let i = 0; i < SIZE; i++) key += land[i] * 32 + builds[i] + ",";
    if (key === this.key) return;
    const first = !this.key; this.key = key;
    const now = clock.value - (first ? 9 : 0), alive = new Set<string>(), birth = (id: string) => { alive.add(id); let b = this.born.get(id); if (b === undefined) this.born.set(id, (b = now)); return b; };
    this.planets = []; this.cores = []; this.shields = [];
    this.gas.clear();
    for (let i = 0; i < SIZE; i++) {
      if (!isOpen(land[i])) { this.scale[i] = 1; continue; }
      const core = !!(builds[i] & BUILD.CORE), kinds = (Object.keys(BIT) as Improvement[]).filter((k) => builds[i] & BIT[k]);
      if (core) this.cores.push({ i, born: birth(`${i}core`) });
      if (builds[i] & (BUILD.SHIELD | BUILD.FORT)) this.shields.push({ i, born: birth(`${i}dome`), strong: !!(builds[i] & BUILD.FORT) });
      for (let p = 0; p < PLANETS[land[i]]; p++) {
        const radius = ORBITS[p] + (land[i] === LAND.GIANT ? 0.14 : 0), built = kinds[p] ?? null;
        this.planets.push({ i, radius, angle: (i * 2.4 + p * 2.1) % 6.28, speed: 0.16 / radius, size: 0.06 + ((i * 7 + p * 5) % 5) * 0.012, look: (i * 3 + p) % WORLDS.length, built, born: built ? birth(`${i}${built}`) : -9 });
      }
      if (land[i] === LAND.NEBULA && !this.skin) for (let k = 0; k < (software ? 1 : 3); k++) {
        const a = i * 1.7 + k * 2.3; this.c.set(["#ff5fb0", "#8a5cff", "#38c6c0"][(i + k) % 3]);
        this.gas.set("at", X(i) + Math.cos(a) * 0.35 * k, 0.1 + 0.12 * k, Z(i) + Math.sin(a) * 0.35 * k, 1.15 - k * 0.12); this.gas.set("tint", this.c.r, this.c.g, this.c.b, (i * 0.37 + k * 0.29) % 1); this.gas.next();
      }
    }
    this.gas.done();
    for (const id of this.born.keys()) if (!alive.has(id)) this.born.delete(id);
  }

  /** How much of a system is there while a film has its set, and how much light it still has. */
  private size(i: number): number { const s = this.last; return !this.staged || i === s.at ? 1 : 0.6 * clamp((Math.hypot(X(i) - s.x, Z(i) - s.z) - s.clear) / 1.2); }
  private far(i: number): number { return !this.staged || i === this.last.at ? 1 : mix(1, 0.1 + 0.12 * clamp(1 - (distance(i, this.last.at) - 3) / 8), this.staged); }

  private view = new THREE.Frustum();
  private clip = new THREE.Matrix4();
  private bounds = new THREE.Sphere();
  private visible(x: number, y: number, z: number, radius: number): boolean {
    this.bounds.center.set(x, y, z);
    this.bounds.radius = radius + 0.001; // Allow for rounding in the vertex shader.
    return this.view.intersectsSphere(this.bounds);
  }

  render(dt: number, camera: THREE.PerspectiveCamera): void {
    const T = clock.value, { c, e, balls, halos, worlds, orbits, domes, fires, ghosts } = this;
    for (const m of this.every()) m.clear();
    if (this.set) this.last = this.set;
    this.staged = Number(!!this.set); { const s = this.last; this.roll.value.set(s.ax, 0, s.az, (T - s.since) * s.spin + 1); } this.dim.value = 1 - 0.75 * this.staged;
    for (let i = 0; i < SIZE; i++) {
      const s0 = KINDS[this.land[i]];
      if (!s0) continue;
      const k8 = 1 - Math.exp(-dt * 5), cold = (this.cold[i] += (Number(this.frost.has(i)) - this.cold[i]) * k8), s = cold > 0.5 ? FROST : s0;
      const hot = (this.shown[i] += (this.heat[i] - this.shown[i]) * (1 - Math.exp(-dt * 3))), x = X(i), z = Z(i), big = this.scale[i] * this.size(i), mine = this.owners[i] > 0;
      const close = this.pointer >= 0 && distance(i, this.pointer) < 2 ? 1 : 0; this.show[i] += (Math.max(close, this.near) - this.show[i]) * k8;
      if (big <= 0.01) continue;
      const blow = this.struck.get(i), since = blow ? T - blow.at : 99, white = blow ? Math.exp(-since * 5) : 0, ash = (this.ash[i] += (Number(this.burnt.has(i)) - this.ash[i]) * (1 - Math.exp(-dt * 3)));
      const lit = (this.lit[i] += (this.bright[i] - this.lit[i]) * k8) * (1 - 0.72 * ash) * this.far(i) * (1 + white * 3);
      // The closer to the end, the faster it beats: once, twice, and then without a pause.
      this.beat[i] += dt * (hot > 0.9 ? 2.5 : hot > 0.55 ? 1.25 : 0.62); const b = this.beat[i] % 1, thump = hot > 0.02 ? (Math.exp(-b * 7) + 0.6 * Math.exp(-Math.max(0, b - 0.22) * 9) * Number(b > 0.22)) * Math.min(1, hot) : 0;
      const hero = this.staged > 0 && i === this.last.at, at = this.last, y0 = hero ? at.y : 0.05;
      const r = hero ? at.r : mix(s.size * (mine ? 0.92 : 0.74), Math.max(0.62, s.size * 1.15) + 0.14 * hot, Math.min(1, hot)) * big * (1 + 0.11 * thump) * (0.94 + ((i * 13) % 7) * 0.02) * (1 - 0.35 * ash) * (1 + white * 0.4), own = (i * 0.317) % 1;
      c.copy(s === s0 && this.land[i] === LAND.SUN ? SUNS[(i * 7) % SUNS.length] : s.color); e.copy(s.edge);
      if (!mine && hot < 0.02 && !hero) { const g = (c.r + c.g + c.b) / 3; c.lerp(GREY.setRGB(g * 0.95, g, g * 1.12), 0.3); e.lerp(GREY.setRGB((e.r + e.g + e.b) / 3, (e.r + e.g + e.b) / 3, (e.r + e.g + e.b) / 2.6), 0.3); }
      if (hot > 0.02) { { const k = Math.min(1, hot * 6); c.lerp(HOT, k); e.lerp(BLOOD, k); } } if (ash > 0.02) { c.lerp(COAL, ash); e.lerp(CINDER, ash); } if (white > 0.02) { c.lerp(PALE, white); e.lerp(PALE, white); }
      const power = s.power * (mine || hot > 0.02 ? 1.12 : 0.54) * lit * (1 + 0.35 * thump), wide = (s.wide + hot * (big > 1.04 && !this.staged ? 2.2 : 1)) * (ash > 0.5 ? 0.6 : 1);
      if (hero) this.glow.copy(c).lerp(PALE, 0.25);
      if (this.skin) this.body(i, x, y0, z, r * (hero ? 1 : 1.35 * (s0.size < 0.3 ? mix(SMALL, 1, Math.min(1, hot)) : 1)), hot, ash, cold, mix(0.45, 1, Math.min(1, lit)) * (1 + white * 1.5 * (1 - Math.min(1, hot))), hero);
      else { balls.set("at", x, y0, z, r); balls.set("tint", c.r, c.g, c.b, hero ? power * 0.86 : power); balls.set("edge", e.r, e.g, e.b, hot); balls.set("kin", hero ? own - 1 : own, s.spots, s.grain, cold); balls.next(); }
      const glow = s.halo * ((mine ? 1 : 0.28) + 0.7 * hot + (big > 1.04 && hot > 0.1 ? 0.5 : 0)) * Math.min(1.2, big) * lit * (1 - 0.7 * ash) * (1 + 0.5 * thump) * (this.skin ? 0.55 * Math.min(1, hot * 2 + white) : 1);
      halos.set("at", x, y0, z, r); halos.set("tint", c.r, c.g, c.b, hero ? glow * 0.6 : glow); halos.set("edge", e.r, e.g, e.b, hero ? 1.7 : Math.max(1.4, wide)); halos.set("look", own, (mine || big > 1.5 ? s.arcs : 0) + 3 * hot * Number(ash < 0.5), hot, this.land[i] === LAND.GIANT && !cold ? (mine ? 1 : 0.4) : hot * 0.5); halos.next();
      if (hot > 0.25 && !this.staged) for (let k = 0; k < 6; k++) { const j = AROUND[i][k]; if (j < 0 || !isOpen(this.land[j]) || !fires.room) continue; const go = clamp(hot * 1.15 - 0.22 + 0.07 * Math.sin(T * 1.3 + k * 2)); fires.set("at", x, z, X(j), Z(j)); fires.set("look", go, own + k * 0.17, (0.35 + 0.75 * hot) * Math.min(1, big) * lit, k % 2 ? 1 : -1); fires.next(); }
    }
    // An orbit can cross the screen even when its planet is outside it.
    this.view.setFromProjectionMatrix(this.clip.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    for (const p of this.planets) {
      const big = this.scale[p.i] * this.size(p.i), blow = this.struck.get(p.i), gone = blow ? T - blow.at : 0;
      if (big <= 0.01) continue;
      const a = p.angle + T * p.speed, hero = this.staged > 0 && p.i === this.last.at, far = hero ? this.last.r * (1.15 + p.radius * 1.1) : p.radius * Math.min(1.25, big), show = hero ? 1 : this.show[p.i];
      let x = X(p.i) + Math.cos(a) * far, z = Z(p.i) + Math.sin(a) * far, y = hero ? this.last.y + this.last.r * 0.5 : 0.06;
      // A front of fire takes the planets with it.
      if (blow) { const dx = x - blow.x, dz = z - blow.z, l = Math.hypot(dx, dz) || 1, v = gone * (3.6 + (p.look % 3) * 0.9) * Math.exp(-gone * 0.4); x += (dx / l) * v; z += (dz / l) * v; y += gone * (0.9 + (p.look % 4) * 0.4) - gone * gone * 0.35; }
      if (show > 0.02 && !blow && !hero && this.visible(X(p.i), 0.02, Z(p.i), far)) { orbits.set("at", X(p.i), show * Math.min(1, big) * this.far(p.i), Z(p.i), far); orbits.next(); }
      const keep = blow ? clamp(1.5 - gone) : 1;
      if (p.built) { if (!hero) this.build(PARTS[p.built], p.i, x, y + 0.04, z, 1.55 * pop((T - p.born) / 0.55) * Math.min(1, big) * keep, T * 0.5 + p.i); continue; }
      const size = p.size * (hero ? 1.6 * this.last.r : 1) * Math.min(1, big) * (blow ? 1.5 * keep : mix(0.55, 1.25, show)) * (1 - this.ash[p.i] * Number(!blow)), dark = this.lit[p.i] * this.far(p.i) * mix(0.62, 1, show);
      if (size < 0.01 || !this.visible(x, y, z, size)) continue;
      const { a: ground, b: detail, stripes } = WORLDS[p.look];
      if (this.spots) { const m = this.spots; m.set("at", x, y, z, size * 1.3); m.set("turn", p.angle * 3, 0, 0, 0); m.set("tint", 1, 1, 1, Math.min(1, dark)); m.set("lamp", X(p.i), 0.1, Z(p.i), 1); m.next(); continue; }
      worlds.set("at", x, y, z, size);
      worlds.set("a", ground.r * dark, ground.g * dark, ground.b * dark, Z(p.i));
      worlds.set("b", detail.r * dark - stripes * 2, detail.g * dark, detail.b * dark, X(p.i));
      worlds.next();
    }
    for (const k of this.cores) if (!this.staged || k.i !== this.last.at) this.build("core", k.i, X(k.i), 0.06, Z(k.i), 1.55 * pop((T - k.born) / 0.7) * this.scale[k.i] * this.size(k.i), T * 0.22);
    const st = this.station;
    if (st) { const m = this.built.fort, q = this.color(st.owner); m.set("at", st.x, st.y, st.z, st.size); m.set("turn", T * 0.25, 0.12, 0, 0); m.set("tint", q.r, q.g, q.b, 1); m.set("lamp", st.x, st.y - 2, st.z, 0); m.next(); if (st.shield) { domes.set("at", st.x, st.y - 0.34 * st.size, st.z, 0.62 * st.size); domes.set("tint", q.r, q.g, q.b, 1.1); domes.next(); } }
    for (const d of this.shields) {
      if (this.staged && d.i === this.last.at) continue;
      const q = this.color(this.owners[d.i]), on = pop((T - d.born) / 0.7) * this.size(d.i), war = this.held.has(d.i) ? clamp(1 - (T - this.held.get(d.i)!) / 1.6) : 0;
      if (on < 0.02) continue;
      domes.set("at", X(d.i), -0.02, Z(d.i), (d.strong ? 1.08 : 0.98) * on * (1 + 0.05 * war)); domes.set("tint", q.r, q.g, q.b, war ? 2 + 1.6 * war : d.strong ? 1.5 : 1); domes.next();
      if (d.strong) { domes.set("at", X(d.i), -0.02, Z(d.i), 0.9 * on); domes.set("tint", q.r, q.g, q.b, 0.8); domes.next(); }
    }
    // Everything that holds shows it, also without a shield of its own.
    for (const [i, at] of this.held) { const war = clamp(1 - (T - at) / 1.6); if (war <= 0) { this.held.delete(i); continue; } if (domes.room && !this.shields.some((d) => d.i === i)) { const q = this.color(this.owners[i]); domes.set("at", X(i), -0.02, Z(i), 0.98 * ease((T - at) * 9)); domes.set("tint", q.r, q.g, q.b, 2 + 1.6 * war); domes.next(); } }
    for (const [i, b] of this.struck) if (T - b.at > 1.6) this.struck.delete(i);
    for (const i of this.scars) if (ghosts.room) { ghosts.set("at", X(i), 0.02, Z(i), 1.75 * this.size(i)); ghosts.set("tint", (i * 0.37) % 1); ghosts.next(); }
    for (const m of this.every()) m.done();
  }
  private every(): { clear(): void; done(): void }[] { return [this.balls, this.halos, this.worlds, this.orbits, this.domes, this.fires, this.ghosts, ...Object.values(this.built), ...(this.bodies ? [this.spots!, ...Object.values(this.bodies)] : [])]; }
  /** One place of a skin. What is going to burst grows up out of what was there, and always has its front to the player. */
  private body(i: number, x: number, y: number, z: number, r: number, hot: number, ash: number, cold: number, light: number, hero: boolean): void {
    const q = this.color(this.owners[i]), mine = Number(this.owners[i] > 0), up = ease(hot * 2.4) * (1 - cold), roll = hero ? this.roll.value.w * 0.35 : 0;
    const add = (m: Many<"at" | "turn" | "tint" | "state">, size: number, turn: number) => { if (size < 0.01 || !m.room) return; m.set("at", x, y, z, size); m.set("turn", turn + roll, 0, 0, 0); m.set("tint", mine ? q.r : 1, mine ? q.g : 1, mine ? q.b : 1, light); m.set("state", hot, ash, cold, mine); m.next(); };
    add(this.bodies![PLACE[this.land[i]]], r * (1 - 0.7 * up), i * 1.9); add(this.bodies!.hot, r * up, 0);
  }
  private build(kind: Kind, i: number, x: number, y: number, z: number, size: number, turn: number): void {
    const m = this.built[kind], c = this.color(this.owners[i]);
    if (!m.room || size <= 0.01) return;
    const lit = this.far(i); m.set("at", x, y, z, size); m.set("turn", turn, 0, kind === "core" ? 0.12 : 0, 0); m.set("tint", c.r, c.g, c.b, lit); m.set("lamp", X(i), 0.1, Z(i), kind === "core" ? 1 : 0); m.next();
  }
}
/** No two yellow stars look the same. */
const SUNS = ["#ffc24a", "#ffe08a", "#ffa02e", "#fff0c2", "#ffd05e", "#ffb640", "#fff3d6"].map((hex) => new THREE.Color(hex)), GREY = new THREE.Color();
const HOT = new THREE.Color("#ff6a14"), BLOOD = new THREE.Color("#d01c08"), COAL = new THREE.Color("#4a1408"), CINDER = new THREE.Color("#1c0806"), PALE = new THREE.Color("#fff4e0");
export { LIGHT };
