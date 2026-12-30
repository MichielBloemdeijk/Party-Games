import * as THREE from "three";
import { clock, patch } from "../../../../core/client/shade.ts";
import type { Yard } from "./parts.ts";

// The road of Loop Island, painted over the tarmac by the shader of the road itself. Damp boards of the pier that mirror the wheel and the lamps, the striped
// floor of a circus where the tents are, plates of painted steel in the helter-skelter, on the ramp and in the bowl, the floor of a carousel in between, and
// grey old planks on the shortcut. Only for Max: `patch` does nothing on Low.

const f = (n: number) => n.toFixed(2), g5 = (n: number) => n.toFixed(5);
/** Where one changes into the other: at the foot of the climb, at the tower, at the arches, in the leap, before the bowl and at the last arch. */
const ROAD = { circus: 165, tower: 352, floor: 812, ramp: 1230, tents: 1355, bowl: 1600, pier: 1930 } as const;
/** The wheel over the start straight, as `wheel` in funfair.ts builds it. */
const WHEEL = { s: 92, high: 34, r: 25, speed: 0.16 } as const;

/** Two pictures of 512 by 512: the round floor of a carousel, and a star in a ring. Around them there is nothing. */
function signs(): THREE.CanvasTexture {
  const c = document.createElement("canvas"); c.width = 1024; c.height = 512; const g = c.getContext("2d")!;
  const disc = (r: number, color: string) => { g.fillStyle = color; g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill(); };
  const star = (n: number, R: number, r: number, color: string, turn = 0) => { g.fillStyle = color; g.beginPath(); for (let i = 0; i < n * 2; i++) { const a = (i / n) * Math.PI - Math.PI / 2 + turn, q = i % 2 ? r : R; g.lineTo(Math.cos(a) * q, Math.sin(a) * q); } g.fill(); };
  g.translate(256, 256); disc(248, "#d9a95a"); disc(236, "#6d2038");
  for (let i = 0; i < 16; i++) { g.fillStyle = i % 2 ? "#a33a4c" : "#d8c39a"; g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, 212, ((i - 0.5) / 8) * Math.PI, ((i + 0.5) / 8) * Math.PI); g.fill(); }
  for (let i = 0; i < 32; i++) { const a = (i / 16) * Math.PI; g.fillStyle = "#d9a95a"; g.beginPath(); g.arc(Math.cos(a) * 224, Math.sin(a) * 224, 6, 0, 7); g.fill(); }
  disc(118, "#d9a95a"); disc(109, "#24466a"); star(8, 100, 44, "#d8c39a", Math.PI / 8); star(8, 62, 30, "#c8903f"); disc(17, "#6d2038");
  g.translate(512, 0); disc(236, "#d9a95a"); disc(222, "#2b2f63"); star(5, 204, 84, "#dcc79e"); star(5, 150, 62, "#a33a4c");
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

export function pierRoad(y: Yard): THREE.Object3D {
  const mark = new THREE.Object3D(); let done = false; mark.matrixAutoUpdate = false; const a = y.at(50, 0).turn;
  y.moving.push(() => { if (done || !mark.parent) return; done = true; const signs_ = { value: signs() }; mark.parent.traverse((o) => { const m = (o as THREE.Mesh).material as THREE.Material | undefined; if (m && !Array.isArray(m) && (m.userData.patches as string[] | undefined)?.some((k) => k.startsWith("road0"))) patch(m, {
    key: "funfairroad", uniforms: { signs_, time: clock }, head: "uniform sampler2D signs_; uniform float time; vec3 mirror_ = vec3(0.);", rough: PAINT(y.t.length, a), light: "totalEmissiveRadiance += mirror_;",
  }); }); });
  return mark;
}
const PAINT = (L: number, turn: number) => `
  float s = vRoad.x, l = vRoad.y, half_ = vRoad.z, kind = vRoad.w, S = s < 0. ? s + ${f(L)} : s, a = abs(l); vec2 q = vec2(s, l), gx = dFdx(q), gy = dFdy(q); float es = fwidth(s) + .002, el = fwidth(l) + .002, e = es + el, close_ = 1. - smoothstep(.03, .35, e), show = 1. - smoothstep(.12, .8, es), showl = 1. - smoothstep(.1, .6, el);
  vec3 was = diffuseColor.rgb, c = was; vec4 n = nz(q * .017), m = nz(q * .11), g = nz(q * .63); bool lap = half_ > 4.6, drive = kind < .5 || kind > 2.5;
  float off = l - vMore.x, t1 = (abs(off) - .85) / .45, worn = lap ? clamp((exp(-t1 * t1) * .5 + exp(-off * off / 9.) * .26) * (.35 + .65 * vMore.y), 0., .6) : 0.; roadR = 0.;
  if (!lap || !drive) {
    if (drive || kind > 1.5) {
      // Planks across, silver from salt and sun, some of them newer. Beside the lap they keep the colour of the pier, and the stripes of an open edge stay.
      float b = s / (lap ? .46 : .62), i = floor(b), k = min(fract(b), 1. - fract(b)), tone = mix(.5, rnd(vec2(i, 5.)), show); vec3 wood = mix(vec3(.15, .118, .105), vec3(.33, .275, .235), tone * .75 + m.g * .25) * (.8 + .4 * nz(vec2(s * 1.4, l * .13)).g);
      if (!lap) { wood = mix(wood, vec3(.36, .2, .1), step(.86, rnd(vec2(i, 11.))) * show * .7); float nail = smoothstep(.07 + e, .03, length(vec2((fract(b) - .5) * .62, a - half_ + .75))); wood *= 1. - .7 * nail * close_; c = wood; } else c = was * (.85 + .3 * tone);
      c *= 1. - .62 * smoothstep(.1 + es, .03, k) * show; roadG = .2;
      if (drive) { float line = smoothstep(.1 + el, .1 - el, abs(a - half_ + .34)) * (.75 + .25 * m.g); c = mix(c, lineC * .9, line); }
    }
  } else {
    float grid_ = step(-92., s) * step(s, 6.), line = smoothstep(.12 + el * .6, .1 - el * .4, abs(a - half_ + .34)) * (.82 + .18 * m.g), rim_ = half_ - a; if (grid_ > .5) line = max(line, smoothstep(.42, .6, dot(was, vec3(.3333))) * step(.12 + el, a));
    if (S < ${f(ROAD.circus)} || S > ${f(ROAD.pier)}) {
      // Long boards of a pier with tar between them, varnished many summers ago, and damp from the sea.
      float z = l / .74, j = floor(z), o = S / 9.2 + rnd(vec2(j, 2.)), i = floor(o), side = min(fract(z), 1. - fract(z)) * .74, end_ = min(fract(o), 1. - fract(o)) * 9.2, tone = rnd(vec2(i, j + 20.));
      c = mix(vec3(.08, .036, .022), vec3(.265, .13, .062), mix(.5, tone, showl) * .6 + nz(vec2(s * .045, l * 1.1 + tone * 7.)).g * .4) * (.84 + .32 * mix(.5, nz(vec2(s * .16, l * 2.6)).r, close_));
      float tar = max(smoothstep(.055 + el * .7, .02, side) * showl, smoothstep(.05 + es * .7, .02, end_) * show); c *= 1. - .72 * tar;
      float bald = smoothstep(.52, .7, n.b * .45 + m.r * .55); c = mix(c, vec3(.25, .185, .145) * (.8 + .4 * g.g), bald * .45); c *= 1. - worn * .55;
      float damp = smoothstep(.34, .56, nz(q * vec2(.013, .026) + .3).r * .75 + m.b * .25) * (1. - bald * .7); c *= 1. - .36 * damp; roadR = -.35 * damp; roadG = .35 + .5 * damp;
      // What the damp wood mirrors: the great wheel that turns, the lamps on their posts and the ropes of bulbs. The road is straight here.
      float here = max(step(S, 170.), smoothstep(2132., 2150., S)); if (here > 0.) {
        vec3 eye = normalize((vec4(-vViewPosition, 0.) * viewMatrix).xyz); vec3 r = vec3(dot(eye.xz, vec2(${g5(Math.cos(turn))}, ${g5(Math.sin(turn))})), max(.01, -eye.y), dot(eye.xz, vec2(${g5(-Math.sin(turn))}, ${g5(Math.cos(turn))}))); r.z += (tone - .5) * .02 + (m.r - .5) * .03; vec3 light = vec3(0.);
        float far_ = (${f(WHEEL.s)} - s) / max(r.x, .05); if (far_ > 0. && far_ < 260.) {
          vec2 p = vec2(l + r.z * far_, r.y * far_ - ${f(WHEEL.high)}); float rim = sqrt(max(0., ${f(WHEEL.r ** 2)} - p.x * p.x)), hub = p.x / (.9 + far_ * .012), t = atan(p.y, p.x) - time * ${f(WHEEL.speed)}; vec3 tint = mix(vec3(1., .62, .22), vec3(1., .28, .58), smoothstep(-.4, .4, sin(t * 6.)));
          // Wood is no glass: every light becomes a long smear towards you, or the wheel would look like a ring around the car.
          light += tint * exp(-pow((abs(p.y) - rim) / 8., 2.)) * smoothstep(${f(WHEEL.r + 1.5)}, ${f(WHEEL.r - 1)}, abs(p.x)) * (.12 + .6 * pow(abs(p.x) / ${f(WHEEL.r)}, 3.)) + vec3(1., .36, .5) * exp(-hub * hub) * exp(-p.y * p.y / 260.) * .8; }
        for (int k = 0; k < 2; k++) {
          float n1 = ceil((S - 10.) / 30.) + float(k), d = (n1 * 30. + 10. - S) / max(r.x, .05), at = (mod(n1, 2.) > .5 ? 1. : -1.) * (half_ - .6); vec2 p = vec2((l + r.z * d - at) / (.55 + d * .012), (r.y * d - 7.) / 2.8); light += vec3(1., .62, .26) * exp(-dot(p, p)) * .9;
          float n2 = ceil((S - 2170.) / 20.) + float(k); if (n2 >= 0. && n2 < 6.) { float u = (n2 * 20. + 2170. - S) / max(r.x, .05), x = l + r.z * u, h = r.y * u - 5.6 - .012 * x * x, b = x / 1.3; vec3 tint = mod(floor(b), 2.) < .5 ? vec3(1., .66, .24) : vec3(1., .32, .6); light += tint * exp(-pow((fract(b) - .5) / .26, 2.)) * exp(-h * h / 1.4) * step(abs(x), 10.) * smoothstep(90., 30., u) * .75; }
        }
        float shine_ = (.22 + .78 * damp) * (1. - tar * .7) * (1. - line) * here * (1. - .5 * worn) * mix(.8, .5 + tone, showl); mirror_ = (light * .5 + vec3(.07, .045, .13) * pow(1. - r.y, 4.)) * shine_; }
    } else if (S < ${f(ROAD.tower)} || (S > ${f(ROAD.tents)} && S < ${f(ROAD.bowl)})) {
      // Boards across, painted as the floor of a circus: wine red with quiet stripes in the same red, a golden line, and a row of pennants along both sides. It is
      // worn down to the wood where everybody drives. Every 52 metres a star.
      float b = S / 1.3, i = floor(b), k = min(fract(b), 1. - fract(b)) * 1.3, tone = mix(.5, rnd(vec2(i, 5.)), show), wide = (half_ - 2.75) / 3.5, st = a / wide, two = smoothstep(-.5, .5, (abs(fract(st * .5) - .5) - .25) * 2. * wide / (el + .03));
      vec3 wood = mix(vec3(.17, .1, .06), vec3(.3, .19, .115), tone * .5 + m.g * .5), paint = mix(vec3(.15, .026, .05), vec3(.2, .046, .062), two), cream = vec3(.34, .255, .165), night_ = vec3(.06, .055, .17);
      float flag = mix(.45, smoothstep(-.06 - e, .06 + e, abs(fract(S / 2.6) - .5) * 2.6 - (rim_ - 1.15) * .87), show); paint = mix(paint, mix(cream, night_, flag), smoothstep(2.62 + el, 2.62 - el, rim_)); paint = mix(paint, vec3(.42, .27, .09), smoothstep(.08 + el, .08 - el, abs(rim_ - 2.7))); paint = mix(paint, night_, smoothstep(1.15 + el, 1.15 - el, rim_));
      float x = S - (S < ${f(ROAD.tower)} ? 236. : 1394.), nth = clamp(floor(x / 52. + .5), 0., 3.); vec2 v = vec2(l / 9.6 + .5, .5 - (x - nth * 52.) / 17.); if (v.x > .01 && v.x < .99 && v.y > .01 && v.y < .99) { vec4 pic = textureGrad(signs_, vec2(v.x * .5 + .5, v.y), vec2(gx.y * .052, -gx.x * .0588), vec2(gy.y * .052, -gy.x * .0588)); paint = mix(paint, pic.rgb * .62, pic.a); }
      float keep = 1. - .62 * smoothstep(.5, .68, m.r * .55 + g.g * .2 + n.b * .25) - worn * .5; c = mix(wood, paint, clamp(keep, .15, .94)) * (.84 + .16 * tone + .16 * n.r) * (.88 + .24 * mix(.5, nz(vec2(s * 1.1, l * .14)).r, close_));
      c *= 1. - .5 * smoothstep(.06 + es * .7, .02, k) * show; c *= 1. - worn * .5; roadG = .3;
    } else if (S < ${f(ROAD.floor)} || S > ${f(ROAD.bowl)} || (S > ${f(ROAD.ramp)} && S < ${f(ROAD.tents)})) {
      // Plates of steel, painted dark blue, bare where the wheels run, with rivets along their sides. A pink rail at both sides shows how the road bends.
      float col_ = floor(l / 2.9 + .5), sh = mod(col_, 2.) * 3.2, x = S + sh, i = floor(x / 6.4), across = min(fract(x / 6.4), 1. - fract(x / 6.4)) * 6.4, side = (.5 - abs(fract(l / 2.9 + .5) - .5)) * 2.9, tone = rnd(vec2(i, col_ + 30.));
      c = mix(vec3(.042, .054, .098), vec3(.078, .094, .155), mix(.5, tone, show) * .5 + n.r * .5) * (.88 + .24 * mix(.5, g.g, close_)); float bare = clamp(worn * 1.25 + smoothstep(.6, .74, m.r * .6 + n.b * .4) * .3, 0., .7); c = mix(c, vec3(.155, .155, .16) * (.8 + .4 * nz(vec2(s * .08, l * 1.9)).g), bare);
      float seam = max(smoothstep(.05 + es * .7, .02, across) * show, smoothstep(.05 + el * .7, .02, side) * showl); c *= 1. - .6 * seam; c *= 1. + .3 * smoothstep(.05, .09, min(across, side)) * smoothstep(.2, .1, min(across, side)) * close_;
      vec2 r1 = vec2(across - .22, abs(fract(l / .58) - .5) * .58), r2 = vec2(side - .22, abs(fract(S / .64) - .5) * .64); float stud = max(smoothstep(.05 + e * .5, .03, length(r1)), smoothstep(.05 + e * .5, .03, length(r2))); c = mix(c, vec3(.21, .21, .24), stud * .7 * close_);
      float rail = smoothstep(.17 + el * .6, .17 - el * .6, abs(rim_ - 1.05)); c *= 1. - .35 * smoothstep(.4 + el, .2, abs(rim_ - 1.05)); c = mix(c, vec3(.5, .075, .2) * (.8 + .4 * m.g), rail * .85); roadR = -.3 - .2 * bare; roadG = .65 + .35 * bare;
    } else {
      // The floor of a carousel: long boards in faded sea green with a golden line, and three great rounds.
      float z = l / 1.05, j = floor(z), o = S / 7.6 + rnd(vec2(j, 2.)), i = floor(o), side = min(fract(z), 1. - fract(z)) * 1.05, end_ = min(fract(o), 1. - fract(o)) * 7.6, tone = rnd(vec2(i, j + 40.));
      vec3 wood = mix(vec3(.17, .1, .06), vec3(.3, .19, .115), tone * .5 + m.g * .5), paint = mix(vec3(.022, .075, .1), vec3(.045, .135, .155), mix(.5, tone, showl) * .5 + n.r * .5); paint = mix(paint, vec3(.24, .05, .085), smoothstep(1.45 + el, 1.45 - el, rim_)); paint = mix(paint, vec3(.46, .3, .1), smoothstep(.09 + el, .09 - el, abs(rim_ - 1.45)));
      float mid_ = S < 930. ? 876. : S < 1100. ? 990. : 1211.; vec2 v = vec2(l / 11.2 + .5, .5 - (S - mid_) / 20.); if (v.x > .01 && v.x < .99 && v.y > .01 && v.y < .99) { vec4 pic = textureGrad(signs_, vec2(v.x * .5, v.y), vec2(gx.y * .0446, -gx.x * .05), vec2(gy.y * .0446, -gy.x * .05)); paint = mix(paint, pic.rgb * .62, pic.a); }
      float keep = 1. - .62 * smoothstep(.52, .7, m.r * .55 + g.g * .2 + n.b * .25) - worn * .45; c = mix(wood, paint, clamp(keep, .15, .94)) * (.86 + .28 * mix(.5, nz(vec2(s * .16, l * 2.4)).r, close_));
      c *= 1. - .6 * max(smoothstep(.05 + el * .7, .02, side) * showl, smoothstep(.05 + es * .7, .02, end_) * show); c *= 1. - worn * .45; roadG = .4;
    }
    // A strip of iron where one floor meets the next.
    float to_ = min(min(min(abs(S - ${f(ROAD.circus)}), abs(S - ${f(ROAD.tower)})), min(abs(S - ${f(ROAD.floor)}), abs(S - ${f(ROAD.ramp)}))), min(abs(S - ${f(ROAD.bowl)}), abs(S - ${f(ROAD.pier)}))), bar = smoothstep(.42 + es, .42 - es, to_);
    c = mix(c, vec3(.075, .07, .095) + .16 * smoothstep(.09 + e * .5, .05, length(vec2(to_ - .2, abs(fract(l / .8) - .5) * .8))) * close_, bar); mirror_ *= 1. - bar;
    c *= .78 + .22 * smoothstep(0., 1.6, rim_); c *= 1. - .35 * smoothstep(.34 + el, .12, abs(rim_ - .34)); c = mix(c, lineC * .95, line); if (s > -.1 && s < 2.5) { c = was; mirror_ = vec3(0.); }
  }
  diffuseColor.rgb = c;`;
