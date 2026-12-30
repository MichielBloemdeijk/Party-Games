import * as THREE from "three";
import { clock, patch } from "../../../../core/client/shade.ts";
import type { Yard } from "./parts.ts";

// The road of Deep End, which belongs to where it lies: a drained swimming pool in the harbour, the paving of a sunken city down below, glass over the
// deep where the ship stands, and planks in the wreck and up the beach. None of it is for Low graphics: whoever calls this checks `software`.

const f = (n: number) => n.toFixed(2);
/** Where one road ends and the next begins, in metres of the lap: out of the harbour, both ends of the glass, the arch before the beach, and the last corner. */
const ROAD = { stone: 292, glass: 981, city: 1131, planks: 1603, pool: 1856 } as const;
/** Mosaics in the paving: how far along the lap, and which picture. They keep away from boxes, pads and corners. */
const FLOORS: [number, number][] = [[440, 0], [526, 1], [612, 2], [812, 3], [1300, 1], [1438, 0], [1548, 2]];
const LONG = 17, WIDE = 8.4;

let drawn: THREE.CanvasTexture | null = null;
/** Four pictures next to each other, twice as high as wide: an octopus, a turtle, two fish and a shell. */
function mosaics(): THREE.CanvasTexture {
  if (drawn) return drawn; const c = document.createElement("canvas"); c.width = 1024; c.height = 512; const g = c.getContext("2d")!, RED = "#a34a34", GOLD = "#c08a3c", BLUE = "#1f4f66", PALE = "#e6d9bd"; g.lineCap = g.lineJoin = "round";
  const blob = (x: number, y: number, a: number, b: number, color: string, turn = 0) => { g.fillStyle = color; g.beginPath(); g.ellipse(x, y, a, b, turn, 0, 7); g.fill(); };
  const path = (color: string, wide: number, ...p: number[]) => { g.strokeStyle = color; g.lineWidth = wide; g.beginPath(); g.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 6) g.bezierCurveTo(p[i], p[i + 1], p[i + 2], p[i + 3], p[i + 4], p[i + 5]); g.stroke(); };
  const at = (i: number, draw: () => void) => { g.save(); g.translate(i * 256 + 128, 256); draw(); g.restore(); };
  at(0, () => { for (const [color, w] of [[BLUE, 32], [RED, 21]] as const) for (const e of [-1, 1]) { path(color, w, e * 20, -20, e * 80, -30, e * 118, -90, e * 84, -120); path(color, w, e * 24, 0, e * 90, 20, e * 118, 70, e * 78, 84); path(color, w, e * 18, 10, e * 60, 80, e * 100, 150, e * 60, 176); path(color, w, e * 8, 20, e * 10, 90, e * 46, 160, e * 12, 214); } blob(0, -90, 58, 104, BLUE); blob(0, -90, 50, 96, RED); blob(0, -120, 30, 50, GOLD); for (const e of [-1, 1]) { blob(e * 24, -34, 14, 20, PALE); blob(e * 24, -32, 6, 10, BLUE); } });
  at(1, () => { for (const e of [-1, 1]) { blob(e * 82, -92, 24, 78, BLUE, e * 0.75); blob(e * 82, -92, 16, 68, GOLD, e * 0.75); blob(e * 62, 128, 18, 50, BLUE, e * -0.6); blob(e * 62, 128, 11, 42, GOLD, e * -0.6); } blob(0, -166, 32, 54, BLUE); blob(0, -166, 24, 45, GOLD); blob(0, 0, 84, 146, BLUE); blob(0, 0, 74, 134, RED); for (const [x, y, a, b] of [[0, -76, 24, 34], [0, 0, 26, 34], [0, 76, 24, 34], [-48, -40, 16, 32], [48, -40, 16, 32], [-48, 40, 16, 32], [48, 40, 16, 32]]) blob(x, y, a, b, PALE); });
  at(2, () => { for (const [x, y, e, c1] of [[-52, 30, 1, RED], [54, -30, -1, GOLD]] as const) { g.save(); g.translate(x, y); g.scale(1, e); g.fillStyle = BLUE; g.beginPath(); g.moveTo(0, 90); g.lineTo(-46, 190); g.lineTo(0, 164); g.lineTo(46, 190); g.fill(); blob(0, -10, 46, 138, BLUE); blob(0, -10, 37, 126, c1); for (let i = 0; i < 4; i++) path(PALE, 9, -26, -40 + i * 38, -14, -16 + i * 38, 14, -16 + i * 38, 26, -40 + i * 38); blob(0, -92, 13, 18, PALE); g.restore(); } });
  at(3, () => { for (const [r, color] of [[1.08, BLUE], [1, GOLD]] as const) { g.fillStyle = color; g.beginPath(); g.moveTo(-26, 176); for (let i = 0; i <= 8; i++) { const a = Math.PI * (1.12 - i * 0.155), b = a + 0.0775 * Math.PI; if (i) g.quadraticCurveTo(Math.cos(b) * 122 * r, 60 - Math.sin(b) * 262 * r, Math.cos(a) * 104 * r, 60 - Math.sin(a) * 226 * r); else g.lineTo(Math.cos(a) * 104 * r, 60 - Math.sin(a) * 226 * r); } g.lineTo(26, 176); g.fill(); } for (let i = 1; i < 8; i++) { const a = Math.PI * (1.12 - i * 0.155), x = Math.cos(a) * 92, y = 60 - Math.sin(a) * 200; path(i % 2 ? RED : PALE, 11, 0, 160, x * 0.3, 90, x * 0.8, y + 60, x, y); } });
  drawn = new THREE.CanvasTexture(c); drawn.colorSpace = THREE.SRGBColorSpace; drawn.anisotropy = 8; return drawn;
}

/** Paints that over the tarmac in the shader of the road itself. Only this place has a road of these colours, so no other road changes. */
export function seafloor(y: Yard): THREE.Object3D {
  const mark = new THREE.Object3D(); let done = false; mark.matrixAutoUpdate = false;
  y.moving.push(() => { if (done || !mark.parent) return; done = true; mark.parent.traverse((o) => { const m = (o as THREE.Mesh).material as THREE.Material | undefined; if (m && !Array.isArray(m) && (m.userData.patches as string[] | undefined)?.some((k) => k.startsWith("road1"))) patch(m, {
    key: "deeproad", uniforms: { time: clock, floors: { value: mosaics() } }, rough: PAINT(y.t.length), light: "totalEmissiveRadiance += below_;",
    head: `uniform float time; uniform sampler2D floors; vec3 below_ = vec3(0.);
const vec2 FLOOR[${FLOORS.length}] = vec2[${FLOORS.length}](${FLOORS.map(([s, k]) => `vec2(${f(s)}, ${f(k)})`).join(", ")});
/** Light that the surface of the sea throws on the ground: wide, soft and slow. */
float net(vec2 q) { vec2 w = (texture2D(noise, q * .017 + time * .003).rg - .5) * 6.; float a = texture2D(noise, (q + w) * .031 + time * vec2(.007, .004)).r, b = texture2D(noise, (q - w) * .035 - time * vec2(.005, .008)).g, d = a - b; return exp(-d * d * 110.); }
/** Planks along the road, so that they stay calm at speed. */
vec3 planks(vec2 q, float e, float el, vec3 dark, vec3 pale) { float x = q.y / .46, i = floor(x), u = abs(fract(x) - .5), k = q.x / 6.5 + rnd(vec2(i + 50., 3.)) * 5., j = floor(k), end_ = min(fract(k), 1. - fract(k)) * 6.5, near_ = 1. - smoothstep(.1, .7, e);
  float grain = nz(vec2(q.x * .035 + rnd(vec2(i + 50., 9.)), q.y * .9)).g; vec3 c = mix(dark, pale, clamp(.1 + .5 * rnd(vec2(i + 50., j)) * (.4 + .6 * near_) + .3 * (1. - near_) + .45 * grain, 0., 1.)); c *= 1. - .62 * smoothstep(.43 - el, .49, u) * (1. - smoothstep(.06, .3, el)); c *= 1. - .5 * smoothstep(.07 + e * .5, .02, end_) * near_;
  c *= 1. - .5 * smoothstep(.05 + e * .5, .02, length(vec2(end_ - .22, (u - .25) * .46))) * near_; return c; }`,
  }); }); });
  return mark;
}
const PAINT = (L: number) => `
  float s = vRoad.x, l = vRoad.y, half_ = vRoad.z, kind = vRoad.w, a = abs(l), S = s < 0. ? s + ${f(L)} : s, e = fwidth(s) + fwidth(l) + .002; vec2 q = vec2(s, l); vec3 was = diffuseColor.rgb, c = was;
  vec3 at = cameraPosition + (vec4(-vViewPosition, 0.) * viewMatrix).xyz; float far = length(vViewPosition), wet_ = smoothstep(3., -2., at.y) * (1. - smoothstep(60., 150., far)), light_ = wet_ > 0. ? net(at.xz) * wet_ : 0.;
  if (kind > 2.5) {
    // The shortcut: old planks of the ship, dark with tar.
    vec4 n = nz(q * .031); c = planks(q, e, fwidth(l) + .004, vec3(.12, .062, .036), vec3(.33, .19, .105)) * (.8 + .4 * n.r); c *= .72 + .28 * smoothstep(.0, 1.2, half_ - a); c *= 1. + light_ * .5; roadG *= .5; roughnessFactor = .85;
  } else if (kind > 1.5 && half_ > 4.6) {
    // The old tarmac no longer runs out into the sand.
    vec4 m = nz(q * .21); c = mix(was, vColor.rgb * (.78 + .3 * m.r), smoothstep(.8, .5, a - half_)); c *= 1. - .35 * smoothstep(.35, .0, a - half_);
  } else if (kind < .5 && half_ > 4.6) {
    vec4 n = nz(q * .017), m = nz(q * .11), g = nz(q * .63); float off = l - vMore.x, t1 = (abs(off) - .85) / .55, in_ = half_ - a, near_ = 1. - smoothstep(.06, .5, e), el = fwidth(l) + .004;
    float worn = clamp((exp(-t1 * t1) * .55 + exp(-off * off / 9.) * .3) * (.4 + .6 * vMore.y), 0., .7), line_ = smoothstep(.12 + el, .12 - el, abs(in_ - .34)), mark_ = 0.; vec3 ink = lineC * (.84 + .16 * n.g);
    if (S < ${f(ROAD.stone)} || S > ${f(ROAD.pool)}) {
      // The pool: large pale tiles, a dark line in the middle of every lane, and a border of small blue ones.
      vec2 u = q / 1.25, i = floor(u), d2 = (.5 - abs(fract(u) - .5)) * 1.25; float d = min(d2.x, d2.y), r = rnd(i + 100.), show = 1. - smoothstep(.12, .8, e);
      c = mix(vec3(.19, .31, .315), vec3(.285, .395, .375), n.r) * (.93 + .1 * m.g); c *= mix(1., .9 + .2 * r, .25 + .75 * show); c = mix(c, vec3(.075, .17, .2), smoothstep(.035 + e * .5, .01, d) * show * .75); c *= 1. + .1 * smoothstep(.05, .09, d) * smoothstep(.2, .1, d) * show;
      ink = vec3(.008, .04, .1); float lane = min(a, abs(a - 5.2)), run = smoothstep(${f(ROAD.pool + 5)}, ${f(ROAD.pool + 5.2)}, S) + smoothstep(${f(ROAD.stone - 5)}, ${f(ROAD.stone - 5.2)}, S), T = min(abs(S - ${f(ROAD.pool + 5)}), abs(S - ${f(ROAD.stone - 5)}));
      mark_ = max(smoothstep(.16 + el, .16 - el, lane) * run, smoothstep(.17 + e, .17 - e, T) * smoothstep(.75 + el, .75 - el, lane)) * .82;
      vec2 b = q / .31; vec3 blue = mix(vec3(.02, .13, .24), vec3(.04, .22, .33), mix(.5, rnd(floor(b) + 40.), near_)); c = mix(c, blue, smoothstep(.62 - el, .62 + el, in_) * smoothstep(1.25 + el, 1.25 - el, in_)); c *= 1. - worn * .5;
      if (s > -92. && s < 6.) { float i2 = floor((-7. - s) / 6.5 + .5); if (i2 > -.5 && i2 < 11.5) { float x = s + 7. + i2 * 6.5 - 2.7, b2 = abs(l - (mod(i2, 2.) < .5 ? -3. : 3.)), es = fwidth(s) + .004; mark_ = max(mark_, max(smoothstep(.13 + es, .13 - es, abs(x)) * smoothstep(1.45 + el, 1.45 - el, b2), smoothstep(.12 + el, .12 - el, abs(b2 - 1.4)) * step(-1.3, x) * step(x, 0.))); } }
      roadG *= .45; roughnessFactor = .72; c *= 1. + light_ * .3;
    } else if (S > ${f(ROAD.planks)}) {
      // Up the beach over planks that the sun made pale.
      c = planks(q, e, fwidth(l) + .004, vec3(.12, .07, .04), vec3(.34, .215, .125)) * (.84 + .3 * n.r); c *= 1. - worn * .62; c = mix(c, sand * (.84 + .2 * m.g), smoothstep(.62, .78, n.b * .55 + m.r * .45 + smoothstep(3., .0, in_) * .16) * .75); c *= 1. + light_ * .5; roadG *= .4; roughnessFactor = .9;
    } else if (S > ${f(ROAD.glass)} && S < ${f(ROAD.city)}) {
      // Thick glass in a frame of old bronze. Below it the sea goes on: it bends what you see, so that all of it lies nearly straight below.
      vec3 eye = refract(normalize(at - cameraPosition), vec3(0., 1., 0.), .75); vec2 go = vec2(-eye.x, -eye.z) / max(.3, -eye.y), p1 = vec2(S, l) + go * 7., p2 = vec2(S, l) + go * 16.;
      float cell = abs(fract((S - ${f(ROAD.glass)}) / 12.5) - .5) * 12.5, frame = max(smoothstep(5.9 - e, 5.9 + e, cell), max(smoothstep(1.05 + el, 1.05 - el, in_), smoothstep(.2 + el, .2 - el, a)));
      vec4 v = nz(p2 * .016 + time * .002); below_ = mix(vec3(.002, .034, .075), vec3(.006, .115, .165), smoothstep(.25, .75, v.r)); float glow_ = net(p1 * .7 + 40.); below_ += vec3(.012, .08, .09) * glow_;
      // Two whales and a few large fish that take their time: dark, since pale shapes on the road looked like arrows.
      for (int i = 0; i < 2; i++) { bool fish = i > 0; float every = fish ? 19. : 44., big = fish ? .5 : 1.25; vec2 pp = fish ? p1 : p2; float k = floor(pp.x / every); vec2 o = vec2((k + .5) * every + (fish ? 3. : 6.) * sin(time * .11 + k * 2.), (rnd(vec2(k, 4.)) - .5) * (fish ? 9. : 4.) + .8 * sin(time * .13 + k * 1.7)), d = (pp - o) / big; d.y += sin(d.x * .3 - time * .8 + k) * .5 * smoothstep(2., -9., d.x);
        float body = 1. - length(vec2(d.x / 7.5, d.y / (1.9 + d.x * .09))), tail = 1. - max(abs(d.x + 7.4) / 1.6, abs(abs(d.y) - .8 - (-6.6 - d.x) * .6) / 1.1), fin = 1. - max(abs(d.x - 1.2 + abs(d.y) * .6) / 1.2, abs(abs(d.y) - 2.3) / 1.5); below_ *= 1. - (fish ? .55 : .7) * smoothstep(.0, .5, max(body, max(tail, fin))); }
      // Worn dull where everybody drives, so it grips.
      float dull = clamp(.1 + worn * .5 + .06 * m.b, 0., .6); vec3 frost = vec3(.17, .29, .31) * (.85 + .3 * m.g); c = frost * dull; below_ *= 1. - dull * .75;
      vec3 bronze = mix(vec3(.15, .085, .04), vec3(.07, .13, .105), smoothstep(.42, .66, m.r * .6 + g.g * .4 * near_ + n.b * .2)) * (.85 + .3 * m.b); bronze *= 1. - worn * .35; vec2 st = vec2(abs(fract(S / 1.25) - .5) * 1.25, in_ - .8); bronze *= 1. + .5 * smoothstep(.1 + e, .05, length(st)) * near_;
      float rim_ = smoothstep(5.5, 5.95, cell) + smoothstep(1.5, 1.05, in_) + smoothstep(.55, .2, a); below_ += vec3(.03, .17, .17) * clamp(rim_, 0., 1.) * (1. - .5 * dull); c = mix(c, bronze, frame); below_ *= 1. - frame; roadG *= .5; roughnessFactor = mix(.6, .8, frame);
    } else {
      // Paving of a city that sank: long rows of slabs, a border of waves, and mosaics. Past the drain it is older, green and half below the sand.
      float old = smoothstep(${f(ROAD.city)}, ${f(ROAD.city + 120)}, S), show = 1. - smoothstep(.12, .85, e), inner = half_ - 1.86, row = floor((l + inner) / inner * 2.5), v = fract((l + inner) / inner * 2.5), x = s / (3.1 + rnd(vec2(row + 20., 5.)) * 1.3) + rnd(vec2(row + 20., 1.)) * 7.;
      vec2 id = vec2(floor(x), row + 20.), d2 = vec2(min(fract(x), 1. - fract(x)) * 3.7, min(v, 1. - v) * inner * .4) + (m.rg - .5) * .14; float gap = min(d2.x, d2.y), r = rnd(id);
      vec3 pale = mix(vec3(.33, .245, .155), vec3(.2, .24, .15), old), deep_ = mix(vec3(.17, .125, .09), vec3(.075, .13, .095), old); c = mix(deep_, pale, smoothstep(.25, .75, n.r * .6 + m.b * .4)) * (.88 + .24 * mix(.5, g.r, near_)); c *= mix(1., .68 + .6 * r, .3 + .7 * show); c *= row > 1.5 && row < 2.5 ? .9 : 1.;
      c = mix(c, mix(vec3(.05, .055, .042), vec3(.025, .06, .035), old), smoothstep(.11 + e * .5, .02, gap) * show * .75); c *= 1. + .16 * smoothstep(.09, .15, gap) * smoothstep(.34, .18, gap) * show;
      // The border: a wave that runs along, in two colours.
      float h = (in_ - .56) / 1.25, wave = h - .5 - .27 * sin(s * 1.75 + sin(s * 1.75) * .6 + h * 1.4), clear_ = 1. - smoothstep(.35, 1.3, e), band = smoothstep(.0, .08, h) * smoothstep(1., .92, h); vec3 two = mix(vec3(.018, .1, .15), vec3(.33, .26, .165), mix(.3, smoothstep(-.06 - e * .4, .06 + e * .4, wave), clear_)); two = mix(two, vec3(.26, .06, .03), smoothstep(.83, .88, h) + smoothstep(.17, .12, h));
      float held = 1. - .55 * smoothstep(.45, .7, m.g * .5 + n.g * .5) - .25 * old; c = mix(c, two * (.85 + .25 * mix(.5, g.b, near_)), band * held);
      for (int i = 0; i < ${FLOORS.length}; i++) { vec2 fl = FLOOR[i]; vec2 u = vec2(l / ${f(WIDE)}, (S - fl.x) / ${f(LONG)}) + .5; if (u.y > 0. && u.y < 1. && abs(u.x - .5) < .49) {
        // Small stones close by, the whole picture from further away.
        vec2 many = vec2(30., 40.), cell = (floor(u * many) + .5) / many, fine = .5 - abs(fract(u * many) - .5); vec2 z = vec2(.25, 1.), o = vec2(fl.y * .25, 0.); float sharp = 1. - smoothstep(.1, .22, e); vec4 pic = textureGrad(floors, mix(u, cell, sharp) * z + o, vec2(dFdx(l) / ${f(WIDE * 4)}, dFdx(s) / ${f(LONG)}), vec2(dFdy(l) / ${f(WIDE * 4)}, dFdy(s) / ${f(LONG)}));
        vec3 stone_ = pic.rgb * .62 * (.88 + .24 * mix(.5, rnd(floor(u * many) + fl.x), sharp)) * (1. - .4 * sharp * smoothstep(.14, .05, min(fine.x, fine.y))); c = mix(c, stone_, pic.a * (.86 - .5 * smoothstep(.5, .72, m.g * .5 + n.g * .5) - .2 * old)); } }
      c *= 1. - worn * .55;
      // Sand from the verge, in tongues that never reach the line where everybody drives.
      float side_ = l > 0. ? 1. : -1., room_ = abs(vMore.x - side_ * half_) - 2.4, reach_ = min(smoothstep(.56 - .1 * old, .76, nz(vec2(s * .0135 + side_ * 3.7, side_ * 3.7 + 11.)).r) * (.5 + (1.9 + old) * nz(vec2(s * .052, side_ * 2.6)).g) + (g.r - .5) * .14 + (m.b - .5) * .6, room_), dust = smoothstep(el + .05, -el - .05, in_ - reach_) * step(.3, reach_);
      vec3 heap = sand * (.84 + .16 * m.g) * (.94 + .1 * sin(l * 5.5 + s * 1.3 + m.r * 7.) * near_); c = mix(c, heap, dust * .94); c *= 1. - (1. - dust) * smoothstep(.45, .0, in_ - reach_) * step(.3, reach_) * .25; line_ *= 1. - dust * .25;
      c *= 1. + light_ * .55; roadG *= .4; roughnessFactor = .88;
    }
    // A sill of bronze where one road ends and the next begins.
    float sill = min(min(abs(S - ${f(ROAD.stone)}), abs(S - ${f(ROAD.planks)})), min(min(abs(S - ${f(ROAD.glass)}), abs(S - ${f(ROAD.city)})), abs(S - ${f(ROAD.pool)}))), on = smoothstep(.4 + e, .4 - e, sill); c = mix(c, vec3(.17, .125, .075) * (.85 + .3 * m.b), on); below_ *= 1. - on;
    c *= .8 + .2 * smoothstep(.0, 1.6, in_); float paint = max(line_, mark_ * (1. - worn * .4)); c = mix(c, ink, paint * .94); below_ *= 1. - paint; if (s > -.1 && s < 2.5) c = was;
  }
  diffuseColor.rgb = c;`;
