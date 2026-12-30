import * as THREE from "three";
import { software, solid } from "../../../../core/client/device.ts";
import { clock, noiseUniform, patch } from "../../../../core/client/shade.ts";
import { Bag, lamplit, rgb, type Light, type RGB, type V3 } from "./kit.ts";

// What is soft and round in the bedroom of Nap Time: fur and plush with smooth sides, and the cloth of the night.

// ---------------------------------------------------------------- round shapes

type Colour = (u: number, v: number, p: V3) => string | RGB;
interface Skin { colour: Colour; glow?: number; /** Tufts of fur that stick out, and how long. */ tufts?: number; long?: number }

const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: V3): V3 => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export const mix = (a: string | RGB, b: string | RGB, t: number): RGB => { const x = typeof a === "string" ? rgb(a) : a, y = typeof b === "string" ? rgb(b) : b, k = Math.max(0, Math.min(1, t)); return [x[0] + (y[0] - x[0]) * k, x[1] + (y[1] - x[1]) * k, x[2] + (y[2] - x[2]) * k]; };
/** A smooth line through points. */
export function curve(line: readonly V3[]): (t: number) => V3 {
  const n = line.length - 1;
  return (t) => { const i = Math.max(0, Math.min(n - 1, Math.floor(t * n))), f = t * n - i, p = [line[Math.max(0, i - 1)], line[i], line[i + 1], line[Math.min(n, i + 2)]]; return [0, 1, 2].map((k) => { const [a, b, c, d] = [p[0][k], p[1][k], p[2][k], p[3][k]]; return 0.5 * (2 * b + (c - a) * f + (2 * a - 5 * b + 4 * c - d) * f * f + (3 * b - a - 3 * c + d) * f * f * f); }) as unknown as V3; };
}

/** Many round shapes that become one. On Low they have far fewer sides and no tufts. */
export class Soft {
  private bag = new Bag();
  private seed = 7;
  private rnd(): number { this.seed = (this.seed * 16807) % 2147483647; return this.seed / 2147483647; }
  private n(sides: number): number { return software ? Math.max(5, Math.round(sides * 0.34)) : sides; }

  /** A surface from two numbers of 0 to 1. `u` goes around and `v` up, as on a globe, so that the outside is outside. */
  surface(nu: number, nv: number, P: (u: number, v: number) => V3, o: Skin): void {
    const b = this.bag, I = this.n(nu), J = this.n(nv), first = b.n, glow = o.glow ?? 0;
    const normal = (u: number, v: number): V3 => { const w = Math.max(0.004, Math.min(0.996, v)), e = 0.002; return unit(cross(sub(P(u, w + e), P(u, w - e)), sub(P(u + e, w), P(u - e, w)))); };
    const colour = (u: number, v: number, p: V3): RGB => { const c = o.colour(u, v, p); return typeof c === "string" ? rgb(c) : c; };
    // How large it is, so that the hairs have the same size everywhere.
    let around = 0, up = 0; for (let i = 0; i < 8; i++) { around += Math.hypot(...sub(P((i + 1) / 8, 0.5), P(i / 8, 0.5))); up += Math.hypot(...sub(P(0, (i + 1) / 8), P(0, i / 8))); }
    for (let j = 0; j <= J; j++) for (let i = 0; i <= I; i++) { const u = i / I, v = j / J, p = P(u, v), m = normal(u, v); b.point(...p, ...m, colour(u, v, p), 1, v * up, u * around, glow); }
    for (let j = 0; j < J; j++) for (let i = 0; i < I; i++) { const a = first + i + j * (I + 1), c = a + I + 1; b.index.push(a, c, a + 1, a + 1, c, c + 1); }
    if (software || !o.tufts) return;
    for (let t = 0; t < o.tufts; t++) {
      const u = this.rnd(), v = 0.03 + this.rnd() * 0.94, p = P(u, v), m = normal(u, v), side = unit(cross(m, sub(P(u, v + 0.004), p))), flow = unit(sub(P(u, v - 0.004), p)), l = (o.long ?? 1.6) * (0.6 + this.rnd() * 0.8), c = colour(u, v, p), pale = mix(c, "#ffe0b0", 0.22);
      const at = (s: number, out: number, along: number, col: RGB) => b.point(p[0] + side[0] * s + m[0] * out + flow[0] * along, p[1] + side[1] * s + m[1] * out + flow[1] * along, p[2] + side[2] * s + m[2] * out + flow[2] * along, ...m, col, 1, v * up, u * around, glow);
      const x = at(-l * 0.34, -0.15, 0, c), y = at(l * 0.34, -0.15, 0, c), z = at(0, l * 0.55, l * 0.85, pale); b.index.push(x, y, z, y, x, z);
    }
  }
  /** A ball that may be long, flat or dented: `shape` says how far out it is in every direction. */
  ball(c: V3, r: V3, o: Skin, nu = 24, nv = 16, shape?: (d: V3) => number): void {
    this.surface(nu, nv, (u, v) => { const a = u * 6.28319, e = (v - 0.5) * 3.14159, d: V3 = [Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e)], s = shape?.(d) ?? 1; return [c[0] + d[0] * r[0] * s, c[1] + d[1] * r[1] * s, c[2] + d[2] * r[2] * s]; }, o);
  }
  /** A tube along a smooth line, round at both ends. `v` goes along it. */
  limb(line: readonly V3[], thick: (t: number) => number, o: Skin, sides = 16, parts = 30): void {
    const at = curve(line), END = 0.09;
    this.surface(sides, parts, (u, v) => {
      const t = Math.max(0, Math.min(1, (v - END) / (1 - 2 * END))), end = v < END ? v / END : v > 1 - END ? (1 - v) / END : 1, d = unit(sub(at(Math.min(1, t + 0.01)), at(Math.max(0, t - 0.01)))), side = unit(Math.abs(d[1]) > 0.97 ? cross(d, [0, 0, 1]) : cross([0, 1, 0], d)), other = cross(side, d), p = at(t);
      const R = thick(t) * Math.sqrt(Math.max(0, end * (2 - end))), a = u * 6.28319, out = (v < END ? -1 : v > 1 - END ? 1 : 0) * thick(t) * (1 - end) * 0.8, x = Math.cos(a) * R, y = Math.sin(a) * R;
      return [p[0] + side[0] * x + other[0] * y + d[0] * out, p[1] + side[1] * x + other[1] * y + d[1] * out, p[2] + side[2] * x + other[2] * y + d[2] * out];
    }, o);
  }
  /** One flat strip of four corners, seen from the side where they go round against the clock. */
  quad(q: readonly [V3, V3, V3, V3], color: string): void { const m = unit(cross(sub(q[1], q[0]), sub(q[3], q[0]))), c = rgb(color), i = q.map((p) => this.bag.point(...p, ...m, c, 1, p[0] * 9, p[2], 0)); this.bag.index.push(i[0], i[1], i[2], i[0], i[2], i[3]); }

  /** The one shape. `to` is where it stands: the light of the lamps is taken there, and the points stay measured from the thing itself. With `centre` they are measured from that place, so that it can turn and swell around it. */
  mesh(light: Light, o: { to?: THREE.Matrix4; centre?: V3; material?: THREE.Material; shadow?: boolean } = {}): THREE.Mesh {
    const b = this.bag, v = new THREE.Vector3(), turn = o.to && new THREE.Matrix3().getNormalMatrix(o.to);
    if (o.to) for (let i = 0; i < b.at.length; i += 3) { v.fromArray(b.at, i).applyMatrix4(o.to).toArray(b.at, i); v.fromArray(b.up, i).applyMatrix3(turn!).normalize().toArray(b.up, i); }
    const g = b.shape(light); if (o.to) g.applyMatrix4(o.to.clone().invert());
    const m = new THREE.Mesh(g, o.material ?? fur()); m.castShadow = o.shadow ?? true; m.receiveShadow = true;
    if (o.centre) { g.translate(-o.centre[0], -o.centre[1], -o.centre[2]); m.position.set(...o.centre); }
    this.bag = new Bag(); return m;
  }
}

// ---------------------------------------------------------------- materials

let furred: THREE.Material | null = null;
/** Hairs that lie one way, and a warm shine where you look past the side of something, like on velvet. */
export function fur(): THREE.Material {
  return (furred ??= patch(lamplit(solid({ vertexColors: true, roughness: 0.96 })), {
    key: "napfur", uniforms: { noise: noiseUniform }, head: "varying vec2 vHair; uniform sampler2D noise;", vertex: "vHair = uv;",
    color: "float a = texture2D(noise, vHair * vec2(.022, .19)).r, b = texture2D(noise, vHair * vec2(.07, .63) + .31).g; diffuseColor.rgb *= .58 + .46 * a + .38 * b;",
    end: "float side = pow(1. - saturate(dot(normal, normalize(vViewPosition))), 2.4); outgoingLight += vec3(1., .56, .3) * side * .5 * (.25 + diffuseColor.rgb);",
  }));
}

/** The GLSL that both kinds of cloth need: where a point is. */
const AT = { head: "varying vec3 vBed; uniform sampler2D noise;", vertex: "vBed = (modelMatrix * vec4(transformed, 1.)).xyz;" };
let quilted: THREE.Material | null = null;
/** The blanket: patches of 24 metres with prints, stitched along the seams, puffed in between, with folds. */
export function quilt(x0: number, z0: number): THREE.Material {
  return (quilted ??= patch(lamplit(solid({ vertexColors: true, roughness: 0.95 })), {
    key: "napquilt", uniforms: { noise: noiseUniform, origin: { value: new THREE.Vector2(x0, z0) } }, head: `${AT.head} uniform vec2 origin;`, vertex: AT.vertex,
    color: `vec2 m = vBed.xz - origin, id = floor(m / 24.), f = m - id * 24.; vec2 near = min(f, 24. - f); float edge = min(near.x, near.y), kind = fract(sin(dot(id, vec2(12.99, 78.23))) * 43758.5);
      float print = 0.;
      if (kind < .25) print = 1. - smoothstep(1., 1.35, length(mod(f, 6.) - 3.));
      else if (kind < .45) print = step(.62, fract((f.x + f.y) / 5.)) * .7;
      else if (kind < .62) print = (step(.5, fract(f.x / 8.)) + step(.5, fract(f.y / 8.))) * .4;
      else if (kind < .78) { vec2 q = mod(f, 12.) - 6.; float a = atan(q.y, q.x); print = 1. - smoothstep(0., .35, length(q) - 2.4 * (.72 + .28 * cos(a * 5.))); }
      diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.55 + .09, print * .75);
      float fold = texture2D(noise, m * vec2(.011, .006) + texture2D(noise, m * .007).r * .3).r, weave = texture2D(noise, m * .19).g;
      diffuseColor.rgb *= (.52 + .48 * smoothstep(0., 7., edge)) * (.55 + .9 * fold) * (.88 + .24 * weave);
      float along = near.x < near.y ? m.y : m.x, stitch = (1. - smoothstep(.22, .42, abs(edge - 1.5))) * step(fract(along / 2.4), .58);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.92, .7, .5), stitch * .9);
      diffuseColor.rgb *= 1. - .45 * (1. - smoothstep(.15, .5, edge));`,
  }));
}

let under: THREE.Material | null = null;
/** The mattress seen from below: striped ticking, lamp light that leaks between the slats, and stars that somebody stuck there. */
export function mattress(x0: number, z0: number, x1: number, z1: number): THREE.Material {
  return (under ??= patch(solid({ color: "#5a4890", roughness: 1 }), {
    key: "napunder", uniforms: { noise: noiseUniform, time: clock, lo: { value: new THREE.Vector2(x0, z0) }, hi: { value: new THREE.Vector2(x1, z1) } }, head: `${AT.head} uniform vec2 lo, hi; uniform float time;`, vertex: AT.vertex,
    color: "float tick = step(.55, fract(vBed.z / 9.)) * .5 + step(.8, fract(vBed.z / 9. + .12)) * .5; diffuseColor.rgb *= (.72 + .5 * tick) * (.7 + .6 * texture2D(noise, vBed.xz * .02).r);",
    light: `vec2 m = vBed.xz - lo;
      float gap = 1. - smoothstep(1., 4.8, abs(mod(m.x - 9., 15.) - 7.5)), lit = smoothstep(.3, .66, texture2D(noise, vBed.xz * vec2(.006, .013)).r);
      totalEmissiveRadiance += vec3(.8, .33, .09) * gap * gap * (.15 + .85 * lit) * (.7 + .6 * texture2D(noise, vBed.xz * vec2(.05, .011)).g);
      vec2 cell = floor(vBed.xz / 17.), q = vBed.xz / 17. - cell - .5; float h = fract(sin(dot(cell, vec2(41.3, 289.1))) * 43758.5), g = fract(h * 91.7);
      q -= (vec2(g, fract(h * 37.1)) - .5) * .5; float t = abs(fract((atan(q.x, q.y) + h * 6.) * .79577) - .5) * 2., r = (.12 + .1 * g) * mix(.36, 1., pow(t, 2.2));
      float star = step(h, .5) * (1. - smoothstep(r - .025, r + .01, length(q)));
      totalEmissiveRadiance += vec3(.6, 1., .42) * star * (1.5 + .25 * sin(time * .9 + h * 40.));
      vec2 rim = min(m, hi - lo - m); totalEmissiveRadiance += vec3(.34, .3, .75) * (1. - smoothstep(0., 30., min(rim.x, rim.y))) * .3;`,
  }));
}

/** The night lamp turns slowly, and its stars and moons travel over the walls and the ceiling. */
export function starry<M extends THREE.Material>(m: M, from: V3): M {
  return patch(m, {
    key: "napstars", uniforms: { time: clock, lamp: { value: new THREE.Vector3(...from) } }, head: "varying vec3 vSky; uniform float time; uniform vec3 lamp;", vertex: "vSky = (modelMatrix * vec4(transformed, 1.)).xyz;",
    light: `vec3 d = vSky - lamp; vec2 g = vec2((atan(d.z, d.x) + time * .045) * 4.7746, atan(d.y, length(d.xz)) * 5.), cell = floor(g);
      cell.x = mod(cell.x, 30.); float h = fract(sin(dot(cell, vec2(27.17, 113.9))) * 43758.5), k = fract(h * 57.3);
      vec2 q = fract(g) - .5 - (vec2(k, fract(h * 13.7)) - .5) * .36;
      float t = abs(fract(atan(q.x, q.y) * .79577) - .5) * 2., r = .17 * mix(.34, 1., pow(t, 2.2)), star = 1. - smoothstep(r - .015, r + .015, length(q));
      float moon = (1. - smoothstep(.19, .22, length(q))) * smoothstep(.15, .18, length(q - vec2(.085, .05)));
      float shine = h < .3 ? star : h < .4 ? moon : 0.;
      totalEmissiveRadiance += mix(vec3(1., .78, .42), vec3(.55, .75, 1.), step(.5, k)) * (shine * .34 + (h < .4 ? exp(-dot(q, q) * 14.) * .05 : 0.)) * smoothstep(620., 300., length(d));`,
  });
}

// ---------------------------------------------------------------- the moon through the window

/** A beam from the window down to the floor, its light there with the cross of the frame in it, and dust that floats in it. */
export function moonbeam(x: number, z: number, half: number, low: number, high: number, floor: number): THREE.Object3D[] {
  const at: number[] = [], uv: number[] = [], kind: number[] = [], index: number[] = [];
  const sheet = (q: readonly V3[], k: number) => { const n = at.length / 3; q.forEach((p, i) => { at.push(...p); uv.push(i === 1 || i === 2 ? 1 : 0, i > 1 ? 1 : 0); kind.push(k); }); index.push(n, n + 1, n + 2, n, n + 2, n + 3); };
  const win = (s: number, h: number): V3 => [x + 4, h, z + s * half], land = (s: number, t: number): V3 => [x + 80 + t * 100, floor + 0.2, z + 34 + s * half * 1.25];
  for (const s of [-1, -0.35, 0.35, 1]) sheet([win(s, low), win(s, high), land(s, 1), land(s, 0)], 0);
  sheet([win(-1, high), win(1, high), land(1, 1), land(-1, 1)], 0); sheet([win(-1, low), win(1, low), land(1, 0), land(-1, 0)], 0);
  sheet([land(-1, 0), land(1, 0), land(1, 1), land(-1, 1)], 1);
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(at, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute("kind", new THREE.Float32BufferAttribute(kind, 1)); g.setIndex(index);
  const glow = { transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending };
  const beam = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...glow, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
    vertexShader: "attribute float kind; varying vec2 q; varying float k; void main() { q = uv; k = kind; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }",
    fragmentShader: "varying vec2 q; varying float k; void main() { float soft = smoothstep(0., .12, q.x) * smoothstep(1., .88, q.x); float a; if (k < .5) a = soft * (1. - q.y * .8) * .06; else a = soft * smoothstep(0., .08, q.y) * smoothstep(1., .92, q.y) * smoothstep(.015, .05, abs(q.x - .5)) * smoothstep(.015, .05, abs(q.y - .52)) * .3; gl_FragColor = vec4(vec3(.5, .66, 1.) * a, 1.); }" }));
  const dust: number[] = []; for (let i = 0; i < 160; i++) { const t = (i * 0.618034) % 1, s = ((i * 0.754877) % 1) * 2 - 1, u = (i * 0.569841) % 1, a = win(s, low + u * (high - low)), b = land(s, u); dust.push(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t); }
  const d = new THREE.BufferGeometry(); d.setAttribute("position", new THREE.Float32BufferAttribute(dust, 3));
  const motes = new THREE.Points(d, new THREE.ShaderMaterial({ ...glow, uniforms: { time: clock }, vertexShader: "uniform float time; varying float a; void main() { vec3 p = position + vec3(sin(time * .17 + position.y) * 4., sin(time * .23 + position.x) * 3., cos(time * .13 + position.z) * 4.); a = .55 + .45 * sin(time * .8 + position.z); vec4 v = viewMatrix * vec4(p, 1.); gl_PointSize = clamp(260. / -v.z, 1.5, 6.); gl_Position = projectionMatrix * v; }", fragmentShader: "varying float a; void main() { float d = 1. - length(gl_PointCoord * 2. - 1.); if (d < 0.) discard; gl_FragColor = vec4(vec3(.72, .82, 1.) * d * a * .7, 1.); }" }));
  for (const o of [beam, motes]) { o.renderOrder = 2; o.frustumCulled = false; }
  return [beam, motes];
}

/** Lamp light that falls between the slats: faint curtains of it, with dust. Each is a place, half of how wide it is along z, and how high it starts. */
export function shafts(at: readonly (readonly [number, number, number, number])[], floor: number): THREE.Mesh {
  const p: number[] = [], uv: number[] = [], index: number[] = [];
  for (const [x, z, half, high] of at) for (const [dx, w] of [[-2.6, 0.8], [2.6, 1]]) { const n = p.length / 3; p.push(x + dx, high, z - half * w, x + dx, high, z + half * w, x + dx + 6, floor, z + half * w, x + dx + 6, floor, z - half * w); uv.push(0, 1, 1, 1, 1, 0, 0, 0); index.push(n, n + 1, n + 2, n, n + 2, n + 3); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(index);
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { time: clock, noise: noiseUniform },
    vertexShader: "varying vec2 q; varying vec3 w; varying float near; void main() { q = uv; w = position; vec4 v = viewMatrix * vec4(position, 1.); near = smoothstep(8., 40., -v.z); gl_Position = projectionMatrix * v; }",
    fragmentShader: "uniform float time; uniform sampler2D noise; varying vec2 q; varying vec3 w; varying float near; void main() { float side = smoothstep(0., .3, q.x) * smoothstep(1., .7, q.x), ray = texture2D(noise, vec2(w.z * .02, time * .006)).r, dust = step(.8, texture2D(noise, vec2(w.z, w.y * 1.4 + time * .5) * .06).g); gl_FragColor = vec4(vec3(1., .58, .2) * side * q.y * near * (.14 + .5 * ray * ray + .4 * dust), 1.); }" }));
  m.renderOrder = 3; m.matrixAutoUpdate = false; return m;
}

// ---------------------------------------------------------------- the toys

/** A plush bear with a patch and a bow. It faces its own x. */
export function teddy(s: Soft): void {
  const coat: Skin = { colour: () => "#b06c3e", tufts: 160, long: 1 }, pale: Skin = { colour: () => "#eec692" }, ink: Skin = { colour: () => "#1c1430" }, bow: Skin = { colour: () => "#d9483b" }, white: Skin = { colour: () => "#ffffff", glow: 1.6 };
  s.ball([0, 14, 0], [14, 14.7, 14], { ...coat, tufts: 420 }, 32, 22); s.ball([6, 13, 0], [9.6, 10, 9.6], pale); s.ball([1, 34, 0], [11, 10.4, 11], coat, 28, 20); s.ball([9.6, 31.4, 0], [5, 4, 5], pale, 18, 12); s.ball([14.2, 33.6, 0], [1.4, 1.2, 1.8], ink, 12, 8);
  for (const e of [-1, 1]) {
    s.ball([-1, 43, e * 8], [3.4, 4.6, 4.6], coat, 14, 10); s.ball([1.8, 43, e * 8], [1.6, 2.8, 2.8], pale, 12, 8); s.ball([10.4, 37, e * 4.4], [1.1, 1.5, 1.3], ink, 10, 8); s.ball([11.4, 37.7, e * 4.5], [0.4, 0.4, 0.4], white, 6, 4);
    s.limb([[2, 22, e * 11], [8, 17, e * 16], [14, 13, e * 15]], (t) => 4.8 - t * 0.8, coat, 14, 12); s.limb([[4, 5, e * 9], [14, 4.6, e * 13], [21, 5, e * 14]], () => 5.4, coat, 14, 12); s.ball([25, 6, e * 14], [2.6, 4.6, 4.6], pale, 16, 10);
    s.ball([11.2, 24.4, e * 3.6], [1.4, 2.4, 3.4], bow, 12, 8);
  }
  s.ball([12, 24.2, 0], [1.6, 1.7, 1.7], bow, 10, 8);
  // A patch from the time of the accident with the scissors.
  for (let i = 0; i < 9; i++) { const a = (i / 9) * 6.283; s.ball([13.2 - Math.abs(Math.cos(a)) * 0.4, 17 + Math.sin(a) * 3.6, 8 + Math.cos(a) * 3.2], [0.5, 0.45, 0.45], { colour: () => "#3a1c12" }, 6, 4); }
}

/** Fluff with ears, as large as a house for a car of this size. */
export function fluff(s: Soft, x: number, floor: number, z: number, r: number, turn: number): void {
  const c = Math.cos(turn), si = Math.sin(turn), at = (a: number, h: number, b: number): V3 => [x + (a * c + b * si) * r, floor + h * r, z + (-a * si + b * c) * r], grey: Skin = { colour: (u, v) => mix("#3c3358", "#8276a6", v), tufts: 520, long: r * 0.2 };
  s.ball(at(0, 0.95, 0), [r * 1.15, r, r * 1.15], grey, 18, 12, (d) => 1 + 0.12 * Math.sin(d[0] * 7 + 1) * Math.sin(d[1] * 6) * Math.sin(d[2] * 8 + 2));
  for (const e of [-1, 1]) s.limb([at(0.1, 1.6, e * 0.35), at(0, 2.4, e * 0.5), at(-0.3, 3, e * 0.75)], (t) => r * (0.26 - t * 0.1), { colour: () => "#8578a8" }, 8, 8);
}

/** A plush dinosaur, with a long neck or with a large mouth. It faces its own x, and is as high as about fifteen of its own measures. */
export function plushDino(s: Soft, color: string, long: boolean): void {
  const hide: Skin = { colour: (u, v, p) => mix(color, "#fff3dc", (3.6 - p[1]) * 0.22) }, coat: Skin = { colour: () => color }, belly: Skin = { colour: () => "#fff3dc" }, spike: Skin = { colour: () => "#d9483b" };
  s.ball([0, 5, 0], [4.4, 3.8, 4.4], hide, 28, 20); s.limb([[-3, 5, 0], [-7, 3.6, 0], [-11, 1.6, 0.6], [-14, 1.2, 1.4]], (t) => 2.8 - t * 2.3, coat, 14, 20);
  for (const a of [-1, 1]) for (const b of [-1, 1]) s.limb([[a * 2.2, 3.6, b * 2.2], [a * 2.3, 1, b * 2.4]], () => 1.25, coat, 12, 8);
  const H: V3 = long ? [7.6, 14, 0] : [5, 10.4, 0];
  s.limb(long ? [[2.6, 6, 0], [5, 8.4, 0], [6.2, 12, 0], H] : [[2.2, 5.6, 0], [3.2, 7.4, 0], [4.2, 9, 0], H], (t) => (long ? 2 - t * 0.7 : 2.6), coat, 16, 18);
  s.ball([H[0] + 0.8, H[1] + 0.4, 0], long ? [1.9, 1.6, 1.9] : [3, 2.6, 3], coat, 22, 14); s.ball([H[0] + (long ? 2.4 : 3.2), H[1] - 0.2, 0], long ? [1.2, 0.85, 1.2] : [2, 1.4, 2], belly, 16, 10);
  for (const e of [-1, 1]) { s.ball([H[0] + (long ? 1.6 : 2.4), H[1] + (long ? 1.2 : 1.9), e * (long ? 1.1 : 1.6)], [0.6, 0.72, 0.6], { colour: () => "#ffffff", glow: 1.1 }, 12, 8); s.ball([H[0] + (long ? 2.1 : 2.95), H[1] + (long ? 1.2 : 1.9), e * (long ? 1.25 : 1.75)], [0.3, 0.36, 0.3], { colour: () => "#241a3d" }, 8, 6); }
  for (let i = 0; i < 6; i++) { const x = -6 + i * 1.9, y = 6.4 + Math.sin(i * 0.6) * 2.4; s.limb([[x, y, 0], [x - 0.3, y + 1.9, 0]], (t) => 0.85 * (1 - t) + 0.15, spike, 8, 6); }
}
