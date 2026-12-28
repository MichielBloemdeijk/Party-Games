import * as THREE from "three";
import { ENGINES, ball, box, cone, ink, part } from "../art.ts";
import { SPACE } from "../music.ts";
import type { Skin } from "./skin.ts";

const plain = ink("#b08a5a"), team = ink("#ffffff", 1), fire = ink("#ff7a2e", 3);
const group = (...m: THREE.Mesh[]) => { const g = new THREE.Group(); g.add(...m); return g; };
const LONG = [0, 1, 1.6, 2.1, 3];

/** Sky pirates */
export const pirates: Skin = {
  name: "Sky pirates",
  ship: (s) => group(part(box(0.3 * LONG[s], 0.2, LONG[s]), plain), part(box(0.2, 0.2 * s, 0.3), team, 0, 0.15 * s, 0)),
  engines: ENGINES, flame: 0.4,
  place: (k) => group(part(cone(0.8, 0.7, 9, k === "dwarf" ? 0.3 : 0.6), plain), part(box(0.2, 0.3, 0.2), team, 0, 0.5, 0)),
  hot: () => group(part(cone(0.9, 1.2, 10, 0.3), plain), part(ball(0.32, 1), fire, 0, 0.6, 0)),
  building: (k) => group(part(k === "core" ? new THREE.TorusGeometry(0.4, 0.05, 6, 24).rotateX(Math.PI / 2) : box(0.16, 0.2, 0.16), team)),
  spot: () => group(part(ball(0.8, 0), plain)),
  sky: "vec3 sky(vec3 d) { return mix(vec3(.3, .16, .12), vec3(.05, .08, .2), smoothstep(-.1, .7, d.y)); }",
  ground: "vec3 ground(vec2 p, vec2 slope, float r) { return vec3(.05, .09, .14) * (.6 + n4(p * .1).r); }",
  middle: "vec4 middle(vec2 p) { return vec4(vec3(.02), 1.); }",
  light: { all: [0.3, 0.32, 0.4], key: [1, 0.95, 0.85] }, close: { seams: true, windows: false },
  music: SPACE,
};
