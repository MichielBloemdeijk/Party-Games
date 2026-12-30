import * as THREE from "three";
import { solid } from "../../../../core/client/device.ts";
import { noiseUniform, patch } from "../../../../core/client/shade.ts";
import { heightAt, spot, type Path } from "../../track.ts";
import { Bag, lamplit, rgb, type Kit, type Light, type Paint, type RGB, type Steps, type V3 } from "./kit.ts";

// The land below the road, and shapes that follow the road, like tunnels.

/** Lines of a grid that are close together in the middle and further apart outside. */
export function lines(from: number, to: number, step: number, out: number): number[] {
  const a: number[] = []; for (let x = from; x <= to + 0.01; x += step) a.push(x);
  for (let far = 0, d = step; far < out; d *= 1.45) { far += d; a.unshift(from - far); a.push(a.length ? to + far : to); } return a.sort((x, y) => x - y);
}
export interface LandOptions {
  xs: number[]; zs: number[]; high: (x: number, z: number) => number; /** No land here. */ hole?: (x: number, z: number) => boolean; color: (x: number, y: number, z: number, steep: number) => RGB;
  /** 0 slabs in the city, 1 sand and rock, 2 planks, 3 grass in many greens, and rock with moss. */ style: 0 | 1 | 2 | 3; /** Side where the land stops: how deep, and its colour. */ edge?: { deep: number; color: string; cap?: string }; light: Light;
}
const SHADES = [
  // Slabs, with a seam around each, spots of oil, and a street here and there.
  `vec2 q = vAt.xz; vec4 n = nz(q * .023), m = nz(q * .31); float e = fwidth(q.x) + fwidth(q.y), fade = 1. - smoothstep(.15, 1.2, e); vec3 c = diffuseColor.rgb * (.74 + .42 * n.r) * (.9 + .2 * m.g); vec2 z = vec2(3.2), i = floor(q / z), f = abs(fract(q / z) - .5) * z; c *= mix(1., .88 + .24 * rnd(i), fade); c *= mix(1., .55, smoothstep(1.53, 1.57, max(f.x, f.y)) * fade); c = mix(c, c * .55, smoothstep(.62, .75, n.g) * .7); diffuseColor.rgb = c; landR = -.35 * smoothstep(.5, .7, n.b);`,
  // Bands in the rock where it is steep, and sand with ripples and stones where it is flat.
  `vec2 q = vAt.xz; vec4 n = nz(q * .013), m = nz(q * .12), g = nz(q * .9); float e = fwidth(q.x) + fwidth(q.y), fade = 1. - smoothstep(.1, .9, e), steep = smoothstep(.86, .66, normalize(vUp).y + (m.r - .5) * .2);
    float y = vAt.y + (nz(q * .03).g - .5) * 5. + (m.g - .5) * .8, b = rnd(vec2(floor(y / 1.7), 3.)), b2 = rnd(vec2(floor(y / .5), 8.)); vec3 rock = diffuseColor.rgb * mix(vec3(.62, .5, .52), vec3(1.16, 1.02, .9), b) * (.86 + .28 * b2) * (.8 + .4 * m.b); rock *= 1. - .35 * smoothstep(.12, 0., abs(fract(y / 1.7) - .04)) * (1. - smoothstep(.2, .8, fwidth(y)));
    float rip = sin(q.x * 1.7 + q.y * 2.9 + m.r * 9.) * .5 + .5; vec3 sand_ = diffuseColor.rgb * vec3(1.12, 1.06, 1.) * (.82 + .32 * n.r) * (.92 + .16 * m.g) * mix(1., .93 + .1 * rip, fade); sand_ *= mix(1., .7 + .6 * g.b, fade * .5); sand_ = mix(sand_, sand_ * vec3(.62, .74, .55), smoothstep(.58, .72, n.b + (m.r - .5) * .4) * .7);
    diffuseColor.rgb = mix(sand_, rock, steep); landR = 0.;`,
  // Planks of a pier.
  `vec2 q = vAt.xz; vec4 n = nz(q * .023), m = nz(q * .4); float e = fwidth(q.x) + fwidth(q.y), fade = 1. - smoothstep(.08, .5, e), b = q.x / .55, id = floor(b), f = fract(b), row = floor(q.y / 4.4 + mod(id, 2.) * .5); vec3 c = diffuseColor.rgb * (.78 + .36 * n.r) * mix(1., .78 + .4 * rnd(vec2(id, row)), fade) * (.92 + .16 * m.g); c *= mix(1., .5, max(smoothstep(.08, .03, min(f, 1. - f)), smoothstep(.02, .008, abs(fract(q.y / 4.4 + mod(id, 2.) * .5) - .5) * .5 * 0. + min(fract(q.y / 4.4 + mod(id, 2.) * .5), 1. - fract(q.y / 4.4 + mod(id, 2.) * .5)))) * fade); diffuseColor.rgb = c; landR = -.2 * n.g;`,
  // Grass: large spots of sun and shade, small ones of clover and dry blades, and rock with soft bands and moss on it.
  `vec2 q = vAt.xz; vec4 n = nz(q * .011), m = nz(q * .06), g = nz(q * .45), s = nz(q * 1.9); float e = fwidth(q.x) + fwidth(q.y), fade = 1. - smoothstep(.15, 1.4, e), steep = smoothstep(.84, .62, normalize(vUp).y + (m.r - .5) * .25);
    vec3 green = diffuseColor.rgb * mix(vec3(.6, .84, .7), vec3(1.3, 1.14, .7), smoothstep(.28, .72, n.r * .5 + m.g * .5)); green *= mix(1., (.72 + .56 * g.b) * (.8 + .4 * s.r), fade); green = mix(green, green * vec3(.62, .86, .74), smoothstep(.56, .64, g.r * .6 + m.b * .4) * fade * .7);
    float y = vAt.y + (m.g - .5) * 5. + (g.r - .5) * .9, b = nz(vec2(y * .043, .3)).r, b2 = nz(vec2(y * .16, .7)).g; vec3 rock = diffuseColor.rgb * mix(vec3(.66, .6, .62), vec3(1.2, 1.1, .96), smoothstep(.3, .7, b)) * (.8 + .4 * b2) * (.76 + .48 * nz(vec2(q.x + q.y, vAt.y) * .13).b); rock = mix(rock, vec3(.13, .26, .06), smoothstep(.5, .7, m.b * .6 + nz(vec2(q.x - q.y, vAt.y * .6) * .05).r * .4) * .75);
    diffuseColor.rgb = mix(green, rock, steep); landR = 0.;`,
];
const mats: (THREE.Material | undefined)[] = [];
function landMaterial(style: 0 | 1 | 2 | 3): THREE.Material {
  return (mats[style] ??= lamplit(patch(solid({ vertexColors: true, roughness: 0.92 }), { key: `raceland${style}`, uniforms: { noise: noiseUniform }, head: "varying vec3 vAt, vUp; uniform sampler2D noise; float landR; vec4 nz(vec2 p) { return texture2D(noise, p); } float rnd(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }",
    vertex: "vAt = (modelMatrix * vec4(transformed, 1.)).xyz; vUp = normal;", color: SHADES[style], rough: "roughnessFactor = clamp(roughnessFactor + landR, .1, 1.);" })));
}

export function* landOf(o: LandOptions): Steps<THREE.Mesh[]> {
  const { xs, zs } = o, X = xs.length, Z = zs.length, h = new Float64Array(X * Z), out: THREE.Mesh[] = [], PART = 27, at = (i: number, k: number) => h[Math.max(0, Math.min(X - 1, i)) + Math.max(0, Math.min(Z - 1, k)) * X];
  for (let k = 0; k < Z; k++) { yield; for (let i = 0; i < X; i++) h[i + k * X] = o.high(xs[i], zs[k]); }
  const none = (i: number, k: number) => i < 0 || k < 0 || i >= X - 1 || k >= Z - 1 || !!o.hole?.((xs[i] + xs[i + 1]) / 2, (zs[k] + zs[k + 1]) / 2);
  for (let K = 0; K < Z - 1; K += PART) for (let I = 0; I < X - 1; I += PART) {
    const b = new Bag(), known = new Map<number, number>();
    const p = (i: number, k: number): number => {
      const key = i + k * X; let n = known.get(key); if (n !== undefined) return n;
      const dx = (at(i + 1, k) - at(i - 1, k)) / (xs[Math.min(X - 1, i + 1)] - xs[Math.max(0, i - 1)]), dz = (at(i, k + 1) - at(i, k - 1)) / (zs[Math.min(Z - 1, k + 1)] - zs[Math.max(0, k - 1)]), l = Math.hypot(dx, 1, dz), y = h[key];
      n = b.point(xs[i], y, zs[k], -dx / l, 1 / l, -dz / l, o.color(xs[i], y, zs[k], 1 - 1 / l), 1, 0, 0, 0); known.set(key, n); return n;
    };
    for (let k = K; k < Math.min(Z - 1, K + PART); k++) for (let i = (yield, I); i < Math.min(X - 1, I + PART); i++) {
      if (none(i, k)) continue; const a = p(i, k), c = p(i + 1, k), d = p(i + 1, k + 1), e = p(i, k + 1);
      if (Math.abs(at(i, k) - at(i + 1, k + 1)) < Math.abs(at(i + 1, k) - at(i, k + 1))) b.index.push(a, d, c, a, e, d); else b.index.push(a, e, c, c, e, d);
      if (o.edge) for (const [di, dk, x0, z0, x1, z1] of [[-1, 0, i, k, i, k + 1], [1, 0, i + 1, k + 1, i + 1, k], [0, -1, i + 1, k, i, k], [0, 1, i, k + 1, i + 1, k + 1]] as const) {
        if (!none(i + di, k + dk) || i + di < 0 || k + dk < 0 || i + di >= X - 1 || k + dk >= Z - 1) continue; const cap = rgb(o.edge.cap ?? o.edge.color), side = rgb(o.edge.color);
        for (const [top, low, c, k1] of [[0.32, -0.5, cap, 1], [-0.5, -o.edge.deep, side, 0.45]] as const) { const q = [[x0, z0, low, k1], [x1, z1, low, k1], [x1, z1, top, 1], [x0, z0, top, 1]].map(([gx, gz, y, w]) => b.point(xs[gx] + di * (top > 0 ? 0.15 : 0), at(gx, gz) + y, zs[gz] + dk * (top > 0 ? 0.15 : 0), di, 0, dk, c, w, 0, 0, 0)); b.index.push(q[0], q[1], q[2], q[0], q[2], q[3]); }
        const q = ([[x0, z0, 1], [x1, z1, 1], [x1, z1, -1], [x0, z0, -1]] as const).map(([gx, gz, w]) => b.point(xs[gx] + di * w * 0.15 - (w < 0 ? di * 0.25 : 0), at(gx, gz) + 0.32, zs[gz] + dk * w * 0.15 - (w < 0 ? dk * 0.25 : 0), 0, 1, 0, cap, 1, 0, 0, 0)); b.index.push(q[0], q[1], q[2], q[0], q[2], q[3]);
      }
    }
    if (!b.index.length) continue; yield; const m = new THREE.Mesh(b.shape(o.light), landMaterial(o.style)); m.receiveShadow = true; m.matrixAutoUpdate = false; out.push(m);
  }
  return out;
}

/** A shape that follows a road: a tunnel, a whale, a hedge. `line` gives points [to the right, up] at a place, and `inside` turns it over so that you see it from within. */
export function sweep(k: Kit, p: Path, from: number, to: number, step: number, line: (s: number, part: number) => readonly (readonly [number, number])[], paint: (i: number, j: number) => Paint | null, inside = true): void {
  const n = Math.max(1, Math.round((to - from) / step)); let was: V3[] | null = null, wasAt: V3 = [0, 0, 0];
  for (let i = 0; i <= n; i++) {
    const s = from + ((to - from) * i) / n, w = spot(p, s), base = heightAt(p, s, 0), now = line(s, i / n).map(([lat, up]): V3 => [w.x - Math.sin(w.a) * lat, base + up, w.y + Math.cos(w.a) * lat]);
    if (was) { k.put(wasAt[0], 0, wasAt[2]); const o = (v: V3): V3 => [v[0] - wasAt[0], v[1], v[2] - wasAt[2]]; for (let j = 0; j + 1 < now.length; j++) { const q = paint(i - 1, j); if (!q) continue; const a = o(was[j]), b = o(now[j]), c = o(now[j + 1]), d = o(was[j + 1]); if (inside) k.quad(b, a, d, c, q); else k.quad(a, b, c, d, q); } }
    was = now; wasAt = [w.x, 0, w.y];
  }
}
/** Half of a circle, or higher: from the right side over the top to the left. */
export const bow = (half: number, high: number, parts: number, foot = 0, flat = 1): [number, number][] => Array.from({ length: parts + 1 }, (_, i) => { const a = (i / parts) * Math.PI, c = Math.cos(a), s = Math.sin(a); return [Math.sign(c) * Math.abs(c) ** flat * half, foot + s ** flat * (high - foot)]; });
