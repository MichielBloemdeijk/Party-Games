import * as THREE from "three";
import { noiseUniform, patch } from "../../../../core/client/shade.ts";
import type { Track } from "../../track.ts";
import { SKY } from "../../tracks/moon.ts";
import type { V3 } from "./kit.ts";
import type { Yard } from "./parts.ts";

// The road of Fake Moon, for graphics on Max only. It tells the joke: dust with boot prints, then sheets of wood on which somebody painted the same craters again
// and again, then the black floor of the studio, a street of cardboard, the steel of the ramp, and lino where people eat. All of it is paint in the shader.

const f = (v: number) => v.toFixed(2);
/** Metres along the lap. Every change lies at something you drive through: the edge of the dust, the stars, two gates, the foot of the ramp, and the hole behind it. */
const AT = { cloth: 632, card: 1085, stage: 1392, steel: 1474, dust: 1706 } as const;
/** What is printed on the floor: which picture, metres along, metres to the right, how wide. */
const INK: [cell: number, s: number, lat: number, wide: number][] = [[0, 664, 0, 7], [1, 768, 0, 7.6], [2, 1106, -1.6, 7], [3, 1148, 2.6, 4.4], [5, 1212, -1.5, 6.4], [6, 1262, 1, 6], [2, 1322, 1.4, 6.6], [3, 1364, -2.6, 4.4], [4, 1418, 0, 7.4], [0, 1672, 0, 7]];

let drawn: THREE.CanvasTexture | null = null;
/** Eight prints, white on black. */
function prints(): THREE.CanvasTexture {
  if (drawn) return drawn; const c = document.createElement("canvas"); c.width = c.height = 1024; const g = c.getContext("2d")!; g.fillStyle = "#000"; g.fillRect(0, 0, 1024, 1024);
  const say = (text: string, size: number, y = 0) => { g.font = `900 ${size}px "Party", "Arial Black", sans-serif`; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(text, 0, y, 470); };
  const draw = [
    () => { say("MOON", 150, -26); say("SHEET 14 OF 14", 48, 80); }, () => { say("STAGE 3", 130, -20); say("(NOT THE MOON)", 48, 76); }, () => { say("FRAGILE", 124); g.lineWidth = 9; g.strokeRect(-240, -84, 480, 168); },
    // A glass and an umbrella, as on every box.
    () => { g.beginPath(); g.moveTo(-190, -96); g.lineTo(-70, -96); g.quadraticCurveTo(-72, 0, -118, 12); g.lineTo(-118, 78); g.lineTo(-80, 96); g.lineTo(-180, 96); g.lineTo(-142, 78); g.lineTo(-142, 12); g.quadraticCurveTo(-188, 0, -190, -96); g.fill(); g.beginPath(); g.arc(120, 0, 92, Math.PI, 0); g.fill(); g.lineWidth = 13; g.beginPath(); g.moveTo(120, 0); g.lineTo(120, 76); g.arc(142, 76, 22, Math.PI, 0, true); g.stroke(); },
    () => { say("TAKE 4,018", 104, -20); say("LAST ONE, PROMISE", 46, 66); },
    () => { for (let i = 0, x = -220; x < 215; i++) { const w = 5 + ((i * 7) % 4) * 5; g.fillRect(x, -100, w, 150); x += w + 6 + ((i * 5) % 3) * 6; } say("1 CITY, FLAT PACKED", 42, 84); },
    () => { say("TINY TOWN", 100, -24); say("DO NOT STEP ON IT", 46, 62); },
  ];
  draw.forEach((d, i) => { g.save(); g.translate((i % 2) * 512 + 256, Math.floor(i / 2) * 256 + 128); g.fillStyle = g.strokeStyle = "#fff"; d(); g.restore(); });
  drawn = new THREE.CanvasTexture(c); drawn.anisotropy = 8; return drawn;
}

/** Paints over the tarmac in the shader of the road itself. `lamps` hang above the road in the studio, in order; only this place has a road of these colours. */
export function filmFloor(t: Track, moving: Yard["moving"], lamps: readonly V3[]): THREE.Object3D {
  const p = t.paths[0]; let gate = 0, out = 0; for (let i = 0; i + 1 < p.n; i++) { if (p.y[i] >= SKY && p.y[i + 1] < SKY) gate = i * p.step; if (p.y[i] < SKY && p.y[i + 1] >= SKY) out = i * p.step; }
  const mark = new THREE.Object3D(); let done = false; mark.matrixAutoUpdate = false;
  moving.push(() => { if (done || !mark.parent) return; done = true; mark.parent.traverse((o) => { const m = (o as THREE.Mesh).material as THREE.Material | undefined; if (m && !Array.isArray(m) && (m.userData.patches as string[] | undefined)?.some((k) => k.startsWith("road1"))) patch(m, {
    key: "moonroad", uniforms: { ink: { value: prints() }, noise: noiseUniform }, head: `uniform sampler2D ink; vec3 shine_ = vec3(0.);\nconst vec3 LAMP[${lamps.length}] = vec3[${lamps.length}](${lamps.map((q) => `vec3(${q.map(f).join(", ")})`).join(", ")});`,
    rough: PAINT(t.length, gate, out), light: "totalEmissiveRadiance += shine_;",
  }); }); });
  return mark;
}

const PAINT = (L: number, gate: number, out: number) => `
  float s = vRoad.x, l = vRoad.y, half_ = vRoad.z, kind = vRoad.w, S = s < 0. ? s + ${f(L)} : s; bool cut_ = half_ < 4.6;
  if (kind < .5 || (cut_ && kind > 1.5)) {
    vec2 q = vec2(s, l); float e = fwidth(s) + fwidth(l) + .002, close_ = 1. - smoothstep(.04, .4, e), mid_ = 1. - smoothstep(.15, 1.1, e), a = abs(l), rim = half_ - a;
    vec4 n = nz(q * .017), m = nz(q * .11), g = nz(q * .63); vec3 was = diffuseColor.rgb, c = was, to = (vec4(-vViewPosition, 0.) * viewMatrix).xyz, at = cameraPosition + to, eye = normalize(to);
    float off = l - vMore.x, t1 = (abs(off) - .85) / .5, worn = cut_ ? 0. : clamp((exp(-t1 * t1) * .5 + exp(-off * off / 9.) * .3) * (.4 + .6 * vMore.y), 0., .7);
    // What is printed here, if anything.
    vec4 ink_ = vec4(0., -99., 0., 1.); ${INK.map(([i, s, l, w], k) => `${k ? "else " : ""}if (S < ${f(s + 12)}) ink_ = vec4(${f(i)}, ${f(s)}, ${f(l)}, ${f(w)});`).join(" ")}
    vec2 iu = vec2((l - ink_.z) / ink_.w, (S - ink_.y) / (ink_.w * 1.1)) + .5; float word = texture2D(ink, vec2((mod(ink_.x, 2.) + iu.x) * .5, 1. - (floor(ink_.x * .5) + 1. - iu.y) * .25)).r * step(0., iu.x) * step(iu.x, 1.) * step(0., iu.y) * step(iu.y, 1.) * (cut_ ? 0. : 1.); word *= .55 + .45 * smoothstep(.3, .5, m.g);
    float set_ = cut_ ? step(at.z, ${f(SKY)}) : step(${f(gate)}, S) * step(S, ${f(out)});
    // Where the dust ends it lies in tongues over the wood.
    float edge_ = S + (n.g - .5) * 22. + (m.r - .5) * 7., cloth = cut_ ? 1. : smoothstep(-.5, .5, edge_ - ${f(AT.cloth)}) * smoothstep(.5, -.5, edge_ - ${f(AT.dust)});
    float line_ = 1.;
    if (set_ < .5) {
      vec3 moon_ = vec3(0.), wood_ = moon_;
      if (cloth < .99) {
        // Dust, pressed flat where everybody drives and loose at the sides.
        float soft = n.r * .5 + m.b * .5, loose = smoothstep(3.4, .3, rim + (m.r - .5) * 3.2); moon_ = mix(vec3(.135, .14, .168), vec3(.225, .23, .26), smoothstep(.28, .72, soft)) * (.86 + .28 * mix(.5, g.g, close_)); moon_ = mix(moon_, vec3(.31, .315, .35) * (.88 + .24 * mix(.5, g.r, close_)), loose * .7); moon_ *= 1. - worn * .5;
        // Small round marks at the sides, lit like the craters beside the road but much weaker, so that nobody takes them for holes.
        for (int k = 0; k < 2; k++) { float z = k == 0 ? 4.3 : 8.9; vec2 p = at.xz / z + float(k) * 7.3, i = floor(p), v = fract(p) - .5 - (vec2(rnd(i + 2.), rnd(i + 5.)) - .5) * .4; float r = .12 + .13 * rnd(i + 9.), d = length(v) / r, on = step(.5, rnd(i)) * mid_ * smoothstep(6.2, 4., rim), side = dot(v / max(length(v), .001), vec2(-.79, .61));
          moon_ *= 1. + on * (smoothstep(1.02, .86, d) * smoothstep(.3, .9, d) * side * -.55 + smoothstep(.92, 1.06, d) * smoothstep(1.42, 1.1, d) * side * .5 - .12 * smoothstep(1., .7, d)); }
        // The tracks of two moon cars that did not hurry.
        for (int k = 0; k < 2; k++) { float mid = k == 0 ? -2.6 + 1.9 * sin(s * .021) + .7 * sin(s * .057) : 3. + 1.6 * sin(s * .017 + 2.), w = abs(abs(l - mid) - 1.05), in_ = smoothstep(.26 + e, .2, w); float bar = mix(.5, smoothstep(.25, .4, abs(fract(s / .62 + abs(l - mid) * .5) - .5) * 2.), close_);
          moon_ *= 1. - in_ * (.16 + .2 * bar) * mid_; moon_ *= 1. + .2 * smoothstep(.24, .32, w) * smoothstep(.5, .36, w) * mid_; }
        // Somebody walked here: left, right, left.
        for (int k = 0; k < 2; k++) { float sd = k == 0 ? 1. : -1., seg = floor(s / 46. + sd * .3), on = step(.3, rnd(vec2(seg, 4. + sd))), id = floor(s / 1.5), foot = mod(id, 2.) * 2. - 1.; vec2 v = vec2((fract(s / 1.5) - .5) * 1.5, l - sd * (half_ - 2.9) + sin(s * .09 + sd) * .5 - foot * .36);
          float sole = max(length(vec2((v.x - .14) / .4, v.y / .22)), .0), heel = length(vec2((v.x + .42) / .18, v.y / .18)), print_ = smoothstep(1.12, .9, min(sole, heel)) * on * mid_; moon_ *= 1. - print_ * (.5 + .2 * step(.5, fract(v.x / .16)) * close_); }
      }
      if (cloth > .01) {
        // Sheets of wood with a moon painted on them. It is the same picture on every sheet, and where cars drive the paint comes off.
        vec2 z = vec2(7.2, half_), id = floor(vec2(S, l) / z), u = fract(vec2(S, l) / z) * z, v = u - z * .5; float brush = nz(vec2(S * .5, l * .045)).g, tone = rnd(id + 3.);
        wood_ = mix(vec3(.15, .16, .205), vec3(.215, .225, .275), smoothstep(.3, .7, brush)) * (.88 + .24 * tone);
        for (int k = 0; k < 3; k++) { vec3 o = k == 0 ? vec3(1.1, -.14, 1.3) : k == 1 ? vec3(-2.1, .25, .7) : vec3(-2., -.27, .45); vec2 w = v - o.xy * vec2(1., half_ > 5. ? half_ : 5.); w.x *= .8; float d = length(w), wob = (brush - .5) * .09, lean = dot(w / max(d, .01), vec2(-.6, .8)), in_ = smoothstep(o.z + e, o.z - e, d + wob);
          wood_ = mix(wood_, mix(vec3(.075, .08, .125), vec3(.15, .16, .215), smoothstep(-.1, .1, lean * d / o.z + .25)), in_ * .9); wood_ = mix(wood_, mix(vec3(.3, .31, .36), vec3(.55, .56, .6), smoothstep(-.1, .1, lean)), smoothstep(.17 + e, .11, abs(d + wob - o.z - .12)) * .85); }
        vec3 bare = mix(vec3(.3, .175, .085), vec3(.4, .25, .13), nz(vec2(S * .03, l * .7)).r); float gone = smoothstep(.56, .68, m.g * .55 + brush * .25 + worn * .5), join = min(min(u.x, z.x - u.x), min(u.y, z.y - u.y)); wood_ = mix(wood_, bare, gone * .8);
        wood_ = mix(wood_, bare * 1.05, smoothstep(.16 + e, .08, join) * mid_); wood_ *= 1. - .8 * smoothstep(.045 + e * .6, .012, join) * mid_;
        vec2 cs = min(u, z - u) - vec2(.42, .34); wood_ *= 1. - .6 * smoothstep(.09 + e, .05, length(cs)) * close_; wood_ = mix(wood_, vec3(.5, .5, .55), word * .8);
      }
      c = mix(moon_, wood_, cloth);
    } else if (cut_) {
      // Lino in the canteen: large, soft squares, and a clean way through the middle.
      vec2 u = q / 2.1, w = abs(fract(u) - .5) * 2.1; float two = mod(floor(u.x) + floor(u.y), 2.), join = 1.05 - max(w.x, w.y); vec3 cream = vec3(.36, .3, .215), red = vec3(.225, .105, .08);
      c = mix(mix(cream, red, .5), mix(cream, red, two), .9 * (1. - smoothstep(.2, 1.3, e))) * (.86 + .26 * n.r) * (.93 + .14 * mix(.5, g.g, close_)); c *= 1. - .35 * smoothstep(.05 + e, .01, join) * close_; c *= .72 + .28 * smoothstep(.0, 1.3, rim + .6); line_ = 0.;
    } else if (S > ${f(AT.card)} && S < ${f(AT.stage)}) {
      // The street of the cardboard city is cardboard too: sheets with brown tape over the joints, waves inside, and a white line by hand.
      vec2 z = vec2(8.6, half_ * 1.02), v = vec2(S, l + half_ * .34), id = floor(v / z), u = v - id * z; float join = min(min(u.x, z.x - u.x), min(u.y, z.y - u.y) + .0), tone = rnd(id + 11.), wave_ = mix(.5, .5 + .5 * sin(l * 24.), close_ * .8);
      c = mix(vec3(.3, .205, .12), vec3(.37, .26, .16), smoothstep(.25, .75, n.r * .5 + m.r * .5)) * (.84 + .3 * tone) * (.96 + .08 * wave_); c *= 1. - worn * .4;
      // Here and there the top layer came off, and you see the waves.
      float torn = nz(vec2(S * .021, l * .05) + 3.7).r * .8 + m.g * .2, bare = smoothstep(.6, .612 + e * .02, torn), rib = .5 + .5 * sin(l * 15.); c = mix(c, vec3(.2, .125, .065) * (.75 + .6 * mix(.5, rib, close_)), bare); c = mix(c, vec3(.46, .35, .23), smoothstep(.022, .008, abs(torn - .6)) * mid_ * .7);
      float tape_ = smoothstep(.4 + e, .36, join + (g.r - .5) * .03) * mid_; c = mix(c, vec3(.3, .165, .068) * (.9 + .2 * m.g), tape_ * .75); c *= 1. - .3 * smoothstep(.05 + e, .01, join) * mid_;
      float dash = smoothstep(.17 + e, .1, abs(l + (nz(vec2(S * .013, 2.)).r - .5) * 1.6)) * smoothstep(2.1, 1.9, abs(fract(S / 9.) - .5) * 9. + (g.g - .5) * .5); c = mix(c, vec3(.6, .58, .52), dash * .7 * smoothstep(.3, .45, m.r) * (1. - step(.5, step(abs(S - ink_.y), ink_.w * .7))));
      c = mix(c, vec3(.055, .032, .025), word * .8);
    } else {
      float steel = step(${f(AT.steel)}, S), dull;
      if (steel > .5) {
        // The ramp: plates of steel with a pattern against slipping.
        vec2 z = vec2(4.2, half_ * .667), id = floor(vec2(S, l + half_) / z), u = fract(vec2(S, l + half_) / z) * z; float join = min(min(u.x, z.x - u.x), min(u.y, z.y - u.y)); vec2 k = vec2(S + l, S - l) / .56, i = floor(k), w = fract(k) - .5; float odd = mod(i.x + i.y, 2.), bump = smoothstep(.13, .07, abs(odd < .5 ? w.x : w.y)) * smoothstep(.46, .38, abs(odd < .5 ? w.y : w.x));
        c = mix(vec3(.12, .128, .155), vec3(.19, .2, .235), smoothstep(.3, .7, n.g * .5 + m.g * .5)) * (.86 + .28 * rnd(id + 5.)); c *= 1. + .32 * (bump - .2) * close_; c *= 1. - .65 * smoothstep(.07 + e, .02, join) * mid_; vec2 cs = min(u, z - u) - .3; c *= 1. + .8 * smoothstep(.1 + e, .06, length(cs)) * close_; c *= 1. - worn * .5; dull = .45;
      } else {
        // The floor of the studio: black, polished every night, in large plates.
        vec2 z = vec2(5.4, half_ * .5), id = floor(vec2(S, l) / z), u = fract(vec2(S, l) / z) * z; float join = min(min(u.x, z.x - u.x), min(u.y, z.y - u.y)); c = mix(vec3(.02, .021, .03), vec3(.036, .036, .047), smoothstep(.3, .7, n.r * .5 + m.b * .5)) * (.85 + .3 * rnd(id + 2.)); c *= 1. - .6 * smoothstep(.05 + e, .012, join) * mid_;
        float scuff = smoothstep(.6, .75, n.b * .6 + m.r * .4); c += vec3(.016, .015, .018) * (scuff + worn * .6); dull = .05 + .4 * worn + .3 * scuff;
        // Tape that says where actors stand: a cross or two short lines. Never an arrow.
        float k = floor(S / 11.), r = rnd(vec2(k, 3.)), kind_ = floor(rnd(vec2(k, 8.)) * 2.); vec2 v = vec2(S - (k + .5) * 11. - (rnd(vec2(k, 5.)) - .5) * 5., l - (r - .5) * 2. * (half_ - 2.6)); float b = .065 + e * .4;
        float up = smoothstep(b + e * .5, b - e * .5, kind_ < .5 ? abs(v.y) : abs(abs(v.y) - .4)) * step(abs(v.x), .9), over = smoothstep(b * 1.6 + e, b * 1.6 - e, abs(v.x)) * step(abs(v.y), .55) * step(kind_, .5), tape_ = max(up, over) * mid_ * (1. - step(.01, word)) * step(ink_.w * .8, abs(S - ink_.y));
        vec3 tint = rnd(vec2(k, 9.)) < .4 ? vec3(.62, .6, .55) : rnd(vec2(k, 9.)) < .7 ? vec3(.62, .13, .22) : vec3(.6, .36, .06); c = mix(c, tint * (.8 + .3 * m.g), tape_ * .85);
        // Cables cross below a mat of rubber.
        float x = abs(fract((S - ${f(gate + 58)} + l * .22) / 68.) - .5) * 68., mat_ = smoothstep(33.35 - e, 33.35 + e, x), rib = abs(34. - x); c = mix(c, vec3(.062, .06, .066) * (1. + .5 * smoothstep(.16, .06, abs(rib - .22)) * close_), mat_); c = mix(c, vec3(.42, .27, .05), smoothstep(.09 + e * .5, .05, abs(rib - .56)) * .75 * mid_); dull = mix(dull, .9, mat_);
        c = mix(c, vec3(.55, .54, .52), word * .8); dull = max(dull, word);
      }
      // The lamps above the road stand on their heads in it.
      vec3 r = reflect(eye, normalize(vec3((m.r - .5) * .03, 1., (m.g - .5) * .03))); vec2 d = normalize(r.xz + 1e-4); float slope = r.y / max(.02, length(r.xz)), sum = 0., first = floor((S - ${f(gate)}) / 25.) - 1.;
      for (int i = 0; i < 6; i++) { int j = int(first) + i; if (j < 0 || j >= LAMP.length()) continue; vec3 o = LAMP[j] - at; float t = dot(o.xz, d), miss = length(o.xz - d * t) / (1.6 + t * .02), high = (slope * t - o.y) / (3. + t * .1); if (t > 0.) sum += exp(-miss * miss - high * high); }
      float fres = .1 + .9 * pow(1. - clamp(-eye.y, 0., 1.), 3.); shine_ = (vec3(1.5, .92, .5) * min(sum, 1.4) * 1.7 + vec3(.05, .055, .085)) * fres * (1. - clamp(dull, 0., .9)) * (steel > .5 ? .55 : 1.);
    }
    if (!cut_) {
      // A strip of steel lies over each change on the floor, and tape where the painted Moon ends.
      float lath = min(abs(S - ${f(AT.card)}), min(abs(S - ${f(AT.stage)}), abs(S - ${f(AT.steel)}))); c = mix(c, vec3(.2, .205, .225) * (.8 + .4 * m.r), smoothstep(.34 + e, .3, lath)); c *= 1. - .6 * smoothstep(.1 + e, .02, abs(lath - .36)) * mid_;
      float tape2 = abs(S - ${f(gate)} + (g.g - .5) * .2); c = mix(c, vec3(.3, .31, .34) * (.75 + .5 * m.b), smoothstep(.55 + e, .5, tape2)); shine_ *= smoothstep(.4, .6, min(tape2, lath + .2));
      c *= mix(vec3(.66, .7, .84), vec3(1.), smoothstep(.0, 1.5, rim));
      // The lines at the edges, the grid and the finish, as they were, on a thin dark ground.
      float paint = smoothstep(.1 + e * .5, .1 - e * .5, abs(rim - .34)), under = smoothstep(.34 + e * .5, .2, abs(rim - .34));
      if (s > -92. && s < 6.) { float i = floor((-7. - s) / 6.5 + .5); if (i > -.5 && i < 11.5) { float x = s + 7. + i * 6.5 - 2.7, b = abs(l - (mod(i, 2.) < .5 ? -3. : 3.)), es = fwidth(s) + .004, el = fwidth(l) + .004; float box_ = max(smoothstep(.09 + es, .09 - es, abs(x)) * smoothstep(1.45 + el, 1.45 - el, b), smoothstep(.09 + el, .09 - el, abs(b - 1.4)) * step(-1.3, x) * step(x, 0.)); paint = max(paint, box_); under = max(under, smoothstep(.4, .1, abs(x)) * smoothstep(1.75, 1.45, b)); } }
      c *= 1. - .5 * under; c = mix(c, lineC * (.82 + .2 * n.g), paint * (.8 + .2 * m.g)); shine_ *= 1. - paint; if (s > -.1 && s < 2.5) { c = was; }
    }
    roadG *= set_ > .5 ? .35 : .12; roughnessFactor = max(roughnessFactor, .72); diffuseColor.rgb = c;
  }`;
