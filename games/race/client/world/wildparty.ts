import * as THREE from "three";
import { software, solid } from "../../../../core/client/device.ts";
import { clock, noiseUniform, patch, WORLD, WORLD_AT } from "../../../../core/client/shade.ts";
import { spot } from "../../track.ts";
import { Bag, lamplit, Light, rgb, type RGB, type V3 } from "./kit.ts";
import type { Yard } from "./parts.ts";

// The wildest party in the world, for graphics on Max only. The road is made of something else in every part of the lap: a dance floor with lit tiles, the
// grooves of a record, a woven rug, spilled punch, sequins, covers of books, a varnished table, wrapping paper and velvet. Over it hang a few huge things:
// a mirror ball at the end of the start straight, a guest who dances with one foot on either side, a cup that you drive through, a tent of blankets below
// the table, and the club of the dust bunnies below the sofa. Nearly all of it is paint in shaders.

const f = (v: number) => v.toFixed(2);
/** The mirror ball at the end of the start straight. */
export const GLOBE = { x: -250, y: 40, z: -140, r: 21 };
/** The ball in the middle of the room, as in houseparty.ts. */
const SMALL = { x: 20, y: 88, z: -52, r: 14 };
/** The record that turns inside the first corner. */
export const DISC = { x: -206, z: -142.5, r: 28, y: 6.4 };
/** Metres along the lap: the cup, and the guest who stands over the road. */
export const CUP = { from: 616, to: 660 }, GUEST = 374;
/** Where each material of the road begins, in metres along the lap. */
const PART = { vinyl: 168, rug: 345, punch: 580, sequins: 800, books: 1066, games: 1380, table: 1440, paper: 1800, velvet: 1966, tiles: 2236 };

// ---------------------------------------------------------------- who stands where

const spots = new WeakMap<Yard, { x: number; z: number; r: number }[]>();
/** Remembers that something stands here, so that nothing else is put into it. */
export function claim(y: Yard, x: number, z: number, r: number): void { let l = spots.get(y); if (!l) spots.set(y, (l = [])); l.push({ x, z, r }); }
/** Is there room for something of `r` metres? Always, with the graphics on Low: there everything stands where it stood. */
export const clear = (y: Yard, x: number, z: number, r: number): boolean => software || !(spots.get(y) ?? []).some((o) => Math.hypot(o.x - x, o.z - z) < o.r + r);

// ---------------------------------------------------------------- what the smooth things mirror

const PARTY = `
float hs(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
vec3 lampC(float n) { return n < .28 ? vec3(1., .06, .42) : n < .5 ? vec3(1., .33, .05) : n < .76 ? vec3(.4, .1, 1.) : vec3(.07, .3, 1.); }
vec3 ballIn(vec3 p, vec3 r, vec3 o, float R, float soft) {
  vec3 d = o - p; float b = dot(d, r); if (b < 0.) return vec3(0.); vec3 q = r * b - d; float l = length(q) / R;
  vec3 a = normalize(cross(r, vec3(0., 1., 0.))), u = cross(a, r); vec2 g = vec2(dot(q, a), dot(q, u)) / R * 5.5 + vec2(time * .3, 0.), i = floor(g); float tone = mix(hs(i), .5, soft * .7);
  return (vec3(.5, .46, .75) + lampC(hs(i + 3.)) * .7) * (.25 + 1.1 * tone) * smoothstep(1. + soft * .3, 1. - .1 - soft * .3, l) + vec3(.42, .14, .5) * exp(-l * 1.3) * .5;
}
/** The room from \`p\` in the direction \`r\`: walls, bulbs, the TV and both mirror balls. */
vec3 partyAt(vec3 p, vec3 r, float soft) {
  float tx = ((r.x > 0. ? 332. : -314.) - p.x) / (abs(r.x) < .001 ? .001 : r.x), tz = ((r.z > 0. ? 292. : -302.) - p.z) / (abs(r.z) < .001 ? .001 : r.z), ty = (128. - p.y) / max(r.y, .004), t = min(min(tx, tz), ty); vec3 h = p + r * t;
  vec3 c = mix(vec3(.13, .035, .2), vec3(.04, .015, .1), smoothstep(20., 120., h.y)); float u = (h.x + h.z) / 46., i = floor(u), g = fract(u); c += mix(lampC(hs(vec2(i, 1.))), lampC(hs(vec2(i + 1., 1.))), smoothstep(.2, .8, g)) * .5 * exp(-abs(h.y - 100.) / (12. + soft * 20.));
  if (tx <= tz && tx <= ty && r.x < 0.) { vec2 q = abs(vec2(h.z + 44., h.y - 68.)) - vec2(88., 46.); float e = 3. + soft * 16.; c = mix(c, mix(vec3(.12, .36, .95), vec3(.12, .14, .8), smoothstep(40., 100., h.y)), smoothstep(e, -e, max(q.x, q.y))); }
  if (tz <= tx && tz <= ty && r.z < 0.) { vec2 q = abs(vec2(h.x + 250., h.y - 67.)) - vec2(42., 33.); float e = 2. + soft * 14.; c = mix(c, vec3(.1, .15, .55), smoothstep(e, -e, max(q.x, q.y))); }
  return c + ballIn(p, r, vec3(${f(GLOBE.x)}, ${f(GLOBE.y)}, ${f(GLOBE.z)}), ${f(GLOBE.r)}, soft) + ballIn(p, r, vec3(${f(SMALL.x)}, ${f(SMALL.y)}, ${f(SMALL.z)}), ${f(SMALL.r)}, soft);
}
/** Pools of light on the lining of the sofa, that wander slowly. */
vec3 clubAt(vec2 q) { vec3 c = vec3(0.); for (int i = 0; i < 5; i++) { float n = float(i); vec2 d = q - vec2(230. + 42. * sin(time * .19 + n * 1.9), -28. + 100. * cos(time * .13 + n * 1.26)); c += lampC(n * .21 + .1) * exp(-dot(d, d) / 700.); } return c; }
/** The quilt of the tent below the table: its colour, and in w how close a small lamp is. */
vec4 quilt(vec2 at, float blur) {
  vec2 q = mat2(.555, -.832, .832, .555) * at / 11., i = floor(q), g = fract(q) - .5; float h = hs(i), k = hs(i + 5.);
  vec3 c = h < .24 ? vec3(.86, .26, .05) : h < .46 ? vec3(.72, .05, .2) : h < .66 ? vec3(.26, .07, .5) : h < .84 ? vec3(.9, .42, .12) : vec3(.12, .13, .52), o = mix(c * 1.7 + vec3(.1, .06, .05), vec3(.9, .55, .32), .35); float m;
  if (k < .3) m = smoothstep(.32 + blur, .28 - blur, length(fract(g * 4.) - .5)); else if (k < .55) m = smoothstep(.25 - blur, .3 + blur, abs(fract(g.x * 5.) - .5)); else if (k < .75) { float a = atan(g.y, g.x), r = length(g); m = smoothstep(.02 + blur, -.02 - blur, r - .26 - .09 * cos(a * 5.)); } else m = smoothstep(.02 + blur, -.02 - blur, abs(abs(g.x) + abs(g.y) - .3) - .05);
  c = mix(c, o, m * (1. - blur) * .8); vec2 e = .5 - abs(g); c *= .55 + .45 * smoothstep(.0, .05, min(e.x, e.y)); vec2 w = fract(q + .5) - .5; return vec4(c, length(w) * 11.);
}`;

// ---------------------------------------------------------------- the road

/** Repaints the road. The shared road has one material, so this looks for it once everything stands there. */
export function partyRoad(y: Yard): void {
  const mark = new THREE.Object3D(); let done = false; mark.matrixAutoUpdate = false; y.extra.push(mark);
  y.moving.push(() => {
    if (done || !mark.parent) return; done = true;
    mark.parent.traverse((o) => { const m = (o as THREE.Mesh).material as THREE.Material | undefined; if (m && !Array.isArray(m) && (m.userData.patches as string[] | undefined)?.some((p) => p.startsWith("road0"))) patch(m, { key: "partyroad", uniforms: { time: clock }, head: `${WORLD}\nuniform float time; float wet_ = 0., soft_ = 0., inside_ = 0., lat_ = 0.; vec3 bend_ = vec3(0.), add_ = vec3(0.), side_ = vec3(0.);\n${PARTY}`, vertex: WORLD_AT, rough: SURFACE(y.main.length), end: SHINE }); });
  });
}
const SURFACE = (length: number) => `
  float s = vRoad.x < 0. ? vRoad.x + ${f(length)} : vRoad.x, l = vRoad.y, half_ = vRoad.z, kind = vRoad.w, off = abs(l), e = fwidth(vRoad.x) + fwidth(l) + .002, far = 1. - smoothstep(.1, .8, e), wide = 1. - smoothstep(.5, 2.6, e); vec2 q = vec2(vRoad.x, l); vec3 c = diffuseColor.rgb, k = c;
  bool cut = kind > 2.5; float D = s < ${f(PART.vinyl)} || s > ${f(PART.tiles)} ? 0. : s < ${f(PART.rug)} ? 1. : s < ${f(PART.punch)} ? 2. : s < ${f(PART.sequins)} ? 3. : s < ${f(PART.books)} ? 4. : s < ${f(PART.games)} ? 5. : s < ${f(PART.table)} ? 6. : s < ${f(PART.paper)} ? 7. : s < ${f(PART.velvet)} ? 8. : 9.; if (cut) D = 10.;
  vec3 along = normalize(dFdx(vAt) * dFdy(l) - dFdy(vAt) * dFdx(l) + 1e-7), V = normalize(vAt - cameraPosition); side_ = normalize(cross(along, vec3(0., 1., 0.))); if (dot(side_, dFdx(vAt)) * dFdx(l) + dot(side_, dFdy(vAt)) * dFdy(l) < 0.) side_ = -side_; lat_ = l;
  vec4 big = nz(q * .017 + .3), mid = nz(q * .07), fine = nz(q * .31);
  if (kind < .5 || cut) {
    float old = clamp(dot(c, vec3(.3, .6, .1)) / .135, .55, 1.25);
    if (D == 0.) {
      // The dance floor: tiles of dark glass with a lamp below each of them, that go up and down slowly, in waves.
      float w = 2.5; vec2 t = (q + vec2(0., w * .5)) / w, id = floor(t), g = abs(fract(t) - .5); float n = hs(id), wave = .5 + .5 * sin(time * .55 + n * 6.28 + s * .035), on = smoothstep(.25, 1., wave) * step(.22, hs(id + 7.)), edge = max(g.x, g.y);
      vec3 col = lampC(fract(hs(id + 3.) * .8 + .2 * floor(mod(s / 40., 5.)) * .2)); float glass = smoothstep(.485, .45, edge), lamp = (.45 + .75 * exp(-dot(g, g) * 7.)) * glass;
      k = mix(vec3(.05, .03, .1), vec3(.02, .014, .04), smoothstep(.45, .485, edge) * far); add_ = mix(vec3(.12, .03, .15), col * (.06 + .54 * on) * lamp, .25 + .75 * wide) * .85; wet_ = 1.; soft_ = .15; bend_ = vec3(n - .5, 0., hs(id + 2.) - .5) * .014 * far;
    } else if (D == 1.) {
      // A record: fine grooves, a dark band between two songs, and the two fans of light that every record has.
      float groove = sin(l * 31.) * (1. - smoothstep(.03, .14, e)), song = smoothstep(.1 + e, .03, abs(abs(l - 1.1) - 3.9)); k = vec3(.022, .018, .036) * (1. + .5 * groove) * (.8 + .4 * big.r); k = mix(k, vec3(.006), song * .8);
      vec2 way = s < 185.5 ? vec2(1., 0.) : s > 269.6 ? vec2(-.333, .943) : normalize(vec2(-206., -142.5) - vAt.xz); float a = dot(way, V.xz) / max(.05, length(V.xz)); for (int i = 0; i < 2; i++) { float d = a - (i == 0 ? -.3 : .24) - .05 * sin(s * .03 + float(i) * 2.), w = exp(-d * d / .009); add_ += (vec3(.3, .2, .42) + .22 * cos(6.283 * (d * 5. + vec3(.0, .33, .67)))) * w * (.65 + .35 * groove) * (1. - .7 * song) * .5; } wet_ = .75; soft_ = .5; old = mix(old, 1., .6);
    } else if (D == 2.) {
      // A woven runner: a chain of diamonds in the middle and bands along the sides, with threads that you see close by.
      vec2 m = vec2(abs(fract(s / 12.) - .5) * 12., off); float dia = m.x * .9 + m.y, rows = half_ - off; k = mix(vec3(.3, .022, .075), vec3(.21, .014, .07), big.g);
      k = mix(k, vec3(.055, .025, .2), smoothstep(.12 + e, -.12 - e, dia - 5.)); k = mix(k, vec3(.62, .22, .05), smoothstep(.16 + e, .04, abs(dia - 5.)) * wide); k = mix(k, vec3(.4, .045, .1), smoothstep(.12 + e, -.12 - e, dia - 3.1)); k = mix(k, vec3(.6, .24, .07), smoothstep(.12 + e, -.12, dia - 1.1) * wide);
      k = mix(k, vec3(.06, .025, .2), smoothstep(e, -e, rows - 2.3)); k = mix(k, vec3(.6, .22, .05), smoothstep(.13 + e, .05, abs(rows - 2.3)) * wide); float zig = abs(abs(fract(s / 1.8) - .5) * 1.8 - (rows - 1.05)); k = mix(k, vec3(.5, .1, .16), smoothstep(.16 + e, .06, zig) * wide * step(rows, 2.1));
      vec2 th = q * vec2(5.5, 4.2); float weave = (sin(th.x * 3.14) * sin(th.y * 3.14 + floor(th.x) * 3.14)) * far; k *= (1. + .2 * weave) * (.66 + .38 * fine.r) * (.85 + .3 * mid.g); inside_ = 1.; old = mix(old, 1., .35);
    } else if (D == 3. || D == 7. || (D == 5. && s < 1108.)) {
      // Polished boards. Below the table and the cup there is punch on them, with bubbles and slices of orange; on the table there are rings of wet glasses.
      float w = D == 7. ? 1.7 : 1.1, row = floor((l + 40.) / w), at = s / 11. + hs(vec2(row, 1.)), id = floor(at), g = min(fract((l + 40.) / w), 1. - fract((l + 40.) / w)) * w, u = min(fract(at), 1. - fract(at)) * 11., tone = hs(vec2(row, id)); float grain = nz(vec2(s * .045 + tone * 7., l * .8 + tone * 3.)).r;
      k = D == 7. ? mix(vec3(.3, .115, .035), vec3(.4, .175, .06), tone * .5 + grain * .5) : mix(vec3(.15, .042, .04), vec3(.29, .092, .06), tone * .55 + grain * .45); k = mix(D == 7. ? vec3(.35, .145, .046) : vec3(.215, .066, .05), k, .3 + .7 * far); k *= .86 + .28 * big.g; k *= 1. - .5 * smoothstep(.035 + e * .4, .01, min(g, u)) * far; wet_ = .8; soft_ = .35; bend_ = vec3(0., 0., tone - .5) * .02 * far;
      if (D == 7.) { vec2 cell = floor(q / 9.), o = (fract(q / 9.) - .5 - (vec2(hs(cell), hs(cell + 4.)) - .5) * .4) * 9.; float r = length(o), ring = smoothstep(.2 + e, .06, abs(r - 2.1 - .5 * hs(cell + 8.))) * step(.45, hs(cell + 6.)) * smoothstep(.1, .5, mid.r + .1); k *= 1. - .42 * ring * wide; k += vec3(.05, .02, .008) * smoothstep(2.1, 1.9, r) * step(.45, hs(cell + 6.)) * wide; }
      if (D == 3.) {
        float deep = nz(vec2(s * .021, l * .045)).r * .75 + mid.g * .25, side = half_ - off + 1.2, start = min((s - ${f(PART.punch)}) / 9., (770. - s) / 34.), shore = min(min(side * .8, 1.) * .3 + deep * .8 - .4, start * .35 - .1 + deep * .3), in_ = smoothstep(-.012 - e * .01, .012 + e * .01, shore);
        vec2 run = nz(q * .06 + time * vec2(.012, .008)).rg - .5; vec3 drink = mix(vec3(.22, .006, .07), vec3(.42, .05, .022), smoothstep(.4, .75, big.r)) * (.85 + .7 * run.x); drink *= 1. + .8 * smoothstep(.05, .0, shore);
        vec2 cell = floor(q / 6.4), o = (fract(q / 6.4) - .5 - (vec2(hs(cell), hs(cell + 4.)) - .5) * .45) * 6.4; float r = length(o), fruit = step(.62, hs(cell + 9.)) * wide, a = atan(o.y, o.x) + hs(cell); vec3 orange = mix(vec3(.85, .3, .03), vec3(.9, .47, .16), smoothstep(1.22, 1.16, r)); orange = mix(orange, vec3(.86, .27, .03), smoothstep(1.06, 1., r) * smoothstep(.03, .08, abs(fract(a / 6.283 * 9.) - .5) * r)); drink = mix(drink, orange * .55, smoothstep(1.34 + e, 1.3 - e, r) * fruit * .8);
        vec2 b = q * 1.3 + run * .4, bi = floor(b); float br = length(fract(b) - .5 - (vec2(hs(bi), hs(bi + 2.)) - .5) * .5), size = .06 + .12 * hs(bi + 5.); drink += vec3(.4, .14, .16) * smoothstep(.05 + e, .01, abs(br - size)) * step(.72, hs(bi + 7.)) * far * .5;
        k = mix(k, drink, in_); add_ = drink * in_ * .3 + vec3(.6, .25, .2) * smoothstep(.022, .004, abs(shore)) * .25; bend_ = mix(bend_, vec3(run.x, 0., run.y) * .16, in_); wet_ = mix(wet_, 1., in_); soft_ = mix(soft_, .12, in_); old = mix(old, 1., in_ * .8);
      }
    } else if (D == 4.) {
      // Sequins that overlap like the scales of a fish. A slow wave turns them from violet to red gold.
      vec2 t = vec2(l / .84, s / .62); float best = 0.; vec2 id = vec2(0.); float d = 9.; for (int i = 0; i < 2; i++) { vec2 u = t + (i == 0 ? vec2(0.) : vec2(.5, .5)), j = floor(u), g = (fract(u) - .5) * vec2(.84, .62); float r = length(g); if (r < d) { d = r; id = j + float(i) * 31.7; } }
      float turn = .5 + .5 * sin(s * .11 + l * .16 + mid.r * 5. - time * .5), n = hs(id); vec3 a = mix(vec3(.16, .03, .42), vec3(.46, .03, .24), smoothstep(.15, .6, turn)); a = mix(a, vec3(.62, .17, .06), smoothstep(.72, 1., turn) * .8); k = a * mix(1., (.55 + .9 * n) * (1.12 - .8 * smoothstep(.18, .44, d)), far) * .62; add_ = a * .1 + (vec3(.7, .5, .8) * a + .06) * smoothstep(.93, 1., n) * (.5 + .5 * sin(time * .8 + n * 90.)) * far * .8; bend_ = vec3(n - .5, 0., hs(id + 3.) - .5) * .16 * far; wet_ = .95; soft_ = .3; inside_ = 2.;
    } else if (D == 5.) {
      // Covers of books, bound in cloth, one after the other, with a frame of gold.
      float B = 24.4, at = (s - 1108.) / B, id = floor(at), u = min(fract(at), 1. - fract(at)) * B, n = mod(id, 5.); k = n < 1. ? vec3(.25, .02, .06) : n < 2. ? vec3(.035, .06, .24) : n < 3. ? vec3(.3, .095, .022) : n < 4. ? vec3(.13, .03, .21) : vec3(.022, .11, .17); vec2 th = q * 7.; k *= (1. + .16 * sin(th.x * 3.14) * sin(th.y * 3.14) * far) * (.76 + .48 * mix(.5, fine.r, far)) * (.8 + .4 * big.g);
      float side = half_ - off, frame = min(side - 1.15, u - 1.5), gold = max(smoothstep(.09 + e, .03, abs(frame)), smoothstep(.05 + e, .01, abs(frame - .34)) * .7); vec2 o = vec2(u - B * .5, l); float gem = abs(abs(o.x) * .7 + abs(o.y) - 2.6); gold = max(gold, smoothstep(.1 + e, .03, gem)); gold = max(gold, smoothstep(.07 + e, .02, abs(length(o) - 1.15))); k = mix(k, vec3(.56, .27, .07), gold * wide * (.5 + .4 * mid.r)); k *= 1. - .6 * smoothstep(.5 + e, .1, u); k *= 1. - .3 * smoothstep(.25, .0, abs(u - 1.)) * far; wet_ = .16; soft_ = 1.;
    } else if (D == 6.) {
      // The boxes of games: a path of printed squares.
      float at = s / 6., id = floor(at), u = min(fract(at), 1. - fract(at)) * 6., n = mod(id, 4.); k = n < 1. ? vec3(.3, .03, .13) : n < 2. ? vec3(.04, .07, .32) : n < 3. ? vec3(.32, .1, .03) : vec3(.15, .035, .3); float r = min(u, half_ - .9 - off); k = mix(k, vec3(.5, .38, .3), smoothstep(.12 + e, .04, abs(r - .3)) * .75); vec2 o = vec2(abs(fract(at) - .5) * 6., l); k = mix(k, k * 1.7 + .03, smoothstep(1.3 + e, 1.2 - e, length(o))); k *= .88 + .24 * mid.g; wet_ = .5; soft_ = .5;
    } else if (D == 8.) {
      // Wrapping paper: midnight blue with dots of all sizes, and folds in it.
      vec2 t = mat2(.8, .6, -.6, .8) * q / 2.5, id = floor(t), g = (fract(t) - .5 - (vec2(hs(id), hs(id + 6.)) - .5) * .3) * 2.5; float r = .28 + .5 * hs(id + 2.), d = length(g); vec3 dot_ = lampC(hs(id + 4.)) * .42 + .03; k = mix(vec3(.028, .03, .16), vec3(.05, .022, .2), big.r); k = mix(k, dot_, smoothstep(r + e, r - e, d) * wide * .9); k = mix(k, vec3(.55, .4, .42), smoothstep(.07 + e, .02, abs(d - r - .16)) * far * step(.6, hs(id + 9.)) * .6);
      float fold = fract(s / 17.); k *= 1. + .3 * smoothstep(.02, .0, fold) - .28 * smoothstep(.97, 1., fold); k *= .9 + .2 * mid.g; bend_ = vec3(mid.r - .5, 0., mid.g - .5) * .1; wet_ = .6; soft_ = .45;
    } else if (D == 9.) {
      // Velvet with buttons in it, as on an old sofa.
      vec2 t = vec2(s + l, s - l) / 5.2, g = abs(fract(t) - .5), id = floor(t); float puff = cos(g.x * 3.14) * cos(g.y * 3.14), seam = min(.5 - g.x, .5 - g.y); vec2 w = .5 - g; k = mix(vec3(.12, .008, .07), vec3(.25, .018, .115), mix(.5, sqrt(max(puff, 0.)), .3 + .7 * wide)); k *= .82 + .36 * mid.g; k *= 1. - .4 * smoothstep(.05, .0, seam) * wide; float pin = length(w) * 5.2; k = mix(k, vec3(.55, .25, .08), smoothstep(.27 + e, .2 - e, pin) * wide); float rub = pow(1. - abs(V.y), 4.); add_ = vec3(.4, .05, .2) * rub * .16 * (.6 + .8 * big.r); wet_ = 0.;
    } else {
      // Cardboard, inside the box.
      float wave = sin(l * 14.) * (1. - smoothstep(.05, .2, e)); k = mix(vec3(.36, .18, .07), vec3(.45, .24, .1), big.g) * (.95 + .07 * wave) * (.9 + .2 * fine.r); k *= 1. - .3 * smoothstep(.5, .7, mid.r * .5 + big.b * .5);
    }
    k *= old; add_ *= mix(1., old, .5);
    if (!cut) {
      // Lines, by position and not by how light they are.
      float edge_ = smoothstep(.13 + e * .5, .08, abs(off - half_ + .34)), dash = smoothstep(.13 + e * .5, .1, off) * smoothstep(e, -e, abs(fract(vRoad.x / 9.) - .5) * 9. - 1.6), lum = dot(c, vec3(.3, .6, .1)), start_ = step(0., vRoad.x) * step(vRoad.x, 2.4), grid = step(-92., vRoad.x) * step(vRoad.x, 0.) * smoothstep(.36, .5, lum), paint = max(max(edge_, dash), max(start_, grid));
      k = mix(k, max(c, vec3(.72, .64, .62)), max(edge_, dash)); k = mix(k, c, max(start_, grid)); add_ *= 1. - paint; wet_ *= 1. - .75 * paint; }
    diffuseColor.rgb = k; roughnessFactor = mix(roughnessFactor, .5, wet_);
  } else if (kind > 1.5 && vMore.y < .5) {
    // Beside the road: darker than the road, so that its edge is clear.
    if (D == 2.) { vec2 th = q * vec2(3.2, 4.2); k = vec3(.13, .02, .14) * (.65 + .7 * fine.r) * (1. + .25 * sin(th.x * 3.14) * sin(th.y * 3.14) * far); k = mix(k, vec3(.45, .15, .05), smoothstep(.25 + e, .1, abs(off - half_ - 3.4)) * .7); }
    else if (D == 3.) { k = vec3(.13, .036, .04) * (.7 + .6 * nz(vec2(s * .045, l * .8)).r); wet_ = .5; soft_ = .6; }
    else if (D == 0.) { k = vec3(.03, .02, .07); add_ = vec3(.5, .05, .3) * smoothstep(.12, .04, abs(off - half_ - .8)) * .8; }
    else k = c * mix(vec3(.42, .3, .55), vec3(.6, .38, .6), big.g);
    diffuseColor.rgb = k;
  }`;
const SHINE = `outgoingLight += add_; if (wet_ > .01) {
  vec3 V = vAt - cameraPosition, N = normalize(vUp); float far = length(V); V /= far; vec3 R = reflect(V, normalize(N + bend_)); R.y = abs(R.y) + .004; float f = pow(clamp(1. - dot(-V, N), 0., 1.), 3.); vec3 m;
  if (inside_ > 1.5) { float t = (10.7 - vAt.y) / R.y; m = vec3(.05, .012, .09) + clubAt(vAt.xz + R.xz * min(t, 60.)) * .8; float a = lat_ + dot(R, side_) * t, w = 1. + t * .01; m += (vec3(1., .07, .45) * exp(-pow((a + 2.7) / w, 2.)) + vec3(.1, .35, 1.) * exp(-pow((a - 2.7) / w, 2.))) * 1.5 * smoothstep(170., 30., t); }
  else m = partyAt(vAt, R, soft_);
  outgoingLight = outgoingLight * (1. - .35 * f * wet_) + min(m, vec3(1.2, 1.05, 1.2)) * (.07 + .95 * f) * wet_; }`;

// ---------------------------------------------------------------- materials

const made = new Map<string, THREE.Material>();
/** One material per kind of surface. `uv` is what each point says about its place on it, and `glow_` is light that it gives. */
function surface(key: string, color: string, o: { rough?: number; end?: string; head?: string; vertex?: string } = {}): THREE.Material {
  let m = made.get(key); if (m) return m;
  m = patch(lamplit(solid({ vertexColors: true, roughness: o.rough ?? 0.7, side: THREE.DoubleSide })), { key: `party${key}`, uniforms: { noise: noiseUniform, time: clock }, head: `${WORLD} varying vec2 vOn; varying vec3 vOwn; uniform sampler2D noise; uniform float time; vec3 glow_ = vec3(0.);\n${PARTY}`, move: "vOn = uv; vOwn = position;", vertex: WORLD_AT, color, light: "totalEmissiveRadiance += glow_;", end: o.end });
  made.set(key, m); return m;
}
const FACETS = `float lat = asin(clamp(normalize(vOwn).y, -1., 1.)) / 3.1416 * 16., row = floor(lat), ring = max(6., floor(cos((row + .5) / 16. * 3.1416) * 32.)), lon = (atan(vOwn.z, vOwn.x) / 6.2832 + .5) * ring, col = floor(lon); vec2 id = vec2(col, row), g = abs(vec2(fract(lon), fract(lat)) - .5);
  float a = ((col + .5) / ring - .5) * 6.2832, b = (row + .5) / 16. * 3.1416; vec3 n = normalize(vec3(cos(b) * cos(a), sin(b), cos(b) * sin(a)) + (vec3(hs(id), hs(id + 3.), hs(id + 6.)) - .5) * .2), V = normalize(vAt - cameraPosition), R = reflect(V, normalize(mat3(modelMatrix_) * n));`;
const sparkling = (): THREE.Material => { let m = made.get("ball"); if (m) return m; const turn = { value: 0 };
  m = patch(new THREE.MeshBasicMaterial({ fog: false }), { key: "partyball", uniforms: { time: clock }, head: `${WORLD} varying vec3 vOwn; varying vec3 vTx, vTz; uniform float time;\n${PARTY}`, move: "vOwn = position;", vertex: `vAt = (modelMatrix * vec4(transformed, 1.)).xyz; vUp = mat3(modelMatrix) * normal; vTx = normalize(mat3(modelMatrix) * vec3(1., 0., 0.)); vTz = normalize(mat3(modelMatrix) * vec3(0., 0., 1.));`,
    color: `mat3 modelMatrix_ = mat3(vTx, vec3(0., 1., 0.), vTz); ${FACETS}
      // Every small mirror shows another bit of the room, and four big lamps make some of them sparkle.
      float up = R.y * .5 + .5; vec3 c = mix(vec3(.09, .05, .2), vec3(.3, .24, .5), hs(id + 1.)) * (.5 + .8 * up); float e_ = floor((atan(R.z, R.x) + 3.1416) * 1.6); c += lampC(hs(vec2(e_, floor(R.y * 4.)))) * .5 * smoothstep(-.5, .8, sin(atan(R.z, R.x) * 3. + R.y * 4.));
      vec3 L[4] = vec3[4](normalize(vec3(.5, .35, .8)), normalize(vec3(-.8, .1, .6)), normalize(vec3(.75, -.3, .55)), normalize(vec3(-.2, .7, .65))); for (int i = 0; i < 4; i++) c += (lampC(float(i) * .25 + .05) * .6 + .7) * smoothstep(.86, .985, dot(R, L[i])) * 1.5;
      float rim = pow(1. - abs(dot(normalize(vUp), V)), 3.); c += vec3(.6, .2, .7) * rim * .6; float w = fwidth(lat) * .6; c *= 1. - .75 * smoothstep(.46 - w, .5, max(g.x, g.y)) * (1. - smoothstep(.2, .7, w)); diffuseColor.rgb = c;` });
  void turn; made.set("ball", m); return m; };

// ---------------------------------------------------------------- shapes

type Dye = (u: number, v: number) => readonly [RGB, number?];
/** A smooth surface of `n` by `m` pieces. What it looks like comes from its colours and from `uv`, which is u, v or whatever `on` makes of it. */
function weave(bag: Bag, n: number, m: number, at: (u: number, v: number) => V3, dye: Dye, on?: (u: number, v: number) => [number, number]): void {
  const first = bag.n, p: V3[] = []; for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) p.push(at(i / n, j / m)); const get = (i: number, j: number) => p[Math.max(0, Math.min(n, i)) * (m + 1) + Math.max(0, Math.min(m, j))];
  for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) { const a = get(i - 1, j), b = get(i + 1, j), c = get(i, j - 1), d = get(i, j + 1), u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [d[0] - c[0], d[1] - c[1], d[2] - c[2]], x = u[1] * v[2] - u[2] * v[1], y = u[2] * v[0] - u[0] * v[2], z = u[0] * v[1] - u[1] * v[0], l = Math.hypot(x, y, z) || 1, [col, glow = 0] = dye(i / n, j / m), [s, t] = on ? on(i / n, j / m) : [i / n, j / m]; bag.point(...get(i, j), x / l, y / l, z / l, col, 1, s, t, glow); }
  for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const a = first + i * (m + 1) + j, b = a + m + 1; bag.index.push(a, b, b + 1, a, b + 1, a + 1); }
}
/** Something round along a line: a leg, an arm, a spring. */
function limb(bag: Bag, line: (t: number) => V3, r: (t: number) => number, dye: (t: number, a: number) => readonly [RGB, number?], n: number, m = 12): void {
  let side = new THREE.Vector3(1, 0, 0); const frames = Array.from({ length: n + 1 }, (_, i) => { const t = i / n, a = line(Math.max(0, t - 0.01)), b = line(Math.min(1, t + 0.01)), way = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(); if (!i && Math.abs(way.x) > 0.9) side.set(0, 0, 1); side = side.clone().addScaledVector(way, -side.dot(way)).normalize(); return { p: line(t), side, up: way.clone().cross(side) }; });
  weave(bag, n, m, (u, v) => { const o = frames[Math.round(u * n)], a = v * Math.PI * 2, C = Math.cos(a) * r(u), S = Math.sin(a) * r(u); return [o.p[0] + o.side.x * C + o.up.x * S, o.p[1] + o.side.y * C + o.up.y * S, o.p[2] + o.side.z * C + o.up.z * S]; }, (u, v) => dye(u, v));
}
const orb = (bag: Bag, x: number, y: number, z: number, a: number, b: number, c: number, color: RGB, glow = 0, n = 14): void => weave(bag, n, n >> 1, (u, v) => { const p = u * Math.PI * 2, q = (0.5 - v) * Math.PI; return [x + Math.cos(q) * Math.cos(p) * a, y + Math.sin(q) * b, z + Math.cos(q) * Math.sin(p) * c]; }, () => [color, glow]);
/** A line through points, round at the corners. */
const curve = (...p: V3[]): ((t: number) => V3) => { const c = new THREE.CatmullRomCurve3(p.map((q) => new THREE.Vector3(...q))); return (t) => { const v = c.getPoint(t); return [v.x, v.y, v.z]; }; };
function show(y: Yard, bag: Bag, m: THREE.Material, light: Light | null = y.light): THREE.Mesh { const o = new THREE.Mesh(bag.shape(light), m); o.castShadow = false; o.receiveShadow = false; y.extra.push(o); return o; }

/** Both mirror balls, and beams of light that turn with the big one. */
export function mirrorBalls(y: Yard): void {
  const g = new THREE.SphereGeometry(1, 40, 24);
  for (const o of [GLOBE, SMALL]) { const m = new THREE.Mesh(g, sparkling()); m.position.set(o.x, o.y, o.z); m.scale.setScalar(o.r); y.extra.push(m); y.moving.push((t) => { m.rotation.y = t * (o === GLOBE ? 0.16 : 0.3); }); }
  const n = 11, at: number[] = [], way: number[] = [], on: number[] = [], col: number[] = [], index: number[] = [];
  for (let i = 0; i < n; i++) { const a = i * 2.39996, up = -0.15 - 0.42 * ((i * 5) % n) / n, c = rgb(["#ff4fb0", "#ffb457", "#8a5aff", "#4fa8ff"][i % 4]), q = i * 4; for (const [t, e] of [[0, -1], [0, 1], [1, 1], [1, -1]]) { at.push(0, 0, 0); way.push(Math.cos(a), up, Math.sin(a)); on.push(t, e); col.push(...c); } index.push(q, q + 1, q + 2, q, q + 2, q + 3); }
  const b = new THREE.BufferGeometry(); b.setAttribute("position", new THREE.Float32BufferAttribute(at, 3)); b.setAttribute("way", new THREE.Float32BufferAttribute(way, 3)); b.setAttribute("on", new THREE.Float32BufferAttribute(on, 2)); b.setAttribute("tint", new THREE.Float32BufferAttribute(col, 3)); b.setIndex(index);
  const rays = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { time: clock }, vertexShader: `attribute vec3 way, tint; attribute vec2 on; uniform float time; varying vec2 vOn; varying vec3 vTint; void main() { float a = time * .1, c = cos(a), s = sin(a); vec3 d = normalize(vec3(way.x * c - way.z * s, way.y, way.x * s + way.z * c)), o = (modelMatrix * vec4(0., 0., 0., 1.)).xyz, p = o + d * mix(${f(GLOBE.r * 0.95)}, 150., on.x); vec3 w = normalize(cross(d, cameraPosition - p)); p += w * on.y * mix(1.2, 11., on.x); vOn = on; vTint = tint; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }`,
    fragmentShader: "varying vec2 vOn; varying vec3 vTint; void main() { float w = 1. - vOn.y * vOn.y; gl_FragColor = vec4(vTint * w * w * pow(1. - vOn.x, 1.6) * .3, 1.); }" });
  const beams = new THREE.Mesh(b, rays); beams.position.set(GLOBE.x, GLOBE.y, GLOBE.z); beams.frustumCulled = false; beams.renderOrder = 4; y.extra.push(beams); beams.userData.free = () => { b.dispose(); rays.dispose(); };
}

/** A guest who dances over the road, with one foot on either side of it, and who looks at whoever comes. `soft` is the bag for things of cloth that stand still. */
export function guest(y: Yard, soft: Bag, floor: number, cloth: THREE.Material): void {
  const o = y.at(GUEST, 0), C = Math.cos(o.turn), S = Math.sin(o.turn), W = y.wall(GUEST, 1) + 6.2, at = (l: number, h: number, t: number): V3 => [o.x - S * l + C * t, floor + h, o.z + C * l + S * t], jeans = rgb("#3f5fd0"), dark = rgb("#263a8c"), pale = rgb("#a8c0ff"), white = rgb("#fff3e4");
  for (const e of [-1, 1]) {
    limb(soft, curve(at(e * W, 7, 0), at(e * (W - 0.6), 20, -1), at(e * (W - 2.2), 32, -4), at(e * (W - 7), 45, -1), at(e * 7, 58, 0)), (t) => 5.4 + 3.4 * t + Math.sin(t * 40) * 0.18 * (1 - t), (t, a) => [t < 0.05 ? pale : Math.abs(a - 0.5) < 0.03 ? dark : jeans], 26, 16);
    limb(soft, curve(at(e * W, 1.5, 0), at(e * W, 9, 0)), () => 3.9, (t) => [rgb(Math.floor(t * 7.9) % 2 ? "#ffffff" : e > 0 ? "#ff4fb0" : "#ffb457")], 14, 14);
    // The shoe: a sole, a body and a round nose, and laces.
    const shoe = (h: number, tall: number, k: number, c: string, t0 = 0) => weave(soft, 24, 8, (u, v) => { const a = u * Math.PI * 2, b = (0.5 - v) * Math.PI, q = (x: number, n: number) => Math.sign(x) * Math.abs(x) ** n; return at(e * W + q(Math.cos(b), 0.35) * Math.sin(a) * 5.6 * k * (1 - 0.12 * Math.cos(a)), h + q(Math.sin(b), 0.5) * tall, -4 + t0 - q(Math.cos(b), 0.35) * Math.cos(a) * 11 * k); }, () => [rgb(c)]);
    shoe(1.2, 1.3, 1.06, "#fff3e4"); shoe(3.6, 2.6, 0.98, e > 0 ? "#ff5a3c" : "#ff5a3c"); shoe(5.4, 3, 0.56, "#ff5a3c", 5); for (let i = 0; i < 4; i++) orb(soft, ...at(e * W, 6.2 + i * 0.55, -7 + i * 1.9), 0.6, 0.6, 0.6, white, 0.1, 8);
    claim(y, ...((p: V3): [number, number] => [p[0], p[2]])(at(e * W, 0, -3)), 12);
  }
  orb(soft, ...at(0, 56, 0), 11, 9, 11, jeans, 0, 18);
  // Everything above the belt sways.
  const l = new Light(); l.add(-30, 10, 20, "#ffc0e4", 1, 120); l.add(-20, -30, -20, "#8f7fff", 0.9, 90); const b = new Bag(), coat = rgb("#ff8a2c"), rib = rgb("#e0561c");
  limb(b, (t) => [0, -4 + t * 38, 0], (t) => (t < 0.06 ? 11.4 : 12.6 + Math.sin(t * 3.3) * 2.2 - Math.max(0, t - 0.6) * 16), (t) => [t < 0.1 ? rib : coat], 18, 20);
  for (const e of [-1, 1]) { limb(b, curve([0, 25, e * 10], [-3, 27, e * 19], [-5, 38, e * 26], [-6, 52, e * 23]), (t) => 5.2 - t * 1.4, (t) => [t > 0.9 ? rib : coat], 16, 12); orb(b, -6.5, 56, e * 22.5, 4.6, 4.8, 4.2, rgb("#fff0d8"), 0.1, 12); }
  orb(b, 0, 45, 0, 13, 13, 13, coat, 0, 24); orb(b, -5, 45, 0, 9.6, 8.4, 10, rgb("#0d0a18"), 0, 20); for (const e of [-1, 1]) orb(b, -14, 45.5, e * 3.6, 0.9, 2.8, 1.5, rgb("#ffffff"), 1.6, 10);
  limb(b, (t) => [1.5 + t * 3, 56 + t * 15, 0], (t) => 7 * (1 - t) + 0.1, (t) => [rgb(Math.floor(t * 6) % 2 ? "#ff4fb0" : "#ffe08a"), 0.25], 12, 16); orb(b, 4.5, 71, 0, 2, 2, 2, rgb("#5cf0c0"), 0.8, 8);
  const top = show(y, b, cloth, l); const [x, h, z] = at(0, 57, 0); top.position.set(x, h, z); y.moving.push((t) => { const a = t * 1.9; top.rotation.set(Math.sin(a) * 0.07, -o.turn, Math.sin(a * 2) * 0.025, "YXZ"); top.position.y = h + Math.abs(Math.sin(a)) * 1.4 - 0.7; });
}

/** A record that turns inside the first corner, on its player. */
export function record(y: Yard, floor: number): void {
  const { x, z, r, y: h } = DISC, b = new Bag(), black = rgb("#141020"), box = rgb("#6a3f9a"); claim(y, x, z, r + 3);
  weave(b, 64, 1, (u, v) => { const a = u * Math.PI * 2; return [x + Math.cos(a) * (v ? 10 : r), h, z + Math.sin(a) * (v ? 10 : r)]; }, () => [black], (u, v) => [v ? 10 : r, u]);
  weave(b, 64, 3, (u, v) => { const a = u * Math.PI * 2, k = [r, r, r + 1.6, r + 1.9][Math.round(v * 3)]; return [x + Math.cos(a) * k, [h, h - 1, h - 1.2, floor][Math.round(v * 3)], z + Math.sin(a) * k]; }, (_, v) => [v > 0.5 ? box : black], (u, v) => [100 + v, u]);
  show(y, b, surface("record", `float r = vOn.x; if (r < 50.) { vec2 d = vAt.xz - vec2(${f(x)}, ${f(z)}); r = length(d); vec3 V = normalize(vAt - cameraPosition); float fade = 1. - smoothstep(.1, .5, fwidth(r)), g = sin(r * 26.) * fade, song = smoothstep(.22, .05, abs(mod(r, 5.7) - 2.8)); vec2 w = normalize(d), v = normalize(V.xz); float a = abs(dot(w, vec2(-v.y, v.x))), fan = exp(-pow((a - .22) / .13, 2.)) + .6 * exp(-pow((a - .8) / .07, 2.));
      diffuseColor.rgb = vec3(.02, .016, .034) * (1. + .5 * g); glow_ = (vec3(.34, .2, .46) + .24 * cos(6.283 * (a * 2.2 + r * .03 + vec3(0., .33, .67)))) * fan * (.7 + .3 * g) * (1. - .75 * song) * .62; }
    else { float band = vAt.y; diffuseColor.rgb *= .5 + .5 * smoothstep(0., 6., band); float bulbs = smoothstep(.34, .2, length(vec2((fract(vOn.y * 40.) - .5) * 5., band - 3.6) * .7)); glow_ = lampC(hs(vec2(floor(vOn.y * 40.), 2.))) * bulbs * 1.8; }`, { rough: 0.4 }));
  const c = document.createElement("canvas"); c.width = c.height = 512; const g = c.getContext("2d")!; g.fillStyle = "#ff7a2c"; g.fillRect(0, 0, 512, 512); g.fillStyle = "#ffd08a"; g.beginPath(); g.arc(256, 256, 236, 0, 7); g.arc(256, 256, 222, 0, 7, true); g.fill(); g.fillStyle = "#c2185b"; g.beginPath(); g.arc(256, 256, 222, 0, Math.PI); g.fill(); g.textAlign = "center"; g.fillStyle = "#3a0f3a"; g.font = "900 62px Arial, sans-serif"; g.fillText("LOUD", 256, 130); g.font = "900 40px Arial, sans-serif"; g.fillText("AND LOUDER", 256, 182); g.fillStyle = "#ffe9c8"; g.font = "900 44px Arial, sans-serif"; g.fillText("LEFT SOCK", 256, 360); g.fillText("RECORDS", 256, 408); g.fillStyle = "#140f20"; g.beginPath(); g.arc(256, 256, 16, 0, 7); g.fill();
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4; const geo = new THREE.CircleGeometry(10.4, 40), mat = new THREE.MeshBasicMaterial({ map, color: new THREE.Color(0.8, 0.75, 0.8) }), label = new THREE.Mesh(geo, mat); geo.rotateX(-Math.PI / 2); label.position.set(x, h + 0.06, z); y.extra.push(label); label.userData.free = () => { geo.dispose(); mat.dispose(); map.dispose(); }; y.moving.push((t) => { label.rotation.y = -t * 0.9; });
  const { kit: k } = y, px = x + 27, pz = z + 27, silver = { color: "#d8dcf0" }; k.put(px, floor, pz); k.round(0, 0, 0, [[5, 0], [5, h + 1.2], [3.4, h + 2.4], [0, h + 2.4]], 16, { color: "#4a2f78" }); k.ball(0, h + 4.4, 0, 2.2, silver, 1, 1); k.beam([0, h + 4.4, 0], [-22, h + 4, -7], 1, silver); k.beam([-22, h + 4, -7], [-27, h + 1.6, -13], 1, silver); k.box(-27.5, h + 0.3, -13.5, 3, 1.6, 2.4, { color: "#ff4fb0", glow: 0.4 }); claim(y, px, pz, 7);
}

/** A paper cup that fell over, with the road through it. Its punch is all over the floor. */
export function cup(y: Yard, floor: number): void {
  const m = (CUP.from + CUP.to) / 2, o = y.at(m, 0), C = Math.cos(o.turn), S = Math.sin(o.turn), X = (CUP.to - CUP.from) / 2, b = new Bag(), red = rgb("#e0223c"), white = rgb("#ffe4dc"), mid = 5, R = (u: number) => 20 - 3.2 * u, low = -0.36;
  const at = (u: number, a: number, r: number): V3 => { const l = Math.cos(a) * r, h = Math.sin(a) * r, t = (u * 2 - 1) * X; return [o.x - S * l + C * t, floor + mid + h, o.z + C * l + S * t]; }, arc = (v: number) => low + v * (Math.PI - 2 * low);
  weave(b, 24, 40, (u, v) => at(u, arc(v), R(u)), () => [white, 0.12], (u, v) => [u * X * 2, arc(v)]); weave(b, 24, 40, (u, v) => at(u, arc(v), R(u) + 0.7), () => [red], (u, v) => [u * X * 2, arc(v)]);
  weave(b, 10, 40, (u, v) => { const a = u * Math.PI * 2; return at(-Math.cos(a) * 0.028, arc(v), R(0) + 0.6 + Math.sin(a) * 1.25); }, () => [white, 0.25], () => [-9, 0]); weave(b, 1, 40, (u, v) => at(1, arc(v), R(1) + u * 0.7), () => [white, 0.2], () => [-9, 0]);
  show(y, b, surface("cup", `float u = vOn.x; vec3 V = normalize(vAt - cameraPosition), N = normalize(vUp); if (diffuseColor.g < .3) { float rib = abs(fract(u / 7.) - .5); diffuseColor.rgb *= .8 + .35 * smoothstep(.0, .1, abs(rib - .42)); vec3 R_ = reflect(V, dot(N, V) > 0. ? -N : N); glow_ = min(partyAt(vAt, R_, .8), vec3(.6)) * .35 + vec3(.5, .02, .06) * .25 * pow(1. - abs(dot(N, V)), 2.); }
    else if (u > -1.) { // Light that comes through the punch dances on the inside.
      vec2 q = vec2(u, vOn.y * 17.); vec2 w = vec2(texture2D(noise, q * .021 + time * .008).r, texture2D(noise, q * .023 - time * .007).g) - .5; float net = abs(texture2D(noise, q * .03 + w * .3).r - .5); net = smoothstep(.07, .0, net); float rib = abs(fract(u / 7.) - .5), low_ = smoothstep(9., 0., vAt.y); vec3 warm = mix(vec3(.3, .05, .22), vec3(.85, .16, .1), low_); diffuseColor.rgb *= mix(vec3(.8, .55, .72), vec3(1., .5, .45), low_) * (.86 + .14 * smoothstep(.0, .1, abs(rib - .42))); glow_ = warm * (.24 + .4 * net * (.4 + .6 * low_)); }`, { rough: 0.35 }));
  for (const t of [-0.6, 0, 0.6]) y.light.add(...at(0.5 + t / 2, Math.PI / 2, 4), t ? "#ff6a4a" : "#ff8ad0", 1.1, 30);
  for (const t of [-1, -0.5, 0, 0.5, 1]) for (const e of [-1, 0, 1]) claim(y, o.x + C * t * X - S * e * 14, o.z + S * t * X + C * e * 14, 9);
}

/** A tent of blankets below the coffee table. `half` is how wide the table is at each z. */
export function tent(y: Yard, x: number, z0: number, z1: number, high: number, half: (z: number) => number): void {
  const b = new Bag(), c = rgb("#ffffff"); weave(b, 44, 26, (u, v) => { const z = z0 + (z1 - z0) * u, w = Math.max(0.1, half(z)) * (v * 2 - 1), a = x + w, d = (0.555 * a - 0.832 * z) / 11, e = (0.832 * a + 0.555 * z) / 11, puff = Math.sin(d * Math.PI) ** 2 * 0.5 + Math.sin(e * Math.PI) ** 2 * 0.5, rim = Math.max(0, Math.abs(v * 2 - 1) - 0.94) * 16; return [a, high - puff * 1.7 - rim, z]; }, () => [c]);
  show(y, b, surface("tent", `float w = fwidth(vAt.x) + fwidth(vAt.z); vec4 p = quilt(vAt.xz, clamp(w * .05, 0., .4)); float t = 1. - smoothstep(.1, .6, w); vec3 c = p.rgb * (.9 + .2 * texture2D(noise, vAt.xz * .3).r * t); diffuseColor.rgb = c * .5; float lamp = p.w; glow_ = c * (.26 + 1.1 * exp(-lamp * lamp / 14.)) + vec3(2.2, 1.5, .8) * smoothstep(.6, .42, lamp) + vec3(.7, .3, .1) * exp(-lamp * .8);`, { rough: 0.95 }));
}

/** The club of the dust bunnies: a padded ceiling, springs from the floor to the ceiling with light in them, two tubes of neon along the road, and the DJ. */
export function club(y: Yard, box: readonly [number, number, number, number], high: number, floor: number): void {
  const [x0, x1, z0, z1] = box, b = new Bag(), c = rgb("#ffffff"); weave(b, 1, 1, (u, v) => [x0 + (x1 - x0) * u, high - 0.3, z0 + (z1 - z0) * v], () => [c]);
  show(y, b, surface("club", `vec2 q = vAt.xz, t = vec2(q.x + q.y, q.x - q.y) / 9.; vec2 g = abs(fract(t) - .5); float w = fwidth(t.x) + fwidth(t.y), fade = 1. - smoothstep(.15, .9, w), puff = cos(g.x * 3.14) * cos(g.y * 3.14); vec3 a = mix(vec3(.045, .016, .15), vec3(.13, .035, .3), mix(.45, sqrt(max(0., puff)), fade)); a *= 1. - .6 * smoothstep(.06, .0, min(.5 - g.x, .5 - g.y)) * fade; diffuseColor.rgb = a; vec3 pools = clubAt(q); glow_ = pools * (.16 + .5 * mix(.4, puff, fade)) + a * .5; float pin = length(.5 - g) * 9.; vec2 id = floor(t + .5); glow_ += (lampC(hs(id)) + .25) * (smoothstep(.42, .3, pin) * 1.1 + exp(-pin * 1.2) * .3) * fade;`));
  // Unlit things: their light side is painted.
  const lit = new Bag(), tone = (h: string, k: number): RGB => { const v = rgb(h); return [v[0] * k, v[1] * k, v[2] * k]; };
  for (const [side, color] of [[-1, "#ff3aa4"], [1, "#3f7bff"]] as const) { const from = 806, n = 124, line = (t: number): V3 => { const s = from + t * 250, q = y.at(s, side * (2.7 + Math.sin(s * 0.09) * 0.5)); return [q.x, high - 1.1, q.z]; }; limb(lit, line, () => 0.2, () => [tone(color, 2.6)], n, 5); }
  for (let s = 818, i = 0; s < 1056; s += 15, i++) { const side = i % 2 ? 1 : -1, near = nearBend(y, s), q = y.at(s, side * (y.wall(s, side) + (near * side < 0 ? 7 : 4.4))); if (q.x < x0 + 3 || q.x > x1 - 3 || q.z < z0 + 3 || q.z > z1 - 3 || y.free(q.x, q.z) < 2.2) continue; const color = ["#ff4fb0", "#ff9a3c", "#8a5aff", "#4f8cff"][i % 4], T = high - floor - 0.3; claim(y, q.x, q.z, 2.6);
    limb(lit, (t) => { const a = t * Math.PI * 2 * 5; return [q.x + Math.cos(a) * 1.7, floor + t * T, q.z + Math.sin(a) * 1.7]; }, () => 0.3, (t, v) => [tone(color, 0.35 + 0.75 * (0.5 + 0.5 * Math.cos(v * 6.283)) + 0.3 * t)], 70, 5); limb(lit, (t) => [q.x, floor + t * T, q.z], () => 0.22, () => [tone(color, 2.4)], 1, 5); y.light.add(q.x, 5, q.z, color, 1.2, 20); }
  let glow = made.get("lit"); if (!glow) made.set("lit", (glow = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }))); show(y, lit, glow, null);
  // The DJ, who has waited for this since Thursday.
  const s = 962, q = y.at(s, -(y.wall(s, -1) + 9)), look = y.at(900, 0), turn = Math.atan2(look.z - q.z, look.x - q.x), C = Math.cos(turn), S = Math.sin(turn), at = (a: number, h: number, e: number): V3 => [q.x + C * a - S * e, floor + h, q.z + S * a + C * e], fur = new Bag(), body = rgb("#b9a6e0"), dark = rgb("#8a76bc"), pink = rgb("#ff4fb0"); claim(y, q.x, q.z, 9);
  orb(fur, ...at(0, 2.8, 0), 3.4, 3.2, 3.4, body, 0, 18); orb(fur, ...at(0.4, 6.3, 0), 2.5, 2.3, 2.6, body, 0, 18); orb(fur, ...at(2.4, 5.7, 0), 0.9, 0.7, 0.9, rgb("#e8dcff"), 0, 10); for (const e of [-1, 1]) { limb(fur, curve(at(0, 7.8, e * 1), at(-0.2, 9.4, e * 1.5), at(0.1, 10.6, e * 2.2)), (t) => 0.75 * Math.sin(0.5 + t * 2.4) + 0.1, () => [dark], 10, 8); orb(fur, ...at(2.5, 6.8, e * 0.95), 0.42, 0.62, 0.42, rgb("#fff6c0"), 0.9, 10); orb(fur, ...at(2.86, 6.75, e * 0.9), 0.14, 0.34, 0.22, rgb("#17131f"), 0, 8); orb(fur, ...at(0.3, 6.4, e * 2.7), 0.9, 1.1, 0.9, pink, 0.4, 12); orb(fur, ...at(3.4, 4.1, e * 1.7), 0.9, 0.8, 0.9, dark, 0, 10); }
  limb(fur, curve(at(0.3, 6.6, -2.8), at(0.2, 8.6, -1.6), at(0.2, 9, 0), at(0.2, 8.6, 1.6), at(0.3, 6.6, 2.8)), () => 0.28, () => [pink, 0.4], 14, 6);
  show(y, fur, surface("fur", "float n = texture2D(noise, vOn * vec2(3., 1.4)).r, m = texture2D(noise, vOn * vec2(9., 4.)).b; diffuseColor.rgb *= .7 + .4 * n + .3 * m; float rim = pow(1. - abs(dot(normalize(vUp), normalize(vAt - cameraPosition))), 2.); glow_ = diffuseColor.rgb * .22 + vec3(.6, .2, .75) * rim * .55;", { rough: 1 }));
  const { kit: k } = y; k.put(q.x + C * 5.2, floor, q.z + S * 5.2, turn); k.box(0, 0, 0, 3.2, 3, 11, { color: "#5a2f9a" }); for (const [e, col] of [[-3, "#ffb457"], [3, "#ff4fb0"]] as const) { k.round(0, 3, e, [[1.9, 0], [1.9, 0.3], [0.7, 0.32], [0, 0.32]], 18, (j) => ({ color: j > 1 ? col : "#17131f", glow: j > 1 ? 0.8 : 0.1 })); k.quad([1.65, 0.7, e + 1.8], [1.65, 0.7, e - 1.8], [1.65, 2.4, e - 1.8], [1.65, 2.4, e + 1.8], { color: col, glow: 1.5 }); } y.light.add(...at(6, 7, 0), "#ffc0ff", 1.4, 16);
}
const nearBend = (y: Yard, s: number): number => { let b = 0; for (let d = -10; d <= 20; d += 5) { const a = spot(y.main, s + d).a - spot(y.main, s + d - 4).a, v = Math.atan2(Math.sin(a), Math.cos(a)); if (Math.abs(v) > Math.abs(b)) b = v; } return Math.abs(b) > 0.03 ? -Math.sign(b) : 0; };
