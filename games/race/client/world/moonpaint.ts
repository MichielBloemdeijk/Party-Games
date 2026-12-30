import * as THREE from "three";
import { dice } from "../../../../core/client/nature.ts";
import { clock, noiseUniform, patch } from "../../../../core/client/shade.ts";
import { rgb, type RGB, type V3 } from "./kit.ts";

// What makes the Moon look grand and the studio look made: ridges on the horizon, an Earth with clouds, the milky way, and backstage painted canvases,
// plywood with grain and screws, light that stands in the air and dust that turns in it. See moon.ts. None of it is for Low graphics: whoever calls this checks `software`.

/** Where the sun of the Moon stands, as in the light of moon.ts. */
const SUN = new THREE.Vector3(-0.55, 0.78, 0.42).normalize();
const clamp = (v: number) => Math.max(0, Math.min(1, v));

function geometry(data: Record<string, [number[], number]>, index?: number[]): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry(); for (const [name, [list, size]] of Object.entries(data)) g.setAttribute(name, new THREE.Float32BufferAttribute(list, size));
  if (index) g.setIndex(index); g.computeBoundingSphere(); return g;
}

// ---------------------------------------------------------------- the Moon

/**
 * Mountains along `line`, which goes round the set with the set on its right. From the road they are rock with spurs and gullies and hard shade;
 * from behind you see that they are boards of plywood.
 */
export function ridges(line: [number, number][], ground: (x: number, z: number) => number): THREE.Mesh {
  const rnd = dice(91), STEP = 3.6, pts: [x: number, z: number, nx: number, nz: number][] = [];
  for (let i = 0; i + 1 < line.length; i++) {
    const [ax, az] = line[i], [bx, bz] = line[i + 1], len = Math.hypot(bx - ax, bz - az), n = Math.round(len / STEP);
    for (let j = 0; j < n + (i + 2 === line.length ? 1 : 0); j++) pts.push([ax + ((bx - ax) * j) / n, az + ((bz - az) * j) / n, (bz - az) / len, -(bx - ax) / len]);
  }
  // Peaks of several sizes: each is a straight-sided tent, and the highest one wins.
  const peaks = (every: number, low: number, high: number, wide: number) => { const list: [number, number, number][] = []; for (let u = -20; u < pts.length * STEP + 20; u += every * (0.6 + rnd() * 0.8)) list.push([u, low + rnd() * (high - low), every * wide * (0.7 + rnd() * 0.7)]); return (u: number) => { let h = 0; for (const [m, top, w] of list) { const d = Math.abs(u - m) / w; if (d < 1) h = Math.max(h, top * (1 - d) ** 1.15); } return h; }; };
  const big = peaks(74, 22, 46, 1.05), small = peaks(21, 4, 14, 1.1), teeth = peaks(9, 1, 4.5, 1), spur = peaks(17, 0.3, 1, 1), ROWS = 9;
  const at: V3[][] = pts.map(([x, z, nx, nz], i) => {
    const u = i * STEP, h = 7 + big(u) + small(u) * 0.75 + teeth(u), base = ground(x, z) - 3;
    return Array.from({ length: ROWS + 1 }, (_, j): V3 => {
      const t = j / ROWS, out = (1 - t) ** 1.25 * (10 + h * 0.55) * (0.72 + 0.6 * spur(u + t * 26)) * (j ? 1 : 1.15), bumps = j && j < ROWS ? (spur(u * 1.7 + j * 11) - 0.4) * 3.2 : 0;
      return [x + nx * (out + bumps), base + h * t ** 1.05 + (j && j < ROWS ? (teeth(u + j * 23) - 2) * 0.8 : 0), z + nz * (out + bumps)];
    });
  });
  const pos: number[] = [], col: number[] = [], wood: number[] = [], nor: number[] = [], index: number[] = [], a = new THREE.Vector3(), b = new THREE.Vector3(), n = new THREE.Vector3();
  const lit = rgb("#bfc1ce"), shade = rgb("#2b3157"), dust = rgb("#8e90a6"), ply = [rgb("#9a6c42"), rgb("#86592f")];
  const point = (v: V3, c: RGB, normal: THREE.Vector3, timber: number) => { pos.push(...v); col.push(...c); nor.push(normal.x, normal.y, normal.z); wood.push(timber); return pos.length / 3 - 1; };
  // The rock has one normal in every point, so that the light runs over it instead of stopping at every edge.
  for (let i = 0; i < pts.length; i++) for (let j = 0; j <= ROWS; j++) {
    a.fromArray(at[Math.min(pts.length - 1, i + 1)][j]).sub(n.fromArray(at[Math.max(0, i - 1)][j])); b.fromArray(at[i][Math.min(ROWS, j + 1)]).sub(n.fromArray(at[i][Math.max(0, j - 1)])); n.crossVectors(a, b).normalize(); if (n.x * pts[i][2] + n.z * pts[i][3] + n.y < 0) n.negate();
    const t = j / ROWS, k = 0.9 + rnd() * 0.16; point(at[i][j], [0, 1, 2].map((c) => (lit[c] + (dust[c] - lit[c]) * (1 - t) * 0.7) * k) as unknown as RGB, n, 0);
  }
  for (let i = 0; i + 1 < pts.length; i++) for (let j = 0; j < ROWS; j++) { const p = i * (ROWS + 1) + j, q = p + ROWS + 1; if ((i + j) % 2) index.push(p, q + 1, q, p, p + 1, q + 1); else index.push(p, p + 1, q, q, p + 1, q + 1); }
  // The back: one board from the top to the floor, seen only from outside the set.
  for (let i = 0; i + 1 < pts.length; i++) {
    const p = at[i][ROWS], q = at[i + 1][ROWS], down = (v: V3): V3 => [v[0], -6, v[2]], tone = ply[(i >> 2) % 2]; n.set(-pts[i][2], 0, -pts[i][3]);
    const k = [p, down(p), q, down(q)].map((v) => point(v, tone, n, 1)); index.push(k[0], k[1], k[2], k[2], k[1], k[3]);
  }
  const m = patch(new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }), {
    key: "moonridge", uniforms: { noise: noiseUniform }, attributes: "attribute float timber;", head: "varying vec4 vRidge; varying vec3 vSlope; uniform sampler2D noise;", vertex: "vRidge = vec4((modelMatrix * vec4(transformed, 1.)).xyz, timber); vSlope = normal;",
    // Strata, scree that runs down, and specks. Nothing of it on the wood.
    color: `vec2 q = vec2(vRidge.x + vRidge.z, vRidge.y);
      if (vRidge.w < .5) { vec4 n = texture2D(noise, q * vec2(.021, .05)), r = texture2D(noise, q * vec2(.043, .016)), t = texture2D(noise, q * vec2(.15, .11));
        // Gullies and ribs that run down bend the light; between sun and shade there is a hard edge, as where there is no air.
        vec3 bend = normalize(vSlope + vec3(r.g - .5, (t.g - .5) * .5, r.b - .5) * 1.7 + vec3(t.r - .5, 0., t.b - .5) * .8); float sun = smoothstep(.02, .42, dot(bend, vec3(-.55, .78, .42)) - .12);
        diffuseColor.rgb = mix(vec3(.028, .036, .09), diffuseColor.rgb, sun) * (.82 + .36 * n.r) * (.93 + .14 * smoothstep(.45, .55, fract(vRidge.y * .11 + n.g * 1.4)));
      } else diffuseColor.rgb *= .85 + .3 * texture2D(noise, q * vec2(.03, .4)).g;`,
  });
  return new THREE.Mesh(geometry({ position: [pos, 3], normal: [nor, 3], color: [col, 3], timber: [wood, 1] }, index), m);
}

/** The Earth as a painter at this studio would be proud of: seas, land, clouds that go round, a night side and a thin blue rim. */
export function earth(R: number): THREE.Mesh {
  const m = patch(new THREE.MeshBasicMaterial(), {
    key: "moonearth", uniforms: { noise: noiseUniform, time: clock, sun: { value: SUN } }, head: "varying vec3 vOn, vFace, vEye; uniform sampler2D noise; uniform float time; uniform vec3 sun;",
    vertex: "vOn = normalize(position); vFace = normalize(mat3(modelMatrix) * normal); vEye = cameraPosition - (modelMatrix * vec4(transformed, 1.)).xyz;",
    color: `vec3 p = normalize(vOn), w = p * p; w /= w.x + w.y + w.z;
      #define TRI(f, o) (texture2D(noise, p.yz * f + o).r * w.x + texture2D(noise, p.xz * f + o + .37).r * w.y + texture2D(noise, p.xy * f + o + .71).r * w.z)
      float h = TRI(.34, vec2(.13, .5)) * .68 + TRI(1.1, vec2(.4, .1)) * .32, land = smoothstep(.515, .535, h);
      vec3 sea = mix(vec3(.01, .09, .34), vec3(.03, .34, .62), smoothstep(.42, .52, h)), soil = mix(vec3(.07, .33, .09), vec3(.55, .4, .15), smoothstep(.45, .65, TRI(.7, vec2(.8, .2))));
      vec3 c = mix(sea, soil, land); c = mix(c, vec3(.85, .9, 1.), smoothstep(.8, .9, abs(p.y) + h * .12));
      float cl = smoothstep(.48, .68, texture2D(noise, vec2(p.x + p.z * .4 + time * .006, p.y * 2.3 + p.z * .2) * .42).g * .6 + TRI(1.6, vec2(time * .004, 0.)) * .45); c = mix(c, vec3(.95, .97, 1.), cl * .88);
      vec3 n = normalize(vFace), e = normalize(vEye); float day = smoothstep(-.25, .55, dot(n, normalize(sun + e * .6))), rim = pow(1. - clamp(dot(n, e), 0., 1.), 2.4);
      diffuseColor.rgb = c * (.12 + .98 * day) + vec3(.2, .5, 1.) * rim * (.25 + .9 * day);`,
  });
  return new THREE.Mesh(new THREE.SphereGeometry(R, 40, 28), m);
}

/** The milky way: a broad band of faint light across the sky over the Moon. */
export function milkyWay(mid: [number, number]): THREE.Mesh {
  const pos: number[] = [], uv: number[] = [], index: number[] = [], N = 40, R = 720;
  for (let i = 0; i <= N; i++) {
    const t = i / N, a = -0.35 + t * (Math.PI + 0.7);
    for (const [v, off] of [[0, -0.17], [1, 0.17]]) { const e = 0.04 + Math.sin(t * Math.PI) * 0.36 + (t - 0.5) * 0.16 + off; pos.push(mid[0] + Math.cos(a) * Math.cos(e) * R, Math.sin(e) * R, mid[1] + Math.sin(a) * Math.cos(e) * R); uv.push(t, v); }
    if (i < N) { const k = i * 2; index.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); }
  }
  const m = patch(new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false }), {
    key: "moonmilk", uniforms: { noise: noiseUniform }, head: "varying vec2 vMilk; uniform sampler2D noise;", vertex: "vMilk = uv;",
    color: `vec2 q = vMilk * vec2(5., 1.); vec4 n = texture2D(noise, q * .42), f = texture2D(noise, q * 1.9);
      float d = (vMilk.y - .5) * 2. + (n.r - .5) * .9, band = exp(-d * d * 4.) * smoothstep(0., .12, vMilk.x) * smoothstep(1., .88, vMilk.x) * smoothstep(1., .7, abs(vMilk.y - .5) * 2.);
      float dark = smoothstep(.5, .66, texture2D(noise, q * .9 + .3).g) * exp(-d * d * 14.);
      vec3 c = mix(vec3(.06, .08, .22), vec3(.3, .2, .34), smoothstep(.4, .65, n.g)) * band * (.5 + f.r) * (1. - .8 * dark);
      vec2 cell = floor(vMilk * vec2(900., 90.)); float h = fract(sin(dot(cell, vec2(12.99, 78.23))) * 43758.55); c += vec3(.75, .8, 1.) * step(.985 - band * .03, h) * band * .55;
      diffuseColor = vec4(c, 1.);`,
  });
  const mesh = new THREE.Mesh(geometry({ position: [pos, 3], uv: [uv, 2] }, index), m); mesh.renderOrder = -1; return mesh;
}

// ---------------------------------------------------------------- the studio

/** Painted canvases that hang along the walls of the shed, each with lamps above it. */
export class Canvases {
  private pos: number[] = []; private at: number[] = []; private index: number[] = [];
  /** From the bottom left corner to the bottom right one, seen from the front. `kind` is what is on it, 0..3. */
  add(a: [number, number], b: [number, number], low: number, high: number, kind: number): void {
    const k = this.pos.length / 3, wide = Math.hypot(b[0] - a[0], b[1] - a[1]), tall = high - low;
    for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]]) { this.pos.push(u ? b[0] : a[0], v ? high : low, u ? b[1] : a[1]); this.at.push(u * wide, v * tall, wide, tall, kind); }
    this.index.push(k, k + 1, k + 2, k, k + 2, k + 3);
  }
  mesh(): THREE.Mesh {
    const at: number[] = [], kind: number[] = []; for (let i = 0; i < this.at.length; i += 5) { at.push(...this.at.slice(i, i + 4)); kind.push(this.at[i + 4]); }
    const m = patch(new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), {
      key: "mooncanvas", uniforms: { noise: noiseUniform }, attributes: "attribute vec4 canvas; attribute float scene;", head: "varying vec4 vCanvas; varying float vScene; uniform sampler2D noise; vec3 lin(float r, float g, float b) { return pow(vec3(r, g, b), vec3(2.2)); }",
      vertex: "vCanvas = canvas; vScene = scene;",
      color: `vec2 q = vCanvas.xy; float W = vCanvas.z, H = vCanvas.w, v = q.y / H; int k = int(vScene + .5); vec2 s = q + vScene * 37.; vec4 n = texture2D(noise, s * .011), m = texture2D(noise, s * .05), g = texture2D(noise, s * .23); vec3 c;
        float hills = .3 + .26 * texture2D(noise, vec2(s.x * .006, .2)).r + .08 * texture2D(noise, vec2(s.x * .029, .6)).g - .12, near = .1 + .2 * texture2D(noise, vec2(s.x * .011 + .5, .8)).r;
        if (k == 0) { // A summer day: clouds, and green hills.
          c = mix(lin(.78, .9, 1.), lin(.2, .48, .86), v); c = mix(c, lin(1., .98, .94), smoothstep(.54, .66, texture2D(noise, s * vec2(.012, .03)).g * .75 + m.r * .3) * smoothstep(.3, .55, v));
          c = mix(c, lin(.45, .66, .55), step(v, hills)); c = mix(c, lin(.26, .52, .22) * (.8 + .4 * m.g), step(v, near));
        } else if (k == 1) { // A desert at sunset.
          c = mix(lin(1., .72, .36), lin(.45, .2, .55), smoothstep(.2, .9, v)); float sun = length(q - vec2(W * .63, H * .56)); c = mix(c, lin(1., .92, .6), smoothstep(H * .17, H * .16, sun));
          float mesa = .24 + .3 * smoothstep(.5, .53, texture2D(noise, vec2(s.x * .009, .4)).g) + .03 * m.r; c = mix(c, lin(.62, .24, .28), step(v, mesa)); c = mix(c, lin(.86, .46, .24) * (.85 + .3 * m.g), step(v, near));
        } else if (k == 2) { // The Moon itself, not finished: the Earth is there, the right third is still bare.
          c = lin(.03, .04, .12); vec2 cell = floor(q * 1.3); float h = fract(sin(dot(cell, vec2(12.99, 78.23))) * 43758.55); c += step(.975, h) * .7;
          vec2 e = q - vec2(W * .24, H * .66); float r = length(e) / (H * .2); c = mix(c, mix(lin(.1, .35, .8), lin(.3, .65, .3), step(.52, texture2D(noise, e * .085 + .2).r)) * (1.15 - .5 * smoothstep(-.3, 1., (e.x - e.y) / (H * .2))), smoothstep(1.02, .98, r));
          c = mix(c, lin(.45, .47, .56) * (.8 + .4 * m.r), step(v, hills + .04)); c = mix(c, lin(.76, .77, .82) * (.82 + .35 * n.g + .1 * g.r), step(v, near + .06));
          float raw = step(W * .68 + (m.b - .5) * 9. + sin(q.y * 1.7) * .6, q.x); c = mix(c, lin(.86, .8, .66), raw); c = mix(c, lin(.45, .4, .34), raw * step(abs(v - hills - .04), .006));
        } else { // Snowy peaks under a pink morning.
          c = mix(lin(1., .8, .76), lin(.42, .56, .9), v); float peak = .24 + .42 * (1. - abs(fract(s.x / 34.) - .5) * 2.) * (.55 + .45 * texture2D(noise, vec2(floor(s.x / 34.) * .13, .3)).r);
          c = mix(c, mix(lin(.4, .38, .66), lin(.97, .95, 1.), step(peak - .13 + .07 * m.r, v)), step(v, peak)); c = mix(c, lin(.16, .34, .34), step(v, near + .03 * abs(fract(q.x * .7) - .5)));
        }
        // Strokes of a broad brush, the folds of the cloth, its hem, and the lamps above it.
        c *= .9 + .2 * texture2D(noise, s * vec2(.09, .4)).r; c *= .93 + .07 * sin(q.x * 1.1 + 2. * sin(q.x * .31));
        float lamp = fract(q.x / 11.5) - .5, lit = exp(-lamp * lamp * 14. * (1.4 - v)) * smoothstep(.1, 1., v); c *= .5 + .28 * v + lit * vec3(.6, .46, .28);
        c = mix(c, lin(.55, .42, .28), step(min(min(q.x, W - q.x), min(q.y, H - q.y)), .45));
        diffuseColor.rgb = c;`,
    });
    return new THREE.Mesh(geometry({ position: [this.pos, 3], canvas: [at, 4], scene: [kind, 1] }, this.index), m);
  }
}

/** Sheets of plywood: grain that goes round knots, joints between the sheets, and screws that hold them. */
export class Plywood {
  private pos: number[] = []; private normal: number[] = []; private col: number[] = []; private at: number[] = []; private index: number[] = [];
  /** A quad, seen from the side from which it turns to the left: bottom left, bottom right, top right, top left. `u` is how far along the wall its left side is. */
  quad(p: V3[], color: string, u: number): void {
    const k = this.pos.length / 3, a = new THREE.Vector3(...p[1]).sub(new THREE.Vector3(...p[0])), n = a.clone().cross(new THREE.Vector3(...p[3]).sub(new THREE.Vector3(...p[0]))).normalize(), wide = a.length(), c = new THREE.Color(color), low = p[0][1];
    for (let i = 0; i < 4; i++) { this.pos.push(...p[i]); this.normal.push(n.x, n.y, n.z); this.col.push(c.r, c.g, c.b); this.at.push(u + (i === 1 || i === 2 ? wide : 0), p[i][1] - low); }
    this.index.push(k, k + 1, k + 2, k, k + 2, k + 3);
  }
  mesh(): THREE.Mesh {
    const m = patch(new THREE.MeshLambertMaterial({ vertexColors: true }), {
      key: "moonply", uniforms: { noise: noiseUniform }, attributes: "attribute vec2 sheet;", head: "varying vec2 vSheet; uniform sampler2D noise;", vertex: "vSheet = sheet;",
      color: `vec2 q = vSheet; float e = fwidth(q.x) + fwidth(q.y), fine = 1. - smoothstep(.05, .5, e); float id = floor(q.x / 2.6); vec2 s = vec2(fract(q.x / 2.6) * 2.6, q.y);
        vec4 n = texture2D(noise, vec2(q.x * .09 + id * .31, q.y * .03)), w = texture2D(noise, q * .055);
        float ring = fract(q.x * 1.9 + n.r * 9. + sin(q.y * .5 + id * 2.) * .5); diffuseColor.rgb *= mix(1., .78 + .34 * smoothstep(0., .7, ring) * smoothstep(1., .85, ring) + .08, .35 + .65 * fine) * (.82 + .36 * w.r) * (.9 + .2 * fract(id * .618));
        float joint = min(s.x, 2.6 - s.x); diffuseColor.rgb *= 1. - .45 * smoothstep(.09 + e, .03, joint);
        vec2 screw = vec2(min(abs(s.x - .22), abs(s.x - 2.38)), abs(fract(s.y / 1.7 + .12) - .5) * 1.7); float d = length(screw);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.04, .03, .03), smoothstep(.12 + e * .5, .07, d) * fine); diffuseColor.rgb += vec3(.5, .48, .44) * smoothstep(.07 + e * .4, .03, d) * fine;
        diffuseColor.rgb *= .8 + .28 * smoothstep(0., 2.2, q.y);`,
      light: "totalEmissiveRadiance += diffuseColor.rgb * vec3(.2, .14, .08);",
    });
    const mesh = new THREE.Mesh(geometry({ position: [this.pos, 3], normal: [this.normal, 3], color: [this.col, 3], sheet: [this.at, 2] }, this.index), m); mesh.receiveShadow = true; return mesh;
  }
}

/** Light that you see in the air and on the floor, the dust that turns in it, and the glints on foil. */
export class Glow {
  private pos: number[] = []; private col: number[] = []; private index: number[] = [];
  private motes: number[] = []; private seed: number[] = []; private readonly rnd = dice(57);
  private point(p: V3, c: THREE.Color, f: number): number { this.pos.push(...p); this.col.push(c.r * f, c.g * f, c.b * f); return this.pos.length / 3 - 1; }
  /** A round spot of light on the floor. */
  pool(x: number, y: number, z: number, r: number, color: string, power = 0.34): void {
    const c = new THREE.Color(color), n = 16, mid = this.point([x, y, z], c, power), ring = (q: number, f: number) => Array.from({ length: n }, (_, i) => this.point([x + Math.cos((i / n) * 6.2832) * r * q, y, z + Math.sin((i / n) * 6.2832) * r * q], c, power * f));
    const a = ring(0.55, 0.6), b = ring(1, 0); for (let i = 0; i < n; i++) { const j = (i + 1) % n; this.index.push(mid, a[j], a[i], a[i], a[j], b[j], a[i], b[j], b[i]); }
  }
  /** A cone of light from a lamp at `from` to a spot of `r` metres at `to`, with `many` specks of dust in it. */
  beam(from: V3, to: V3, r: number, color: string, power = 0.1, many = 40): void {
    const c = new THREE.Color(color), n = 14, d = new THREE.Vector3(...to).sub(new THREE.Vector3(...from)).normalize(), u = new THREE.Vector3(0, 0, 1).cross(d); if (u.lengthSq() < 0.01) u.set(1, 0, 0); u.normalize(); const v = d.clone().cross(u);
    const ring = (at: V3, q: number, f: number) => Array.from({ length: n }, (_, i) => { const a = (i / n) * 6.2832, co = Math.cos(a) * q, si = Math.sin(a) * q; return this.point([at[0] + u.x * co + v.x * si, at[1] + u.y * co + v.y * si, at[2] + u.z * co + v.z * si], c, f); });
    const a = ring(from, r * 0.18, power), b = ring(to, r, 0); for (let i = 0; i < n; i++) { const j = (i + 1) % n; this.index.push(a[i], a[j], b[j], a[i], b[j], b[i]); }
    for (let i = 0; i < many; i++) { const t = 0.1 + this.rnd() * 0.8, q = (0.18 + 0.82 * t) * r * Math.sqrt(this.rnd()), w = this.rnd() * 6.2832, at = from.map((f, k) => f + (to[k] - f) * t + (u.getComponent(k) * Math.cos(w) + v.getComponent(k) * Math.sin(w)) * q); this.motes.push(...at); this.seed.push(this.rnd() * 60, 0.09 + this.rnd() * 0.09, 0); }
  }
  /** A spark that comes and goes as you pass, on something of foil. */
  glint(x: number, y: number, z: number): void { this.motes.push(x, y, z); this.seed.push(this.rnd() * 60, 0.5 + this.rnd() * 0.6, 1); }
  meshes(): THREE.Object3D[] {
    const add = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending } as const;
    const light = new THREE.Mesh(geometry({ position: [this.pos, 3], color: [this.col, 3] }, this.index), new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, ...add }));
    const dust = new THREE.Points(geometry({ position: [this.motes, 3], seed: [this.seed, 3] }), new THREE.ShaderMaterial({
      ...add, uniforms: { time: clock },
      vertexShader: `attribute vec3 seed; uniform float time; varying float vA; varying float vKind;
        void main() { vec3 p = position; float t = seed.x; vKind = seed.z;
          if (seed.z < .5) p += vec3(sin(time * .23 + t), sin(time * .17 + t * 2.) * 1.4, cos(time * .19 + t * 3.)) * .9;
          vec4 v = viewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * v; gl_PointSize = min(24., seed.y * projectionMatrix[1][1] * 420. / max(1., -v.z));
          vA = seed.z < .5 ? (.35 + .3 * sin(time * 1.3 + t * 7.)) * smoothstep(3., 9., -v.z) : pow(max(0., sin(time * 2.1 + t * 5. + dot(cameraPosition.xz, vec2(.31, .23)))), 9.); }`,
      fragmentShader: `varying float vA; varying float vKind;
        void main() { vec2 d = gl_PointCoord * 2. - 1.; float a = vKind < .5 ? max(0., 1. - dot(d, d)) : max(0., 1. - abs(d.x) * 9. - abs(d.y)) + max(0., 1. - abs(d.y) * 9. - abs(d.x)) + max(0., .5 - dot(d, d));
          gl_FragColor = vec4(vec3(1., .86, .6) * a * vA * (vKind < .5 ? .6 : 1.8), 1.); }`,
    }));
    return [light, dust];
  }
}
