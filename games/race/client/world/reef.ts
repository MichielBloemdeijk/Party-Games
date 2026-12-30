import * as THREE from "three";
import { solid } from "../../../../core/client/device.ts";
import { patch } from "../../../../core/client/shade.ts";
import { lamplit, type Kit, type Paint, type Steps, type V3 } from "./kit.ts";
import type { Yard } from "./parts.ts";

// What Deep End has only where the computer can pay for it: reefs that rise above the wall, and the scales of the serpent.

const BODY = ["#ff5f9e", "#ff6f59", "#b56cff", "#ff8f3d", "#6f7dff", "#f25fd0"], TIP = ["#ffe3ee", "#fff0d0", "#efe0ff", "#fff2c0", "#d8f4ff", "#ffe0f8"], ROCK = ["#5a6f86", "#6b6a8a", "#4f7a80"];

/** A dome on a foot with a crown of arms. */
function anemone(k: Kit, rnd: () => number, x: number, y: number, z: number, r: number, i: number): void {
  const body: Paint = { color: BODY[i % 6], foot: 0.65, glow: 0.14 }, tip: Paint = { color: TIP[i % 6], glow: 0.45 };
  k.round(x, y, z, [[r * 0.75, 0], [r * 0.55, r * 0.7], [r * 0.82, r * 1.25], [r * 0.5, r * 1.45], [0, r * 1.5]], 8, body);
  for (let n = 0; n < 9; n++) {
    const a = n * 2.4, out = n < 6 ? 1 : 0.45, c = Math.cos(a), s = Math.sin(a), h = y + r * 1.35, len = r * (0.8 + rnd() * 0.5);
    const b: V3 = [x + c * r * 0.6 * out, h, z + s * r * 0.6 * out], m: V3 = [b[0] + c * len * 0.6 * out, h + len * 0.65, b[2] + s * len * 0.6 * out], e: V3 = [m[0] + c * len * 0.5 * out - s * len * 0.2, m[1] + len * (0.25 + 0.3 * rnd()), m[2] + s * len * 0.5 * out + c * len * 0.2];
    k.beam(b, m, r * 0.22, body); k.beam(m, e, r * 0.15, body); k.ball(...e, r * 0.19, tip, 1, 0);
  }
}
/** Pipes with a lip, of different heights. */
function sponge(k: Kit, rnd: () => number, x: number, y: number, z: number, r: number, i: number): void {
  const out: Paint = { color: BODY[(i + 2) % 6], foot: 0.6, glow: 0.12 }, lip: Paint = { color: TIP[(i + 2) % 6], glow: 0.2 }, dark: Paint = { color: "#3a1c48" };
  for (let n = 0; n < 4; n++) {
    const a = n * 1.9 + rnd(), d = n ? r * 0.75 : 0, h = r * (n ? 1 + rnd() * 1.4 : 2.7), w = r * (0.26 + rnd() * 0.1);
    k.round(x + Math.cos(a) * d, y, z + Math.sin(a) * d, [[w * 0.8, 0], [w * 1.15, h * 0.35], [w * 0.85, h * 0.75], [w * 1.3, h], [w, h + 0.06], [w * 0.7, h - 0.35]], 8, (j) => (j === 3 ? lip : j > 3 ? dark : out));
  }
}
/** A flat fan of lace, with a round edge of many bulbs. */
function fan(k: Kit, x: number, y: number, z: number, r: number, i: number, turn: number): void {
  const q: Paint = { color: BODY[(i + 4) % 6], foot: 0.7, glow: 0.2 }, c = Math.cos(turn), s = Math.sin(turn), n = 9;
  const p = (j: number, R: number, out = 0): V3 => { const a = 0.15 + (j / n) * 2.84; return [x + Math.cos(a) * R * c - out * s, y + Math.sin(a) * R * 1.15, z + Math.cos(a) * R * s + out * c]; };
  for (let j = 0; j < n; j++) {
    const R = r * (1.55 + 0.18 * Math.sin(j * 2.3 + i)), o = 0.14 * Math.sin(j * 1.8), a = p(j, R, o), b = p(j + 1, R, o);
    k.tri([x, y, z], a, b, q); k.tri(a, [x, y, z], b, q); k.ball(...p(j + 0.5, R, o), r * 0.11, { color: TIP[(i + 4) % 6], glow: 0.3 }, 1, 0);
    for (const e of [-0.05, 0.05]) k.beam([x - e * s, y, z + e * c], p(j + 0.5, R * 0.93, o + e), r * 0.07, { color: "#fff0f6", glow: 0.15 });
  }
}
/** Antlers: thick at the foot, pale at the ends. */
function antlers(k: Kit, rnd: () => number, x: number, y: number, z: number, r: number, i: number): void {
  const q: Paint = { color: BODY[(i + 1) % 6], foot: 0.65, glow: 0.14 };
  for (let n = 0; n < 6; n++) {
    const a = n * 1.05 + rnd(), c = Math.cos(a), s = Math.sin(a), out = r * (0.35 + rnd() * 0.5), h = r * (1.4 + rnd());
    const m: V3 = [x + c * out, y + h * 0.6, z + s * out], e: V3 = [x + c * out * 1.7, y + h * 1.25, z + s * out * 1.7], f: V3 = [m[0] - s * out * 0.8, y + h, m[2] + c * out * 0.8];
    k.beam([x, y, z], m, r * 0.26, q); k.beam(m, e, r * 0.18, q); k.beam(m, f, r * 0.15, q); for (const t of [e, f]) k.ball(...t, r * 0.14, { color: TIP[(i + 1) % 6], glow: 0.35 }, 1, 0);
  }
}

/** Reefs beside the road, between the wall of the road and the walls of water. `ok` says where the sea floor is free. */
export function* reefs(y: Yard, high: (x: number, z: number) => number, ok: (x: number, z: number) => boolean): Steps {
  const { kit: k, main } = y; let seed = 977; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let s = 24, n = 0; s < main.length; s += 29, n++) {
    if (!(n & 3)) yield;
    for (const side of [-1, 1]) {
      if (rnd() < 0.2) continue;
      const at = s + rnd() * 9, a = y.at(at - 14, 0), m = y.at(at, 0), b = y.at(at + 14, 0), edge = y.wall(at, side);
      let off = 2.6 + rnd() * 2.6, q = y.at(at, side * (edge + off));
      // The inside of a corner stays open, so that you see where the road goes.
      if (Math.hypot((a.x + b.x) / 2 - m.x, (a.z + b.z) / 2 - m.z) > 1.2 && ((a.x + b.x) / 2 - m.x) * (q.x - m.x) + ((a.z + b.z) / 2 - m.z) * (q.z - m.z) > 0) { off += 6; q = y.at(at, side * (edge + off)); }
      if (!ok(q.x, q.z)) continue;
      const h = high(q.x, q.z), size = 1.35 + rnd() * 0.5, base = h + size * 1.1, i = Math.floor(rnd() * 6);
      k.put(q.x, 0, q.z, rnd() * 6.3);
      k.ball(0, h + size * 0.35, 0, size * 1.9, { color: ROCK[i % 3], foot: 0.55 }, 0.68, 1, 0.8); k.ball(size * 1.4, h, size * 0.6, size * 1.1, { color: ROCK[(i + 1) % 3], foot: 0.55 }, 0.75, 1, 0.8);
      const kinds = [anemone, sponge, antlers];
      kinds[n % 3](k, rnd, 0, base, 0, size, i);
      if ((n + side) % 2) fan(k, -size * 1.4, h + size * 0.7, -size * 0.3, size * 1.1, i, rnd() * 3); else kinds[(n + 1) % 3](k, rnd, -size * 1.5, h + size * 0.5, size * 0.4, size * 0.7, i + 3);
      if (!(n % 4)) anemone(k, rnd, size * 1.6, h + size * 0.55, size * 0.7, size * 0.6, i + 2);
      y.taken.push({ x: q.x, z: q.z, r: size * 2.2 });
    }
  }
}

/** Scales that lie over each other, and plates on the belly. `scale` of a point: along and around, in scales; below 0 has none. */
export const scaly = (): THREE.Material => (skin ??= patch(lamplit(solid({ vertexColors: true, roughness: 0.42 })), { key: "scaly", attributes: "attribute vec2 scale;", head: "varying vec2 vScale;", move: "vScale = scale;",
  color: `if (vScale.x >= 0.) { vec2 s = vScale; float belly = smoothstep(.55, .75, vColor.r); s.x += mod(floor(s.y), 2.) * .5; vec2 f = fract(s); float d = length(vec2(f.x * .95, (f.y - .5) * 1.25)), fade = 1. - smoothstep(.25, .8, fwidth(vScale.y));
    float one = mix(1.3, .55, smoothstep(.35, 1.05, d)); one = mix(one, 1.12 - .3 * smoothstep(.75, 1., fract(vScale.x * .5)), belly);
    float spot_ = smoothstep(.55, .9, sin(vScale.x * .785) * sin(vScale.y * .628)) * (1. - belly);
    diffuseColor.rgb *= mix(1., one, fade); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.02, .28, .22), spot_ * .65); diffuseColor.rgb += vec3(.12, .1, -.02) * fade * (1. - smoothstep(.0, .4, d)) * (1. - belly); }` }));
let skin: THREE.Material | null = null;
