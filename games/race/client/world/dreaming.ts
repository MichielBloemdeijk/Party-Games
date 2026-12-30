import * as THREE from "three";
import { solid } from "../../../../core/client/device.ts";
import { clock, noiseUniform, patch, WORLD, WORLD_AT } from "../../../../core/client/shade.ts";
import { heightAt, type Path } from "../../track.ts";
import { fur, mix, Soft } from "./bedtime.ts";
import { Bag, lamplit, rgb, type V3 } from "./kit.ts";
import type { Yard } from "./parts.ts";

// A lap of falling asleep, for graphics on Max only. The road is something else in every part of it: a woven rug with the phases of the moon, boards with
// the light of the window on them, the dark below the bed with stars that glow, the pages of a picture book, a patchwork sheet, the dream itself next to the
// cat, a wooden railway, knitting, and painted blocks. Over it hang and jump a few large, quiet things: a moon that sleeps, and sheep that want to be counted.
// Below the bed there is a village of boxes, and the fort is a tent of sheets with animals of shadow on it. Nearly all of it is paint in shaders.

const f = (v: number) => v.toFixed(2);
/** Where each material of the road begins, in metres along the lap. The rug goes on over the line. */
const PART = { boards: 222, under: 400, pages: 668, sheet: 905, dream: 1172, rail: 1352, knit: 1614, blocks: 1748, lamp: 1903, rug: 1998 };
/** Where the sheep jump. */
export const SHEEP = 1048;

// ---------------------------------------------------------------- the road

/** Repaints the road. The shared road has one material, so this looks for it once everything stands there. */
export function dreamRoad(y: Yard, lamp: V3): void {
  const mark = new THREE.Object3D(); let done = false; mark.matrixAutoUpdate = false; y.extra.push(mark);
  y.moving.push(() => {
    if (done || !mark.parent) return; done = true;
    mark.parent.traverse((o) => { const m = (o as THREE.Mesh).material as THREE.Material | undefined; if (m && !Array.isArray(m) && (m.userData.patches as string[] | undefined)?.some((p) => p.startsWith("road0"))) patch(m, { key: "dreamroad", uniforms: { time: clock, lamp_: { value: new THREE.Vector2(lamp[0], lamp[2]) } }, head: `${WORLD}\nuniform float time; uniform vec2 lamp_; vec3 add_ = vec3(0.); float plush_ = 0.;\n${HEAD}`, vertex: WORLD_AT, rough: SURFACE(y.main.length), end: "outgoingLight += add_; if (plush_ > 0.) { float rub = pow(1. - abs(normalize(vAt - cameraPosition).y), 5.); outgoingLight += diffuseColor.rgb * rub * plush_; }" }); });
  });
}
const HEAD = `
float hs(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
float on_(float d, float e) { return smoothstep(e, -e, d); }
float star_(vec2 q, float r, float e) { float t = abs(fract(atan(q.x, q.y) * .79577) - .5) * 2.; return on_(length(q) - r * mix(.42, 1., pow(t, 1.8)), e); }
float egg(vec2 p, vec2 r) { return (length(p / r) - 1.) * min(r.x, r.y); }
/** The light of a window with four panes, drawn long over the floor, with a branch that moves in front of it. */
float window_(vec2 o, vec2 h, float e) { vec2 d = abs(o) - h; float a = on_(max(d.x, d.y), .45 + e); a *= 1. - on_(abs(o.x) - .55, .3 + e) * .9; a *= 1. - on_(abs(o.y) - .3, .2 + e) * .9; return a; }
/** The phases of the moon: 0 is new, .5 is full. */
float phase_(vec2 p, float r, float t, float e) { float disc = on_(length(p) - r, e), x = sqrt(max(0., r * r - p.y * p.y)) * cos(t * 6.283); return disc * (t < .5 ? smoothstep(-e, e, p.x - x) : smoothstep(-e, e, -x - p.x)); }
/** One picture in the book. \`p\` is in metres, up is where you drive to. */
vec3 page_(float n, vec2 p, float e) {
  vec3 k = mix(vec3(.3, .17, .27), vec3(.05, .065, .2), smoothstep(-5., 4.5, p.y)); vec2 cell = floor(p * .8), g = fract(p * .8) - .5 - (vec2(hs(cell + n), hs(cell + n + 5.)) - .5) * .6; k += vec3(.5, .45, .35) * on_(length(g) - .07, e) * step(.6, hs(cell + 9.)) * step(0., p.y);
  vec2 m = p - vec2(n < 1.5 ? 3.4 : -3.4, 3.4); k = mix(k, vec3(.62, .5, .3), max(on_(length(m) - 1.35, e) * (n < .5 || n > 2.5 ? smoothstep(-e, e, length(m - vec2(.75, .35)) - 1.15) : 1.), .0)); k += vec3(.16, .12, .1) * exp(-dot(m, m) * .16);
  if (n < .5) {
    k = mix(k, vec3(.09, .11, .25), on_(p.y + .4 - 1.1 * sin(p.x * .45 + 1.), e)); k = mix(k, vec3(.3, .13, .15), on_(max(abs(p.x + 2.8) - 1.1, abs(p.y + .8) - 1.1), e)); k = mix(k, vec3(.15, .06, .13), on_(max(abs(p.x + 2.8) + (p.y - .3) * 1.1 - 1.6, .3 - p.y), e)); k = mix(k, vec3(.85, .5, .16), on_(max(abs(p.x + 2.8) - .35, abs(p.y + .7) - .42), e)); k = mix(k, vec3(.06, .13, .19), on_(p.y + 2.4 - .8 * sin(p.x * .6 - 1.), e)); k = mix(k, vec3(.045, .08, .14), on_(p.y + 4.2 - .5 * sin(p.x * .8 + 2.), e));
  } else if (n < 1.5) {
    float w = -.2 + .16 * sin(p.x * 1.7); k = mix(k, vec3(.05, .13, .23), on_(p.y - w, e)); float d = max(egg(p - vec2(-.6, -1.), vec2(3.5, 2.1)), -1.7 - p.y); d = min(d, min(egg(mat2(.75, .66, -.66, .75) * (p - vec2(3.4, .3)), vec2(1.3, .5)), egg(mat2(.4, -.92, .92, .4) * (p - vec2(3.1, .8)), vec2(1.2, .42)))); k = mix(k, vec3(.17, .24, .42), on_(d, e)); k = mix(k, vec3(.5, .45, .45), on_(max(d, p.y + .95 - .2 * p.x * .3), e) * .7);
    k = mix(k, vec3(.02, .02, .06), on_(abs(length(p - vec2(-2.5, -.35)) - .3) - .07, e) * step(p.y, -.35)); k = mix(k, vec3(.04, .09, .18), on_(p.y + 2.1 - .2 * sin(p.x * 1.4 + 2.), e)); k = mix(k, vec3(.03, .06, .13), on_(p.y + 3.8 - .2 * sin(p.x * 1.2), e));
  } else if (n < 2.5) {
    vec2 b = p - vec2(.6, .15 + .12 * sin(time * .8)); k = mix(k, vec3(.42, .3, .27), on_(max(max(b.x * .9 + b.y * .52 - 1.9, -b.x + .12), .4 - b.y), e)); k = mix(k, vec3(.35, .12, .15), on_(max(max(-b.x * .9 + b.y * .6 - 1.5, b.x + .1), .7 - b.y), e)); k = mix(k, vec3(.26, .1, .07), on_(max(length((b - vec2(0., .2)) * vec2(.62, 1.)) - 1.5, b.y - .1), e));
    for (int i = 0; i < 4; i++) { float h = -.55 - float(i) * 1.3; k = mix(k, mix(vec3(.09, .15, .29), vec3(.03, .06, .15), float(i) / 3.), on_(p.y - h - .3 * abs(sin(p.x * .9 + float(i) * 1.3)), e)); }
  } else {
    k = mix(k, vec3(.07, .13, .17), on_(p.y + 1.5 - .5 * sin(p.x * .4 + 2.), e)); k = mix(k, vec3(.1, .06, .1), on_(abs(p.x - 4.3) - .3, e) * step(-2., p.y) * step(p.y, 1.5)); k = mix(k, vec3(.08, .16, .2), on_(length(p - vec2(4.3, 2.2)) - 1.9, e));
    vec2 b = p - vec2(-.6, -1.6); k = mix(k, vec3(.42, .16, .06), on_(egg(b, vec2(2.7, 1.75)), e)); k = mix(k, vec3(.3, .1, .05), on_(abs(length((b - vec2(.3, -.1)) * vec2(.75, 1.)) - 1.05) - .06, e)); vec2 h = b - vec2(-1.7, -.5); k = mix(k, vec3(.47, .19, .07), on_(min(egg(h, vec2(1.15, .9)), max(abs(abs(h.x) - .7) * 1.5 + h.y - 1.25, .4 - h.y)), e)); k = mix(k, vec3(.55, .43, .36), on_(egg(b - vec2(-.1, -1.35), vec2(1.1, .42)), e)); k = mix(k, vec3(.06, .02, .03), on_(abs(length(vec2(abs(h.x) - .45, h.y - .1)) - .2) - .05, e) * step(h.y, .1));
  }
  return k;
}`;
const SURFACE = (length: number) => `
  float s = vRoad.x < 0. ? vRoad.x + ${f(length)} : vRoad.x, l = vRoad.y, half_ = vRoad.z, kind = vRoad.w, off = abs(l), e = fwidth(vRoad.x) * .7 + fwidth(l) * .7 + .003, far = 1. - smoothstep(.1, .7, e), wide = 1. - smoothstep(.6, 3., e); vec2 q = vec2(vRoad.x, l); vec3 c = diffuseColor.rgb, k = c;
  bool cut = kind > 2.5; float D = s < ${f(PART.boards)} || s > ${f(PART.rug)} ? 0. : s < ${f(PART.under)} ? 1. : s < ${f(PART.pages)} ? 2. : s < ${f(PART.sheet)} ? 3. : s < ${f(PART.dream)} ? 4. : s < ${f(PART.rail)} ? 5. : s < ${f(PART.knit)} ? 6. : s < ${f(PART.blocks)} ? 7. : s < ${f(PART.lamp)} ? 8. : 1.; if (cut) D = 10.;
  vec4 big = nz(q * .017 + .3), mid = nz(q * .07), fine = nz(q * .31); float moonlit = 0.; vec3 line = vec3(.74, .68, .66); bool verge = kind > 1.5 && !cut;
  if (kind < .5 || cut || (verge && vMore.y < .5)) {
    float old = clamp(dot(c, vec3(.3, .6, .1)) / .135, .6, 1.2), room = half_ - off; old = mix(old, 1., on_(off - .16, .06 + e));
    if (D == 0.) {
      // A woven rug, soft and deep blue. Down the middle of it go the phases of the moon, one after the other.
      k = mix(vec3(.047, .062, .19), vec3(.075, .07, .235), big.g); float band = room - 1.6; k = mix(k, vec3(.17, .1, .25), on_(-(room - 2.9), .1 + e) * step(0., -(room - 2.9)));
      k = mix(k, vec3(.42, .33, .33), on_(abs(band) - .1, .06 + e) * .8 * wide); k = mix(k, vec3(.42, .33, .33), on_(abs(room - 2.9) - .06, .05 + e) * .6 * wide);
      float id = floor(vRoad.x / 23.), t = fract((id + .5) / 8. + .5); vec2 o = vec2(l, (fract(vRoad.x / 23.) - .5) * 23. / 1.7); if (vRoad.x > 8. || vRoad.x < -100.) { k = mix(k, vec3(.028, .035, .12), on_(length(o) - 3.6, .1 + e)); float m = phase_(o, 3., t, .06 + e); k = mix(k, vec3(.5, .42, .4) * (.8 + .4 * mid.r), m * .8); k = mix(k, vec3(.4, .32, .34), on_(abs(length(o) - 3.6) - .07, .05 + e) * .6);
        vec2 w = vec2(abs(l) - 6.3, o.y); k = mix(k, vec3(.42, .34, .36), star_(vec2(w.x, abs(w.y) - 4.), .62, .05 + e) * .8); }
      vec2 th = q * vec2(4.4, 3.4); float weave = sin(th.x * 3.14) * sin(th.y * 3.14 + floor(th.x) * 3.14); k *= (1. + .26 * weave * far) * (.7 + .3 * fine.r + .3 * mid.g); plush_ = 1.2; old = mix(old, 1., .55);
      if (verge) { float edge = off - half_; k = mix(vec3(.12, .06, .19), vec3(.17, .08, .22), big.r) * (.7 + .5 * fine.r) * (1. + .25 * weave * far); k = mix(k, vec3(.36, .27, .3), on_(abs(edge - 3.6) - .16, .08 + e) * .8); }
      moonlit = window_(vec2(s - 128. + l * .5, l + 1.), vec2(17., 9.), e);
    } else if (D == 1.) {
      // The floor of the room, blue of the night. First the moon falls on it, and at the end of the lap the stars of the night lamp.
      float w = 1.55, row = floor((l + 40.) / w), at = s / 13. + hs(vec2(row, 1.)), id = floor(at), g = min(fract((l + 40.) / w), 1. - fract((l + 40.) / w)) * w, u = min(fract(at), 1. - fract(at)) * 13., tone = hs(vec2(row, id)); vec4 n = nz(vec2(s * .04 + tone * 7., l * .7 + tone * 3.)); float ring = sin((l * 3. + n.r * 9. + tone * 20.)) * .5 + .5;
      k = mix(vec3(.085, .065, .135), vec3(.15, .105, .175), tone * .6 + n.g * .4); k *= .86 + .22 * mix(.5, ring, far) ; k *= .8 + .4 * big.g; k *= 1. - .62 * on_(min(g, u) - .03, .02 + e * .5) * far;
      if (s < 400.) { moonlit = max(window_(vec2(s - 268. + l * .45, l), vec2(16., 8.4), e), window_(vec2(s - 342. - l * .4, l), vec2(16., 7.2), e)); }
      else { vec2 d = vAt.xz - lamp_; float r = length(d); vec2 g2 = vec2((atan(d.y, d.x) + time * .022) * 9.5493, log(r) * 9.5493), ci = floor(g2); ci.x = mod(ci.x, 60.); vec2 p = fract(g2) - .5 - (vec2(hs(ci), hs(ci + 4.)) - .5) * .3; float b = .02 + e * 9.5 / r, st = star_(p, .24 + .08 * hs(ci + 2.), b) * step(.42, hs(ci + 7.)); add_ += vec3(.62, .33, .13) * st * .75 + vec3(.3, .13, .05) * exp(-dot(p, p) * 14.) * .3; }
      old = mix(old, 1., .3); if (verge) k *= .6;
    } else if (D == 2.) {
      // Below the bed: nearly black felt, and a constellation in paint that glows, which shows the way.
      k = mix(vec3(.026, .026, .085), vec3(.06, .036, .125), big.r) * (.7 + .6 * fine.r); float in_ = smoothstep(${f(PART.under)}, 418., s) * smoothstep(${f(PART.pages)}, 650., s); vec3 glow = vec3(.42, .72, .3);
      float w = 8.5, i0 = floor(vRoad.x / w); for (int j = -1; j < 2; j++) { float i = i0 + float(j); vec2 a = vec2(i * w + w * .5, (hs(vec2(i, 2.)) - .5) * 6.4), b = vec2(a.x + w, (hs(vec2(i + 1., 2.)) - .5) * 6.4), pa = q - a, ba = b - a; float h = clamp(dot(pa, ba) / dot(ba, ba), .1, .9), d = length(pa - ba * h); add_ += glow * on_(d - .03, .04 + e * .6) * .16 * in_ * wide; float r = length(pa * vec2(.75, 1.)), size = .26 + .16 * hs(vec2(i, 6.)); add_ += glow * (star_(pa * vec2(.7, 1.), size * 1.7, .04 + e) * .5 + exp(-r * r * 1.6) * .1) * in_; }
      vec2 cell = floor(q / 1.7), g = (fract(q / 1.7) - .5 - (vec2(hs(cell), hs(cell + 4.)) - .5) * .7) * 1.7; add_ += glow * on_(length(g) - .05, .03 + e * .4) * step(.62, hs(cell + 8.)) * (.6 + .4 * sin(time * .7 + hs(cell) * 40.)) * .3 * far * in_; plush_ = .8; old = mix(old, 1., .5); if (verge) k *= .8;
    } else if (D == 3.) {
      // A picture book that lies open. The paper is worn and warm, and every page is a night of its own.
      float B = 29.6, at = (s - ${f(PART.pages)}) / B, id = floor(at), u = (fract(at) - .5) * B, end = B * .5 - abs(u), fold = mod(id, 2.) < .5 ? B * .5 - u : B * .5 + u; k = vec3(.37, .29, .25) * (.86 + .2 * mid.g) * (.9 + .16 * fine.r * far);
      float rim = min(end - 1.5, room - 1.15) + (mid.r - .5) * .5; vec3 pic = page_(mod(id, 4.), vec2(l * 7. / half_, u / 2.25), .05 + e * .5); pic *= .84 + .3 * nz(q * vec2(.16, .22)).r; k = mix(k, pic, on_(-rim, .1 + e)); k *= 1. - .5 * exp(-fold * .7) + .1 * exp(-(fold - 2.6) * (fold - 2.6) * .7); k *= 1. - .5 * on_(end - .06, .04 + e);
      line = vec3(.11, .07, .14); old = mix(old, 1., .35); if (verge) k = vec3(.3, .23, .21) * (.7 + .3 * mid.g) * (1. - .3 * step(.5, fract(off * 3.)) * far);
    } else if (D == 4. || D == 5.) {
      // A sheet of old patches, paler than the quilt around it, puffed up between the stitches.
      float w = 7.4; vec2 t = vec2(s - ${f(PART.sheet)}, l + w * .5) / w, id = floor(t), g = (fract(t) - .5) * w, d = w * .5 - abs(g); float n = hs(id), edge = min(d.x, d.y); vec3 a = n < .27 ? vec3(.17, .15, .39) : n < .52 ? vec3(.33, .16, .28) : n < .77 ? vec3(.11, .19, .34) : vec3(.38, .26, .3); float pr = 0., kd = hs(id + 6.);
      if (kd < .3) { vec2 o = mod(g, 1.85) - .925; pr = on_(length(o) - .3, .05 + e); } else if (kd < .55) pr = on_(abs(fract((g.x + g.y) / 1.5) - .5) * 1.5 - .3, .05 + e) * .7; else if (kd < .75) pr = star_(g, 2.1, .08 + e); k = mix(a, a * 1.35 + vec3(.09, .07, .08), pr * wide * .75); vec2 puff = g / (w * .5); puff *= abs(puff); k *= 1. + dot(puff, vec2(-.2, .26)); float pucker = nz(vec2((d.x < d.y ? g.y : g.x) * .16, edge * .02) + id * .3).r; k *= (.5 + .5 * smoothstep(0., 1.5, edge + (pucker - .5) * 1.3)) * (.9 + .12 * mid.g + .12 * fine.r);
      float along = d.x < d.y ? g.y : g.x; k = mix(k, vec3(.55, .42, .4), on_(abs(edge - .42) - .05, .04 + e * .6) * step(fract(along / .92), .6) * far); k *= 1. - .5 * on_(edge - .03, .04 + e); plush_ = .5; old = mix(old, 1., .4); if (verge) k *= vec3(.62, .55, .72);
      // Closer to the cat the dream comes through it: clouds that drift, and stars far below them.
      float deep = smoothstep(${f(PART.dream - 46)}, ${f(PART.dream + 14)}, s + (nz(q * .035).r - .5) * 46.) * smoothstep(${f(PART.rail)}, ${f(PART.rail - 34)}, s + (nz(q * .035 + .4).r - .5) * 26.);
      if (deep > 0.) { vec2 p = vAt.xz; vec4 a1 = nz(p * .011 + time * vec2(.0035, .0015)), a2 = nz(p * .031 - time * vec2(.002, .004)); float body = a1.r * .66 + a2.g * .34, up = nz((p + vec2(2.2, -3.)) * .011 + time * vec2(.0035, .0015)).r * .66 + nz((p + vec2(1., -1.4)) * .031 - time * vec2(.002, .004)).g * .34, cl = smoothstep(.4, .56, body), lit = clamp((body - up) * 6. + .5, 0., 1.);
        vec3 sky = mix(vec3(.012, .016, .085), vec3(.05, .025, .15), a1.g), fog = mix(vec3(.13, .1, .34), vec3(.4, .27, .44), lit); vec2 cell = floor(q / 1.25), g3 = (fract(q / 1.25) - .5 - (vec2(hs(cell), hs(cell + 4.)) - .5) * .7) * 1.25; float tw = hs(cell + 8.); vec3 st = vec3(.8, .75, .95) * on_(length(g3) - .035 - .05 * step(.95, tw), .03 + e * .4) * step(.66, tw) * (.55 + .45 * sin(time * 1.1 + tw * 70.)) * far;
        k = mix(k, mix(sky, fog, cl), deep); add_ += (mix(sky * .6 + st * .8, fog * .16, cl)) * deep; plush_ *= 1. - deep; old = mix(old, 1., deep * .7); if (verge) k *= 1. - .25 * deep; }
    } else if (D == 6.) {
      // The rails of a wooden train: beech, two grooves, and pieces that fit into each other. Between the grooves every piece is painted, with a picture on it: in warm colours and without a frame, because a boost is blue and has one.
      vec4 n = nz(vec2(s * .02, l * .55)); float B = 14.4, u = (fract((s - ${f(PART.rail)}) / B) - .5) * B, tone = hs(vec2(floor((s - ${f(PART.rail)}) / B), 3.)); vec2 o = vec2(B * .5 - abs(u), l); k = mix(vec3(.28, .19, .17), vec3(.42, .3, .25), n.r * .4 + tone * .6); k *= .9 + .2 * nz(vec2(s * .11, l * 2.6)).g;
      float nth = floor((s - ${f(PART.rail)}) / B), n5 = mod(nth, 4.), in_ = on_(max(off - 1.72, abs(u) - B * .5 + 1.), .06 + e), m4 = mod(nth, 3.); vec3 dye = n5 < 1. ? vec3(.33, .19, .07) : n5 < 2. ? vec3(.34, .11, .15) : n5 < 3. ? vec3(.3, .14, .08) : vec3(.24, .11, .27); k = mix(k, dye * (.8 + .4 * n.r), in_ * .86); vec2 o2 = vec2(l, u / 1.9); float pic = m4 < 1. ? star_(o2, 1.35, .06 + e) : m4 < 2. ? on_(length(o2) - 1.2, .06 + e) * smoothstep(-.06 - e, .06 + e, length(o2 - vec2(.6, .3)) - 1.) : on_(min(length(o2 - vec2(-.55, .15)) - .62, min(length(o2 - vec2(.5, .2)) - .55, egg(o2 + vec2(0., .3), vec2(1.35, .55)))), .06 + e); k = mix(k, vec3(.5, .4, .33), pic * .85);
      vec3 outer = n5 < 1. ? vec3(.4, .25, .1) : n5 < 2. ? vec3(.12, .17, .34) : n5 < 3. ? vec3(.36, .14, .17) : vec3(.09, .21, .22); k = mix(k, outer, on_(abs(off - half_ + 1.5) - .42, .05 + e) * .7 * wide); float gr = abs(off - 2.55) - .5; k *= 1. - (.5 + .22 * smoothstep(-.5, .5, l > 0. ? off - 2.55 : 2.55 - off)) * on_(gr, .06 + e); k *= 1. + .3 * on_(abs(off - 3.12) - .07, .05 + e) * wide; float side = u > 0. ? B * .5 - u : -B * .5 - u, knob = min(length(vec2(side - 1.7, l)) - .85, max(abs(l) - .4, abs(side - .6) - .8)); float seam = min(abs(knob), abs(o.x) + step(abs(l), .4) * 9.); if (knob < 0. && abs(o.x) < .3) seam = 9.; k *= 1. - .8 * on_(seam - .09, .05 + e * .7) * wide; line = vec3(.85, .78, .7); moonlit = window_(vec2(s - 1492. + l * .7, l), vec2(17., 6.6), e) * .4; old = mix(old, 1., .25); if (verge) k *= vec3(.5, .42, .55);
    } else if (D == 7.) {
      // Knitting, with stitches as large as a wheel, in broad bands.
      float w = .8, col = l / w, x = fract(col) - .5, y = s / 1.15 - abs(x) * 1.15, row = floor(y), r = fract(y) - .5; float yarn = sqrt(max(0., 1. - pow(abs(abs(x) - .25) * 3.6, 2.))) * sqrt(max(0., 1. - pow(abs(r) * 1.9, 2.))); float b = mod(floor((row + .5) / 9.), 4.), stripe = step(mod(row, 9.), .5); vec3 a = b < 1. ? vec3(.29, .11, .2) : b < 2. ? vec3(.1, .14, .32) : b < 3. ? vec3(.31, .2, .22) : vec3(.2, .09, .33); float deco = mod(row, 9.) == 4. ? step(mod(floor(col), 4.), .5) : abs(mod(row, 9.) - 4.) == 1. ? step(mod(floor(col) + 1., 4.), 2.5) * step(.5, mod(floor(col) + 1., 4.) + .6) : 0.; a = mix(a, vec3(.4, .29, .34), max(stripe * .7, deco) * .55 * wide);
      k = a * mix(.74, .42 + .66 * yarn, far) * (.84 + .3 * mid.g); plush_ = .7; old = mix(old, 1., .4); if (verge) k *= vec3(.6, .55, .7);
    } else if (D == 8.) {
      // Blocks of painted wood. The paint is as old as the child's mother.
      float B = 10.5, at = (s - ${f(PART.blocks)}) / B, id = floor(at), u = (fract(at) - .5) * B, n = mod(id, 5.), r = min(B * .5 - abs(u), room + .6); vec3 a = n < 1. ? vec3(.14, .18, .33) : n < 2. ? vec3(.33, .15, .2) : n < 3. ? vec3(.36, .27, .2) : n < 4. ? vec3(.13, .23, .25) : vec3(.23, .15, .32); vec4 gr = nz(vec2(l * .035 + id, s * .6)); k = a * (.84 + .3 * gr.r); vec3 pale = vec3(.46, .37, .33) * (.85 + .25 * gr.g); k = mix(k, pale, on_(abs(r - 1.15) - .16, .06 + e) * .75 * wide);
      vec2 o = vec2(l, u / 1.5); float m = mod(id, 4.), sh = m < 1. ? on_(length(o) - 1.9, .06 + e) * smoothstep(-.06 - e, .06 + e, length(o - vec2(.95, .5)) - 1.6) : m < 2. ? star_(o, 2.2, .06 + e) : m < 3. ? on_(min(egg(o + vec2(0., .5), vec2(2.1, .9)), min(length(o - vec2(-.6, .3)) - 1., length(o - vec2(.7, .1)) - .8)), .06 + e) : on_(abs(length(o) - 1.5) - .35, .06 + e); k = mix(k, pale, sh * .75); k *= 1. - .6 * on_(B * .5 - abs(u) - .09, .06 + e); old = mix(old, 1., .3); if (verge) k *= .7;
    } else {
      // In the fort: a sheet with a faint check, that lies in folds.
      vec2 t = abs(fract(q / 1.9) - .5) * 1.9; float ck = on_(.45 - t.x, .05 + e) + on_(.45 - t.y, .05 + e); k = mix(vec3(.27, .2, .26), vec3(.13, .115, .26), mix(.5, ck * .5, wide)); float fo = nz(vec2(s * .021 + l * .012, l * .05 + s * .006)).r; k *= .55 + .85 * fo; k *= .9 + .2 * fine.r * far; plush_ = .4; line = vec3(.12, .08, .16); old = mix(old, 1., .5);
    }
    k *= mix(old, 1., .15);
    if (moonlit > 0.) { float leaf = nz(vAt.xz * .055 + vec2(sin(time * .35) * .02, 0.)).r; moonlit *= .45 + .75 * smoothstep(.35, .6, leaf); if (verge) moonlit *= .7; k = mix(k, k * vec3(1.5, 1.8, 2.3) + vec3(.02, .035, .07), moonlit * .8); add_ += (k * .5 + vec3(.02, .035, .075)) * vec3(.7, .85, 1.25) * moonlit; }
    if (kind < .5) {
      // Lines, by position and not by how light they are.
      float edge_ = on_(abs(off - half_ + .34) - .1, .03 + e * .5), lum = dot(c, vec3(.3, .6, .1)), start_ = step(0., vRoad.x) * step(vRoad.x, 2.4), grid = step(-92., vRoad.x) * step(vRoad.x, 0.) * smoothstep(.36, .5, lum);
      k *= 1. - .35 * on_(abs(off - half_ + .34) - .3, .1 + e); k = mix(k, line, edge_ * .95); k = mix(k, c, max(start_, grid)); add_ *= 1. - max(edge_, max(start_, grid)); plush_ *= 1. - max(start_, grid);
    }
    diffuseColor.rgb = k; roughnessFactor = D == 1. || D == 6. ? .62 : .95;
  }`;

// ---------------------------------------------------------------- materials

const made = new Map<string, THREE.Material>();
/** One material per kind of surface. `vOn` is what each point says about its place on it, and `glow_` is light that it gives. */
function surface(key: string, color: string): THREE.Material {
  let m = made.get(key); if (m) return m;
  m = patch(lamplit(solid({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide })), { key: `dream${key}`, uniforms: { noise: noiseUniform, time: clock }, head: `${WORLD} varying vec2 vOn; uniform sampler2D noise; uniform float time; vec3 glow_ = vec3(0.); vec4 nz(vec2 p) { return texture2D(noise, p); }\n${HEAD}`, move: "vOn = uv;", vertex: WORLD_AT, color, light: "totalEmissiveRadiance += glow_;" });
  made.set(key, m); return m;
}
const still = (y: Yard, b: Bag, key: string, color: string, shadow = false): THREE.Mesh => { const m = new THREE.Mesh(b.shape(y.light), surface(key, color)); m.receiveShadow = true; m.castShadow = shadow; m.matrixAutoUpdate = false; y.extra.push(m); return m; };

// ---------------------------------------------------------------- what hangs over the start

/** The mobile of the child, low over the first straight: a moon that is asleep already, a planet, a star and a cloud. All of it sways a little. */
export function sleepyMoon(y: Yard, top: number): void {
  const s = new Soft(), at = (m: number, lat: number, up: number): V3 => { const p = y.at(m, lat, up); return [p.x, p.y, p.z]; }, dark = () => "#4a3550", thread = (p: V3) => s.limb([p, [p[0], (p[1] + top) / 2, p[2]], [p[0], top, p[2]]], () => 0.16, { colour: () => "#a79ac8", glow: 0.1 }, 4, 3);
  { const [x, h, z] = at(150, 5, 24), R = 8.6, roll = 0.28, P = (a: number, r: number, out: number): V3 => { const u = r * Math.sin(a), v = r * Math.cos(a); return [x + out, h + u * Math.cos(roll) - v * Math.sin(roll), z + v * Math.cos(roll) + u * Math.sin(roll)]; };
    s.limb(Array.from({ length: 13 }, (_, i) => P(0.72 + (i / 12) * 4.84, R, 0)), (t) => 0.5 + 5 * Math.sin(Math.PI * t) ** 1.25, { colour: (u, v, p) => mix("#e9cf92", "#b9748a", (h - p[1] - 1) / 15), glow: 0.26 }, 26, 60);
    // The face, on the side that you come from.
    const on = (up: number, side: number, r = 5.35): V3 => { const d = Math.min(1, Math.hypot(up, side) / r); return P(Math.PI - up / R, R - side * 0.98, -Math.sqrt(1 - d * d) * r); };
    for (const e of [-1, 1]) { s.limb([on(1.5, e * 2 - 1.05), on(0.85, e * 2 - 0.55), on(0.7, e * 2), on(0.85, e * 2 + 0.55), on(1.5, e * 2 + 1.05)], () => 0.36, { colour: dark, glow: 0.05 }, 6, 12); s.ball(on(-0.9, e * 3.1, 5.3), [0.3, 0.75, 0.95], { colour: () => "#e88f86", glow: 0.35 }, 12, 8); }
    s.limb([on(-1.6, -1), on(-2.2, -0.4), on(-2.2, 0.4), on(-1.6, 1)], () => 0.24, { colour: dark, glow: 0.05 }, 6, 10); thread(P(1.75, R + 3.6, 0));
    // A nightcap, of course.
    y.light.add(x - 6, h, z, "#ffe2a8", 1.5, 60); }
  { const p = at(84, -15, 25); s.ball(p, [4, 4, 4], { colour: (u, v) => mix("#6d74b8", "#a88fc4", 0.5 + 0.5 * Math.sin(v * 26 + Math.sin(u * 12.6) * 0.6)), glow: 0.22 }, 30, 20); s.surface(44, 6, (u, v) => { const a = -u * 6.28319, b = v * 6.28319, r = 6.3 + Math.cos(b) * 1.15, x = Math.cos(a) * r, z = Math.sin(a) * r, h = Math.sin(b) * 0.22; return [p[0] + x, p[1] + h + x * 0.22 + z * 0.3, p[2] + z]; }, { colour: () => "#e0b89a", glow: 0.25 }); thread([p[0], p[1] + 3.8, p[2]]); }
  { const p = at(58, 10, 17); s.ball(p, [1.5, 4, 4], { colour: () => "#e9c78e", glow: 0.35 }, 50, 14, (d) => { const a = Math.atan2(d[2], d[1]), r = Math.hypot(d[1], d[2]), t = Math.abs((((a / 6.28319) * 5 + 10) % 1) - 0.5) * 2; return 1 - (1 - (0.5 + 0.5 * t ** 1.4)) * r; }); thread([p[0], p[1] + 3.4, p[2]]); }
  { const p = at(204, -8, 21), w = { colour: (u: number, v: number) => mix("#8f86c4", "#d9d0f0", v), glow: 0.22 }; for (const [a, h, r] of [[-4.6, -0.6, 2.8], [-1.4, 0.8, 3.8], [2.4, 0.4, 3.3], [5.4, -0.8, 2.3]]) s.ball([p[0], p[1] + h, p[2] + a], [r * 0.8, r * 0.82, r], w, 20, 14); thread([p[0], p[1] + 4, p[2] - 1.4]); }
  const c = at(130, 0, 0), m = s.mesh(y.light, { centre: [c[0], top, c[2]], shadow: false }); y.extra.push(m); y.moving.push((time) => { m.rotation.set(Math.sin(time * 0.31) * 0.012, 0, Math.sin(time * 0.23 + 1) * 0.01); });
}

/** Sheep that jump over the road, one after the other, and never stop. */
export function sheep(y: Yard, high: (x: number, z: number) => number): void {
  const s = new Soft(), wool = (d: V3) => 1 + 0.09 * Math.sin(d[0] * 9 + 1) * Math.sin(d[1] * 9) + 0.08 * Math.sin(d[2] * 10 + d[0] * 5), dark = { colour: () => "#57507e", glow: 0.12 };
  s.ball([0, 0, 0], [3.3, 2.4, 2.4], { colour: (u, v) => mix("#8d86c8", "#f3e6ee", v * 1.3 - 0.1), glow: 0.34, tufts: 260, long: 0.6 }, 26, 18, wool); s.ball([3.5, 1.3, 0], [1.35, 1.1, 0.95], dark, 16, 12); s.ball([3, 2.15, 0], [0.95, 0.7, 0.95], { colour: () => "#f3e6ee", glow: 0.34 }, 12, 8); s.ball([-3.3, 0.7, 0], [0.7, 0.6, 0.6], { colour: () => "#e6dcf0", glow: 0.3 }, 10, 8);
  for (const e of [-1, 1]) { s.ball([2.9, 1.5, e * 1.35], [0.35, 0.28, 0.75], dark, 10, 8); s.limb([[4.25, 1.65, e * 0.62], [4.4, 1.45, e * 0.7], [4.45, 1.6, e * 0.5]], () => 0.09, { colour: () => "#fff3dc", glow: 0.8 }, 5, 6); s.limb([[1.9, -1.5, e * 1.1], [3, -2.5, e * 1.1], [4.2, -2.7, e * 1.1]], (t) => 0.42 - t * 0.1, dark, 8, 8); s.limb([[-1.9, -1.5, e * 1.1], [-3.2, -2.3, e * 1.1], [-4.4, -2.2, e * 1.1]], (t) => 0.42 - t * 0.1, dark, 8, 8); }
  const one = s.mesh(y.light, { shadow: false }), N = 3, all = new THREE.InstancedMesh(one.geometry, fur(), N), o = new THREE.Object3D(), mid = y.at(SHEEP, 0), W = 30; all.frustumCulled = false; y.extra.push(all);
  const ends = [-1, 1].map((e) => { const q = y.at(SHEEP, e * W); return high(q.x, q.z) + 2.6; }), top = mid.y + 15.5;
  y.moving.push((time) => { for (let i = 0; i < N; i++) { const t = (time * 0.085 + i / N) % 1, u = t * 2 - 1, lat = -u * W, base = ends[0] + (ends[1] - ends[0]) * (0.5 - u * 0.5), h = base + (top - base) * (1 - u * u) ** 0.75; o.position.set(mid.x - Math.sin(mid.turn) * lat + Math.cos(mid.turn) * (i % 2) * 5, h, mid.z + Math.cos(mid.turn) * lat); o.rotation.set(0, -mid.turn + Math.PI / 2, -u * 0.62, "YXZ"); o.scale.setScalar(1.25 * Math.min(1, (1 - Math.abs(u)) * 9)); o.updateMatrix(); all.setMatrixAt(i, o.matrix); } all.instanceMatrix.needsUpdate = true; });
  y.looking.push((camera) => { all.visible = (camera.position.x - mid.x) ** 2 + (camera.position.z - mid.z) ** 2 < 240 ** 2; });
}

// ---------------------------------------------------------------- the village below the bed

/** How large a house is for so many windows. */
const wideOf = (cols: number) => cols * 3 + 1, highOf = (rows: number) => 1.4 + rows * 2.7;
/** Houses made of boxes, with windows cut out of them and drawn on with a felt pen. All of them are one shape. */
export class Village {
  private bag = new Bag();
  house(x: number, floor: number, z: number, turn: number, cols: number, deep: number, rows: number, color: string, roof: string): void {
    const b = this.bag, W = wideOf(cols) / 2, D = wideOf(deep) / 2, H = highOf(rows), R = 2.1, c = Math.cos(turn), s = Math.sin(turn), style = (b.n / 4) % 7 | 0, P = ([a, h, d]: V3): V3 => [x + a * c - d * s, floor + h, z + a * s + d * c];
    const face = (q: readonly V3[], n: V3, code: number, uv: readonly (readonly [number, number])[], col: string, up = 0) => { const [nx, , nz] = [n[0] * c - n[2] * s, 0, n[0] * s + n[2] * c], i = q.map((p, j) => b.point(...P(p), nx, n[1], nz, rgb(col), 1, uv[j][0] + code * 100, uv[j][1] + up, 0)); for (let j = 1; j < i.length - 1; j++) b.index.push(i[0], i[j], i[j + 1]); };
    const wall = (half: number, code: number, at: (a: number, h: number) => V3, n: V3, gable = false) => face([at(-half, 0), at(half, 0), at(half, H), ...(gable ? [at(0, H + R)] : []), at(-half, H)], n, code, [[-half, 0], [half, 0], [half, H], ...(gable ? [[0, H + R] as const] : []), [-half, H]], color);
    const code = (n: number, door: number) => rows - 1 + n * 4 + door * 64 + style * 128; wall(W, code(cols, 1), (a, h) => [a, h, D], [0, 0, 1]); wall(W, code(cols, 0), (a, h) => [-a, h, -D], [0, 0, -1]); wall(D, code(deep, 1), (a, h) => [W, h, -a], [1, 0, 0], true); wall(D, code(deep, 0), (a, h) => [-W, h, a], [-1, 0, 0], true);
    for (const e of [-1, 1]) { const o = 0.9, y0 = H - (o * R) / D; face([[-W - o, y0, e * (D + o)], [W + o, y0, e * (D + o)], [W + o, H + R, 0], [-W - o, H + R, 0]], [0, 0.93, e * 0.36], style, [[-W, 0], [W, 0], [W, D], [-W, D]], roof, 1000); }
  }
  /** A box with both ends cut out, as a gate over the road, from `from` to `to`. */
  gate(y: Yard, from: number, to: number, high: number): void {
    const b = this.bag, col = rgb("#b98a5e"), N = 4, line = (s: number): [V3, number][] => { const L = -(y.wall(s, -1) + 0.7), R = y.wall(s, 1) + 0.7, p = (lat: number, up: number): V3 => { const q = y.at(s, lat); return [q.x, up, q.z]; }; return [[p(L, -0.3), 0], [p(L, high), high], [p(R, high), high + R - L], [p(R, -0.3), high * 2 + R - L]]; };
    for (let i = 0; i < N; i++) { const a = line(from + ((to - from) * i) / N), c = line(from + ((to - from) * (i + 1)) / N), sa = ((to - from) * i) / N, sc = ((to - from) * (i + 1)) / N; for (let j = 0; j < 3; j++) { const n: V3 = j === 1 ? [0, -1, 0] : [0, 0.1, j ? -1 : 1], q = [b.point(...a[j][0], ...n, col, 1, sa, 2000 + a[j][1], 0), b.point(...c[j][0], ...n, col, 1, sc, 2000 + c[j][1], 0), b.point(...c[j + 1][0], ...n, col, 1, sc, 2000 + c[j + 1][1], 0), b.point(...a[j + 1][0], ...n, col, 1, sa, 2000 + a[j + 1][1], 0)]; b.index.push(q[0], q[1], q[2], q[0], q[2], q[3]); } }
    // The front, with a skyline of paper around the hole.
    for (const [s, e] of [[from, -1], [to, 1]] as const) { const m = y.at(s, 0), L = y.wall(s, -1) + 0.7, R = y.wall(s, 1) + 0.7, p = (lat: number, up: number): V3 => { const q = y.at(s, lat); return [q.x, up, q.z]; }, n: V3 = [Math.cos(m.turn) * e, 0, Math.sin(m.turn) * e]; for (const [x0, x1, y0, y1] of [[-L - 7, -L, -0.3, high + 1.1], [R, R + 7, -0.3, high + 1.1], [-L, R, high, high + 1.1]]) { const q = ([[x0, y0], [x1, y0], [x1, y1], [x0, y1]] as const).map(([u, v]) => b.point(...p(u, v), ...n, col, 1, u, 3000 + v, 0)); b.index.push(q[0], q[1], q[2], q[0], q[2], q[3]); } }
  }
  mesh(y: Yard): void {
    const all = still(y, this.bag, "village", `
      float e = fwidth(vOn.x) * .5 + fwidth(vOn.y) * .5 + .01, far = 1. - smoothstep(.15, .8, e); vec3 k = diffuseColor.rgb; vec4 n = nz(vOn * .043), n2 = nz(vOn * .21);
      if (vOn.y > 1900.) {
        // The gate: dark inside, with stars cut out of it.
        bool front = vOn.y > 2900.; vec2 q = vOn - vec2(0., front ? 3000. : 2000.), cell = floor(q / 3.1), g = (fract(q / 3.1) - .5 - (vec2(hs(cell), hs(cell + 4.)) - .5) * .4) * 3.1; float st = star_(g, .5 + .5 * hs(cell + 3.), .03 + e) * step(.3, hs(cell + 8.)); k *= front ? 1. : .55; k *= .8 + .4 * n.r + .07 * sin(q.x * 9.) * far;
        glow_ = (vec3(1., .62, .25) * st * .9 + vec3(.5, .22, .07) * exp(-dot(g, g) * .8) * step(.3, hs(cell + 8.)) * .12); k *= 1. - st * .6; if (front) { k *= 1. - .5 * on_(abs(q.y - 11.4) - .06, .05 + e); }
      } else if (vOn.y > 900.) {
        // The roof: a lid, with tiles drawn on it in rows.
        vec2 q = vec2(mod(vOn.x + 50., 100.) - 50., vOn.y - 1000.); float row = floor(q.y / 1.1); vec2 g = vec2(fract(q.x / 1.5 + .5 * mod(row, 2.)) - .5, fract(q.y / 1.1)); float d = abs(length(g * vec2(1.5, 1.1) - vec2(0., 1.1)) - .85); k *= (.75 + .5 * n.r) * mix(.82, 1. - .45 * on_(d - .05, .05 + e), far) * (.85 + .3 * hs(vec2(row, floor(q.x / 1.5 + .5 * mod(row, 2.))))); k *= 1. - .5 * on_(q.y - .12, .05 + e);
      } else {
        float code = floor((vOn.x + 50.) / 100.), x = vOn.x - code * 100., y = vOn.y, rows = mod(code, 4.) + 1., cols = mod(floor(code / 4.), 16.), door = mod(floor(code / 64.), 2.), seed = floor(vAt.x * .02) + floor(vAt.z * .02) * 7. + code;
        k *= (.68 + .5 * n.r) * (1. + .06 * sin(x * 12.) * far); k *= 1. - .35 * on_(abs(y - 1.4 - rows * 2.7) - .06, .05 + e); k *= mix(.6, 1., smoothstep(0., 2.5, y));
        vec2 at = vec2((x + cols * 1.5) / 3., (y - 1.) / 2.7), id = floor(at), g = (fract(at) - .5) * vec2(3., 2.7) + (n2.rg - .5) * .16; bool in_ = id.x >= 0. && id.x < cols && id.y >= 0. && id.y < rows; float h = hs(id + seed);
        if (in_) {
          bool gate = door > .5 && id.y < .5 && id.x == floor(cols * .5); vec2 size = gate ? vec2(.85, 1.25) : vec2(.78, .85); if (gate) g.y += .45; float d = max(abs(g.x) - size.x, abs(g.y) - size.y); if (hs(vec2(seed, 5.)) > .6 || gate) d = max(d, length(vec2(g.x, max(0., g.y - size.y + size.x))) - size.x); float hole = on_(d, .02 + e), pen = on_(abs(d - .16) - .055, .04 + e), bar = gate ? 0. : max(on_(abs(g.x) - .06, .02 + e), on_(abs(g.y) - .06, .02 + e)), lit = gate ? .55 : step(.24, h) * (.75 + .6 * hs(id + seed + 3.)); lit *= .94 + .06 * sin(time * (1. + h) + h * 50.);
          vec3 warm = h > .92 ? vec3(.45, .95, .4) : mix(vec3(1., .5, .15), vec3(1., .72, .34), hs(id + seed + 7.)); float cur = gate ? 0. : smoothstep(.35, .7, abs(g.x)) * .5; k *= 1. - .75 * pen; k = mix(k, gate ? vec3(.2, .06, .05) : vec3(.05, .035, .09), hole); glow_ = warm * hole * lit * (1. - bar * .85) * (gate ? .16 : .85 - cur) * mix(.7, 1., smoothstep(-.9, .5, g.y)); if (gate) glow_ += vec3(1., .75, .4) * on_(length(g - vec2(0., .62)) - .26, .03 + e) * .8; glow_ += warm * exp(-max(d, 0.) * 2.2) * lit * .07;
        }
      }
      diffuseColor.rgb = k;`);
    // From the end of the lap nobody can see below the bed.
    y.looking.push((camera) => { all.visible = (camera.position.x - 60) ** 2 + (camera.position.z - 165) ** 2 < 270 ** 2; });
  }
}

// ---------------------------------------------------------------- the fort

/** A tent of sheets over the shortcut, held up by whatever there was. Torches inside throw animals on it. */
export function* tent(y: Yard, p: Path, from: number, to: number): Generator<void, void, void> {
  const b = new Bag(), N = Math.round((to - from) / 1.6), M = 22, col = rgb("#ffffff");
  const line = (s: number): V3[] => { const near = Math.abs(((s - from) / 11 + 0.5) % 1 - 0.5) * 2, out: V3[] = []; for (let j = 0; j <= M; j++) { const v = (j / M) * 2 - 1, a = Math.abs(v), side = Math.sign(v) || 1, W = y.wall(s, side, p) + 0.95; const lat = side * (a < 0.5 ? a * 2 * W * 0.86 : W * (0.86 + 0.16 * (a - 0.5) * 2)), h = a < 0.5 ? 10.6 - (a * 2) ** 1.7 * 3.4 : 7.2 - (a - 0.5) * 2 * 8.4, sag = (1 - near) * 1.1 * Math.max(0, 1 - a * 1.6), q = y.at(s, lat, 0, p); out.push([q.x, heightAt(p, s, 0) + h - sag + 0.12 * Math.sin(s * 1.9 + v * 5) * a, q.z]); } return out; };
  const rows: V3[][] = []; for (let i = 0; i <= N; i++) { if (i % 12 === 0) yield; rows.push(line(from + ((to - from) * i) / N)); }
  for (let i = 0; i <= N; i++) { let arc = 0; const r = rows[i], half: number[] = [0]; for (let j = 1; j <= M; j++) half.push((arc += Math.hypot(r[j][0] - r[j - 1][0], r[j][1] - r[j - 1][1], r[j][2] - r[j - 1][2]))); for (let j = 0; j <= M; j++) { const a = rows[Math.max(0, i - 1)][j], c = rows[Math.min(N, i + 1)][j], d = r[Math.max(0, j - 1)], e = r[Math.min(M, j + 1)], u = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], v = [e[0] - d[0], e[1] - d[1], e[2] - d[2]], n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...n) || 1; b.point(...r[j], n[0] / l, n[1] / l, n[2] / l, col, 1, ((to - from) * i) / N, half[j] - half[M >> 1], 0); } }
  for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) { const a = i * (M + 1) + j, c = a + M + 1; b.index.push(a, c, c + 1, a, c + 1, a + 1); }
  still(y, b, "tent", `
    float s = vOn.x, a = vOn.y, e = fwidth(s) * .5 + fwidth(a) * .5 + .01, far = 1. - smoothstep(.2, 1., e), B = 18., id = floor(s / B), u = (fract(s / B) - .5) * B, n = mod(id, 4.); vec4 nn = nz(vOn * vec2(.03, .05)); vec3 base = vec3(.5, .4, .37), dye = n < 1. ? vec3(.24, .2, .38) : n < 2. ? vec3(.42, .22, .27) : n < 3. ? vec3(.18, .25, .38) : vec3(.4, .3, .19); float pr;
    if (n < 1.) pr = on_(abs(fract(a / 2.6) - .5) * 2.6 - .5, .04 + e); else if (n < 2.) { vec2 q = vec2(s, a) / 2.7; q.x += .5 * mod(floor(q.y), 2.); pr = star_((fract(q) - .5) * 2.7, .75, .04 + e); } else if (n < 3.) pr = .5 * on_(abs(fract(a / 2.2) - .5) * 2.2 - .5, .04 + e) + .5 * on_(abs(fract(s / 2.2) - .5) * 2.2 - .5, .04 + e); else { vec2 q = vec2(s, a) / 2.; q.x += .5 * mod(floor(q.y), 2.); pr = on_(length(fract(q) - .5) * 2. - .42, .04 + e); }
    vec3 k = mix(base, dye, pr * .85) * (.5 + .7 * nn.r) * vec3(.62, .56, .8); float hem = B * .5 - abs(u); k *= 1. - .4 * on_(abs(hem - .5) - .04, .03 + e) * step(.45, fract(a * 1.6)) * far; k *= 1. - .55 * on_(hem - .06, .05 + e);
    // The torches: a round of light on one side and then on the other, drawn long, because you drive past it.
    float side = mod(id, 2.) < .5 ? 1. : -1.; vec2 p = vec2(u / 1.7, 6.7 - a * side + .1 * sin(time * .7)); float r = length(p), spot = smoothstep(5.2, 4.7, r), an = mod(id, 5.), t = time * .8 + id; vec2 m = p - vec2(.25 * sin(t * .6), -.4); float d;
    if (an < 1.) { d = min(egg(m - vec2(-.6, -1.3), vec2(1.6, 1.35)), length(m - vec2(1.25, .3)) - 1.15); vec2 q = m - vec2(1.05, 2.1); float w = .16 + .1 * sin(t); d = min(d, min(egg(mat2(cos(w), sin(w), -sin(w), cos(w)) * q, vec2(.42, 1.7)), egg(mat2(.94, .34, -.34, .94) * (q + vec2(.75, .1)), vec2(.42, 1.6)))); d = min(d, length(m - vec2(-1.95, -1.1)) - .55); }
    else if (an < 2.) { float fl = .5 * sin(t * 1.6); vec2 w = vec2(abs(m.x), m.y - abs(m.x) * (.35 + fl * .5)); d = min(egg(w - vec2(1.9, .2), vec2(1.9, .75)), egg(m, vec2(.5, 1.2))); d = min(d, length(m - vec2(0., 1.3)) - .5); }
    else if (an < 3.) { d = min(length(m - vec2(-.4, .1)) - 1.6, egg(m - vec2(.3, -1.5), vec2(2.7, .55))); d = max(d, -(abs(length(m - vec2(-.3, .2)) - .9) - .1)); d = min(d, min(length(m - vec2(2.6, -.8)) - .55, max(abs(m.x - 2.6 - (m.y + .4) * .25) - .1, abs(m.y) - .75))); }
    else if (an < 4.) { d = min(egg(m - vec2(-.9, -.1), vec2(1.9, 1.45)), length(m - vec2(1.2, .6)) - 1.05); vec2 q = m - vec2(2.2, -.6); d = min(d, abs(length(q - vec2(.2, .0)) - 1.) - .22 + step(0., q.y - .9) * 3.); d = min(d, max(abs(abs(m.x + .9) - 1.1) - .4, abs(m.y + 1.6) - .9)); }
    else { float jaw = .2 + .18 * sin(t * 1.3); d = min(length(m - vec2(-.7, .1)) - 1.35, min(egg(m - vec2(1., .25), vec2(1.7, .55)), egg(mat2(cos(jaw), -sin(jaw), sin(jaw), cos(jaw)) * (m - vec2(.7, -.6)), vec2(1.5, .36)))); d = min(d, max(abs(m.x + 1.2) * 1.9 + m.y - 2.5, .8 - m.y)); d = min(d, max(abs(m.x + .2) * 1.9 + m.y - 2.3, .8 - m.y)); d = min(d, egg(m - vec2(-1.5, -1.9), vec2(1., 1.5))); }
    float dark = smoothstep(.16 + e, -.12 - e, d); vec3 torch = mix(vec3(1., .5, .19), vec3(1., .74, .42), smoothstep(5., 0., r)); glow_ = k * torch * (spot * 2.1 * (1. - .97 * dark) + .05 + .3 * exp(-r * .3)); k *= 1. - .85 * dark * spot; diffuseColor.rgb = k;`, false);
}

// ---------------------------------------------------------------- the wardrobe

/** The front of the wardrobe, painted with a night of its own, and with a mirror. Its middle is at `x`, and it looks towards lower z. */
export function wardrobe(y: Yard, x: number, floor: number, z: number, wide: number, high: number): void {
  const b = new Bag(), i = ([[1, 0], [-1, 0], [-1, 1], [1, 1]] as const).map(([a, h]) => b.point(x + (a * wide) / 2, floor + h * high, z, 0, 0, -1, rgb("#ffffff"), 1, (-a * wide) / 2, h * high, 0)); b.index.push(i[0], i[1], i[2], i[0], i[2], i[3]);
  still(y, b, "wardrobe", `
    vec2 q = vOn; float side = q.x > 0. ? 1. : -1., e = fwidth(q.x) + fwidth(q.y) + .05; vec2 o = vec2(abs(q.x) - ${f(wide / 4)}, q.y - ${f(high / 2)}); vec4 n = nz(vec2(q.x * .05, q.y * .006)); vec3 k = mix(vec3(.105, .085, .24), vec3(.16, .115, .3), n.r); vec2 d = abs(o) - vec2(${f(wide / 4 - 7)}, ${f(high / 2 - 9)}); float m = max(d.x, d.y);
    k *= 1. - .4 * on_(abs(m) - .5, .3 + e); k = mix(k, vec3(.42, .3, .26), on_(abs(m + 2.4) - .45, .2 + e) * .8);
    if (m < -3.) { float h = q.y / ${f(high)}; k = mix(vec3(.2, .11, .23), vec3(.035, .04, .15), smoothstep(.1, .75, h)) * (.8 + .4 * n.g); vec2 cell = floor(q / 9.), g = (fract(q / 9.) - .5 - (vec2(hs(cell), hs(cell + 4.)) - .5) * .5) * 9.; float st = star_(g, .7 + 1.5 * hs(cell + 2.), .1 + e) * step(.45, hs(cell + 6.)) * smoothstep(.3, .5, h); k = mix(k, vec3(.55, .43, .3), st * .85);
      if (side < 0.) { vec2 p = o - vec2(1., 34.); float c = on_(length(p) - 13., .2 + e) * smoothstep(-.2 - e, .2 + e, length(p - vec2(-6., 3.)) - 11.); k = mix(k, vec3(.6, .47, .3), c); glow_ = vec3(.4, .28, .14) * c * .35; }
      for (int j = 0; j < 3; j++) { float w = float(j), hill = 44. - w * 13. + (7. - w) * sin(q.x * (.05 + w * .021) + w * 2.4 + 1.); k = mix(k, mix(vec3(.12, .1, .27), vec3(.05, .055, .16), w / 2.), on_(q.y - hill, .2 + e)); } }
    diffuseColor.rgb = k;`);
}
