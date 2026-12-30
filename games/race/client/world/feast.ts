import * as THREE from "three";
import { software, solid } from "../../../../core/client/device.ts";
import { clock, noiseUniform, patch, WORLD, WORLD_AT } from "../../../../core/client/shade.ts";
import { lamplit, type V3 } from "./kit.ts";
import type { Yard } from "./parts.ts";

// The large things of Pea Soup that you remember: a village that drowned in soup, a road of cobbles, roof tiles, painted china, wood, steel, bread and biscuit,
// and a sausage, a ladle that pours, a spoon that drips and two leeks over it. None of it is for Low graphics: whoever calls this checks `software`.

const f = (n: number) => n.toFixed(2);
/** The lamp above the kitchen table, at the end of the long straight between the roofs. */
export const KITCHEN_LAMP = { x: -222, y: 112, z: -218 };

/** What anything smooth shows here: steam, light at the horizon and dark above, and the lamp in it. `soft` 0..1 blurs it. */
const STEAM = `
float hs(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
vec3 steamAt(vec3 p, vec3 r, float soft) {
  vec3 c = mix(vec3(.34, .44, .24), vec3(.05, .14, .13), smoothstep(-.05, .7, r.y)); float d = max(dot(r, normalize(vec3(${f(KITCHEN_LAMP.x)}, ${f(KITCHEN_LAMP.y)}, ${f(KITCHEN_LAMP.z)}) - p)), 0.);
  return c + vec3(1.7, 1.02, .36) * (pow(d, mix(120., 14., soft)) * mix(1.5, .5, soft) + .22 * pow(d, 5.));
}`;

/** Thick soup at a place: its colour, and which way its skin leans. Peas lie in it, bubbles rise slowly and burst. */
const SOUPY = `
vec3 soupN = vec3(0., 1., 0.);
vec3 soupAt(vec2 p, float e, float t, float cream) {
  float near_ = 1. - smoothstep(.12, .9, e); vec2 flow = vec2(t * .12, t * .07); float L = max(3., log2(e * 3. + .001));
  // Read with a blur: soup is smooth, and every sharp grain in it looks like grass.
  float a = textureLod(noise, (p + flow) * .0065, L).r, b = textureLod(noise, (p - flow) * .013 + a * .25, L).g, k = textureLod(noise, (p + flow) * .0058 + b * .12, L).b, w = smoothstep(.38, .62, a * .5 + b * .5);
  vec3 c = mix(vec3(.1, .175, .006), vec3(.29, .385, .02), w); float line = abs(k - .5) + .02 * (1. - smoothstep(.45, .56, b)); c = mix(c, vec3(.62, .6, .26), max(smoothstep(.02, .004, line) * .7, cream));
  vec2 q = p * .034 + flow * .05; float h = textureLod(noise, q, L).r; soupN = vec3((h - textureLod(noise, q + vec2(.03, 0.), L).r) * 1.6, 1., (h - textureLod(noise, q + vec2(0., .03), L).r) * 1.6);
  // Peas, half under.
  vec2 u = p / 7.5, i = floor(u); float has = step(.6, hs(i)), r = .75 + .55 * hs(i + 4.); vec2 d = (u - i - .5 - (vec2(hs(i + 1.), hs(i + 2.)) - .5) * .6) * 7.5; float l = length(d) / r;
  c *= 1. - .45 * has * smoothstep(1.5, 1., l) * step(1., l) * near_; if (has > .5 && l < 1.) { soupN = normalize(vec3(d.x / r, .35 + sqrt(1. - l * l), d.y / r)); c = mix(vec3(.13, .25, .02), vec3(.36, .5, .06), smoothstep(.2, 1., soupN.y)); }
  // Bubbles: they grow, stretch and are gone, and leave a ring.
  u = p / 5.6 + 7.7; i = floor(u); float life = t * (.09 + .06 * hs(i + 3.)) + hs(i + 9.), one = floor(life); life -= one; vec2 id = i + one * 3.1; has = step(.5, hs(id)); r = (.4 + 1.1 * hs(id + 5.)) * sqrt(min(1., life * 1.25)); d = (u - i - .5 - (vec2(hs(id + 1.), hs(id + 2.)) - .5) * .45) * 5.6; l = length(d) / max(r, .01);
  if (has > .5) { if (life < .8) { if (l < 1.) { soupN = normalize(vec3(d.x / r, .3 + sqrt(1. - l * l), d.y / r)); c = mix(c, vec3(.42, .47, .11), .45 + .4 * smoothstep(.6, 1., l)); } else c *= 1. - .35 * smoothstep(1.35, 1., l); } else c = mix(c, vec3(.5, .54, .16), smoothstep(.16, .04, abs(l - 1. - (life - .8) * 3.)) * (1. - life) * 4. * near_); }
  soupN = normalize(mix(vec3(0., 1., 0.), soupN, .25 + .75 * near_)); return c;
}`;
const SKIN = `vec3 V = normalize(vAt - cameraPosition), R = reflect(V, soupN); R.y = abs(R.y); float fres = .07 + .6 * pow(clamp(1. - dot(-V, soupN), 0., 1.), 3.2); outgoingLight = outgoingLight * (1. - .3 * fres) + min(steamAt(vAt, R, .12) * vec3(.5, .66, .3), vec3(1.5, 1.2, .5)) * fres;`;

let flood: THREE.Material | undefined;
/** The streets of the village are full of it. The land keeps its shape, its lamps and its shadows. */
export function flooded(land: THREE.Mesh[]): THREE.Mesh[] {
  if (software) return land;
  flood ??= lamplit(patch(solid({ vertexColors: true, roughness: 0.55 }), { key: "soupstreets", uniforms: { noise: noiseUniform, time: clock }, head: `${WORLD}\nuniform sampler2D noise; uniform float time;${STEAM}${SOUPY}`, vertex: WORLD_AT,
    color: "diffuseColor.rgb = soupAt(vAt.xz, fwidth(vAt.x) + fwidth(vAt.z), time, 0.);", end: SKIN }));
  // Drawn after all that stands in front of it, so that nobody pays for soup below the road.
  for (const m of land) { m.material = flood; m.renderOrder = 1; } return land;
}

/** The soup in the pan, with cream that somebody stirred in. Its mesh turns, so it counts from its own middle. */
export function potted(m: THREE.Material, r: number): void {
  patch(m, { key: "peasoup2", uniforms: { noise: noiseUniform, time: clock }, head: `${WORLD}\nvarying vec3 vPot; uniform float time;${STEAM}${SOUPY}`, vertex: `${WORLD_AT} vPot = transformed;`,
    color: `float far = length(vPot.xz), turn = atan(vPot.z, vPot.x), wob = textureLod(noise, vPot.xz * .012, 3.).r - .5, arm = fract((turn * 2. + far * .16 + wob * 3.) / 6.2832); float thin = .03 + .055 * textureLod(noise, vPot.xz * .014 + .3, 3.).g;
      diffuseColor.rgb = soupAt(vPot.xz, fwidth(vPot.x) + fwidth(vPot.z), time, smoothstep(thin, thin * .55, abs(arm - .5)) * smoothstep(${f(r)}, ${f(r * 0.8)}, far) * .85);`, end: SKIN });
}

// ---------------------------------------------------------------- the road

/** Where each part begins, in metres along the lap. */
export interface Parts { tiles: number; china: number; wood: number; steel: number; bread: number; leap: number; biscuit: number; cobbles: number; cut: [number, number]; length: number }

/** Repaints the road. The shared road has one material, so this looks for it once everything stands there. */
export function servedRoad(y: Yard, parts: Parts): THREE.Object3D {
  const mark = new THREE.Object3D(); let done = false; mark.matrixAutoUpdate = false;
  y.moving.push(() => { if (done || !mark.parent) return; done = true; mark.parent.traverse((o) => { const m = (o as THREE.Mesh).material as THREE.Material | undefined; if (m && !Array.isArray(m) && (m.userData.patches as string[] | undefined)?.some((p) => p.startsWith("road0"))) patch(m, {
    key: "souproad", uniforms: { time: clock }, head: `${WORLD}\nuniform float time; float wet_ = 0., soft_ = 0., town_ = 0.; vec3 bend_ = vec3(0.);${STEAM}`, vertex: WORLD_AT, rough: SURFACE(parts), end: SHINE }); }); });
  return mark;
}
const SURFACE = (o: Parts) => `
  float s = vRoad.x < 0. ? vRoad.x + ${f(o.length)} : vRoad.x, l = vRoad.y, half_ = vRoad.z, kind = vRoad.w, side_ = abs(l), e = fwidth(vRoad.x) + fwidth(l) + .002, far = 1. - smoothstep(.1, .8, e); vec2 q = vec2(vRoad.x, l); vec3 c = diffuseColor.rgb; bool cut = kind > 2.5;
  if (kind < .5 || cut) {
    float D = cut ? (s < ${f(o.cut[0])} ? 4. : s < ${f(o.cut[1])} ? 5. : 6.) : s < ${f(o.tiles)} || s > ${f(o.cobbles)} ? 0. : s < ${f(o.china)} ? 1. : s < ${f(o.wood)} ? 2. : s < ${f(o.steel)} ? 3. : s < ${f(o.bread)} ? 4. : s < ${f(o.leap)} ? 5. : 6.;
    // Rubber on the old surface stays: the new one goes dark with it.
    float old = clamp(dot(c, vec3(.3, .6, .1)) / .062, .55, 1.25); vec4 big = nz(q * .017 + .3), mid = nz(q * .07), fine = nz(q * .31); vec3 k = c;
    if (D < .5) {
      // Wet cobbles, worn round, and pools of rain in which the windows hang upside down.
      float row = floor(s / .82), x = l / 1.18 + mod(row, 2.) * .5 + (hs(vec2(row, 2.)) - .5) * .2; vec2 id = vec2(row, floor(x)), g = (vec2(fract(s / .82), fract(x)) - .5) * 2.; float tone = hs(id), r = max(abs(g.x), abs(g.y)) * .55 + length(g) * .4, seam = smoothstep(.72, .98, r) * far;
      k = mix(vec3(.1, .098, .115), mix(vec3(.062, .07, .098), vec3(.175, .138, .115), tone), .3 + .7 * far) * (.75 + .5 * big.g); k *= 1. - .55 * seam; k *= 1. + .22 * smoothstep(.75, .2, r) * far; k = mix(k, vec3(.05, .072, .028), seam * smoothstep(.45, .6, mid.g) * .7);
      float pool = smoothstep(.55, .63, nz(q * .021 + 3.1).r * .7 + mid.r * .3); wet_ = .5 + .5 * pool; soft_ = .7 - .6 * pool; bend_ = vec3(g.x, 0., g.y) * .09 * far * (1. - pool) + vec3(fine.r - .5, 0., fine.g - .5) * .03; k *= 1. - .45 * pool; town_ = step(${f(o.cobbles + 40)}, s) + step(s, 262.);
    } else if (D < 1.5) {
      // Over the roofs: round tiles, that lie on each other like scales, with moss where nobody drives.
      float row = floor(s / 1.05), v = fract(s / 1.05), x = l / 1.25 + mod(row, 2.) * .5, u = fract(x) * 2. - 1.; v -= .5 * u * u; if (v < 0.) { row -= 1.; x = l / 1.25 + mod(row, 2.) * .5; u = fract(x) * 2. - 1.; v = fract(s / 1.05) + 1. - .5 * u * u; }
      float tone = hs(vec2(row, floor(x))), lip = smoothstep(.2, .0, v), low = smoothstep(.16, .34, v) * smoothstep(.62, .34, v);
      vec3 clay = mix(vec3(.215, .078, .045), vec3(.145, .066, .075), smoothstep(.35, .65, big.r)); k = clay * mix(1., (.8 + .4 * tone) * (1. - .6 * lip) * (1. + .3 * low), far * .95 + .05); k *= .85 + .3 * mid.g; k = mix(k, vec3(.075, .098, .028), smoothstep(.55, .68, mid.r * .5 + big.g * .5 + .12 * smoothstep(half_ * .55, half_, side_)) * .4);
      wet_ = .5; soft_ = .75; bend_ = vec3(-.05 * far, 0., u * .05 * far);
    } else if (D < 2.5) {
      // The rim of a plate: glaze with fine cracks, a painted border along both sides, and now and then a flower.
      vec3 blue = vec3(.022, .065, .26); k = vec3(.225, .255, .25) * (.9 + .2 * big.g); float crack = abs(nz(q * .09 + 2.).g - .5) + abs(fine.r - .5) * .16; k *= 1. - .16 * smoothstep(.016, .004, crack) * far;
      float in_ = half_ - side_, a = fract(s / 2.2) - .5, scallop = abs(in_ - 1.35 - .5 * cos(a * 6.2832)), ink = 0.; ink = max(smoothstep(.1 + e, .03, scallop), smoothstep(.07 + e, .02, abs(in_ - 2.25))); vec2 dot_ = vec2(a * 2.2, in_ - 1.05); ink = max(ink, smoothstep(.25 + e, .16, length(dot_))); float shade = smoothstep(2.35, 2.1, in_) * .5;
      vec2 cell = vec2(floor(s / 24.), step(0., l)); vec2 at = vec2(fract(s / 24.) * 24. - 6. - 12. * cell.y, side_ - half_ * .36); at.x *= .5; float r = length(at), t = atan(at.y, at.x), petal = .85 + .42 * abs(cos(t * 3.)); float flower = max(smoothstep(.12 + e, .04, abs(r - petal)), smoothstep(.34 + e * .5, .26, r)) + .3 * smoothstep(petal, petal - .6, r);
      k = mix(k, blue, min(1., max(ink * mix(.5, .9, far), shade))); k = mix(k, blue * 1.6, min(1., flower) * .6 * far); wet_ = .85; soft_ = .3; old = mix(1., old, .8);
    } else if (D < 3.5) {
      // Boards of the table, along the road, oiled.
      float row = floor((l + 40.) / 1.15), at = s / 8. + hs(vec2(row, 1.)), id = floor(at), g = min(fract((l + 40.) / 1.15), 1. - fract((l + 40.) / 1.15)) * 1.15, u = min(fract(at), 1. - fract(at)) * 8., tone = hs(vec2(row, id)), grain = nz(vec2(s * .045 + tone * 7., l * .8 + tone * 3.)).r;
      k = mix(vec3(.25, .105, .036), mix(vec3(.16, .062, .022), vec3(.36, .17, .06), tone * .55 + grain * .45), .25 + .75 * far) * (.84 + .32 * big.g); k *= 1. - .6 * smoothstep(.04 + e * .4, .01, min(g, u)) * far; wet_ = .55; soft_ = .6; bend_ = vec3(0., 0., tone - .5) * .02 * far;
    } else if (D < 4.5) {
      // The handle of the ladle: brushed steel, with a groove along both sides.
      float brush = mix(.5, nz(vec2(s * .012, l * .5)).r, .6), in_ = half_ - side_, groove = smoothstep(.34 + e, .2, abs(in_ - 1.7)); k = mix(vec3(.045, .075, .105), vec3(.115, .16, .2), brush) * (.85 + .3 * big.g); k *= 1. - .55 * groove; k += vec3(.16, .17, .14) * smoothstep(.12 + e, .03, abs(in_ - 1.3)); wet_ = 1.; soft_ = .3; bend_ = vec3(0., 0., (brush - .5) * .05 + groove * sign(l) * .1); old = mix(1., old, .6);
    } else if (D < 5.5) {
      // Bread: a crust, toast that is darker here and there, and holes.
      float in_ = half_ - side_ + (mid.g - .5) * .7, hole = smoothstep(.6, .7, fine.g * .7 + nz(q * .8).r * .3); k = mix(vec3(.5, .29, .09), vec3(.33, .145, .035), smoothstep(.4, .66, big.r * .5 + mid.r * .5)); k *= 1. - .42 * hole * far; k = mix(vec3(.17, .062, .02), k, smoothstep(.35, 1.3, in_)); wet_ = .12; soft_ = 1.;
    } else {
      // Crispbread through the herbs: long plates with rows of small dents, and crumbs along the sides.
      float plate = floor(s / 6.4), u = min(fract(s / 6.4), 1. - fract(s / 6.4)) * 6.4, tone = hs(vec2(plate, 4.)); vec2 d = (fract(vec2(s / .8, l / .8 + .5 * mod(floor(s / .8), 2.))) - .5) * .8; float dent = smoothstep(.2, .08, length(d)) * (1. - smoothstep(.03, .25, e)), joint = smoothstep(.17 + e * .4, .05, u + (fine.r - .5) * .12);
      k = mix(vec3(.26, .14, .055), vec3(.16, .075, .03), smoothstep(.36, .66, big.r * .5 + mid.b * .5)) * (.88 + .24 * tone) * (.88 + .24 * fine.b); k *= 1. - .4 * dent; k *= 1. - .62 * joint; k *= 1. + .25 * smoothstep(.2, .4, u) * smoothstep(.9, .4, u);
      k = mix(k, vec3(.4, .25, .1), smoothstep(half_ - 1.5, half_ + .4, side_ + (fine.r - .5) * 2.2 + (mid.r - .5) * 1.5) * .5); wet_ = .16; soft_ = 1.;
    }
    k *= old;
    if (!cut) {
      // A strip of brass between two parts, and the lines, by position: cream, and dark blue on the china.
      float d = 1e3; ${[o.tiles, o.china, o.wood, o.steel, o.cobbles].map((s) => `d = min(d, abs(s - ${f(s)}));`).join(" ")} k = mix(k, vec3(.36, .22, .08), smoothstep(.24 + e * .5, .16, d));
      float edge_ = smoothstep(.13 + e * .5, .08, abs(side_ - half_ + .34)), dash = smoothstep(.13 + e * .5, .1, side_) * smoothstep(e, -e, abs(fract(vRoad.x / 9.) - .5) * 9. - 1.6), start_ = step(0., vRoad.x) * step(vRoad.x, 2.4), grid = step(-92., vRoad.x) * step(vRoad.x, 0.) * smoothstep(.36, .5, dot(c, vec3(.3, .6, .1)));
      float mark_ = max(edge_, dash * (D == 5. ? 0. : 1.)); k = mix(k, D == 2. ? vec3(.012, .035, .17) : vec3(.74, .7, .54), mark_); k = mix(k, c, max(start_, grid)); wet_ *= 1. - .6 * max(mark_, max(start_, grid));
    }
    diffuseColor.rgb = k; roughnessFactor = mix(roughnessFactor, .55, wet_); roadG *= .5;
  }`;
/** Along the start the fronts of the houses stand in the wet stones, with their lit windows, worked out from two flat walls. */
const SHINE = `if (wet_ > .01) { vec3 V = vAt - cameraPosition, N = normalize(vUp); V = normalize(V); vec3 R = reflect(V, normalize(N + bend_)); R.y = abs(R.y) + .003; float fr = pow(clamp(1. - dot(-V, N), 0., 1.), 3.); vec3 m = steamAt(vAt, R, soft_);
  if (town_ > .5) { float t = ((R.z > 0. ? 14.5 : -14.5) - (vAt.z + 22.)) / (abs(R.z) < .01 ? (R.z > 0. ? .01 : -.01) : R.z), h = R.y * t, x = vAt.x + R.x * t, blur = .1 + soft_ * .35; vec2 w = vec2(x / 3.4, h / 4.2), id = floor(w), g = abs(fract(w) - .5);
    float seen = exp(-t * .012) * smoothstep(11., 8., h), lit = step(.42, hs(id + step(0., R.z) * 9.)) * smoothstep(.24 + blur, .24 - blur, g.x) * smoothstep(.3 + blur, .3 - blur, g.y); m = mix(m, vec3(.075, .058, .05) + vec3(1.5, .72, .2) * lit, seen); }
  outgoingLight = outgoingLight * (1. - .3 * fr * wet_) + min(m, vec3(1.4, 1.1, .7)) * (.06 + .8 * fr) * wet_; }`;

// ---------------------------------------------------------------- food and cutlery over the road

let food: THREE.Material | undefined;
/** `dish.x`: 0 sausage, 1 metal, 2 soup that falls, 3 leek, 4 pea. `y`: metres along it, `z`: around it from 0 to 1, `w`: something of its own. */
const foodMaterial = (): THREE.Material => (food ??= patch(solid({ roughness: 0.6, side: THREE.DoubleSide }), { key: "soupfood", uniforms: { noise: noiseUniform, time: clock }, attributes: "attribute vec4 dish;", head: `${WORLD}\nvarying vec4 vDish; uniform sampler2D noise; uniform float time; vec4 nz(vec2 p) { return texture2D(noise, p); } float gloss_ = 0., blur_ = .4; vec3 own_ = vec3(0.);${STEAM}`, vertex: `${WORLD_AT} vDish = dish;`,
  color: `float s = vDish.y, v = vDish.z; vec3 k; vec4 a = nz(vec2(s * .04, v * 1.)), b = nz(vec2(s * .17, v * 3.));
    if (vDish.x < .5) { // Smoked sausage: a tight skin with small folds, fat that shows through, and burnt stripes of the pan.
      k = mix(vec3(.26, .05, .022), vec3(.42, .105, .04), smoothstep(.3, .7, a.r * .6 + b.g * .4)); k = mix(k, vec3(.55, .25, .13), smoothstep(.6, .78, nz(vec2(s * .33, v * 6.)).g) * .3); float band = abs(fract((s + v * 2.) / 4.6) - .5) * 4.6; k *= 1. - .62 * smoothstep(.5, .25, band) * smoothstep(.3, .5, a.g + .12); k *= .85 + .3 * nz(vec2(s * .9, v * 2.)).b; if (vDish.w > .5) k = vec3(.5, .4, .24) * (.6 + .6 * step(.5, fract(v * 14. + s * 3.))); gloss_ = .75; blur_ = .35; own_ = k * vec3(.16, .1, .07);
    } else if (vDish.x < 1.5) { // Copper on the outside, steel inside, or steel all over.
      vec3 steel = vec3(.23, .25, .24), copper = vec3(.5, .17, .065); k = mix(steel, copper, vDish.w) * (.85 + .3 * nz(vec2(s * .02, v * 9.)).r); gloss_ = 1.; blur_ = .16; own_ = k * .08;
    } else if (vDish.x < 2.5) { // Soup that falls: folds that slide down.
      float fold = nz(vec2(v * 1.5, s * .035 - time * .22)).r * .6 + nz(vec2(v * 3., s * .06 - time * .31)).g * .4; k = mix(vec3(.15, .2, .018), vec3(.42, .46, .085), smoothstep(.32, .66, fold)); k = mix(k, vec3(.62, .6, .28), smoothstep(.62, .72, fold) * .6); gloss_ = 1.; blur_ = .2; own_ = k * .22;
    } else if (vDish.x < 3.5) { // Leek: white at the root and green at the top, with fibres along it.
      float u = vDish.w; k = mix(vec3(.6, .6, .42), vec3(.36, .46, .1), smoothstep(.22, .5, u + (a.r - .5) * .1)); k = mix(k, vec3(.04, .16, .06), smoothstep(.5, .85, u)); k *= .72 + .5 * nz(vec2(v * 5., s * .02)).r; gloss_ = .35; blur_ = .7; own_ = k * .1;
    } else { k = mix(vec3(.13, .23, .02), vec3(.33, .43, .055), smoothstep(-.1, .9, vUp.y)) * (.85 + .3 * vDish.w); gloss_ = .7; blur_ = .3; own_ = k * .1; }
    diffuseColor.rgb = k;`,
  light: "totalEmissiveRadiance += own_;",
  end: `vec3 V = normalize(vAt - cameraPosition), N = normalize(vUp); if (dot(N, V) > 0.) N = -N; vec3 R = reflect(V, N); float fr = pow(clamp(1. - dot(-V, N), 0., 1.), 3.); bool metal = vDish.x > .5 && vDish.x < 1.5; vec3 m = R.y > 0. ? steamAt(vAt, R, blur_) : mix(vec3(.34, .44, .24), metal ? vec3(.3, .33, .2) : vec3(.17, .21, .03), smoothstep(0., -.35, R.y)); outgoingLight = metal ? outgoingLight * .55 + m * mix(diffuseColor.rgb * 2.6, vec3(1.), fr * .6) : outgoingLight + m * (.05 + .55 * fr) * gloss_;` }));

type Dish = [number, number, number, number];
class Plate {
  private at: number[] = []; private dish: number[] = []; private index: number[] = [];
  sheet(rows: readonly (readonly V3[])[], dish: (i: number, j: number) => Dish): void { const J = rows[0].length, first = this.at.length / 3; rows.forEach((r, i) => r.forEach((p, j) => { this.at.push(...p); this.dish.push(...dish(i, j)); })); for (let i = 0; i + 1 < rows.length; i++) for (let j = 0; j + 1 < J; j++) { const a = first + i * J + j; this.index.push(a, a + J, a + J + 1, a, a + J + 1, a + 1); } }
  /** A round bar through points, with its thickness at each. */
  bar(line: readonly V3[], thick: (t: number) => number, sides: number, dish: (s: number, v: number, t: number) => Dish, flat = 1): void {
    const n = line.length - 1, long: number[] = [0]; for (let i = 1; i <= n; i++) long.push(long[i - 1] + Math.hypot(...line[i].map((c, a) => c - line[i - 1][a])));
    const way = new THREE.Vector3(), x = new THREE.Vector3(), z = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), other = new THREE.Vector3(1, 0, 0);
    const side = new THREE.Vector3().subVectors(new THREE.Vector3(...line[n]), new THREE.Vector3(...line[0])).cross(up); if (side.lengthSq() < 0.01) side.copy(other); side.normalize();
    this.sheet(line.map((p, i) => { way.set(...line[Math.min(n, i + 1)]).sub(new THREE.Vector3(...line[Math.max(0, i - 1)])).normalize(); x.copy(side); z.crossVectors(way, x).normalize(); const r = thick(i / n); return Array.from({ length: sides + 1 }, (_, j): V3 => { const a = (j / sides) * 6.2832, c = Math.cos(a) * r, d = Math.sin(a) * r * flat; return [p[0] + x.x * c + z.x * d, p[1] + x.y * c + z.y * d, p[2] + x.z * c + z.z * d]; }); }), (i, j) => dish(long[i], j / sides, i / n));
  }
  mesh(shadow = true): THREE.Mesh { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(this.at, 3)); g.setAttribute("dish", new THREE.Float32BufferAttribute(this.dish, 4)); g.setIndex(this.index); g.computeVertexNormals(); g.computeBoundingSphere(); const m = new THREE.Mesh(g, foodMaterial()); m.castShadow = shadow; m.receiveShadow = true; m.matrixAutoUpdate = false; return m; }
}
const curve = (points: readonly V3[], n: number): V3[] => new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p))).getPoints(n).map((p): V3 => [p.x, p.y, p.z]);

export const SAUSAGE = 176, LADLE = 545, SPOON = 1268, LEEKS = 1968;
/** Where something stands on the ground: no house and no herb there. */
export const claimed = (y: Yard): [number, number, number][] => { const at = (s: number, lat: number, r: number): [number, number, number] => { const q = y.at(s, lat); return [q.x, q.z, r]; }; return [at(SAUSAGE, 16, 3), at(SAUSAGE, -16, 3), at(LADLE, -19, 9), at(LADLE, -27, 5), at(SPOON, -17, 4), at(LEEKS, 15, 2.5), at(LEEKS, -15, 2.5)]; };

export function feast(y: Yard, peas: readonly [number, number, number][], street: number, afloat: V3): THREE.Mesh[] {
  const out: THREE.Mesh[] = [], from = (s: number) => (ahead: number, lat: number, up: number): V3 => { const q = y.at(s, 0), c = Math.cos(q.turn), n = Math.sin(q.turn); return [q.x + c * ahead - n * lat, q.y + up, q.z + n * ahead + c * lat]; };
  { // A smoked sausage as a gate, with string around it.
    const p = new Plate(), at = from(SAUSAGE), line = Array.from({ length: 33 }, (_, i): V3 => { const a = Math.PI * (i / 32); return at(Math.sin(a * 2) * 1.2, Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** 0.75 * 16, -2.5 + Math.sin(a) ** 0.8 * 15.2); }); p.bar(line, (t) => 2.5 * (0.93 + 0.07 * Math.cos(t * 18.8)), 16, (s, v) => [0, s, v, 0]);
    for (const i of [7, 25]) p.bar(line.slice(i, i + 2), () => 2.66, 14, (s, v) => [0, s, v, 1]); out.push(p.mesh());
  }
  { // Its brother, that floats in the pan.
    const p = new Plate(), c = Math.cos(0.2), n = Math.sin(0.2); p.bar(Array.from({ length: 21 }, (_, i): V3 => { const u = i / 20 - 0.5, x = u * 30, z = Math.cos(u * 2.6) * 6 - 4; return [afloat[0] + c * x - n * z, afloat[1] + Math.cos(u * 3) * 1.4, afloat[2] + n * x + c * z]; }), (t) => 3.1 * Math.sqrt(Math.max(0.0004, 1 - Math.abs(t * 2 - 1) ** 8)), 14, (s, v) => [0, s, v, 0]); out.push(p.mesh());
  }
  /** A round bowl with an inside and an outside, long in one direction, tipped over. */
  const bowl = (p: Plate, at: (ahead: number, lat: number, up: number) => V3, mid: V3, r: [number, number], deep: number, tip: number, copper: number) => { const c = Math.cos(tip), n = Math.sin(tip); for (const wall of [1, 0.93]) p.sheet(Array.from({ length: 9 }, (_, i) => { const a = (i / 8) * Math.PI * 0.5; return Array.from({ length: 21 }, (_q, j): V3 => { const b = (j / 20) * 6.2832, x = Math.cos(b) * Math.sin(a) * r[0] * wall, z = Math.sin(b) * Math.sin(a) * r[1] * wall, h = -Math.cos(a) * deep * wall; return at(mid[0] + x, mid[1] + z * c - h * n, mid[2] + h * c + z * n); }); }), (i, j) => [1, i, j / 20, wall === 1 ? copper : 0]);
    p.sheet(Array.from({ length: 2 }, (_, i) => Array.from({ length: 21 }, (_q, j): V3 => { const b = (j / 20) * 6.2832, w = i ? 1.03 : 0.93; return at(mid[0] + Math.cos(b) * r[0] * w, mid[1] + Math.sin(b) * r[1] * w * c, mid[2] + Math.sin(b) * r[1] * w * n); })), (i, j) => [1, i, j / 20, copper]);
    const fill = 0.86; p.sheet(Array.from({ length: 2 }, (_, i) => Array.from({ length: 21 }, (_q, j): V3 => { const b = (j / 20) * 6.2832; return i ? at(mid[0] + Math.cos(b) * r[0] * fill, mid[1] + Math.sin(b) * r[1] * fill * c + 0.4 * n, mid[2] + Math.sin(b) * r[1] * fill * n - 0.4) : at(mid[0], mid[1], mid[2] - 0.3); })), (i, j) => [2, i * 3, j / 20, 0]); };
  { // A copper ladle comes out of the steam over the road and pours beside it, into the streets.
    const p = new Plate(), at = from(LADLE), floor = street - y.at(LADLE, 0).y; bowl(p, at, [0, -21, 14.5], [8.2, 8.2], 7, -0.3, 1);
    p.bar(curve([at(0, -28.9, 15.5), at(0, -28.4, 24), at(-0.5, -24.5, 35), at(-1.5, -17, 49), at(-2, -9, 62)], 18), (t) => 1.5 + t * 0.7, 9, (s, v) => [1, s, v, 1], 0.45);
    p.bar(curve([at(0, -16.5, 12.6), at(0, -14.2, 11.6), at(0, -13.8, 7), at(0, -13.8, floor + 2), at(0, -13.8, floor - 0.4)], 18), (t) => (t < 0.12 ? 3.2 : 2.3 + 1.5 * Math.max(0, t - 0.82) * 6), 14, (s, v) => [2, s, v, 0], 0.62); out.push(p.mesh());
  }
  { // A steel spoon hangs over the road and drips from its tip.
    const p = new Plate(), at = from(SPOON), floor = street - y.at(SPOON, 0).y; bowl(p, at, [0, -8, 13], [4.6, 7.6], 2.6, 0.22, 0); p.bar(curve([at(0, -1.2, 14.2), at(0, 3, 16.6), at(0, 12, 20), at(0, 36, 31)], 16), (t) => 0.62 + t * 1.5, 9, (s, v) => [1, s, v, 0], 0.55);
    p.bar(curve([at(0, -14.4, 11.7), at(0, -15.6, 10.9), at(0, -15.9, 6), at(0, -15.9, floor)], 14), (t) => (t < 0.15 ? 1.1 : 0.34 + 0.12 * Math.sin(t * 26)), 9, (s, v) => [2, s, v, 0]); out.push(p.mesh());
  }
  { // Two leeks lean on each other over the way through the herbs.
    const p = new Plate(), at = from(LEEKS); for (const e of [-1, 1]) { const x = e * 1.6, line = curve([at(x, e * 15.5, -3), at(x, e * 13, 4), at(x, e * 6, 11), at(x, -e * 3, 15.4)], 14); p.bar(line, (t) => (t < 0.1 ? 1.75 : 1.4 + 0.25 * t), 12, (s, v, t) => [3, s, v, t * 0.62]);
      for (let i = 0; i < 5; i++) { const a = (i - 2) * 0.5, root = at(x, -e * 2, 15), tip = curve([root, at(x + a * 4, -e * 7, 17.5 + (i % 2) * 2), at(x + a * 9, -e * (12 + (i % 3)), 16 + (i % 2) * 4)], 6); p.bar(tip, (t) => 1.35 * Math.sin(Math.min(1, 0.45 + t * 0.55) * Math.PI) + 0.05, 6, (s, v, t) => [3, s, v, 0.6 + t * 0.4], 0.14); } } out.push(p.mesh());
  }
  { // Peas as large as a car, in the gardens and between the houses.
    const p = new Plate(); for (const [x, z, r] of peas) p.sheet(Array.from({ length: 5 }, (_, i) => { const a = (i / 4) * 1.75, w = Math.sin(a) * r; return Array.from({ length: 13 }, (_q, j): V3 => { const b = -(j / 12) * 6.2832; return [x + Math.cos(b) * w, street + r * 0.12 + Math.cos(a) * r, z + Math.sin(b) * w]; }); }), () => [4, 0, 0, (r * 7) % 1]); if (peas.length) out.push(p.mesh(false));
  }
  return out;
}

/** The light around the kitchen lamp. */
export function lampGlow(): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: `varying vec2 p; void main() { p = position.xy; vec4 v = viewMatrix * vec4(${f(KITCHEN_LAMP.x)}, ${f(KITCHEN_LAMP.y - 6)}, ${f(KITCHEN_LAMP.z)}, 1.); v.xy += p * vec2(190., 150.); gl_Position = projectionMatrix * v; }`,
    fragmentShader: "varying vec2 p; void main() { float d = max(0., 1. - length(p)); gl_FragColor = vec4(vec3(1., .66, .26) * (d * d * .42 + pow(d, 7.) * .6), 1.);\n#include <colorspace_fragment>\n}" })); m.frustumCulled = false; m.matrixAutoUpdate = false; m.renderOrder = 3; return m;
}
