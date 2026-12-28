import { dirOf } from "./globe.ts";
import type { PlaceDef } from "./places.ts";

// The six places where something is going on. What happens there is in outings.ts, and client/outings.ts draws them.

/** What you can do there. */
export type OutpostDeed = "number" | "ring" | "shelf" | "form" | "sheep" | "statue" | "hat" | "wheel" | "horn" | "carton" | "pay" | "gate" | "list" | "wash" | "wax" | "hoover" | "wood" | "marshmallow" | "story" | "sing" | "find";
export type OutpostUse = { does: OutpostDeed; /** Which one, when there are more. */ n: number };

export const DESK = dirOf(1.12, 0.3), DESK_BELL = dirOf(1.02, -0.05), HATCH = dirOf(1.02, 0.72), RACKS = [dirOf(1.3, 2.6), dirOf(1.05, 1.9), dirOf(1.05, 3.5)];
/** So many statues fit in the museum. */
export const PLINTHS = Array.from({ length: 12 }, (_, i) => dirOf(1.571 - 0.7, (i * Math.PI) / 6)), SHEEP_STATUE = dirOf(1.571, 0);
export const CAB = dirOf(1.2, 0), CARGO = [dirOf(1.45, Math.PI), dirOf(1.15, Math.PI)], WHEEL = dirOf(1.13, 0.75), HORN = dirOf(1.13, -0.75), CARTONS = [dirOf(0.62, 2.5), dirOf(0.55, 3.1), dirOf(0.66, 3.75)];
export const BOOTH = dirOf(1.3, 0), BOOM = dirOf(0.7, Math.PI / 2), LEVER = dirOf(0.98, 1.2), TOLL_SIGN = dirOf(1.08, -0.75);
/** The boom sticks out from the gate to the right, over this part of space. */
export const GATE = [10, 26] as const;
export const ARCH = dirOf(1.571, 0), START = dirOf(1.16, 0.2), WAX = dirOf(0.95, 0.9), HOOVER = dirOf(1.08, -0.95);
export const FIRE = dirOf(1.571, 0), LOGS = [0.4, 2, 3.6, 5.2].map((a) => dirOf(1.24, a));

const talk = (...says: string[]) => says;
export const OUTPOSTS: PlaceDef[] = [
  {
    name: "lost property", hello: "Lost property. Everything that ever fell off a ship is here.", x: -118, y: 30, r: 9, ground: "#8fa6b8", seed: 31, look: DESK,
    solids: [{ at: DESK, r: 1.05, h: 1.1 }, { at: HATCH, r: 0.75, h: 9 }, { at: DESK_BELL, r: 0.35, h: 1 }, ...RACKS.map((at) => ({ at, r: 1.15, h: 9 }))],
    uses: [
      { at: DESK, up: 1, label: "Take a number", does: "number", says: [] },
      { at: DESK_BELL, up: 0.9, label: "Ring the bell", does: "ring", says: [] },
      { at: HATCH, up: 1.3, label: "Ask for your room", does: "form", says: [] },
      ...RACKS.map((at, n) => ({ at, up: 1.2, label: "Look on the shelf", does: "shelf" as const, n, says: [] })),
      { at: dirOf(-0.5, 0.9), up: 0.3, label: "Pick that up", does: "find", n: 0, says: [] },
    ],
  },
  {
    name: "the museum", hello: "The museum of laws. Everybody who ever wrote one stands here, for ever.", x: 112, y: 22, r: 12, ground: "#cfc7b4", seed: 34, look: SHEEP_STATUE,
    solids: [{ at: SHEEP_STATUE, r: 0.95, h: 9 }, ...PLINTHS.map((at) => ({ at, r: 0.62, h: 9 }))],
    uses: [
      { at: SHEEP_STATUE, up: 1, label: "Read the sign", does: "sheep", says: talk("The first sheep in space. It did not want to go.", "\"Baa.\" These were its last words. And its first.", "Please do not feed the statue.") },
      ...PLINTHS.flatMap((at, n) => [{ at, up: 0.55, label: "Read the sign", does: "statue" as const, n, says: [] }, { at, up: 2, label: "Put something on its head", does: "hat" as const, n, says: [] }]),
      { at: dirOf(-0.7, 2.2), up: 0.3, label: "Pick that up", does: "find", n: 1, says: [] },
    ],
  },
  {
    name: "the moving van", hello: "The moving van. Somebody moves house, and nobody knows who. Take the wheel!", x: -40, y: 50, r: 8, ground: "#7d8597", seed: 37, look: CAB,
    solids: [{ at: CAB, r: 1.25, h: 2.4 }, ...CARGO.map((at) => ({ at, r: 1.35, h: 9 })), ...CARTONS.map((at) => ({ at, r: 0.6, h: 1 }))],
    uses: [
      { at: WHEEL, up: 1.1, label: "Turn the wheel", does: "wheel", says: talk("LEFT! No, the other left!", "It turns around. Somebody forgot the key.", "Back again. The neighbours are watching.", "Beep. Beep. Beep. This vehicle is reversing.") },
      { at: HORN, up: 1.1, label: "Honk", does: "horn", says: talk("HOOOONK.", "Space is empty, but you never know.", "HONK HONK. It was a rock.") },
      { at: CARTONS[0], up: 0.6, label: "Open the box", does: "carton", n: 0, says: talk("It is full of smaller boxes.", "The smaller boxes are full of even smaller boxes.") },
      { at: CARTONS[1], up: 0.6, label: "Open the box", does: "find", n: 2, says: [] },
      { at: CARTONS[2], up: 0.6, label: "Open the box", does: "carton", n: 1, says: talk("Bubble wrap! Nobody works for the next hour.") },
    ],
  },
  {
    name: "the toll gate", hello: "The toll gate. You can also just fly around it.", x: 0, y: 128, r: 7, ground: "#b7a18c", seed: 41, look: LEVER,
    solids: [{ at: BOOTH, r: 1, h: 9 }, { at: BOOM, r: 0.45, h: 1.6 }, { at: LEVER, r: 0.4, h: 1.2 }, { at: TOLL_SIGN, r: 0.4, h: 9 }],
    uses: [
      { at: BOOTH, up: 1.2, label: "Pay the toll", does: "pay", says: [] },
      { at: LEVER, up: 0.9, label: "Pull the lever", does: "gate", says: [] },
      { at: TOLL_SIGN, up: 1.4, label: "Read the list", does: "list", says: [] },
      { at: dirOf(-0.6, 4), up: 0.3, label: "Pick that up", does: "find", n: 3, says: [] },
    ],
  },
  {
    name: "the car wash", hello: "The car wash. Leave your ship where it is, and press start.", x: 70, y: 34, r: 8, ground: "#7cc0d8", seed: 43, look: START,
    solids: [{ at: START, r: 0.4, h: 1.3 }, { at: WAX, r: 0.5, h: 1.4 }, { at: HOOVER, r: 0.5, h: 1.4 }, ...[-1, 1].map((s) => ({ at: dirOf(1.571 - 0.31, (s * Math.PI) / 2), r: 0.5, h: 9 }))],
    uses: [
      { at: START, up: 1, label: "Start the wash", does: "wash", says: [] },
      { at: WAX, up: 1, label: "Hot wax", does: "wax", says: talk("Hot wax! Everything slides now.", "More wax. This was never a good idea.") },
      { at: HOOVER, up: 1, label: "Put a coin in the hoover", does: "hoover", says: talk("It swallows the coin. And a sock.", "It swallows a sheep. You did not see that.", "It coughs up a sock. It is not the same sock.") },
      { at: dirOf(-0.4, 5.2), up: 0.3, label: "Pick that up", does: "find", n: 4, says: [] },
    ],
  },
  {
    name: "the campfire", hello: "A campfire. In space this can't burn. Don't tell it.", x: 8, y: 205, r: 8, ground: "#5d6b4a", seed: 47, look: FIRE,
    solids: [{ at: FIRE, r: 0.8, h: 1.5, hot: true }, ...LOGS.map((at) => ({ at, r: 0.6, h: 0.34 }))],
    uses: [
      { at: FIRE, up: 0.2, label: "Throw a plank on it", does: "wood", says: talk("WHOOSH. That was a bit much.", "There goes the bench.", "WHOOSH. Who still has eyebrows?") },
      { at: FIRE, up: 1.5, label: "Roast a marshmallow", does: "marshmallow", says: [] },
      { at: LOGS[0], up: 0.4, label: "Tell a story", does: "story", says: [] },
      { at: LOGS[2], up: 0.4, label: "Tell a story", does: "story", says: [] },
      { at: LOGS[1], up: 0.4, label: "Sing along", does: "sing", says: [] },
      { at: LOGS[3], up: 0.4, label: "Look under the log", does: "find", n: 5, says: [] },
    ],
  },
];

/** The way of the van: round and round between the other places. It never comes too close to any of them. */
const WAY: [number, number][] = [[-40, 50], [-40, 80], [-41, 110], [-41, 138], [-6, 164], [30, 154], [46, 126], [44, 95], [39, 70], [32, 50], [24, 30], [0, 30], [-26, 33]];
const ROUTE: [x: number, y: number, at: number][] = [];
{
  // A smooth line through all of them, in small steps.
  const n = WAY.length, on = (i: number, k: 0 | 1) => WAY[(i + n) % n][k];
  let far = 0;
  for (let i = 0; i < n; i++) for (let j = 0; j < 12; j++) {
    const t = j / 12, p = ([0, 1] as const).map((k) => 0.5 * (2 * on(i, k) + (on(i + 1, k) - on(i - 1, k)) * t + (2 * on(i - 1, k) - 5 * on(i, k) + 4 * on(i + 1, k) - on(i + 2, k)) * t * t + (3 * on(i, k) - on(i - 1, k) - 3 * on(i + 1, k) + on(i + 2, k)) * t ** 3)), last = ROUTE[ROUTE.length - 1];
    if (last) far += Math.hypot(p[0] - last[0], p[1] - last[1]);
    ROUTE.push([p[0], p[1], far]);
  }
}
/** How long one round of the van is, in metres. */
export const ROUND = ROUTE[ROUTE.length - 1][2] + Math.hypot(ROUTE[0][0] - ROUTE[ROUTE.length - 1][0], ROUTE[0][1] - ROUTE[ROUTE.length - 1][1]);
/** Where the van is after so many metres. */
export function vanAt(s: number): [number, number] {
  const far = ((s % ROUND) + ROUND) % ROUND, i = ROUTE.findIndex(([, , at], j) => (ROUTE[j + 1]?.[2] ?? ROUND) >= far && at <= far), a = ROUTE[i], b = ROUTE[(i + 1) % ROUTE.length], long = (ROUTE[i + 1]?.[2] ?? ROUND) - a[2], k = long ? (far - a[2]) / long : 0;
  return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
}
