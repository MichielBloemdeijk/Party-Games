import * as THREE from "three";
import { software } from "../../../../core/client/device.ts";
import { clock, patch } from "../../../../core/client/shade.ts";
import { Kit, type Paint, type Steps } from "./kit.ts";
import type { Yard } from "./parts.ts";

// The print of the pop-up book: paper that has fibres, inks that are laid on in dots and lines, gold foil, and the layers of card around the edge of the page.
// All of it is added to the materials of the kits, so it costs no shape and no draw call. On Low none of it happens.

/** What a kit is printed with. */
export type Print = "card" | "back" | "castle" | "dragon" | "sea" | "page" | "desk";
/** The grain of each print. No other place has these numbers, so that their shaders can be added to; so small that nobody sees any grain. */
const GRAIN: Record<Print, number> = { card: 0.000611, back: 0.000612, castle: 0.000613, dragon: 0.000614, sea: 0.000615, page: 0.000616, desk: 0.000617 };

/** Dots of one ink: `tone` of the paper is covered, and from far away it is the same tone without dots. */
const DOTS = `float dots(vec2 p, float px, float pitch, float tone) { vec2 d = vec2(p.x + p.y, p.y - p.x) * .7071 / pitch; float r = sqrt(max(tone, 0.) / 3.1416), aa = px / pitch;
  return mix(tone, 1. - smoothstep(r - aa, r + aa, length(fract(d) - .5)), 1. - smoothstep(.18, .5, aa)); }
float line_(float v, float wide, float aa) { return mix(wide * 2., 1. - smoothstep(wide - aa, wide + aa, abs(fract(v) - .5)), 1. - smoothstep(.15, .45, aa)); }`;

/** Card of any kind: where the paint is, `uv` lies flat on the face, in metres. */
const START = `vec3 N = normalize(vFace), c = diffuseColor.rgb; vec2 off = abs(vMapUv - blank); float bare = 1. - step(.0005, off.x + off.y);
  vec2 uv = abs(N.y) > .7 ? vSpot.xz : vec2(dot(vSpot.xz, vec2(-N.z, N.x) / max(length(N.xz), .001)), vSpot.y);
  float px = max(length(fwidth(vSpot)), .001), up = 1. - step(.7, abs(N.y));
  float hi = max(c.r, max(c.g, c.b)), lo = min(c.r, min(c.g, c.b)), ink = smoothstep(.25, .45, hi - lo), pale = smoothstep(.45, .7, lo);
  float fib = texture2D(noise, uv * .09).r * .55 + texture2D(noise, uv * .47).g * .45;
  c *= 1. + (fib - .5) * (.12 + .14 * (1. - pale)) * (1. - smoothstep(.5, 2.5, px));`;
/** Trees, hills, houses and whatever else: every few metres another printed paper. */
const CARD = `float pick = fract(sin(dot(floor(vSpot.xz / 6.5), vec2(12.99, 78.23))) * 437.5);
  float tone = clamp(.5 + .45 * sin(uv.y * .33 + uv.x * .11 + pick * 6.), 0., 1.);
  vec3 dark = c * vec3(.5, .52, .72), light = mix(c, vec3(1., .93, .72), .42);
  if (up > .5) {
    if (pick < .34) c = mix(c, dark, dots(uv, px, .62, .06 + .42 * tone) * ink);
    else if (pick < .72) { float v = (uv.y - abs(fract(uv.x / 2.2) - .5) * 1.7) / 1.05; c = mix(c, light, line_(v, .11, px / 1.05) * ink); c = mix(c, dark, dots(uv, px, .55, .3 * (1. - tone)) * ink); }
    else { c = mix(c, dark, line_((uv.x + uv.y) / .8, .16, px / .8) * ink * (.35 + .65 * tone)); c = mix(c, light, dots(uv + 3.7, px, 1.3, .14) * ink); }
    c = mix(c, c * vec3(.86, .9, 1.04), dots(uv, px, .5, .2) * pale * step(c.b + .03, c.r));
  }
  // The corner that is bent up shows the next page: a picture of a sea with its sun, and lines of the story under it.
  float past = (vSpot.z - 116. - vSpot.x - 284.) * .7071 - 66.;
  if (past > -2. && vSpot.y > -.4 && ink > .5 && vSpot.x < -250. && vSpot.z > 80.) { vec2 q = vec2((vSpot.x + vSpot.z) * .7071, past + vSpot.y * .9); float aa = max(px, .001);
    float waves = line_((q.y + sin(q.x * .42) * 1.6 + sin(q.x * .17) * 1.1) / 4.2, .09, aa / 4.2); c = mix(c, vec3(.82, .9, 1.), waves * .85);
    c = mix(c, c * vec3(.45, .5, .75), dots(q, aa, 1.4, clamp(.5 - q.y * .012, 0., .5)));
    vec2 sun = q - vec2(-92., 34.); float far = length(sun), ray = step(0., sin(atan(sun.y, sun.x) * 14.));
    c = mix(c, vec3(1., .62, .03), max(1. - smoothstep(9., 9. + aa, far), (1. - smoothstep(14., 14. + aa, far)) * step(10.5, far) * ray));
    float row = floor(q.y / 4.), word = fract(sin(floor(q.x / 5.3 + row * .37) * 91.7 + row * 17.3) * 4375.5); c = mix(c, vec3(.98, .94, .82), step(q.y, 17.) * step(5., q.y) * step(abs(fract(q.y / 4.) - .5), .2) * step(fract(q.x / 5.3 + row * .37), .45 + word * .45)); }`;
/** Bricks on the walls, and rows of round tiles on the roofs. */
const CASTLE = `float gold = step(.8, c.r) * step(.4, c.g) * step(c.b, .08), roof = ink * (1. - gold) * step(c.g, .24), stone = up * (1. - gold) * (1. - roof) * step(.3, hi);
  vec2 q = uv / vec2(2.5, 1.25); float row = floor(q.y); q.x += mod(row, 2.) * .5; float aa = px / 1.25, keep = 1. - smoothstep(.12, .4, aa);
  float mortar = max(1. - smoothstep(.07 - aa, .07 + aa, fract(q.y)), 1. - smoothstep(.035 - aa * .5, .035 + aa * .5, fract(q.x))), tint = fract(sin(floor(q.x) * 12.9 + row * 78.2) * 437.5);
  c = mix(c, c * (.86 + .24 * tint) * mix(vec3(1.), vec3(1.05, .98, .9), step(.6, tint)), stone * keep); c = mix(c, c * vec3(.55, .53, .68), mortar * stone * keep);
  c = mix(c, c * vec3(.62, .66, .86), dots(uv, px, .55, clamp(.5 - uv.y * .022, 0., .5)) * stone);
  vec2 t = uv / vec2(1.5, 1.05); t.x += mod(floor(t.y), 2.) * .5; float d = length(vec2(fract(t.x) - .5, (fract(t.y) - .85) * .75)), far = 1. - smoothstep(.12, .4, px / 1.05);
  c = mix(c, c * (d > .5 ? .55 : 1. + (.5 - d) * .7), roof * far);`;
/** Scales, each one dark below and light in the middle. */
const DRAGON = `float gold = step(.8, c.r) * step(.4, c.g) * step(c.b, .08), skin = step(.2, c.r) * step(c.g, .1);
  vec2 t = uv / vec2(1.9, 1.35); t.x += mod(floor(t.y), 2.) * .5; vec2 f = vec2(fract(t.x) - .5, fract(t.y) - .8); float d = length(f * vec2(1., .8)), aa = px / 1.35, keep = 1. - smoothstep(.14, .45, aa);
  vec3 scale = c * mix(1.3, .82, smoothstep(.1, .5, d)); scale = mix(scale, c * vec3(.42, .3, .55), smoothstep(.48 - aa, .53 + aa, d)); scale = mix(scale, vec3(1., .5, .12), (1. - smoothstep(.0, .22, length(f + vec2(0., -.05)))) * .5);
  c = mix(c, scale, skin * keep);`;
/** Gold foil: crumpled a little, and a band of light runs over it. */
const FOIL = `c = mix(c, mix(vec3(.62, .3, .015), vec3(1., .8, .22), smoothstep(.3, .72, texture2D(noise, uv * .16 + uv.yx * .05).b)), gold);`;
const GLINT = `vec3 gc = diffuseColor.rgb; float gold = step(.5, gc.r) * step(.2, gc.g) * step(gc.b, .2) * step(gc.g, gc.r * .85); if (gold > .5) {
  float band = pow(max(0., sin(dot(vSpot, vec3(.19, .31, .13)) - time * 2.1)), 18.), spark = pow(max(0., sin(vSpot.x * 3.1 + vSpot.y * 2.3 + time * 1.3) * sin(vSpot.y * 2.7 - vSpot.z * 3.3 - time * .9)), 12.) * (1. - smoothstep(.1, .5, length(fwidth(vSpot))));
  totalEmissiveRadiance += vec3(1., .82, .4) * (band * .75 + spark * 1.1); }`;
/** Waves printed in lines that follow each other, with foam in dots. */
const SEA = `float water = up * step(c.r, c.b * .8);
  float v = (uv.y + sin(uv.x * 1.15) * .3 + sin(uv.x * .47) * .2) / .85; c = mix(c, mix(c, vec3(.75, .9, 1.), .6), line_(v, .09, px / .85) * water);
  c = mix(c, c * vec3(.55, .6, .8), dots(uv, px, .55, clamp(.55 - uv.y * .16, 0., .5)) * water);`;
/** The page: fibres and creases, a map that is printed under the story, small drawings, and words in place of the bars. */
const PAGEPRINT = `if (abs(N.y) > .5) {
    vec2 p = vSpot.xz; float flat_ = 1.;
    float sea = step(c.r + .2, c.b), wood = step(c.b + .2, c.r) * step(.7, c.g), rose = step(c.g + .08, c.r) * step(.55, c.r) * step(.5, c.g), words = step(abs(c.r - .37), .06) * step(abs(c.g - .36), .06);
    vec3 pen = mix(mix(mix(vec3(.56, .36, .2), vec3(.06, .24, .6), sea), vec3(.16, .36, .05), wood), vec3(.66, .1, .07), rose);
    // Big soft clouds of another ink, and dots where it is thickest.
    float wash = texture2D(noise, p * .0071).r * .65 + texture2D(noise, p * .023).g * .35;
    c = mix(c, c * mix(vec3(.97, .9, .74), vec3(.8, .9, 1.), sea), smoothstep(.42, .66, wash));
    c = mix(c, mix(c, pen, .5), dots(p, px, 1.25, smoothstep(.52, .72, wash) * .36));
    // The lines of a map, with every fourth one heavier.
    float h = (texture2D(noise, p * .0046 + .3).b + texture2D(noise, p * .017).r * .22) * 13., w = max(fwidth(h), .001), l = abs(fract(h) - .5), many = step(.75, fract(floor(h) * .25));
    c = mix(c, pen, (1. - smoothstep(w * (1. + many), w * (2. + many), l)) * (1. - smoothstep(.15, .35, w)) * .58);
    // In every square of nine metres one drawing, or none.
    vec2 cell = floor(p / 9.), f = (p - (cell + .5) * 9.); float r1 = fract(sin(dot(cell, vec2(127.1, 311.7))) * 43758.5), r2 = fract(r1 * 57.3), r3 = fract(r1 * 113.9);
    f -= (vec2(r2, r3) - .5) * 3.; float aa = px * 1.2, keep = 1. - smoothstep(.25, .8, px), mark = 0., spot = 0.;
    if (sea > .5) { float y1 = f.y - sin(f.x * 2.1) * .38; mark = (1. - smoothstep(.17, .17 + aa, abs(y1))) * step(abs(f.x), 2.3) + (1. - smoothstep(.17, .17 + aa, abs(y1 - 1.1))) * step(abs(f.x - .8), 1.5); }
    else if (r1 < .3) { for (float i = -1.; i <= 1.; i += 1.) { vec2 g = f - vec2(i * .75, 0.); mark = max(mark, (1. - smoothstep(.13, .13 + aa, abs(g.x - g.y * i * .45))) * step(0., g.y) * step(g.y, 1.5 - abs(i) * .5)); } }
    else if (r1 < .48) { vec2 g = f; float a = atan(g.y, g.x), d = length(g); mark = 1. - smoothstep(.45, .45 + aa, d - .55 - .7 * pow(abs(cos(a * 2.5)), 3.)); spot = 1. - smoothstep(.38, .38 + aa, d); }
    else if (r1 < .6) { float d = abs(length(f) - 1.5); mark = (1. - smoothstep(.13, .13 + aa, d)) + (1. - smoothstep(.13, .13 + aa, abs(f.x))) * step(abs(f.y), 2.4) + (1. - smoothstep(.13, .13 + aa, abs(f.y))) * step(abs(f.x), 2.4); }
    else if (r1 < .72) { mark = 1. - smoothstep(.22, .22 + aa, length(vec2(fract(f.x * .62) - .5, (f.y - sin(f.x * .5) * .9) * .62)) / .62); mark *= step(abs(f.x), 3.6); }
    c = mix(c, pen, min(mark, 1.) * keep * .78); c = mix(c, vec3(1., .62, .03), spot * keep);
    // Words in place of a bar: letters with gaps, in the dark ink.
    if (words > .5) { float letter = floor(p.x / .95), k = fract(sin(letter * 91.7 + floor(p.y / 9.) * 17.3) * 4375.5), zz = fract(p.y / 9. + .002);
      vec2 g = vec2(fract(p.x / .95), (p.y - floor((p.y + 4.5) / 9.) * 9.) / 1.5); float body = step(.14, g.x) * step(g.x, .86) * step(abs(g.y), .72 + .28 * step(.8, k)) * step(.13, k);
      float hole = step(.38, g.x) * step(g.x, .66) * step(abs(g.y - (k - .5) * .7), .25); vec3 sheet = vec3(.96, .9, .76);
      c = mix(sheet, vec3(.09, .08, .13), mix(.45, body * (1. - hole), 1. - smoothstep(.2, .55, px))); }
    // Where the paper has been folded: a light side and a shadow.
    for (int i = 0; i < 2; i++) { float a = i == 0 ? (p.x + p.y * .06) / 118. : (p.y - p.x * .09) / 97.; float t = (fract(a) - .5) * (i == 0 ? 118. : 97.); c *= 1. + (smoothstep(0., .5, t) * (1. - smoothstep(.5, 7., t)) * .1 - smoothstep(-5., -.2, t) * (1. - smoothstep(-.2, .2, t)) * .16); }
    diffuseColor.rgb = c;
  } else { c *= 1. - .16 * line_(vSpot.y / .55, .16, px / .55); }`;
/** Wood, with rings that run along the planks. */
const DESKWOOD = `vec2 p = vSpot.xz; float bend = texture2D(noise, p * vec2(.0016, .006)).r * 9. + texture2D(noise, p * vec2(.005, .019)).g * 2.5;
  float ring = line_(p.y / 17. + bend, .2, px / 17.); c *= mix(1.06, .74, ring * .8); c *= .86 + .28 * texture2D(noise, p * vec2(.004, .09)).b;
  c *= mix(1., .9, smoothstep(.55, .75, texture2D(noise, p * .0011).g));`;

const BODY: Record<Print, string> = { card: CARD, back: CARD + `float gold = step(.8, c.r) * step(.4, c.g) * step(c.b, .08);` + FOIL, castle: CASTLE + FOIL, dragon: DRAGON + FOIL, sea: SEA, page: PAGEPRINT, desk: DESKWOOD };

/** Everything this kit makes is printed. `single` as the kit was made: a thing that moves has its own material. */
export function print(k: Kit, y: Yard, how: Print, single = false): void {
  if (software) return; k.grain = GRAIN[how];
  // The material is made with the first shape that asks for it.
  const one = new Kit(y.light, single); one.grain = k.grain; one.put(0, 0, 0).box(0, 0, 0, 1, 1, 1, { color: "#ffffff" });
  for (const o of one.meshes()) o.traverse((m) => { if (!(m instanceof THREE.Mesh)) return; m.geometry.dispose(); patch(m.material as THREE.Material, {
    key: `pop${how}`, uniforms: { time: clock }, head: `varying vec3 vFace; uniform float time;\n${DOTS}`, vertex: "vFace = normal;",
    color: `${START}\n${BODY[how]}\nif (bare > .5) diffuseColor.rgb = c;`,
    ...(how === "castle" || how === "dragon" || how === "back" ? { light: GLINT } : {}),
  }); });
}

// ---------------------------------------------------------------- the layers around the page

type Line = (u: number, i: number) => number;
/**
 * Layers of card that stand along the edges of the page, one behind the other: far mountains, hills with a town that has its lights on, and woods in front. Each has
 * the white edge of the scissors, darker towards its foot. All of it goes into `k`, a kit for things that move, printed as "back": the desk's, so that it costs no draw call.
 */
export function* horizon(y: Yard, k: Kit, page: number, inBook: (x: number, z: number, room: number) => boolean, book: { x0: number; x1: number; z0: number; z1: number }): Steps {
  if (software) return;
  const rnd = (n: number) => { const v = Math.sin(n * 127.1 + 31.7) * 43758.5453; return v - Math.floor(v); };
  k.put(0, 0, 0);
  const { x0, x1, z0, z1 } = book, corners: [number, number][] = [[x0, z0], [x1, z0], [x1, z1], [x0, z1]], clear = (x: number, z: number, room: number) => inBook(x, z, 1) && y.free(x, z) > room;
  const smooth = (u: number, every: number, seed: number) => { const i = Math.floor(u / every), t = u / every - i, a = rnd(i + seed), b = rnd(i + 1 + seed); return a + (b - a) * t * t * (3 - 2 * t); };
  const peaks: Line = (u) => 24 + 38 * Math.abs(((u / 74 + smooth(u, 131, 5) * 0.7) % 1) - 0.5) * 2 * (0.45 + smooth(u, 190, 9) * 0.75) + smooth(u, 11, 3) * 4;
  const hills: Line = (u) => 11 + 17 * smooth(u, 46, 21) + 3 * Math.abs(Math.sin(u / 9));
  const woods: Line = (u, i) => 4 + 7 * smooth(u, 70, 44) + (i % 2 ? 4.5 + rnd(i) * 3 : 0);
  const LAYERS: { inset: number; step: number; high: Line; inks: string[]; edge: number; room: number }[] = [
    { inset: 3, step: 6, high: peaks, inks: ["#8fb4ea", "#a8a6e4", "#8fc6e8"], edge: 0.9, room: 46 },
    { inset: 13, step: 4.5, high: hills, inks: ["#3f86d8", "#f07f74", "#2f6fc4", "#eaa23a"], edge: 0.8, room: 34 },
    { inset: 23, step: 3.2, high: woods, inks: ["#1f55ad", "#2660b4", "#1c4a96"], edge: 0.55, room: 34 },
  ];
  for (const [n, { inset, step, high, inks, edge, room }] of LAYERS.entries()) {
    let run = n * 1000;
    for (let side = 0; side < 4; side++) {
      yield;
      const [ax, az] = corners[side], [bx, bz] = corners[(side + 1) % 4], long = Math.hypot(bx - ax, bz - az), dx = (bx - ax) / long, dz = (bz - az) / long, ix = -dz, iz = dx, count = Math.floor((long - inset * 2) / step);
      let was: boolean | undefined;
      for (let i = 0; i < count; i++, run += step) {
        const at = (j: number): [number, number, number] => { const u = inset + (j / count) * (long - inset * 2); return [ax + dx * u + ix * inset, az + dz * u + iz * inset, high(run + (j - i) * step, side * 700 + j)]; };
        const a = at(i), b = at(i + 1), from: boolean = was ?? clear(a[0], a[1], room), to = (was = clear(b[0], b[1], room)); if (!from || !to) continue;
        // One piece of card is one colour: about sixty metres of it.
        const ink = inks[Math.floor(rnd(Math.floor(run / 62) + n * 17 + side * 5) * inks.length)], q: Paint = { color: ink, foot: 0.72 }, white: Paint = { color: "#fdf9ef", foot: 1 };
        k.quad([a[0], page, a[1]], [b[0], page, b[1]], [b[0], page + b[2], b[1]], [a[0], page + a[2], a[1]], q);
        k.quad([a[0], page + a[2], a[1]], [b[0], page + b[2], b[1]], [b[0], page + b[2] + edge, b[1]], [a[0], page + a[2] + edge, a[1]], white);
        const on = (f: number, h: number, out: number): [number, number, number] => [a[0] + (b[0] - a[0]) * f + ix * out, page + h, a[1] + (b[1] - a[1]) * f + iz * out];
        // Snow on the highest tops, and windows that the light comes through.
        if (n === 0 && a[2] > 44) k.tri(on(0, a[2] - 9, 0.2), on(1, b[2] - 6, 0.2), on(0, a[2], 0.2), white);
        if (n === 0 && a[2] > 44) k.tri(on(0, a[2], 0.2), on(1, b[2] - 6, 0.2), on(1, b[2], 0.2), white);
        if (n === 1 && Math.floor(run / 37) % 3 === 0) {
          const low = Math.min(a[2], b[2]), h = low + 2 + rnd(run) * 7, wall: Paint = { color: ["#ffe189", "#fdf9ef", "#ff8f7d"][Math.floor(rnd(run + 1) * 3)], foot: 0.85 }, roof: Paint = { color: rnd(run + 2) < 0.5 ? "#f2442e" : "#262c48", foot: 1 };
          k.quad(on(0.08, low * 0.6, 0.35), on(0.92, low * 0.6, 0.35), on(0.92, h, 0.35), on(0.08, h, 0.35), wall); k.tri(on(-0.04, h, 0.5), on(1.04, h, 0.5), on(0.5, h + 3.6, 0.5), roof);
          for (const f of [0.22, 0.58]) for (let v = h - 2.4; v > low * 0.6 + 1; v -= 3) k.quad(on(f, v, 0.6), on(f + 0.2, v, 0.6), on(f + 0.2, v + 1.5, 0.6), on(f, v + 1.5, 0.6), { color: "#ffc91f", glow: 0.9 });
        }
      }
    }
  }
  // A sun of gold foil and a moon that stayed, both on a string above the far edge.
  const disc = (x: number, h: number, z: number, r: number, rays: number, color: string, glow: number) => {
    k.put(x, h, z, Math.atan2(-x, -z)); for (let i = 0; i < 40; i++) { const at = (j: number, far: number): [number, number, number] => { const a = (j / 40) * Math.PI * 2; return [Math.cos(a) * far, Math.sin(a) * far, 0]; };
      k.tri([0, 0, 0], at(i, r), at(i + 1, r), { color, glow, foot: 1 }); if (rays && i % (40 / rays) === 0) k.tri(at(i - 1, r * 1.15), at(i + 0.5, r * 1.75), at(i + 2, r * 1.15), { color, glow, foot: 1 }); }
    k.quad([-0.3, r, -0.2], [0.3, r, -0.2], [0.3, 130, -0.2], [-0.3, 130, -0.2], { color: "#8a93b0" }); k.put(0, 0, 0);
  };
  disc(150, 88, z0 + 6, 17, 10, "#ffc91f", 0.35); disc(x0 + 8, 82, 20, 17, 10, "#ffc91f", 0.35); disc(-80, 92, z1 - 6, 14, 0, "#ffe189", 0.3);
}

// ---------------------------------------------------------------- birds

/** Birds of folded paper on strings, that beat their wings and fly slow rounds. One shape for all. */
export function birds(y: Yard, spots: readonly (readonly [number, number, number])[]): void {
  if (software) return;
  const k = new Kit(y.light, true), white: Paint = { color: "#ffffff", foot: 1 }, under: Paint = { color: "#c9d6f2", foot: 1 }; print(k, y, "card", true); k.put(0, 0, 0);
  const both = (a: [number, number, number], b: [number, number, number], c: [number, number, number], q: Paint) => { k.tri(a, b, c, q); k.tri(a, c, b, q); };
  for (const e of [-1, 1]) { both([0.9, 0, 0], [-0.9, 0, 0], [-0.5, 1.5, e * 3.6], white); both([0.9, 0, 0], [-0.5, 1.5, e * 3.6], [0.2, 0.5, e * 1.4], under); }
  both([0.9, 0, 0], [3, 1.2, 0], [1.2, 0.1, 0], under); both([3, 1.2, 0], [3.8, 0.8, 0], [2.6, 0.9, 0], { color: "#f2442e", foot: 1 }); both([-0.9, 0, 0], [-3.2, 1, 0], [-1.2, -0.2, 0], under);
  const m = k.whole(false), all = new THREE.InstancedMesh(m.geometry, m.material as THREE.Material, spots.length * 3), o = new THREE.Object3D(), color = new THREE.Color();
  for (let i = 0; i < all.count; i++) all.setColorAt(i, color.set(["#ffffff", "#ffe9a8", "#ffd2cb", "#d8e8ff"][Math.floor(i / 3) % 4]));
  all.frustumCulled = false; y.extra.push(all);
  y.moving.push((t) => {
    spots.forEach(([x, h, z], n) => { for (let j = 0; j < 3; j++) { const i = n * 3 + j, a = t * 0.22 + n * 2.1 - j * 0.34;
      o.position.set(x + Math.cos(a) * (30 + j * 4), h + j * 1.8 + Math.sin(t * 1.1 + i) * 1.4, z + Math.sin(a) * (24 + j * 4)); o.rotation.set(0, -a - Math.PI / 2, 0); o.scale.set(1.25, Math.sin(t * 5 + i * 1.3) * 1.3 + 0.2, 1.25); o.updateMatrix(); all.setMatrixAt(i, o.matrix); } });
    all.instanceMatrix.needsUpdate = true;
  });
}
