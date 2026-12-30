import * as THREE from "three";
import { software } from "../../../../core/client/device.ts";
import { clock, patch } from "../../../../core/client/shade.ts";
import type { Leaves } from "./green.ts";
import type { Kit, Paint, V3 } from "./kit.ts";
import type { Yard } from "./parts.ts";

// The large things of siesta.ts that you remember: stones with whitewashed seams under your wheels, red tiles where the road is a roof, a sea that
// glitters, blue domes, frames with flowers, and mills.

/** The road of the village, painted over the tarmac by the shader of the road itself: slabs of sandstone at the harbour, flat stones with white seams
 * through the village, and tiles on the roofs. Lines, rubber and kerbs stay on top. It is added when everything is there, and only this place has
 * a road of this colour, so no other road changes. */
export function paving(y: Yard): THREE.Object3D {
  const mark = new THREE.Object3D(); let done = false; mark.matrixAutoUpdate = false;
  y.moving.push(() => {
    if (done || !mark.parent) return; done = true;
    mark.parent.traverse((o) => { const m = (o as THREE.Mesh).material as THREE.Material | undefined; if (m && !Array.isArray(m) && (m.userData.patches as string[] | undefined)?.some((p) => p.startsWith("road0"))) patch(m, { key: "siestaroad", uniforms: { time: clock }, head: "uniform float time;", rough: PAVING }); });
  });
  return mark;
}
const PAVING = `
  float s = vRoad.x, l = vRoad.y, half_ = vRoad.z, kind = vRoad.w, side_ = abs(l); vec2 q = vec2(s, l); float e = fwidth(s) + fwidth(l) + .002; vec3 c = diffuseColor.rgb;
  float cut = step(half_, 4.6), roof = max(cut, max(step(1050., s), step(s, -735.))), quay = (1. - roof) * step(-190., s) * step(s, 168.);
  bool drive = kind < .5 || cut > .5;
  if (drive) {
    // How light the paint and the rubber below are: seams go dark with them, and lines stay whole.
    float light_ = dot(c, vec3(.3, .6, .1)), dash = step(abs(l), .11) * step(abs(fract(s / 9.) - .5) * 9., 1.6), line_ = max(smoothstep(.5, .66, light_), dash) * (1. - cut), keep = 1. - line_; light_ *= 1. - .48 * cut;
    if (roof > .5) {
      // Tiles, laid across, with a border of small ones along the edges, and blue and white ones now and then.
      vec2 t = q / 1.25; t = side_ < half_ - 1.35 ? vec2(t.x + t.y, t.x - t.y) * .7071 : q / .62; vec2 id = floor(t), f = fract(t); float d = min(min(f.x, 1. - f.x), min(f.y, 1. - f.y)), far = 1. - smoothstep(.12, .7, e), tone = rnd(id), grout = smoothstep(.055 + e * .5, .03, d);
      vec3 clay = light_ * mix(vec3(1.62, .76, .47), vec3(1.72, 1.02, .68), mix(.45, tone, far)); clay *= mix(1., .86 + .28 * rnd(id + 7.), far) * (.9 + .2 * nz(q * .09).r);
      vec2 g = abs(f - .5); float round_ = length(g), leaf_ = abs(round_ - .3 - .09 * cos(atan(g.y, g.x) * 4.)), k_ = .03 + e * .4, star = max(smoothstep(.05 + k_, .05, leaf_), smoothstep(.12 + k_, .12, g.x + g.y)), rare = step(.9, rnd(id + 3.)) * far; if (side_ > half_ - 1.35) rare = far * step(.25, fract((id.x + id.y) * .5)) * step(side_, half_);
      clay = mix(clay, light_ * mix(vec3(1.9, 1.85, 1.75), vec3(.2, .66, 1.45), side_ > half_ - 1.35 ? 0. : clamp(star, 0., 1.)), rare * .8);
      clay = mix(clay, light_ * vec3(2., 1.75, 1.45), grout * far * .62); c = mix(c, clay, keep);
    } else if (quay > .5) {
      // Long slabs of sandstone, with a dark thin seam.
      float row = floor(s / 1.7); vec2 t = vec2(s / 1.7, l / 2.9 + rnd(vec2(row, 5.))), id = vec2(row, floor(t.y)), f = fract(t); vec2 d2 = min(f, 1. - f) * vec2(1.7, 2.9); float d = min(d2.x, d2.y), far = 1. - smoothstep(.2, 1.1, e);
      vec3 stone = c * mix(vec3(1.), mix(vec3(.88, .86, .9), vec3(1.2, 1.1, .96), rnd(id)), far) * vec3(1.1, 1.02, .9); stone *= 1. - .5 * smoothstep(.06 + e * .5, .02, d) * far; c = mix(c, stone, keep);
    } else {
      // Flat stones of all shapes, with seams that are painted white every spring.
      vec2 t = q / 1.25, i0 = floor(t), f0 = fract(t); float a = 9., b = 9.; vec2 who = i0; for (int j = -1; j < 2; j++) for (int i = -1; i < 2; i++) { vec2 o = vec2(float(i), float(j)), p = i0 + o, w = o + .14 + .72 * vec2(rnd(p), rnd(p + 31.)) - f0; float d = length(w); if (d < a) { b = a; a = d; who = p; } else if (d < b) b = d; }
      float far = 1. - smoothstep(.16, 1., e), gap = b - a, seam = smoothstep(.115 + e * .7, .05, gap + (nz(q * .9).b - .5) * .05); vec3 stone = c * mix(vec3(1.02), mix(vec3(.84, .88, .98), vec3(1.2, 1.08, .92), rnd(who + 9.)), far); stone *= 1. - .16 * smoothstep(.3, .14, gap) * far;
      c = mix(c, mix(stone, light_ * vec3(2.2, 2.1, 1.92) + .02, seam * mix(.18, .5, far)), keep);
    }
  }
  // Shade of leaves, up the lemon steps and below the frames with flowers: spots of sun that move a little.
  float steps_ = smoothstep(225., 262., s) * smoothstep(735., 690., s), frame = max(max(smoothstep(9., 5., abs(s - 1123.)), smoothstep(10., 6., abs(s + 1023.))), max(smoothstep(10., 6., abs(s + 865.)), smoothstep(8., 5., abs(s + 809.)))) * (1. - cut);
  float groves = steps_ * smoothstep(.44, .56, nz(vec2(s * .0052, l * .012 + .3)).r + side_ / half_ * .1), on = max(groves, frame);
  if (on > .01) { vec2 w = vec2(sin(time * .9 + s * .3), cos(time * .7 + l * .4)) * .05; float leaf = nz(q * .085 + w * .1).r * .5 + nz(q * .27 + w * .5).g * .5, soft = .03 + e * .05, shade = smoothstep(.47 - soft, .47 + soft, leaf + (on - 1.) * .4); c *= mix(vec3(1.), vec3(.52, .62, .88), shade * on); }
  diffuseColor.rgb = c;`;

/** Makes a sea of `water` a southern one: it keeps its own blue far away instead of the colour of the haze, and it glitters towards the sun. */
export function azure(sea: THREE.Mesh): THREE.Mesh {
  if (software) return sea; const m = sea.material as THREE.ShaderMaterial;
  const swap = (a: string, b: string) => { if (!m.fragmentShader.includes(a)) console.error("siesta: the water has changed", a); m.fragmentShader = m.fragmentShader.replace(a, b); };
  swap("float f = .055 + .7 * pow(", "float f = .04 + .36 * pow("); swap("horizon = mix(sky, fogColor, .82);", "horizon = mix(sky, fogColor, .3);");
  swap("c += sun * air * (pow(", `float off = length(cameraPosition.xz - w.xz), size = exp2(-floor(log2(max(off, 16.) / 16.))); vec2 at = w.xz * size;
        float dots = smoothstep(.6, .75, texture2D(noise, at * .31 + time * .011).b * .5 + texture2D(noise, at * .47 - time * .016).b * .5); c += sun * air * dots * (.4 + 5. * pow(streak, 4.)) * smoothstep(8., 60., off);
        c += sun * air * (pow(`);
  swap("#include <fog_fragment>", "#ifdef USE_FOG\n gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, smoothstep(fogNear, fogFar, vFogDepth) * .4);\n#endif");
  return sea;
}

/** Half a barrel on a roof, along z. */
export function vault(k: Kit, x: number, y: number, z: number, w: number, d: number, high: number, q: Paint, parts = 6): void {
  const at = (i: number, e: number): V3 => { const a = (i / parts) * Math.PI; return [x + (Math.cos(a) * w) / 2, y + Math.sin(a) * high, z + (e * d) / 2]; }, own: Paint = { color: q.color };
  for (let i = 0; i < parts; i++) { k.quad(at(i, 1), at(i, -1), at(i + 1, -1), at(i + 1, 1), own); k.tri([x, y, z + d / 2], at(i, 1), at(i + 1, 1), own); }
}

/** A blue dome on a white drum. `y` is the foot of the dome. */
export function bigDome(k: Kit, x: number, y: number, z: number, r: number, down: number): void {
  const white: Paint = { color: "#fffaf2" }; k.put(x, y, z); k.soft = 0.35; k.box(0, -down, 0, r * 2.3, down - 1.5, r * 2.3, white); k.soft = 0;
  k.round(0, -1.6, 0, [[r * 1.02, 0], [r * 1.02, 1.3], [r * 1.1, 1.4], [r * 1.1, 1.75]], 20, white);
  k.round(0, 0.12, 0, [[r, 0], [r * 0.96, r * 0.3], [r * 0.8, r * 0.62], [r * 0.52, r * 0.88], [r * 0.2, r * 1.02], [r * 0.16, r * 1.02]], 20, { color: "#1e88c9", foot: 0.85 });
  k.round(0, r * 1.05, 0, [[r * 0.17, 0], [r * 0.17, r * 0.24], [r * 0.24, r * 0.26], [0, r * 0.5]], 8, white); k.ball(0, r * 1.62, 0, 0.24, { color: "#ffd84a" }, 1, 0);
}

/** A white gate over the road with three bells above it, like the wall of a chapel. The opening is as wide as the road with its verges. */
export function bellGate(y: Yard, s: number): void {
  const { kit: k } = y, q = y.at(s, 0), R = y.wall(s, 1) + 1, L = y.wall(s, -1) + 1, mid = (R - L) / 2, half = (R + L) / 2, white: Paint = { color: "#fffaf2" }, clay: Paint = { color: "#d9693f" }, T = 1.1, TOP = 10.6, parts = 14; k.put(q.x, q.y, q.z, q.turn); k.soft = 0.25;
  for (const e of [-1, 1]) k.box(0, -8, mid + e * (half + 1.3), 3, 8 + TOP, 2.6, white); k.soft = 0;
  const p = (i: number): [number, number] => { const a = (i / parts) * Math.PI; return [mid - Math.cos(a) * half, 4.6 + Math.sin(a) * 4.4]; };
  for (let i = 0; i < parts; i++) { const [a, b] = p(i), [c, d] = p(i + 1); k.quad([-T, b, a], [-T, d, c], [-T, TOP, c], [-T, TOP, a], white); k.quad([T, d, c], [T, b, a], [T, TOP, a], [T, TOP, c], white); k.quad([T, b, a], [T, d, c], [-T, d, c], [-T, b, a], { color: "#ffe2b8" }); }
  k.box(0, TOP, mid, 3.4, 0.45, half * 2 + 6, clay, { under: true });
  // The wall with the bells: posts, and a small roof that is higher in the middle.
  for (const [z, high] of [[-5.1, 3.4], [-1.7, 4.6], [1.7, 4.6], [5.1, 3.4]] as const) k.box(0, TOP + 0.45, mid + z, 1.3, high, 0.9, white);
  for (const [z, high] of [[-3.4, 3.4], [0, 4.6], [3.4, 3.4]] as const) { k.box(0, TOP + 0.45 + high, mid + z, 1.7, 0.5, 4.3, clay, { under: true, tip: 0.8 }); k.round(0, TOP + high - 1.9, mid + z, [[0.85, 0], [0.6, 0.4], [0.5, 1.2], [0, 1.6]], 9, { color: "#d8a03a" }); k.box(0, TOP + high - 0.4, mid + z, 0.14, 0.9, 0.14, { color: "#8a5a34" }); }
  k.beam([0, TOP + 5.5, mid], [0, TOP + 6.9, mid], 0.18, { color: "#1e88c9" }); k.beam([0, TOP + 6.4, mid - 0.45], [0, TOP + 6.4, mid + 0.45], 0.18, { color: "#1e88c9" });
}

/** A round white mill with a cap of straw, and sails that stand still until five. */
export function mill(k: Kit, x: number, y: number, z: number, size: number, turn: number): void {
  k.put(x, y, z, turn, size); k.round(0, -5, 0, [[4.6, 0], [4.1, 6], [3.5, 15]], software ? 8 : 16, { color: "#fffaf2", foot: 0.85 }); k.round(0, 10, 0, [[4, 0], [3.2, 1.6], [0, 4.6]], software ? 7 : 14, { color: "#b98a52" }); if (software) return;
  k.quad([-0.8, 0, 4.14], [0.8, 0, 4.14], [0.8, 2.6, 4.02], [-0.8, 2.6, 4.02], { color: "#1f5fd6" }); k.beam([0, 11, 2], [0, 11.3, 5.2], 0.4, { color: "#8a5a34" });
  for (let i = 0; i < 8; i++) { const a = 0.2 + (i / 8) * 6.283, p = (r: number, b: number): V3 => [Math.cos(b) * r, 11.3 + Math.sin(b) * r, 5]; k.beam(p(0, a), p(7.4, a), 0.14, { color: "#8a5a34" }); if (i % 2) continue; const q: Paint = { color: i % 4 ? "#f27a5e" : "#fffaf2" }; k.tri(p(1.2, a), p(7.2, a), p(6, a + 0.42), q); k.tri(p(7.2, a), p(1.2, a), p(6, a + 0.42), q); }
}

/** A wooden frame over the road with pink flowers on it. Its feet stand behind the walls. */
export function pergola(y: Yard, green: Leaves, from: number, to: number): void {
  const { kit: k } = y, mid = (from + to) / 2, q = y.at(mid, 0), long = to - from, R = y.wall(mid, 1) + 1.3, L = y.wall(mid, -1) + 1.3, H = 7.6, wood: Paint = { color: "#fff4e0" }, dice = y.rnd;
  for (const lat of [R, -L]) { for (const u of [-long / 2, long / 2]) { k.put(q.x, q.y, q.z, q.turn); k.box(u, -9, lat, 0.75, 9 + H, 0.75, wood); } k.box(0, H, lat, long + 2.4, 0.4, 0.4, { color: "#9a6a42" }, { under: true }); }
  for (let u = -long / 2; u <= long / 2 + 0.1; u += long / 6) k.box(u, H + 0.4, (R - L) / 2, 0.24, 0.34, R + L + 2.2, { color: "#a87648" }, { under: true });
  // Most of it at the sides, so that there is sky in the middle.
  for (let i = 0; i < 30; i++) { const side = i % 2 ? 1 : -1, in_ = dice() ** 1.7 * (R + L) * 0.42, lat = side > 0 ? R + 0.6 - in_ : -L - 0.6 + in_, u = (dice() - 0.5) * (long + 2), r = 0.7 + dice() * 0.75; green.ball(k, u, H + 0.7 + dice() * 0.5, lat, r, i % 4 === 3 ? { color: "#2f7a34", sun: "#8cc83e" } : i % 3 ? { color: "#c81e74", sun: "#ff5cae" } : { color: "#e8468c", sun: "#ff9ac8" }, 0.62, 0, 0.6); }
  for (const lat of [R, -L]) for (const u of [-long / 2, long / 2]) for (let i = 0; i < 5; i++) green.ball(k, u + (dice() - 0.5) * 1.1, H - i * 1.05, lat + (dice() - 0.5) * 0.8, 0.75 - i * 0.07, i % 3 ? { color: "#c81e74", sun: "#ff5cae" } : { color: "#2f7a34", sun: "#8cc83e" }, 0.95, 0, 0.6);
}
