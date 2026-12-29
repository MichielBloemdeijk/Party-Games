import * as THREE from "three";
import { holeFrom } from "../course.ts";
import { fieldOf } from "../jackpot.ts";
import { STAGE, type GolfState, type Player } from "../schema.ts";
import type { Content } from "../spec.ts";
import { settle, write, type Thing } from "../things.ts";
import { paint, type View } from "./view.ts";

// For the pictures in the menus (scripts/covers): parts of golf without a match around them, and a stage for every mode and course.

/** A golf ball in the colour of a player, that stands on the ground. */
export function golfBall(color: string, roll = 0): THREE.Object3D {
  const out = new THREE.Group(), b = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), paint(color));
  b.position.y = 1; b.rotation.set(0.25, 0.6, roll); out.add(b); return out;
}

type Spot = [x: number, y: number];
/** `at` and `to` are where the camera is and what it looks at, and `who` is where people stand. All of it is from the cup. */
interface Scene { level: string; hole: string; at: [number, number, number]; to: [number, number, number]; who: Spot[]; things?: Omit<Thing, "by">[]; /** They all roll to the cup. */ rush?: boolean; /** Two people on every ball. */ pairs?: boolean; /** On a field of Jackpot: which of its cups it is about. */ spot?: number }
const AROUND: Spot[] = [[-2.3, 1.6], [2, 2.1], [-0.4, 3.4], [3.6, 0.2], [-3.9, 0.3]], PAIR: Spot[] = [[2.2, 2.9], [-2.1, 2.3], [3.4, 0.4], [-3.6, -0.6]], ROW: Spot[] = [[-3.2, 3], [-1.4, 3.7], [2.9, 1.6], [-2.6, 0.4], [1.9, -1.2]], LOW: Pick<Scene, "at" | "to" | "who"> = { at: [1.2, 4.9, 9.2], to: [0, 1.1, -1.4], who: AROUND }, LEFT = { at: [-2.6, 4.7, 8.9], to: [0.2, 1.1, -1.4] } satisfies Partial<Scene>;
const SCENES: Record<string, Scene> = {
  /** Behind the heroes on the box. */
  cover: { level: "garden", hole: "garden-mill", at: [0.6, 3.6, 8.2], to: [-0.1, 1.5, -1.4], who: [] },
  "rounds/rush": { ...LOW, level: "garden", hole: "garden-pond", rush: true, who: [[-0.7, 1.7], [0.9, 3], [-2.1, 3.3], [2.7, 4], [-3.6, 4.6]] },
  "rounds/sabotage": { ...LOW, level: "castle", hole: "castle-hill", who: [[-1.9, 1.2], [1.7, 1.5], [-0.8, -2.2]], things: [{ kind: "fan", x: -3.9, y: 1.4, turn: 0 }, { kind: "mill", x: 4.4, y: 0.6, turn: 0 }, { kind: "bumper", x: 2.4, y: -2.8, turn: 0 }] },
  "rounds/jackpot": { level: "pirates", hole: "jackpot-pirates", spot: 1, at: [2.2, 6.4, 13], to: [1, 2.1, -0.6], who: [[3.8, 2.4], [1.9, 5.2], [-3.6, 5.6], [6.6, 4.9]] },
  "rounds/oneball": { ...LOW, level: "jungle", hole: "jungle-traps", pairs: true, who: [[-1.5, 2.4], [1.9, 2.9], [3.7, 0.3], [-3.9, 0.2]] },
  "rounds/tour": { ...LOW, level: "jungle", hole: "jungle-drums", rush: true, who: [[-0.9, 1.9], [1.1, 2.6], [-2.4, 3.4], [2.6, 3.8], [0.2, 4.4]] },
  "places/garden": { ...LOW, level: "garden", hole: "garden-mill" },
  "places/fair": { ...LOW, ...LEFT, who: PAIR, level: "fair", hole: "fair-carousel" },
  "places/snow": { ...LOW, who: PAIR, level: "snow", hole: "snow-curling" },
  "places/castle": { ...LOW, ...LEFT, who: [[-2.4, 1.4], [2.4, 2.4], [3.6, 0.2], [-3.8, -0.4]], level: "castle", hole: "castle-gate" },
  "places/pirates": { ...LOW, who: ROW, level: "pirates", hole: "pirate-kraken" },
  "places/jungle": { ...LOW, level: "jungle", hole: "jungle-traps" },
  "places/factory": { ...LOW, ...LEFT, who: ROW, level: "factory", hole: "factory-mixer" },
};
/** Places that are a bit of all these. */
const MIXED: Record<string, string[]> = { "places/everywhere": ["places/fair", "places/snow", "places/pirates", "places/castle"] };
/** Shows this on the page of a match that is going on, until the next one. False when there is no scene of it, and other pictures when it is made of those. */
export function stage(name: string): boolean | string[] {
  if (MIXED[name]) return MIXED[name];
  const scene = SCENES[name], { view, content } = (window as unknown as { golf: { view: View; content(): Content } }).golf; if (!scene) return false;
  const map = content().holes[scene.hole].map, field = fieldOf(map), cup = field?.spots[scene.spot ?? 0] ?? holeFrom(map).cup, add = ([x, y, z]: [number, number, number]): [number, number, number] => [cup.x + x, y, cup.y + z];
  const things = scene.things ? write(settle(map, scene.things.map((t, i) => ({ ...t, x: cup.x + t.x, y: cup.y + t.y, by: `${i}` })))) : "";
  view.eye = { at: add(scene.at), to: add(scene.to) }; view.box = view.free = null; view.wipe(); view.fx.amount = 0; view.event = () => {};
  const first = Object.keys(SCENES).indexOf(name) * 2;
  view.update = (state, all, _me, _pos, _pull, _ready, t, dt) => {
    const players = new Map([...state.players].filter(([, p]) => p.bot).map((one, i, bots) => bots[(first + i) % bots.length]).slice(0, scene.who.length * (scene.pairs ? 2 : 1)).map(([id, p], n, all) => {
      const i = scene.pairs ? n >> 1 : n, two = scene.pairs ? { team: i + 1, part: 1 + (n % 2), color: all[i * 2][1].color, sticky: 0, heavy: 0, magnet: 0, egg: 0, frost: 0 } : {};
      const [ex, , ez] = scene.at, gone = scene.rush ? (performance.now() / 1000 % 0.5) * 7 : 0; let [x, y] = scene.who[i]; const far = Math.hypot(x, y);
      if (gone) { const k = (far + 3.5 - gone) / far; x *= k; y *= k; }
      // They look at the cup, but you also see their faces.
      const aim = Math.atan2(ez * 0.6 - y, ex - x * 1.6);
      return [id, { ...p.toJSON(), ...two, x: cup.x + x, y: cup.y + y, aim, wet: 0, sunk: false, ghost: false, alive: true, inGame: true } as unknown as Player];
    }));
    const fake = { phase: "countdown", stage: STAGE.play, left: 30, clock: state.clock, mode: field ? "jackpot" : scene.pairs ? "oneball" : "rush", open: 0xffff, pot: 125, level: scene.level, course: scene.hole, hole: 0, things, players } as unknown as GolfState;
    Object.getPrototypeOf(view).update.call(view, fake, all, "", (p: Player) => p, null, false, t, dt, false);
  };
  return true;
}
