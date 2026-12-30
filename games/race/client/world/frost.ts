import * as THREE from "three";
import { solid } from "../../../../core/client/device.ts";
import { dice } from "../../../../core/client/nature.ts";
import { clock, noiseUniform, patch, wind } from "../../../../core/client/shade.ts";
import { near } from "./green.ts";
import { rgb, type Kit, type RGB, type V3 } from "./kit.ts";
import type { Yard } from "./parts.ts";

// What makes a snow place live: pines with snow on their branches, soft rounded snow, smoke and powder, and mountains with ridges. See snow.ts.
// None of it is for Low graphics: whoever calls this checks `software`.

/** Sparks in the snow that come and go as you drive past. */
export const GLITTER = `vec3 gq = floor(vAt * 7.); float gh = fract(sin(dot(gq, vec3(12.99, 78.23, 37.72))) * 43758.55); vec3 gv = normalize(cameraPosition - vAt); diffuseColor.rgb += step(.985, gh) * step(.8, fract(gh * 91.7 + dot(gv, vec3(9., 13., 7.)))) * (1. - smoothstep(.1, .5, fwidth(vAt.x) + fwidth(vAt.z))) * .7;`;

// ---------------------------------------------------------------- pines

/** The branches around the two or three cones of a fir of 1 m high: long drooping fronds with a tongue of snow on each. */
function branches(tiers: 2 | 3): THREE.BufferGeometry {
  const rnd = dice(tiers * 17), at: number[] = [], up: number[] = [], col: number[] = [], sway: number[] = [], index: number[] = [];
  const dark = rgb("#1d5846"), mid = rgb("#3b8a62"), white = rgb("#f6f8ff"), blue = rgb("#b7cdf4");
  const point = (a: number, r: number, y: number, side: number, c: RGB, bend: number, lift: number) => {
    const x = Math.cos(a), z = Math.sin(a), n = Math.hypot(x * 0.6, lift, z * 0.6);
    at.push(x * r - z * side, y, z * r + x * side); up.push((x * 0.6) / n, lift / n, (z * 0.6) / n); col.push(...c); sway.push(bend); return at.length / 3 - 1;
  };
  for (let i = 0; i < tiers; i++) {
    const t = i / tiers, q = 0.27 * (1 - t * 0.78), h = 0.14 + t * 0.75, l = tiers > 2 ? 0.4 - i * 0.035 : 0.5 - i * 0.02, many = (tiers > 2 ? 11 : 12) - i * 2;
    for (let j = 0; j < many; j++) {
      const a = ((j + i * 0.5 + (rnd() - 0.5) * 0.35) / many) * 6.2832, long = 0.9 + rnd() * 0.25, w = (q * 3.4) / many + 0.012, out = q * 1.34 * long, low = h - 0.028 - rnd() * 0.025;
      const base = point(a, q * 0.42, h + l * 0.4, 0, dark, 0, 0.8), left = point(a, q * 0.98, h + l * 0.06, -w, mid, 0.5, 0.9), tip = point(a, out, low, 0, mid, 1, 0.7), right = point(a, q * 0.98, h + l * 0.06, w, mid, 0.5, 0.9);
      index.push(base, left, tip, base, tip, right);
      // The snow lies on the middle of the branch and leaves a green rim.
      const s0 = point(a, q * 0.45, h + l * 0.43, 0, white, 0, 1.3), s1 = point(a, q * 0.92, h + l * 0.12 + 0.012, -w * 0.7, white, 0.5, 1.3), s2 = point(a, out * 0.88, low + 0.03, 0, blue, 0.85, 1), s3 = point(a, q * 0.92, h + l * 0.12 + 0.012, w * 0.7, white, 0.5, 1.3);
      index.push(s0, s1, s2, s0, s2, s3);
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(at, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(up, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3)); g.setAttribute("sway", new THREE.Float32BufferAttribute(sway, 1)); g.setIndex(index); return g;
}
const coats: (THREE.Material | undefined)[] = [];
const needles = () => patch(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), {
  key: "pinecoat", uniforms: { time: clock, wind, noise: noiseUniform }, attributes: "attribute vec4 at; attribute float turn; attribute float sway;", head: "uniform float time; uniform vec3 wind; uniform sampler2D noise;",
  bend: "float sn = sin(turn), cs = cos(turn); objectNormal.xz = mat2(cs, sn, -sn, cs) * objectNormal.xz;",
  move: `float sn = sin(turn), cs = cos(turn); vec3 p = transformed; p.xz = mat2(cs, sn, -sn, cs) * p.xz; transformed = at.xyz + p * at.w;
    float gust = texture2D(noise, at.xz * .019 - wind.xy * time * .03).r * wind.z; transformed.xz += wind.xy * sway * sway * gust * .5 * (.6 + .4 * sin(time * 1.9 + at.x)); transformed.y += sway * sin(time * 2.3 + turn * 5. + p.x * 40.) * .09 * gust;`,
  normal: "normal = normalize(vNormal);", light: "totalEmissiveRadiance += diffuseColor.rgb * .13;",
});
/** Remembers the firs that are built, and hangs branches on them in the end. The cones stay, for their shadow and for far away. */
export class Pines {
  private all: [number, number, number, number, number][][] = [[], []];
  add(x: number, y: number, z: number, high: number, tiers: number, turn: number): void { this.all[tiers - 2].push([x, y, z, high, turn]); }
  *bake(y: Yard): Generator<void, void, void> {
    for (const tiers of [2, 3] as const) {
      yield; const list = this.all[tiers - 2], g = new THREE.InstancedBufferGeometry(), base = branches(tiers); if (!list.length) { base.dispose(); continue; }
      g.index = base.index; for (const key in base.attributes) g.setAttribute(key, base.attributes[key]);
      g.setAttribute("at", new THREE.InstancedBufferAttribute(new Float32Array(list.flatMap((p) => p.slice(0, 4))), 4)); g.setAttribute("turn", new THREE.InstancedBufferAttribute(new Float32Array(list.map((p) => p[4])), 1));
      const m = new THREE.Mesh(g, (coats[tiers] ??= needles())); m.receiveShadow = true; y.extra.push(near(y, m, 120));
    }
  }
}

// ---------------------------------------------------------------- soft snow

const CELL = 260;
let pillow: THREE.Material | null = null;
const pillowMaterial = () => (pillow ??= patch(solid({ vertexColors: true, roughness: 0.85 }), {
  key: "pillow", head: "varying vec3 vAt;", vertex: "vAt = (modelMatrix * vec4(transformed, 1.)).xyz;", color: GLITTER, light: "totalEmissiveRadiance += diffuseColor.rgb * vec3(.02, .035, .07);",
}));
/** Across a roll: where (-1 to 1), how high, and how the light falls on it. */
const ACROSS: [number, number, number][] = [[-1, -0.12, 0], [-0.74, 0.66, 1], [0, 1, 2], [0.74, 0.66, 1], [1, -0.12, 0]];
/** Rounded snow: rolls along a line and domes. All of it together is one shape for each piece of the world. */
export class Soft {
  private cells = new Map<number, { at: number[]; up: number[]; col: number[]; index: number[] }>();
  private tones = [rgb("#9db6ea"), rgb("#e0eafb"), rgb("#fff8ec")];
  /** A colour, warm on the side where the sun is and blue on the other. That gives white on white its shape. */
  private lit(tone: number, nx: number, nz: number): RGB { const s = Math.max(0, Math.min(1, (nx * -0.8 + nz * 0.6) * 0.8 + 0.5)), [r, g, b] = this.tones[tone]; return [r * (0.62 + 0.45 * s), g * (0.73 + 0.3 * s), b * (0.97 + 0.02 * s)]; }
  private cell(x: number, z: number) { const key = Math.floor(x / CELL) * 4096 + Math.floor(z / CELL); let c = this.cells.get(key); if (!c) this.cells.set(key, (c = { at: [], up: [], col: [], index: [] })); return c; }
  /** A roll through these places. `wide` and `high` may differ at every place; its ends go down to nothing. */
  roll(line: readonly V3[], wide: number | ((i: number) => number), high: number | ((i: number) => number), open = false): void {
    if (line.length < 2) return; const c = this.cell(line[0][0], line[0][2]), first = c.at.length / 3, n = line.length;
    for (let i = 0; i < n; i++) {
      const [x, y, z] = line[i], a = line[Math.max(0, i - 1)], b = line[Math.min(n - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1, sx = -(b[2] - a[2]) / l, sz = (b[0] - a[0]) / l, end = !open && (i === 0 || i === n - 1) ? 0.12 : 1;
      const W = (typeof wide === "number" ? wide : wide(i)) * (0.4 + 0.6 * end), H = (typeof high === "number" ? high : high(i)) * end;
      for (const [u, v, tone] of ACROSS) { const nx = sx * u * 0.95, ny = 1.05 - Math.abs(u) * 0.75, nz = sz * u * 0.95, len = Math.hypot(nx, ny, nz); c.at.push(x + sx * u * W, y + v * H, z + sz * u * W); c.up.push(nx / len, ny / len, nz / len); c.col.push(...this.lit(tone, sx * u, sz * u)); }
      if (i) for (let j = 0; j < 4; j++) { const p = first + (i - 1) * 5 + j, q = p + 5; c.index.push(p, p + 1, q + 1, p, q + 1, q); }
    }
  }
  dome(x: number, y: number, z: number, r: number, high: number, sides = 9): void {
    const c = this.cell(x, z), first = c.at.length / 3, RINGS: [number, number, number][] = [[1.08, -0.15, 0], [0.86, 0.5, 1], [0.48, 0.87, 2]];
    RINGS.forEach(([R, v, tone], j) => { for (let i = 0; i < sides; i++) { const a = (i / sides) * 6.2832 + j * 0.3, wob = 1 + 0.12 * Math.sin(i * 2.7 + x + z), nx = Math.cos(a), nz = Math.sin(a), out = 1 - j * 0.36, ny = 0.25 + j * 0.45, l = Math.hypot(nx * out, ny, nz * out); c.at.push(x + nx * r * R * wob, y + v * high, z + nz * r * R * wob); c.up.push((nx * out) / l, ny / l, (nz * out) / l); c.col.push(...this.lit(tone, nx * out, nz * out)); } });
    c.at.push(x, y + high, z); c.up.push(0, 1, 0); c.col.push(...this.lit(2, -0.3, 0.2));
    for (let j = 0; j < 2; j++) for (let i = 0; i < sides; i++) { const p = first + j * sides + i, q = first + j * sides + ((i + 1) % sides); c.index.push(p, p + sides, q + sides, p, q + sides, q); }
    for (let i = 0; i < sides; i++) c.index.push(first + 2 * sides + i, first + 3 * sides, first + 2 * sides + ((i + 1) % sides));
  }
  *bake(y: Yard): Generator<void, void, void> {
    for (const c of this.cells.values()) {
      yield; const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(c.at, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(c.up, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(c.col, 3)); g.setIndex(c.index); g.computeBoundingSphere();
      const m = new THREE.Mesh(g, pillowMaterial()); m.receiveShadow = true; m.matrixAutoUpdate = false; y.extra.push(m);
    }
    this.cells.clear();
  }
}

// ---------------------------------------------------------------- smoke, powder and snowballs

/** Soft round puffs that go from a place with a speed, fall with `down`, and start again: smoke, blown powder, and balls of snow. One draw call. */
export class Puffs {
  private at: number[] = []; private go: number[] = []; private how: number[] = []; private tint: number[] = [];
  /** `life` in seconds, `from` is when in it this one is, `size` in metres at the start, `grow` times as large at the end. A `solid` one does not fade in and out. */
  add(at: V3, go: V3, o: { life: number; from: number; size: number; color: string; grow?: number; down?: number; alpha?: number; solid?: boolean }): void {
    this.at.push(...at); this.go.push(...go, o.down ?? 0); this.how.push(o.from, o.life, o.size, o.grow ?? 1); this.tint.push(...rgb(o.color), o.solid ? -(o.alpha ?? 1) : (o.alpha ?? 0.6));
  }
  mesh(): THREE.Object3D {
    const g = new THREE.BufferGeometry(), f = (v: number[], n: number) => new THREE.Float32BufferAttribute(v, n); g.setAttribute("position", f(this.at, 3)); g.setAttribute("go", f(this.go, 4)); g.setAttribute("how", f(this.how, 4)); g.setAttribute("tint", f(this.tint, 4));
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { time: clock, wind },
      vertexShader: "attribute vec4 go, how, tint; uniform float time; uniform vec3 wind; varying vec4 c; void main() { float t = fract(time / how.y + how.x), s = t * how.y; vec3 p = position + go.xyz * s; p.y -= go.w * s * s * .5; if (tint.a > 0.) p.xz += wind.xy * t * t * 2.5; vec4 v = viewMatrix * vec4(p, 1.); float far = -v.z; c = vec4(tint.rgb, (tint.a < 0. ? -tint.a : tint.a * smoothstep(0., .15, t) * (1. - t)) * smoothstep(150., 90., far) * smoothstep(3., 8., far)); gl_Position = projectionMatrix * v; gl_PointSize = projectionMatrix[1][1] * 360. * how.z * mix(1., how.w, t) / max(1., far); }",
      fragmentShader: "varying vec4 c; void main() { vec2 q = gl_PointCoord - .5; float r = length(q) * 2.; if (r > 1. || c.a < .02) discard; gl_FragColor = vec4(c.rgb * (1. - .22 * smoothstep(-.1, .4, q.y)), c.a * smoothstep(1., .5, r));\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}" });
    const p = new THREE.Points(g, m); p.frustumCulled = false; p.renderOrder = 6; p.userData.free = () => { g.dispose(); m.dispose(); }; return p;
  }
}

// ---------------------------------------------------------------- mountains

let stone: THREE.Material | null = null;
/** Snow and rock are painted on for every dot of the screen: a ragged snow line, snow that runs down the gullies, bands and streaks in the rock. */
const mountainMaterial = () => (stone ??= patch(solid({ roughness: 0.95 }), {
  key: "mountain", uniforms: { noise: noiseUniform }, attributes: "attribute vec3 place;", head: "varying vec3 vPlace, vAt, vUp; uniform sampler2D noise; vec4 nz(vec2 p) { return texture2D(noise, p); }", vertex: "vAt = (modelMatrix * vec4(transformed, 1.)).xyz; vUp = normal; vPlace = place;",
  // place: how high from 0 to 1, how far out on a spur, and the angle around.
  color: `vec3 up = normalize(vUp); float h = vPlace.x, spur = vPlace.y; vec2 round_ = vec2(vPlace.z, h);
    vec4 big = nz(round_ * vec2(.9, .7) + vAt.xz * .0021), streak = nz(round_ * vec2(5.5, .55)), fine = nz(vAt.xz * .031 + vAt.y * vec2(.019, .027));
    float cover = smoothstep(.0, .08, h - .46 + (big.r - .5) * .55 + (streak.g - .5) * .8 + (.45 - spur) * .42 + (up.y - .55) * .55 + (fine.b - .5) * .18);
    float band = nz(vec2(h * 2.3 + (big.g - .5) * .35, .4)).r;
    vec3 rock = mix(vec3(.05, .08, .2), vec3(.25, .24, .34), smoothstep(.34, .66, band)) * (.55 + .9 * streak.b) * (.8 + .4 * fine.r);
    // Snow that stays lying on ledges between the bands, far below the snow line.
    float ledge = smoothstep(.56, .66, nz(vec2(h * 6.5 + (big.g - .5) * 1.1 + (fine.r - .5) * .35, .8)).g) * smoothstep(.34, .55, fine.g * .5 + streak.r * .5) * smoothstep(.04, .16, h);
    cover = max(cover, ledge * .9);
    vec3 white = vec3(.8, .86, .95) * (.93 + .12 * fine.g);
    float sun = dot(up, normalize(vec3(-.62, .5, .46))), ridge = smoothstep(.45, .95, spur);
    vec3 c = mix(rock, white, cover) * mix(vec3(.72, .82, 1.08), vec3(1.2, 1.07, .9), smoothstep(-.25, .65, sun + (fine.g - .5) * .3)) * mix(.84, 1.08, ridge);
    diffuseColor.rgb = c;`,
  light: "totalEmissiveRadiance += diffuseColor.rgb * vec3(.015, .03, .07);",
}));
/** Mountains with spurs and gullies, all in one shape. */
export class Mountains {
  private at: number[] = []; private place: number[] = []; private index: number[] = [];
  add(seed: number, x: number, y: number, z: number, r: number, high: number, sides = 40): void {
    const rnd = dice(seed), turn = rnd() * 6.28, spurs = 4 + Math.floor(rnd() * 3), p = rnd() * 6, RINGS = 11, first = this.at.length / 3;
    for (let j = 0; j <= RINGS; j++) {
      const u = j / RINGS, h = u * 1.08 - 0.08, wide = 1.25 * (1 - u) ** 1.35 + 0.035 * (1 - u);
      // One point twice where the round closes, or the paint would run backwards there.
      let start: [number, number, number, number] = [0, 0, 0, 0];
      for (let i = 0; i <= sides; i++) {
        if (i < sides) {
          const a = turn + ((i + (j % 2) * 0.5) / sides) * 6.2832, spur = j === RINGS ? 0.7 : Math.abs(Math.sin((i / sides) * Math.PI * spurs + p + Math.sin(j * 0.8 + p) * 0.5)), R = r * wide * (0.68 + 0.5 * spur + rnd() * 0.17), up = j && j < RINGS ? (spur - 0.5) * 0.1 + (rnd() - 0.5) * 0.065 : 0;
          const q: [number, number, number, number] = [x + Math.cos(a) * R, y + (h + up) * high, z + Math.sin(a) * R, spur]; if (!i) start = q; this.at.push(q[0], q[1], q[2]); this.place.push(h + up, spur, i / sides);
        } else { this.at.push(start[0], start[1], start[2]); this.place.push((start[1] - y) / high, start[3], 1); }
      }
      if (j) for (let i = 0; i < sides; i++) { const a = first + (j - 1) * (sides + 1) + i, b = a + sides + 1; if (j % 2) this.index.push(a, b, a + 1, a + 1, b, b + 1); else this.index.push(a, b, b + 1, a, b + 1, a + 1); }
    }
  }
  mesh(shadow: boolean): THREE.Mesh {
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(this.at, 3)); g.setAttribute("place", new THREE.Float32BufferAttribute(this.place, 3)); g.setIndex(this.index);
    // Half sharp and half soft: the spurs stay crisp without big flat plates.
    const flat = g.toNonIndexed(); flat.computeVertexNormals(); g.computeVertexNormals();
    const soft = g.getAttribute("normal"), sharp = flat.getAttribute("normal"), n = new THREE.Vector3(), m = new THREE.Vector3();
    this.index.forEach((from, i) => { n.fromBufferAttribute(soft, from); m.fromBufferAttribute(sharp, i).lerp(n, 0.55).normalize(); sharp.setXYZ(i, m.x, m.y, m.z); });
    g.dispose(); flat.computeBoundingSphere();
    const mesh = new THREE.Mesh(flat, mountainMaterial()); mesh.castShadow = shadow; mesh.receiveShadow = false; mesh.matrixAutoUpdate = false; return mesh;
  }
}

// ---------------------------------------------------------------- ice

let blue: THREE.Material | null = null;
/** Old ice that gives light from deep inside: what you see in it moves behind its skin as you drive past, with bright cracks on top. */
const iceMaterial = () => (blue ??= patch(new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), {
  key: "cave", uniforms: { noise: noiseUniform, time: clock }, attributes: "attribute vec2 wall;", head: "varying vec3 vAt, vUp; varying vec2 vWall; uniform sampler2D noise; uniform float time; vec4 nz(vec2 p) { return texture2D(noise, p); }", vertex: "vAt = (modelMatrix * vec4(transformed, 1.)).xyz; vUp = normal; vWall = wall;",
  // wall: metres along the road, and from one foot over the top to the other from 0 to 1.
  color: `vec2 q = vec2(vWall.x, vWall.y * 30.); vec3 eye = normalize(vAt - cameraPosition); vec2 deep = vec2(dot(eye.xz, vec2(.7, .7)), eye.y) * 6.;
    float far = nz((q + deep) * .021).r, mid = nz((q + deep * .4) * vec2(.06, .035) + 3.).g, skin = nz(q * vec2(.11, .05) + 7.).b;
    float crack = smoothstep(.035, .0, abs(nz(q * .037 + 11.).r - .5 + (nz(q * .2).g - .5) * .09)) * .13;
    vec3 c = mix(vec3(.003, .018, .11), vec3(.008, .13, .46), smoothstep(.25, .7, mid * .6 + skin * .4));
    c = mix(c, vec3(.05, .55, .85), smoothstep(.52, .74, far) * (.85 + .15 * sin(time * 1.3 + vWall.x * .11)));
    c += vec3(.4, .8, 1.) * pow(smoothstep(.66, .84, far), 2.) * .8 + vec3(.25, .6, .8) * crack;
    float rim = pow(1. - abs(dot(normalize(vUp), eye)), 3.); c += vec3(.05, .25, .45) * rim; c *= mix(.55, 1.15, smoothstep(.0, .12, min(vWall.y, 1. - vWall.y)));
    diffuseColor.rgb = c;`,
}));
/** The inside of a tunnel of ice through these rings, each from one foot to the other. */
export function tunnel(rings: readonly (readonly V3[])[], step: number): THREE.Mesh {
  const n = rings[0].length, at: number[] = [], wall: number[] = [], index: number[] = [];
  rings.forEach((ring, i) => ring.forEach((v, j) => { at.push(...v); wall.push(i * step, j / (n - 1)); if (i && j) { const a = (i - 1) * n + j - 1, b = i * n + j - 1; index.push(a, b, b + 1, a, b + 1, a + 1); } }));
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(at, 3)); g.setAttribute("wall", new THREE.Float32BufferAttribute(wall, 2)); g.setIndex(index); g.computeVertexNormals();
  const m = new THREE.Mesh(g, iceMaterial()); m.matrixAutoUpdate = false; return m;
}
