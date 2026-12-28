import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { ball, box, cone, gem, ink, part, plate, shape } from "../art.ts";
import type { Skin } from "./skin.ts";
import { MUSIC } from "./toys-music.ts";

// Toy planes over the floor of a child's bedroom, in the evening with the lamp on.

const PI = Math.PI, UP: [number, number, number] = [0, 0, 0], NOSE: [number, number, number] = [PI / 2, 0, 0], SIDE: [number, number, number] = [0, 0, PI / 2];
const wood = ink("#c58a4e"), oak = ink("#8a5a33"), pine = ink("#e2b679"), cream = ink("#f6ead0"), milk = ink("#f6ead0", 0, true), tin = ink("#aeb9c6", 0, true), steel = ink("#7d8996"), brass = ink("#e3b23f"), gold = ink("#e3b23f", 0, true), coal = ink("#33303c"), glass = ink("#7fc4d8", 0, true);
const birch = ink("#dcc39c"), walnut = ink("#75503a"), pane = ink("#3a2f3a", 2), bulb = ink("#c9962f", 2), mint = ink("#7ccdb0"), blush = ink("#e88f8f"), sky = ink("#7fb4ea");
const pink = ink("#ff7fc4", 0, true), plum = ink("#8b45c9", 0, true), snow = ink("#fff2fb", 0, true), blue = ink("#2f74ea"), foam = ink("#dcebff");
const rosewood = ink("#a5472d", 0, true), fur = ink("#a06a3c", 0, true), muzzle = ink("#e6c394", 0, true), pig = ink("#f79ab4", 0, true), snout = ink("#d9718f", 0, true);
const rubber = ink("#c40c02", 2.52, true), knot = ink("#b3200e", 0, true), shine = ink("#fff1dc", 0, true), string = ink("#efe3cc");
const roof = ink("#aea69f", 1), hem = ink("#aea69f", 1, true);
const team = ink("#ffffff", 1), silk = ink("#ffffff", 1, true), shade = ink("#8f8f9d", 1), light = ink("#ffffff", 2);

const group = (...m: THREE.Object3D[]) => { const g = new THREE.Group(); if (m.length) g.add(...m); return g; };
/** Everything twice: left and right. */
const pair = (f: (side: number) => THREE.Object3D[]) => [...f(-1), ...f(1)];
const around = (n: number, f: (a: number, i: number) => THREE.Object3D[]) => Array.from({ length: n }, (_, i) => f((i / n) * PI * 2, i)).flat();
const put = (g: THREE.Object3D, x: number, y: number, z: number, size = 1, turn: [number, number, number] = UP) => { g.position.set(x, y, z); g.scale.setScalar(size); g.rotation.set(...turn); return g; };
/** Turned on a lathe, as [height, radius] from the bottom up. `from` and `wide` make only a slice of it. */
const turned = (line: [number, number][], n = 14, from = 0, wide = PI * 2) => shape(`toy-l${line.join()},${n},${from},${wide}`, () => new THREE.LatheGeometry(line.map(([y, r]) => new THREE.Vector2(Math.max(r, 0.0001), y)), n, from, wide));
const bead = (r: number, n = 8) => shape(`toy-s${r},${n}`, () => new THREE.SphereGeometry(r, n, Math.round(n * 0.7)));
const hoop = (r: number, w: number, n = 14, k = 5) => shape(`toy-h${r},${w},${n},${k}`, () => new THREE.TorusGeometry(r, w, k, n));
const flat = (r: number, r2: number, n = 32) => shape(`toy-f${r},${r2},${n}`, () => new THREE.RingGeometry(r, r2, n).rotateX(-PI / 2));
const block = (x: number, y: number, z: number, soft = 0.04) => shape(`toy-b${x},${y},${z},${soft}`, () => new RoundedBoxGeometry(x, y, z, 1, soft));
/** A wing with round tips: half its span, how deep it is, and how far the tips lie back. */
const wing = (half: number, deep: number, high: number, back = 0) => {
  const r = deep * 0.5, tip = Array.from({ length: 5 }, (_, i): [number, number] => { const a = PI / 2 - (i / 4) * PI; return [half - r * 0.7 + Math.cos(a) * r * 0.7, Math.sin(a) * r * 0.92 - back]; });
  return plate([[0, r], ...tip, [0, -r]], high, high * 0.3);
};
/** A flat star, painted on. */
const star = (r: number) => shape(`toy-star${r}`, () => { const o = new THREE.Shape(); for (let i = 0; i < 10; i++) { const a = (i / 5) * PI, k = i % 2 ? r * 0.45 : r; o[i ? "lineTo" : "moveTo"](Math.sin(a) * k, Math.cos(a) * k); } return new THREE.ShapeGeometry(o).rotateX(-PI / 2).scale(1, 1, -1).translate(0, 0.008, 0); });
/** Wooden blades with a round hub, facing forward. */
const propeller = (r: number, blades: number, turn = 0.5) => group(part(cone(r * 0.2, r * 0.34, 8, r * 0.06), brass, 0, 0, r * 0.08, NOSE),
  ...around(blades, (a) => { const g = group(part(box(r * 0.22, r * 0.8, r * 0.05), pine, 0, r * 0.4, 0, [0, 0.35, 0]), part(box(r * 0.23, r * 0.18, r * 0.055), coal, 0, r * 0.89, 0, [0, 0.35, 0])); g.rotation.set(0, 0, a + turn); return [g]; }));
const wheel = (r: number, w: number) => group(part(cone(r, w, 12, r), coal, 0, 0, 0, SIDE), part(cone(r * 0.55, w * 1.25, 10, r * 0.55), brass, 0, 0, 0, SIDE));
/** The key that winds it up. It stands on y = 0. */
const key = (h: number) => group(part(cone(h * 0.09, h * 0.55, 8, h * 0.09), gold, 0, h * 0.25), part(cone(h * 0.16, h * 0.08, 10, h * 0.13), brass, 0, h * 0.04), part(box(h * 0.2, h * 0.24, h * 0.14), brass, 0, h * 0.56),
  ...pair((s) => [part(hoop(h * 0.23, h * 0.075, 12, 4), gold, s * h * 0.3, h * 0.68, 0)]));
const pilot = (scarf: THREE.Material) => group(part(cone(0.055, 0.09, 8, 0.04), oak, 0, 0.02), part(bead(0.062), muzzle, 0, 0.11), part(shape("toy-cap", () => new THREE.SphereGeometry(0.068, 8, 4, 0, PI * 2, 0, PI * 0.5)), oak, 0, 0.118, -0.006),
  part(box(0.1, 0.028, 0.03), coal, 0, 0.12, 0.05), part(box(0.035, 0.03, 0.17), scarf, 0.035, 0.07, -0.12, [0.15, 0.25, 0]));
const soldier = () => group(part(box(0.06, 0.09, 0.045), coal, 0, 0.045), part(cone(0.042, 0.1, 6, 0.05), team, 0, 0.14), part(gem(0.045), muzzle, 0, 0.225), part(cone(0.038, 0.09, 6, 0.042), coal, 0, 0.29), part(box(0.012, 0.22, 0.012), brass, 0.06, 0.18, 0.02));
const teddy = () => group(part(bead(0.15), fur, 0, 0.13, 0, UP, [1, 1.05, 0.9]), part(bead(0.1, 6), muzzle, 0, 0.12, 0.075, UP, [0.85, 1, 0.7]), part(bead(0.125), fur, 0, 0.35, 0.01), part(bead(0.06, 6), muzzle, 0, 0.32, 0.105), part(gem(0.024), coal, 0, 0.345, 0.16),
  ...pair((s) => [part(bead(0.052, 6), fur, s * 0.1, 0.455, 0), part(gem(0.017), coal, s * 0.045, 0.385, 0.122), part(bead(0.06, 6), fur, s * 0.12, 0.05, 0.14, UP, [0.9, 0.9, 1.5]), part(bead(0.05, 6), fur, s * 0.16, 0.2, 0.05, [0.5, 0, s * 0.6], [0.8, 1.6, 0.8]), part(gem(0.055), team, s * 0.07, 0.235, 0.12, UP, [1.2, 0.9, 0.5])]));

/** Toy planes: a little one of wood, a biplane, a chubby bomber with a key, and a zeppelin with a crew. They point at +z. */
function plane(s: number): THREE.Group {
  const g = group(), add = (...m: THREE.Object3D[]) => g.add(...m);
  if (s === 1) {
    add(part(turned([[-0.47, 0], [-0.46, 0.035], [-0.2, 0.085], [0.12, 0.12], [0.27, 0.12]], 12), ink("#ecc78e", 0, true), 0, 0, 0, NOSE), part(turned([[0.27, 0.125], [0.34, 0.12], [0.39, 0.07], [0.4, 0]], 12), tin, 0, 0, 0, NOSE), part(hoop(0.115, 0.016, 12, 4), silk, 0, 0, 0.06),
      part(wing(0.5, 0.3, 0.05, 0.02), team, 0, -0.015, 0.1), part(wing(0.23, 0.15, 0.035, 0.02), team, 0, 0.03, -0.39), part(plate([[0, 0.13], [0.06, 0.1], [0.075, -0.02], [0, -0.05]], 0.03, 0.006), team, 0, 0.13, -0.42, [0, 0, PI / 2], [1.9, 1, 1]),
      put(pilot(silk), 0, 0.07, -0.02, 1.15), part(box(0.11, 0.06, 0.012), glass, 0, 0.14, 0.09, [-0.5, 0, 0]), put(propeller(0.21, 2, 0.9), 0, 0, 0.42));
    add(...pair((k) => [part(star(0.085), cream, k * 0.32, 0.018, 0.09), part(box(0.018, 0.13, 0.03), steel, k * 0.1, -0.12, 0.15, [0, 0, k * 0.4]), put(wheel(0.06, 0.035), k * 0.13, -0.19, 0.15)]));
  } else if (s === 2) {
    add(part(turned([[-0.76, 0], [-0.75, 0.05], [-0.4, 0.11], [0.05, 0.17], [0.42, 0.18]], 14), milk, 0, 0, 0, NOSE), part(hoop(0.165, 0.028, 14, 4), silk, 0, 0, 0.12), part(hoop(0.115, 0.03, 14, 4), silk, 0, 0, -0.38), part(turned([[0.42, 0.19], [0.54, 0.2], [0.6, 0.13], [0.61, 0]], 14), tin, 0, 0, 0, NOSE),
      ...around(7, (a) => [part(cone(0.045, 0.11, 6, 0.035), steel, Math.sin(a) * 0.2, Math.cos(a) * 0.2, 0.49, [0, 0, -a])]),
      part(wing(0.66, 0.34, 0.05, 0.02), shade, 0, -0.11, -0.02), part(wing(0.78, 0.36, 0.055), team, 0, 0.34, 0.3), part(wing(0.36, 0.22, 0.04, 0.03), team, 0, 0.05, -0.62), part(plate([[0, 0.17], [0.1, 0.12], [0.13, -0.04], [0, -0.08]], 0.04, 0.008), team, 0, 0.2, -0.68, [0, 0, PI / 2], [1.8, 1, 1]),
      put(pilot(silk), 0, 0.12, -0.1, 1.4), put(pilot(silk), 0, 0.09, -0.33, 1.25), put(propeller(0.31, 2, 1.1), 0, 0, 0.66), part(box(0.05, 0.02, 0.36), cream, 0, 0.372, 0.3));
    add(...pair((k) => [part(star(0.12), cream, k * 0.5, 0.372, 0.3), part(star(0.1), cream, k * 0.5, -0.08, -0.08),
      ...[0.24, 0.6].flatMap((x) => [part(box(0.022, 0.44, 0.03), wood, k * x, 0.12, 0.24, [0.42, 0, 0]), part(box(0.022, 0.46, 0.03), wood, k * x, 0.12, 0.06, [0.42, 0, 0])]),
      part(box(0.025, 0.2, 0.04), steel, k * 0.15, -0.22, 0.26, [0, 0, k * 0.4]), put(wheel(0.1, 0.055), k * 0.2, -0.33, 0.26)]));
  } else if (s === 3) {
    add(part(turned([[-0.98, 0], [-0.97, 0.07], [-0.7, 0.17], [-0.25, 0.32], [0.2, 0.37]], 18), silk, 0, 0, 0, NOSE), part(turned([[0.2, 0.37], [0.5, 0.345], [0.72, 0.25]], 18), milk, 0, 0, 0, NOSE), part(turned([[0.72, 0.255], [0.87, 0.2], [0.97, 0.1], [1, 0]], 14), glass, 0, 0, 0, NOSE), part(hoop(0.255, 0.025, 18, 3), gold, 0, 0, 0.72), part(hoop(0.37, 0.026, 18, 3), gold, 0, 0, 0.2), part(hoop(0.19, 0.022, 14, 4), gold, 0, 0, -0.66),
      part(wing(1.02, 0.5, 0.09, 0.05), team, 0, 0.02, 0.18), part(wing(0.52, 0.27, 0.06, 0.02), team, 0, 0.09, -0.82),
      part(turned([[0, 0.14], [0.07, 0.125], [0.13, 0.07], [0.15, 0]], 12), glass, 0, 0.3, 0.42, UP, [0.95, 1, 1.5]), part(cone(0.03, 0.2, 6, 0.03), coal, 0, 0, 1, NOSE, [1, 0.3, 1]), put(key(0.62), 0, 0.29, -0.28, 1, [-0.12, 0.35, 0]));
    add(...pair((k) => [part(star(0.17), cream, k * 0.78, 0.068, 0.14), part(plate([[0, 0.2], [0.13, 0.13], [0.17, -0.06], [0, -0.12]], 0.05, 0.012), team, k * 0.48, 0.22, -0.84, [0, 0, PI / 2], [1.7, 1, 1]), part(box(0.055, 0.05, 0.3), cream, k * 0.48, 0.33, -0.84),
      part(turned([[-0.3, 0], [-0.28, 0.05], [0, 0.13], [0.28, 0.13], [0.34, 0.06], [0.35, 0]], 12), tin, k * 0.52, 0.02, 0.26, NOSE), put(propeller(0.27, 3, k * 0.4), k * 0.52, 0.02, 0.63), part(cone(0.055, 0.03, 10, 0.055), glass, k * 0.35, 0.06, 0.38, SIDE), put(wheel(0.12, 0.08), k * 0.52, -0.24, 0.24), part(box(0.035, 0.18, 0.06), steel, k * 0.52, -0.13, 0.24)]));
  } else {
    const skin: [number, number][] = [[-1.36, 0.04], [-1.05, 0.25], [-0.55, 0.45], [0.05, 0.53], [0.6, 0.5], [1.28, 0.18]];
    for (let i = 0; i < 12; i++) add(part(turned(skin, 2, (i / 12) * PI * 2 + PI / 12, PI / 6), i % 2 ? milk : silk, 0, 0.12, 0, NOSE));
    add(part(turned([[1.27, 0.2], [1.38, 0.13], [1.46, 0]], 12), gold, 0, 0.12, 0, NOSE), part(hoop(0.525, 0.022, 14, 3), gold, 0, 0.12, 0.2), part(hoop(0.395, 0.022, 12, 3), gold, 0, 0.12, -0.7), part(hoop(0.325, 0.022, 12, 3), gold, 0, 0.12, 1),
      part(wing(1.4, 0.44, 0.08, 0.16), team, 0, -0.06, 0.2), part(wing(0.82, 0.36, 0.06, 0.08), team, 0, 0.12, -1.14), part(plate([[0, 0.24], [0.2, 0.12], [0.26, -0.1], [0, -0.16]], 0.06, 0.012), team, 0, 0.42, -1.16, [0, 0, PI / 2], [1.9, 1, 1]), part(plate([[0, 0.24], [0.16, 0.12], [0.2, -0.1], [0, -0.16]], 0.06, 0.012), shade, 0, -0.16, -1.16, [0, 0, -PI / 2], [1.5, 1, 1]),
      part(box(0.34, 0.24, 0.95), wood, 0, -0.5, 0.2), part(box(0.36, 0.05, 1), cream, 0, -0.38, 0.2), part(box(0.3, 0.09, 0.06), glass, 0, -0.47, 0.67),
      put(key(0.72), 0, 0.6, -0.5, 1, [-0.18, 0.4, 0]), part(box(0.34, 0.05, 0.86), wood, 0, 0.64, 0.42), put(teddy(), 0, 0.66, 0.24, 1.25), put(soldier(), -0.1, 0.665, 0.64, 1.1), put(soldier(), 0.1, 0.665, 0.64, 1.1));
    add(...pair((k) => [part(star(0.15), cream, k * 0.62, 0.155, -1.17), part(star(0.13), cream, k * 0.74, -0.012, 0.13),
      ...([[0.92, 0.3, 0.25], [1.26, 0.12, 0.22]] as const).flatMap(([x, z, r], i) => [part(turned([[-0.3, 0], [-0.27, 0.06], [0, 0.12], [0.2, 0.11], [0.26, 0]], 6), tin, k * x, -0.06, z, NOSE), put(propeller(r, 3, k * 0.4 + i), k * x, -0.06, z + 0.27)]),
      ...[-0.05, 0.2, 0.45].map((z) => part(box(0.02, 0.09, 0.12), glass, k * 0.168, -0.48, z)), part(box(0.02, 0.07, 0.86), brass, k * 0.16, 0.7, 0.42)]));
  }
  return g;
}

const horse = (coat: THREE.Material, saddle: THREE.Material) => group(part(cone(0.012, 0.72, 5, 0.012), brass, 0, 0.02), part(bead(0.09), coat, 0, 0, 0, UP, [0.75, 0.8, 1.45]), part(box(0.055, 0.17, 0.07), coat, 0, 0.09, 0.12, [0.5, 0, 0]), part(box(0.055, 0.065, 0.14), coat, 0, 0.17, 0.19, [0.35, 0, 0]), part(box(0.14, 0.03, 0.09), saddle, 0, 0.07, 0),
  ...[[-1, 0.1, -0.5], [1, 0.1, -0.9], [-1, -0.1, 0.5], [1, -0.1, 0.2]].map(([x, z, r]) => part(box(0.025, 0.14, 0.03), coat, x * 0.04, -0.1, z, [r, 0, 0])));
const PIPS: Record<number, [number, number][]> = { 2: [[-1, -1], [1, 1]], 3: [[-1, -1], [0, 0], [1, 1]], 4: [[-1, -1], [1, 1], [1, -1], [-1, 1]], 5: [[-1, -1], [1, 1], [1, -1], [-1, 1], [0, 0]], 6: [[-1, -1], [1, 1], [1, -1], [-1, 1], [-1, 0], [1, 0]] };
const die = (size: number) => {
  const h = size / 2, pip = (r: number) => shape(`toy-pip${r}`, () => new THREE.CircleGeometry(r, 10).rotateX(-PI / 2)), g = group(part(block(size, size, size, size * 0.13), rosewood));
  const face = (n: number, turn: [number, number, number]) => { const f = group(...PIPS[n].flatMap(([x, z]) => [part(pip(size * 0.155), cream, x * size * 0.26, h + size * 0.004, z * size * 0.26), part(pip(size * 0.12), roof, x * size * 0.26, h + size * 0.012, z * size * 0.26)])); f.rotation.set(...turn); g.add(f); };
  face(5, UP); face(3, [PI / 2, 0, 0]); face(4, [-PI / 2, 0, 0]); face(6, [0, 0, PI / 2]); face(2, [0, 0, -PI / 2]);
  return g;
};
const flag = (h: number, w: number) => group(part(cone(0.018, h, 5, 0.018), cream, 0, h / 2), part(box(w, w * 0.62, 0.025), team, w / 2, h - w * 0.33), part(gem(0.04), brass, 0, h));

/** The walls of the room, in GLSL: what you see in direction d. The furniture goes on below the horizon, down to wherever the floor begins. */
const ROOM = `
    float soft(vec2 p, vec2 half_, float blur) { vec2 e = smoothstep(half_ + blur, half_ - blur, abs(p)); return e.x * e.y; }
    vec3 room(vec3 d) {
      // A square room. u goes along a wall from -1 to 1, h is how high it is on that wall.
      float m = max(abs(d.x), abs(d.z)), h = d.y / m; bool ns = abs(d.z) > abs(d.x);
      float u = (ns ? d.x * sign(d.z) : -d.z * sign(d.x)) / m, side = ns ? (d.z > 0. ? 0. : 2.) : (d.x > 0. ? 1. : 3.), top = .95;
      vec3 lamp = normalize(vec3(-1., .34, .5)), moon = normalize(vec3(.42, .5, -1.)); float warm = max(0., dot(d, lamp)), near = exp((warm - 1.) * 3.2), hot = exp((warm - 1.) * 26.), cool = exp((max(0., dot(d, moon)) - 1.) * 5.);
      // Wallpaper: broad stripes with small stars.
      float s = u * 7., paper = smoothstep(.44, .5, abs(fract(s) - .5)) * .5 + step(.5, fract(s * .5)) * .5;
      vec3 wall = mix(vec3(.105, .075, .15), vec3(.13, .095, .175), paper); vec2 g = vec2(u * 7., h * 7. + step(.5, fract(s * .5)) * .5), q = fract(g) - .5; wall += vec3(.09, .07, .06) * smoothstep(.1, .05, abs(q.x) + abs(q.y) + 3. * abs(q.x * q.y));
      vec3 col = h < top ? wall : vec3(.12, .1, .15) * (.8 + .2 * top / h);
      // Corners get less light, and a bright line runs below the ceiling.
      col *= .55 + .45 * smoothstep(1., .8, abs(u)); col = mix(col, col * 1.6, smoothstep(.03, .0, abs(h - top)));
      if (side == 2.) {
        // The window: night, a moon and stars, with curtains.
        vec2 w = vec2(u + .42, h - .5); vec3 night = mix(vec3(.05, .1, .26), vec3(.02, .04, .15), smoothstep(-.3, .3, w.y)); vec2 c = w - vec2(.07, .09);
        float full = smoothstep(.085, .075, length(c)) * smoothstep(.06, .085, length(c - vec2(.045, .03))); night += vec3(1.5, 1.45, 1.2) * full + vec3(.25, .33, .55) * exp(-length(c) * 9.);
        vec2 z = w * 22., i = floor(z); float r = h1(dot(i, vec2(3.1, 17.7))); if (r > .86) night += vec3(.7, .8, 1.) * smoothstep(.16, .02, length(fract(z) - .5)) * r;
        float pane = soft(w, vec2(.24, .3), .008), bars = max(smoothstep(.016, .01, abs(w.x)), smoothstep(.016, .01, abs(w.y + .02)));
        col = mix(col, vec3(.3, .27, .32), soft(w, vec2(.27, .33), .008)); col = mix(col, mix(night, vec3(.26, .24, .3), bars), pane);
        float cloth = smoothstep(.04, .0, abs(abs(w.x) - .31) - .07 - .03 * (.4 - w.y)) * smoothstep(.41, .39, abs(w.y + .02)); col = mix(col, vec3(.2, .09, .19) * (.7 + .5 * sin(w.x * 120.)), cloth);
        // The bed, with a quilt of patches. Below the window stands a chest of toys.
        float bed = soft(vec2(u - .42, h + .22), vec2(.42, .44), .02), board = soft(vec2(u - .84, h + .14), vec2(.05, .6), .015), pillow = smoothstep(.02, -.02, length((vec2(u - .68, h - .24)) * vec2(1., 1.7)) - .13);
        vec2 q8 = vec2(u * 11., h * 11. + .4), e8 = min(fract(q8), 1. - fract(q8)); vec3 patch_ = mix(vec3(.06, .11, .2), mix(vec3(.17, .09, .17), vec3(.07, .16, .17), step(.5, h1(floor(q8.x) + 9. * floor(q8.y)))), step(.45, h1(floor(q8.x) * 5. + floor(q8.y) * 3.)));
        col = mix(col, patch_ * (.72 + .4 * smoothstep(.0, .12, min(e8.x, e8.y))), bed); col = mix(col, vec3(.3, .28, .34), pillow); col = mix(col, vec3(.11, .06, .04), board);
        float chest = soft(vec2(u + .45, h + .36), vec2(.28, .34), .015), toy = smoothstep(.01, -.01, length(vec2(u + .55, h + .0)) - .1); col = mix(col, mix(vec3(.2, .06, .1), vec3(.25, .2, .2), step(.5, fract((u - h) * 9.))), toy); col = mix(col, vec3(.07, .12, .13) * (1. + smoothstep(.02, .0, abs(h + .1) - .01)), chest);
      } else if (side == 1.) {
        // Shelves with books.
        vec2 w = vec2(u + .05, h - .28); float box_ = soft(vec2(w.x, h - .04), vec2(.55, .74), .02); vec2 c = vec2(w.x * 30., (w.y + .5) * 4.); float id = h1(floor(c.x) + floor(c.y) * 37.), tall = .45 + .4 * id, book = step(fract(c.y), tall) * step(.12, fract(c.y)) * smoothstep(.0, .12, fract(c.x)) * step(.16, h1(floor(c.x / 5.) + floor(c.y) * 11.));
        vec3 hue = .5 + .5 * cos(6.283 * (id * 3. + vec3(0., .33, .67))); col = mix(col, vec3(.045, .028, .026), box_); col = mix(col, hue * vec3(.075, .06, .075) + .03, book * box_); col = mix(col, vec3(.14, .08, .05), box_ * smoothstep(.13, .1, abs(fract(c.y) - .02)));
      } else if (side == 0.) {
        // A wardrobe, a string of paper flags, and a pile of blocks.
        float w = soft(vec2(u - .5, h - .13), vec2(.3, .73), .012), line = .74 + .1 * u * u - .06; vec2 f = vec2(fract(u * 9.) - .5, (line - h) * 9.);
        col = mix(col, vec3(.085, .05, .04) * (.8 + .5 * n4(vec2(u * .6, h * .1)).r), w); col = mix(col, vec3(.03, .018, .016), w * smoothstep(.012, .006, abs(u - .5))); col += vec3(.3, .22, .1) * smoothstep(.02, .012, length(vec2(abs(u - .5) - .035, h - .16))) * w;
        float tri = step(0., f.y) * smoothstep(.02, -.02, abs(f.x) - .36 * (1. - f.y / .9)) * step(f.y, .9); vec3 hue = .5 + .5 * cos(6.283 * (floor(u * 9.) * .37 + vec3(0., .33, .67))); col = mix(col, mix(hue, vec3(.6), .4) * .22, tri * (1. - w));
        vec2 b = vec2(u + .45, h); col = mix(col, vec3(.1, .15, .19), soft(b - vec2(-.15, -.3), vec2(.14, .3), .01)); col = mix(col, vec3(.19, .1, .14), soft(b - vec2(.16, -.3), vec2(.14, .3), .01)); col = mix(col, vec3(.2, .16, .1), soft(b - vec2(.0, .14), vec2(.13, .13), .01)); col += .07 * smoothstep(.02, .0, abs(max(abs(b.x), abs(b.y - .14)) - .09)) * step(max(abs(b.x), abs(b.y - .14)), .13);
      }
      // The lamp on a table: a shade that glows, and its warm light on everything.
      col *= .62 + vec3(3.2, 1.9, 1.15) * near + vec3(.25, .4, .8) * cool; col += vec3(.5, .24, .09) * hot * .8 + vec3(.05, .026, .012) * near;
      if (side == 3.) {
        // A dolls' house next to it.
        vec2 b = vec2(u + .35, h + .1); float house = max(soft(b, vec2(.26, .3), .01), step(.3, b.y) * smoothstep(.01, -.01, abs(b.x) + (b.y - .3) * 1.1 - .3)); vec2 e = abs(fract(vec2(b.x * 4., b.y * 4.4) + .5) - .5); col = mix(col, b.y > .3 ? vec3(.2, .09, .11) : vec3(.3, .25, .24), house); col = mix(col, vec3(.55, .36, .16), house * step(b.y, .28) * step(max(e.x, e.y), .2) * step(abs(b.x), .3));
        vec2 w = vec2(u - .5, h - .33); float shade_ = smoothstep(.012, -.012, abs(w.x) - mix(.2, .12, smoothstep(-.12, .14, w.y))) * smoothstep(.135, .125, abs(w.y - .01)), foot = smoothstep(.01, -.01, abs(w.x) - .025 - .06 * smoothstep(-.22, -.3, w.y)) * step(w.y, -.1) * step(-.32, w.y), table = soft(vec2(w.x, h + .3), vec2(.36, .31), .012);
        col = mix(col, vec3(.12, .065, .035) * (1. + 1.6 * smoothstep(-.06, .0, h)) * (1. - .5 * smoothstep(.012, .006, abs(fract(h * 4.) - .5) * .25)), table); col = mix(col, vec3(.3, .2, .12), foot); col = mix(col, vec3(1.5, .92, .46) * (1.1 - 1.6 * abs(w.y + .02)) * (.92 + .08 * cos(w.x * 90.)), shade_);
      }
      return col;
    }`;

/** Toy planes, toys on the floor, and a balloon that swells until it goes bang. */
export const toys: Skin = {
  name: "Toy room",
  ship: plane,
  engines: [[], [[0, 0, -0.45, 0.04]], [[0, 0, -0.74, 0.05]], [[-0.52, 0.02, -0.06, 0.06], [0.52, 0.02, -0.06, 0.06]], [[-0.92, -0.06, 0, 0.06], [0.92, -0.06, 0, 0.06], [-1.26, -0.06, -0.18, 0.05], [1.26, -0.06, -0.18, 0.05]]],
  flame: 0,
  place(kind) {
    if (kind === "sun") {
      // A little house of plain wooden blocks, a colour that no empire has. The roof is painted, and somebody at home has a light on.
      return group(part(block(1.16, 0.1, 1.16), walnut, 0, -0.55), ...[[-1, -1], [1, -1], [1, 1], [-1, 1]].flatMap(([x, z], i) => [part(block(0.48, 0.44, 0.48), i % 2 ? birch : walnut, x * 0.29, -0.28, z * 0.29), part(cone(0.12, 0.03, 12, 0.12), i % 2 ? sky : birch, x * 0.29, -0.28, z * 0.53, NOSE), part(box(0.2, 0.2, 0.03), i % 2 ? blush : mint, x * 0.53, -0.28, z * 0.29, [0, PI / 2, PI / 4])]),
        part(block(1.14, 0.1, 0.8), birch, 0, 0), part(block(0.6, 0.38, 0.6), birch, 0, 0.24), part(shape("toy-door", () => new THREE.CylinderGeometry(0.13, 0.13, 0.62, 12)), pane, 0, 0.2, 0, NOSE), part(cone(0.6, 0.07, 4, 0.57), walnut, 0, 0.45, 0, [0, PI / 4, 0]), part(cone(0.62, 0.4, 4, 0.03), roof, 0, 0.68, 0, [0, PI / 4, 0]), part(bead(0.055, 6), brass, 0, 0.9), part(box(0.11, 0.24, 0.11), walnut, 0.22, 0.74, -0.14), part(box(0.14, 0.04, 0.14), cream, 0.22, 0.86, -0.14),
        ...pair((s) => [part(cone(0.1, 0.2, 10, 0.1), birch, s * 0.45, 0.14), part(cone(0.16, 0.2, 10, 0), roof, s * 0.45, 0.34)]));
    }
    if (kind === "nebula") {
      // A spinning top that leans over.
      const g = group(part(turned([[-0.8, 0], [-0.74, 0.04], [-0.55, 0.07]], 10), tin), part(turned([[-0.55, 0.07], [-0.4, 0.4], [-0.2, 0.74]], 24), plum), part(turned([[-0.2, 0.74], [-0.06, 0.93], [0.04, 0.93], [0.13, 0.72]], 24), pink), part(turned([[0.13, 0.72], [0.24, 0.43]], 24), hem), part(turned([[0.24, 0.43], [0.28, 0.35]], 24), snow), part(turned([[0.28, 0.35], [0.36, 0.1]], 24), plum), part(turned([[0.34, 0.11], [0.68, 0.075]], 10), gold), part(bead(0.17, 10), pink, 0, 0.76),
        ...around(8, (a) => [part(star(0.1), snow, Math.cos(a) * 0.83, 0.09, Math.sin(a) * 0.83, [Math.sin(a) * 0.42, 0, -Math.cos(a) * 0.42])]));
      g.rotation.set(0.42, 0, 0.18);
      return group(g);
    }
    if (kind === "giant") {
      // A carousel: the richest toy in the room.
      const n = 12, g = group(part(cone(0.83, 0.08, 24, 0.83), blue, 0, -0.52), part(flat(0.1, 0.8, 24), foam, 0, -0.475), part(hoop(0.83, 0.022, 24, 4), gold, 0, -0.5, 0, NOSE), part(cone(0.2, 0.7, 12, 0.16), blue, 0, -0.12), part(hoop(0.2, 0.03, 12, 4), gold, 0, -0.38, 0, NOSE));
      for (let i = 0; i < n; i++) { const a = (i / n) * PI * 2, w = PI * 2 / n, m = a + w / 2; g.add(part(turned([[0.27, 0.62], [0.46, 0.36], [0.6, 0.2]], 1, a, w), i % 2 ? foam : blue), part(turned([[0.2, 0.78], [0.27, 0.62]], 1, a, w), roof), part(cone(0.16, 0.05, 3, 0.16), i % 2 ? foam : blue, Math.sin(m) * 0.75, 0.16, Math.cos(m) * 0.75, [PI / 2, 0, -m], [1, 0.4, 0.7]), part(gem(0.05), bulb, Math.sin(a) * 0.79, 0.2, Math.cos(a) * 0.79)); }
      g.add(...around(6, (a, i) => [put(horse(i % 2 ? foam : sky, team), Math.sin(a) * 0.76, i % 2 ? -0.2 : -0.08, Math.cos(a) * 0.76, 1.15, [0, a + PI / 2, 0])]));
      g.add(part(cone(0.2, 0.12, 12, 0.2), gold, 0, 0.64), part(cone(0.26, 0.22, 12, 0), roof, 0, 0.8), part(bead(0.05, 6), gold, 0, 0.93));
      return g;
    }
    return group(put(die(1.08), 0, -0.06, 0), put(flag(0.45, 0.4), 0, 0.47, 0));
  },
  hot() {
    // A balloon on its side, so that you see the knot and the string.
    const curve = new THREE.SplineCurve(([[-0.72, 0.05], [-0.62, 0.2], [-0.42, 0.45], [-0.14, 0.66], [0.16, 0.74], [0.42, 0.66], [0.64, 0.42], [0.76, 0.18], [0.79, 0]] as const).map(([y, r]) => new THREE.Vector2(y, r))), line = curve.getPoints(18).map(({ x, y }): [number, number] => [x, y]);
    // How far the rubber is from the middle, for how steep you look at it from there.
    const polar = line.map(([y, r]) => [Math.atan2(y, r), Math.hypot(y, r)]), reach = (up: number) => { const i = Math.min(polar.length - 1, Math.max(1, polar.findIndex(([a]) => a >= up))), [a, b] = [polar[i - 1], polar[i]]; return a[1] + (b[1] - a[1]) * (up - a[0]) / (b[0] - a[0]); };
    // A gleam: a round spot of light that follows the rubber. Which way it looks and how steep, seen from above, its size, and how far it bends.
    const lean = new THREE.Euler(1.05, 0, 0), back = new THREE.Matrix4().makeRotationFromEuler(lean).invert();
    const gleam = (turn: number, steep: number, wide: number, high: number, bend = 0) => {
      const n = 20, rings = 4, at: number[] = [], v = new THREE.Vector3(), c = new THREE.Vector3(Math.sin(turn) * Math.cos(steep), Math.sin(steep), Math.cos(turn) * Math.cos(steep)), side = new THREE.Vector3(Math.cos(turn), 0, -Math.sin(turn)), up = c.clone().cross(side);
      const spot = (k: number, i: number) => { const f = (i / n) * PI * 2, x = Math.sin(f) * k; v.copy(c).addScaledVector(side, x * wide).addScaledVector(up, Math.cos(f) * k * high - x * x * bend).normalize().applyMatrix4(back); return v.multiplyScalar(reach(Math.asin(v.y)) + 0.014).toArray(); };
      for (let k = 0; k < rings; k++) for (let i = 0; i < n; i++) at.push(...spot(k / rings, i), ...spot((k + 1) / rings, i), ...spot((k + 1) / rings, i + 1), ...(k ? [...spot(k / rings, i), ...spot((k + 1) / rings, i + 1), ...spot(k / rings, i + 1)] : []));
      const m = new THREE.BufferGeometry(); m.setAttribute("position", new THREE.BufferAttribute(new Float32Array(at), 3)); m.computeVertexNormals(); return part(m, shine);
    };
    const g = group(part(turned(line, 32), rubber), part(turned([[-0.86, 0.13], [-0.8, 0.08], [-0.74, 0.05], [-0.68, 0.08]], 12), knot),
      // On three sides, so that one is in sight wherever you stand.
      ...[0.5, 0.5 + PI * 2 / 3, 0.5 + PI * 4 / 3].flatMap((a) => [gleam(a, 0.82, 0.3, 0.13, 0.12), gleam(a + 0.5, 0.52, 0.07, 0.07)]));
    g.rotation.copy(lean); g.position.set(0, 0.06, 0.04);
    return group(g, ...Array.from({ length: 5 }, (_, i) => part(box(0.02, 0.02, 0.07), string, Math.sin(i * 1.5) * 0.05, -0.42 - i * 0.01, -0.68 - i * 0.04, [0, Math.cos(i * 1.5), 0])));
  },
  building(kind) {
    if (kind === "core") {
      // A round track with a little train on it.
      const at = (a: number, r = 0.4) => [Math.sin(a) * r, Math.cos(a) * r] as const, g = group(part(flat(0.32, 0.48), shade, 0, -0.012), part(flat(0.345, 0.365), light, 0, 0.022), part(flat(0.435, 0.455), light, 0, 0.022), ...around(16, (a) => { const [x, z] = at(a); return [part(box(0.19, 0.02, 0.035), pine, x, 0, z, [0, a - PI / 2, 0])]; }));
      const car = (a: number, ...m: THREE.Object3D[]) => { const [x, z] = at(a); return put(group(...m), x, 0.03, z, 1, [0, a + PI / 2, 0]); };
      g.add(car(0, part(box(0.1, 0.05, 0.2), coal, 0, 0.03), part(cone(0.045, 0.13, 8, 0.045), team, 0, 0.09, 0.035, NOSE), part(box(0.1, 0.12, 0.07), team, 0, 0.11, -0.065), part(box(0.12, 0.02, 0.09), cream, 0, 0.175, -0.065), part(cone(0.016, 0.07, 6, 0.028), brass, 0, 0.15, 0.07), part(cone(0.035, 0.05, 6, 0.01), brass, 0, 0.03, 0.12, NOSE)));
      for (let i = 1; i < 4; i++) g.add(car(-i * 0.5, part(box(0.095, 0.07, 0.15), i % 2 ? cream : team, 0, 0.05), part(i % 2 ? gem(0.05) : box(0.06, 0.05, 0.1), i % 2 ? team : pine, 0, 0.1)));
      return g;
    }
    if (kind === "mine") return group(part(bead(0.13, 10), pig, 0, 0, 0, UP, [0.9, 0.9, 1.2]), part(shape("toy-belt", () => new THREE.CylinderGeometry(0.128, 0.128, 0.09, 12)), silk, 0, 0, -0.01, NOSE, [0.98, 1, 0.98]), part(cone(0.05, 0.05, 8, 0.045), snout, 0, 0, 0.165, NOSE), part(cone(0.06, 0.016, 10, 0.06), brass, 0, 0.155, -0.01, [PI / 2, 0, PI / 2]), part(hoop(0.022, 0.008, 6, 3), snout, 0, 0.03, -0.165),
      ...pair((s) => [part(cone(0.04, 0.06, 4, 0), snout, s * 0.065, 0.125, 0.075, [0.3, 0, -s * 0.4]), part(bead(0.013, 5), coal, s * 0.05, 0.045, 0.14), ...[-0.08, 0.08].map((z) => part(cone(0.028, 0.07, 6, 0.032), snout, s * 0.06, -0.12, z))]));
    if (kind === "shield") {
      const g = group(...Array.from({ length: 8 }, (_, i) => part(turned([[0.02, 0.22], [0.09, 0.17], [0.14, 0.09], [0.16, 0]], 2, (i / 8) * PI * 2, PI / 4), i % 2 ? milk : silk)), part(cone(0.012, 0.42, 6, 0.012), oak, 0, -0.02), part(cone(0.014, 0.05, 6, 0), brass, 0, 0.19), part(shape("toy-hook", () => new THREE.TorusGeometry(0.035, 0.012, 5, 8, PI)), oak, 0.035, -0.22, 0, [PI, 0, 0]));
      g.rotation.z = 0.25;
      return group(g);
    }
    if (kind === "fort") return group(part(cone(0.15, 0.05, 12, 0.14), steel, 0, -0.17), part(cone(0.115, 0.28, 12, 0.105), tin, 0, -0.02), part(cone(0.12, 0.045, 12, 0.14), team, 0, 0.13), ...around(6, (a) => [part(box(0.05, 0.05, 0.035), tin, Math.sin(a) * 0.12, 0.175, Math.cos(a) * 0.12, [0, a, 0])]), part(box(0.06, 0.1, 0.02), coal, 0, -0.1, 0.112),
      part(cone(0.03, 0.2, 8, 0.036), coal, 0, 0.2, 0.09, [PI / 2 - 0.25, 0, 0]), part(cone(0.042, 0.03, 8, 0.042), brass, 0, 0.225, 0.18, [PI / 2 - 0.25, 0, 0]), put(flag(0.24, 0.13), 0, 0.13, -0.06));
    // A hoop on a stand, with light in it.
    const g = group(...Array.from({ length: 10 }, (_, i) => part(shape("toy-hoop", () => new THREE.TorusGeometry(0.19, 0.028, 5, 2, PI / 5)), i % 2 ? cream : team, 0, 0, 0, [0, 0, (i / 5) * PI])), part(shape("toy-pool", () => new THREE.CircleGeometry(0.15, 18)), light), part(star(0.09), cream, 0, 0, 0.01, NOSE), part(block(0.2, 0.05, 0.13, 0.015), wood, 0, -0.23));
    g.rotation.x = -0.35;
    return group(g);
  },
  // A button that fell on the floor.
  spot: () => group(part(turned([[-0.12, 0.7], [0.02, 0.85], [0.16, 0.8], [0.18, 0.66], [0.08, 0.58], [0.08, 0]], 14), ink("#8fa9b8", 0, true)), ...around(4, (a) => [part(cone(0.12, 0.02, 6, 0.12), coal, Math.cos(a) * 0.24, 0.09, Math.sin(a) * 0.24)])),
  sky: `${ROOM}
    vec3 sky(vec3 d) {
      float h = d.y / max(abs(d.x), abs(d.z)); if (h > -.45) return room(d);
      // Boards, which go on where the floor of the map ends.
      vec2 f = d.xz / -d.y * 3., b = vec2(f.x / 9., f.y / 1.25); float row = floor(b.y); b.x += h1(row) * 5.; float id = h1(row * 7. + floor(b.x)), gap = smoothstep(.0, .05, min(fract(b.y), 1. - fract(b.y))) * smoothstep(.0, .008, min(fract(b.x), 1. - fract(b.x)));
      return mix(vec3(.075, .036, .021), vec3(.15, .075, .04), .3 + n4(vec2(f.x * .03 + id, f.y * .4)).r * .3 + id * .35) * mix(.4, 1., gap) * .7;
    }`,
  ground: `${ROOM} vec3 ground(vec2 p, vec2 slope, float r) {
      // The floor lies right below the toys, much higher than the plane it is painted on.
      p -= slope * 1.3; float R = length(p) / size, lamp = exp(-length(p / size - vec2(-1.15, .5)) * 1.1), w0 = fwidth(p.y) * 1.5 + .025;
      // The walls stand around the rug, so that a low camera sees the room behind the battle. up: how high above the floor this is, or below 0 on the floor itself.
      vec3 d = normalize(w - cameraPosition); float h = d.y / max(abs(d.x), abs(d.z)); vec2 way = max(abs(d.xz), vec2(.0001)), far = (size * 1.5 - cameraPosition.xz * sign(d.xz)) / way;
      float up = min((cameraPosition.y + .4 + d.y * min(far.x, far.y)) / size, (h + .45) * 1.2), on = clamp(up / (fwidth(up) + .0005) + .5, 0., 1.);
      vec3 col = vec3(0.), wall = vec3(0.); if (on > 0.) wall = mix(room(d), vec3(.12, .085, .09), smoothstep(.052, .046, up)) * (.55 + .45 * smoothstep(.0, .012, abs(up - .049)));
      if (on < 1.) {
        if (R > 1.32) {
          // Boards.
          vec2 q = vec2(p.x / 9., p.y / 1.25); float row = floor(q.y); q.x += h1(row) * 5.; float id = h1(row * 7. + floor(q.x)), gap = smoothstep(0., w0, min(fract(q.y), 1. - fract(q.y)) * 1.25) * smoothstep(0., w0, min(fract(q.x), 1. - fract(q.x)) * 9.);
          float grain = n4(vec2(p.x * .03 + id, p.y * .4)).r; col = mix(vec3(.075, .036, .021), vec3(.15, .075, .04), grain * .6 + id * .35) * mix(.35, 1., gap); col *= (smoothstep(1.3, 1.42, R) * .6 + .4) * (1. - .55 * smoothstep(-.16, .0, up));
        } else {
          // The rug: calm in the middle, with a border at its edge.
          float wool = n4(p * .9).a * .1 + n4(p * .13).g * .22, k = atan(p.y, p.x) / 6.2831853; col = mix(vec3(.036, .027, .062), vec3(.058, .036, .078), smoothstep(.2, 1.1, R)) * (.8 + wool);
          float band = smoothstep(.012, .004, abs(R - 1.1) - .008) + smoothstep(.012, .004, abs(R - 1.27) - .012); float z = abs(fract(k * 44.) - .5) * 2.; col = mix(col, vec3(.075, .034, .07) * (.8 + wool), smoothstep(1.1, 1.11, R)); col = mix(col, vec3(.17, .115, .1) * (.7 + wool), clamp(band, 0., 1.) * .7 + smoothstep(.02, .0, abs(R - 1.15 - .07 * z) - .012) * .55);
        }
        col *= .75 + vec3(2.2, 1.45, .95) * lamp;
        // Far away this plane fades into the sky, which shows a wall there. Take that out again, or the wall shines through the floor.
        float full = smoothstep(3.6, 1.7, length(w.xz) / size) * smoothstep(.015, .17, -d.y); if (full < .99 && h > -.45) col = max(vec3(.01), (col - (1. - full) * room(d)) / max(full, .3));
      }
      return mix(col, wall, on);
    }`,
  middle: `vec4 middle(vec2 p) {
      // A record that plays, with a hole in the middle where everything goes.
      float r = length(p), a = atan(p.y, p.x), w = fwidth(r) + .002; vec3 col;
      float turn = a + t * 1.1;
      // The deck and the plate below the record.
      col = vec3(.2, .11, .06) * (.8 + .4 * n4(p * .5).r); col = mix(col, vec3(.5, .46, .42) * (.5 + .5 * abs(sin(a * 60.))), smoothstep(w, 0., abs(r - .895) - .018));
      float disc = smoothstep(w, 0., r - .87), groove = .5 + .5 * sin(r * 260.), fine = clamp(1. - w * 45., 0., 1.), quiet = smoothstep(.012, .004, abs(fract(r * 6.5) - .5) * .15);
      // Two fans of light that stay where they are, and a third that turns along.
      float fan = pow(abs(cos(a - .7)), 26.) + .6 * pow(abs(cos(a + .75)), 40.), scratch = pow(abs(cos(turn * .5)), 60.);
      vec3 vinyl = vec3(.012, .011, .017) * (1. + groove * fine) + (vec3(.42, .3, .24) * fan + vec3(.08, .09, .16) * scratch) * (.5 + .5 * groove * fine) * (1. - .7 * quiet); col = mix(col, vinyl, disc);
      // The label is pulled into the hole.
      float swirl = a + t * 1.1 + 1.3 / (r + .12), petal = smoothstep(-.12, .12, sin(swirl * 6.)), label = smoothstep(w, 0., r - .4), fall = smoothstep(.17, .4, r);
      col = mix(col, mix(vec3(.62, .52, .4), vec3(.1, .34, .36), petal) * fall * fall, label); col = mix(col, vec3(.7, .6, .45), smoothstep(w, 0., abs(r - .4) - .008)); col = mix(col, vec3(0.), smoothstep(.2, .15, r));
      // The arm with the needle.
      vec2 from = vec2(.8, -.52), to = vec2(.33, .4), b = to - from, c = p - from; float k = clamp(dot(c, b) / dot(b, b), 0., 1.), e = length(c - b * k), head = length((p - to) * vec2(1., .8));
      col *= 1. - .55 * smoothstep(.07, .0, length(c - vec2(-.02, .03) - b * k)) * disc; col = mix(col, vec3(.55, .56, .6), smoothstep(w, 0., e - .014)); col = mix(col, vec3(.5, .4, .2), smoothstep(w, 0., length(c) - .075)); col = mix(col, vec3(.08), smoothstep(w, 0., length(c) - .035)); col = mix(col, vec3(.75, .7, .62), smoothstep(w, 0., head - .045));
      return vec4(col, 1.);
    }`,
  light: { all: [0.36, 0.33, 0.42], key: [1.02, 0.9, 0.74] }, close: { seams: false, windows: false },
  music: MUSIC,
};
