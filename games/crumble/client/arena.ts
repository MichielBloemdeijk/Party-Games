import * as THREE from "three";
import { software, solid } from "../../../core/client/device.ts";
import { dice } from "../../../core/client/nature.ts";
import { clock, noiseUniform, patch } from "../../../core/client/shade.ts";
import { bevel, surface } from "../../../core/client/surface.ts";
import { HEX, MAX_TILES, SQUARE_SIZE, type Grid } from "../grid.ts";
import { TILE } from "../schema.ts";
import { DECOR } from "./decor.ts";
import type { Theme, ThemeId } from "./themes.ts";

/** How far walls stick out above the floor. */
export const WALL_HEIGHT = 1.15;
const GONE_AT = -58;

// ---------------------------------------------------------------- the shape of a tile

/** One line around a tile, from the top down: how wide, how high, how jagged, and which layer of rock it is. */
interface Loop { r: number; y: number; jag?: number; rough?: number; layer: number; edge?: number }
const ISLAND: Loop[] = [
  { r: 0.93, y: 0, layer: 0 }, { r: 0.978, y: -0.05, layer: 0, edge: 1 }, { r: 0.98, y: -0.24, jag: 0.2, layer: 0 },
  { r: 0.94, y: -0.2, layer: 1 }, { r: 0.9, y: -0.95, rough: 0.05, layer: 1 },
  { r: 0.98, y: -1.0, rough: 0.05, layer: 2, edge: 0.6 }, { r: 0.92, y: -1.75, rough: 0.09, layer: 2 }, { r: 0.99, y: -1.85, rough: 0.08, layer: 2, edge: 0.5 }, { r: 0.78, y: -2.9, rough: 0.12, layer: 2 },
  { r: 0.8, y: -3.0, rough: 0.12, layer: 3 }, { r: 0.52, y: -4.2, rough: 0.16, layer: 3 }, { r: 0.28, y: -5.4, rough: 0.12, layer: 3 }, { r: 0.02, y: -6.4, layer: 3 },
];
const TOWER: Loop[] = [
  { r: 0.95, y: 0, layer: 0 }, { r: 0.985, y: -0.05, layer: 0, edge: 1 }, { r: 0.985, y: -0.4, layer: 0 }, { r: 0.96, y: -0.42, layer: 1 }, { r: 0.96, y: -16, layer: 3 },
];
const SIMPLE: Loop[] = [{ r: 0.93, y: 0, layer: 0 }, { r: 0.98, y: -0.08, layer: 0 }, { r: 0.94, y: -0.9, layer: 1 }, { r: 0.8, y: -2, layer: 2 }, { r: 0.02, y: -4, layer: 3 }];

/** A block of the island: a top with a slanted edge, a trim that hangs over it, and rock below that gets narrower. */
export function block(kind: Grid["kind"], theme: Theme, r = 1, sides?: number, seed = 5, top?: string): THREE.BufferGeometry {
  const loops = software ? SIMPLE : theme.id === "city" ? TOWER : ISLAND, rnd = dice(seed), at: number[] = [], color: number[] = [], edge: number[] = [], part: number[] = [];
  const corners = sides ? Array.from({ length: sides }, (_, i) => { const a = (i / sides) * Math.PI * 2, k = r * (0.82 + rnd() * 0.36); return [Math.sin(a) * k, Math.cos(a) * k]; })
    : kind === "hex" ? Array.from({ length: 6 }, (_, i) => { const a = (i / 6) * Math.PI * 2, k = (2 / Math.sqrt(3)) * r; return [Math.sin(a) * k, Math.cos(a) * k]; })
    : [[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([x, z]) => [(x * SQUARE_SIZE) / 2, (z * SQUARE_SIZE) / 2]);
  const cut = software ? 1 : theme.id === "city" ? 1 : kind === "hex" ? 4 : 2, round: number[][] = [];
  corners.forEach((a, i) => { const b = corners[(i + 1) % corners.length]; for (let k = 0; k < cut; k++) round.push([a[0] + ((b[0] - a[0]) * k) / cut, a[1] + ((b[1] - a[1]) * k) / cut]); });
  const n = round.length, wide = sides ? r : 1, rings = loops.map((l) => round.map(([x, z], i) => { const k = l.r * (1 + (l.rough ?? 0) * (rnd() - 0.5) * 2); return [x * k, l.y * (l.y < -0.5 ? wide : 1) - (l.jag ? (i % 2 ? l.jag : 0) * (0.5 + rnd()) : 0), z * k]; }));
  const c = theme.rock.map((v) => new THREE.Color(v)), lid = new THREE.Color(top ?? "#ffffff");
  const tri = (a: number[], b: number[], d: number[], layer: number, e: number[], up: number) => { at.push(...a, ...b, ...d); for (const v of e) { edge.push(v); part.push(up); (up ? lid : c[layer]).toArray(color, color.length); } };
  for (let i = 0; i < n; i++) tri([0, 0, 0], rings[0][i], rings[0][(i + 1) % n], 0, [0, 0, 0], 1);
  for (let l = 1; l < loops.length; l++) for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, a = rings[l - 1], b = rings[l], layer = loops[l].layer, e0 = loops[l - 1].edge ?? 0, e1 = loops[l].edge ?? 0;
    tri(a[i], b[i], a[j], layer, l === 1 ? [0.5, 1, 0.5] : [e0, e1, e0], 0); tri(a[j], b[i], b[j], layer, l === 1 ? [0.5, 1, 1] : [e0, e1, e1], 0);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(at, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(color, 3));
  g.setAttribute("edge", new THREE.Float32BufferAttribute(edge, 1)); g.setAttribute("part", new THREE.Float32BufferAttribute(part, 1));
  g.computeVertexNormals();
  return g;
}

/** Lines from the middle to the edge. Each is brightest in its heart, so that a crack can start thin and open up. */
let crackMap: THREE.Texture | null = null;
function cracks(): THREE.Texture {
  if (crackMap) return crackMap;
  const N = 256, c = document.createElement("canvas"), g = c.getContext("2d")!, rnd = dice(11), lines: { p: number[][]; w: number; k: number }[] = [];
  c.width = c.height = N; g.fillStyle = "#000"; g.fillRect(0, 0, N, N); g.lineCap = g.lineJoin = "round";
  const run = (x: number, y: number, a: number, w: number, n: number, k: number) => {
    const p = [[x, y]];
    for (let i = 0; i < n; i++) { a += (rnd() - 0.5) * 1.1; x += Math.cos(a) * 15; y += Math.sin(a) * 15; p.push([x, y]); if (w > 5 && rnd() < 0.45) run(x, y, a + (rnd() < 0.5 ? 0.9 : -0.9), w * 0.55, 3, k * 0.75); }
    lines.push({ p, w, k });
  };
  for (let i = 0; i < 7; i++) run(N / 2 + (rnd() - 0.5) * 20, N / 2 + (rnd() - 0.5) * 20, (i / 7) * 6.283 + rnd() * 0.5, 9, 8, i % 2 ? 1 : 0.72);
  g.globalCompositeOperation = "lighten";
  for (const step of [1, 0.75, 0.5, 0.28, 0.12]) for (const l of lines) { const v = Math.round(255 * l.k * (1 - step * 0.85)); g.strokeStyle = `rgb(${v},${v},${v})`; g.lineWidth = Math.max(1.2, l.w * 2.2 * step); g.beginPath(); l.p.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); }
  crackMap = new THREE.CanvasTexture(c); crackMap.anisotropy = 4;
  return crackMap;
}

// ---------------------------------------------------------------- what a tile is made of

/**
 * The top of a tile, one for each place. Known here: `w` where it is in the world, `l` where it is on the tile, `d` metres to
 * the edge of the tile, `s` a number for this tile, and noise `n` (large), `m` and `k` (small). It sets the colour c, the
 * height h, the roughness r and the light g.
 */
const TOP: Record<ThemeId, string> = {
  meadow: `vec4 q = nz(l * .33 + s * 7.); float on = step(s, .27), line = smoothstep(.045, .015, abs(d - .2)), chip = smoothstep(.6, .75, q.g) * smoothstep(.3, .05, d);
    vec3 gr = mix(uA, uB, smoothstep(.3, .68, n.r * .55 + m.g * .45)) * (.8 + .34 * k.b) * (.94 + .12 * s); vec3 st = uC * (.74 + .4 * q.r) * (.9 + .2 * k.b); st *= 1. - .4 * line; st = mix(st, st * vec3(.86, .95, .8), q.b);
    float moss = smoothstep(.5, .64, q.g * .5 + m.r * .5 + smoothstep(.22, .0, d) * .2); c = mix(gr, mix(st, gr * .92, moss), on); h = mix(k.b * .03 + m.r * .05, .05 - line * .03 + k.b * .008 + moss * .03 - chip * .02, on); r = mix(.95, .8, on);`,
  blossom: `float turn = floor(s * 2.999) * 1.0472; vec2 p = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * l; float row = floor(p.y / .31), f = fract(p.y / .31) * .31, gap = smoothstep(.012, .028, min(f, .31 - f)), t = rnd(vec2(row, floor(s * 91.)));
    vec4 g1 = nz(vec2(p.x * .07 + t * 5., p.y * 1.4 + t)), g2 = nz(vec2(p.x * .3 + t, p.y * 5.)); float frame = smoothstep(.17, .155, d), lip = smoothstep(.02, .0, abs(d - .165));
    c = mix(uA, uB, clamp(t * .8 + (g1.g - .5) * .7, 0., 1.)) * (.8 + .36 * g1.r) * (.9 + .2 * g2.g); c = mix(c * .62, c, gap); c = mix(c, uC * (.85 + .3 * g2.r), frame); c *= 1. - .5 * lip; h = mix(gap * .02 + g1.r * .008, .03, frame); r = .55 + .15 * g1.g;
    // Here and there a garden of moss and raked gravel in the frame, or a pale mat, instead of planks.
    float kind = fract(s * 17.31), garden = step(kind, .13), mat_ = step(.86, kind); vec2 cen = l; float rake = sin(length(cen) * 34.) * .5 + .5, moss = smoothstep(.17, .3, d + (m.r - .5) * .3);
    vec3 yard = mix(vec3(.62, .54, .5) * (.82 + .2 * rake), mix(vec3(.1, .22, .07), vec3(.26, .42, .11), k.r * .6 + m.g * .4), moss), straw = vec3(.7, .58, .34) * (.8 + .14 * step(.5, fract(p.x * 13.)) + .2 * g2.g); float inside = 1. - frame;
    c = mix(c, yard, garden * inside); h = mix(h, rake * .01 + moss * .07 + k.b * .02 * moss, garden * inside); r = mix(r, .95, garden * inside); c = mix(c, straw * (1. - .5 * smoothstep(.03, .0, abs(p.y))), mat_ * inside); r = mix(r, .9, mat_ * inside);
    float pink = smoothstep(.13, .09, nz(w * .55).a) * step(.5, nz(w * .13).g + .16 * k.r); c = mix(c, vec3(1., .5, .68) * (.8 + .35 * k.g), pink); h += pink * .012; r = mix(r, .9, pink);`,
  ice: `vec4 q = nz(l * .4 + s * 5.), v = nz(w * .22 + q.rg * .08); float snow = smoothstep(.54, .66, n.r * .55 + m.g * .45 + smoothstep(.2, .0, d) * .22 - s * .08);
    float vein = smoothstep(.035, .0, abs(q.r - .5)) * .7 + smoothstep(.025, .0, abs(v.g - .52)) * .8; vec3 ic = mix(uB, uA, smoothstep(.2, .8, q.g * .6 + m.r * .4)); ic = mix(ic * .72, ic * 1.18, smoothstep(.0, .55, v.r)); ic += vec3(.16, .32, .42) * vein;
    c = mix(ic, uC * (.86 + .16 * m.b), snow); h = snow * (.035 + m.r * .03) + vein * .004; r = mix(.14, .85, snow); g = vec3(.02, .12, .2) * (1. - snow) * (.4 + q.g);`,
  lava: `vec4 q = nz(l * .4 + s * 6.); float plate = smoothstep(.02, .1, d + (m.r - .5) * .1), line = smoothstep(.05, .015, abs(d - .3)); c = mix(uA, uB, smoothstep(.3, .7, q.r)) * (.72 + .5 * k.b) * (.85 + .3 * s); c = mix(c, uC * (.8 + .4 * k.b), smoothstep(.62, .75, q.g) * .7); c *= 1. - .35 * line * step(s, .5);
    float pit = smoothstep(.14, .08, nz(w * .9).a) * step(.5, m.g); c *= 1. - .5 * pit; h = plate * .04 - line * .02 * step(s, .5) - pit * .03 + k.b * .015; r = .62 + .3 * k.g - .25 * q.b; float seam = 1. - plate, live = .55 + .45 * sin(time * 1.3 + w.x * .5 + w.y * .4 + n.r * 6.); g = uGlow * seam * (.5 + 1.1 * live) * .9;`,
  ruins: `vec4 q = nz(l * .33 + s * 7.); float sand = smoothstep(.5, .62, n.g * .5 + m.r * .5), line = smoothstep(.04, .012, abs(d - .16)); vec2 q2 = abs(l); float o = length(l), glyph = step(.62, s) * (smoothstep(.035, .01, abs(o - .48)) + smoothstep(.03, .008, min(abs(q2.x), min(abs(dot(q2, vec2(.5, .866))), abs(dot(l * vec2(1., -1.), vec2(.5, .866)))))) * step(o, .46) * step(.16, o) + smoothstep(.13, .1, o));
    vec3 st = mix(uA, uB, clamp(q.r * .7 + s * .4 - .1, 0., 1.)) * (.84 + .3 * k.b); st = mix(st, uC, smoothstep(.6, .75, q.g) * .5); st *= 1. - .42 * line; st *= 1. - .4 * min(1., glyph); float w1 = sin((w.x * .4 + w.y + n.r * 3.) * 8.) * .5 + .5; vec3 sa = uC * (.92 + .1 * w1) * (.95 + .1 * k.b);
    c = mix(st, sa, sand); h = mix(.03 - line * .025 - min(1., glyph) * .02 + k.b * .01, .045 + w1 * .01, sand); r = .9;`,
  city: `vec4 q = nz(l * .3 + s * 5.); float line = smoothstep(.03, .01, abs(d - .1)), wet = smoothstep(.56, .68, n.g * .6 + m.r * .4); c = mix(uA, uB, clamp(q.r * .8 + s * .5 - .2, 0., 1.)) * (.82 + .3 * k.b); vec2 b = abs(l) - .52; float bolt = smoothstep(.055, .035, length(b)); c = mix(c, uC, bolt * .8); c *= 1. - .45 * line; c *= 1. - .38 * wet;
    float grate = step(.86, s) * smoothstep(.0, .02, d - .16) * smoothstep(.55, .5, abs(fract(l.y * 5.) - .5) * 2.); c *= 1. - .6 * grate; h = (.02 - line * .015 + bolt * .02 + k.b * .008 - grate * .02) * (1. - wet); r = mix(.7, .1, wet);`,
};

const HEAD = `uniform sampler2D noise, cracks; uniform float time, uHot; uniform vec3 uA, uB, uC, uD, uCrack, uGlow, uWarn, uDeep; varying vec3 vL; varying vec2 vH; varying vec4 vM; flat varying float vS; varying float vP, vE; float tH, tR; vec3 tG;
  vec4 nz(vec2 p) { return texture2D(noise, p); } float rnd(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }`;
const TURN = "float cy = cos(aHome.z), sy = sin(aHome.z);";

/** The floor of a place. `aHome` is where a tile belongs, its turn and its number; `aMood` how cracked, how hot, how light it is, and how deep its rock hangs. */
function floorMaterial(t: Theme, kind: Grid["kind"], colour: { value: THREE.Color }): THREE.Material {
  const c = (v: string) => ({ value: new THREE.Color(v) }), m = solid({ color: "#ffffff", vertexColors: true, roughness: 0.9 });
  return patch(m, {
    key: `crumble-${t.id}-${kind}`,
    uniforms: { noise: noiseUniform, cracks: { value: cracks() }, time: clock, uHot: { value: t.hot }, uA: colour, uB: c(t.second), uC: c(t.slab), uD: c(t.inlay), uCrack: c(t.crack), uGlow: c(t.glow), uWarn: c(t.warn), uDeep: c(t.look.haze ?? "#8899bb") },
    attributes: "attribute vec4 aHome, aMood; attribute float part, edge;", head: HEAD,
    bend: `${TURN} objectNormal.xz = mat2(cy, -sy, sy, cy) * objectNormal.xz;`,
    move: `${TURN} vP = part; vE = edge; transformed.xz = mat2(cy, -sy, sy, cy) * transformed.xz; if (transformed.y < -1.) transformed.y = -1. + (transformed.y + 1.) * abs(aMood.w); vL = transformed; vH = aHome.xy + transformed.xz; vM = aMood; vS = aHome.w;`,
    color: `vec3 c = diffuseColor.rgb; float h = 0., r = .92, s = vS; vec3 g = vec3(0.); vec2 w = vH, l = vL.xz;
      if (vP > .5) {
        vec4 n = nz(w * .045), m = nz(w * .29), k = nz(w * .95);
        float d = ${kind === "hex" ? "1. - max(abs(l.x), dot(abs(l), vec2(.5, .8660254)))" : `${(SQUARE_SIZE / 2).toFixed(3)} - max(abs(l.x), abs(l.y))`}; if (vM.w < 0.) { d = 1.; s = .7; }
        ${TOP[t.id]}
        c *= .72 + .28 * smoothstep(.0, .1, d);
        ${kind === "hex" ? `// A big ring of inlay around the middle, so that you always know where you are.
        float R = length(w), a = atan(w.y, w.x) * 6. / 6.2831853, wear = smoothstep(.36, .5, m.r * .6 + k.b * .4); float ring = smoothstep(.09, .06, abs(R - 5.2)) + smoothstep(.04, .02, abs(R - 5.5)) + smoothstep(.04, .02, abs(R - 4.9)); vec2 z = vec2((fract(a) - .5) * R * 1.0472, R - 5.2); ring = max(ring, smoothstep(.0, -.04, abs(z.x) * 1.2 + abs(z.y) - .42)) * wear * step(0., vM.w);
        c = mix(c, uD * (.75 + .35 * k.b), min(1., ring) * .85); r = mix(r, .35, min(1., ring)); h += min(1., ring) * .012;` : ""}
        float ck = clamp(vM.x, 0., 1.3); if (ck > 0.01) { float q = s * 6.283, th = 1.02 - ck * (ck < 1. ? .56 : .8), t = texture2D(cracks, mat2(cos(q), -sin(q), sin(q), cos(q)) * l * ${kind === "hex" ? ".44" : ".6"} + .5).r, line = smoothstep(th, th + .1, t), lip = smoothstep(th - .2, th, t) - line; c = mix(c, uCrack, line); c = mix(c, c * 1.3 + .04, lip * .4); c *= 1. - .14 * min(1., ck); h -= line * .09; r = mix(r, .95, line); g = mix(g, uGlow * (uHot * .85 + vM.y * 3.), line); }
        float beat = .5 + .5 * sin(time * (9. + 9. * vM.y)), hot = vM.y * (.55 + .45 * beat); c = mix(c, uWarn, hot * .5); g += uWarn * hot * (.22 + 1.1 * smoothstep(.2, .02, d));
      } else {
        vec2 q = vec2(atan(l.y, l.x) * 1.05 + s * 5., vL.y); vec4 n = nz(q * vec2(.21, .42)), m = nz(q * vec2(.8, 1.3) + .3); float deep = smoothstep(-1.2, -7., vL.y);
        ${t.id === "city" ? `if (vL.y < -.42) { vec2 p = abs(l.x) > abs(l.y) ? vec2(w.y, vL.y) : vec2(w.x, vL.y), i = floor(p / vec2(.75, 1.1)), f = fract(p / vec2(.75, 1.1)); float on = step(.18, f.x) * step(f.x, .82) * step(.25, f.y) * step(f.y, .78), lit = step(.58, rnd(i)); c *= .8 + .3 * m.r; c = mix(c, vec3(.05, .07, .16), on); g += mix(vec3(1., .62, .28), vec3(.45, .8, 1.), step(.75, rnd(i + 9.))) * on * lit * (.35 + .5 * rnd(i + 4.)); r = mix(.8, .2, on); } else { c *= .85 + .3 * m.r; g += uD * smoothstep(.05, .02, abs(vL.y + .3)) * 1.1; }`
        : `float band = smoothstep(.3, .5, abs(fract(vL.y * 1.15 + n.r * 1.4) - .5)); if (vL.y < -.3) { c *= .74 + .4 * band; h = band * .06 + m.r * .05; } c *= .78 + .46 * m.g; c = mix(c, c * 1.35 + .04, vE * smoothstep(.35, .6, m.r)); c = mix(c, uDeep, deep * .5);
        ${t.id === "lava" ? "float vein = smoothstep(.05, .0, abs(n.g - .5)) * smoothstep(-.8, -3.5, vL.y); g += uGlow * vein * 1.6 + uGlow * smoothstep(-1.5, -6., vL.y) * .22;" : t.id === "ice" ? "r = .3; g += vec3(.03, .16, .26) * (.35 + n.g) * smoothstep(-.4, -3., vL.y); float vein = smoothstep(.03, .0, abs(n.g - .52)); c += vein * vec3(.2, .3, .35);" : ""}`}
        c = mix(c, uWarn, vM.y * .3);
      }
      c *= vM.z; g *= vM.z; tH = h; tR = r; tG = g; diffuseColor.rgb = c;`,
    rough: "roughnessFactor = clamp(tR, .08, 1.);",
    normal: "vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), a = cross(sy, normal), b = cross(normal, sx); float det = dot(sx, a); vec2 dh = vec2(dFdx(tH), dFdy(tH)) * 1.5; vec3 g = sign(det) * (dh.x * a + dh.y * b); normal = normalize(max(abs(det), 1e-9) * normal - g);",
    light: "totalEmissiveRadiance += tG;",
  });
}

// ---------------------------------------------------------------- all tiles together

const fill = (v: number) => new Float32Array(MAX_TILES).fill(v);
interface Wave { x: number; y: number; r: number; at: number; power: number }

/** The floor, the walls, and everything that grows on a tile and goes down with it. Tiles have weight: they give way, shake, tilt and fall. */
export class Arena {
  readonly obj = new THREE.Group();
  /** The colour of the light along a wall. */
  wallLight: (i: number) => string | null = () => null;
  onDrop: (x: number, y: number, i: number) => void = () => {};
  /** A tile reaches the clouds or the lava. */
  onSink: (x: number, y: number) => void = () => {};
  /** How far a tile is gone before you can't see it any more. */
  sea = -30;
  private floor: THREE.InstancedMesh | null = null;
  private walls: THREE.InstancedMesh; private caps: THREE.InstancedMesh; private neon: THREE.InstancedMesh;
  private decor: { mesh: THREE.InstancedMesh; tile: Int32Array; local: THREE.Matrix4[]; from: Int32Array }[] = [];
  private grid: Grid = HEX; private theme: Theme | null = null;
  private home = new THREE.InstancedBufferAttribute(new Float32Array(MAX_TILES * 4), 4); private mood = new THREE.InstancedBufferAttribute(new Float32Array(MAX_TILES * 4), 4);
  private y = fill(GONE_AT); private v = fill(0); private tx = fill(0); private tz = fill(0); private wx = fill(0); private wz = fill(0); private age = fill(0); private wait = fill(0); private lit = fill(1); private crack = fill(0); private heat = fill(0);
  private state = new Int8Array(MAX_TILES).fill(-1);
  private busy = new Set<number>(); private waves: Wave[] = []; private seen: ArrayLike<number> | null = null;
  private doom: ArrayLike<number> | null = null; private now = 0; private warn = 1; private capsDirty = false; private night = false;
  private colour = { value: new THREE.Color("#8fa8c8") }; private made: { dispose(): void }[] = [];
  private m = new THREE.Matrix4(); private m2 = new THREE.Matrix4(); private e = new THREE.Euler(); private c = new THREE.Color();

  constructor(scene: THREE.Scene) {
    scene.add(this.obj);
    this.walls = this.instanced(bevel(SQUARE_SIZE * 0.995, WALL_HEIGHT, SQUARE_SIZE * 0.995, 0.05), solid({ color: "#fff" })); this.caps = this.instanced(bevel(SQUARE_SIZE * 1.06, 0.17, SQUARE_SIZE * 1.06, 0.05), solid({ color: "#fff" }));
    this.neon = this.instanced(new THREE.BoxGeometry(SQUARE_SIZE * 1.03, 0.055, SQUARE_SIZE * 1.03), new THREE.MeshBasicMaterial()); this.neon.setColorAt(0, this.c); this.neon.receiveShadow = false;
    this.walls.castShadow = this.caps.castShadow = true;
  }
  private instanced(g: THREE.BufferGeometry, m: THREE.Material, n = MAX_TILES): THREE.InstancedMesh { const mesh = new THREE.InstancedMesh(g, m, n); mesh.frustumCulled = false; mesh.receiveShadow = true; mesh.count = 0; this.obj.add(mesh); return mesh; }

  /** Another place, or the same one in other colours. Everything is built again, and rises out of the deep. */
  dress(grid: Grid, theme: Theme, floor: string, wall: string, deep: (i: number) => number): void {
    this.grid = grid; this.theme = theme; this.sea = theme.sea; this.colour.value.set(floor);
    if (this.floor) { this.obj.remove(this.floor); this.floor.dispose(); }
    for (const d of this.decor) { this.obj.remove(d.mesh); d.mesh.dispose(); }
    for (const v of this.made) v.dispose();
    this.made = []; this.decor = [];
    const geo = block(grid.kind, theme), mat = floorMaterial(theme, grid.kind, this.colour), n = grid.tiles.length, rnd = dice(23);
    geo.setAttribute("aHome", this.home); geo.setAttribute("aMood", this.mood); this.made.push(geo, mat);
    this.floor = this.instanced(geo, mat); this.floor.count = n;
    if (software) this.floor.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAX_TILES * 3).fill(1), 3);
    const steps = grid.kind === "hex" ? 6 : 4;
    grid.tiles.forEach((t, i) => { this.home.setXYZW(i, t.x, t.y, theme.id === "city" ? 0 : (Math.floor(rnd() * steps) * Math.PI * 2) / steps, rnd()); this.mood.setXYZW(i, 0, 0, 1, deep(i) * (0.55 + rnd() * 0.8)); });
    this.home.needsUpdate = true;
    this.night = theme.id === "city" || theme.id === "ice"; this.walls.material = surface(theme.wall, { color: wall, wear: 0.8, size: theme.wall === "metal" ? 1.5 : theme.wall === "bricks" ? 0.62 : 1 }); this.caps.material = surface(theme.wall === "metal" ? "metal" : theme.wall === "snow" ? "snow" : "plaster", { color: theme.cap, wear: 0.9 });
    this.y.fill(GONE_AT); this.v.fill(0); this.state.fill(-1); this.crack.fill(0); this.heat.fill(0); this.busy.clear(); this.waves = [];
    for (const d of DECOR[theme.id]) {
      const tile: number[] = [], local: THREE.Matrix4[] = [], from = new Int32Array(n + 1), colors: number[] = [], o = new THREE.Object3D();
      // Between walls, nobody sees what hangs below the middle of the floor.
      const inside = (i: number) => grid.tiles[i].neighbors.length >= 4 && grid.tiles[i].neighbors.every((k) => k >= 0 && deep(k) > 0);
      for (let i = 0; i < n; i++) { from[i] = tile.length; if (deep(i) > 0) d.put(rnd, this.home.getW(i), grid.kind, (x, y, z, s, turn = rnd() * 6.283, tint, lean = 0) => { if (y < -0.1 && grid.kind === "square" && inside(i)) return; o.position.set(x, y, z); o.rotation.set(lean, turn, 0, "YXZ"); o.scale.setScalar(s); o.updateMatrix(); tile.push(i); local.push(o.matrix.clone()); this.c.set(tint ?? "#ffffff").toArray(colors, colors.length); }); }
      from[n] = tile.length;
      if (!tile.length) continue;
      const g = d.shape(), m = d.material(), mesh = this.instanced(g, m, tile.length); this.made.push(g, m);
      mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(colors), 3); mesh.count = tile.length; mesh.castShadow = !!d.shadow; mesh.instanceMatrix.array.fill(0);
      this.decor.push({ mesh, tile: new Int32Array(tile), local, from });
    }
    (this.floor.instanceMatrix.array as Float32Array).fill(0); this.floor.instanceMatrix.needsUpdate = true; this.capsDirty = true;
  }

  /** Darkens what is out of view. null = everything can be seen. */
  setSeen(seen: ArrayLike<number> | null): void { this.seen = seen; }
  /** When every tile goes, what time it is, and how long before that it starts to glow. */
  setDoom(times: ArrayLike<number> | null, now: number, warn: number): void { this.doom = times; this.now = now; this.warn = warn; }
  /** A foot, a body or a blast that lands on the floor. */
  press(x: number, y: number, power: number): void { const i = this.grid.at(x, y); if (i >= 0 && this.state[i] !== TILE.GONE) { this.v[i] -= power; this.busy.add(i); } }
  wave(x: number, y: number, r: number, power: number): void { if (!software) this.waves.push({ x, y, r, at: 0, power }); }
  /** How far the floor has given way there. */
  heightAt(x: number, y: number): number { const i = this.grid.at(x, y); return i < 0 || this.state[i] === TILE.GONE ? 0 : Math.max(-0.7, Math.min(0.25, this.y[i])); }

  update(grid: Grid, tiles: ArrayLike<number>, dt: number): void {
    const { state, y, v, age, busy, mood } = this, places = grid.tiles, n = places.length; let moodDirty = false;
    for (const w of this.waves) {
      const a = w.at, b = (w.at += dt * 15);
      for (let i = 0; i < n; i++) { if (state[i] === TILE.GONE || state[i] === TILE.WALL) continue; const d = Math.hypot(places[i].x - w.x, places[i].y - w.y); if (d >= a && d < b && d < w.r) { v[i] += w.power * (1 - d / w.r); busy.add(i); } }
    }
    if (this.waves.length && this.waves[0].at > this.waves[0].r) this.waves.shift();
    const k = Math.min(1, dt * 9), quick = Math.min(1, dt * 7);
    for (let i = 0; i < n; i++) {
      const s = tiles[i] ?? TILE.GONE, was = state[i];
      if (s !== was) {
        state[i] = s; age[i] = 0;
        if (s === TILE.WALL || was === TILE.WALL) this.capsDirty = true;
        if (s === TILE.GONE) { if (was >= 0 && was !== TILE.WALL) { this.wx[i] = (Math.random() - 0.5) * 2.4; this.wz[i] = (Math.random() - 0.5) * 2.4; v[i] = Math.min(0, v[i]) - 0.5; this.onDrop(places[i].x, places[i].y, i); } }
        else if (y[i] < -6) { y[i] = -9 - Math.random() * 3; v[i] = 0; this.tx[i] = (Math.random() - 0.5) * 1.2; this.tz[i] = (Math.random() - 0.5) * 1.2; this.wait[i] = was < 0 ? places[i].ring * 0.055 + Math.random() * 0.08 : 0; }
        else if (s === TILE.CRACKED || s === TILE.FALLING) v[i] -= 1.6;
        busy.add(i);
      }
      const crack = s === TILE.CRACKED ? 0.72 : s === TILE.FALLING ? 1.25 : s === TILE.GONE ? this.crack[i] : 0, heat = s === TILE.FALLING ? 1 : s === TILE.GONE ? this.heat[i] * (1 - k * 0.3) : this.doom && s !== TILE.WALL ? Math.max(0, Math.min(1, 1 - (this.doom[i] - this.now) / this.warn)) * 0.85 : 0, lit = this.seen && !this.seen[i] ? 0.4 : 1;
      if (Math.abs(crack - this.crack[i]) + Math.abs(heat - this.heat[i]) + Math.abs(lit - this.lit[i]) > 0.004) {
        this.crack[i] += (crack - this.crack[i]) * Math.min(1, quick * 2); this.heat[i] += (heat - this.heat[i]) * quick; this.lit[i] += (lit - this.lit[i]) * k; moodDirty = true;
        mood.setXYZ(i, this.crack[i], this.heat[i], this.lit[i]);
        if (software) { this.c.copy(this.colour.value).multiplyScalar((0.94 + this.home.getW(i) * 0.1) * this.lit[i] * (1 - 0.3 * Math.min(1, this.crack[i]))).lerp(RED, this.heat[i] * 0.6).toArray(this.floor!.instanceColor!.array, i * 3); this.floor!.instanceColor!.needsUpdate = true; }
      } else if (software && age[i] === 0) { this.c.copy(this.colour.value).multiplyScalar(0.94 + this.home.getW(i) * 0.1).toArray(this.floor!.instanceColor!.array, i * 3); this.floor!.instanceColor!.needsUpdate = true; }
    }
    if (moodDirty) mood.needsUpdate = true;
    if (busy.size) for (const i of busy) this.move(i, dt);
    if (this.capsDirty) this.stack(tiles);
  }

  private move(i: number, dt: number): void {
    const { y, v, tx, tz, state } = this, s = state[i], t = this.age[i] += dt; let jx = 0, jz = 0, jy = 0;
    if (s === TILE.GONE) {
      if (y[i] <= GONE_AT) { this.hide(i); this.busy.delete(i); return; }
      const before = y[i]; v[i] -= 26 * dt; y[i] += v[i] * dt; tx[i] += this.wx[i] * dt; tz[i] += this.wz[i] * dt;
      if (before > this.sea && y[i] <= this.sea) this.onSink(this.grid.tiles[i].x, this.grid.tiles[i].y);
      if (y[i] < this.sea - 16) y[i] = GONE_AT;
    } else if (this.wait[i] > 0) { this.wait[i] -= dt; this.hide(i); return; }
    else {
      const sag = s === TILE.FALLING ? -0.1 - Math.min(0.4, t * t * 1.3) : s === TILE.CRACKED ? -0.05 : 0, seed = this.home.getW(i) - 0.5, lean = s === TILE.FALLING ? 0.05 + Math.min(0.16, t * 0.3) : s === TILE.CRACKED ? 0.035 : 0;
      const far = sag - y[i]; v[i] += (far * 190 - v[i] * (far > 1 ? 9 : 15)) * Math.min(dt, 0.025); y[i] += v[i] * Math.min(dt, 0.025);
      const back = Math.min(1, dt * 10); tx[i] += (seed * 2 * lean - tx[i]) * back; tz[i] += (Math.sin(seed * 40) * lean - tz[i]) * back;
      if (s === TILE.FALLING) { const j = 0.035 + Math.min(0.05, t * 0.1); jx = (Math.random() - 0.5) * j; jz = (Math.random() - 0.5) * j; jy = (Math.random() - 0.5) * j; }
      else if (Math.abs(far) < 0.002 && Math.abs(v[i]) < 0.02 && Math.abs(tx[i] - seed * 2 * lean) < 0.002) { y[i] = sag; v[i] = 0; this.busy.delete(i); }
    }
    this.e.set(tx[i], 0, tz[i]); const T = this.grid.tiles[i];
    this.m.makeRotationFromEuler(this.e).setPosition(T.x + jx, y[i] + jy, T.y + jz); this.place(i, this.m);
  }
  private hide(i: number): void { this.place(i, NOTHING); }
  private place(i: number, m: THREE.Matrix4): void {
    m.toArray(this.floor!.instanceMatrix.array, i * 16); this.floor!.instanceMatrix.needsUpdate = true;
    for (const d of this.decor) { const a = d.from[i], b = d.from[i + 1]; if (a === b) continue; for (let k = a; k < b; k++) this.m2.multiplyMatrices(m, d.local[k]).toArray(d.mesh.instanceMatrix.array, k * 16); d.mesh.instanceMatrix.needsUpdate = true; }
  }
  /** Walls never move, so they are only counted when one comes or goes. */
  private stack(tiles: ArrayLike<number>): void {
    this.capsDirty = false; let n = 0;
    if (this.grid.kind === "square") this.grid.tiles.forEach((t, i) => { if (tiles[i] !== TILE.WALL) return; this.walls.setMatrixAt(n, this.m.makeTranslation(t.x, WALL_HEIGHT / 2 - 0.02, t.y)); this.neon.setMatrixAt(n, this.m.makeTranslation(t.x, WALL_HEIGHT - 0.12, t.y)); this.neon.setColorAt(n, this.c.set(this.wallLight(i) ?? "#3df0ff").multiplyScalar(software ? 1 : 1.6)); this.caps.setMatrixAt(n++, this.m.makeTranslation(t.x, WALL_HEIGHT + 0.03, t.y)); });
    for (const w of [this.walls, this.caps, this.neon]) { w.count = n; w.visible = n > 0 && (w !== this.neon || this.night); w.instanceMatrix.needsUpdate = true; }
    this.neon.instanceColor!.needsUpdate = true;
  }
  /** Less that grows and hangs, for slower devices. */
  fine(on: boolean): void { for (const d of this.decor) d.mesh.visible = on; }
}
const NOTHING = new THREE.Matrix4().makeScale(0, 0, 0), RED = new THREE.Color("#ff4a2a");
