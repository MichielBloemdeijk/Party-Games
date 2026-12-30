import * as THREE from "three";
import { dice } from "../../../../core/client/nature.ts";
import { clock, noiseUniform, patch } from "../../../../core/client/shade.ts";
import { heightAt, spot } from "../../track.ts";
import { cliff } from "./basalt.ts";
import { rgb, type V3 } from "./kit.ts";
import type { Yard } from "./parts.ts";

// The large things of Hot Lap that you remember: a road made by the volcano, a wave of lava that turned to glass while it broke over the road, a bridge of
// rock from which lava pours down on both sides, and the ribs of something old. None of it is for Low graphics: whoever calls this checks `software`.

const f = (n: number) => n.toFixed(2);

/** What the glass mirrors: a burning horizon, mountains with fire on top, and the dark sky above. `r` is where you look, with y up. */
const MIRROR = (peaks: readonly (readonly number[])[]) => `
const vec3 PEAK[${peaks.length}] = vec3[${peaks.length}](${peaks.map(([a, d, r, h]) => `vec3(${f((a * Math.PI) / 180)}, ${f(Math.atan(r / d))}, ${f(h / d)})`).join(", ")});
vec3 burning(vec3 r) {
  float up = max(r.y, 0.), a = atan(r.z, r.x); vec3 c = mix(vec3(1.25, .4, .07), vec3(.3, .03, .06), smoothstep(.02, .26, up)); c = mix(c, vec3(.03, .006, .026), smoothstep(.2, .62, up));
  for (int i = 0; i < ${peaks.length}; i++) { float d = abs(mod(a - PEAK[i].x + 3.1416, 6.2832) - 3.1416) / PEAK[i].y, top = PEAK[i].z * (1. - pow(clamp(d, 0., 1.), .7)); float in_ = smoothstep(.02, -.03, up - top) * step(d, 1.); c = mix(c, vec3(.06, .012, .03), in_ * .85); c += vec3(1.1, .3, .04) * smoothstep(.3, .0, d) * smoothstep(.13, .0, abs(up - PEAK[i].z * .8)) * .7; }
  return c;
}`;

// ---------------------------------------------------------------- the road

/** Four kinds of road: columns of basalt seen from above on the long straight, a crust of lava that cooled, black glass around the lake and at the leap, and iron where lava runs below. */
const ROAD = { crust: 232, glass: 508, iron: 862, slope: 946, leap: 1190, stream: 1553, camp: 1667, tiles: 1936, river: [70, 101] } as const;

/** Paints that over the tarmac in the shader of the road itself. Only this place has a road of these colours, so no other road changes. */
export function crusted(y: Yard, tube: { from: number; to: number }, peaks: readonly (readonly number[])[], pours: readonly { x: number; y: number; z: number }[]): THREE.Object3D {
  const mark = new THREE.Object3D(); let done = false; mark.matrixAutoUpdate = false;
  y.moving.push(() => { if (done || !mark.parent) return; done = true; mark.parent.traverse((o) => { const m = (o as THREE.Mesh).material as THREE.Material | undefined; if (m && !Array.isArray(m) && (m.userData.patches as string[] | undefined)?.some((k) => k.startsWith("road1"))) patch(m, {
    key: "volcanoroad", uniforms: { time: clock }, head: `uniform float time; vec3 fire_ = vec3(0.); float under_ = 0.;\nconst vec3 POUR[2] = vec3[2](${pours.map((q) => `vec3(${f(q.x)}, ${f(q.y)}, ${f(q.z)})`).join(", ")});${MIRROR(peaks)}`, rough: PAINT(y.t.length, tube), light: "totalEmissiveRadiance = totalEmissiveRadiance * (1. - under_) + fire_;",
  }); }); });
  return mark;
}
const PAINT = (L: number, tube: { from: number; to: number }) => `
  float s = vRoad.x, l = vRoad.y, half_ = vRoad.z, kind = vRoad.w, S = s < 0. ? s + ${f(L)} : s; vec2 q = vec2(s, l); float e = fwidth(s) + fwidth(l) + .002, near_ = 1. - smoothstep(.05, .45, e);
  if (half_ > 4.6 && kind < .5) {
    vec3 was = diffuseColor.rgb, c; vec4 n = nz(q * .017), m = nz(q * .11), g = nz(q * .63);
    float a = abs(l), off = l - vMore.x, t1 = (abs(off) - .85) / .5, w = S + (n.g - .5) * 16. + (m.r - .5) * 5., rim_ = smoothstep(.0, 1.8, half_ - a);
    float worn = clamp((exp(-t1 * t1) * .5 + exp(-off * off / 9.) * .3) * (.4 + .6 * vMore.y), 0., .7);
    float iron = max(max(step(${f(ROAD.iron)}, S) * step(S, ${f(ROAD.slope)}), step(${f(ROAD.stream)}, S) * step(S, ${f(ROAD.camp)})), step(${f(ROAD.river[0])}, S) * step(S, ${f(ROAD.river[1])}));
    float tiles = max(smoothstep(1.5, -1.5, w - ${f(ROAD.crust)}), smoothstep(-1.5, 1.5, w - ${f(ROAD.tiles)})), glass = max(smoothstep(-1.5, 1.5, w - ${f(ROAD.glass)}) * step(S, ${f(ROAD.iron)}), smoothstep(-1.5, 1.5, w - ${f(ROAD.leap)}) * step(S, ${f(ROAD.stream)}));
    vec3 to = (vec4(-vViewPosition, 0.) * viewMatrix).xyz, at = cameraPosition + to, eye = normalize(to);
    // The lines at the edges stay, and the grid. The two in the middle go.
    float grid_ = step(-92., s) * step(s, 6.), mid_ = smoothstep(.62, .5, a) * (1. - grid_), paint = smoothstep(.34, .5, dot(was, vec3(.3333))) * (1. - mid_);
    if (iron > .5) {
      // Plates of iron with bars between them, along the road so that they stay calm, and what runs below.
      float cell = fract(S / 7.75) * 7.75, plate = max(smoothstep(.9 + e, .9 - e, min(cell, 7.75 - cell)), max(smoothstep(half_ - 1.5 - e, half_ - 1.5 + e, a), smoothstep(.75 + e, .75 - e, a))), bar = mix(.42, smoothstep(.10 + e, .10 - e, abs(fract(l / .42) - .5) * .42), 1. - smoothstep(.1, .5, e));
      float hot = 1. - step(${f(ROAD.iron)}, S) * step(S, ${f(ROAD.slope)}); vec2 low = at.xz + eye.xz / max(.12, -eye.y) * 1.6; vec4 v1 = nz(low * .045 + time * vec2(.006, .01)), v2 = nz(low * .13 - time * vec2(.008, .012)); float flow = smoothstep(.36, .66, v1.r * .65 + v2.g * .35);
      float metal = plate; vec3 deck = mix(vec3(.062, .05, .058), vec3(.15, .088, .07), smoothstep(.45, .7, m.g * .6 + n.r * .4)) * (.8 + .4 * mix(.5, g.g, near_)); deck *= 1. + worn * .8;
      // The edge of every plate, and a stud in its corners.
      float seam = min(abs(min(cell, 7.75 - cell) - .9), abs(a - .75)); deck *= 1. - .35 * smoothstep(.09 + e, .02, min(cell, 7.75 - cell)) * near_;
      vec2 st = vec2(min(cell, 7.75 - cell) - .45, abs(fract(l / 1.5) - .5) * 1.5); deck *= 1. + .5 * smoothstep(.13 + e, .07, length(st)) * near_;
      vec3 bars = vec3(.05, .036, .04); float solid_ = max(metal, bar); c = mix(vec3(.004), mix(bars, deck, metal), solid_);
      vec3 glow = mix(vec3(.05, .004, .002), vec3(.6, .085, .009), flow) * hot; fire_ = glow * (1. - solid_) * (1. - paint) * .85 + vec3(.13, .02, .003) * bars.r * 4. * hot * bar * (1. - metal) * (1. - paint); roadG *= .5 + .5 * metal;
    } else {
      vec3 crust = vec3(0.), basalt = crust, black = crust, lit = crust; float shine = 0.;
      if (tiles > .01) {
        // Six sides each, not all alike, some worn deeper. Ash lies in the joints.
        vec2 p = (q + (nz(q * .045).rg - .5) * 1.5) / 1.35, k = vec2(1., 1.7320508), ha = mod(p, k) - k * .5, hb = mod(p - k * .5, k) - k * .5, hc = dot(ha, ha) < dot(hb, hb) ? ha : hb, id = floor((p - hc) * 2. + .5), ab = abs(hc);
        float d = (.5 - max(ab.x, dot(ab, vec2(.5, .8660254)))) * 1.35, r = rnd(id), show = 1. - smoothstep(.1, .75, e), deep = step(.86, rnd(id + 7.));
        basalt = mix(vec3(.066, .046, .056), vec3(.205, .142, .135), smoothstep(.25, .75, n.r * .55 + m.b * .45)) * (.86 + .28 * mix(.5, g.r, near_)); basalt *= mix(1., (.74 + .5 * r) * (1. - .3 * deep), .3 + .7 * show);
        basalt *= 1. + dot(hc, vec2(-.35, .28)) * show; basalt = mix(basalt, vec3(.035, .024, .034), smoothstep(.1 + e * .7, .015, d) * show * .8); basalt *= 1. + .3 * smoothstep(.08, .13, d) * smoothstep(.24, .15, d) * show * (1. - deep);
        basalt *= 1. - worn * .5; shine = .3;
      }
      if (tiles < .99 && glass < .99) {
        // Skin of lava that wrinkled while it moved: long folds, and large plates with joints. In a few of those it is still warm.
        vec2 p = q + vec2(n.r, n.b) * 3.; float fold = nz(p * vec2(.021, .06)).g, rope = mix(.5, nz(vec2(p.x * .055 + fold * .12, p.y * .34)).r, near_);
        vec2 u = (q + (nz(q * .05).gb - .5) * 1.8) / vec2(5.6, 3.9), i = floor(u), fu = u - i; float one = 9., two = 9.; vec2 id = i;
        for (int yy = -1; yy < 2; yy++) for (int xx = -1; xx < 2; xx++) { vec2 o = vec2(float(xx), float(yy)), h = vec2(rnd(i + o), rnd(i + o + 17.)), v = o + .15 + .7 * h - fu; float dd = dot(v, v); if (dd < one) { two = one; one = dd; id = i + o; } else if (dd < two) two = dd; }
        float gap = (sqrt(two) - sqrt(one)) * 2.6 + (g.r - .5) * .12, tone = rnd(id + 3.);
        crust = mix(vec3(.066, .042, .048), vec3(.165, .105, .1), smoothstep(.25, .75, fold * .5 + rope * .5)) * (.74 + .52 * tone) * (.86 + .28 * mix(.5, g.g, near_)); crust *= 1. - worn * .45;
        float joint = smoothstep(.24 + e, .04, gap), heart = smoothstep(.12 + e, .0, gap); crust *= 1. - .72 * joint; crust *= 1. + .22 * smoothstep(.2, .36, gap) * smoothstep(.7, .4, gap);
        float warm = smoothstep(.5, .68, nz(q * .012 + 5.3).r * .65 + nz(q * .034).b * .35), breath = .55 + .45 * sin(time * .7 + n.g * 9.);
        lit = (vec3(.42, .048, .006) * heart + vec3(.13, .013, .002) * joint) * warm * breath * smoothstep(.3, 2., half_ - a) * (1. - .6 * smoothstep(.1, .6, e));
      }
      if (glass > .01) {
        // Black glass, broken in shells and worn smooth. The fire around it stands on its head in it.
        vec2 u = (q + (nz(q * .03).rg - .5) * 3.) / vec2(9.5, 5.6), i = floor(u), fu = u - i; float one = 9., two = 9.; vec2 id = i, from = vec2(0.);
        for (int yy = -1; yy < 2; yy++) for (int xx = -1; xx < 2; xx++) { vec2 o = vec2(float(xx), float(yy)), h = vec2(rnd(i + o + 31.), rnd(i + o + 5.)), v = o + .15 + .7 * h - fu; float dd = dot(v, v); if (dd < one) { two = one; one = dd; id = i + o; from = v; } else if (dd < two) two = dd; }
        float gap = (sqrt(two) - sqrt(one)) * 3., ring = sin(sqrt(one) * 15. + m.r * 5.) * near_; vec2 lean = (vec2(rnd(id), rnd(id + 9.)) - .5) * .05 + from * (.035 + .012 * ring) + (vec2(m.r, m.g) - .5) * .07 * (1. - worn);
        vec3 r = reflect(eye, normalize(vec3(lean.x, 1., lean.y))); float cosy = max(0., -eye.y), fres = .06 + .94 * pow(1. - cosy, 3.6);
        vec3 mirror = burning(r);
        // In the crater there is no horizon: the wall with its runs of lava on one side, the lake on the other.
        float in_ = smoothstep(84., 72., length(at.xz)); if (in_ > .0) { vec2 d = normalize(r.xz + 1e-4); float b = dot(at.xz, d), cc = dot(at.xz, at.xz), t = -b + sqrt(max(0., b * b - cc + 73. * 73.)), high = at.y + r.y / length(r.xz) * t, near = -b - sqrt(max(0., b * b - cc + 43. * 43.)); vec2 hit = at.xz + d * t; float turn_ = atan(hit.y, hit.x) * 57.2958;
          float run = smoothstep(.09, .0, abs(fract((turn_ - 129.5 + sin(high * .5) * 1.5) / 35.) - .5) - .01) * smoothstep(-2., 9., high); vec3 wall = mix(vec3(.3, .055, .035), vec3(.07, .016, .035), smoothstep(2., 24., high)) * (.6 + .8 * nz(vec2(turn_ * .03, high * .02)).r) + vec3(1.1, .24, .025) * run;
          float over = b * b - cc + 43. * 43.; wall += vec3(.75, .15, .015) * step(0., over) * step(0., near) * exp(-max(0., high - 2.) * .09) * (.6 + .7 * nz(at.xz * .02 + d * .4 + time * .01).g); mirror = mix(mirror, mix(wall, burning(r), smoothstep(22., 34., high)), in_); }
        // The lava that pours down beside the road, further on.
        if (S > 1300.) for (int i = 0; i < 2; i++) { vec2 d = normalize(r.xz + 1e-4), v = POUR[i].xz - at.xz; float t = dot(v, d), miss = length(v - d * t), high = at.y + r.y / length(r.xz) * t; mirror += vec3(1.5, .42, .04) * smoothstep(5.5, 2.5, miss) * step(0., t) * smoothstep(POUR[i].y + 1., POUR[i].y - 3., high); }
        black = mix(vec3(.012, .008, .013), vec3(.028, .018, .025), n.r) * (.8 + .4 * m.g) * (.8 + .4 * rnd(id + 2.)); black *= 1. - .4 * smoothstep(.09 + e, .01, gap) * near_;
        float edge = smoothstep(.02, .08, gap) * smoothstep(.24, .1, gap) * near_, dull = worn * .45 + .28 * smoothstep(.5, .72, m.b * .5 + n.b * .5);
        fire_ += (mirror * fres * (1. - dull) + vec3(.05, .016, .012) * edge * .5) * glass * (1. - paint) * (.7 + .3 * rim_) * .8; black += vec3(.034, .022, .026) * dull;
      }
      float skin = max(0., 1. - tiles - glass); c = basalt * tiles + crust * skin + black * glass; fire_ += lit * skin * (1. - paint); c *= .72 + .28 * rim_; roadG *= mix(.35, 0., glass); roughnessFactor = mix(roughnessFactor, .5, glass);
    }
    c = mix(c, lineC * (.8 + .2 * n.g), paint * (.78 + .22 * m.g)); if (s > -.1 && s < 2.5) c = was;
    // No sun comes into the tube: lamps on both sides in turn, and the gutters.
    float in_ = smoothstep(${f(tube.from - 2)}, ${f(tube.from + 9)}, S) * smoothstep(${f(tube.to + 1)}, ${f(tube.to - 8)}, S);
    if (in_ > 0.) { float x = S - ${f(tube.from)}, k = floor((x - 6.) / 11. + .5); vec3 sum = vec3(.2, .11, .15); for (int i = -1; i < 2; i++) { float j = k + float(i); vec2 d = vec2(x - 6. - 11. * j, l - (mod(j, 2.) < .5 ? -1. : 1.) * 6.5); sum += vec3(1.5, .72, .34) * exp(-dot(d, d) * .045); } sum += vec3(1.1, .17, .02) * exp(-(half_ + 1.6 - a) * .62);
      fire_ = mix(fire_, fire_ + c * sum * 1.25, in_); c *= 1. - in_; under_ = in_; }
    diffuseColor.rgb = c;
  }`;

// ---------------------------------------------------------------- glass and bone

let glass_: THREE.ShaderMaterial | null = null;
/** `kind.x`: 0 glass, 1 bone, 2 the broken end of the glass. `kind.y`: metres along, `kind.z`: how near the thin lip from 0 to 1, `kind.w`: 1 on the hollow side. */
const glassMaterial = (peaks: readonly (readonly number[])[]) => (glass_ ??= new THREE.ShaderMaterial({ side: THREE.DoubleSide, fog: true, uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), time: clock, noise: noiseUniform },
  vertexShader: "attribute vec4 kind; varying vec3 vN, vAt; varying vec4 vKind;\n#include <fog_pars_vertex>\nvoid main() { vN = normal; vKind = kind; vAt = position; vec4 mvPosition = viewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * mvPosition;\n#include <fog_vertex>\n}",
  fragmentShader: `varying vec3 vN, vAt; varying vec4 vKind; uniform float time; uniform sampler2D noise;
#include <fog_pars_fragment>
vec4 nz(vec2 p) { return texture2D(noise, p); }${MIRROR(peaks)}
void main() {
  vec3 n = normalize(vN), eye = normalize(vAt - cameraPosition), c; if (dot(n, eye) > 0.) n = -n; float s = vKind.y, v = vKind.z, in_ = vKind.w;
  if (vKind.x < .5) {
    // It hardened while it flowed: folds from the foot to the lip, and where it is thin the evening shines through.
    vec4 a = nz(vec2(s * .013, v * .35)), b = nz(vec2(s * .05 + a.r * .6, v * .5 + a.g * .3)), d = nz(vec2(s * .19 + a.g, v * 1.1)); float fold = b.r * .65 + d.g * .35;
    n = normalize(n + (vec3(b.g, b.b, d.r) - .5) * .5); vec3 r = reflect(eye, n); r.y = abs(r.y); float fres = .1 + .9 * pow(1. - abs(dot(n, eye)), 3.);
    c = mix(vec3(.012, .006, .012), vec3(.075, .026, .036), smoothstep(.35, .65, fold)) + burning(normalize(r)) * fres * .75;
    float thin = smoothstep(.42, 1., v + (fold - .5) * .35); c += mix(vec3(.42, .035, .012), vec3(1.25, .4, .06), thin * thin) * thin * (.45 + .9 * smoothstep(.35, .65, d.r)) * mix(.5, 1., in_);
    // In the deepest folds of the hollow side it still moves.
    float vein = smoothstep(.028, .0, abs(b.b - .5)) * smoothstep(.4, .6, a.b), pulse = .55 + .45 * sin(time * .8 - v * 7. + a.r * 8.); c += vec3(1.1, .22, .02) * vein * pulse * in_ * .8;
    c += vec3(.5, .08, .012) * exp(-max(0., vAt.y - 2.) * .3) * in_ * .5;
  } else if (vKind.x < 1.5) {
    vec4 a = nz(vec2(s * .05, vKind.w * .7)), b = nz(vec2(s * .4, vKind.w * 2.)); float sun = dot(n, normalize(vec3(-.62, .5, .46))), up = n.y;
    vec3 bone = mix(vec3(.42, .25, .2), vec3(.86, .66, .5), smoothstep(.3, .7, a.r * .6 + b.g * .4)); c = bone * mix(vec3(.22, .13, .26), vec3(1.15, .72, .5), smoothstep(-.35, .8, sun)); c += bone * vec3(.7, .16, .05) * max(0., -up) * .5;
    c = mix(c, vec3(.05, .025, .035), smoothstep(.6, .72, a.g) * .55 + smoothstep(.5, .0, v) * .45); c += vec3(.4, .14, .08) * pow(1. - abs(dot(n, eye)), 3.);
  } else {
    // Broken here: black outside, and the heart is still soft.
    vec4 a = nz(vAt.zy * .09), b = nz(vAt.zy * .31); float heart = smoothstep(.62, .0, abs(in_ * 2. - 1.) + (a.r - .5) * .5) * smoothstep(.0, .2, v); c = vec3(.04, .017, .026) * (.5 + b.g) * (1. + .5 * sin(in_ * 40. + b.r * 5.)); c += mix(vec3(.3, .022, .006), vec3(.95, .24, .025), heart * (.6 + .8 * a.g)) * heart * (.7 + .1 * sin(time + a.g * 9.));
  }
  gl_FragColor = vec4(c, 1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
#include <fog_fragment>
}` }));

class Cast {
  private at: number[] = []; private kind: number[] = []; private index: number[] = [];
  /** A sheet through rows of points. */
  sheet(rows: readonly (readonly V3[])[], kind: (i: number, j: number) => readonly [number, number, number, number], round = false): void {
    const J = rows[0].length, first = this.at.length / 3; rows.forEach((row, i) => row.forEach((p, j) => { this.at.push(...p); this.kind.push(...kind(i, j)); }));
    for (let i = 0; i + 1 < rows.length; i++) for (let j = 0; j + (round ? 0 : 1) < J; j++) { const a = first + i * J + j, b = first + i * J + ((j + 1) % J); this.index.push(a, a + J, b + J, a, b + J, b); }
  }
  mesh(peaks: readonly (readonly number[])[], shadow: boolean): THREE.Mesh {
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(this.at, 3)); g.setAttribute("kind", new THREE.Float32BufferAttribute(this.kind, 4)); g.setIndex(this.index); g.computeVertexNormals(); g.computeBoundingSphere();
    const m = new THREE.Mesh(g, glassMaterial(peaks)); m.castShadow = shadow; m.matrixAutoUpdate = false; return m;
  }
}
const ease = (a: number, b: number, v: number) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
/** A place beside the road: metres along, to the right, and up from the road. */
const beside = (y: Yard) => (s: number, l: number, u: number): V3 => { const w = spot(y.main, s); return [w.x - Math.sin(w.a) * l, heightAt(y.main, s, 0) + u, w.y + Math.cos(w.a) * l]; };
/** A smooth line through points, at `u` from 0 to 1. */
const along = (line: readonly (readonly [number, number])[], u: number): [number, number] => { const x = u * (line.length - 1), i = Math.min(line.length - 2, Math.floor(x)), t = x - i, p = [line[Math.max(0, i - 1)], line[i], line[i + 1], line[Math.min(line.length - 1, i + 2)]]; return [0, 1].map((k) => 0.5 * (2 * p[1][k] + (p[2][k] - p[0][k]) * t + (2 * p[0][k] - 5 * p[1][k] + 4 * p[2][k] - p[3][k]) * t * t + (3 * p[1][k] - p[0][k] - 3 * p[2][k] + p[3][k]) * t * t * t)) as [number, number]; };

export const WAVE = { from: 2040, to: 2104 };
/** A wave of lava that broke over the road and turned to glass before it came down. It rises on the left, and you drive through its hollow. */
export function wave(y: Yard, peaks: readonly (readonly number[])[]): void {
  const c = new Cast(), at = beside(y), { from, to } = WAVE, N = 44, M = 11, W = y.wall(from, -1), roll = dice(71), outer: V3[][] = [], inner: V3[][] = [];
  for (let i = 0; i <= N; i++) {
    const u = i / N, s = from + (to - from) * u, big = 0.72 + 0.28 * Math.sin(Math.PI * Math.min(1, u * 1.15)) + 0.03 * Math.sin(i * 0.9), reach = 5 + 5.5 * Math.sin(Math.PI * (0.15 + 0.75 * u)) + Math.sin(i * 0.7) * 0.8, drop = roll() ** 3 * 2.4, sway = Math.sin(i * 0.31) * 0.9;
    // From behind the wall up over the crest to the lip, and back along the hollow. Lateral places are to the left here.
    const lip: [number, number] = [-reach, Math.max(7.3, 9.6 * big + 0.8 - drop)], O: [number, number][] = [[W + 19 + sway, -5], [W + 13.5 + sway, 4 * big], [W + 8 + sway, 11.5 * big], [W - 0.5, 16.6 * big], [2, 16.4 * big], [-reach * 0.7, 13 * big], lip];
    const I: [number, number][] = [[W + 3.2, -4], [W + 2.6, 1.2], [W + 4.8 + sway * 0.4, 5.5 * big], [W + 2.6, 10.4 * big], [5, 13 * big], [-reach * 0.55, 11.7 * big], lip];
    outer.push(Array.from({ length: M + 1 }, (_, j) => { const [l, h] = along(O, j / M); return at(s, -l, h); })); inner.push(Array.from({ length: M + 1 }, (_, j) => { const [l, h] = along(I, j / M); return at(s, -l, h); }));
  }
  const m = (i: number) => (i / N) * (to - from); c.sheet(outer, (i, j) => [0, m(i), j / M, 0]); c.sheet(inner, (i, j) => [0, m(i), j / M, 1]);
  for (const i of [0, N]) { const rows = [0, 0.25, 0.5, 0.75, 1].map((v) => outer[i].map((p, j): V3 => { const q = inner[i][j]; return [0, 1, 2].map((k) => p[k] + (q[k] - p[k]) * v + (k === 0 ? (i ? -1 : 1) * Math.sin(v * Math.PI) * (0.5 + 0.6 * Math.sin(j * 2.1)) : 0)) as unknown as V3; })); c.sheet(rows, (r, j) => [2, 0, j / M, r / 4]); }
  y.extra.push(c.mesh(peaks, true)); for (let s = from + 3; s < to; s += 9) { const [x, h, z] = at(s, -W - 1, 4); y.light.add(x, h, z, "#ff6a24", 1.1, 15); }
  for (let s = from; s <= to; s += 6) { const [x, , z] = at(s, -(W + 11), 0); y.taken.push({ x, z, r: 10 }); }
}

export const SPAN = 1452;
/** A river of lava once went over the road here. A bridge of rock is left of it, and what still comes pours down on both sides. Returns where: the middle of the top edge of each, and the way the road goes. */
export function span(y: Yard, lava: number): { x: number; y: number; z: number; a: number }[] {
  const at = beside(y), W = y.wall(SPAN, 1), N = 30, M = 14, d = dice(33), bump = Array.from({ length: M }, () => d() * 6.3), slope = (heightAt(y.main, SPAN + 6, 0) - heightAt(y.main, SPAN - 6, 0)) / 12;
  const grid = Array.from({ length: N + 1 }, (_, i) => { const g = Math.PI * (i / N), l = Math.cos(g) * (W + 13.5), h = -7 + 23.5 * Math.sin(g) ** 0.62, thick = 3 + 3.6 * Math.abs(Math.cos(g)) ** 2; return Array.from({ length: M + 1 }, (_, j): V3 => { const b = (j / M) * 2 * Math.PI, k = 1 + 0.16 * Math.sin(i * 0.8 + bump[j % M]) + 0.1 * Math.sin(i * 1.9 + bump[j % M] * 3), low = Math.sin(b) < 0 ? 0.8 : 1; const x = Math.cos(b) * thick * (1.75 - 0.75 * Math.abs(Math.cos(g))) * k; return at(SPAN + x, l + Math.sin(b) * thick * k * Math.cos(g) * 0.9, h + Math.sin(b) * thick * k * low * (0.35 + 0.65 * Math.sin(g)) - slope * x * 0.5); }); });
  const mid = N >> 1, a = grid[mid][0], up = grid[mid][M >> 2], over = grid[mid + 1][M >> 2], side = grid[mid][(M >> 2) + 1], u = over.map((v, k) => v - up[k]), v = side.map((q, k) => q - up[k]); const turned = u[2] * v[0] - u[0] * v[2] < 0; void a;
  const stone = [rgb("#6a4a58"), rgb("#7c5862"), rgb("#54404e")]; y.extra.push(cliff(turned ? grid.slice().reverse() : grid, (i, j) => stone[(i * 2 + (j >> 1)) % 3], y.light, lava));
  const w = spot(y.main, SPAN); return [-1, 1].map((e) => { const [x, h, z] = at(SPAN - 3, e * (W + 6.6), 11.6); for (const s of [-10, 0]) { const [r, , q] = at(SPAN + s, e * (W + 8), 0); y.taken.push({ x: r, z: q, r: 9 }); } return { x, y: h, z, a: w.a }; });
}

/** Ribs, a spine and what is left of a tail: something large slept here before there was a road. */
export function ribs(y: Yard, from: number, peaks: readonly (readonly number[])[], head: (p: V3) => V3): void {
  const c = new Cast(), at = beside(y), many = 8, each = 8, size = (n: number) => 0.74 + 0.26 * Math.sin(((n + 1.2) / (many + 0.6)) * Math.PI);
  const tube = (line: readonly (readonly [number, number, number])[], thick: (u: number) => number, seed: number, foot = false): void => { const n = line.length, K = 8; c.sheet(line.map((p, i) => { const a = line[Math.max(0, i - 1)], b = line[Math.min(n - 1, i + 1)], w = b.map((v, k) => v - a[k]), L = Math.hypot(...w) || 1, d = w.map((v) => v / L), r = Math.abs(d[0]) > 0.9 ? [0, 1, 0] : [1, 0, 0], e = [d[1] * r[2] - d[2] * r[1], d[2] * r[0] - d[0] * r[2], d[0] * r[1] - d[1] * r[0]], T = thick(i / (n - 1)); return Array.from({ length: K }, (_, k): V3 => { const g = (k / K) * 6.2832; return at(p[0] + (r[0] * Math.cos(g) * 1.35 + e[0] * Math.sin(g)) * T, p[1] + (r[1] * Math.cos(g) * 1.35 + e[1] * Math.sin(g)) * T, p[2] + (r[2] * Math.cos(g) * 1.35 + e[2] * Math.sin(g)) * T); }); }), (i, j) => [1, seed + i * 1.3, foot ? 1 - ease(0.8, 1, i / (n - 1)) : 1, j / K], true); };
  for (let n = 0; n < many; n++) {
    const s = from + n * each, k = size(n), W = y.wall(s, 1) + 1.6 + k * 2.4, H = 13.6 * k + 0.6;
    for (const e of [-1, 1]) tube(Array.from({ length: 13 }, (_, i): [number, number, number] => { const u = i / 12, a = u * 1.85; return [s - Math.sin(a * 1.4) * 2.2, e * (0.5 + W * Math.sin(Math.min(1.75, a)) ** 0.75), (H + 1.5) * Math.cos(Math.min(1.57, a * 0.86)) ** 0.62 - (u > 0.93 ? 3.2 : 0)]; }), (u) => 0.95 - 0.35 * u + 0.25 * Math.exp(-u * 14), n * 7 + e, true);
    // One bone of the spine, with its thorn.
    tube([[s - 2.2, 0, H + 1.3], [s - 1, 0, H + 1.4], [s, 0, H + 1.4], [s + 1.4, 0, H + 1.4], [s + 2.4, 0, H + 1.3]], (u) => 1.15 + 0.6 * Math.abs(u * 2 - 1), n * 11); tube([[s, 0, H + 2], [s + 1, 0, H + 4], [s + 2.8, 0, H + 6.2]], (u) => 0.85 * (1 - u * 0.95), n * 13);
  }
  // The neck goes down to the head, that lies on the left. The tail ends on the other side.
  const W = y.wall(from, 1), end = from + (many - 1) * each, H = (n: number) => 13.6 * size(n) + 2, curve = (a: V3, b: V3, d: V3): [number, number, number][] => Array.from({ length: 15 }, (_, i) => { const u = i / 14, v = 1 - u; return [0, 1, 2].map((k) => a[k] * v * v + 2 * b[k] * u * v + d[k] * u * u) as [number, number, number]; });
  tube(curve([from, 0, H(0)], [from - 15, -2, H(0) + 1.5], [from - 24, -W - 8, 3.4]), (u) => 1 + 0.35 * Math.abs(Math.sin(u * 44)), 90); tube(curve([end, 0, H(many - 1)], [end + 15, 3, H(many - 1) + 1], [end + 24, W + 9, -1]), (u) => (1.05 - 0.75 * u) * (1 + 0.35 * Math.abs(Math.sin(u * 44))), 97);
  // Skull and jaw, in rings from the back to the nose: how far along, half as wide, lowest and highest.
  const loft = (rings: readonly (readonly [number, number, number, number])[], seed: number) => c.sheet(rings.map(([x, w, low, top]) => Array.from({ length: 14 }, (_, k): V3 => { const g = (k / 14) * 6.2832, a = Math.cos(g), b = Math.sin(g); return head([x, (low + top) / 2 + (Math.sign(b) * Math.abs(b) ** 0.8 * (top - low)) / 2, Math.sign(a) * Math.abs(a) ** 0.75 * w]); })), (i, j) => [1, seed + i * 1.1, 1, j / 14], true);
  loft([[4.8, 0.05, 5.6, 5.7], [4.5, 1.8, 4, 7.4], [3, 3.2, 3.2, 8.4], [1, 3.6, 2.8, 8.6], [-0.8, 3.1, 2.6, 7.9], [-2.2, 2.9, 2.5, 6.4], [-4.6, 2.8, 2.5, 5.5], [-7, 2.7, 2.4, 5.2], [-8.4, 2.2, 2.4, 4.6], [-8.9, 0.05, 3, 3.4]], 60); loft([[2.6, 0.05, 1.6, 1.8], [2, 2.8, -0.3, 2.6], [-0.5, 2.9, -0.5, 1.4], [-4.5, 2.8, -0.5, 1.2], [-8, 2.3, -0.4, 1.2], [-8.7, 0.05, 0.3, 0.5]], 75);
  y.extra.push(c.mesh(peaks, true));
}
