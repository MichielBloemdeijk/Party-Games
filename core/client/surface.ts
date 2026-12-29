import * as THREE from "three";
import { software, solid, type Solid } from "./device.ts";
import { CLOUDS, WORLD, WORLD_AT, clock, cloudShade, noiseUniform, outdoorShade, patch } from "./shade.ts";

export type Surface = "wood" | "tiles" | "bricks" | "carpet" | "metal" | "snow" | "sand" | "dirt" | "fabric" | "grass" | "plaster" | "tar" | "roofing" | "paint";
export interface SurfaceOptions {
  /** The main colour. */ color: string;
  /** A second colour: the other tiles, the pattern of a carpet, the dry spots of grass. */ second?: string;
  /** Between planks and tiles. Darker than the main colour by default. */ seam?: string;
  /** Size of a plank, tile, brick or plate in metres. */ size?: number;
  /** 0..1: how old and used it is. */ wear?: number;
  /** Turns the pattern, in radians. */ turn?: number;
  /** How deep the relief is, 1 is normal. */ relief?: number;
  /** For things that move or turn: the pattern sticks to the shape instead of the world. */ own?: boolean;
  /** The colours of the points of the shape count too. */ vertexColors?: boolean;
  /** Height of the ground at the foot of a wall. Plaster gets dirty and comes off there, and at corners. */ foot?: number;
  /** Height of water close by. What is just above it is dark and wet. */ wet?: number;
  rough?: number; metal?: number; side?: THREE.Side;
}

/** Each returns a colour, and says how high (h, in metres) and how rough (r) it is there. `q` is metres on the surface, `fade` goes to 0 far away. */
const CODE: Record<Surface, string> = {
  // Planks of different lengths and tones, with grain, a nail at the ends, and light worn edges.
  wood: `float row = floor(q.y / size), off = rnd(vec2(row, 3.)) * 9.; float len = size * 7.; vec2 id = vec2(floor((q.x + off) / len), row), f = vec2(fract((q.x + off) / len) * len, fract(q.y / size) * size); float t = rnd(id);
    vec2 e = min(f, vec2(len, size) - f); float gap = smoothstep(.0, .02, min(e.x, e.y)), edge = smoothstep(.07, .015, min(e.x, e.y));
    vec4 g = nz(vec2(q.x * .09 + t * 7., q.y * 1.3 + t * 3.)), k = nz(vec2(q.x * .35 + t, q.y * 4.5 + t * 5.)); float grain = g.r * .6 + k.g * .4;
    c = mix(color, second, clamp(t * .55 + (g.g - .5) * .5, 0., 1.)); c *= .8 + .34 * grain; c *= 1. - .16 * smoothstep(.56, .7, k.r) * fade; c = mix(c, c * 1.28 + .03, edge * wear * smoothstep(.3, .6, g.b + .2));
    float nail = smoothstep(.028, .018, length(vec2(e.x - .09, abs(f.y - size * .5) - size * .26))); c = mix(c, seam * .7, nail * fade * .8); c = mix(seam, c, gap); h = (gap * .02 + grain * .006 - nail * .004) * fade;
    r = mix(.22, .14 * (.42 - grain) - .1 * edge - .065 * wear, gap);`,
  // Stone tiles with round corners, two tones, chips and stains.
  tiles: `vec2 id = floor(q / size), f = (fract(q / size) - .5) * size, b = abs(f) - size * .5 + .09; float d = length(max(b, 0.)) + min(max(b.x, b.y), 0.) - .062, t = rnd(id); vec4 n = nz(q * .11 + t), m = nz(q * .6 + t * 3.);
    d += (m.r - .5) * .035 * wear + smoothstep(.62, .8, n.g) * .03 * wear * m.b; float on = smoothstep(.012, -.012, d), edge = smoothstep(-.09, -.02, d);
    c = mix(color, second, mod(id.x + id.y, 2.)); c *= .88 + .2 * t; c *= .88 + .24 * n.r; c *= .95 + .1 * m.b; c = mix(c, c * 1.22 + .02, edge * wear * .8 * m.r); c = mix(seam, c, on); h = on * .03 - smoothstep(-.12, .0, d) * .012 + m.r * .004 * fade;
    r = mix(.18, .12 * (n.g - .5) - .08 * t - .035 * edge, on);`,
  bricks: `float row = floor(q.y / (size * .5)); vec2 z = vec2(size, size * .5), p = q + vec2(mod(row, 2.) * size * .5, 0.), id = floor(p / z), f = (fract(p / z) - .5) * z, b = abs(f) - z * .5 + .06; float t = rnd(id); vec4 n = nz(q * .15 + t), m = nz(q * .9 + t * 3.);
    float d = length(max(b, 0.)) + min(max(b.x, b.y), 0.) - .035 + (m.r - .5) * .03 * wear, on = smoothstep(.01, -.012, d); c = mix(color, second, t * t); c *= .82 + .3 * m.g; c = mix(c, c * 1.2, smoothstep(-.05, -.01, d) * .5); c = mix(seam * (.9 + .2 * m.b), c, on); h = on * .03 + m.r * .006 * fade; r = .05;`,
  // Pile that lies in all directions, with a pattern of diamonds.
  carpet: `vec4 n = nz(q * .22), m = nz(q * 2.6), k = nz(q * 7.); vec2 z = q / size; vec2 w = abs(fract(vec2(z.x + z.y, z.x - z.y)) - .5); float line = smoothstep(.035, .02, abs(max(w.x, w.y) - .43)), dot_ = smoothstep(.13, .1, length(w));
    c = mix(color, second, max(line, dot_) * .85); c *= .84 + .3 * n.r; c *= .86 + .28 * mix(.5, m.b, fade); h = (m.b * .012 + k.b * .006) * fade; r = .2;`,
  // Plates with bolts, scratches, and places where many feet made it shiny.
  metal: `vec2 id = floor(q / size), f = (fract(q / size) - .5) * size, b = abs(f) - size * .5 + .08; float d = length(max(b, 0.)) + min(max(b.x, b.y), 0.) - .066, t = rnd(id), on = smoothstep(.01, -.01, d); vec4 n = nz(q * .1 + t), m = nz(vec2(q.x * .25, q.y * 3.) + t);
    c = mix(color, second, t * .7) * (.88 + .22 * n.r); float scratch = smoothstep(.63, .72, m.g) * smoothstep(.45, .7, n.g) * wear * fade; c = mix(c, c * 1.35 + .04, scratch); vec2 o = abs(f) - size * .5 + .2; float bolt = smoothstep(.055, .04, length(o)); c = mix(c, c * 1.18, bolt * fade); c = mix(c, c * 1.25, smoothstep(-.06, -.015, d) * .5 * wear); c = mix(seam, c, on);
    h = on * .02 + bolt * .022 * smoothstep(.055, .02, length(o)) + n.b * .001;
    r = mix(.22, -.2 * smoothstep(.4, .7, n.r) + .15 * scratch - .1 * bolt, on);`,
  snow: `vec4 n = nz(q * .06), m = nz(q * .33), k = nz(q * 3.1); float d = n.r * .7 + m.g * .3; c = mix(second, color, smoothstep(.25, .75, d)); c *= .97 + .05 * m.r; float s = smoothstep(.93, 1., rnd(floor(q * 26.))) * step(.55, fract(rnd(floor(q * 26.) + 3.) * 9. + dot(vViewPosition, vec3(.35)))); c += s * .7 * fade; h = m.r * .05 + k.b * .008 * fade; r = -.25 * s;`,
  sand: `vec4 n = nz(q * .07), m = nz(q * .4), k = nz(q * 5.); float w = q.x * .35 + q.y + (n.r - .5) * 2.4, s = sin(w * 6.2831853 / size) * .5 + .5; s = mix(s, s * s, .5) * smoothstep(.2, .6, n.g); c = mix(second, color, s * .5 + n.r * .6); c *= .93 + .14 * mix(.5, k.b, fade); h = s * .03 + k.b * .004 * fade; r = .1;`,
  // Earth with clods and small stones.
  dirt: `vec4 n = nz(q * .08), m = nz(q * .5), k = nz(q * 1.7 + .3); float stone = smoothstep(.17, .1, k.a) * step(.52, n.g + m.r * .2); c = mix(second, color, smoothstep(.3, .7, n.r * .6 + m.g * .4)); c *= .82 + .32 * m.b; c = mix(c, mix(color, vec3(.72, .68, .62), .6) * (1.05 - k.a), stone * fade); h = m.r * .05 + (m.b * .015 + stone * .03) * fade; r = .1 - .2 * stone;`,
  fabric: `vec2 z = q * 6.2831853 / size; float a = sin(z.x) * .5 + .5, b = sin(z.y) * .5 + .5, w = mix(a, b, step(.5, fract((floor(q.x / size) + floor(q.y / size)) * .5))); vec4 n = nz(q * .3); c = mix(color, second, smoothstep(.42, .6, n.g) * .4); c *= mix(1., .82 + .3 * w, fade) * (.92 + .16 * n.r); h = w * size * .12 * fade; r = .2;`,
  // What is under grass: big soft patches, small tufts in relief.
  grass: `vec4 n = nz(q * .045), m = nz(q * .3 + n.rg * .1), k = nz(q * .8); c = mix(color, second, smoothstep(.34, .7, n.r * .65 + m.g * .35)); c *= .88 + .22 * mix(.5, k.b, fade * .8); c *= .92 + .16 * m.r; h = (m.r * .05 + k.b * .018) * fade; r = .15;`,
  // One colour that is not flat: for painted wood, plastic and everything without a pattern.
  paint: `vec4 n = nz(q * .16), m = nz(q * .9); c = color * (.9 + .17 * n.r) * (.96 + .08 * m.g); c = mix(c, second, smoothstep(.6, .8, n.g) * .35 * wear); h = m.r * .003 * fade; r = .12 * (n.g - .5);`,
  // The wall itself only has big soft clouds. It comes off at corners and at the foot, where walls really get hit.
  plaster: `vec4 n = nz(q * .07), m = nz(q * .45), k = nz(q * 2.7); float near_ = max(vEdge * .8, smoothstep(1.1, .1, vAt.y - ground.x + (n.g - .5) * .6)), d = smoothstep(.5, .6, n.g * .45 + m.r * .55 + (near_ - .8) * .32) * step(.01, near_) * wear; c = mix(color, second, d); c *= .9 + .18 * n.r; c *= .97 + .06 * m.b; c *= 1. - .22 * smoothstep(.55, .0, vAt.y - ground.x); h = (-d * .02 + k.b * .005 * fade); r = .1;`,
  // A flat roof: strips of tar paper with gravel in it, patches, and puddles that reflect.
  tar: `float row = floor(q.y / size + (nz(q * .05).r - .5) * .04); vec4 n = nz(q * .06), m = nz(q * .45), k = nz(q * 3.3); float f = fract(q.y / size) * size, seam_ = smoothstep(.05, .02, f) + smoothstep(size - .02, size, f), t = rnd(vec2(row, floor(q.x / (size * 4.) + rnd(vec2(row, 1.)))));
    c = mix(color, second, t * .6 + (n.g - .5) * .6); c *= .8 + .4 * mix(.5, k.b, fade * .9); c = mix(c, c * 1.35, smoothstep(.8, .95, rnd(floor(q * 19.))) * fade * .5); c = mix(c, seam, clamp(seam_, 0., 1.) * .7); float wet = smoothstep(.66, .74, n.r + (m.r - .5) * .16) * wear; c *= 1. - .42 * wet; h = (k.b * .012 * fade + smoothstep(.02, .1, f) * .012) * (1. - wet); r = -.62 * wet;`,
  // Sheets of roofing felt that lie over each other, with patches that somebody glued on, tar along the seams, and puddles that reflect.
  roofing: `float row = floor(q.y / size), f = fract(q.y / size) * size, long_ = size * 3.4, x = q.x + rnd(vec2(row, 1.)) * long_, g = fract(x / long_) * long_, t = rnd(vec2(row, floor(x / long_))); vec4 n = nz(q * .05 + .3), m = nz(q * .31), k = nz(q * 2.3);
    float w = (m.b - .5) * .03, lap = min(f + w, g + w), high = smoothstep(.0, .02, lap) * smoothstep(.075, .03, lap), low = smoothstep(.0, -.012, lap - .012) + smoothstep(size - .035, size - .005, f - w) * .8 + smoothstep(long_ - .035, long_ - .005, g - w) * .8;
    c = mix(color, second, t * .75 + (n.g - .5) * .5); c *= .84 + .3 * n.r; c *= 1. + (k.b - .5) * .3 * fade; c = mix(c, c * vec3(1.22, 1.08, .94), smoothstep(.5, .75, m.g) * .5);
    vec2 pz = vec2(3.3, 2.9), pi_ = floor(q / pz), pf = (fract(q / pz) - .5) * pz - (vec2(rnd(pi_ + 5.), rnd(pi_ + 9.)) - .5) * 1.1, pb = abs(pf) - (.3 + .35 * vec2(rnd(pi_ + 2.), rnd(pi_ + 3.))); float pd = length(max(pb, 0.)) + min(max(pb.x, pb.y), 0.) + w, some = step(.62, rnd(pi_));
    c = mix(c, seam * 1.25, some * smoothstep(.05, .03, abs(pd)) * .8); c = mix(c, c * (rnd(pi_ + 7.) > .5 ? 1.25 : .8), some * smoothstep(.0, -.02, pd));
    c = mix(c, c * 1.3 + .015, high * .8); c = mix(c, seam, clamp(low, 0., 1.) * .85);
    float wet = smoothstep(.66, .69, n.g * .78 + m.r * .22) * wear; c *= 1. - .5 * wet; h = (high * .01 + some * smoothstep(.0, -.02, pd) * .012 + k.b * .005 * fade) * (1. - wet); r = -.78 * wet;`,
};
const DEFAULT: Record<Surface, { size: number; rough: number; metal?: number; second: number }> = {
  wood: { size: 0.42, rough: 0.62, second: -0.07 }, tiles: { size: 1.1, rough: 0.7, second: -0.035 }, bricks: { size: 0.5, rough: 0.85, second: -0.09 }, carpet: { size: 1.6, rough: 0.95, second: 0.09 },
  metal: { size: 1.5, rough: 0.5, metal: 0.45, second: -0.05 }, snow: { size: 1, rough: 0.8, second: -0.09 }, sand: { size: 0.7, rough: 0.9, second: -0.08 }, dirt: { size: 1, rough: 0.92, second: -0.1 },
  fabric: { size: 0.07, rough: 0.92, second: -0.05 }, grass: { size: 1, rough: 0.95, second: -0.06 }, roofing: { size: 1.25, rough: 0.9, second: 0.035 }, plaster: { size: 1, rough: 0.85, second: -0.06 }, paint: { size: 1, rough: 0.55, second: -0.06 }, tar: { size: 1.3, rough: 0.88, second: -0.04 },
};

const cache = new Map<string, Solid>();
/**
 * A material with detail that is made in the shader: planks, tiles, bricks, carpet, metal plates, snow, sand, earth, fabric, grass, plaster and a tarred roof.
 * The pattern is measured in metres, so it never stretches, whatever the size of the shape is. The same options give the same material: never dispose of it.
 *
 *     new THREE.Mesh(bevel(4, 0.2, 2), surface("wood", { color: "#b9814d" }))
 */
export function surface(kind: Surface, o: SurfaceOptions): Solid {
  const key = kind + JSON.stringify(o);
  let m = cache.get(key);
  if (m) return m;
  const D = DEFAULT[kind], base = new THREE.Color(o.color), other = o.second ? new THREE.Color(o.second) : base.clone().offsetHSL(0.012, 0.02, D.second), seam = o.seam ? new THREE.Color(o.seam) : base.clone().offsetHSL(0, 0.05, -0.2);
  m = solid({ color: software ? base : "#ffffff", roughness: o.rough ?? D.rough, metalness: o.metal ?? D.metal ?? 0, side: o.side ?? THREE.FrontSide, vertexColors: !!o.vertexColors });
  if (!software) patch(m, {
    key: `surface-${kind}${o.own ? "-own" : ""}`,
    uniforms: { noise: noiseUniform, time: clock, clouds: o.own ? cloudShade : outdoorShade, sColor: { value: base }, sSecond: { value: other }, sSeam: { value: seam }, set: { value: new THREE.Vector4(o.size ?? D.size, o.wear ?? 0.6, Math.cos(o.turn ?? 0), Math.sin(o.turn ?? 0)) }, relief: { value: o.relief ?? 1 }, ground: { value: new THREE.Vector3(o.foot ?? -1e3, o.wet ?? 0, o.wet === undefined ? 0 : 1) } },
    attributes: "attribute float edge;", head: `${WORLD} varying float vEdge; uniform sampler2D noise; uniform vec3 sColor, sSecond, sSeam; uniform vec4 set; uniform vec3 ground; uniform float relief; uniform float time; float surfH, surfR; ${CLOUDS}
      vec4 nz(vec2 p) { return texture2D(noise, p); } float rnd(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }`,
    bend: "vEdge = edge;",
    vertex: o.own ? "vec3 k_ = vec3(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz), length(modelMatrix[2].xyz)); vAt = transformed * k_; vUp = objectNormal;" : WORLD_AT,
    color: `vec3 up_ = abs(vUp); vec2 q0 = up_.y > .55 ? vAt.xz : up_.x > up_.z ? vAt.zy : vAt.xy, q = mat2(set.z, set.w, -set.w, set.z) * q0; vec3 color = sColor, second = sSecond, seam = sSeam; float size = set.x, wear = set.y, h = 0., r = 0., fade = 1. - smoothstep(.008, .036, length(fwidth(q))); vec3 c = color;
      ${CODE[kind]}
      if (ground.z > 0.) {
        float wet_ = 1. - smoothstep(.05, .17, vAt.y - ground.y + (nz(vAt.xz * .4).g - .5) * .09);
        c *= 1. - .42 * wet_; r -= .58 * wet_;
      }
      c = mix(c, c * 1.3 + .035, vEdge * wear * (.45 + .55 * nz(q * .7).g)); surfH = h * relief; surfR = r; diffuseColor.rgb *= c * cloudy(vAt.xz);`,
    rough: "roughnessFactor = clamp(roughnessFactor + surfR, .08, 1.);",
    normal: `vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), a = cross(sy, normal), b = cross(normal, sx); float det = dot(sx, a); vec2 dh = vec2(dFdx(surfH), dFdy(surfH)) * .9; vec3 g = sign(det) * (dh.x * a + dh.y * b); normal = normalize(max(abs(det), 1e-9) * normal - g);`,
  });
  cache.set(key, m);
  return m;
}

// ---------------------------------------------------------------- shapes

const shapes = new Map<string, THREE.BufferGeometry>();
const keep = (key: string, make: () => THREE.BufferGeometry) => { let g = shapes.get(key); if (!g) shapes.set(key, (g = make())); return g; };
/** A box of w x h x d with slanted edges, that catch the light and get worn first. Shared, so never dispose of it. */
export function bevel(w: number, h: number, d: number, r = 0.05): THREE.BufferGeometry {
  r = Math.min(r, w * 0.3, h * 0.3, d * 0.3);
  return keep(`box${[w, h, d, r].map((v) => v.toFixed(3))}`, () => {
    const at: number[] = [], up: number[] = [], uv: number[] = [], edge: number[] = [], index: number[] = [], X = w / 2, Y = h / 2, Z = d / 2, size = [X, Y, Z], v = new THREE.Vector3(), n = new THREE.Vector3(), t = new THREE.Vector3();
    const face = (p: number[][], out: THREE.Vector3, e: number) => {
      const i = at.length / 3; t.set(p[1][0] - p[0][0], p[1][1] - p[0][1], p[1][2] - p[0][2]).cross(v.set(p[2][0] - p[0][0], p[2][1] - p[0][1], p[2][2] - p[0][2]));
      if (t.dot(out) < 0) p.reverse();
      p.forEach((k) => { at.push(...k); up.push(out.x, out.y, out.z); uv.push(0.5, 0.5); edge.push(e); });
      for (let k = 2; k < p.length; k++) index.push(i, i + k - 1, i + k);
    };
    for (let a = 0; a < 3; a++) for (const s of [-1, 1]) {
      const b = (a + 1) % 3, c = (a + 2) % 3, q = (x: number, y: number) => { const k = [0, 0, 0]; k[a] = s * size[a]; k[b] = x * (size[b] - r); k[c] = y * (size[c] - r); return k; };
      n.set(0, 0, 0).setComponent(a, s); face([q(-1, -1), q(1, -1), q(1, 1), q(-1, 1)], n, 0);
      for (const s2 of [-1, 1]) { const m = (l: number, first: boolean) => { const k = [0, 0, 0]; k[a] = s * (size[a] - (first ? 0 : r)); k[b] = s2 * (size[b] - (first ? r : 0)); k[c] = l * (size[c] - r); return k; }; n.set(0, 0, 0).setComponent(a, s).setComponent(b, s2).normalize(); face([m(-1, true), m(1, true), m(1, false), m(-1, false)], n.clone(), 1); }
    }
    for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) face([[x * X, y * (Y - r), z * (Z - r)], [x * (X - r), y * Y, z * (Z - r)], [x * (X - r), y * (Y - r), z * Z]], n.set(x, y, z).normalize().clone(), 1);
    return build(at, up, uv, edge, index);
  });
}
/** A round slab or pole with a slanted edge at the top and bottom. y = 0 is the middle. */
export function puck(r: number, h: number, edge = 0.06, sides = 48, r2 = r): THREE.BufferGeometry {
  const e = Math.min(edge, h * 0.3, Math.max(r, r2) * 0.3);
  return keep(`puck${[r, h, e, sides, r2].map((v) => v.toFixed(3))}`, () => {
    // From the middle of the top, over the edge, to the bottom. Every part has its own normals.
    const at: number[] = [], up: number[] = [], uv: number[] = [], ed: number[] = [], index: number[] = [], line: [number, number, number, number, number, number, number][] = [[0, h / 2, r - e, h / 2, 0, 1, 0], [r - e, h / 2, r, h / 2 - e, 0.707, 0.707, 1], [r, h / 2 - e, r2, -h / 2 + e, 1, (r2 - r) / h, 0], [r2, -h / 2 + e, r2 - e, -h / 2, 0.707, -0.707, 1], [r2 - e, -h / 2, 0, -h / 2, 0, -1, 0]];
    for (const [r0, y0, r1, y1, nr, ny, w] of line) for (let i = 0; i <= sides; i++) {
      const a = (i / sides) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), k = at.length / 3, l = Math.hypot(nr, ny);
      at.push(c * r0, y0, s * r0, c * r1, y1, s * r1); for (let j = 0; j < 2; j++) { up.push((c * nr) / l, ny / l, (s * nr) / l); ed.push(w); } uv.push(c * r0 / r / 2 + 0.5, s * r0 / r / 2 + 0.5, c * r1 / r / 2 + 0.5, s * r1 / r / 2 + 0.5);
      if (i < sides) index.push(k, k + 2, k + 1, k + 1, k + 2, k + 3);
    }
    return build(at, up, uv, ed, index);
  });
}
function build(at: number[], up: number[], uv: number[], edge: number[], index: number[]): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(at, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(up, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute("edge", new THREE.Float32BufferAttribute(edge, 1)); g.setIndex(index);
  g.computeBoundingSphere();
  return g;
}
