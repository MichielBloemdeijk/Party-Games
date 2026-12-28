import * as THREE from "three";
import { software } from "../../../core/client/device.ts";
import { LAND, PLANETS, SIZE, isOpen } from "../map.ts";
import { BIT, BUILD, type Cells, type Improvement } from "../rules.ts";
import { ADD, LIGHT, Many, SHARED, VEIL, X, Z, clock, mix, pop, shared } from "./look.ts";
import { bakeModel, modelMaterial } from "./models.ts";
import { makeBuilding, type Kind } from "./art.ts";

/** Size of a star, its colour, the colour of its edge, and how far its light reaches. */
const STARS: Record<number, [size: number, color: string, edge: string, glow: number]> = {
  [LAND.SUN]: [0.4, LIGHT.sun, "#ff5a18", 1], [LAND.NEBULA]: [0.27, "#ffc4ea", "#d0409a", 0.8], [LAND.GIANT]: [0.56, LIGHT.giant, "#2f6cff", 1.15], [LAND.DWARF]: [0.29, LIGHT.dwarf, "#a51f1a", 0.75],
};
export const ORBITS = [0.66, 0.84, 0.99];
/** Colours of planets: two of the ground, and whether it has stripes. */
const WORLDS: [string, string, number][] = [["#8fa7b8", "#4c5a70", 0], ["#3f8fd0", "#58b06a", 0], ["#d8b48a", "#a0623c", 1], ["#b98ac8", "#6a4a9a", 1], ["#d8e4ea", "#86a8bc", 0], ["#c06a48", "#6e3426", 0], ["#e8c878", "#b87a3a", 1]];
const PARTS: Record<Improvement, Kind> = { mine: "mine", shield: "shield", fort: "fort", gate: "gate" };

interface World { i: number; radius: number; angle: number; speed: number; size: number; look: number; built: Improvement | null; born: number }

/** Every star, its light, its planets and what is built there. */
export class Stars {
  readonly obj = new THREE.Group();
  private balls: Many<"at" | "tint" | "edge">; private halos: Many<"at" | "tint" | "look">; private worlds: Many<"at" | "a" | "b">; private orbits: Many<"at">; private gas: Many<"at" | "tint">; private domes: Many<"at" | "tint">;
  private built: Record<Kind, Many<"at" | "turn" | "tint" | "lamp">>;
  private planets: World[] = [];
  private cores: { i: number; born: number }[] = [];
  private shields: { i: number; born: number; strong: boolean }[] = [];
  private born = new Map<string, number>();
  private key = "";
  private land: ArrayLike<number> = [];
  private color: (o: number) => THREE.Color = () => new THREE.Color();
  private owners: ArrayLike<number> = [];
  /** How far each sun has swollen: 0 calm, 1 about to burst. More than 1 is what the film wants. */
  heat = new Float32Array(SIZE); private shown = new Float32Array(SIZE);
  /** How big each star is, for a sun that collapses. */
  scale = new Float32Array(SIZE).fill(1);
  /** How much light each star gives. Everything else goes darker when there is something to look at. */
  bright = new Float32Array(SIZE).fill(1); private lit = new Float32Array(SIZE).fill(1);
  /** Systems that burnt: the star is a coal, and its planets are gone. */
  burnt: ReadonlySet<number> = new Set(); private ash = new Float32Array(SIZE);
  private c = new THREE.Color();

  constructor() {
    const ball = new THREE.SphereGeometry(1, software ? 14 : 28, software ? 10 : 20), card = new THREE.PlaneGeometry(2, 2);
    this.balls = new Many(ball, new THREE.ShaderMaterial({
      uniforms: shared(),
      vertexShader: "attribute vec4 at, tint; attribute vec4 edge; varying vec3 n, v, o; varying vec4 c, e; void main() { n = normal; o = normal * 1.3 + at.xyz * .7; c = tint; e = edge; float hot = edge.a; vec3 p = position * at.w; vec4 w = modelMatrix * vec4(at.xyz + p, 1.); v = normalize(cameraPosition - w.xyz); gl_Position = projectionMatrix * viewMatrix * w; }",
      fragmentShader: `varying vec3 n, v, o; varying vec4 c, e; ${SHARED}
        void main() {
          float hot = e.a, face = max(0., dot(n, v)); vec2 q = (vec2(o.x - o.z * .3, o.y * .9 + o.z * .45)) * (.3 - .08 * min(1., hot));
          vec4 a = n4(q + vec2(t * .008, -t * .005) * (1. + 2. * hot)), b = n4(q * 2.3 + a.rg * .25 - vec2(t * .012, t * .004) * (1. + 2. * hot));
          float cells = b.b, spots = smoothstep(.36, .2, a.r) * (1. + hot);
          float rim = pow(max(0., 1. - face), 2.);
          float grain = .3 + .7 * smoothstep(.0, .72, cells * .6 + b.r * .35);
          vec3 col = mix(e.rgb * .42, c.rgb * 1.02, grain) + vec3(1., .9, .7) * pow(cells, 3.) * (1.3 + .6 * hot) - c.rgb * spots * .5;
          col = mix(col * (.72 + .4 * face), e.rgb * 1.5, rim * .75) * c.a;
          // A sun that swells gets cracks of white fire.
          float crack = pow(b.b * .6 + a.b * .6, 6.) * hot * 5.; col = mix(col, e.rgb * (1. + cells), min(.75, hot * .5)) + vec3(1., .75, .35) * crack;
          gl_FragColor = vec4(max(vec3(0.), col), 1.);
        }`,
    }), 480, { at: 4, tint: 4, edge: 4 }, 0);
    this.halos = new Many(card, new THREE.ShaderMaterial({
      ...ADD, uniforms: shared(),
      vertexShader: "attribute vec4 at, tint, look; varying vec2 p; varying vec4 c, k; void main() { p = position.xy; c = tint; k = look; vec4 m = viewMatrix * vec4(at.xyz, 1.); m.xy += position.xy * at.w; m.z += .1; gl_Position = projectionMatrix * m; }",
      fragmentShader: `varying vec2 p; varying vec4 c, k; ${SHARED}
        void main() {
          // k: size of the star in the picture, a number of its own, how much it swells.
          float r = length(p); if (r > 1.) discard; float a = atan(p.y, p.x) / 6.2831853, s = k.x, hot = k.z, out_ = max(0., r - s * .9) / (1. - s);
          float ray = n4(vec2(a * 2. + k.y, r * .22 - t * (.02 + .05 * hot) + k.y)).r * n4(vec2(a * 5. - k.y, r * .1 - t * .03)).g * 2.6;
          float tongue = pow(n4(vec2(a * 3. + k.y * 2., r * .5 - t * .11)).b, 2.) * hot;
          float near = exp(-out_ * (7.5 - 2.5 * min(1., hot))), wide = exp(-out_ * 2.6) * .16;
          float light = (near * (.42 + .75 * ray) + wide * (.6 + ray * .8) + tongue * exp(-out_ * 3.4) * 1.5) * smoothstep(1., .55, r);
          gl_FragColor = vec4(mix(c.rgb, vec3(1., .92, .75), near * .35) * light * c.a, 1.);
        }`,
    }), 480, { at: 4, tint: 4, look: 4 }, 3);
    this.worlds = new Many(new THREE.SphereGeometry(1, software ? 8 : 16, software ? 6 : 12), new THREE.ShaderMaterial({
      uniforms: shared(),
      vertexShader: "attribute vec4 at, a, b; varying vec3 n, o, v, l; varying vec4 c, d; void main() { n = normal; o = normal + at.xyz; c = a; d = b; vec3 p = position * at.w + at.xyz; l = normalize(vec3(b.w - at.x, .04, a.w - at.z)); v = normalize(cameraPosition - p); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }",
      fragmentShader: `varying vec3 n, o, v, l; varying vec4 c, d; ${SHARED}
        void main() {
          float stripes = step(d.r, -.5); vec3 two = vec3(d.r + stripes * 2., d.g, d.b);
          vec4 a = n4(stripes > .5 ? vec2(o.y * .9, o.x * .04) : vec2(o.x + o.z * .6, o.y + o.z * .4) * .33);
          vec3 ground = mix(c.rgb, two, smoothstep(.42, .58, a.r)) * (.7 + .6 * a.b);
          float day = smoothstep(-.15, .5, dot(n, l)), rim = pow(max(0., 1. - max(0., dot(n, v))), 2.6);
          gl_FragColor = vec4(ground * (vec3(1.7, 1.42, 1.1) * day + vec3(.05, .09, .19)) + mix(vec3(.12, .24, .5), vec3(.9, .8, .7), day) * rim * .7, 1.);
        }`,
    }), 1100, { at: 4, a: 4, b: 4 }, 0);
    this.orbits = new Many(new THREE.RingGeometry(0.985, 1, 40).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
      ...ADD, vertexShader: "attribute vec4 at; varying float a; void main() { a = at.y; vec3 p = position * at.w; gl_Position = projectionMatrix * viewMatrix * vec4(p.x + at.x, .02, p.z + at.z, 1.); }", fragmentShader: "varying float a; void main() { gl_FragColor = vec4(vec3(.28, .4, .62) * .22 * a, 1.); }",
    }), 1100, { at: 4 }, 1);
    // Clouds around young stars.
    this.gas = new Many(card, new THREE.ShaderMaterial({
      ...VEIL, uniforms: shared(),
      vertexShader: "attribute vec4 at, tint; varying vec2 p; varying vec4 c; void main() { p = position.xy; c = tint; vec4 m = viewMatrix * vec4(at.xyz, 1.); m.xy += position.xy * at.w; gl_Position = projectionMatrix * m; }",
      fragmentShader: `varying vec2 p; varying vec4 c; ${SHARED}
        void main() { float r = length(p); vec4 a = n4(p * .3 + c.a + vec2(t * .004, 0.)), b = n4(p * .8 + a.rg * .3 + c.a * 3.); float k = smoothstep(.3, .8, a.r * .6 + b.g * .5 + (.55 - r) * .5) * smoothstep(1., .5, r); gl_FragColor = vec4(c.rgb * k * (.16 + .8 * b.r * b.b), k * .38); }`,
    }), 500, { at: 4, tint: 4 }, 2);
    this.domes = new Many(new THREE.SphereGeometry(1, 26, 12, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.ShaderMaterial({
      ...ADD, side: THREE.DoubleSide, uniforms: shared(),
      vertexShader: "attribute vec4 at, tint; varying vec3 n, v; varying vec4 c; void main() { n = normal; c = tint; vec3 p = position * vec3(at.w, at.w * .8, at.w) + at.xyz; v = normalize(cameraPosition - p); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }",
      fragmentShader: `varying vec3 n, v; varying vec4 c; ${SHARED}
        void main() { float rim = pow(max(0., 1. - abs(dot(n, v))), 2.6); vec2 q = vec2(atan(n.z, n.x) * 3., n.y * 5.); q.x += step(1., mod(q.y, 2.)) * .5; vec2 g = abs(fract(q) - .5); float cell = smoothstep(.4, .5, max(g.x, g.y));
          float foot = smoothstep(.16, 0., n.y), sweep = pow(.5 + .5 * sin(n.y * 5. - t * 1.6), 8.);
          gl_FragColor = vec4((c.rgb * .8 + .2) * (rim * .75 + cell * .06 + foot * .7 + sweep * .05) * c.a, 1.); }`,
    }), 160, { at: 4, tint: 4 }, 4);
    this.built = Object.fromEntries((["core", "mine", "shield", "fort", "gate"] as Kind[]).map((k) => [k, new Many(bakeModel(makeBuilding(k).obj), modelMaterial(), k === "core" ? 24 : 200, { at: 4, turn: 4, tint: 4, lamp: 4 }, 0)])) as never;
    this.obj.add(this.orbits.mesh, this.balls.mesh, this.worlds.mesh, this.gas.mesh, this.halos.mesh, this.domes.mesh, ...Object.values(this.built).map((m) => m.mesh));
  }

  /** `pop_` is false when everything has to be there at once, without growing. */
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
        this.planets.push({ i, radius, angle: (i * 2.4 + p * 2.1) % 6.28, speed: 0.16 / radius, size: 0.085 + ((i * 7 + p * 5) % 5) * 0.014, look: (i * 3 + p) % WORLDS.length, built, born: built ? birth(`${i}${built}`) : -9 });
      }
      if (land[i] === LAND.NEBULA) for (let k = 0; k < (software ? 1 : 3); k++) {
        const a = i * 1.7 + k * 2.3; this.c.set(["#ff5fb0", "#8a5cff", "#38c6c0"][(i + k) % 3]);
        this.gas.set("at", X(i) + Math.cos(a) * 0.35 * k, 0.1 + 0.12 * k, Z(i) + Math.sin(a) * 0.35 * k, 1.15 - k * 0.12); this.gas.set("tint", this.c.r, this.c.g, this.c.b, (i * 0.37 + k * 0.29) % 1); this.gas.next();
      }
    }
    this.gas.done();
    for (const id of this.born.keys()) if (!alive.has(id)) this.born.delete(id);
  }

  render(dt: number): void {
    const T = clock.value, { c, balls, halos, worlds, orbits, domes } = this;
    balls.clear(); halos.clear(); worlds.clear(); orbits.clear(); domes.clear();
    for (const m of Object.values(this.built)) m.clear();
    for (let i = 0; i < SIZE; i++) {
      const s = STARS[this.land[i]];
      if (!s) continue;
      const hot = (this.shown[i] += (this.heat[i] - this.shown[i]) * (1 - Math.exp(-dt * 3))), x = X(i), z = Z(i), big = this.scale[i];
      if (big <= 0.01) continue;
      const ash = (this.ash[i] += (Number(this.burnt.has(i)) - this.ash[i]) * (1 - Math.exp(-dt * 5))), lit = (this.lit[i] += (this.bright[i] - this.lit[i]) * (1 - Math.exp(-dt * 5))) * (1 - 0.55 * ash);
      const beat = hot > 0.02 ? 1 + Math.max(0, Math.sin(T * (2 + 4 * hot) + i)) ** 6 * 0.1 * hot : 1, r = mix(s[0] * (this.owners[i] ? 0.84 : 0.68), Math.max(0.62, s[0] * 1.15) + 0.14 * hot, Math.min(1, hot)) * big * beat * (0.94 + ((i * 13) % 7) * 0.02) * (1 - 0.3 * ash);
      c.set(this.land[i] === LAND.SUN ? SUNS[(i * 7) % SUNS.length] : s[1]); if (hot > 0.02) c.lerp(HOT, Math.min(0.85, hot)); if (ash > 0.02) c.lerp(COAL, ash);
      balls.set("at", x, 0.05, z, r); balls.set("tint", c.r, c.g, c.b, (this.owners[i] || hot > 0.02 ? 1.15 : 0.6) * lit);
      const wide = Math.max(1.05 * s[3], r * 2.6) * (1 + hot * (big > 1.04 ? 0.45 : 0.15));
      halos.set("tint", c.r, c.g, c.b, ((this.owners[i] ? 0.85 : 0.3) + (big > 1.04 ? 0.8 : 0.42) * hot) * Math.min(1.3, big) * lit * (1 - 0.6 * ash));
      c.set(s[2]); if (hot > 0.02) c.lerp(BLOOD, Math.min(1, hot)); if (ash > 0.02) c.lerp(COAL, ash * 0.85);
      balls.set("edge", c.r, c.g, c.b, hot); balls.next();
      halos.set("at", x, 0.05, z, wide); halos.set("look", r / wide, (i * 0.317) % 1, hot, 0); halos.next();
    }
    for (const p of this.planets) {
      const a = p.angle + T * p.speed, big = this.scale[p.i];
      if (big <= 0.01) continue;
      const far = p.radius * Math.min(1.25, big), x = X(p.i) + Math.cos(a) * far, z = Z(p.i) + Math.sin(a) * far;
      orbits.set("at", X(p.i), big, Z(p.i), far); orbits.next();
      if (p.built) { this.build(PARTS[p.built], p.i, x, 0.1, z, 1.55 * pop((T - p.born) / 0.55) * Math.min(1, big), T * 0.5 + p.i); continue; }
      const w = WORLDS[p.look]; worlds.set("at", x, 0.06, z, p.size * Math.min(1, big) * (this.owners[p.i] ? 1 : 0.72) * (1 - 0.55 * this.ash[p.i])); c.set(w[0]); c.multiplyScalar(this.lit[p.i] * (1 - 0.7 * this.ash[p.i])); worlds.set("a", c.r, c.g, c.b, Z(p.i)); c.set(w[1]).multiplyScalar(this.lit[p.i] * (1 - 0.7 * this.ash[p.i])); worlds.set("b", c.r - w[2] * 2, c.g, c.b, X(p.i)); worlds.next();
    }
    for (const k of this.cores) this.build("core", k.i, X(k.i), 0.06, Z(k.i), 1.55 * pop((T - k.born) / 0.7) * this.scale[k.i], T * 0.22);
    for (const d of this.shields) {
      const q = this.color(this.owners[d.i]), on = pop((T - d.born) / 0.7);
      domes.set("at", X(d.i), -0.02, Z(d.i), (d.strong ? 1.08 : 0.98) * on); domes.set("tint", q.r, q.g, q.b, d.strong ? 1.5 : 1); domes.next();
      if (d.strong) { domes.set("at", X(d.i), -0.02, Z(d.i), 0.9 * on); domes.set("tint", q.r, q.g, q.b, 0.8); domes.next(); }
    }
    for (const m of [balls, halos, worlds, orbits, domes, ...Object.values(this.built)]) m.done();
  }
  private build(kind: Kind, i: number, x: number, y: number, z: number, size: number, turn: number): void {
    const m = this.built[kind], c = this.color(this.owners[i]);
    if (!m.room || size <= 0) return;
    m.set("at", x, y, z, size); m.set("turn", turn, 0, kind === "core" ? 0.12 : 0, 0); m.set("tint", c.r, c.g, c.b, 1); m.set("lamp", X(i), 0.1, Z(i), kind === "core" ? 1 : 0); m.next();
  }
}
/** No two yellow stars look the same. */
const SUNS = ["#ffb648", "#ffd277", "#ff9d3c", "#ffe6ad", "#ffc05a"];
const HOT = new THREE.Color("#ff7a30"), BLOOD = new THREE.Color("#e0220e"), COAL = new THREE.Color("#7a1408");
