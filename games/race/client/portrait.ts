import * as THREE from "three";
import { defaultContent } from "../library.ts";
import { Player, RaceState } from "../schema.ts";
import { trackOf } from "../track.ts";
import { TRACKS } from "../tracks/index.ts";
import { BONE } from "./cars/build.ts";
import { Cars } from "./cars/index.ts";

/** One car with its driver that stands still for a picture, such as the front of the box. `slide` turns the front wheels, and `cheer` puts the arms up. */
export function portrait(cls: string, color: number, skin: string, { slide = 0, cheer = false } = {}): THREE.Object3D {
  const cars = new Cars(new THREE.Scene()), content = defaultContent(), state = new RaceState(), track = trackOf(TRACKS.harbour), p = new Player();
  Object.assign(p, { cls, color, skin, inGame: true, power: 100, steer: slide, time: cheer ? 1 : 0, path: 0, s: 0, lat: 0 });
  const seen = { id: "x", p, mine: true, x: 0, y: 0, z: 0, aim: 0, vx: 30, vy: 0, speed: 30, pitch: 0, roll: 0, up: 0 };
  const arms = () => Math.abs(cars.get("x")?.bones[BONE.armL].rotation.x ?? 0);
  // They wave, so it waits until they are out of the face.
  for (let i = 0; i < 90 || (cheer && i < 200 && arms() < 0.92); i++) cars.update([seen], state, content, 1 / 60, new THREE.PerspectiveCamera(), track);
  const { root } = cars.get("x")!; root.removeFromParent(); const out = new THREE.Group(); out.add(root);
  // The shadow of a race is drawn from a simpler shape. For one picture there is time for the real one.
  root.traverse((o) => { o.onBeforeShadow = o.onAfterShadow = () => {}; o.frustumCulled = false; }); return out;
}
