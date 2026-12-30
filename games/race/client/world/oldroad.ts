import * as THREE from "three";
import { patch } from "../../../../core/client/shade.ts";
import type { Yard } from "./parts.ts";

// The road of Jungle Temple, painted over the tarmac by the shader of the road itself. An old way to a temple: slabs with worn carvings on the straight, earth
// below the trees with roots at its sides, planks over the gorge, a dark floor with inlaid gold in the temple, and river stones down to the straight again.
// Only for Max: `patch` does nothing on Low.

const f = (n: number) => n.toFixed(2);
/** Where one changes into the other: at an arch, at the bridge, at the giant's mouth and at the hop. */
const ROAD = { earth: 214, slabs: 985, planks: 1095.5, temple: 1190.5, stones: 1376, home: 1770 } as const;

type Line = readonly (readonly [number, number])[];
const ring = (x: number, y: number, r: number, from = 0, to = 360, n = 28, grow = 0): Line => Array.from({ length: n + 1 }, (_, i) => { const a = ((from + ((to - from) * i) / n) * Math.PI) / 180, q = r + (grow * i) / n; return [x + Math.cos(a) * q, y + Math.sin(a) * q] as const; });
const both = (list: Line[]): Line[] => list.flatMap((l) => [l, l.map(([x, y]) => [100 - x, y] as const)]);
const rays = (n: number, r: number, R: number, turn = 0): Line[] => Array.from({ length: n }, (_, i) => { const a = ((i + turn) / n) * 6.2832, w = 2.2 / n, p = (b: number, q: number) => [50 + Math.cos(b) * q, 50 + Math.sin(b) * q] as const; return [p(a - w, r), p(a, R), p(a + w, r)]; });
/** What is cut into the stone, in squares of 100 by 100: a sun with a face, a snake, a monkey with a curled tail, a mask; and for the temple a great sun and a band. */
const CUT: readonly { wide: number; lines: Line[] }[] = [
  { wide: 4.4, lines: [ring(50, 50, 25), ...rays(12, 30, 43), ...both([ring(40, 45, 4.5, 0, 360, 12), [[34, 36], [45, 37]]]), [[50, 45], [47, 56], [53, 56]], ring(50, 57, 10, 25, 155, 10)] },
  { wide: 6, lines: [[[24, 90], [76, 90], [76, 76], [24, 76], [24, 62], [76, 62], [76, 48], [24, 48], [24, 30], [38, 30]], [[38, 20], [62, 14], [78, 22], [78, 32], [62, 38], [38, 36], [38, 20]], ring(62, 25, 3, 0, 360, 10), [[78, 27], [90, 22]], [[78, 27], [90, 33]]] },
  { wide: 5, lines: [ring(38, 26, 12), ring(24, 24, 4.5, 60, 300, 10), ring(52, 24, 4.5, -120, 120, 10), ring(34, 24, 1.4, 0, 360, 8), ring(42, 24, 1.4, 0, 360, 8), ring(38, 28, 5, 30, 150, 8), [[34, 38], [30, 52], [36, 68], [52, 68], [54, 52], [44, 38]], [[31, 46], [16, 52], [12, 40]], [[52, 46], [62, 40], [60, 28]], [[36, 68], [26, 78], [30, 90], [20, 90]], [[50, 68], [56, 80], [50, 90], [62, 90]], ring(74, 58, 3, 160, 830, 50, 15)] },
  { wide: 5, lines: [[[18, 20], [30, 20], [30, 10], [70, 10], [70, 20], [82, 20], [82, 74], [70, 74], [70, 88], [30, 88], [30, 74], [18, 74], [18, 20]], ...both([[[26, 34], [44, 34], [44, 46], [26, 46], [26, 34]], [[34, 40], [37, 40]], [[42, 20], [42, 27], [26, 27]]]), [[50, 34], [50, 54], [42, 58], [58, 58], [50, 54]], [[28, 66], [72, 66], [72, 78], [28, 78], [28, 66]], [[39, 66], [39, 78]], [[50, 66], [50, 78]], [[61, 66], [61, 78]]] },
  { wide: 2.2, lines: [ring(50, 50, 46, 0, 360, 60), ring(50, 50, 42.5, 0, 360, 60), ...rays(16, 27, 41), ...rays(16, 27, 35, 0.5), ring(50, 50, 24, 0, 360, 48), ring(50, 50, 15), ...rays(8, 8, 14), ring(50, 50, 6)] },
  { wide: 9, lines: [[[-10, 88], [30, 88], [30, 30], [78, 30], [78, 64], [56, 64]], [[90, 88], [110, 88]], [[30, 88], [110, 88]], [[-10, 8], [110, 8]]] },
];
/** All of them on one picture, soft at the sides so that light can fall into them. */
function carvings(): THREE.CanvasTexture {
  const c = document.createElement("canvas"); c.width = 1024; c.height = 512; const g = c.getContext("2d")!; g.fillStyle = "#000"; g.fillRect(0, 0, 1024, 512); g.lineJoin = g.lineCap = "round";
  CUT.forEach(({ wide, lines }, i) => { g.save(); g.beginPath(); g.rect((i % 4) * 256, (i >> 2) * 256, 256, 256); g.clip(); g.translate((i % 4) * 256, (i >> 2) * 256); g.scale(2.56, 2.56);
    for (const [grow, tone] of [[1.5, "#404040"], [1.15, "#909090"], [0.75, "#ffffff"]] as const) { g.strokeStyle = tone; g.lineWidth = wide * (i > 3 ? 0.7 + grow * 0.3 : grow); for (const l of lines) { g.beginPath(); l.forEach(([x, y], n) => (n ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); } } g.restore(); });
  const t = new THREE.CanvasTexture(c); t.anisotropy = 8; return t;
}

/** `trunk` is where the shortcut goes through the middle of the great tree, in metres along it. */
export function oldRoad(y: Yard, trunk: number): THREE.Object3D {
  const mark = new THREE.Object3D(); let done = false; mark.matrixAutoUpdate = false;
  y.moving.push(() => { if (done || !mark.parent) return; done = true; const cut = { value: carvings() }; mark.parent.traverse((o) => { const m = (o as THREE.Mesh).material as THREE.Material | undefined; if (m && !Array.isArray(m) && (m.userData.patches as string[] | undefined)?.some((k) => k.startsWith("road1"))) patch(m, {
    key: "jungleroad", uniforms: { cut }, head: "uniform sampler2D cut; vec3 warm_ = vec3(0.); float film_ = 0.;", rough: PAINT(y.t.length, trunk),
    // Water a finger deep holds a little of the sky, and the fires of the temple lie on its floor.
    light: "totalEmissiveRadiance += warm_ + vec3(.34, .56, .62) * film_ * pow(1. - clamp(dot(normalize(vViewPosition), normal), 0., 1.), 2.5);",
  }); }); });
  return mark;
}
const PAINT = (L: number, trunk: number) => `
  float s = vRoad.x, l = vRoad.y, half_ = vRoad.z, kind = vRoad.w, S = s < 0. ? s + ${f(L)} : s, a = abs(l); vec2 q = vec2(s, l), gx = dFdx(q), gy = dFdy(q); float e = fwidth(s) + fwidth(l) + .002, close_ = 1. - smoothstep(.03, .35, e), show = 1. - smoothstep(.15, .9, e);
  vec3 was = diffuseColor.rgb, c = was; vec4 n = nz(q * .017), m = nz(q * .11), g = nz(q * .63); bool lap = half_ > 4.6, drive = kind < .5 || kind > 2.5;
  float off = l - vMore.x, t1 = (abs(off) - .85) / .45, rut = exp(-t1 * t1), worn = lap ? clamp((rut * .5 + exp(-off * off / 9.) * .26) * (.35 + .65 * vMore.y), 0., .6) : 0., rim_ = smoothstep(.0, 1.8, half_ - a);
  vec3 MOSS_ = vec3(.135, .15, .045) * (.75 + .5 * g.g);

  // Earth that a thousand feet made hard, spots of sun between the shade of leaves, and dead leaves at the sides.
  vec3 earth = mix(vec3(.215, .125, .062), vec3(.36, .235, .125), smoothstep(.25, .75, n.r * .55 + m.g * .45)) * (.84 + .32 * mix(.5, g.g, close_)); earth *= 1. - (lap ? worn * .75 : .22 * exp(-pow((a - .95) / .4, 2.)));
  float reach = nz(vec2(s * .021, l > 0. ? .2 : .7)).r, lush = smoothstep(.5 + 1.9 * reach, .0, half_ - a + (m.b - .5) * 1.3 + (g.r - .5) * .4); earth = mix(earth, MOSS_ * 1.15, lush * .75);
  if (!lap || (S > 180. && S < 1010.)) {
  float dapple = smoothstep(.43, .57, nz(q * vec2(.034, .05) + .3).g * .55 + nz(q * vec2(.13, .19)).r * .45); vec3 shade_ = mix(vec3(.52, .58, .62), vec3(1.17, 1.12, .96), dapple);
  // Roots crawl along the sides, never further in than two and a half metres.
  float side_ = l > 0. ? 1. : 5.; for (int i = 0; i < 2; i++) { float k = float(i), w = .2 + .07 * k, at = half_ - .8 - 1.7 * nz(vec2(s * (.017 + .008 * k), side_ * .13 + k * .37)).g + .3 * (nz(vec2(s * .09, side_ * .21 + k * .3)).r - .5), d = a - at, on = smoothstep(.36, .46, nz(vec2(s * .009 + k * .4, side_ * .17)).b + .06), r = w * on; if (on > .01) { earth *= 1. - .5 * smoothstep(r * 2.6 + e, r * .8, abs(d + r * .5)) * on * show; earth = mix(earth, vec3(.3, .205, .125) * (.75 + .5 * nz(vec2(s * .5, d * 2.)).g) * (1. - .45 * clamp(d / max(r, .02), -1., 1.)), smoothstep(r + e * .6, r - e * .6, abs(d)) * on * show); } }
  { vec2 z = q / .85, i = floor(z), u = fract(z) - .2 - .6 * vec2(rnd(i + 2.), rnd(i + 8.)); float t = rnd(i + 4.) * 6.3; u = mat2(cos(t), -sin(t), sin(t), cos(t)) * u; float leaf = smoothstep(.02 + e, -.01, length(u * vec2(1., 2.3)) - .14) * step(rnd(i), .55 * smoothstep(3.4, .6, half_ - a)); earth = mix(earth, mix(vec3(.4, .2, .05), vec3(.26, .1, .04), rnd(i + 6.)), leaf * close_ * .8); }
  earth *= shade_;
  }

  if (!lap) {
    // Inside the tree you drive over the wood itself, with a ring for every year.
    if (drive || kind > 1.5) { float x = s - ${f(trunk)}, r = length(vec2(x, l)) + (n.g - .5) * 1.6 + (m.r - .5) * .5, year = r / .62, k = fract(year), i = floor(year); vec3 wood = mix(vec3(.23, .125, .055), vec3(.42, .26, .125), mix(.5, rnd(vec2(i, 4.)), show) * .7 + m.g * .3) * (.86 + .28 * mix(.5, g.r, close_)); wood *= 1. - .38 * smoothstep(.2 + e, .02, min(k, 1. - k)) * show;
      float t = atan(l, x), split = abs(fract(t * 1.9 + .3) - .5) * r * .5; wood *= 1. - .45 * smoothstep(.05 + e * .5, .01, split) * smoothstep(2., 6., r) * show;
      float in_ = smoothstep(16.5, 15.5, abs(x)); c = drive ? mix(earth, wood, in_) : mix(c, wood * .7, in_); if (!drive) c = mix(earth, c, smoothstep(.1, .7, a - half_ + (g.r - .5) * .5)); roadG *= .3; }
  } else if (drive || kind > 1.5) {
    bool planks = S > ${f(ROAD.planks)} && S < ${f(ROAD.temple)}, inside = S >= ${f(ROAD.temple)} && S < ${f(ROAD.stones)}; float grid_ = step(-96., s) * step(s, 8.);
    if (planks) {
      // Planks across, and two paths of long boards for the wheels.
      float b = S / .92, i = floor(b), k = fract(b); vec3 wood = mix(vec3(.2, .125, .068), vec3(.36, .245, .14), mix(.5, rnd(vec2(i, 5.)), show)) * (.82 + .36 * nz(vec2(s * 1.3, l * .16)).g); wood *= 1. - .6 * smoothstep(.07 + e * .8, .02, min(k, 1. - k)) * show;
      float lane = abs(a - 2.1), z = (a - 1.2) / .6, j = floor(z), o = S / 6.4 + rnd(vec2(j, l > 0. ? 1. : 2.)), zk = min(fract(z), 1. - fract(z)) * .6, end_ = min(fract(o), 1. - fract(o)) * 6.4; vec3 board = mix(vec3(.27, .18, .105), vec3(.42, .3, .18), rnd(vec2(floor(o), j + (l > 0. ? 3. : 9.)))) * (.8 + .4 * nz(vec2(s * .12, l * 1.7)).g);
      board *= 1. - .5 * smoothstep(.035 + e * .4, .01, min(zk, end_)) * show; wood *= 1. - .35 * smoothstep(1.15, .9, lane) * smoothstep(.85, .9, lane); c = mix(wood, board, smoothstep(.9 + e * .5, .9 - e * .5, lane)); c *= 1. - worn * .5; roadG *= .3;
    } else if (inside) {
      // Dark stone, polished by feet, with gold in its joints, a band at both sides, and three great suns.
      vec2 z = vec2(S - ${f(ROAD.temple)}, l) / 3.5, i = floor(z), k = fract(z); float d = min(min(k.x, 1. - k.x), min(k.y, 1. - k.y)) * 3.5; c = mix(vec3(.075, .07, .066), vec3(.165, .145, .12), n.r * .5 + m.g * .5) * (.78 + .44 * rnd(i)) * (.88 + .24 * mix(.5, g.r, close_)); c *= 1. - .55 * smoothstep(.07 + e, .02, d) * show; c *= 1. - worn * .5;
      float band = (half_ - .8 - a) / 1.15, gold = 0.; if (band > 0. && band < 1.) { vec2 u = vec2(fract(S / 1.9), band); gold = textureGrad(cut, vec2(u.x * .25 + .25, u.y * .5), vec2(gx.x * .13, gx.y * .43), vec2(gy.x * .13, gy.y * .43)).r; }
      float sun = clamp(floor((S - 1207.) / 38.), 0., 2.); vec2 v = vec2(l / 9.4 + .5, (S - 1226. - 38. * sun) / 15. + .5); float disc = 0.; if (v.x > .01 && v.x < .99 && v.y > .01 && v.y < .99) { disc = textureGrad(cut, vec2(v.x * .25, v.y * .5), vec2(gx.y * .0266, gx.x * .0333), vec2(gy.y * .0266, gy.x * .0333)).r; float r = length(v - .5); c = mix(c, vec3(.13, .035, .025) * (.7 + .6 * m.g), smoothstep(.425, .415, r) * smoothstep(.24, .25, r) * .75); }
      gold = max(gold, disc) * (.55 + .45 * smoothstep(.3, .5, m.b)) * (1. - worn * .6); vec3 leaf = vec3(.4, .27, .085); c = mix(c, leaf, gold);
      // The fires hang at the walls, eleven metres apart.
      float x = S - 1215., j = floor(x / 11. + .5), glow = 0.; for (int o = -1; o < 2; o++) { vec2 w = vec2(x - 11. * (j + float(o)), half_ + .6 - a); glow += exp(-dot(w * vec2(.34, .24), w * vec2(.34, .24))); } warm_ = c * vec3(1.5, .78, .3) * glow * .8 + leaf * gold * .1; roadG *= .5;
    } else {
      // The slabs: in the middle every second one is long and has a picture cut into it.
      float pk = floor(S / 12.8), pic = step(mod(pk, 2.), .5) * (1. - grid_); vec2 id, u; float d; if (a < 3.2) { if (pic > .5) { id = vec2(pk, 50.); u = vec2(S - pk * 12.8, l + 3.2); d = min(min(u.x, 12.8 - u.x), min(u.y, 6.4 - u.y)); u.x -= 6.4; } else { float r = floor(S / 4.26667); id = vec2(r, l > 0. ? 60. : 61.); u = vec2(S - r * 4.26667, l > 0. ? l : l + 3.2); d = min(min(u.x, 4.26667 - u.x), min(u.y, 3.2 - u.y)); u.x -= 2.1333; } }
      else { float x = S + (l > 0. ? 1.4 : 2.9), r = floor(x / 4.26667); id = vec2(r, l > 0. ? 70. : 80.); u = vec2(x - r * 4.26667, a - 3.2); d = min(min(u.x, 4.26667 - u.x), u.y); u.x -= 2.1333; }
      float mid_ = S - u.x, odd = (rnd(id + 11.) - .5) * 30.; bool have = (mid_ + odd < ${f(ROAD.earth)}) || (mid_ + odd > ${f(ROAD.slabs)} && S < ${f(ROAD.planks)}) || mid_ + odd > ${f(ROAD.home)};
      vec3 low = earth;
      if (S > ${f(ROAD.stones)} && S < 1800.) {
        // Stones from the river, laid flat. No two are alike, and in the hollows beside the line stands a little water.
        vec2 z = (q + (nz(q * .05).gb - .5) * .5) / vec2(3.3, 2.5), i = floor(z), k = z - i; float one = 9., two = 9.; vec2 who = i;
        for (int yy = -1; yy < 2; yy++) for (int xx = -1; xx < 2; xx++) { vec2 o = vec2(float(xx), float(yy)), h = vec2(rnd(i + o), rnd(i + o + 17.)), v = o + .18 + .64 * h - k; float dd = dot(v, v); if (dd < one) { two = one; one = dd; who = i + o; } else if (dd < two) two = dd; }
        float gap = (sqrt(two) - sqrt(one)) * 2.6 + (g.r - .5) * .03, tone = rnd(who + 3.); vec3 flag = mix(vec3(.105, .125, .125), vec3(.31, .305, .26), mix(.5, tone, show) * .8 + m.g * .2) * (.86 + .28 * mix(.5, g.g, close_)); flag *= 1. + .22 * smoothstep(.36, .5, gap) * smoothstep(1., .6, gap) * show; flag *= 1. - worn * .8;
        low = mix(flag, mix(vec3(.075, .07, .045), MOSS_ * .9, smoothstep(.35, .6, n.b)), smoothstep(.4 + e, .2, gap) * mix(.5, 1., show)); low = mix(low, MOSS_ * 1.1, lush * .7);
        float wet = smoothstep(.47, .6, nz(q * vec2(.021, .037) + .6).r) * smoothstep(1.6, 3.4, abs(off)) * smoothstep(.2, 1., half_ - a) * smoothstep(1700., 1560., S); low *= 1. - .42 * wet; film_ = wet * .8;
      }
      if (have) {
        vec3 stone = mix(vec3(.225, .19, .135), vec3(.4, .345, .245), smoothstep(.2, .8, n.r * .4 + m.g * .35 + mix(.5, rnd(id), show) * .35)) * (.86 + .28 * mix(.5, g.g, close_)); stone *= 1. + .16 * smoothstep(.12, .2, d) * smoothstep(.42, .22, d) * show;
        if (pic > .5 && a < 3.2) { vec2 v = vec2(u.y / 6.4, u.x / 12.8 + .5), tile = vec2(mod(floor(pk * .5), 4.) * .25, .5), dx = vec2(gx.y * .039, gx.x * .039), dy = vec2(gy.y * .039, gy.x * .039), at = tile + v * vec2(.25, .5); float h = textureGrad(cut, at, dx, dy).r, lit = h - textureGrad(cut, at + vec2(.0035, -.005), dx, dy).r, keep = (.75 + .25 * smoothstep(.3, .5, m.b)) * (1. - worn * .35); h = max(h, smoothstep(.09 + e * .5, .05, abs(d - .42)) * show); stone *= vec3(1.12, 1.08, 1.02); stone *= mix(vec3(1.), vec3(.3, .27, .24), h * keep); stone *= 1. + .7 * lit * keep; stone = mix(stone, MOSS_, h * smoothstep(.48, .62, n.b * .5 + m.r * .5) * .55); }
        stone *= 1. - worn * .85; stone = mix(stone, MOSS_ * 1.1, lush * .6); vec3 joint = mix(vec3(.085, .066, .042), MOSS_, smoothstep(.42, .56, n.b * .4 + m.r * .6)); float whole = smoothstep(.05, .12 + e * .7, d + (m.g - .5) * .09);
        low = mix(mix(low, joint, .8), stone, mix(.82, whole, show)); film_ *= 1. - whole; }
      c = low; roadG *= .35;
    }
    if (drive) {
      c *= .74 + .26 * rim_;
      // The lines at the sides stay everywhere, and the grid at the start.
      float line = smoothstep(.12 + e * .6, .1 - e * .4, abs(a - half_ + .34)) * (.8 + .2 * m.g); c *= 1. - .35 * smoothstep(.34 + e, .12, abs(a - half_ + .34)); if (grid_ > .5) line = max(line, smoothstep(.45, .62, dot(was, vec3(.3333))));
      c = mix(c, lineC * .95, line); film_ *= 1. - line; warm_ *= 1. - line; if (s > -.1 && s < 2.5) c = was;
    } else { float out_ = a - half_; if (planks || inside) c *= .8; else { c = mix(c * .85, was, smoothstep(.1, .75, out_ + (g.r - .5) * .7 + (m.b - .5) * .4)); film_ = 0.; } }
  }
  diffuseColor.rgb = c;`;
