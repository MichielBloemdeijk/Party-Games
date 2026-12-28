/**
 * Prizes that somebody can keep, as models that every game may use: `toys("prizes").make("snail", color)` from toys.ts.
 * They are made by art/models/prizes.py, and take the colour of their owner. The file is only downloaded once a game asks for it.
 *
 * A statue stands on y = 0 and looks at +z. It fits in a circle of about 0.4 and is at most about 1 high, so it goes on top of "base", at `BASE`.
 * The big cups are for whoever won, and go on "cupbase", at `CUPBASE`.
 */
export const STATUES = {
  snake: "🐍", grave: "🪦", second: "🥈", burglar: "🥷", door: "🚪", scales: "⚖️", fallen: "🕳️", showoff: "🏆", coaster: "🎢", throne: "🚽", snail: "🐌",
  giver: "🎅", dragon: "🐉", stall: "🛒", fly: "🪰", dove: "🕊️", average: "🧍", best: "🎖️", watcher: "🪑",
} as const satisfies Record<string, string>;
export type Statue = keyof typeof STATUES;
export const CUPS = ["cup", "rocketcup"] as const;
export const BASE = 0.76, CUPBASE = 0.58;

/** The statue for the picture of a prize. A picture that nobody made a statue for gets the gold medal. */
export function statueOf(icon: string): Statue { return (Object.keys(STATUES) as Statue[]).find((k) => STATUES[k] === icon) ?? "best"; }
