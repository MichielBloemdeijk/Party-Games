import type { PieceDef, Solid, Use } from "./pieces.ts";

// Everything that only stands on a home planet: what grows there, and what a war leaves behind.

/** What happens on the server when somebody uses one of these. See `Homes.use` in home.ts. */
export type HomeDeed = "rest" | "warm" | "sing" | "splash" | "tickle" | "raise" | "mail" | "read" | "cheer";

const row = (n: number, step: number, r: number, h: number): Solid[] => Array.from({ length: n }, (_, i): Solid => [(i - (n - 1) / 2) * step, 0, r, h]);
const show = (z: number, label: string, ...says: string[]): Use => ({ x: 0, y: 0, z, label, does: "show", says });
const read = (z: number, y = 0.1): Use => ({ x: 0, y, z, label: "Read it out loud", does: "read" });

/** `home` means that you can put it on your planet, `war` that it came out of a war: then you can move it, but not throw it away. */
export const GARDEN = {
  tree: { name: "Tree", home: true, mass: 1, solids: [[0, 0, 0.3, 3]], uses: [show(1.1, "Shake the tree", "An apple. On your head.", "A bird looks at you. It is not impressed.", "Somebody's sock.", "That was the last apple.")] },
  pine: { name: "Pine", home: true, mass: 1, solids: [[0, 0, 0.35, 3]] },
  palm: { name: "Palm", home: true, mass: 1, solids: [[0, 0, 0.25, 3]], uses: [show(1.1, "Shake the palm", "A coconut. That could have been your head.", "The coconut was the best part of it.", "It shakes you back.")] },
  bush: { name: "Bush", home: true, mass: 1, solids: [[0, 0, 0.45, 0.7]] },
  cactus: { name: "Cactus", home: true, mass: 1, solids: [[0, 0, 0.35, 1.7]], uses: [show(1, "Hug the cactus", "That was a mistake.", "Again? Really?", "It likes you. It has its own way to show it.")] },
  flowers: { name: "Flowers", home: true, mass: 1, solids: [], uses: [show(0.35, "Smell the flowers", "Lovely.", "There is a bee in this one.", "The bee says hello.")] },
  mushroom: { name: "Bouncy mushroom", home: true, mass: 1, solids: [] },
  rocks: { name: "Rocks", home: true, mass: 1, solids: [[0, 0, 0.55, 0.7]] },
  fence: { name: "Fence", home: true, mass: 1, solids: row(4, 0.42, 0.14, 0.8) },
  pond: { name: "Pond", home: true, mass: 1, solids: [], uses: [{ x: 0, y: 0, z: 0.3, label: "Jump in", does: "splash", says: ["Everybody is wet now.", "The duck would like you to stop.", "Splash!"] }] },
  campfire: {
    name: "Campfire", home: true, mass: 1, solids: [[0, 0, 0.55, 0.8]],
    uses: [{ x: 0, y: 0, z: 0.35, label: "Sit by the fire", does: "warm" }, { x: 0, y: 0, z: 1.3, label: "Sing along", does: "sing", says: ["You sing. The fire sings along.", "That note does not exist.", "Somewhere a dog starts to howl."] }],
  },
  gardenbench: { name: "Garden bench", home: true, mass: 1, solids: row(3, 0.5, 0.3, 0.9), uses: [{ x: 0, y: 0.1, z: 0.6, label: "Sit down", does: "rest" }] },
  flagpole: { name: "Flagpole", home: true, mass: 1, solids: [[0, 0, 0.14, 6]], uses: [{ x: 0, y: 0, z: 1.2, label: "Raise your own flag", does: "raise" }] },
  mailbox: { name: "Mailbox", home: true, mass: 1, solids: [[0, 0, 0.28, 1.3]], uses: [{ x: 0, y: 0.1, z: 1.1, label: "Open the mailbox", does: "mail" }] },
  hut: { name: "Hut", home: true, mass: 1, solids: [[0, 0, 1.25, 4]], uses: [{ x: 0, y: 1.1, z: 1.1, label: "Ring the doorbell", does: "show", says: ["Nobody opens. Everybody is outside.", "Something falls over inside.", "\"We already have one, thank you.\""] }] },
  lantern: { name: "Lantern", home: true, mass: 1, solids: [[0, 0, 0.12, 1.9]] },
  nose: { name: "The planet's nose", home: true, mass: 1, solids: [[0, 0, 0.75, 1.5]], uses: [{ x: 0, y: 0.5, z: 0.8, label: "Tickle the nose", does: "tickle", says: ["The planet sniffs.", "The planet holds its breath..."] }] },
  sign: { name: "Law", war: true, mass: 1, solids: [[0, 0, 0.14, 1.6]], uses: [read(1.2)] },
  colony: { name: "Planet you took", war: true, mass: 1, solids: [[0, 0, 0.35, 1.7]], uses: [read(1)] },
  cup: { name: "Cup for a war", war: true, mass: 1, solids: [[0, 0, 0.75, 3]], uses: [{ x: 0, y: 0.5, z: 1.2, label: "Show off", does: "cheer" }] },
  rocketcup: { name: "Cup for a last battle", war: true, mass: 1, solids: [[0, 0, 0.7, 3]], uses: [{ x: 0, y: 0.5, z: 1.2, label: "Show off", does: "cheer" }] },
  prize: { name: "Prize", war: true, mass: 1, solids: [[0, 0, 0.35, 1.5]], uses: [read(1.1)] },
} as const satisfies Record<string, PieceDef>;
/** Throw up whoever steps on them, as long as they stand upright. */
export const SPRINGY: readonly string[] = ["mushroom", "trampoline", "castle", "croc"];
