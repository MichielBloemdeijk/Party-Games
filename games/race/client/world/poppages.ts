import * as THREE from "three";
import { software, solid } from "../../../../core/client/device.ts";
import { noiseUniform, patch, WORLD, WORLD_AT } from "../../../../core/client/shade.ts";
import { Bag, lamplit, type Steps, type V3 } from "./kit.ts";
import type { Yard } from "./parts.ts";

// The road of the pop-up book, for graphics on Max only: every page has its own print. It is sheet music at the start, a watercolour sea, a treasure map with a
// dotted route, pleated paper, a comic with the castle and the dragon in it, and squared paper on which somebody still draws. At the edge of the book the
// sea folds up into one great wave of pleated paper, and you drive through it.

const f = (v: number) => v.toFixed(2);
/** Where each page of the road begins, in metres along the lap. The arches and the gate of the castle stand there. The music goes on over the line. */
const PART = { sea: 232, map: 664, pleats: 938, comic: 1258, squares: 1500, music: 2052 };
/** The wave: where it begins to rise, where it is whole, and where it has gone down again. */
const WAVE = { from: 492, up: 548, down: 622, to: 662 };

// ---------------------------------------------------------------- the drawings

type Pen = CanvasRenderingContext2D;
const CELL = 256;
/** Drawings in 4 by 4 squares, each 100 by 100 with the middle at 0, 0 and up where you drive to. What is red is ink, and what is green is filled with a colour. */
const DRAWINGS: ((g: Pen, line: (...p: number[]) => void, area: (...p: number[]) => void) => void)[] = [
  // The sea: a boat, a whale, an anchor, three birds.
  (_, line, area) => { area(-34, 12, 34, 12, 22, 30, -22, 30); area(-2, -38, -2, 6, -30, 6); area(4, -28, 4, 6, 28, 6); line(-34, 12, 34, 12, 22, 30, -22, 30, -34, 12); line(1, 12, 1, -42); line(-2, -36, -30, 6, -2, 6); line(4, -28, 28, 6, 4, 6); },
  (g, line) => { g.beginPath(); g.moveTo(-38, 8); g.bezierCurveTo(-36, -26, 10, -26, 22, 2); g.quadraticCurveTo(28, 8, 34, -10); g.lineTo(22, -20); g.lineTo(38, -16); g.lineTo(46, -26); g.lineTo(42, -6); g.bezierCurveTo(38, 30, -34, 34, -38, 8); both(g); g.beginPath(); g.arc(-24, 4, 2.4, 0, 7); g.stroke(); line(-14, -24, -14, -34, -22, -40); line(-14, -34, -6, -40); },
  (g, line) => { g.beginPath(); g.arc(0, -30, 7, 0, 7); g.stroke(); line(0, -23, 0, 32); line(-14, -14, 14, -14); g.beginPath(); g.arc(0, 4, 28, 0.25, Math.PI - 0.25); g.stroke(); line(-34, 16, -27, 6, -18, 16); line(34, 16, 27, 6, 18, 16); },
  (g) => { for (const [x, y, s] of [[-18, -14, 1], [16, 2, 1.3], [-10, 26, 0.8]]) { g.beginPath(); g.arc(x - 9 * s, y, 9 * s, Math.PI * 1.05, Math.PI * 1.95); g.arc(x + 9 * s, y, 9 * s, Math.PI * 1.05, Math.PI * 1.95); g.stroke(); } },
  // The map: a palm on its island, mountains, a compass, and the place where it is.
  (g, line) => { g.beginPath(); g.ellipse(0, 32, 38, 9, 0, 0, 7); both(g); g.beginPath(); g.moveTo(-4, 30); g.quadraticCurveTo(-6, 0, 8, -16); g.stroke(); for (const a of [-2.9, -2.2, -1.2, -0.4, 0.3]) { g.beginPath(); g.moveTo(8, -16); g.quadraticCurveTo(8 + Math.cos(a) * 18, -26 + Math.sin(a) * 14, 8 + Math.cos(a) * 32, -10 + Math.sin(a) * 18); g.stroke(); } line(16, 24, 30, 24); },
  (_, line, area) => { area(-44, 30, -20, -14, 2, 30); area(-12, 30, 14, -34, 42, 30); line(-44, 30, -20, -14, 2, 30); line(-10, 10, 14, -34, 42, 30); line(2, -8, 10, -14, 16, -8, 24, -13); line(-28, 2, -20, -4, -13, 2); },
  (g, line, area) => { g.beginPath(); g.arc(0, 0, 26, 0, 7); g.stroke(); for (let i = 0; i < 4; i++) { const c = Math.round(Math.cos(i * 1.5708)), s = Math.round(Math.sin(i * 1.5708)), p = (x: number, y: number) => [x * c - y * s, x * s + y * c]; area(...p(0, -44), ...p(7, -7), ...p(0, 0)); line(...p(0, -44), ...p(7, -7), ...p(0, 0), ...p(0, -44), ...p(-7, -7), ...p(0, 0)); } },
  (g, line) => { g.lineWidth = 11; line(-24, -24, 24, 24); line(24, -24, -24, 24); },
  // Pencil on squared paper: a house, a cat, the sun, a rocket.
  (g, line, area) => { area(-26, -4, 26, -4, 26, 34, -26, 34); line(-26, -4, 26, -4, 26, 34, -26, 34, -26, -4); line(-34, -2, 0, -36, 34, -2); g.strokeRect(-6, 12, 12, 22); g.strokeRect(-20, 6, 9, 9); g.strokeRect(12, 6, 9, 9); line(15, -21, 15, -36, 23, -36, 23, -13); },
  (g, line) => { g.beginPath(); g.ellipse(0, 18, 22, 22, 0, 0, 7); both(g); g.beginPath(); g.arc(0, -14, 17, 0, 7); both(g); line(-16, -20, -15, -40, -4, -30); line(16, -20, 15, -40, 4, -30); for (const x of [-6, 6]) { g.beginPath(); g.arc(x, -17, 1.6, 0, 7); g.stroke(); } line(-3, -10, 0, -7, 3, -10); for (const e of [-1, 1]) { line(e * 8, -9, e * 28, -13); line(e * 8, -7, e * 28, -4); } g.beginPath(); g.moveTo(20, 30); g.quadraticCurveTo(46, 30, 38, 4); g.stroke(); },
  (g, line) => { g.beginPath(); g.arc(0, 0, 18, 0, 7); both(g); for (let i = 0; i < 10; i++) { const a = i * 0.628; line(Math.cos(a) * 25, Math.sin(a) * 25, Math.cos(a) * (i % 2 ? 36 : 43), Math.sin(a) * (i % 2 ? 36 : 43)); } for (const x of [-6, 6]) line(x, -5, x, -2); g.beginPath(); g.arc(0, 2, 8, 0.3, 2.84); g.stroke(); },
  (g, line, area) => { area(-12, 14, -28, 32, -12, 27); area(12, 14, 28, 32, 12, 27); g.beginPath(); g.moveTo(0, -44); g.bezierCurveTo(20, -22, 14, 12, 12, 26); g.lineTo(-12, 26); g.bezierCurveTo(-14, 12, -20, -22, 0, -44); both(g); g.beginPath(); g.arc(0, -12, 6, 0, 7); g.stroke(); line(-12, 14, -28, 32, -12, 27); line(12, 14, 28, 32, 12, 27); line(-6, 30, -8, 42); line(0, 30, 0, 46); line(6, 30, 8, 42); },
  // The comic: two bursts with a word, and a cloud with one.
  (g) => burst(g, "POW!", 11), (g) => burst(g, "ZAP!", 13),
  (g) => { g.beginPath(); for (let i = 0; i < 9; i++) { const a = i * 0.698; g.arc(Math.cos(a) * 28, Math.sin(a) * 18, 14, a - 1.1, a + 1.1); } g.closePath(); both(g); say(g, "ROAR", 25); },
  // A clef for the music.
  (g) => { g.lineWidth = 5; g.beginPath(); g.moveTo(2, 12); g.bezierCurveTo(-8, 8, -4, -4, 6, -2); g.bezierCurveTo(20, 2, 18, 24, 0, 24); g.bezierCurveTo(-24, 22, -22, -2, -4, -14); g.bezierCurveTo(12, -26, 10, -46, 2, -44); g.bezierCurveTo(-8, -40, 0, -10, 6, 34); g.bezierCurveTo(6, 46, -10, 44, -8, 36); g.stroke(); },
];
function both(g: Pen): void { g.fill(); g.stroke(); }
function say(g: Pen, text: string, size: number): void { g.font = `900 ${size}px "Party", "Arial Black", sans-serif`; g.textAlign = "center"; g.textBaseline = "middle"; g.fillStyle = "#f00"; g.fillText(text, 0, 1, 74); g.fillStyle = "#0f0"; }
function burst(g: Pen, text: string, points: number): void { g.beginPath(); for (let i = 0; i < points * 2; i++) { const a = (i / points) * Math.PI, r = i % 2 ? 31 : 41 + (i % 3) * 3; g.lineTo(Math.cos(a) * r, Math.sin(a) * r * 0.92); } g.closePath(); both(g); say(g, text, 23); }

let drawn: THREE.CanvasTexture | null = null;
/** The picture with all drawings, made once. */
function drawings(): THREE.CanvasTexture {
  if (drawn) return drawn; const c = document.createElement("canvas"); c.width = c.height = CELL * 4; const g = c.getContext("2d")!; g.fillStyle = "#000"; g.fillRect(0, 0, c.width, c.height); g.globalCompositeOperation = "lighter";
  DRAWINGS.forEach((draw, i) => {
    g.save(); g.translate(((i % 4) + 0.5) * CELL, (Math.floor(i / 4) + 0.5) * CELL); g.scale(CELL / 100, CELL / 100); g.strokeStyle = "#f00"; g.fillStyle = "#0f0"; g.lineWidth = 3.4; g.lineCap = g.lineJoin = "round";
    const trace = (p: number[]) => { g.beginPath(); for (let k = 0; k < p.length; k += 2) g.lineTo(p[k], p[k + 1]); };
    draw(g, (...p) => { trace(p); g.stroke(); }, (...p) => { trace(p); g.fill(); }); g.restore();
  });
  drawn = new THREE.CanvasTexture(c); drawn.anisotropy = 8; return drawn;
}

// ---------------------------------------------------------------- the road

/** Repaints the road. The shared road has one material, so this looks for it once everything stands there. */
export function pagesOfRoad(y: Yard): void {
  if (software) return;
  const mark = new THREE.Object3D(); let done = false; mark.matrixAutoUpdate = false; y.extra.push(mark);
  y.moving.push(() => {
    if (done || !mark.parent) return; done = true;
    mark.parent.traverse((o) => { const m = (o as THREE.Mesh).material as THREE.Material | undefined; if (m && !Array.isArray(m) && (m.userData.patches as string[] | undefined)?.some((p) => p.startsWith("road0"))) patch(m, { key: "poppages", uniforms: { drawings: { value: drawings() } }, head: HEAD, rough: SURFACE(y.main.length, y.t.jumps.filter((j) => !j.path).flatMap((j) => [j.s - j.long, j.s - 1.2])) }); });
  });
}
const HEAD = `uniform sampler2D drawings;
float hs(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
float on_(float d, float e) { return smoothstep(e, -e, d); }
/** One drawing: \`o\` from -.5 to .5, x to the right and y to where you drive. */
vec2 draw_(float n, vec2 o, vec2 dx, vec2 dy) { if (max(abs(o.x), abs(o.y)) > .49) return vec2(0.); vec2 cell = vec2(mod(n, 4.), 3. - floor(n / 4.)); return textureGrad(drawings, (cell + .5 + o) * .25, dx * .25, dy * .25).rg; }`;
/** `folds` are the marks across the road before and on every ramp: a dark band lies below them, so that they are clear on pale paper too. */
const SURFACE = (length: number, folds: number[]) => `
  float s = vRoad.x < 0. ? vRoad.x + ${f(length)} : vRoad.x, l = vRoad.y, half_ = vRoad.z, kind = vRoad.w, off = abs(l), room = half_ - off, el = fwidth(l) * .8 + .004, es = fwidth(vRoad.x) * .8 + .004, e = el + es, near_ = 1. - smoothstep(.25, 1.1, es);
  vec2 q = vec2(vRoad.x, l), px = dFdx(q), py = dFdy(q); vec3 c = diffuseColor.rgb, k = c; bool verge = kind > 1.5 && kind < 2.5;
  if (kind < .5 || (verge && vMore.y < .5)) {
    vec4 big = nz(q * .013 + .3), mid = nz(q * vec2(.045, .07)), fine = nz(q * .37); vec3 ink = vec3(.035, .04, .12), line = ink; float old = clamp(dot(c, vec3(.3, .6, .1)) / .15, .55, 1.15), dash = 0.; old = mix(old, 1., max(on_(room - .5, .1 + e), on_(off - .14, .06 + e)));
    // Drawings lie in a row along the road: every so many metres one, by turns to the left and to the right.
    float gap = 1e3, first = 0., many = 1., wide = 6.4, side = 2.6, ink_ = .8, fill_ = .5; vec3 tint = vec3(1.);
    float mid_ = on_(off - .09, .05 + el) * on_(abs(fract(vRoad.x / 9.) - .5) * 9. - 1.6, .1 + es), begin = 0.;
    if (s < ${f(PART.sea)} || s > ${f(PART.music)}) {
      // Sheet music. The five lines run along the road, and the notes are only now and then.
      begin = s > ${f(PART.music)} ? s - ${f(PART.music)} : 1e3; k = mix(vec3(.4, .33, .225), vec3(.47, .405, .295), big.g); old = mix(old, 1., .45);
      float staff = on_(abs(abs(fract(l / 1.7 + .5) - .5) * 1.7) - .045, .03 + el) * on_(off - 3.6, .02) * step(kind, .5); k = mix(k, ink, staff * .62);
      // A printed border along both sides: a blue band with a row of bows, and a thin red line.
      if (kind < .5) { float bow_ = on_(length(vec2((fract(vRoad.x / 2.4) - .5) * 2.4, room - 2.05)) - 1.02, .05 + e); k = mix(k, vec3(.1, .19, .43), max(on_(room - 1.35, .04 + el), mix(.55 * on_(room - 2.8, .3), bow_, near_)) * on_(.62 - room, .03 + el) * .9); k = mix(k, vec3(.46, .08, .07), on_(abs(room - 3.25) - .07, .03 + el) * .8); }
      if (kind < .5 && (vRoad.x < -100. || vRoad.x > 30.)) {
        // They are printed in warm colours, so that nobody takes one for a hole or a boost. They stand upright for who drives there: a head on a line, a stem, and a flag or a second note.
        float N = 15., id = floor(vRoad.x / N), h = hs(vec2(id, 3.)), at = (floor(h * 5.) - 2.) * .85, two = step(.55, hs(vec2(id, 5.))); vec2 o = vec2(l - at, (fract(vRoad.x / N) - .5) * N / 2.1 + 1.6) / 1.2, r = vec2(o.x * .94 + o.y * .34, o.y * .94 - o.x * .34); float some = step(.2, hs(vec2(id, 8.)));
        float note = max(on_(length(r / vec2(.85, .62)) - 1., .1 + e), on_(max(abs(o.x - .74) - .1, abs(o.y - 1.7) - 1.7), .03 + e)); vec2 p2 = o - vec2(2.3, .35), r2 = vec2(p2.x * .94 + p2.y * .34, p2.y * .94 - p2.x * .34);
        note = max(note, two * max(max(on_(length(r2 / vec2(.85, .62)) - 1., .1 + e), on_(max(abs(p2.x - .74) - .1, abs(p2.y - 1.7) - 1.7), .03 + e)), on_(max(abs(o.x - 1.89) - 1.25, abs(o.y - 3.35 - (o.x - .74) * .152) - .24), .04 + e))); note = max(note, (1. - two) * on_(max(abs(o.x - 1.2) - .55, abs(o.y - 3.2 + (o.x - .74) * .9) - .3), .04 + e));
        if (vRoad.x > 30. && vRoad.x < 60.) { note = draw_(15., vec2(l, (vRoad.x - 45.) / 2.1) / 8.5, vec2(px.y, px.x / 2.1) / 8.5, vec2(py.y, py.x / 2.1) / 8.5).r; some = 1.; }
        float hue = mod(id, 3.); k = mix(k, hue < 1. ? vec3(.44, .06, .06) : hue < 2. ? vec3(.42, .19, .05) : vec3(.24, .07, .3), note * some * .82);
        k = mix(k, ink, on_(abs(fract(vRoad.x / 57.) * 57. - 28.5) - .14, .05 + es) * on_(off - 3.42, .03) * .6);
      }
    } else if (s < ${f(PART.map)}) {
      // Watercolour: washes over each other, and the paint is darkest where the edge of a wash dried.
      begin = s - ${f(PART.sea)}; float a = big.r * .7 + mid.g * .3, b = nz(q * .0083 + 5.).g * .75 + mid.r * .25; k = mix(vec3(.075, .16, .43), vec3(.125, .275, .56), smoothstep(.3, .7, a)); k = mix(k, vec3(.2, .4, .64), smoothstep(.5, .53, b) * .55); k = mix(k, vec3(.05, .1, .34), (1. - smoothstep(0., .035, abs(b - .5))) * step(b, .515) * .45); k *= .84 + .32 * fine.r;
      line = vec3(.86, .85, .8); dash = mid_; old = mix(old, 1., .3); gap = 46.; many = 4.; tint = vec3(.55, .68, .78); ink = vec3(.68, .78, .86); ink_ = .62; fill_ = .2;
      // The wave stands over it.
      float under = smoothstep(${f(WAVE.from + 14)}, ${f(WAVE.up)}, s) * smoothstep(${f(WAVE.to)}, ${f(WAVE.down + 4)}, s); k *= 1. - under * .36 * smoothstep(-9., 9., l);
    } else if (s < ${f(PART.pleats)}) {
      // The map: old paper, a coast, and a dotted route that goes where you go.
      begin = s - ${f(PART.map)}; k = mix(vec3(.33, .215, .095), vec3(.44, .315, .165), smoothstep(.25, .75, big.r * .6 + mid.g * .4)); k *= .9 + .2 * fine.r; ink = vec3(.13, .055, .025); line = ink; old = mix(old, 1., .35);
      float shore = texture2D(noise, vec2(s * .0034 + 2., l * .006), 1.5).b - .5, w = fwidth(shore) + .0012; k = mix(k, vec3(.2, .27, .26), smoothstep(-w, w, shore) * .42); k = mix(k, ink, (1. - smoothstep(w, w * 2., abs(shore))) * .4);
      float way = 2.1 * sin(s * .043), d = abs(fract(s / 5.2) - .5) * 5.2; if (kind < .5) k = mix(k, vec3(.34, .035, .02), on_(abs(l - way) - .27, .06 + el) * mix(.5, on_(d - 1.35, .1 + es), near_) * .95);
      gap = 41.; many = 4.; first = 4.; side = 4.4; wide = 5.; tint = vec3(.52, .38, .18);
    } else if (s < ${f(PART.comic)}) {
      // Coloured paper with folds that run along the road, each sheet a little over the one before it.
      float S = 64., at = (s - ${f(PART.pleats)}) / S, id = mod(floor(at), 4.); begin = fract(at) * S; k = id < 1. ? vec3(.225, .105, .28) : id < 2. ? vec3(.4, .15, .14) : id < 3. ? vec3(.12, .16, .37) : vec3(.42, .235, .105);
      float w = half_ / 3., p = fract(l / w), fold = on_(.5 - abs(p - .5) - .012, .012 + el / w); k *= mix(1.22, .72, smoothstep(.5 - el / w, .5 + el / w, p)); k *= 1. - .1 * abs(p * 2. - 1.); k += k * .55 * fold; k *= 1. - .3 * on_(abs(p - .5) - .015, .015 + el / w); k *= .9 + .2 * fine.r; k *= .88 + .24 * big.g; line = vec3(.86, .82, .74); old = mix(old, 1., .4);
    } else if (s < ${f(PART.squares)}) {
      // A comic: large pictures with a white gutter between them, printed in dots.
      float S = 48.4, at = (s - ${f(PART.comic)}) / S, id = mod(floor(at), 3.), u = fract(at) * S; vec3 a = id < 1. ? vec3(.135, .27, .53) : id < 2. ? vec3(.45, .165, .17) : vec3(.27, .15, .4), b = id < 1. ? vec3(.3, .47, .62) : id < 2. ? vec3(.55, .32, .21) : vec3(.47, .27, .47);
      vec2 d = vec2(vRoad.x / 1.5, l / .8); d = vec2(d.x + d.y, d.y - d.x) * .7071; float tone = clamp(.5 - .42 * cos(u / S * 6.283) - .1 * room / half_, .06, .62), r = sqrt(tone / 3.1416), dots = mix(tone, on_(length(fract(d) - .5) - r, .05 + e * .5), 1. - smoothstep(.14, .5, e)); k = mix(a, mix(a, b, .7), dots) * (.92 + .16 * fine.r); line = vec3(.88, .85, .76); old = mix(old, 1., .3);
      float cut = min(u, S - u); k = mix(k, vec3(.02, .025, .07), on_(cut - .95, .06 + es)); k = mix(k, vec3(.6, .56, .47), on_(cut - .5, .06 + es)); gap = S; first = 12.; many = 3.; wide = 8.6; side = 1.7; tint = id < 1. ? vec3(.62, .3, .27) : id < 2. ? vec3(.55, .5, .4) : vec3(.3, .4, .62); ink_ = .9; fill_ = .85; ink = vec3(.02, .025, .07); begin = floor(at) < 1. ? u : 9.;
    } else {
      // Squared paper with drawings in pencil.
      begin = s - ${f(PART.squares)}; k = mix(vec3(.25, .29, .325), vec3(.32, .35, .36), big.g) * (.95 + .1 * fine.r); old = mix(old, 1., .45); vec3 rule = vec3(.09, .19, .42); float along = on_(abs(fract(l / 1.15) - .5) * -1.15 + .54, .02 + el), over = on_(abs(fract(vRoad.x / 1.9) - .5) * -1.9 + .9, .03 + es);
      k = mix(k, rule, along * .6 * (1. - smoothstep(.12, .5, el))); k = mix(k, rule, over * .5 * (1. - smoothstep(.1, .4, es))); k = mix(k, vec3(.5, .13, .13), on_(abs(l + half_ - 1.75) - .06, .03 + el) * .6); ink = vec3(.075, .08, .13); gap = 38.; first = 8.; many = 4.; wide = 6.8;
      float n_ = mod(floor(s / gap), 4.); tint = n_ < 1. ? vec3(.5, .22, .2) : n_ < 2. ? vec3(.48, .3, .12) : n_ < 3. ? vec3(.5, .37, .1) : vec3(.2, .3, .52); fill_ = .55 * (.35 + .65 * smoothstep(.35, .5, nz(vec2(s * .1 + l * .55, l * .1 - s * .02)).g));
    }
    k *= old;
    if (kind < .5 && gap < 900.) { float at = (first == 12. ? s - ${f(PART.comic)} : s) / gap, id = floor(at); vec2 o = vec2(l - (mod(id, 2.) < .5 ? side : -side), (fract(at) - .5) * gap / 2.1) / wide; vec2 pic = draw_(first + mod(id, many), o, vec2(px.y, px.x / 2.1) / wide, vec2(py.y, py.x / 2.1) / wide); k = mix(k, tint, pic.g * fill_); k = mix(k, ink, pic.r * ink_); }
    // Where a sheet begins: its white edge, and its shadow on the sheet before.
    if (begin < 900.) { k = mix(k, vec3(.62, .58, .48), on_(begin - .32, .05 + es)); }
    k = mix(k, vec3(.05, .06, .16), max(0., ${folds.map((at) => `on_(abs(s - ${f(at)}) - .8, .08 + es)`).join(" + ")}) * .8);
    if (verge) k *= .78;
    if (kind < .5) {
      // Lines, by position and not by how light they are.
      float edge_ = on_(abs(off - half_ + .34) - .11, .03 + el), start_ = step(0., vRoad.x) * step(vRoad.x, 2.4), lum = dot(c, vec3(.3, .6, .1)), grid = step(-92., vRoad.x) * step(vRoad.x, 0.) * smoothstep(.36, .5, lum) * step(off, 5.) * step(.5, off);
      k = mix(k, line, max(edge_ * .92, dash * .8)); k = mix(k, ink, grid); k = mix(k, c, start_);
    }
    diffuseColor.rgb = k; roadR = 0.; roadG = .12; roughnessFactor = .95;
  }`;

// ---------------------------------------------------------------- the wave

/** From the page to its lip, to the right of the middle of the road and up from it. It is nowhere lower over the road than a lorry that jumps. */
const SHAPE: [number, number][] = [[17.6, -3], [19.6, 3], [20.6, 8.5], [19.6, 14], [16, 18.6], [10.5, 21.4], [4, 21.8], [-2, 20.2], [-6.8, 17], [-9.4, 13.4]];
let water: THREE.Material | null = null;
export function* paperWave(y: Yard): Steps {
  if (software) return;
  const curve = new THREE.CatmullRomCurve3(SHAPE.map(([a, h]) => new THREE.Vector3(a, h, 0))), b = new Bag(), STEP = 3, ROWS = 18, ease = (t: number) => { const v = Math.max(0, Math.min(1, t)); return v * v * (3 - 2 * v); };
  const at = (s: number, j: number, fold: number): V3 => {
    const grown = Math.min(ease((s - WAVE.from) / (WAVE.up - WAVE.from)), ease((WAVE.to - s) / (WAVE.to - WAVE.down))), u = (0.1 + 0.9 * grown) * (j / ROWS), p = curve.getPoint(u), t = curve.getTangent(u), q = y.at(s, p.x + t.y * fold), base = y.at(s, 0);
    return [q.x, base.y + p.y - t.x * fold, q.z];
  };
  for (let s = WAVE.from, i = 0; s < WAVE.to; s += STEP, i++) {
    yield; const f0 = i % 2 ? 0.55 : -0.55;
    for (let j = 0; j < ROWS; j++) {
      // Every pleat is flat, so that the light falls on it as on folded paper.
      const p = [at(s, j, f0), at(s + STEP, j, -f0), at(s + STEP, j + 1, -f0), at(s, j + 1, f0)], n = new THREE.Vector3(...p[1]).sub(new THREE.Vector3(...p[0])).cross(new THREE.Vector3(...p[3]).sub(new THREE.Vector3(...p[0]))).normalize(), uv = [[s, j], [s + STEP, j], [s + STEP, j + 1], [s, j + 1]];
      const k = p.map((v, m) => b.point(...v, n.x, n.y, n.z, [1, 1, 1], 1, uv[m][0], uv[m][1] / ROWS, 0)); b.index.push(k[0], k[1], k[2], k[0], k[2], k[3]);
    }
  }
  water ??= patch(lamplit(solid({ vertexColors: true, roughness: 0.95, side: THREE.DoubleSide })), { key: "popwave", uniforms: { noise: noiseUniform }, head: `${WORLD} varying vec2 vOn; uniform sampler2D noise; vec3 glow_ = vec3(0.);\nfloat on_(float d, float e) { return smoothstep(e, -e, d); }`, move: "vOn = uv;", vertex: WORLD_AT, light: "totalEmissiveRadiance += glow_;", color: `
    float s = vOn.x, grown = min(smoothstep(${f(WAVE.from)}, ${f(WAVE.up)}, s), smoothstep(${f(WAVE.to)}, ${f(WAVE.down)}, s)), m = vOn.y * (.1 + .9 * grown) * 56., top = (.1 + .9 * grown) * 56., left = top - m, e = fwidth(m) + fwidth(s) * .5 + .02;
    // The lip is cut in round claws of foam. Below it are strips of blue paper, one over the other, each with a white edge.
    float claw = abs(sin(s * .39)) * 2.3 + abs(sin(s * .97 + 1.)) * .8; if (left < 2.9 - claw && grown > .02) discard;
    float bend = sin(s * .085) * 1.5 + sin(s * .19 + 1.) * .5, v = (left + bend) / 7.4, id = floor(v), t = fract(v) * 7.4; vec3 k = id < 1. ? vec3(.42, .62, .8) : id < 2. ? vec3(.17, .4, .74) : id < 3. ? vec3(.07, .235, .6) : id < 4. ? vec3(.24, .5, .78) : id < 5. ? vec3(.055, .17, .48) : id < 6. ? vec3(.12, .33, .68) : vec3(.045, .13, .4);
    k *= 1. - .42 * smoothstep(1.5, 0., t); k = mix(k, vec3(.9, .9, .86), on_(7.4 - t - .28, .05 + e * .5)); vec4 n = texture2D(noise, vec2(s * .05, m * .05)); k *= .88 + .24 * n.r;
    // Fine printed lines in every other strip.
    float r = abs(fract(t / 1.2) - .5) * 1.2; k = mix(k, k * 1.35, on_(r - .09, .03 + e) * (1. - smoothstep(.15, .5, e)) * step(1.6, t) * step(t, 6.6) * mod(id, 2.));
    float foam = left - 2.9 + claw; k = mix(k, vec3(.92, .92, .89), on_(foam - 2. - .7 * sin(s * 1.7), .06 + e)); k = mix(k, vec3(.3, .5, .75), on_(abs(foam - 1.1) - .07, .03 + e) * .7);
    diffuseColor.rgb = k; glow_ = k * vec3(.2, .24, .3);` });
  const mesh = new THREE.Mesh(b.shape(y.light), water); mesh.receiveShadow = false; mesh.castShadow = false; mesh.matrixAutoUpdate = false; y.extra.push(mesh);
}
/** Nothing else may stand where the wave rises: true for places in its way. */
export const inWave = (x: number, z: number): boolean => !software && x > 292 && x < 316 && z > -106 && z < 74;
// ---------------------------------------------------------------- the pencil

/** A pencil as long as a street: it leans over the road, and its point has just drawn what you drive over. `beam` of the kit that is printed as card. */
export function pencil(y: Yard, page: number, s = 1622): void {
  if (software) return; const { kit: k } = y, foot = y.at(s, -(y.wall(s, -1) + 9.8)), over = y.at(s, y.wall(s, 1) + 11), H = 38, from: V3 = [foot.x, page, foot.z], way = new THREE.Vector3(over.x - foot.x, H - page, over.z - foot.z), long = way.length(); way.normalize(); k.put(0, 0, 0);
  const side = new THREE.Vector3(0, 1, 0).cross(way).normalize(), up = way.clone().cross(side), ring = (t: number, r: number): V3[] => Array.from({ length: 6 }, (_, i) => { const a = (i / 6) * Math.PI * 2 + 0.52, p = way.clone().multiplyScalar(t).addScaledVector(side, Math.cos(a) * r).addScaledVector(up, Math.sin(a) * r); return [from[0] + p.x, from[1] + p.y, from[2] + p.z]; });
  // The point, the wood that was cut, the paint, a band of metal and the rubber.
  const parts: [number, number, string][] = [[0, 0.05, "#262c48"], [2.6, 0.75, "#262c48"], [2.6, 0.75, "#f0cf9a"], [9.5, 2.5, "#f0cf9a"], [9.5, 2.6, "#f2442e"], [long - 7, 2.6, "#f2442e"], [long - 7, 2.75, "#ffe189"], [long - 4, 2.75, "#ffe189"], [long - 4, 2.5, "#ff8f7d"], [long, 2.4, "#ff8f7d"]];
  for (let i = 0; i + 1 < parts.length; i += 2) { const a = ring(parts[i][0], parts[i][1]), b = ring(parts[i + 1][0], parts[i + 1][1]); for (let j = 0; j < 6; j++) { const n = (j + 1) % 6; k.quad(a[j], a[n], b[n], b[j], { color: i === 4 && j % 2 ? "#c62f1d" : parts[i][2], foot: 1 }); } }
}
