import * as THREE from "three";
import { solid } from "../../../../core/client/device.ts";
import { clock, noiseUniform, patch, WORLD, WORLD_AT } from "../../../../core/client/shade.ts";
import { spot } from "../../track.ts";
import type { Kit, V3 } from "./kit.ts";
import { paper, type Cell } from "./paper.ts";
import type { Yard } from "./parts.ts";

// The supermarket at night, for graphics on Max only: a floor and a road that mirror the lamps and the shelves, with another material in every department,
// windows with the car park behind them, half a melon and a doughnut that you drive through, and a freezer of real ice. Nearly all of it is paint in shaders.

const f = (v: number) => v.toFixed(2), v3 = (v: readonly number[]) => `vec3(${v.map(f).join(", ")})`;
/** The inside of the shop, and the rows of lamps on its ceiling. */
export const HALL = { x0: -400, x1: 452, z0: -302, z1: 66, top: 74 };
export const LAMPS = { x: -370, z: -276, dx: 56, dz: 46, high: 69 };
/** A ring that stands across the road: its middle, which way the road goes through it, and its radius from the hole to the outside. */
export interface Ring { at: V3; turn: number; inner: number; outer: number }

/** What a smooth floor shows from `p` in the direction `r`, worked out from a few large shapes. `soft` 0..1 blurs their edges. */
const MIRROR = (melon: Ring, nut: Ring) => {
  const ring = (o: Ring, color: string) => `{ vec3 w = vec3(${f(Math.cos(o.turn))}, 0., ${f(Math.sin(o.turn))}), o = ${v3(o.at)} - p; float b = dot(r, w), t = dot(o, w) / (abs(b) < .001 ? .001 : b); vec3 h = r * t - o; float d = length(vec2(dot(h, vec3(-w.z, 0., w.x)), h.y)), e = 2.4 + soft * 5.; if (t > 0.) c = mix(c, ${color}, smoothstep(${f(o.outer)} + e, ${f(o.outer)} - e, d) * smoothstep(${f(o.inner)} - e, ${f(o.inner)} + e, d)); }`;
  return `
float hs(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
vec3 tintAt(float n) { return n < .3 ? vec3(.5, .16, .05) : n < .5 ? vec3(.42, .05, .08) : n < .7 ? vec3(.24, .08, .4) : n < .85 ? vec3(.46, .3, .1) : vec3(.07, .16, .4); }
vec3 lampsAt(vec3 p, vec3 r, float soft) {
  float t = (${f(LAMPS.high)} - p.y) / max(r.y, .004); vec2 h = p.xz + r.xz * t, q = vec2(mod(h.x - ${f(LAMPS.x)} + ${f(LAMPS.dx / 2)}, ${f(LAMPS.dx)}) - ${f(LAMPS.dx / 2)}, mod(h.y - ${f(LAMPS.z)} + ${f(LAMPS.dz / 2)}, ${f(LAMPS.dz)}) - ${f(LAMPS.dz / 2)});
  float wide = 2.4 + soft * 5. + t * .012, bar = smoothstep(20. + wide, 17. - wide, abs(q.x)) * exp(-q.y * q.y / (wide * wide)), halo = exp(-dot(q * vec2(.05, .09), q * vec2(.05, .09))), warm = step(.5, fract((h.y - ${f(LAMPS.z)} + ${f(LAMPS.dz / 2)}) / ${f(LAMPS.dz * 2)})), in_ = step(${f(HALL.x0)}, h.x) * step(h.x, ${f(HALL.x1)}) * step(${f(HALL.z0)}, h.y) * step(h.y, ${f(HALL.z1)});
  return (vec3(.012, .016, .05) + mix(vec3(.5, .72, 1.), vec3(1., .66, .34), warm) * (bar * 1.15 * 3. / (1.5 + wide * .5) + halo * .2)) * in_;
}
vec3 shopAt(vec3 p, vec3 r, float soft) {
  float zl = ${f(HALL.z0)}, zh = ${f(HALL.z1)}; bool aisle = p.x < 236. && p.x > -92. && p.z < -184.; if (aisle) { zl = p.z < -223. ? -264. : -213.; zh = p.z < -223. ? -233. : -187.; }
  float tx = ((r.x > 0. ? ${f(HALL.x1)} : ${f(HALL.x0)}) - p.x) / (abs(r.x) < .001 ? .001 : r.x), tz = ((r.z > 0. ? zh : zl) - p.z) / (abs(r.z) < .001 ? .001 : r.z), t = min(tx, tz); vec3 h = p + r * t, c;
  if (h.y > ${f(LAMPS.high)}) c = lampsAt(p, r, soft);
  else {
    c = mix(vec3(.03, .05, .13), vec3(.012, .018, .06), smoothstep(5., 60., h.y));
    if (aisle && tz < tx && h.x < 240. && h.x > -92.) {
      // The shelves: rows of packs in many colours, with a line of light below every board.
      float up = (h.y - 9.3) / 7.4, row = floor(up), a = fract(up), cell = h.x / 3.6, blur = clamp((distance(p, cameraPosition) + t - 14.) * .009 + soft * .5, 0., 1.), u = floor(cell - .5), go = smoothstep(.15, .85, cell - .5 - u); vec3 pack = mix(tintAt(hs(vec2(u, row))), tintAt(hs(vec2(u + 1., row))), go);
      c = mix(pack, mix(vec3(.3, .15, .1), vec3(.24, .1, .24), step(-223., p.z)), .25 + .75 * blur) * smoothstep(.98, .8, a) * (.45 + .55 * a) + vec3(1., .72, .45) * smoothstep(.78, .92, a) * .55; c *= smoothstep(-.1, .1, up) * smoothstep(5.2, 4.9, up);
    } else if (tx < tz && r.x > 0.) {
      // The big window at the end of the hall, with the moon in it.
      float in_ = smoothstep(-154., -146., h.z) * smoothstep(58., 50., h.z) * smoothstep(5., 11., h.y); vec2 a = h.zy + r.zy / max(r.x, .08) * 600.; c = mix(c, vec3(.07, .1, .34) + vec3(.34, .13, .2) * smoothstep(40., 0., h.y) + vec3(1.5, 1.3, .9) * smoothstep(60., 26., length(a - vec2(60., 122.))), in_ * (1. - .5 * smoothstep(2.6, 1.2, abs(mod(h.z + 150., 25.) - 12.5))));
    } else if (tx < tz) c += vec3(1., .36, .08) * .8 * exp(-pow((h.y - 17.) / 8., 2.)) * smoothstep(-150., -120., h.z);
    else if (r.z > 0. && !aisle) c = mix(c, vec3(.06, .09, .3) + vec3(.3, .12, .16) * smoothstep(30., 5., h.y), smoothstep(5., 9., h.y) * smoothstep(54., 48., h.y) * .8);
  }
  ${ring(melon, "vec3(.62, .12, .13)")}
  ${ring(nut, "vec3(.7, .2, .34)")}
  return c;
}`; };

// ---------------------------------------------------------------- the road

/** Where each department begins, in metres along the lap. */
export interface Parts { wood: number; tiles: number; toys: number; ice: number; wet: number; waffle: number; belt: number; end: number; length: number }

/** Repaints the road. The shared road has one material, so this looks for it once everything stands there. */
export function shopRoad(y: Yard, parts: Parts, melon: Ring, nut: Ring): THREE.Object3D {
  const mark = new THREE.Object3D(); let done = false; mark.matrixAutoUpdate = false;
  y.moving.push(() => {
    if (done || !mark.parent) return; done = true;
    mark.parent.traverse((o) => { const m = (o as THREE.Mesh).material as THREE.Material | undefined; if (m && !Array.isArray(m) && (m.userData.patches as string[] | undefined)?.some((p) => p.startsWith("road0"))) patch(m, { key: "shoproad", uniforms: { time: clock }, head: `${WORLD}${MIRROR(melon, nut)}\nuniform float time; float wet_ = 0., soft_ = 0.; vec3 bend_ = vec3(0.), add_ = vec3(0.);`, vertex: WORLD_AT, rough: SURFACE(parts), end: SHINE }); });
  });
  return mark;
}
const SURFACE = (o: Parts) => `
  float s = vRoad.x < 0. ? vRoad.x + ${f(o.length)} : vRoad.x, l = vRoad.y, half_ = vRoad.z, kind = vRoad.w, side_ = abs(l), e = fwidth(vRoad.x) + fwidth(l) + .002, far = 1. - smoothstep(.1, .8, e); vec2 q = vec2(vRoad.x, l); vec3 c = diffuseColor.rgb;
  bool cut = kind > 2.5;
  if (kind < .5 || cut) {
    // Which department this is. Shortcuts count their own metres, so there the place decides.
    float D = 0.; if (cut) D = vAt.z < -150. ? 7. : vAt.x > -232. && vAt.x < -104. ? 6. : vAt.x < -230. ? 5. : 0.;
    else D = s < ${f(o.wood)} || s > ${f(o.end)} ? 0. : s < ${f(o.tiles)} ? 1. : s < ${f(o.toys)} ? 2. : s < ${f(o.ice)} ? 3. : s < ${f(o.wet)} ? 4. : s < ${f(o.waffle)} ? 8. : s < ${f(o.belt)} ? 5. : 6.;
    // The rubber on the old surface stays: the new one goes dark with it.
    float old = clamp(dot(c, vec3(.3, .6, .1)) / .125, .5, 1.3), lane = smoothstep(.3, .05, abs(side_ / half_ - .4)); vec4 big = nz(q * .017 + .3), mid = nz(q * .07), fine = nz(q * .31); vec3 k = c;
    if (D < .5 || D == 2. || D == 8.) {
      // Large polished tiles, in two dark tones, with a small brass one where four of them meet.
      float w = D == 8. ? 1.7 : 2.6; vec2 t = (D == 2. ? vec2(q.x + q.y, q.x - q.y) * .7071 : q + vec2(0., w * .5)) / w, id = floor(t), g = min(fract(t), 1. - fract(t)); float tone = hs(id), odd = mod(id.x + id.y, 2.), seam = smoothstep(.012 + e / w * .7, .004, min(g.x, g.y)) * far;
      vec3 a = D < .5 ? vec3(.055, .055, .19) : D == 2. ? vec3(.022, .07, .19) : vec3(.05, .16, .24), b = D < .5 ? vec3(.095, .045, .175) : D == 2. ? vec3(.035, .11, .26) : vec3(.085, .235, .32);
      k = mix(mix(a, b, .5), mix(a, b, odd) * (.88 + .24 * tone), far) * (.8 + .4 * big.g); k *= 1. - .5 * seam;
      if (D != 8.) { float gem = smoothstep(.115 + e / w, .1, g.x + g.y) * far; k = mix(k, vec3(.3, .19, .1), gem * .5); }
      bend_ = vec3(hs(id + 2.) - .5, 0., hs(id + 8.) - .5) * .012 * far; wet_ = 1.;
      if (D == 8.) { // Just mopped: water lies in long pools that move, with a little foam at their edges.
        float pool = smoothstep(.47, .56, big.r * .65 + mid.g * .35), rim = smoothstep(.44, .475, big.r * .65 + mid.g * .35) * smoothstep(.52, .485, big.r * .65 + mid.g * .35); vec2 run = nz(q * .11 + time * vec2(.02, .013)).rg - .5; bend_ += vec3(run.x, 0., run.y) * .07 * pool; k *= 1. - .25 * pool; k += vec3(.5, .62, .68) * rim * .22 * (.6 + .8 * fine.b) * far; soft_ = .2; }
    } else if (D == 1.) {
      // Boards of warm wood along the road, varnished.
      float row = floor((l + 40.) / .95), at = s / 7. + hs(vec2(row, 1.)), id = floor(at), g = min(fract((l + 40.) / .95), 1. - fract((l + 40.) / .95)) * .95, u = min(fract(at), 1. - fract(at)) * 7., tone = hs(vec2(row, id)); float grain = nz(vec2(s * .05 + tone * 7., l * .9 + tone * 3.)).r;
      k = mix(vec3(.3, .115, .035), mix(vec3(.2, .068, .022), vec3(.42, .18, .055), tone * .6 + grain * .4), .25 + .75 * far); k *= .86 + .28 * big.g; k *= 1. - .55 * smoothstep(.035 + e * .4, .01, min(g, u)) * far; wet_ = .62; soft_ = .5; bend_ = vec3(0., 0., tone - .5) * .02 * far;
    } else if (D == 3.) {
      // Terrazzo: small chips in many colours in a plum floor, with thin brass strips.
      float chip = 0.; vec3 col = vec3(0.); for (int i = 0; i < 3; i++) { vec2 t = mat2(.8, .6, -.6, .8) * q * (1.5 + float(i) * .7) + float(i) * 7.3, id = floor(t), g = fract(t) - .5 - (vec2(hs(id), hs(id + 3.)) - .5) * .55; float a = hs(id + 5.) * 6.28, r = .1 + .14 * hs(id + 9.); g = mat2(cos(a), sin(a), -sin(a), cos(a)) * g; float d = max(abs(g.x) * .8 + abs(g.y) * .6, abs(g.x)); float in_ = smoothstep(r + e, r - e * .3, d) * step(.35, hs(id + 11.)); chip = max(chip, in_); col = mix(col, .5 + .5 * cos(6.283 * (hs(id + 6.) * .5 + vec3(.95, .55, .5))), in_); }
      k = vec3(.19, .058, .175) * (.82 + .36 * big.g); k = mix(k, col * vec3(.5, .33, .5), chip * .4 * (1. - smoothstep(.05, .45, e))); vec2 t = abs(fract(vec2(s / 6.5, l / 6.5 + .5)) - .5) * 6.5; k = mix(k, vec3(.5, .3, .12), smoothstep(.05 + e * .5, .02, min(3.25 - t.x, 3.25 - t.y)) * far * .6); wet_ = .9; soft_ = .15;
    } else if (D == 4.) {
      // Ice: you look into it, down to what fell in before it froze. White scratches on top and frost along the sides.
      vec3 V = normalize(vAt - cameraPosition); float under = nz(q * .045 + V.xz * .06).r; k = mix(vec3(.03, .125, .3), vec3(.1, .3, .48), smoothstep(.3, .72, under)) * (.85 + .3 * mid.g);
      vec2 cell = floor(q / 5.), g = (fract(q / 5.) - .5 - (vec2(hs(cell), hs(cell + 4.)) - .5) * .5) * 5.; float a = hs(cell + 8.) * 6.28; g = mat2(cos(a), sin(a), -sin(a), cos(a)) * g; float fish = min(length(g * vec2(.62, 1.35)) - .62, max(abs(g.y) - (g.x - .7) * .8, abs(g.x - 1.15) - .42)), hue = hs(cell + 6.); k = mix(k, k * .45 + mix(vec3(.42, .14, .04), vec3(.4, .06, .2), step(.5, hue)) * .55, smoothstep(.25, -.12, fish) * step(.5, hs(cell + 1.)) * far * .45);
      float crack = abs(nz(q * .037 + 3.).g - .5) + abs(mid.r - .5) * .12; k = mix(k, vec3(.55, .78, .92), smoothstep(.016 + e * .04, .004, crack) * .4); float scratch = smoothstep(.66, .78, nz(vec2(s * .03, l * 1.7)).g) * far; k += vec3(.2, .28, .32) * scratch * .14;
      float frost = smoothstep(half_ - 3.4, half_ - .2, side_ + (fine.r - .5) * 2.4 + (mid.g - .5) * 2.); k = mix(k, vec3(.55, .74, .88), frost * .62); wet_ = 1. - .75 * frost; soft_ = .45; bend_ = vec3(mid.r - .5, 0., mid.g - .5) * .05;
    } else if (D == 5.) {
      // A biscuit as long as a street: squares with soft edges, baked darker here and there, with flour along the sides.
      vec2 g = abs(fract(vec2(s / 2.3, l / 2.3)) - .5) * 2.3; float groove = max(g.x, g.y), id = hs(floor(vec2(s / 2.3, l / 2.3))), in_ = smoothstep(.93 - e * .3, 1.12, groove) * far; k = mix(vec3(.37, .165, .048), vec3(.25, .088, .024), smoothstep(.35, .7, big.r * .6 + mid.b * .4)); k *= (.9 + .2 * mix(.5, id, far)) * (.9 + .2 * fine.b); k *= 1. - .5 * in_; k += k * .35 * smoothstep(.7, .86, groove) * smoothstep(1., .88, groove) * far;
      float flour = smoothstep(half_ - 2.6, half_ + .4, side_ + (fine.r - .5) * 2.6 + (mid.r - .5) * 2.4); k = mix(k, vec3(.62, .5, .38), flour * .5); wet_ = .42; soft_ = .85;
    } else if (D == 6.) {
      // The belt of a till: ribs of rubber that run along with you, between two rails.
      float run = fract((vAt.x - time * 5.) / 1.5), rib = smoothstep(.5, .38, abs(run - .5)) * far, part = smoothstep(.12 + e, .04, abs(fract((vAt.x - time * 5.) / 24.) - .5) * 24.); k = mix(vec3(.014, .014, .032), vec3(.1, .095, .16), mix(.6, rib, far)) * (.85 + .3 * mid.g); k *= 1. - .7 * part; old = mix(old, 1., .8); float rail = smoothstep(half_ - 1., half_ - .9, side_); k = mix(k, vec3(.2, .23, .3), rail); wet_ = .5 + .4 * rail; soft_ = .6;
      // The red line that reads what you are.
      float beam = abs(vAt.x + 168. + sin(time * 1.3) * 3.); add_ += vec3(1., .05, .06) * (smoothstep(.16 + e, .03, beam) * .9 + exp(-beam * 1.1) * .16);
    } else {
      // Cardboard, inside the box.
      float wave = sin(l * 14.) * (1. - smoothstep(.05, .2, e)); k = mix(vec3(.34, .18, .075), vec3(.42, .24, .11), big.g) * (.95 + .07 * wave) * (.9 + .2 * fine.r); wet_ = .06; soft_ = 1.;
    }
    k *= old;
    // A brass strip where one floor ends and the next begins.
    if (!cut) { float d = 1e3; ${[o.wood, o.tiles, o.toys, o.ice, o.wet, o.waffle, o.belt, o.end].map((s) => `d = min(d, abs(s - ${f(s)}));`).join(" ")} k = mix(k, vec3(.4, .26, .11), smoothstep(.2 + e * .5, .13, d)); }
    // Lines, by position and not by how light they are: white, and dark blue on the ice.
    if (!cut) { float edge_ = smoothstep(.12 + e * .5, .07, abs(side_ - half_ + .34)), dash = smoothstep(.13 + e * .5, .1, side_) * smoothstep(e, -e, abs(fract(vRoad.x / 9.) - .5) * 9. - 1.6), lum = dot(c, vec3(.3, .6, .1)), start_ = step(0., vRoad.x) * step(vRoad.x, 2.4), grid = step(-92., vRoad.x) * step(vRoad.x, 0.) * smoothstep(.36, .5, lum);
      k = mix(k, D == 4. ? vec3(.02, .06, .24) : max(c, vec3(.6, .63, .7)), max(edge_, dash)); k = mix(k, c, max(start_, grid)); wet_ *= 1. - .7 * start_; }
    diffuseColor.rgb = k; roughnessFactor = mix(roughnessFactor, .5, wet_);
  } else if (kind > 1.5) {
    // Beside the road: the same tiles as the floor, smaller.
    vec2 t = q / 1.3, g = min(fract(t), 1. - fract(t)); diffuseColor.rgb *= (1. - .4 * smoothstep(.03 + e * .5, .01, min(g.x, g.y)) * far) * (.86 + .28 * mix(.5, hs(floor(t)), far)); wet_ = .5; soft_ = .4;
  }`;
const SHINE = `outgoingLight += add_; if (wet_ > .01) { vec3 V = vAt - cameraPosition, N = normalize(vUp); float far = length(V); V /= far; vec3 R = reflect(V, normalize(N + bend_)); R.y = abs(R.y) + .003; float f = pow(clamp(1. - dot(-V, N), 0., 1.), 3.); outgoingLight = outgoingLight * (1. - .35 * f * wet_) + min(shopAt(vAt, R, soft_), vec3(1.25, 1.1, 1.05)) * (.09 + .95 * f) * wet_; }`;

/** The floor of the shop, or water that lies on it: the same mirror. */
export const shopFloor = (melon: Ring, nut: Ring, water = false): THREE.Material => patch(solid({ vertexColors: true, roughness: 0.6 }), { key: water ? "shopwater" : "shopfloor2", uniforms: { time: clock, noise: noiseUniform }, head: `${WORLD}${MIRROR(melon, nut)}\nuniform float time; uniform sampler2D noise;`, vertex: WORLD_AT,
  color: water ? "" : "vec2 q_ = vAt.xz / 5.3, i_ = floor(q_), f_ = abs(fract(q_) - .5); float w_ = fwidth(q_.x) + fwidth(q_.y), near_ = 1. - smoothstep(.12, .5, w_); diffuseColor.rgb *= 1. + (hs(i_) - .5) * .2 * near_; diffuseColor.rgb *= 1. - .4 * smoothstep(.478 - w_, .497, max(f_.x, f_.y)) * near_;",
  end: `vec3 V = normalize(vAt - cameraPosition), N = vec3(0., 1., 0.); ${water ? "vec2 n_ = texture2D(noise, vAt.xz * .05 + time * vec2(.03, .02)).rg - texture2D(noise, vAt.xz * .07 - time * vec2(.02, .034)).gr; float ring_ = length(vAt.xz - vec2(-6., 3.) * 1.); N = normalize(vec3(n_.x * .16, 1., n_.y * .16));" : ""} vec3 R = reflect(V, N); R.y = abs(R.y) + .003; float f = pow(clamp(1. + V.y, 0., 1.), 3.); outgoingLight = outgoingLight * (1. - .35 * f) + min(shopAt(vAt, R, ${water ? ".1" : ".45"}), vec3(1.2)) * (${water ? ".16" : ".08"} + .8 * f);` });

// ---------------------------------------------------------------- the walls

/** Paints the inside of the hall: windows to the car park, ovens in the wall of the bakery, cupboards with cold drinks, and beams on the ceiling. */
export const shopWalls = (): THREE.Material => patch(solid({ vertexColors: true, roughness: 0.8 }), { key: "shopwalls", uniforms: { time: clock }, vertex: WORLD_AT, head: `${WORLD} uniform float time; vec3 shine_ = vec3(0.);
float hs(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
float box2(vec2 p, vec2 b) { vec2 d = abs(p) - b; return max(d.x, d.y); }
// The night outside. \`p\` is on the glass, across and up; \`k\` is how far a look moves across and up for every metre that it goes out; \`moon\` is where that hangs.
vec3 night(vec2 p, vec2 k, vec2 moon) {
  vec2 a = p + k * 600.; vec3 c = mix(vec3(.3, .13, .34), vec3(.018, .03, .16), smoothstep(-20., 190., a.y));
  vec2 g = a / 24., i = floor(g), o = fract(g) - .2 - .6 * vec2(hs(i), hs(i + 9.)); c += vec3(1., 1., 1.2) * smoothstep(.08, .02, length(o)) * step(.6, hs(i + 4.)) * smoothstep(40., 110., a.y);
  float m = length(a - moon); c += vec3(.3, .32, .6) * exp(-m / 70.) * .9; float sea = smoothstep(15., 11., length(a - moon + vec2(14., -10.))) + smoothstep(10., 7., length(a - moon - vec2(14., 6.))) + smoothstep(8., 5., length(a - moon + vec2(2., 20.))); c = mix(c, vec3(1.7, 1.5, 1.05) * (1. - .17 * sea), smoothstep(41., 39., m));
  // Houses, then lamps, then cars, each at their own distance.
  vec2 b = p + k * 330.; float id = floor(b.x / 38.), in_ = fract(b.x / 38.), high = 14. + 34. * hs(vec2(id, 2.)); if (b.y < high) { c = vec3(.03, .025, .1); vec2 w = vec2(in_ * 6., b.y / 7.); if (hs(floor(w) + id * 7.) > .55 && b.y < high - 4.) c = mix(c, vec3(1.1, .62, .2), step(box2(fract(w) - .5, vec2(.24, .28)), 0.)); }
  float land = (p.y + 7.) / max(-k.y, .0001); if (k.y < 0. && land < 330.) { vec2 at = vec2(p.x + k.x * land, land); c = vec3(.03, .035, .085); vec2 l = vec2(mod(at.x, 90.) - 45., mod(at.y, 110.) - 60.); c += vec3(.7, .38, .14) * exp(-dot(l, l) / 700.); c = mix(c, vec3(.4, .42, .5), step(abs(mod(at.x, 17.) - 8.5), .4) * step(abs(mod(at.y, 110.) - 60.), 16.) * .7); }
  for (int n = 1; n >= 0; n--) { float far = 60. + float(n) * 110.; vec2 q = p + k * far; float x = mod(q.x, 90.) - 45., up = q.y + 7.; c = mix(c, vec3(.1, .1, .2), step(abs(x), .7) * step(up, 50.) * step(0., up)); c = mix(c, vec3(1.9, 1.35, .7), step(box2(vec2(x, up - 50.), vec2(5., 1.2)), 0.)); c += vec3(.8, .46, .18) * exp(-length(vec2(x, up - 49.)) / 8.) * .6;
    float cx = q.x + 21., car = floor(cx / 34.), u = mod(cx, 34.) - 17.; if (hs(vec2(car, float(n) + 3.)) > .4) { float body = min(box2(vec2(u, up - 4.6), vec2(11., 2.8)), max(box2(vec2(u, up - 9.4), vec2(8. - (up - 7.) * .7, 2.8)), -9.)), wheel = min(length(vec2(abs(u) - 6.6, up - 2.2)) - 2.4, 9.); vec3 paint = .5 + .5 * cos(6.283 * (hs(vec2(car, 5.)) + vec3(0., .33, .67))); if (body < 0.) { c = paint * paint * .2 + .02 + vec3(.3, .18, .08) * smoothstep(8., 12., up); if (up > 7.6 && up < 11.4 && abs(u) < 7. - (up - 7.) * .7 && abs(u) > .5) c = vec3(.06, .09, .2); if (abs(u) > 9.8 && abs(up - 5.) < .9) c = u > 0. ? vec3(1.6, .1, .08) : vec3(1.6, 1.3, .8); } if (wheel < 0.) c = vec3(.012); } }
  return c;
}`,
  color: `vec3 r = normalize(vAt - cameraPosition), c = vec3(.028, .05, .125); float lamps_ = 0.; bool roof = vUp.y < -.5;
    if (roof) { vec2 h = vAt.xz, b = abs(fract((h - vec2(${f(LAMPS.x)}, ${f(LAMPS.z)})) / vec2(${f(LAMPS.dx)}, ${f(LAMPS.dz)}) + vec2(0., .5)) - .5) * vec2(${f(LAMPS.dx)}, ${f(LAMPS.dz)}); c = vec3(.014, .018, .055) * (1. + .5 * step(.5, fract(h.x / 5.))); c = mix(c, vec3(.05, .06, .14), step(min(b.x, b.y), 1.1)); float w = step(.5, fract((h.y - ${f(LAMPS.z)}) / ${f(LAMPS.dz * 2)} + .25)); vec2 o = vec2(max(b.x - 18., 0.), b.y - ${f(LAMPS.dz / 2)}); shine_ = mix(vec3(.12, .2, .34), vec3(.34, .19, .08), w) * exp(-dot(o, o) / 34.) * .42; }
    else { bool endX = abs(vUp.x) > .5; float x = endX ? vAt.z : vAt.x, y = vAt.y; vec2 k = endX ? r.zy / max(abs(r.x), .06) : r.xy / max(abs(r.z), .06);
      c *= 1. + .16 * step(.5, fract(x / 9.)); c = mix(c, vec3(.3, .035, .06), step(y, 3.)); c = mix(c, vec3(.42, .2, .05), smoothstep(1.4, .9, abs(y - 63.))); shine_ = vec3(.05, .09, .2) * exp(-y / 14.);
      bool wide = endX && vUp.x < 0. && x > -152. && x < 54.; bool side = !endX && vUp.z < 0.;
      if (wide || side) { float pane = wide ? 25. : 21., u = mod(x + 152., pane) - pane * .5, top = wide ? 60. : 50., bar = min(min(pane * .5 - abs(u), wide ? 99. : abs(mod(x + 152., 84.) - 1.) - 1.), min(abs(y - 30.), min(y - 6., top - y))); if (y > 6. && y < top) { vec3 o = night(vec2(x, y), k, wide ? vec2(60., 122.) : vec2(-900., 150.)); o *= .92 + .14 * smoothstep(.3, .0, abs(fract((x + y * .6) / 46.) - .5) - .1); c = vec3(0.); shine_ = mix(vec3(.05, .055, .12), o, smoothstep(.55, .8, bar)); } else c = mix(c, vec3(.3, .34, .46), step(5., y) * step(y, top + 1.)); }
      else if (endX && vUp.x > 0. && x > -150.) { // Ovens, with bread in them.
        float u = mod(x + 150., 24.) - 12.; c = mix(vec3(.2, .06, .05), vec3(.3, .1, .06), step(.5, fract(y / 5. + step(.5, fract(x / 12.)) * .5))) * .55; vec2 d = vec2(u, y - 15.); float arch = d.y > 0. ? length(d) - 8.5 : max(abs(d.x) - 8.5, -8. - d.y); vec2 in_ = d + k * 5.; vec3 fire = mix(vec3(1.5, .5, .08), vec3(.8, .16, .02), smoothstep(-6., 8., in_.y)); fire *= .85 + .15 * sin(time * 3. + x); float loaf = length(vec2(mod(in_.x + 3.6, 7.2) - 3.6, (in_.y + 5.) * 1.25)) - 3.1; fire = mix(fire, vec3(.42, .16, .04) * (1. + .6 * smoothstep(-6., -2., in_.y)), step(loaf, 0.) * step(-6.6, in_.y)); if (arch < 0.) { c = vec3(0.); shine_ = fire; } else { c = mix(c, vec3(.5, .3, .18), step(arch, 1.6)); shine_ += vec3(.5, .16, .03) * exp(-arch / 7.); } }
      else { // Cupboards with cold drinks.
        float u = mod(x, 16.) - 8., row = floor((y - 5.) / 8.), a = fract((y - 5.) / 8.), b = floor(x / 2.), v = fract(x / 2.) - .5; if (y > 5. && y < 37.) { vec3 col = .5 + .5 * cos(6.283 * (hs(vec2(floor(b / 3.), row)) + vec3(0., .33, .67))); float bottle = step(abs(v), a < .55 ? .4 : .4 - (a - .55) * 1.2) * step(a, .82); c = vec3(0.); shine_ = mix(vec3(.12, .26, .42) * (.5 + .7 * a), col * col * .8 + .04, bottle); shine_ = mix(shine_, vec3(.05, .07, .14), step(7.4, abs(u))); shine_ += vec3(.4, .6, .8) * smoothstep(.93, .97, a); } }
    } diffuseColor.rgb = c;`, light: "totalEmissiveRadiance += shine_;" });

// ---------------------------------------------------------------- shapes

/** A surface of `n` by `m` pieces, smooth, and lit from the side that you see it. */
function sheet(bag: { at: number[]; more: number[]; index: number[] }, n: number, m: number, point: (i: number, j: number) => { p: V3; more?: readonly number[] }): void {
  const first = bag.at.length / 3; for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) { const q = point(i / n, j / m); bag.at.push(...q.p); if (q.more) bag.more.push(...q.more); if (i && j) { const a = first + i * (m + 1) + j, b = a - m - 1; bag.index.push(b - 1, a - 1, a, b - 1, a, b); } }
}
function meshOf(bag: { at: number[]; more: number[]; index: number[] }, mat: THREE.Material, size = 0): THREE.Mesh {
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(bag.at, 3)); if (size) g.setAttribute("more", new THREE.Float32BufferAttribute(bag.more, size)); g.setIndex(bag.index); g.computeVertexNormals(); g.computeBoundingSphere();
  const mesh = new THREE.Mesh(g, mat); mesh.castShadow = false; mesh.receiveShadow = false; return mesh;
}
/** Half a melon, thicker than a house, with the road through its heart. The cut side looks at you. */
export function melon(y: Yard, o: Ring, long: number): void {
  const bag = { at: [] as number[], more: [] as number[], index: [] as number[] }, R = o.outer, N = 48, X = long / 2, drop = -o.at[1] - 1.2, low = Math.asin(drop / R);
  const hole = (a: number, u: number): V3 => { const c = Math.cos(a), s = Math.sin(a), k = 2 / 2.7; return [u, drop + (17.2 - drop - o.at[1]) * Math.abs(s) ** k, Math.sign(c) * Math.abs(c) ** k * 15.6]; }, skin = (a: number, u: number): V3 => { const b = low + (a / Math.PI) * (Math.PI - 2 * low), r = R * Math.sqrt(1 - 0.32 * ((u + X) / long) ** 2); return [u, Math.sin(b) * r, Math.cos(b) * r]; };
  for (const u of [-X, X]) sheet(bag, N, 5, (i, j) => { const a = i * Math.PI, p = hole(a, u), q = skin(a, u); return { p: [u + (u < 0 ? -1 : 1) * Math.sin(Math.min(1, j * 1.02) * Math.PI) * 0.7, p[1] + (q[1] - p[1]) * j, p[2] + (q[2] - p[2]) * j] }; });
  sheet(bag, N, 5, (i, j) => ({ p: hole(i * Math.PI, -X + j * long) })); sheet(bag, N, 6, (i, j) => ({ p: skin(i * Math.PI, -X + j * long) }));
  const mat = patch(new THREE.MeshStandardMaterial({ roughness: 0.42, side: THREE.DoubleSide }), { key: "melon", uniforms: { noise: noiseUniform }, head: "varying vec3 vL; uniform sampler2D noise; float skin_ = 0.; vec3 juice_ = vec3(0.); float hs(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }", move: "vL = position;",
    color: `float r_ = length(vL.yz), R_ = ${f(R)} * sqrt(1. - .32 * pow((vL.x + ${f(X)}) / ${f(long)}, 2.)), a = atan(vL.y, vL.z), d = (R_ - r_) + (texture2D(noise, vec2(a * .9, vL.x * .03)).r - .5) * .5; vec4 n = texture2D(noise, vL.zy * .021 + vL.x * .013), n2 = texture2D(noise, vL.zy * .13 + vL.x * .07);
      // Flesh, then white, then the green skin with its stripes.
      vec3 flesh = mix(vec3(.7, .035, .085), vec3(.94, .14, .17), n.r * .7 + n2.g * .35); flesh = mix(flesh, vec3(1., .42, .34), smoothstep(5.5, 1.9, d) * .7); vec3 c = mix(vec3(.82, .95, .62), flesh, smoothstep(1.5, 2.3, d)); c = mix(vec3(.2, .5, .1), c, smoothstep(.55, .95, d)); skin_ = smoothstep(.25, .1, d);
      float zig = sin(a * 17. + sin(vL.x * .8) * .5 + (n2.r - .5) * 3.); c = mix(c, mix(vec3(.015, .1, .035), vec3(.12, .38, .07), smoothstep(-.1, .45, zig)), skin_);
      // Seeds, in rings on the cut and in rows inside: drops that point at the middle.
      bool face = abs(abs(vL.x) - ${f(X)}) < .06 || abs(vL.x) > ${f(X)}; vec2 g = face ? vec2(a * 9.6, r_ / 3.9) : vec2(a * 6.4, vL.x / 3.7), i = floor(g); g.x += mod(i.y, 2.) * .5; i = floor(g); vec2 q = (fract(g) - .5 - (vec2(hs(i), hs(i + 3.)) - .5) * .36) * vec2(2.7, 3.9); float drop = length(vec2(q.x * (1.5 + .55 * clamp(-q.y, -1., 1.)), q.y * .85)) - .78, on = step(.22, hs(i + 7.)) * smoothstep(3.2, 3.8, d); c = mix(c, c * .55, smoothstep(.35, .0, drop) * on); c = mix(c, vec3(.022, .012, .016), smoothstep(.06, -.04, drop) * on); juice_ = flesh * (1. - smoothstep(.06, -.04, drop) * on) * smoothstep(1.5, 4., d); juice_ += vec3(.8) * smoothstep(.2, .08, length(q - vec2(-.16, .28))) * on * .5;
      diffuseColor.rgb = c;`, rough: "roughnessFactor = mix(roughnessFactor, .3, skin_);", light: "float in_ = abs(vL.x) < " + f(X - 0.8) + " ? .62 : .3; totalEmissiveRadiance += juice_ * in_; float edge_ = pow(1. - abs(dot(normal, normalize(vViewPosition))), 3.); totalEmissiveRadiance += vec3(.1, .22, .16) * edge_ * skin_;" });
  const mesh = meshOf(bag, mat); mesh.position.set(...o.at); mesh.rotation.y = -o.turn; y.extra.push(mesh); mesh.userData.free = () => { mesh.geometry.dispose(); mat.dispose(); };
}
/** A doughnut that stands in the road, with icing on the side that you come from. */
export function doughnut(y: Yard, o: Ring): void {
  const bag = { at: [] as number[], more: [] as number[], index: [] as number[] }, R = (o.inner + o.outer) / 2, r = (o.outer - o.inner) / 2;
  const lip = (a: number) => 0.2 * Math.sin(a * 7) + 0.13 * Math.sin(a * 13 + 1);
  sheet(bag, 120, 32, (i, j) => { const a = i * Math.PI * 2, b = j * Math.PI * 2, face = -Math.cos(b), ice = Math.max(0, Math.min(1, (face - lip(a) + 0.08) * 2.5)), q = r + ice * 0.75, c = R + Math.sin(b) * q; return { p: [Math.cos(b) * q * 1.06, Math.sin(a) * c, Math.cos(a) * c], more: [a, b] }; });
  const mat = patch(new THREE.MeshStandardMaterial({ roughness: 0.4, side: THREE.DoubleSide }), { key: "doughnut", uniforms: { noise: noiseUniform }, attributes: "attribute vec2 more;", head: "varying vec2 vQ; uniform sampler2D noise; float ice_ = 0.; vec3 lift_ = vec3(0.); float hs(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }", move: "vQ = more;",
    color: `float a = vQ.x, face = -cos(vQ.y), lip = .2 * sin(a * 7.) + .13 * sin(a * 13. + 1.), n = texture2D(noise, vec2(a * .6, vQ.y * .4)).r; ice_ = smoothstep(-.03, .03, face - lip + .06); vec3 dough = mix(vec3(.5, .2, .055), vec3(.26, .075, .02), smoothstep(.35, .75, n)); dough = mix(dough, vec3(.85, .55, .26), smoothstep(.3, .1, abs(face + .34)) * .75); vec3 c = mix(dough * (1. - .45 * smoothstep(.25, .0, abs(face - lip))), mix(vec3(.93, .16, .36), vec3(1., .3, .5), n), ice_); lift_ = c * mix(.1, .2, ice_);
      vec3 cols[5] = vec3[5](vec3(1., .75, .08), vec3(.98), vec3(.12, .45, 1.), vec3(.45, .2, .9), vec3(1., .42, .05));
      vec2 g = vec2(a * 14.5, vQ.y * 4.4), i = floor(g); vec2 q = (fract(g) - .5 - (vec2(hs(i), hs(i + 3.)) - .5) * .4) * vec2(${f(R / 14.5)}, ${f(r / 4.4)}); float t = hs(i + 5.) * 3.14; q = mat2(cos(t), sin(t), -sin(t), cos(t)) * q; q.x -= clamp(q.x, -.42, .42); float d = length(q) - .2, on = step(.2, hs(i + 1.)) * smoothstep(.12, .3, face - lip); c = mix(c, c * .6, smoothstep(.16, .0, d) * on); vec3 stick = cols[int(hs(i + 8.) * 4.99)]; c = mix(c, stick, smoothstep(.04, -.04, d) * on); lift_ = mix(lift_, stick * .3, smoothstep(.04, -.04, d) * on); diffuseColor.rgb = c;`,
    rough: "roughnessFactor = mix(.75, .28, ice_);", light: "float edge_ = pow(1. - abs(dot(normal, normalize(vViewPosition))), 3.); totalEmissiveRadiance += lift_ + vec3(.3, .16, .3) * edge_ * ice_;" });
  const mesh = meshOf(bag, mat, 2); mesh.position.set(...o.at); mesh.rotation.y = -o.turn; y.extra.push(mesh); mesh.userData.free = () => { mesh.geometry.dispose(); mat.dispose(); };
}

/** The inside of the freezer: a wall and a roof of ice, with packs, peas and fish frozen into it. `edges` says how far the ice stands from the middle of the road, to the left and to the right. */
export function iceCave(y: Yard, from: number, to: number, high: number, edges: (s: number) => readonly [number, number], packs: Cell): void {
  const p = y.main, n = Math.round((to - from) / 3), M = 16, at: number[] = [], way: number[] = [], more: number[] = [], index: number[] = [];
  for (let i = 0; i <= n; i++) {
    const s = from + ((to - from) * i) / n, w = spot(p, s), [l, r] = edges(s), base = y.at(s, 0).y, C = Math.cos(w.a), S = Math.sin(w.a); let run = 0, was: [number, number] | null = null;
    for (let j = 0; j <= M; j++) {
      const a = (j / M) * Math.PI * 0.5, k = 2 / 4.2, bump = Math.sin(s * 0.42 + j * 1.3) * 0.45 + Math.sin(s * 0.19 - j * 0.7) * 0.5 + Math.sin(s * 0.9 + j * 2.1) * 0.2, side = Math.cos(a) ** k, up = Math.sin(a) ** k, lat = l + (r - l) * (1 - side) - 0.5 + (0.6 + bump * 0.5) * (j < 8 ? 1 : 0), h = -1.2 + (high + 1.2) * up - (j > 6 ? 0.8 + bump * 0.9 : 0);
      if (was) run += Math.hypot(lat - was[0], h - was[1]); was = [lat, h]; at.push(w.x - S * lat, base + h, w.y + C * lat); way.push(C, 0, S); more.push(s, run, h, i === 0 || i === n ? 1 : 0); if (i && j) { const q = i * (M + 1) + j, b = q - M - 1; index.push(b - 1, q - 1, q, b - 1, q, b); }
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(at, 3)); g.setAttribute("way", new THREE.Float32BufferAttribute(way, 3)); g.setAttribute("more", new THREE.Float32BufferAttribute(more, 4)); g.setIndex(index); g.computeVertexNormals(); g.computeBoundingSphere();
  const [u0, v0, u1, v1] = packs;
  const mat = patch(new THREE.MeshStandardMaterial({ roughness: 0.35, side: THREE.DoubleSide }), { key: "icecave", uniforms: { noise: noiseUniform, packs: { value: paper().texture } }, attributes: "attribute vec3 way; attribute vec4 more;", head: `${WORLD} varying vec3 vWay; varying vec4 vIce; uniform sampler2D noise, packs; vec3 glow_ = vec3(0.); float hs(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }`, move: "vWay = way; vIce = more;", vertex: WORLD_AT,
    color: `vec3 V = normalize(vAt - cameraPosition), N = normalize(vUp); if (dot(N, V) > 0.) N = -N; vec3 T = normalize(vWay), B = cross(N, T); if (B.y < 0. && abs(N.y) < .7) B = -B; vec2 q = vIce.xy, k = vec2(dot(V, T), dot(V, B)) / max(-dot(V, N), .3); vec2 gx = dFdx(q), gy = dFdy(q);
      vec4 a = texture2D(noise, q * .03), b = texture2D(noise, (q + k * 1.2) * .052 + 3.), d = texture2D(noise, (q + k * 3.5) * .021 + 6.); vec3 c = mix(vec3(.02, .1, .34), vec3(.1, .42, .78), smoothstep(.3, .75, d.r * .6 + b.g * .4));
      // Layers of white bubbles, and long veins.
      c += vec3(.3, .5, .6) * smoothstep(.62, .8, b.r) * .55; float vein = abs(texture2D(noise, (q + k * .8) * vec2(.024, .05) + 9.).g - .5); c += vec3(.35, .5, .55) * smoothstep(.03, .0, vein) * .4;
      // What is frozen in: packs that lie askew, and between them peas and fish.
      vec2 z = q + k * 1.5, i = floor(z / vec2(7.4, 6.6)), o = (fract(z / vec2(7.4, 6.6)) - .5) * vec2(7.4, 6.6) - (vec2(hs(i), hs(i + 3.)) - .5) * vec2(1.6, 1.2); float t = (hs(i + 5.) - .5) * 1.5, kind = hs(i + 9.); mat2 turn = mat2(cos(t), sin(t), -sin(t), cos(t)); o = turn * o; float clear = 0.; vec3 thing = vec3(0.);
      if (kind < .62) { float n = floor(hs(i + 11.) * 3.99); vec2 u = o / 4.7 + .5; float in_ = max(abs(o.x), abs(o.y)) - 2.3; clear = smoothstep(.12, -.12, in_); vec2 span = vec2(${((u1 - u0) / 4).toFixed(6)}, ${(v1 - v0).toFixed(6)}); vec2 uv = vec2(${u0.toFixed(6)}, ${v0.toFixed(6)}) + (vec2(n, 0.) + .02 + clamp(u, 0., 1.) * .96) * span; thing = textureGrad(packs, uv, turn * gx / 4.7 * span, turn * gy / 4.7 * span).rgb; }
      else if (kind < .82) { vec2 u = o / 1.35, j = floor(u), w = fract(u) - .5 - (vec2(hs(j + i), hs(j + i + 2.)) - .5) * .4; float r = length(w) - .27; clear = smoothstep(.05, -.05, r) * step(length(o), 2.6); thing = vec3(.16, .5, .06) * (1.1 - length(w - vec2(-.1, .12)) * 1.6); }
      else { float body = length(o * vec2(.46, 1.05)) - 1., tail = max(abs(o.y) - (o.x - 1.7) * .9, abs(o.x - 2.5) - .7); clear = smoothstep(.06, -.06, min(body, tail)); thing = mix(vec3(1., .36, .05), vec3(1., .7, .3), smoothstep(.1, .0, abs(fract(o.x * .7) - .5) - .18)); thing = mix(thing, vec3(.02), smoothstep(.2, .14, length(o - vec2(-1.3, .25)))); }
      clear *= smoothstep(2.2, 3., vIce.y); float haze_ = .2 + .45 * smoothstep(.4, .75, b.g); c = mix(c, mix(thing, vec3(.35, .62, .85), haze_ * .6), clear); glow_ = c * (.34 + .2 * clear);
      // Frost on top: along the floor, at both mouths and in patches.
      float frost = max(smoothstep(3.2, .3, vIce.y + (a.g - .5) * 4.), max(smoothstep(.35, .85, vIce.w + (a.r - .5) * .7), smoothstep(.66, .82, texture2D(noise, q * .045 + 2.).r))); frost *= .7 + .5 * texture2D(noise, q * .33).b; c = mix(c, vec3(.72, .87, .97), clamp(frost, 0., .92)); glow_ *= 1. - .7 * clamp(frost, 0., 1.);
      // Tubes of light in the ice.
      float tube = abs(vIce.z - 11.6) ; glow_ += vec3(.25, .75, 1.1) * (smoothstep(.28, .12, tube) * 1.2 + exp(-tube * 1.1) * .3) * step(vIce.y, 16.); diffuseColor.rgb = c;`,
    light: "totalEmissiveRadiance += glow_; float edge_ = pow(1. - abs(dot(normal, normalize(vViewPosition))), 4.); totalEmissiveRadiance += vec3(.2, .4, .5) * edge_;" });
  const mesh = new THREE.Mesh(g, mat); mesh.matrixAutoUpdate = false; y.extra.push(mesh); mesh.userData.free = () => { g.dispose(); mat.dispose(); };
}

/** Words of glass tubes with light in them. All signs together are one shape. */
export interface Neon { text: string; color: string; x: number; y: number; z: number; /** Looks along +z when 0. */ turn: number; wide: number }
export function neon(y: Yard, list: readonly Neon[]): void {
  const W = 1024, H = 192, n = list.length, sheet = document.createElement("canvas"); sheet.width = W; sheet.height = H * n; const g = sheet.getContext("2d")!; g.fillStyle = "#000000"; g.fillRect(0, 0, W, H * n); g.textAlign = "center"; g.textBaseline = "middle"; g.lineJoin = "round";
  const at: number[] = [], uv: number[] = [], index: number[] = [];
  list.forEach((o, i) => {
    g.save(); g.beginPath(); g.rect(0, i * H, W, H); g.clip(); g.translate(W / 2, (i + 0.5) * H); g.font = "italic 900 118px Arial, sans-serif"; const k = Math.min(1, 900 / g.measureText(o.text).width); g.scale(k, 1); g.strokeStyle = o.color;
    for (const [blur, wide, alpha] of [[46, 10, 0.75], [20, 9, 0.9], [0, 9, 1]]) { g.shadowColor = o.color; g.shadowBlur = blur; g.globalAlpha = alpha; g.lineWidth = wide; g.strokeText(o.text, 0, 6); } g.shadowBlur = 0; g.strokeStyle = "#ffffff"; g.globalAlpha = 0.9; g.lineWidth = 3; g.strokeText(o.text, 0, 6); g.restore();
    const c = Math.cos(o.turn), s = Math.sin(o.turn), X = o.wide / 2, Y = (o.wide * H) / W / 2, b = at.length / 3; for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { at.push(o.x + c * u * X, o.y + v * Y, o.z + s * u * X); uv.push((u + 1) / 2, 1 - (i + (1 - v) / 2) / n); } index.push(b, b + 1, b + 2, b, b + 2, b + 3);
  });
  const map = new THREE.CanvasTexture(sheet); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4; const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.Float32BufferAttribute(at, 3)); geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(index); geo.computeBoundingSphere();
  const mat = new THREE.MeshBasicMaterial({ map, color: new THREE.Color(1.7, 1.7, 1.7), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }), mesh = new THREE.Mesh(geo, mat); mesh.renderOrder = 2; mesh.matrixAutoUpdate = false; y.extra.push(mesh); mesh.userData.free = () => { geo.dispose(); mat.dispose(); map.dispose(); };
}

/** A receipt as wide as all tills together, that rolls out of the ceiling. It looks along -x, to whoever comes to pay. */
export function receipt(y: Yard, x: number, z: number, wide: number, low: number, high: number): void {
  const W = 1024, H = 1024, c = document.createElement("canvas"); c.width = W; c.height = H; const g = c.getContext("2d")!; g.fillStyle = "#fff6e6"; g.fillRect(0, 0, W, H); g.fillStyle = "#2a2140"; g.textBaseline = "middle";
  const line = (text: string, at: number, size: number, right = "") => { g.font = `900 ${size}px "Courier New", monospace`; if (right) { g.textAlign = "left"; g.fillText(text, 60, at); g.textAlign = "right"; g.fillText(right, W - 60, at); } else { g.textAlign = "center"; g.fillText(text, W / 2, at, W - 90); } };
  line("1 MELON", 90, 78, "2.99"); line("1 DOUGHNUT", 190, 78, "0.89"); line("1 LEFT SOCK", 290, 78, "4.50"); g.fillRect(60, 350, W - 120, 8); line("1 CAR", 440, 120, "0.10"); for (let i = 0, at = 90; at < W - 100; i++) { const w = 6 + ((i * 7) % 4) * 6; g.fillRect(at, 540, w, 170); at += w + 8 + ((i * 5) % 3) * 7; } line("THANK YOU", 800, 150); line("PLEASE DRIVE AGAIN", 925, 84);
  const N = 32, M = 18, at: number[] = [], uv: number[] = [], index: number[] = [];
  for (let j = 0; j <= M; j++) for (let i = 0; i <= N; i++) { const u = i / N, v = j / M, curl = 7 * Math.exp(-v * 5) + 5 * v * v; at.push(x - curl + Math.sin(u * 9 + v * 2) * 0.5, low + (high - low) * v + 2.2 * Math.exp(-v * 9) + (j ? 0 : i % 2 ? -0.9 : 0.4), z + (u - 0.5) * wide); uv.push(u, v); if (i && j) { const q = j * (N + 1) + i, b = q - N - 1; index.push(b - 1, b, q, b - 1, q, q - 1); } }
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8; const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.Float32BufferAttribute(at, 3)); geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(index); geo.computeVertexNormals(); geo.computeBoundingSphere();
  const mat = new THREE.MeshStandardMaterial({ map, emissiveMap: map, emissive: new THREE.Color(0.34, 0.3, 0.3), roughness: 0.9, side: THREE.DoubleSide }), mesh = new THREE.Mesh(geo, mat); mesh.matrixAutoUpdate = false; y.extra.push(mesh); mesh.userData.free = () => { geo.dispose(); mat.dispose(); map.dispose(); };
}

/** A trolley so large that the road goes below it, full of shopping. */
export function bigTrolley(k: Kit, x: number, y: number, z: number, turn: number): void {
  k.put(x, y, z, turn); const wire = { color: "#b9c6d8" }, dark = { color: "#8c9cc0" }, L = 25, at = (u: number, h: number, e: number): V3 => { const t = (h - 17) / 19; return [-L * (1 + t * 0.12) + u * L * (2 + t * 0.34), h, e * (13.5 + t * 4.5)]; };
  for (const e of [-1, 1]) {
    for (const h of [17, 23.3, 29.6, 36]) k.beam(at(0, h, e), at(1, h, e), h === 36 || h === 17 ? 1 : 0.5, wire); for (let i = 0; i <= 10; i++) k.beam(at(i / 10, 17, e), at(i / 10, 36, e), 0.45, wire);
    for (const u of [0, 1]) { const X = (u * 2 - 1) * L; k.beam([X, 2.5, e * 14.6], at(u, 17, e), 1.4, dark); k.round(X, -0.3, e * 14.6, [[0, 0], [1.9, 0.6], [1.9, 3], [0, 3.6]], 10, { color: "#28324a" }); } k.beam([-L, 6, e * 14.6], [L, 6, e * 14.6], 0.9, dark);
  }
  for (const u of [0, 1]) { for (const h of [17, 23.3, 29.6, 36]) k.beam(at(u, h, -1), at(u, h, 1), h === 36 ? 1 : 0.5, wire); for (let i = 1; i < 8; i++) k.beam(at(u, 17, i / 4 - 1), at(u, 36, i / 4 - 1), 0.45, wire); }
  // The bottom, which is what you see when you are below it.
  for (let i = 1; i < 8; i++) k.beam(at(0, 17, i / 4 - 1), at(1, 17, i / 4 - 1), 0.5, wire); for (let i = 1; i < 6; i++) k.beam(at(i / 6, 17, -1), at(i / 6, 17, 1), 0.5, wire);
  k.beam([-L * 1.12 - 4, 40, -18], [-L * 1.12 - 4, 40, 18], 2.4, { color: "#ff5a4a", glow: 0.2 }); for (const e of [-1, 1]) k.beam([-L * 1.12, 36, e * 17.6], [-L * 1.12 - 4, 40, e * 17.6], 1, dark);
}
