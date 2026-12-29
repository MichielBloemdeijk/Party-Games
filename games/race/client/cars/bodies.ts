import * as THREE from "three";
import { BONE, CARBON, LACQUER, LAMP, RUBBER, STEEL, Shaper, type Ring, type V3 } from "./build.ts";
import { NAME, NUMBER, SPONSOR } from "./paint.ts";

// The four cars. They share the chassis and what sits on it, and everything that you recognise them by is their own.

export type Model = "comet" | "badger" | "wasp" | "otter";
export const modelOf = (cls: string): Model => (cls === "badger" || cls === "wasp" || cls === "otter" ? cls : "comet");
export interface Paints { /** The colour of the player. */ own: string; /** The colour of their hat. */ trim: string; number: number }
/** Where the wheels are: metres to the front, to the side, how large, and how wide. */
export interface Wheels { x: number; z: number; r: number; w: number }
export interface Plan {
  front: Wheels; rear: Wheels;
  /** Where the rear flap turns, and how long it is. */ flap: { x: number; y: number; long: number; wide: number };
  /** Where the lights at the back are: the battery, and the one for braking. */ lamp: { x: number; y: number; wide: number }; stop: { x: number; y: number };
  /** Where the driver sits. */ seat: { x: number; y: number };
  /** The right end of the rear wing. */ tip: { x: number; y: number; z: number };
}
export const PLANS: Record<Model, Plan> = {
  comet: { front: { x: 1.42, z: 0.87, r: 0.38, w: 0.4 }, rear: { x: -1.3, z: 0.85, r: 0.47, w: 0.57 }, flap: { x: -1.94, y: 1.02, long: 0.34, wide: 0.64 }, lamp: { x: -2.1, y: 0.63, wide: 0.44 }, stop: { x: -2.12, y: 0.4 }, seat: { x: -0.12, y: 0.05 }, tip: { x: -2.15, y: 1.3, z: 0.66 } },
  badger: { front: { x: 1.36, z: 0.87, r: 0.42, w: 0.48 }, rear: { x: -1.28, z: 0.84, r: 0.54, w: 0.66 }, flap: { x: -1.95, y: 0.72, long: 0.36, wide: 0.5 }, lamp: { x: -2.13, y: 0.58, wide: 0.42 }, stop: { x: -2.13, y: 0.36 }, seat: { x: -0.12, y: 0.07 }, tip: { x: -2.1, y: 0.95, z: 0.5 } },
  wasp: { front: { x: 1.5, z: 0.88, r: 0.36, w: 0.33 }, rear: { x: -1.26, z: 0.88, r: 0.45, w: 0.48 }, flap: { x: -1.78, y: 0.98, long: 0.3, wide: 0.36 }, lamp: { x: -1.98, y: 0.68, wide: 0.42 }, stop: { x: -2.34, y: 0.5 }, seat: { x: -0.05, y: 0.03 }, tip: { x: -2.02, y: 1.42, z: 0.78 } },
  otter: { front: { x: 1.38, z: 0.84, r: 0.38, w: 0.42 }, rear: { x: -1.3, z: 0.84, r: 0.47, w: 0.54 }, flap: { x: -1.98, y: 1.0, long: 0.3, wide: 0.42 }, lamp: { x: -2.14, y: 0.6, wide: 0.42 }, stop: { x: -2.14, y: 0.38 }, seat: { x: -0.1, y: 0.06 }, tip: { x: -2.1, y: 0.78, z: 0.7 } },
};

const DARK = "#1d2238", INK = "#12162a", WHITE = "#f2f4ff", CREAM = "#fff0d6";
const mix = (a: string, b: string, k: number) => `#${new THREE.Color(a).lerp(new THREE.Color(b), k).getHexString()}`;
/** Seen from the side: thick in front, thin at the back, and hollow above, so that it presses the car down. */
const FOIL: [number, number][] = [[-0.2, 0.08], [-0.19, 0.055], [0.02, -0.02], [0.17, -0.02], [0.2, 0.01], [0.15, 0.035], [0, 0.025]];
const scaled = (k: number, thick = k): [number, number][] => FOIL.map(([x, y]) => [x * k, y * thick]);

export function body(s: Shaper, model: Model, paint: Paints): void {
  const P = PLANS[model], own = paint.own, trim = paint.trim, deep = mix(own, "#10142c", 0.5), light = mix(own, "#ffffff", 0.35), near = !s.far;
  s.bone = BONE.body;
  const both = (f: (side: 1 | -1) => void) => { f(1); f(-1); };
  /** The same on the left as on the right. */
  const pair = (rings: Ring[], sides: number, color: string | ((ring: number, up: number) => string)) => both((k) => s.loft(rings.map((r) => ({ ...r, z: (r.z ?? 0) * k })), sides, typeof color === "string" ? color : (ring, a) => color(ring, Math.sin(a))));

  // ---- the floor, and what the wheels hang on
  s.mat = CARBON;
  const wide = model === "badger" ? 0.92 : model === "wasp" ? 0.66 : 0.82;
  s.bar(-1.7, 1.0, 0.09, 0.14, -wide, wide, INK, { nose: 0.55 });
  for (const w of [P.front, P.rear]) both((k) => {
    const z = k * (w.z - w.w * 0.4), y = w.r, y2 = w === P.front ? 0.4 : 0.44;
    for (const d of near ? [-0.24, 0.24] : [0]) { s.stick([w.x + d, y2 + 0.07, k * 0.16], [w.x + d * 0.3, y + 0.1, z], 0.022, "#3a4160", 4); s.stick([w.x + d, y2 - 0.13, k * 0.16], [w.x + d * 0.3, y - 0.12, z], 0.022, "#3a4160", 4); }
    s.stick([w.x, y, k * 0.1], [w.x, y, z], 0.035, "#4b5378", 5);
  });

  // ---- the body itself
  s.mat = LACQUER;
  if (model === "comet") {
    // Slim, with a long nose and a tail that ends in a point. A stripe runs over it like the tail of a comet.
    const hull: Ring[] = [{ x: -1.95, y: 0.42, w: 0.1, h: 0.12 }, { x: -1.5, y: 0.45, w: 0.2, h: 0.22 }, { x: -0.95, y: 0.46, w: 0.34, h: 0.3 }, { x: -0.35, y: 0.46, w: 0.43, h: 0.31, n: 3 }, { x: 0.35, y: 0.44, w: 0.41, h: 0.27, n: 3 }, { x: 0.95, y: 0.42, w: 0.31, h: 0.2 }, { x: 1.5, y: 0.37, w: 0.21, h: 0.14 }, { x: 2.0, y: 0.3, w: 0.15, h: 0.1 }, { x: 2.32, y: 0.25, w: 0.11, h: 0.05, n: 2 }];
    s.loft(hull, 14, (i, a) => (i >= 7 ? trim : Math.sin(a) > 0.9 && i >= 4 ? WHITE : Math.sin(a) < -0.5 ? DARK : own));
    pair([{ x: -1.5, y: 0.26, w: 0.08, h: 0.1, z: 0.34 }, { x: -0.95, y: 0.34, w: 0.2, h: 0.19, z: 0.5 }, { x: -0.3, y: 0.37, w: 0.25, h: 0.23, z: 0.57, n: 3.4 }, { x: 0.32, y: 0.4, w: 0.23, h: 0.19, z: 0.57, n: 3.4 }, { x: 0.52, y: 0.42, w: 0.2, h: 0.15, z: 0.56, n: 3.4 }], 10, (i, up) => (i === 3 ? trim : up > 0.55 ? own : up < -0.4 ? DARK : deep));
    s.loft([{ x: -1.9, y: 0.5, w: 0.03, h: 0.05 }, { x: -1.35, y: 0.66, w: 0.09, h: 0.14 }, { x: -0.85, y: 0.76, w: 0.16, h: 0.19 }, { x: -0.52, y: 0.8, w: 0.17, h: 0.2 }], 8, (i, a) => (Math.sin(a) > 0.75 ? WHITE : i === 2 ? trim : own), { front: false });
    s.plate([[-1.98, 0.6], [-1.0, 0.78], [-1.15, 1.02], [-1.72, 0.98]], 0, 0.03, own);
  } else if (model === "badger") {
    // Broad and low, with shoulders. White stripes on black over the whole length, like on the head of a badger.
    const stripe = (a: number) => { const d = Math.abs(a - Math.PI / 2); return d < 0.3 ? INK : d < 0.75 ? WHITE : null; };
    s.loft([{ x: -1.95, y: 0.4, w: 0.24, h: 0.18, n: 4 }, { x: -1.4, y: 0.44, w: 0.36, h: 0.27, n: 4 }, { x: -0.6, y: 0.46, w: 0.5, h: 0.32, n: 4 }, { x: 0.35, y: 0.45, w: 0.49, h: 0.29, n: 4 }, { x: 1.0, y: 0.42, w: 0.4, h: 0.24, n: 4 }, { x: 1.7, y: 0.36, w: 0.32, h: 0.18, n: 4 }, { x: 2.12, y: 0.32, w: 0.28, h: 0.13, n: 4 }], 16, (i, a) => (i >= 3 ? stripe(a) : null) ?? (Math.sin(a) < -0.5 ? DARK : own));
    pair([{ x: -1.45, y: 0.32, w: 0.18, h: 0.16, z: 0.46, n: 5 }, { x: -0.85, y: 0.38, w: 0.29, h: 0.25, z: 0.61, n: 5 }, { x: 0.35, y: 0.4, w: 0.31, h: 0.25, z: 0.65, n: 5 }, { x: 0.62, y: 0.42, w: 0.28, h: 0.21, z: 0.64, n: 5 }], 10, (i, up) => (i === 2 ? INK : up > 0.5 ? own : up < -0.4 ? DARK : deep));
    s.loft([{ x: -1.8, y: 0.52, w: 0.18, h: 0.12, n: 4 }, { x: -1.1, y: 0.68, w: 0.26, h: 0.2, n: 4 }, { x: -0.55, y: 0.76, w: 0.27, h: 0.22, n: 4 }], 12, (_, a) => stripe(a) ?? own, { front: false });
    // Two fat pipes that blow the warm air out.
    s.mat = STEEL; both((k) => { s.stick([-0.95, 0.74, k * 0.3], [-1.86, 1.14, k * 0.34], 0.105, "#8d96bb", 8); }); s.mat = LAMP; both((k) => s.stick([-1.85, 1.135, k * 0.34], [-1.885, 1.15, k * 0.34], 0.08, trim, 8)); s.mat = LACQUER;
  } else if (model === "wasp") {
    // Needle nose, a waist, and a striped tail that ends in a sting.
    s.loft([{ x: -2.3, y: 0.5, w: 0.05, h: 0.05, n: 2 }, { x: -1.95, y: 0.5, w: 0.11, h: 0.11, n: 2 }, { x: -1.6, y: 0.51, w: 0.19, h: 0.19, n: 2 }, { x: -1.25, y: 0.52, w: 0.25, h: 0.25, n: 2 }, { x: -0.9, y: 0.53, w: 0.28, h: 0.28, n: 2 }, { x: -0.55, y: 0.53, w: 0.27, h: 0.29, n: 2.2 }], 14, (i) => (i % 2 ? own : INK));
    s.loft([{ x: -0.6, y: 0.5, w: 0.24, h: 0.27, n: 2.2 }, { x: -0.3, y: 0.47, w: 0.34, h: 0.28 }, { x: 0.3, y: 0.44, w: 0.35, h: 0.25 }, { x: 0.9, y: 0.4, w: 0.25, h: 0.17 }, { x: 1.6, y: 0.34, w: 0.14, h: 0.1, n: 2 }, { x: 2.2, y: 0.27, w: 0.075, h: 0.055, n: 2 }, { x: 2.55, y: 0.23, w: 0.02, h: 0.02, n: 2 }], 14, (i, a) => (i >= 5 ? INK : i === 4 ? trim : Math.sin(a) < -0.5 ? DARK : own));
    pair([{ x: -1.0, y: 0.3, w: 0.06, h: 0.08, z: 0.36 }, { x: -0.45, y: 0.38, w: 0.15, h: 0.15, z: 0.46 }, { x: 0.2, y: 0.42, w: 0.15, h: 0.15, z: 0.47 }, { x: 0.42, y: 0.43, w: 0.12, h: 0.12, z: 0.46 }], 10, (i, up) => (i === 2 ? INK : up > 0.3 ? own : deep));
    // Eyes on the nose, and two feelers.
    s.mat = { ...LACQUER, rough: 0.1 }; pair([{ x: 0.98, y: 0.5, w: 0.03, h: 0.03, z: 0.17, n: 2 }, { x: 1.12, y: 0.5, w: 0.085, h: 0.075, z: 0.17, n: 2 }, { x: 1.28, y: 0.46, w: 0.07, h: 0.06, z: 0.15, n: 2 }, { x: 1.38, y: 0.43, w: 0.02, h: 0.02, z: 0.14, n: 2 }], 8, INK); s.mat = LACQUER;
    if (near) both((k) => { s.stick([1.3, 0.46, k * 0.1], [1.7, 0.74, k * 0.24], 0.014, INK, 4); s.loft([{ x: 1.67, y: 0.72, w: 0.02, h: 0.02, z: k * 0.23, n: 2 }, { x: 1.71, y: 0.75, w: 0.04, h: 0.04, z: k * 0.245, n: 2 }, { x: 1.76, y: 0.78, w: 0.015, h: 0.015, z: k * 0.26, n: 2 }], 6, trim); });
  } else {
    // Round everywhere, with a light belly and covers over the front wheels.
    const fur = (up: number) => (up < -0.1 ? CREAM : own);
    s.loft([{ x: -2.1, y: 0.42, w: 0.12, h: 0.1, n: 2 }, { x: -1.7, y: 0.45, w: 0.27, h: 0.22, n: 2.2 }, { x: -1.0, y: 0.47, w: 0.46, h: 0.33, n: 2.2 }, { x: -0.3, y: 0.46, w: 0.52, h: 0.35, n: 2.3 }, { x: 0.4, y: 0.44, w: 0.48, h: 0.32, n: 2.3 }, { x: 1.1, y: 0.41, w: 0.36, h: 0.26, n: 2.2 }, { x: 1.7, y: 0.37, w: 0.27, h: 0.2, n: 2 }, { x: 2.05, y: 0.35, w: 0.2, h: 0.15, n: 2 }, { x: 2.24, y: 0.34, w: 0.08, h: 0.06, n: 2 }], 16, (i, a) => (i === 7 ? INK : i === 6 ? CREAM : fur(Math.sin(a))));
    pair([{ x: -1.35, y: 0.28, w: 0.08, h: 0.1, z: 0.48, n: 2 }, { x: -0.8, y: 0.34, w: 0.2, h: 0.2, z: 0.6, n: 2.2 }, { x: 0.0, y: 0.36, w: 0.24, h: 0.22, z: 0.64, n: 2.2 }, { x: 0.5, y: 0.37, w: 0.17, h: 0.17, z: 0.6, n: 2 }, { x: 0.68, y: 0.37, w: 0.07, h: 0.07, z: 0.57, n: 2 }], 12, (_, up) => fur(up));
    s.loft([{ x: -1.75, y: 0.52, w: 0.08, h: 0.08, n: 2 }, { x: -1.2, y: 0.68, w: 0.2, h: 0.18, n: 2 }, { x: -0.55, y: 0.78, w: 0.24, h: 0.2, n: 2 }], 10, (_, a) => (Math.sin(a) > 0.8 ? light : own), { front: false });
    // Fenders above the front wheels.
    both((k) => { const w = P.front, r = w.r + 0.09, line: [number, number][] = [], n = near ? 7 : 4; for (let i = 0; i <= n; i++) { const a = 0.35 + (i / n) * 2.3; line.push([w.x + Math.cos(a) * r, w.r + Math.sin(a) * r]); } for (let i = n; i >= 0; i--) { const a = 0.35 + (i / n) * 2.3; line.push([w.x + Math.cos(a) * (r - 0.035), w.r + Math.sin(a) * (r - 0.035)]); }
      for (let i = 0; i < n; i++) { const q = [line[i], line[i + 1], line[2 * n - i], line[2 * n + 1 - i]] as [number, number][], z = k * w.z; s.wing(q, [{ z: z - w.w * 0.62 }, { z: z + w.w * 0.62 }], i === n - 1 || i === 0 ? trim : own); } });
    if (near) both((k) => { for (const d of [-0.09, 0.02, 0.13]) s.stick([1.9, 0.38, k * 0.2], [1.86 - d * 0.3, 0.4 + d, k * 0.62], 0.01, WHITE, 3); });
  }

  // ---- what you look at for the whole race: a painted gearbox, and fins below it that the air runs out of
  { const e = P.lamp.x, w = P.rear.z - P.rear.w / 2 - 0.05; s.mat = LACQUER;
    if (model !== "wasp") s.loft([{ x: e + 0.06, y: 0.5, w: w * 0.92, h: 0.17, n: 5 }, { x: e + 0.4, y: 0.52, w: w * 0.86, h: 0.2, n: 5 }, { x: -1.35, y: 0.5, w: w * 0.6, h: 0.22, n: 4 }], 12, (_, a) => (Math.sin(a) > 0.5 ? own : Math.sin(a) < -0.5 ? DARK : deep));
    s.mat = CARBON; s.wing([[e - 0.06, 0.26], [e - 0.06, 0.3], [-1.55, 0.13], [-1.55, 0.09]], [{ z: -w }, { z: w }], INK); s.mat = { ...LACQUER, glow: 0.1 };
    for (const k of near ? [-1, -0.36, 0.36, 1] : [-1, 1]) s.plate([[e - 0.07, 0.08], [-1.5, 0.08], [-1.5, 0.14], [e - 0.07, 0.3]], k * w, 0.035, Math.abs(k) === 1 ? trim : light); }

  // ---- where the driver sits
  s.mat = { ...RUBBER, rough: 0.7 };
  const rim = { x: P.seat.x + 0.06, y: model === "otter" ? 0.79 : model === "badger" ? 0.77 : model === "wasp" ? 0.72 : 0.755, a: 0.46, b: 0.3 }, n = near ? 14 : 8, at = (i: number, k: number): [number, number, number] => { const a = (i / n) * Math.PI * 2; return [rim.x + Math.cos(a) * rim.a * k, rim.y - Math.cos(a) * 0.05 + (Math.sin(a) ** 2) * -0.02, Math.sin(a) * rim.b * k]; };
  s.face(Array.from({ length: n }, (_, i) => at(n - i, 1)), "#0c0f1e"); for (let i = 0; i < n; i++) s.stick(at(i, 1.02), at(i + 1, 1.02), 0.045, i < n * 0.22 || i > n * 0.78 ? INK : trim, 6);
  // The screen in front of the wheel.
  s.mat = { rough: 0.12, metal: 0.3, glow: 0, coat: 1 }; const sx = rim.x + rim.a * 0.9; for (const k of [-1, 0, 1]) s.face([[sx - Math.abs(k) * 0.05, rim.y - 0.03, k * 0.17 + 0.09], [sx - Math.abs(k) * 0.05, rim.y - 0.03, k * 0.17 - 0.09], [sx - 0.13 - Math.abs(k) * 0.06, rim.y + 0.15, k * 0.15 - 0.075], [sx - 0.13 - Math.abs(k) * 0.06, rim.y + 0.15, k * 0.15 + 0.075]], "#272e4c");
  if (near) { s.mat = LACQUER; both((k) => { s.stick([0.42, 0.68, k * 0.3], [0.44, 0.78, k * 0.6], 0.016, DARK, 4); s.bar(0.38, 0.5, 0.74, 0.85, k * 0.68 - 0.09, k * 0.68 + 0.09, own); s.mat = STEEL; s.face(k > 0 ? [[0.375, 0.755, 0.605], [0.375, 0.755, 0.755], [0.375, 0.835, 0.755], [0.375, 0.835, 0.605]] : [[0.375, 0.755, -0.755], [0.375, 0.755, -0.605], [0.375, 0.835, -0.605], [0.375, 0.835, -0.755]], "#cfdcff"); s.mat = LACQUER; }); }

  // ---- wings
  frontWing(s, model, paint, own, trim); rearWing(s, model, own, trim, deep);

  // ---- numbers and sponsors
  if (near) {
    s.mat = { ...LACQUER, coat: 0.4 };
    const nose = { comet: [1.18, 0.6, 0.15, 0.17], badger: [1.42, 0.62, 0.17, 0.2], wasp: [0.72, 0.62, 0.14, 0.18], otter: [1.08, 0.69, 0.17, 0.3] }[model], lean = nose[3];
    s.picture(NUMBER + paint.number, 1, [nose[0], nose[1] + 0.014, 0], [0, 0, -nose[2]], [-nose[2] * 1.1, nose[2] * lean, 0], WHITE, true);
    const pod = { comet: [-0.05, 0.38, 0.825], badger: [-0.25, 0.4, 0.968], wasp: [-0.12, 0.4, 0.625], otter: [-0.1, 0.42, 0.88] }[model], long = model === "wasp" ? 0.2 : 0.34;
    both((k) => s.picture(SPONSOR + ((paint.number + (k > 0 ? 0 : 1)) % 4) * 2, 2, [pod[0], pod[1], k * pod[2]], [k * long, 0, 0], [0, long * 0.42, 0], WHITE));
  }

  // ---- lamps
  s.mat = CARBON; s.bar(P.lamp.x, P.lamp.x + 0.1, P.lamp.y - 0.05, P.lamp.y + 0.05, -P.lamp.wide - 0.04, P.lamp.wide + 0.04, INK); s.bar(P.stop.x - 0.02, P.stop.x + 0.12, P.stop.y - 0.09, P.stop.y + 0.09, -0.14, 0.14, INK);
  s.mat = LAMP; s.bone = BONE.charge; s.bar(-0.012, 0.012, -0.03, 0.03, -P.lamp.wide, P.lamp.wide, "#43f0b0");
  s.bone = BONE.stop; for (const z of [-0.08, 0, 0.08]) s.bar(-0.012, 0.012, -0.06, 0.06, z - 0.03, z + 0.03, "#ff2338");
  s.bone = BONE.body;
}

function frontWing(s: Shaper, model: Model, paint: Paints, own: string, trim: string): void {
  s.mat = LACQUER;
  if (model === "badger") {
    // More of a shovel than a wing.
    s.wing(scaled(1.3, 1.6), [{ z: -0.98, x: 2.12, y: 0.17 }, { z: -0.34, x: 2.2, y: 0.17 }, { z: 0.34, x: 2.2, y: 0.17 }, { z: 0.98, x: 2.12, y: 0.17 }], (i) => (i === 1 ? WHITE : own));
    for (const z of [-0.98, 0.98]) s.plate([[1.84, 0.1], [2.44, 0.1], [2.4, 0.34], [1.86, 0.46]], z, 0.07, INK); s.bar(2.0, 2.2, 0.18, 0.3, -0.2, 0.2, INK); return;
  }
  if (model === "wasp") {
    // Two wings that go up to the outside, each of two thin leaves.
    for (const k of [-1, 1]) for (const [d, y, c] of [[0, 0, own], [-0.2, 0.09, INK]] as const) { const span = [{ z: 0.04, x: 2.16 + d, y: 0.17 + y, k: 1 }, { z: 0.5, x: 2.0 + d, y: 0.2 + y, k: 0.85 }, { z: 0.96, x: 1.94 + d, y: 0.36 + y, k: 0.5 }].map((p) => ({ ...p, z: p.z * k })); s.wing(scaled(1, 0.8), k > 0 ? span : span.reverse(), c); } return;
  }
  const y = 0.16, back = model === "otter" ? 0.12 : 0.24, x = model === "otter" ? 2.1 : 2.16, up = model === "otter" ? 0.05 : 0;
  const span = [-0.97, -0.5, 0, 0.5, 0.97].map((z) => ({ z, x: x - (Math.abs(z) / 0.97) ** 1.4 * back, y: y + Math.abs(z) * up }));
  s.wing(scaled(1.05, 0.9), span, (i) => (i === 0 || i === 3 ? own : WHITE)); for (const half of [span.slice(0, 2), span.slice(3)]) s.wing(scaled(0.7, 1), half.map((p) => ({ ...p, x: p.x - 0.24, y: p.y + 0.09 })), trim);
  const e = x - back; for (const z of [-0.98, 0.98]) s.plate(model === "otter" ? [[e - 0.26, 0.12], [e + 0.16, 0.12], [e + 0.2, 0.24], [e + 0.02, 0.36], [e - 0.24, 0.36]] : [[e - 0.38, 0.1], [e + 0.24, 0.1], [e + 0.2, 0.2], [e - 0.12, 0.38], [e - 0.36, 0.4]], z, 0.04, paint.own);
  s.bar(1.95, 2.2, 0.19, 0.26, -0.06, 0.06, INK);
}

function rearWing(s: Shaper, model: Model, own: string, trim: string, deep: string): void {
  const F = PLANS[model].flap, w = F.wide, near = !s.far; s.mat = LACQUER;
  // Only about 60% as wide as the car, so that the fat tyres stand free. And no two cars look the same from behind.
  if (model === "wasp") {
    // Two wings that go up to the outside, like those of an insect.
    for (const k of [-1, 1]) { const span = [{ z: 0.02, x: F.x + 0.1, y: F.y - 0.12, k: 1 }, { z: 0.38 * k, x: F.x + 0.02, y: F.y + 0.06, k: 0.95 }, { z: 0.8 * k, x: F.x - 0.14, y: F.y + 0.42, k: 0.55 }]; s.wing(scaled(0.95, 0.9), k > 0 ? span : span.reverse(), (i) => (i === (k > 0 ? 1 : 0) ? trim : INK)); s.plate([[F.x - 0.3, F.y + 0.36], [F.x + 0.02, F.y + 0.38], [F.x - 0.1, F.y + 0.56], [F.x - 0.36, F.y + 0.6]], k * 0.8, 0.035, own); s.stick([-1.5, 0.66, k * 0.08], [F.x + 0.08, F.y - 0.1, k * 0.16], 0.03, INK, 5); }
  } else if (model === "otter") {
    // A hoop from one side to the other, round like everything on this car.
    const n = near ? 8 : 5, span = Array.from({ length: n + 1 }, (_, i) => { const a = (i / n) * Math.PI; return { z: -Math.cos(a) * 0.72, x: F.x + 0.12, y: 0.62 + Math.sin(a) * 0.46 }; });
    for (let i = 0; i < n; i++) { const [a, b] = [span[i], span[i + 1]]; s.stick([a.x - 0.2, a.y, a.z], [b.x - 0.2, b.y, b.z], 0.045, trim, 5); const q: V3[] = [[a.x - 0.2, a.y, a.z], [b.x - 0.2, b.y, b.z], [b.x + 0.2, b.y - 0.03, b.z], [a.x + 0.2, a.y - 0.03, a.z]]; s.face(q, own); s.face([...q].reverse(), deep); s.stick([a.x + 0.2, a.y - 0.03, a.z], [b.x + 0.2, b.y - 0.03, b.z], 0.03, own, 4); }
    s.mat = CARBON; s.plate([[-1.62, 0.6], [-1.4, 0.7], [F.x + 0.2, F.y + 0.02], [F.x - 0.04, F.y + 0.02]], 0, 0.06, INK);
  } else {
    const thick = model === "badger" ? 1.7 : 0.9, low = model === "badger";
    s.wing(scaled(low ? 1.15 : 0.9, thick), [-w, -w * 0.5, w * 0.5, w].map((z) => ({ z, x: F.x + 0.1, y: F.y - 0.06 })), (i) => (i === 1 ? deep : own));
    const plate: [number, number][] = low ? [[F.x - 0.34, F.y - 0.2], [F.x + 0.3, F.y - 0.2], [F.x + 0.3, F.y + 0.08], [F.x, F.y + 0.3], [F.x - 0.36, F.y + 0.34]] : [[F.x - 0.3, F.y - 0.22], [F.x + 0.1, F.y - 0.24], [F.x + 0.26, F.y - 0.02], [F.x + 0.08, F.y + 0.24], [F.x - 0.32, F.y + 0.34]];
    for (const k of [-1, 1]) { s.plate(plate, k * (w + 0.02), low ? 0.07 : 0.045, low ? INK : own); if (near && !low) s.bar(F.x - 0.33, F.x - 0.27, F.y - 0.2, F.y + 0.3, k * (w + 0.02) - 0.03, k * (w + 0.02) + 0.03, trim); }
    s.mat = CARBON; if (!low) for (const k of [-1, 1]) s.plate([[-1.74, 0.6], [-1.56, 0.62], [F.x + 0.2, F.y - 0.06], [F.x + 0.02, F.y - 0.06]], k * 0.12, 0.035, INK);
  }
  // The flap: a board with the name of the car, that lies flat when the wing is open.
  s.bone = BONE.flap; s.mat = LACQUER; const L = F.long, wide = w - 0.03;
  s.wing([[-L, 0.03], [-L, 0], [-0.02, -0.02], [0.03, 0], [0.02, 0.035]], [-wide, -wide * 0.72, wide * 0.72, wide].map((z) => ({ z })), (i) => (i === 1 ? own : trim));
  if (near) { s.mat = { ...LACQUER, coat: 0.3, glow: 0.12 }; s.picture(NAME[model], 2, [-L / 2, -0.024, 0], [0, 0, wide * 0.68], [-L * 0.46, 0.004, 0], mix(own, "#ffffff", 0.25)); }
  s.bone = BONE.body;
}

/** One wheel around the middle of its axle. `out` is 1 on the right side and -1 on the left. */
export function wheel(s: Shaper, w: Wheels, out: 1 | -1, model: Model, paint: Paints): void {
  const h = w.w / 2, r = w.r, T = "#1a1d30", side = "#262b45", tyre = RUBBER, cover = model === "wasp" ? INK : model === "otter" ? CREAM : model === "badger" ? WHITE : DARK, spoke = model === "comet" ? WHITE : model === "badger" ? INK : paint.own, k = r * 0.66;
  // From the inside to the outside. On the left side everything is turned around.
  const line: [number, number, string, typeof tyre][] = [[0, -h * 0.5, "#0e1122", CARBON], [k, -h * 0.86, side, tyre], [r * 0.93, -h, T, tyre], [r * 0.985, -h * 0.84, paint.trim, { ...tyre, glow: 0.1 }], [r, -h * 0.7, T, tyre], [r, h * 0.7, paint.trim, { ...tyre, glow: 0.1 }], [r * 0.985, h * 0.84, T, tyre], [r * 0.93, h, side, tyre], [r * 0.84, h * 1.02, paint.trim, { ...tyre, glow: 0.12 }], [r * 0.79, h * 1.02, side, tyre], [k, h * 0.9, spoke, STEEL], [k * 0.9, h * 0.84, cover, { ...LACQUER, metal: 0.4 }], [k * 0.26, h * 0.94, paint.own, LACQUER], [0, h * 1.02, paint.own, LACQUER]];
  // Four light blocks on the tread. That few, so that a fast wheel still seems to turn the right way.
  const swirl = (part: number, at: number) => (line[part][0] === r && line[part + 1]?.[0] === r ? (Math.floor(at * 8 + 0.01) % 2 ? "#363d62" : null) : line[part][3].metal === 0.4 && Math.floor(at * (model === "badger" ? 6 : 10)) % 2 ? spoke : null);
  if (s.far) for (const i of [12, 9, 8, 6, 3, 1]) if (i < line.length - 1) line.splice(i, 1);
  s.lathe(out > 0 ? line : [...line].reverse().map(([a, z], i, all) => { const from = line[line.length - 1 - i - 1] ?? line[0]; void all; return [a, -z, from[2], from[3]] as [number, number, string, typeof tyre]; }), 16, 0, 0, 0, out > 0 ? swirl : (part, at) => swirl(line.length - 2 - part, at));
}
