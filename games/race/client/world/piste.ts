import * as THREE from "three";
import { dice } from "../../../../core/client/nature.ts";
import { patch } from "../../../../core/client/shade.ts";
import type { Yard } from "./parts.ts";

// The road of Frostbite Pass: swept stone through the village, a groomed piste up and down the mountain, ice in the cave and over the lake, and the boards
// of the ski jump. Not for Low graphics: whoever calls this checks `software`.

const f = (n: number) => n.toFixed(2);
/** Where one becomes another, in metres along the lap: the foot of the hill, both doors of the cave, two gates, the lip of the jump, the far shore of the lake and the gate of the village. */
const ROAD = { hill: 206, cave: 600, out: 738, boards: 870, lip: 990, lake: 1262, shore: 1846, village: 1986 } as const;

/** Paints that over the tarmac in the shader of the road itself. Only this place has a road of these colours, so no other road changes. */
export function piste(y: Yard): THREE.Object3D {
  const mark = new THREE.Object3D(); let done = false; mark.matrixAutoUpdate = false; void plates.value;
  y.moving.push(() => { if (done || !mark.parent) return; done = true; mark.parent.traverse((o) => { const m = (o as THREE.Mesh).material as THREE.Material | undefined; if (m && !Array.isArray(m) && (m.userData.patches as string[] | undefined)?.some((k) => k.startsWith("road1"))) patch(m, {
    key: "snowroad", uniforms: { plates }, head: HEAD, rough: PAINT(y.t.length), light: "totalEmissiveRadiance = totalEmissiveRadiance * (1. - under_) + shine_;",
  }); }); });
  return mark;
}
let plates_: THREE.DataTexture | null = null;
/** Large plates that ice breaks into, worked out once in a small picture that repeats every 4 plates: r how far the nearest crack is, g a number for each plate. */
const plates = { get value() {
  if (plates_) return plates_; const N = 512, C = 4, data = new Uint8Array(N * N * 4), d = dice(23), at = Array.from({ length: C * C }, () => [0.12 + 0.76 * d(), 0.12 + 0.76 * d(), d()]);
  for (let y = 0, k = 0; y < N; y++) for (let x = 0; x < N; x++, k += 4) {
    const u = (x / N) * C, v = (y / N) * C, i = Math.floor(u), j = Math.floor(v); let one = 9, two = 9, id = 0;
    for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) { const p = at[((j + b + C) % C) * C + ((i + a + C) % C)], e = (i + a + p[0] - u) ** 2 + (j + b + p[1] - v) ** 2; if (e < one) { two = one; one = e; id = p[2]; } else if (e < two) two = e; }
    data[k] = Math.min(1, (Math.sqrt(two) - Math.sqrt(one)) * 4) * 255; data[k + 1] = id * 255; data[k + 3] = 255;
  }
  const t = (plates_ = new THREE.DataTexture(data, N, N)); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
} };
const HEAD = `vec3 shine_ = vec3(0.); float under_ = 0.; uniform sampler2D plates; float hs_(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }`;
const PAINT = (L: number) => `
  float s = vRoad.x, l = vRoad.y, half_ = vRoad.z, kind = vRoad.w, S = s < 0. ? s + ${f(L)} : s, a = abs(l); vec2 q = vec2(S, l); float el = fwidth(l) + .002, e = fwidth(s) + el, near_ = 1. - smoothstep(.05, .45, e);
  bool cut = half_ < 4.6;
  if (kind < .5 || cut) {
    vec3 was = diffuseColor.rgb, c = was; vec4 n = nz(q * .017), m = nz(q * .11), g = nz(q * .63);
    float off = l - vMore.x, t1 = (abs(off) - .85) / .42, rut = exp(-t1 * t1), t2 = (abs(l - (nz(vec2(S * .0037, .3)).r - .5) * 11.) - .85) / .3, old = exp(-t2 * t2), rim_ = smoothstep(.0, 1.8, half_ - a), w = S + (n.g - .5) * 12. + (m.r - .5) * 5.;
    vec3 to = (vec4(-vViewPosition, 0.) * viewMatrix).xyz, at = cameraPosition + to, eye = normalize(to);
    float cave = step(${f(ROAD.cave)}, S) * step(S, ${f(ROAD.out)}), boards = step(${f(ROAD.boards)}, S) * step(S, ${f(ROAD.lip)});
    float ice = cut ? 1. : max(cave, smoothstep(-1.5, 1.5, w - ${f(ROAD.lake)}) * smoothstep(1.5, -1.5, w - ${f(ROAD.shore)})), stone = cut ? 0. : max(smoothstep(1.2, -1.2, w - ${f(ROAD.hill)}), step(${f(ROAD.village)}, S)), snow_ = max(0., 1. - ice - stone) * (1. - boards);
    // What was painted white stays, by place: the lines at the edges, the grid, and snow that blew over the side. The two lines in the middle go.
    float grid_ = step(-92., s) * step(s, 6.), edge_ = smoothstep(.12 + el, .09 - el * .5, abs(a - half_ + .34)), light_ = smoothstep(.3, .5, dot(was, vec3(.3333))) * (1. - smoothstep(.62, .5, a) * (1. - grid_));
    vec3 mirror = vec3(0.); float fres = pow(1. - max(0., -eye.y), 4.);
    if (kind > 1.5 && kind < 2.5) c = vec3(.52, .64, .82) * (.84 + .2 * n.r + .12 * g.b * near_);
    else {
      vec3 sum = vec3(0.);
      if (snow_ > .01) {
        float line_ = smoothstep(.2 + el, .17 - el * .5, abs(a - half_ + .36));
        // Snow that a machine rolled in lanes, with fine ridges along the road, and wheels that pressed it to a harder blue.
        float lane = (l + (nz(vec2(S * .0031, .7)).g - .5) * 3.) / 4.3, side = (fract(lane) - .5) * 4.3, fine = 1. - smoothstep(.05, .16, el), ridge = cos(l * 17.5) * fine;
        vec3 roll = mix(vec3(.18, .285, .49), vec3(.3, .42, .63), smoothstep(.25, .75, n.r * .6 + m.b * .4)) * (.95 + .1 * hs_(vec2(floor(lane), 4.)));
        roll *= 1. + ridge * .11 * (1. - rut * .8); roll *= 1. + .2 * exp(-pow((abs(side) - 2.02) / .1, 2.)) * fine; roll *= .93 + .14 * mix(.5, g.g, near_);
        float press = clamp((rut * .7 + exp(-off * off / 8.) * .16) * (.62 + .38 * vMore.y) + old * .34 * smoothstep(.3, .6, n.b), 0., .72); roll = mix(roll, vec3(.075, .14, .29), press); roll *= .84 + .16 * rim_;
        // White does not show here: the lines are dark blue.
        roll = mix(roll, vec3(.6, .7, .86) * (.92 + .1 * m.g), light_ * (1. - line_)); roll = mix(roll, vec3(.008, .035, .2), line_); sum += roll * snow_; roadG *= mix(1., .25, snow_);
      }
      if (stone > .01) {
        // Setts in rows across the street, with two strips of long smooth slabs for the wheels of carts. Snow stays in the joints beside the line where everybody drives.
        float strip = smoothstep(.03 + el, -.03, abs(a - half_ * .56) - .55), slab = step(abs(a - half_ * .56), .58); vec2 z = slab > .5 ? vec2(1.9, 1.16) : vec2(.5, .38), u = vec2(S, slab > .5 ? a - half_ * .56 + .58 : l + 40.) / z; float row = floor(u.y); u.x += .5 * mod(row, 2.); vec2 i = floor(u), fu = fract(u), d2 = min(fu, 1. - fu) * z; float show = 1. - smoothstep(.12, .6, e), joint = smoothstep(.055 + e * .6, .012, min(d2.x, d2.y) + (g.r - .5) * .03) * show, r = mix(.5, hs_(i + slab * 31.), show);
        vec3 rock = mix(vec3(.088, .086, .115), vec3(.2, .178, .188), r * .6 + n.r * .4); rock = mix(rock, vec3(.215, .15, .125), step(.8, r) * .5 * show); rock = mix(rock, vec3(.235, .235, .27) * (.85 + .3 * r), strip * .75); rock *= .88 + .24 * mix(.5, g.g, near_);
        float dark = clamp((rut * .4 + exp(-off * off / 9.) * .28) * (.4 + .6 * vMore.y), 0., .6), wet = smoothstep(.42, .66, n.b * .55 + m.r * .45) * (1. - .5 * dark), white_ = smoothstep(.5, .68, n.g * .45 + m.g * .25 + .3 * a / half_) * (1. - dark);
        rock *= 1. - .3 * wet; rock = mix(rock, mix(vec3(.03, .03, .045), vec3(.32, .39, .5), white_), joint * .6); rock = mix(rock, vec3(.3, .36, .46), white_ * .16 * (1. - show)); rock *= (1. - dark * .8) * (.74 + .26 * rim_);
        sum += mix(rock, was, light_) * stone; shine_ += vec3(.36, .52, .72) * fres * wet * .2 * stone * (1. - light_) * (1. - joint);
      }
      if (boards > .5) {
        // Long boards that point at the leap, with ice in their joints.
        float b = (l + 40.) / .52, i = floor(b), k = min(fract(b), 1. - fract(b)) * .52, end_ = S / 6.5 + hs_(vec2(i, 2.)), j = floor(end_), x = min(fract(end_), 1. - fract(end_)) * 6.5, show = 1. - smoothstep(.05, .25, el); vec3 plank = mix(vec3(.17, .09, .05), vec3(.35, .205, .115), mix(.5, hs_(vec2(i, j)), .3 + .7 * show)) * (.8 + .4 * nz(vec2(S * .09, l * 1.7)).g);
        float dark = clamp((rut * .5 + exp(-off * off / 9.) * .2) * .7, 0., .6), rime = smoothstep(.5, .72, n.b * .4 + m.g * .35 + .28 * a / half_); plank *= 1. - dark * .8; plank = mix(plank, vec3(.42, .5, .62), rime * .4 * (1. - dark)); plank = mix(plank, mix(vec3(.035, .022, .02), vec3(.5, .58, .7), rime), max(smoothstep(.045 + el, .01, k) * show, smoothstep(.05 + e, .015, x) * near_) * .8);
        sum = mix(plank * (.8 + .2 * rim_), was, max(light_, edge_)); roadG *= .4;
      }
      if (ice > .01) {
        // Deep ice. A crack is a sheet that goes down: white on top, and pale and soft below, where you look into it at an angle. Wheels and brooms left it dull, so it holds.
        vec2 p = at.xz + (nz(at.xz * .03).rg - .5) * 2.4 + (nz(at.xz * .21).rg - .5) * .22, down = eye.xz / max(.2, -eye.y); vec2 top = texture2D(plates, p / 34.).rg * vec2(.25, 1.), low = texture2D(plates, (p + down * .55) / 34.).rg * vec2(.25, 1.); float far_ = 1. - smoothstep(.15, 1.1, e);
        vec4 deep = nz((at.xz + down * 1.6) * .03), cloud = nz((at.xz + down * .8) * .085), dust = nz(at.xz * .05 + 3.);
        vec3 thick = cut ? mix(vec3(.025, .13, .32), vec3(.1, .31, .55), deep.r * .6 + cloud.g * .4) : mix(vec3(.008, .042, .125), vec3(.03, .15, .3), smoothstep(.25, .75, deep.r * .6 + cloud.g * .4)); thick *= .82 + .36 * top.y; vec3 pale = cut ? vec3(.42, .64, .86) : vec3(.2, .46, .66);
        thick = mix(thick, pale, smoothstep(.09, .0, low.x) * (.14 + .3 * smoothstep(.35, .6, deep.g)) * far_); thick = mix(thick, vec3(.62, .78, .9), smoothstep(.02 + e * .03, .005, top.x) * (.25 + .5 * smoothstep(.35, .6, deep.g)) * far_);
        // Air that froze on its way up, in small groups.
        vec2 v = (at.xz + down * .3) / .6, vi = floor(v); float bub = smoothstep(.16, .1, length(fract(v) - .5 - (vec2(hs_(vi), hs_(vi + 5.)) - .5) * .5) * (.6 + hs_(vi + 9.))) * smoothstep(.6, .72, cloud.r) * (1. - smoothstep(.03, .14, e)); thick = mix(thick, pale, bub * .4);
        float dull = clamp(rut * .34 * (cut ? 0. : 1.) + old * .12 + smoothstep(.5, .75, dust.g * .6 + dust.b * .4) * .4 + smoothstep(1.6, .0, half_ - a) * .3, 0., .75); thick = mix(thick, cut ? vec3(.46, .6, .8) : vec3(.13, .235, .41), dull * (.75 + .5 * mix(.5, g.b, near_)));
        // The sky and the mountains in it.
        vec2 way = normalize(eye.xz + 1e-4); float up = max(0., -eye.y), high = .03 + .34 * nz(way * .31 + .2).r * nz(way * .9).g; vec3 sky = mix(vec3(.5, .72, .9), vec3(.1, .34, .7), smoothstep(.0, .5, up)), hills = mix(vec3(.13, .2, .36), vec3(.5, .6, .76), smoothstep(.4, .6, nz(way * 2.3 + up).r)); mirror = mix(hills, sky, smoothstep(-.015, .03, up - high)) * .5;
        if (cave > .5) mirror = mix(vec3(.004, .05, .16), vec3(.03, .34, .62), smoothstep(.3, .7, nz(vec2(S * .02 + up, l * .05)).r));
        shine_ += mirror * (.03 + .8 * fres) * (1. - dull) * ice * (1. - light_);
        thick = mix(thick, cut ? vec3(.86, .93, 1.) : was, cut ? edge_ * .8 : light_ * (cave > .5 ? max(edge_, .35) : 1.)); sum += thick * ice; roadG *= mix(1., .1, ice);
      }
      c = sum; if (!cut && s > -.1 && s < 2.5) c = was;
      // No sun in the cave: the light comes out of the crystals on both sides.
      if (cave > .5 && !cut) {
        float in_ = smoothstep(${f(ROAD.cave - 1)}, ${f(ROAD.cave + 12)}, S) * smoothstep(${f(ROAD.out + 1)}, ${f(ROAD.out - 12)}, S), x = (S - ${f(ROAD.cave + 6)}) / 5., k = floor(x + .5); vec3 sum2 = vec3(.62, .95, 1.25);
        for (int i = -2; i < 3; i++) { float j = k + float(i); vec2 d = vec2((x - j) * 5., l - (mod(j, 2.) < .5 ? -1. : 1.) * (half_ + 1.6)); vec3 tint = mod(j, 3.) < .5 ? vec3(1.2, .55, 2.4) : vec3(.25, 1.6, 2.); sum2 += tint * exp(-dot(d, d) * .06); shine_ += tint * .05 * exp(-dot(d, d) * .1) * in_; }
        shine_ += c * sum2 * in_ * 1.1; c *= 1. - in_ * .8; under_ = in_;
      }
    }
    diffuseColor.rgb = c;
  }`;
