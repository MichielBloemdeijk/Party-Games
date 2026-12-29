import * as THREE from "three";
import { software, solid } from "../../../core/client/device.ts";
import { CLOUDS, WORLD, WORLD_AT, clock, cloudShade, noiseUniform, patch } from "../../../core/client/shade.ts";
import { CELL, CUP, SLOPES, middle, type Hole, type Point } from "../course.ts";
import type { Fields } from "./fields.ts";

/**
 * What the ground of a course looks like. Every part is a bit of GLSL that changes `c` (the colour), `h` (the height in metres, for the light) and `r` (more or less rough).
 * It knows: `at` (x and z), `A` (metres inside of the grass, the water, the sand and the ice), `E` (inside of the tee and of a slope), `n`, `m`, `k` (noise, from large to fine),
 * `fade` (0 far away, for fine lines), `time`, `base` and `second` (the colours below), and for slopes `down` (which way), `along` and `across` (metres) and `low` (0 at the top, 1 at the bottom).
 */
export interface GroundLook {
  /** The other colour of the mown stripes. The first one is `grass` of the course. */ light?: string; /** Two colours of everything else on the hole. */ sand?: [string, string]; ice?: [string, string]; slope?: [string, string];
  /** The bank of the water, and its bottom. */ bank?: [string, string];
  /** Shaders of its own, instead of the ones below. */ code?: Partial<Record<"grass" | "sand" | "ice" | "slope" | "tee", string>>;
  /** The mat where everybody starts, its line, and the arrows on slopes. */ tee?: string; line?: string; arrow?: string;
  /** How rough it is. */ rough?: number;
}

const NOISE = "uniform sampler2D noise; uniform float time; vec4 nz(vec2 p) { return texture2D(noise, p); } float rnd(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }";
/** GLSL for everything that wants to know how far it is from an edge. */
const FIELD = "uniform sampler2D fieldA, fieldB; uniform vec4 area; vec4 fromA(vec2 p) { return texture2D(fieldA, (p - area.xy) / area.zw); } vec4 fromB(vec2 p) { return texture2D(fieldB, (p - area.xy) / area.zw); }";
const RELIEF = "vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), a = cross(sy, normal), b = cross(normal, sx); float det = dot(sx, a); vec2 dh = clamp(vec2(dFdx(gH), dFdy(gH)), -.05, .05); vec3 g = sign(det) * (dh.x * a + dh.y * b); normal = normalize(max(abs(det), 1e-9) * normal - g);";

const CODE = {
  // Mown in wide soft stripes, with one stripe that follows the wall, and longer grass right next to it.
  grass: `float wide = 2.7, s = sin((dot(at, vec2(.88, .47)) + (n.r - .5) * 1.1) * 6.2831853 / (wide * 2.)); s = smoothstep(-.22, .22, s); c = mix(base, second, s * .62 + (n.g - .5) * .3); float lane = smoothstep(1.02, .96, A.x) ; c = mix(c, mix(base, second, .85), lane * .8);
    float blade = k.b * .6 + m.b * .4; c *= mix(1., .86 + .28 * blade, fade); c = mix(c, base * .74, smoothstep(.42 + (k.g - .5) * .3, .08, A.x) * .8); h = (blade * .03 + s * .012) * fade; r = .1 - .08 * s;`,
  // Raked: the lines follow the edge, like in a Japanese garden.
  sand: `float rim = smoothstep(1.9, .9, A.z), line = mix(sin((at.y + sin(at.x * .55 + n.g * 5.) * .55 + (m.r - .5) * .3) * 5.5) * .45, sin((A.z + (n.r - .5) * .7 + (m.r - .5) * .12) * 13.), rim); c = mix(second, base, .55 + .45 * line * min(1., A.z * 1.6)); c *= .93 + .14 * mix(.5, k.b, fade); c = mix(c, c * 1.08, smoothstep(.6, .8, n.g)); h = -smoothstep(0., .5, A.z) * .2 + line * .016 * fade * min(1., A.z * 2.); r = .15; c *= 1. - .2 * smoothstep(.3, .0, A.z);`,
  // Frozen deep below, with white cracks and rime along the edge.
  ice: `float crack = abs(nz(at * .045 + m.rg * .012).g - .5), web = smoothstep(.022, .005, crack) * smoothstep(.2, .4, n.b + m.r * .3), deep = n.r * .6 + m.g * .4; c = mix(base, second, .25 + .5 * smoothstep(.35, .65, deep)); c = mix(c, vec3(1.), web * .7); float sweep = smoothstep(.62, .75, nz(at * vec2(.05, .16) + .2).r); c = mix(c, vec3(1.), sweep * .1);
    float rime = smoothstep(.75, .0, A.w + (m.r - .5) * .7); c = mix(c, vec3(.95, .985, 1.), rime * .9); h = rime * (.03 + k.b * .02) - web * .008; r = -.62 + rime * .7 + sweep * .15;`,
  // A hill: light at the top, dark at the foot.
  slope: `float s = smoothstep(-.2, .2, sin((along + (n.r - .5) * .8) * 6.2831853 / 1.9)); c = mix(second, base, clamp(low + (s - .5) * .22, 0., 1.)); c *= mix(1., .88 + .24 * (k.b * .6 + m.b * .4), fade); h = (k.b * .03) * fade; c = mix(c, c * 1.35 + .03, smoothstep(.16, .02, low) * .55); r = .08;`,
  tee: `float d = E.x - .28, on = smoothstep(.0, .05, d); vec3 mat = tee * (.86 + .22 * m.r) * (1. - .1 * smoothstep(.3, .5, abs(fract(at.y * 2.) - .5) * fade)); c = mix(c, mat, on * .82); float edge_ = smoothstep(.075, .045, abs(d - .16)); c = mix(c, line_, edge_ * .9); h = mix(h, .035 + k.b * .008 * fade, on); c *= 1. - .25 * smoothstep(.12, .0, abs(d + .06)) * (1. - on);`,
} as const;

const c3 = (v: string) => ({ value: new THREE.Color(v) });
/** The floor of a hole: grass, sand, ice, slopes and the tee in one draw call. */
export function floorMaterial(h: Hole, f: Fields, green: string, L: GroundLook): THREE.Material {
  const grass: [string, string] = [green, L.light ?? `#${new THREE.Color(green).offsetHSL(0, 0, 0.05).getHexString()}`];
  if (software) return painted(h, f, grass, L);
  const code = { ...CODE, ...L.code }, m = solid({ color: "#ffffff", roughness: L.rough ?? 0.88 });
  const pair = (name: string, [a, b]: [string, string]) => ({ [`${name}1`]: c3(a), [`${name}2`]: c3(b) });
  return patch(m, {
    key: `golf-${Object.values(code).join().length}-${hash(Object.values(code).join())}`,
    uniforms: { noise: noiseUniform, time: clock, clouds: cloudShade, fieldA: { value: f.ground }, fieldB: { value: f.extra }, slopes: { value: f.slopes }, area: { value: f.area }, grid: { value: new THREE.Vector2(h.cols, h.rows) }, cup: { value: new THREE.Vector2(h.cup.x, h.cup.y) }, ...pair("grass", grass), ...pair("sand", L.sand ?? ["#f0d794", "#d9b56c"]), ...pair("ice", L.ice ?? ["#bfeaf8", "#8fd0ec"]), ...pair("slope", L.slope ?? grass), tee: c3(L.tee ?? "#3f6f58"), line_: c3(L.line ?? "#fff6e0"), arrow: c3(L.arrow ?? "#fff6dc") },
    head: `${WORLD} ${NOISE} ${FIELD} ${CLOUDS} uniform sampler2D slopes; uniform vec2 grid, cup; uniform vec3 grass1, grass2, sand1, sand2, ice1, ice2, slope1, slope2, tee, line_, arrow; float gH, gR; vec3 gTilt;`,
    vertex: WORLD_AT,
    color: `vec2 at = vAt.xz; vec4 A = fromA(at), E = fromB(at), n = nz(at * .034), m = nz(at * .21), k = nz(at * 1.15); float px = length(fwidth(at)), aa = px * .7 + .012, fade = 1. - smoothstep(.02, .085, px), h = 0., r = 0.; vec3 c, base = grass1, second = grass2; gTilt = vec3(0.);
      { ${code.grass} }
      // Around the cup it is cut shorter, so that you see it from far away.
      float hole = distance(at, cup), green = smoothstep(2.15 + (m.r - .5) * .16, 2.05, hole); if (A.z < 0. && A.w < 0. && E.y < 0.) { vec3 fine = second * (1.1 + .07 * smoothstep(-.3, .3, sin(hole * 11.))); c = mix(c, fine, green * .85); h *= 1. - green * .7; }
      if (E.y > -.3) {
        // Which way is down: by cell, and softer for the light.
        vec4 S = texture2D(slopes, at / (grid * ${CELL.toFixed(1)})); vec2 down = floor(S.xy * 2.01 - .5), cell = floor(at / ${CELL.toFixed(1)}); float before = S.z * 255. / 16., len = S.w * 255., along = dot(at, down), across = dot(at, vec2(-down.y, down.x)), inCell = dot(at - cell * ${CELL.toFixed(1)}, down) + (down.x + down.y < 0. ? ${CELL.toFixed(1)} : 0.), low = (before * ${CELL.toFixed(1)} + inCell) / max(1., len * ${CELL.toFixed(1)}), on = smoothstep(0., aa * 2., E.y) * step(.5, abs(down.x) + abs(down.y));
        vec3 old = c; float oldH = h, oldR = r; base = slope1; second = slope2; ${code.slope} c = mix(old, c, on); h = mix(oldH, h, on); r = mix(oldR, r, on); gTilt = vec3(down.x, 0., down.y) * .34 * smoothstep(0., .5, E.y);
        // Arrows that run down.
        vec2 q = vec2(abs(mod(across, 2.) - 1.), mod(along - time * 1.5, 2.) - 1.); float v = abs(q.y + q.x * .85 - .3), a_ = smoothstep(.17 + aa, .17 - aa, v) * smoothstep(.56 + aa, .56 - aa, q.x), dark = smoothstep(.36, .12, v) * smoothstep(.74, .5, q.x), seen = on * smoothstep(.12, .55, E.y); c *= 1. - .22 * dark * seen; c = mix(c, arrow, a_ * .82 * seen);
      }
      if (A.z > -.3) { vec3 old = c; float oldH = h, oldR = r, on = smoothstep(-aa, aa, A.z); base = sand1; second = sand2; ${code.sand} c = mix(old * (1. - .3 * smoothstep(-.3, .0, A.z)), c, on); h = mix(oldH + .05 * smoothstep(-.26, -.05, A.z), h, on); r = mix(oldR, r, on); }
      if (A.w > -.3) { vec3 old = c; float oldH = h, oldR = r, on = smoothstep(-aa, aa, A.w); base = ice1; second = ice2; ${code.ice} c = mix(old * (1. - .25 * smoothstep(-.3, .0, A.w)), c, on); h = mix(oldH + .06 * smoothstep(-.3, -.05, A.w), h, on); r = mix(oldR, r, on); }
      if (E.x > -.2) { ${code.tee} }
      // A soft lip along the water, that catches the light.
      if (A.y > -.6) { float lip = smoothstep(-.5, -.12, A.y); c = mix(c, c * 1.16 + .02, lip * smoothstep(.05, -.12, A.y)); h += lip * .06 - smoothstep(-.12, .02, A.y) * .1; }
      // Rings that go out from the cup, now and then.
      float t = fract(time * .32), ringAt = ${CUP.toFixed(2)} + .15 + t * 2.; c = mix(c, vec3(1.), smoothstep(.09, .02, abs(hole - ringAt)) * (1. - t) * (1. - t) * .5);
      // Dark along the wall and around everything that stands here.
      c *= 1. - .42 * exp(-max(0., A.x) * 3.6); c *= 1. - .34 * E.z * E.z; gH = h; gR = r; diffuseColor.rgb = c * mix(1., cloudy(at), .55);`,
    rough: "roughnessFactor = clamp(roughnessFactor + gR, .06, 1.);",
    normal: `${RELIEF} normal = normalize(normal + (viewMatrix * vec4(gTilt, 0.)).xyz);`,
  });
}
const hash = (s: string): number => { let v = 7; for (let i = 0; i < s.length; i++) v = (v * 31 + s.charCodeAt(i)) % 1000003; return v; };

/** Without a graphics card there are no shaders of our own. Then the floor is a drawing. */
function painted(h: Hole, f: Fields, grass: [string, string], L: GroundLook): THREE.Material {
  const K = 12, cv = document.createElement("canvas"); cv.width = h.w * K; cv.height = h.h * K; const g = cv.getContext("2d")!; g.scale(K, K);
  const fill = (rings: Point[][], color: string, clip = false) => { g.fillStyle = color; g.beginPath(); for (const r of rings) { r.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y))); g.closePath(); } if (clip) g.clip("evenodd"); else g.fill("evenodd"); };
  g.fillStyle = grass[0]; g.fillRect(0, 0, h.w, h.h); g.globalAlpha = 0.6; g.strokeStyle = grass[1]; g.lineWidth = 2.6; for (let x = -h.h; x < h.w + h.h; x += 5.4) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x + h.h * 0.4, h.h); g.stroke(); } g.globalAlpha = 1;
  if (f.hills.length) fill(f.hills, (L.slope ?? grass)[1]);
  fill(f.bunkers, (L.sand ?? ["#f0d794"])[0]); fill(f.rinks, (L.ice ?? ["#c9f0ff"])[0]); g.globalAlpha = 0.8; fill(f.tees, L.tee ?? "#3f6f58"); g.globalAlpha = 1;
  g.strokeStyle = L.arrow ?? "#fff6dc"; g.lineWidth = 0.28; h.cells.forEach((k, i) => { const d = SLOPES[k]; if (!d) return; const m = middle(h, i), s = { x: -d.y, y: d.x }; g.beginPath(); g.moveTo(m.x + s.x * 0.5 - d.x * 0.25, m.y + s.y * 0.5 - d.y * 0.25); g.lineTo(m.x + d.x * 0.25, m.y + d.y * 0.25); g.lineTo(m.x - s.x * 0.5 - d.x * 0.25, m.y - s.y * 0.5 - d.y * 0.25); g.stroke(); });
  const map = new THREE.CanvasTexture(cv); map.colorSpace = THREE.SRGBColorSpace; map.flipY = false; const m = solid({ map }); m.userData.map = map; return m;
}

/** The same sand and ice for a round patch of `R` metres that somebody puts on the hole. */
export function patchMaterial(kind: "sand" | "ice", L: GroundLook, R: number): THREE.Material {
  const [a, b] = L[kind] ?? (kind === "sand" ? ["#f0d794", "#d9b56c"] : ["#bfeaf8", "#8fd0ec"]), code = L.code?.[kind] ?? CODE[kind], offset = { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 };
  if (software) return solid({ color: a, roughness: 0.9, ...offset });
  return patch(solid({ color: "#ffffff", roughness: L.rough ?? 0.88, ...offset }), {
    key: `golfpatch-${kind}-${R}-${hash(code)}`, uniforms: { noise: noiseUniform, time: clock, base: c3(a), second: c3(b) },
    head: `${WORLD} ${NOISE} varying vec2 vIn; uniform vec3 base, second; float gH, gR;`, vertex: `${WORLD_AT} vIn = position.xz;`,
    color: `vec2 at = vAt.xz; float px = length(fwidth(at)), fade = 1. - smoothstep(.02, .085, px), h = 0., r = 0., inside = ${R.toFixed(2)} - length(vIn); vec4 A = vec4(9., -9., inside, inside), n = nz(at * .034), m = nz(at * .21), k = nz(at * 1.15); vec3 c = base; ${code} gH = h; gR = r; diffuseColor.rgb = c;`,
    rough: "roughnessFactor = clamp(roughnessFactor + gR, .06, 1.);", normal: RELIEF,
  });
}

/** The land next to the hole. `code` is GLSL as above: it changes `c`, `h` and `r`, and knows `at`, `d` (metres from the wall), `dry` (metres from where you can lie), `n`, `m`, `k`, `fade`, `time`, `base`, `second` and `third`. */
export interface LandLook { colors: [string, string, string?]; code?: string; rough?: number }
const LAND = `c = mix(base, second, smoothstep(.34, .7, n.r * .65 + m.g * .35)); c *= .88 + .22 * mix(.5, k.b, fade * .8); c *= .92 + .16 * m.r; h = (m.r * .05 + k.b * .02) * fade; r = .1;`;
export function landMaterial(f: Fields, L: LandLook): THREE.Material {
  if (software) return solid({ color: L.colors[0], roughness: 1 });
  const code = L.code ?? LAND;
  return patch(solid({ color: "#ffffff", roughness: L.rough ?? 0.95 }), {
    key: `golfland-${code.length}-${hash(code)}`,
    uniforms: { noise: noiseUniform, time: clock, clouds: cloudShade, fieldA: { value: f.ground }, fieldB: { value: f.extra }, area: { value: f.area }, base1: c3(L.colors[0]), base2: c3(L.colors[1]), base3: c3(L.colors[2] ?? L.colors[1]) },
    head: `${WORLD} ${NOISE} ${FIELD} ${CLOUDS} uniform vec3 base1, base2, base3; float gH, gR;`, vertex: WORLD_AT,
    color: `vec2 at = vAt.xz, o = max(max(area.xy - at, at - area.xy - area.zw), 0.); vec4 n = nz(at * .034), m = nz(at * .21), k = nz(at * 1.15); float px = length(fwidth(at)), fade = 1. - smoothstep(.02, .085, px), beyond = length(o), d = max(0., -fromA(at).x) + beyond, dry = max(0., -fromB(at).w) + beyond, h = 0., r = 0.; vec3 c, base = base1, second = base2, third = base3;
      ${code}
      c *= 1. - .4 * exp(-max(0., d - .4) * 1.8); gH = h; gR = r; diffuseColor.rgb = c * cloudy(at);`,
    rough: "roughnessFactor = clamp(roughnessFactor + gR, .06, 1.);", normal: RELIEF,
  });
}
