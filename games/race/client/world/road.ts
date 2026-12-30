import * as THREE from "three";
import { software, solid } from "../../../../core/client/device.ts";
import { noiseUniform, patch } from "../../../../core/client/shade.ts";
import { lineOf } from "../../line.ts";
import type { Drive } from "../../spec.ts";
import { spot, KERB, along, heightAt, locate, nearest, type Ground, type Path, type Track } from "../../track.ts";
import { lamplit, rgb, type Kit, type Light, type Paint, type RGB, type Steps, type V3 } from "./kit.ts";
import { paper, type Cell } from "./paper.ts";

// The road: what you drive on, exactly as the rules see it, and what stands at its edges. The surface is one material that knows how far along the
// lap and how far from the middle it is, and paints everything on it: tarmac, rubber on the ideal line, patches, lines, kerbs, the grid and puddles.

export interface RoadLook {
  /** 0 is a street in the city, 1 an old desert road, 2 painted planks. */ style: 0 | 1 | 2; /** Old slabs of stone instead of tarmac. */ slabs?: boolean;
  /** Places where nothing is blown from the verge onto the road, for the sand of style 1: indoors. */ swept?: (x: number, z: number) => boolean;
  road: string; kerb: [string, string]; line: string;
  ground: Record<Exclude<Ground, "road" | "kerb" | "drop">, string>;
  /** The wall: how high, its colours, a strip of light on top, and a fence above it. */
  wall: { tall: number; color: string; cap: string; strip?: string; back: string; boards: number; fence?: boolean };
  /** What holds the road up where there is nothing below it. */
  deck: { color: string; leg: string; every: number };
  sign: Cell;
  /** GLSL that says where the place paints the road itself, with a `patch` on `rough`: there the tarmac below it is not worked out. */ own?: string;
}
const GROUNDS = ["road", "kerb", "tarmac", "grass", "sand", "snow", "drop"] as const;
const other = { s: 0, lat: 0 };

/** A place next to the road, as three.js has it: x, up, z. */
export function by(p: Path, i: number, lat: number, up = 0): V3 { return [p.x[i] - Math.sin(p.a[i]) * lat, heightAt(p, i * p.step, lat) + up, p.y[i] + Math.cos(p.a[i]) * lat]; }

/** Is there road of another path at this place? Then there is no wall. */
export function crossed(t: Track, number: number, x: number, y: number, z: number): boolean {
  for (const [i, q] of t.paths.entries()) {
    if (i === number) continue;
    let best = 0, least = Infinity;
    for (let k = 0; k < q.n; k += 2) { const d = (q.x[k] - x) ** 2 + (q.y[k] - y) ** 2; if (d < least) { least = d; best = k; } }
    if (least > 400 || Math.abs(q.z[best] - z) > 4) continue;
    locate(q, x, y, best * q.step, other);
    const k = nearest(q, other.s), wide = q.half[k] + (i ? 0.4 : other.lat > 0 ? q.right[k] : q.left[k]);
    if (Math.abs(other.lat) < wide && (q.closed || (other.s > 0.5 && other.s < q.length - 0.5))) return true;
  }
  return false;
}

/** Is this place, at about the same height, within `room` metres of the surface of another road than path `number`? What stands there stands in the way. */
export function onRoad(t: Track, number: number, x: number, y: number, z: number, room: number): boolean {
  for (const [i, q] of t.paths.entries()) {
    if (i === number) continue;
    let best = 0, least = Infinity;
    for (let k = 0; k < q.n; k++) { const d = (q.x[k] - x) ** 2 + (q.y[k] - y) ** 2; if (d < least) { least = d; best = k; } }
    if (least > 400) continue;
    locate(q, x, y, best * q.step, other);
    if (!q.hole[nearest(q, other.s)] && (q.closed || (other.s > 0.5 && other.s < q.length - 0.5)) && Math.abs(other.lat) < along(q, q.half, other.s) + room && Math.abs(z - heightAt(q, other.s, other.lat)) < 1.2) return true;
  }
  return false;
}

const SHADE = (style: number, slabs = false, own = "") => `${own ? `if (${own}) { float off = vRoad.y - vMore.x, wide = exp(-off * off / 9.) * vMore.y; roadR = -.06 - wide * .3; roadG = vRoad.w < .5 ? .55 + wide * .9 : .4; } else {` : ""}
  float s = vRoad.x, l = vRoad.y, half_ = vRoad.z, kind = vRoad.w; vec2 q = vec2(s, l); float es = fwidth(s) + .004, el = fwidth(l) + .004, fade = 1. - smoothstep(.03, .3, es), near_ = 1. - smoothstep(.012, .11, es);
  vec4 n = nz(q * .031), m = nz(q * vec2(.21, .27)), g = nz(mat2(.8, .6, -.6, .8) * q * .71), g2 = nz(mat2(.6, -.8, .8, .6) * q * 1.13), t = nz(vec2(s * .0061, l * .31)); vec3 c = diffuseColor.rgb; roadR = 0.; roadG = .4;
  // Large spots, warm where it is light and cool where it is dark, and grain that is only there close by.
  float far_ = nz(q * .0067 + .37).r, grit = nz(q * 2.9).b - .5; vec3 tone_ = mix(vec3(.74, .84, 1.1), vec3(1.17, 1.09, 1.), smoothstep(.28, .72, far_ * .55 + n.g * .45)); c *= tone_ * (1. + grit * .34 * near_);
  if (kind < .5 || kind > 2.5) {
    ${style === 2 ? `
    // Planks across the pier, each with its own tone, and paint that wears off.
    float b = s / .46, id = floor(b), f = fract(b), tone = rnd(vec2(id, 3.)); c *= mix(1., .82 + .34 * tone, fade * .8 + .2); c *= .86 + .3 * n.r;
    c = mix(c, c * .42, smoothstep(.09, .03, min(f, 1. - f)) * fade); c *= mix(1., .9 + .2 * nz(vec2(l * .5, s * 3.)).g, fade);
    if (kind < .5) { float a = abs(fract((s + abs(l) * .8) / 78.) - .5) * 78., id2 = mod(floor((s + abs(l) * .8) / 78.), 3.), w2 = es + el * .8; vec3 tint = id2 < .5 ? vec3(.86, .2, .46) : id2 < 1.5 ? vec3(.9, .55, .14) : vec3(.14, .5, .72); float keep = smoothstep(.22, .5, m.g + g.b * .3) * step(abs(l), half_ - .9); c = mix(c, tint * (.55 + .3 * n.r), (smoothstep(.85 + w2, .85 - w2, a) * .62 + smoothstep(.1 + w2, .1 - w2, abs(a - 1.35)) * .4) * keep); }` : `
    // Tarmac: large soft tones, stones in it, and strips where it was laid.
    c *= .8 + .32 * n.r; c *= .92 + .16 * t.g; c *= mix(1., .84 + .32 * g.b, fade); c *= mix(1., .86 + .28 * g2.r, fade);
    vec2 z = vec2(17., half_ * .66), pi_ = floor(vec2(s / z.x, (l + half_) / z.y)), pf = (fract(vec2(s / z.x, (l + half_) / z.y)) - .5) * z, big = vec2(2.2 + 5. * rnd(pi_ + 3.), .9 + 1.4 * rnd(pi_ + 7.)); float some = step(${style ? ".72" : ".66"}, rnd(pi_));
    vec2 pd = abs(pf - (vec2(rnd(pi_ + 9.), rnd(pi_ + 4.)) - .5) * 4. * vec2(1., .3)) - big; float d_ = max(pd.x, pd.y); c = mix(c, c * (rnd(pi_ + 1.) > .5 ? 1.2 : .78), some * smoothstep(el, -el, d_)); c = mix(c, c * .55, some * smoothstep(.07 + el, .03, abs(d_)) * .6);
    // Cracks that somebody filled with tar.
    float cr = abs(nz(q * .043 + 7.).g - .5) + abs(m.r - .5) * .1; c = mix(c, c * .5, smoothstep(.012 + es * .05, .005, cr) * smoothstep(.5, .62, n.b + n.r * .3) * ${style ? "1." : ".7"});
    ${slabs ? `// Slabs in rows, each with its own tone and a dark seam around it.
    float row_ = floor(s / 2.8); vec2 sl = vec2(s / 2.8, l / half_ * 2.5 + mod(row_, 2.) * .5), si_ = floor(sl), sf = fract(sl); vec2 sd = min(sf, 1. - sf) * vec2(2.8, half_ / 2.5); float seam_ = min(sd.x + (m.g - .5) * .06, sd.y + (m.b - .5) * .06), sk = 1. - smoothstep(.12, .9, es);
    c *= mix(1., .84 + .3 * rnd(si_), mix(.35, 1., sk)); c = mix(c, c * vec3(.5, .56, .4), smoothstep(.11 + el, .035, seam_) * sk * .85); c *= 1. + .22 * smoothstep(.09, .15, seam_) * smoothstep(.3, .17, seam_) * sk;` : ""}
    `}
    ${style === 1 ? `// Sand that the wind blew in from the verge: tongues with a clear edge, never on the line where everybody drives.
    float side_ = l > 0. ? 1. : -1., lane_ = side_ * 3.7 + 11., in_ = half_ - abs(l), blown = nz(vec2(s * .0135 + lane_, lane_)).r, long_ = nz(vec2(s * .052, lane_ * .7)).g, room_ = abs(vMore.x - side_ * half_) - 2.4;
    float reach_ = min(smoothstep(.57, .74, blown) * (.9 + 3.8 * long_) + (g.r - .5) * .14 + (m.b - .5) * .5, room_), dust = kind < .2 ? smoothstep(el, -el, in_ - reach_) * step(.3, reach_) : 0.;
    vec3 heap = sand * (.9 + .16 * m.g) * (.93 + .12 * sin(l * 5.5 + s * 1.3 + m.r * 7.) * fade); heap *= mix(1., .8, smoothstep(.35, .0, reach_ - in_)); c = mix(c, heap, dust); c = mix(c, c * .72, (1. - dust) * smoothstep(.45, .0, in_ - reach_) * step(.3, reach_) * .6);` : ""}
    if (kind < .5) {
      // Rubber: two tracks on the ideal line, darker where everybody brakes and turns, with marks of tyres that slid.
      float off = l - vMore.x, tq = (abs(off) - .85) / .55, tr = exp(-tq * tq), wide = exp(-off * off / 9.), w = vMore.y, mark = smoothstep(.56, .7, nz(vec2(s * .0095, off * .62 + 3.)).r) * smoothstep(.45, .65, nz(vec2(s * .031, off * .2)).g);
      float dark = (tr * .5 + wide * .28) * (.4 + .6 * w) * (.75 + .5 * t.r) + mark * wide * w * .8; c *= mix(vec3(1.), vec3(.94, .97, 1.06), wide) * (1.07 - clamp(dark * 1.08, 0., .74)); roadR -= dark * .3 + wide * .16;
      roadG = .55 + wide * w * .9;
      // The road is a little round: light in the middle, deep and cool at its sides.
      c *= mix(vec3(.6, .68, .9), vec3(1.13, 1.12, 1.1), smoothstep(.0, .7, 1. - abs(l) / half_));
      // Dust and small stones lie where nobody drives, and the last bit before the verge is darker.
      c = mix(c, c * vec3(1.13, 1.08, .98), (1. - wide) * smoothstep(.4, .7, m.r * .6 + g.r * .4)); c *= 1. - .26 * smoothstep(.34, .0, half_ - abs(l) + (g.r - .5) * .3);
      // Lines at the edges and in the middle.
      float worn = mix(1., .55 + .45 * smoothstep(.2, .5, m.g + g.b * .35), fade), under_ = smoothstep(.24 + el, .1, abs(abs(l) - half_ + .34)), edge_ = smoothstep(.1 + el, .1 - el, abs(abs(l) - half_ + .34)), mid = ${style === 0 ? "smoothstep(.075 + el, .075 - el, abs(l)) * smoothstep(es, -es, abs(fract(s / 9.) - .5) * 9. - 1.6)" : style === 1 ? "smoothstep(.08 + el, .08 - el, abs(abs(l) - .2)) * mix(1., .5, dust)" : "0."};
      float paint = max(edge_, mid * (1. - dark * .8)) * worn; c *= 1. - .3 * under_ * near_;
      // The grid, and the line.
      if (s > -92. && s < 6.) { float i = floor((-7. - s) / 6.5 + .5); if (i > -.5 && i < 11.5) { float a = s + 7. + i * 6.5 - 2.7, b2 = abs(l - (mod(i, 2.) < .5 ? -3. : 3.)); float box_ = smoothstep(.09 + es, .09 - es, abs(a)) * smoothstep(1.45 + el, 1.45 - el, b2) + smoothstep(.09 + el, .09 - el, abs(b2 - 1.4)) * step(-1.3, a) * step(a, 0.); paint = max(paint, box_); }
        vec2 ch = floor(vec2(s, l + 40.) / .8); float on = step(0., s) * step(s, 2.4); c = mix(c, mod(ch.x + ch.y, 2.) < .5 ? vec3(.9) : vec3(.03), on * .95); paint *= 1. - on; }
      c = mix(c, lineC * (.82 + .2 * n.g), clamp(paint, 0., 1.) * .92); roadR -= paint * .2; roadG *= 1. - clamp(paint, 0., 1.);
    }
    ${style === 0 ? `// Puddles: it has rained, and the lamps are in it.
    float wet = smoothstep(.6, .74, n.r * .7 + t.b * .22 + m.r * .16) * smoothstep(1., .5, abs(l) / half_ * .6); c *= 1. - .34 * wet; roadR -= wet * .62 + .06;` : ""}
  } else if (kind < 1.5) {
    // Kerbs: two colours in turn, with rubber on them.
    float a = fract(s / 3.2), aa = es / 3.2, two = smoothstep(.5 - aa, .5 + aa, a) * smoothstep(1. + aa, 1. - aa, a) + smoothstep(aa, -aa, a); c = mix(kerbA, kerbB, clamp(two, 0., 1.)); c *= .9 + .18 * m.g; c = mix(c, c * .55, smoothstep(.55, .82, t.r + (m.b - .5) * .3) * .6); roadR = -.34;
    // Blocks with a seam between them, a light edge on top, and a shadow where they come out of the road.
    float up_ = clamp((abs(l) - half_) / 1.4, 0., 1.), ek = el / 1.4, joint = min(abs(fract(a * 2. + .5) - .5) * 1.6, 9.); c *= 1. - .45 * smoothstep(.05 + es, .015, joint) * near_; c *= (.8 + .28 * smoothstep(.0, .55, up_)) * (1. - .42 * smoothstep(.06 + ek, .0, up_)); c += c * .3 * smoothstep(.1 + ek, .0, abs(up_ - .76)); c *= 1. - .4 * smoothstep(.86 - ek, 1., up_);
  } else {
    ${style === 2 ? "float b = s / .46, f = fract(b); c *= mix(1., .85 + .3 * rnd(vec2(floor(b), 9.)), fade); c = mix(c, c * .5, smoothstep(.09, .03, min(f, 1. - f)) * fade);" : ""}
    c *= .82 + .34 * n.r; c *= mix(1., .82 + .36 * g.b, fade);
    // The road runs out into the verge.
    float out_ = abs(l) - half_; c = mix(c, roadC * (.62 + .3 * n.r), ${style === 1 ? "smoothstep(.62, .1, out_ + (g.r - .5) * 1.1 + (m.b - .5) * .5)" : "smoothstep(.34, .06, out_ + (g.r - .5) * .4)"} * .85);
    // Where there is room beside the road in the city it has painted stripes: from far away you see where the corner goes.
    float over = abs(l) - half_; if (vMore.y > 1.5) { float d = fract((s - abs(l) * 1.1) / 2.4), a2 = (es + el) / 2.4; c = mix(vec3(.05, .045, .08), vec3(1., .62, .08), smoothstep(.5 - a2, .5 + a2, d) * smoothstep(1. + a2, 1. - a2, d) + smoothstep(a2, -a2, d)) * (.8 + .3 * m.g); } // an open edge: you fall off here
    else if (vMore.y > .5) { float d = fract((s + abs(l) * 1.1) / 5.), a2 = (es + el) / 5.; c = mix(c, vMore.x > .5 ? kerbA * .8 : kerbB * .85, smoothstep(.5 - a2, .5 + a2, d) * smoothstep(1. + a2, 1. - a2, d) * smoothstep(1.7, 2., over) * .72 * smoothstep(.12, .4, m.g + .1)); }
  }
  diffuseColor.rgb = c;${own ? "}" : ""}`;

const made = new Map<string, THREE.Material>();
function roadMaterial(look: RoadLook): THREE.Material {
  const key = JSON.stringify(look); let m = made.get(key); if (m) return m;
  const v = (c: string) => ({ value: new THREE.Color(c) });
  m = lamplit(patch(solid({ vertexColors: true, roughness: 0.84 }), {
    key: `road${look.style}${look.slabs ? "slabs" : ""}${look.own ?? ""}`, uniforms: { noise: noiseUniform, kerbA: v(look.kerb[0]), kerbB: v(look.kerb[1]), lineC: v(look.line), sand: v(look.ground.sand), roadC: v(look.road) }, attributes: "attribute vec4 road; attribute vec2 more;",
    head: "varying vec4 vRoad; varying vec2 vMore; uniform sampler2D noise; uniform vec3 kerbA, kerbB, lineC, sand, roadC; float roadR, roadG; vec4 nz(vec2 p) { return texture2D(noise, p); } float rnd(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }",
    move: "vRoad = road; vMore = more;", color: SHADE(look.style, look.slabs, look.own), rough: "roughnessFactor = clamp(roughnessFactor + roadR * .6, .46, 1.);",
    // A sheen in the colour of the air where you look along the road, and in that of the sun where it stands ahead. The smooth line that everybody drives has the most.
    light: `vec3 eye_ = normalize(vViewPosition); float flat_ = pow(1. - max(dot(eye_, normal), 0.), 4.) * roadG;
    #ifdef USE_FOG
    totalEmissiveRadiance += fogColor * flat_ * .2;
    #endif
    #if NUM_DIR_LIGHTS > 0
    totalEmissiveRadiance += directionalLights[0].color * pow(max(dot(reflect(-eye_, normal), directionalLights[0].direction), 0.), 10.) * flat_ * .13;
    #endif`,
  }));
  made.set(key, m); return m;
}

/** The surface in pieces of about 130 m. */
export function* surfaceOf(t: Track, look: RoadLook, R: Drive, light: Light): Steps<THREE.Mesh[]> {
  const line = lineOf(t, R), out: THREE.Mesh[] = [], mat = roadMaterial(look), PART = 66, main = rgb(look.road), white = rgb("#ffffff"), L = t.length;
  // Where a shortcut leaves, the big road is the one you see.
  const lap = t.paths[0], under = (x: number, z: number, y: number) => { let k = 0, least = Infinity; for (let i = 0; i < lap.n; i++) { const d = (lap.x[i] - x) ** 2 + (lap.y[i] - z) ** 2; if (d < least) { least = d; k = i; } } if (least > 700 || Math.abs(lap.z[k] - y) > 2) return Infinity; locate(lap, x, z, k * lap.step, other); return Math.abs(other.lat) < lap.half[k] + (other.lat > 0 ? lap.right[k] : lap.left[k]) - 0.05 ? heightAt(lap, other.s, other.lat) - 0.12 : Infinity; };
  for (const [number, p] of t.paths.entries()) {
    const sink = number ? 0.035 : 0, count = p.closed ? p.n : p.n - 1, wear = new Float64Array(p.n);
    if (!number) { for (let i = 0; i < p.n; i++) { const v = line.fast[i], w = line.fast[(i + 9) % p.n]; wear[i] = Math.min(1, 0.22 + Math.max(0, v - w) * 0.09 + Math.abs(line.bend[i]) * 16); } for (let k = 0; k < 6; k++) { const was = wear.slice(); for (let i = 0; i < p.n; i++) wear[i] = (was[(i + p.n - 1) % p.n] + was[i] * 2 + was[(i + 1) % p.n]) / 4; } }
    for (let from = 0; from < count; from += PART) {
      const at: number[] = [], up: number[] = [], col: number[] = [], lit: number[] = [], road: number[] = [], more: number[] = [], index: number[] = [];
      const put = (i: number, lat: number, lift: number, kind0: number, c: RGB, a: number, b: number, far: number) => {
        const [x, own, z] = by(p, i, lat, lift - sink), y = number ? Math.min(own, under(x, z, own)) : own, j = p.closed ? (i + 1) % p.n : Math.min(p.n - 1, i + 1), h = p.closed ? (i + p.n - 1) % p.n : Math.max(0, i - 1), rise = p.hole[i] || p.hole[j] || p.hole[h] ? 0 : (p.z[j] - p.z[h]) / (2 * p.step), tilt = p.tilt[i], co = Math.cos(p.a[i]), si = Math.sin(p.a[i]), nx = -rise * co + tilt * si, nz = -rise * si - tilt * co, l = Math.hypot(nx, 1, nz), k = at.length;
        const kind = kind0 < 0.5 && look.swept?.(x, z) ? 0.25 : kind0;
        at.push(x, y, z); up.push(nx / l, 1 / l, nz / l); lit.push(0, 0, 0); light.on(x, y, z, nx / l, 1 / l, nz / l, lit, k); const e = software ? [1 + lit[k] * 0.7, 1 + lit[k + 1] * 0.7, 1 + lit[k + 2] * 0.7] : [1, 1, 1]; col.push(c[0] * e[0], c[1] * e[1], c[2] * e[2]); road.push(far, lat, p.half[i], kind); more.push(a, b); return k / 3;
      };
      const strip = (i: number, j: number, a: number, b: number, a2: number, b2: number, kind: number, c: RGB, m: [number, number], m2: [number, number], la = 0, lb = 0) => { let s = i * p.step; if (!number && s > L / 2) s -= L; const s2 = s + p.step, q = [put(i, a, la, kind, c, ...m, s), put(i, b, lb, kind, c, ...m, s), put(j, a2, la, kind, c, ...m2, s2), put(j, b2, lb, kind, c, ...m2, s2)]; index.push(q[0], q[1], q[2], q[1], q[3], q[2]); };
      for (let i = from; i < Math.min(count, from + PART); i++) {
        if (!(i & 7)) yield;
        const j = (i + 1) % p.n; if (p.hole[i] || p.hole[j]) continue;
        const h = p.half[i], h2 = p.half[j], own = p.ground === "road" ? main : rgb(look.ground[p.ground as "sand"] ?? look.road), m: [number, number] = [number ? 0 : line.lat[i], wear[i]], m2: [number, number] = [number ? 0 : line.lat[j], wear[j]], parts = number ? 2 : 4;
        for (let k = 0; k < parts; k++) { const a = (k / parts) * 2 - 1, b = ((k + 1) / parts) * 2 - 1; let c = own; if (software && !number) { const d = Math.abs((a + b) / 2 * h - line.lat[i]), w = 1 - 0.34 * Math.max(0, 1 - d / 4) * wear[i]; c = [own[0] * w, own[1] * w, own[2] * w]; } strip(i, j, a * h, b * h, a * h2, b * h2, number ? 3 : 0, c, m, m2); }
        if (software && !number && look.style !== 2 && i % 5 < 2) strip(i, j, -0.12, 0.12, -0.12, 0.12, 0, rgb(look.line), m, m2, 0.02, 0.02);
        if (software && !number) for (const e of [-1, 1]) strip(i, j, e * (h - 0.34) - 0.1, e * (h - 0.34) + 0.1, e * (h2 - 0.34) - 0.1, e * (h2 - 0.34) + 0.1, 0, rgb(look.line), m, m2, 0.02, 0.02);
        const bent = Math.abs(p.bend[i]) > 0.004 || Math.abs(p.bend[(i + 7) % p.n]) > 0.006 || Math.abs(p.bend[(i + p.n - 7) % p.n]) > 0.006;
        for (const side of [-1, 1] as const) {
          const wide = side > 0 ? p.right : p.left, ground = GROUNDS[side > 0 ? p.rightGround[i] : p.leftGround[i]], gc = rgb(look.ground[ground as "sand"] ?? look.road), k = Math.min(KERB, wide[i]), k2 = Math.min(KERB, wide[j]), up1 = bent && !number ? 0.07 : 0;
          const pair = (a: number, b: number, a2: number, b2: number, kind: number, c: RGB, m: [number, number], la: number, lb: number) => (side > 0 ? strip(i, j, a, b, a2, b2, kind, c, m, m, la, lb) : strip(i, j, -b, -a, -b2, -a2, kind, c, m, m, lb, la));
          const kc = bent && !number ? (software ? rgb(look.kerb[(i >> 1) & 1]) : white) : gc, kind = bent && !number ? 1 : 2;
          pair(h, h + k * 0.8, h2, h2 + k2 * 0.8, kind, kc, [0, 0], 0, up1); pair(h + k * 0.8, h + k, h2 + k2 * 0.8, h2 + k2, kind, kc, [0, 0], up1, 0);
          if (wide[i] > k + 0.05 || wide[j] > k2 + 0.05) pair(h + k, h + wide[i], h2 + k2, h2 + wide[j], 2, gc, [side * p.bend[i] < 0 ? 1 : 0, (side > 0 ? p.rightOpen : p.leftOpen)[i] ? 2 : ground === "tarmac" && wide[i] > 3 ? 1 : 0], 0, 0);
        }
      }
      // The shader paints the line and the start boxes. Slow computers do without it, so there they are little flat pieces.
      if (software && !number && !from) {
        const flat = (s0: number, s1: number, l0: number, l1: number, c: RGB) => { const k = at.length / 3; for (const [d, lat] of [[s0, l0], [s0, l1], [s1, l0], [s1, l1]]) { const q = (d + L) % L, w = spot(p, q), n = at.length; at.push(w.x - Math.sin(w.a) * lat, heightAt(p, q, lat) + 0.025, w.y + Math.cos(w.a) * lat); up.push(0, 1, 0); lit.push(0, 0, 0); light.on(at[n], at[n + 1], at[n + 2], 0, 1, 0, lit, n); for (let e = 0; e < 3; e++) col.push(c[e] * (1 + lit[n + e] * 0.7)); } index.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); };
        const wide = Math.floor(p.half[0] / 0.8), dark = rgb("#15131f"); for (let r = 0; r < 3; r++) for (let k = -wide; k < wide; k++) flat(r * 0.8, r * 0.8 + 0.8, k * 0.8, k * 0.8 + 0.8, (r + k) & 1 ? dark : white);
        for (let k = 0; k < 12; k++) { const front = -4.3 - k * 6.5, mid = k & 1 ? 3 : -3; flat(front - 0.09, front + 0.09, mid - 1.45, mid + 1.45, rgb(look.line)); for (const e of [-1.4, 1.4]) flat(front - 1.3, front, mid + e - 0.09, mid + e + 0.09, rgb(look.line)); }
      }
      if (!index.length) continue;
      const g = new THREE.BufferGeometry(), f = (a: number[], w: number) => new THREE.Float32BufferAttribute(a, w);
      g.setAttribute("position", f(at, 3)); g.setAttribute("normal", f(up, 3)); g.setAttribute("color", f(col, 3)); if (!software) { g.setAttribute("lit", f(lit, 3)); g.setAttribute("road", f(road, 4)); g.setAttribute("more", f(more, 2)); } g.setIndex(index); g.computeBoundingSphere();
      const mesh = new THREE.Mesh(g, mat); mesh.receiveShadow = true; mesh.castShadow = false; mesh.matrixAutoUpdate = false; out.push(mesh);
    }
  }
  return out;
}

export interface Edge { /** Where walls stop because another road leaves there: for a sign. */ path: number; i: number; side: -1 | 1 }
/** What a place wants different somewhere: no wall at all, or a low one that you can look over. */
export interface Sides { skip?: (path: number, s: number, side: number) => boolean; low?: (path: number, s: number, side: number) => boolean }
/** Walls, boards, fences, the sides of the road and what holds it up. `ground` is how high the land is there. */
export function* edgesOf(t: Track, look: RoadLook, kit: Kit, ground: (x: number, z: number, y: number) => number, { skip = () => false, low: lower = () => false }: Sides = {}): Steps<{ fence: number[]; ends: Edge[] }> {
  const W = look.wall, D = look.deck, P = paper(), fence: number[] = [], ends: Edge[] = [], cap: Paint = { color: W.cap, foot: 1 }, side_: Paint = { color: D.color, foot: 0.6 }, back: Paint = { color: W.back }, base: Paint = { color: W.color, foot: 0.7 }, strip: Paint | null = W.strip ? { color: W.strip, glow: 2.2, foot: 1 } : null;
  for (const [number, p] of t.paths.entries()) {
    const count = p.closed ? p.n : p.n - 1, sink = number ? 0.035 : 0;
    // Corners where arrows should stand: the outside of everything that is tight.
    const arrows = new Int8Array(p.n);
    if (!number) for (let i = 0; i < p.n; i++) if (Math.abs(p.bend[i]) > 0.018) { const d = -Math.sign(p.bend[i]); for (let k = -4; k <= 10; k++) arrows[(i + k + p.n) % p.n] = d; }
    for (const side of [-1, 1] as const) {
      const wide = side > 0 ? p.right : p.left, open = side > 0 ? p.rightOpen : p.leftOpen, gap = new Uint8Array(p.n);
      for (let i = 0; i < p.n; i++) { if (!(i & 15)) yield; const e = side * (p.half[i] + wide[i]), [x, , y] = by(p, i, e); gap[i] = open[i] ? 2 : crossed(t, number, x, y, p.z[i]) ? 1 : 0; }
      for (let i = 0; i < count; i++) {
        if (!(i & 7)) yield; const j = (i + 1) % p.n; if (p.hole[i] || p.hole[j]) continue;
        const e = side * (p.half[i] + wide[i]), e2 = side * (p.half[j] + wide[j]), a = by(p, i, e, -sink), b = by(p, j, e2, -sink), low = Math.min(ground(a[0], a[2], a[1]), ground(b[0], b[2], b[1])), T = side * 0.34, a2 = by(p, i, e + T, -sink), b2 = by(p, j, e2 + T, -sink), high = a[1] - low > 1.7;
        kit.put(a[0], 0, a[2]); const o = (v: V3, y: number): V3 => [v[0] - a[0], v[1] + y, v[2] - a[2]];
        // As you see it from the road: on the right side the end that comes later is on the left.
        const q = (l: V3, r: V3, y0: number, y1: number, paint: Paint) => (side > 0 ? kit.quad(o(r, y0), o(l, y0), o(l, y1), o(r, y1), paint) : kit.quad(o(l, y0), o(r, y0), o(r, y1), o(l, y1), paint));
        if (side > 0 && (p.hole[(i + p.n - 1) % p.n] || p.hole[(j + 1) % p.n])) for (const [f, way] of [[i, -1], [j, 1]] as const) if (p.hole[(f + way + p.n) % p.n]) { const w = p.half[f], l = by(p, f, -(w + p.left[f]) - 0.34, -sink), r = by(p, f, w + p.right[f] + 0.34, -sink), c: Paint = { color: "#ffd23d", glow: 1.4 }; const face = (y0: number, y1: number, c: Paint) => (way < 0 ? kit.quad(o(l, y0), o(r, y0), o(r, y1), o(l, y1), c) : kit.quad(o(r, y0), o(l, y0), o(l, y1), o(r, y1), c)); face(-1.6, -0.35, { color: D.color, foot: 0.6 }); face(-0.35, 0, c); }
        const flip = (l: V3, r: V3, y0: number, y1: number, paint: Paint) => (side > 0 ? kit.quad(o(l, y0), o(r, y0), o(r, y1), o(l, y1), paint) : kit.quad(o(r, y0), o(l, y0), o(l, y1), o(r, y1), paint));
        // The side of the road below the wall, seen from outside.
        if (high) { flip(a2, b2, -1.1, 0, side_); if (side > 0) { const m = by(p, i, -(p.half[i] + p.left[i]) - 0.34, -sink - 1.1), n = by(p, j, -(p.half[j] + p.left[j]) - 0.34, -sink - 1.1); kit.quad(o(m, 0), o(n, 0), o(b2, -1.1), o(a2, -1.1), { color: D.color, foot: 0.7 }); } }
        else flip(a2, b2, Math.min(-0.5, low - a[1] - 0.6), 0, side_);
        if (gap[i] || gap[j] || skip(number, i * p.step, side)) {
          if (gap[i] !== 2 && !!gap[i] !== !!gap[j]) ends.push({ path: number, i: gap[i] ? j : i, side });
          if (gap[i] === 2) { const s: Paint = { color: "#ffd23d", glow: 1.7 }; if (i % 2) { kit.quad(...((side > 0 ? [o(a, 0.02), o(a2, 0.02), o(b2, 0.02), o(b, 0.02)] : [o(b, 0.02), o(b2, 0.02), o(a2, 0.02), o(a, 0.02)]) as [V3, V3, V3, V3]), s); } }
          continue;
        }
        const n = i >> 2, u = (i & 3) / 4, turn = arrows[i] === side, small = !turn && lower(number, i * p.step, side), board = !small && (turn || W.boards > 0 && ((n * 7 + number * 3 + (side > 0 ? 5 : 0)) % 10) / 10 < W.boards), H = turn ? Math.max(W.tall, 1.35) : small ? 0.62 : W.tall;
        if (board) {
          const c = turn ? look.sign : P.sponsors[(n * 5 + (side > 0 ? 3 : 0) + number) % P.sponsors.length], w = c[2] - c[0];
          const [u0, u1] = side < 0 ? [u, u + 0.25] : turn ? [u + 0.25, u] : [0.75 - u, 1 - u], cell: Cell = [c[0] + w * u0, c[1], c[0] + w * u1, c[3]];
          q(a, b, 0.06, H - 0.1, { color: "#ffffff", cell, glow: turn ? 0.5 : 0.16 }); q(a, b, 0, 0.06, base);
        } else { q(a, b, 0, H * 0.42, base); q(a, b, H * 0.42, H - 0.1, { color: W.color, foot: 1 }); }
        if (strip) q(a, b, H - 0.1, H, turn ? { color: "#ff3d5e", glow: 2.6 } : strip); else q(a, b, H - 0.1, H, cap);
        kit.quad(...((side > 0 ? [o(b, H), o(a, H), o(a2, H), o(b2, H)] : [o(a, H), o(b, H), o(b2, H), o(a2, H)]) as [V3, V3, V3, V3]), cap); flip(a2, b2, 0, H, back);
        // A fence only where somebody could fly out: outside the corners. Everywhere else it would hide what there is to see.
        if (W.fence && turn) { const m = by(p, i, e + T * 0.5), k = by(p, j, e2 + T * 0.5), s = i * p.step; fence.push(m[0], m[1] + H, m[2], s, 0, k[0], k[1] + H, k[2], s + p.step, 0, k[0], k[1] + H + 2.1, k[2], s + p.step, 2.1, m[0], m[1] + H + 2.1, m[2], s, 2.1); if ((i & 3) === 0) { kit.pole(m[0] - a[0], m[1] + H - 0.05, m[2] - a[2], 0.05, 2.2, { color: "#5a6390" }, 4); } }
      }
      // Legs below the road.
      if (side > 0) for (let i = 0; i < count; i += Math.round(D.every / p.step)) {
        yield;
        if (p.hole[i]) continue;
        const [x, y, z] = by(p, i, 0), low = ground(x, z, y); if (y - low < 3) continue;
        const reach = p.half[i] * 0.72; let free = true; for (const r of t.paths) for (let k = 0; k < r.n && free; k += 2) if (r.z[k] < y - 3.5 && r.z[k] > low - 1 && (r.x[k] - x) ** 2 + (r.y[k] - z) ** 2 < (r.half[k] + 9) ** 2) free = false;
        if (!free) continue;
        kit.put(x, 0, z, p.a[i]); const top = y - 1.1 - Math.abs(p.tilt[i]) * (reach + 1); kit.box(0, top - 0.9, 0, 1.1, 0.9, reach * 2 + 2, { color: D.leg });
        for (const k of [-1, 1]) { kit.beam([0, low - 0.5, k * (reach + (top - low) * 0.06)], [0, top - 0.8, k * reach], 0.7, { color: D.leg }); }
        if (top - low > 7) for (let h = low + 1; h + 5 < top; h += 6) { kit.beam([0, h, -reach], [0, h + 5, reach], 0.26, { color: D.leg }); kit.beam([0, h, reach], [0, h + 5, -reach], 0.26, { color: D.leg }); }
      }
    }
  }
  return { fence, ends };
}

/** The wire above the walls: one draw call, and from far away only a thin haze. */
export function fenceOf(at: number[], color: string): THREE.Mesh {
  const n = at.length / 5, pos: number[] = [], uv: number[] = [], index: number[] = []; for (let i = 0; i < n; i++) { pos.push(at[i * 5], at[i * 5 + 1], at[i * 5 + 2]); uv.push(at[i * 5 + 3], at[i * 5 + 4]); } for (let i = 0; i < n; i += 4) index.push(i, i + 1, i + 2, i, i + 2, i + 3);
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(index); g.computeBoundingSphere();
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: true, uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { color: { value: new THREE.Color(color) } }]),
    vertexShader: "varying vec2 q;\n#include <fog_pars_vertex>\nvoid main() { q = uv; vec4 mvPosition = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * mvPosition;\n#include <fog_vertex>\n}",
    fragmentShader: `varying vec2 q; uniform vec3 color;\n#include <fog_pars_fragment>\nvoid main() { vec2 p = vec2(q.x + q.y, q.x - q.y) / .24, f = abs(fract(p) - .5), e = fwidth(p); float w = .07, far = smoothstep(.25, .8, max(e.x, e.y)), l = max(smoothstep(.5 - w - e.x, .5 - w * .4, f.x), smoothstep(.5 - w - e.y, .5 - w * .4, f.y)), k = mix(l * .5, .13, far), top = smoothstep(.07, .03, abs(q.y - 2.06)); gl_FragColor = vec4(color, max(k, top * .8));
      #include <tonemapping_fragment>\n#include <colorspace_fragment>\n#include <fog_fragment>\n}` });
  const mesh = new THREE.Mesh(g, m); mesh.renderOrder = 3; mesh.matrixAutoUpdate = false; return mesh;
}
