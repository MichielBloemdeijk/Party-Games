/** The looks a game can be drawn in, next to the one it was made with. How they are drawn is in core/client/looks/. */
export const LOOK_NAMES = {
  haze: { name: "Haze", about: "Soft clay in thick coloured mist" },
  torch: { name: "Torch", about: "Dark and grainy, with one light" },
  felt: { name: "Handmade", about: "Wool and patches of cloth, close to the lens" },
  grime: { name: "Grime", about: "Dirty walls and a bare bulb, from an old computer" },
  flat: { name: "Flat", about: "Plain colours, no lines, clear shadows" },
  pastel: { name: "Doll's house", about: "Soft, shiny and sweet as sugar" },
  rubber: { name: "Rubber", about: "Shiny bodies on hot concrete" },
  ink: { name: "Ink", about: "Drawn with a fat pen, dark parts in strokes" },
  print: { name: "Comic", about: "Two tones, dots and big drawn bangs" },
  pixel: { name: "Pixel stage", about: "Small squares in a lit world, seen through a lens" },
  line: { name: "Thin line", about: "One thin pen and quiet flat colours" },
} as const;
export type LookId = keyof typeof LOOK_NAMES;
export const isLook = (s: unknown): s is LookId => typeof s === "string" && Object.hasOwn(LOOK_NAMES, s);
/** For a mode that nobody picked looks for yet. */
export const USUAL: LookId[] = ["print", "felt", "ink"];
/** Only explicit picks go in the save. "now" keeps the original drawing even if the default changes. */
export type Picked = Record<string, LookId | "now">;

/** The first preview in each game.json is the default. A game can give each round its own list. */
export function defaultLooks(games: Record<string, { looks?: string[]; rounds?: Record<string, { looks?: string[] }> }>): Record<string, LookId> {
  const defaults: Record<string, LookId> = {};
  for (const [id, game] of Object.entries(games)) {
    if (game.looks) {
      if (isLook(game.looks[0])) defaults[id] = game.looks[0];
    } else for (const [mode, round] of Object.entries(game.rounds ?? {})) {
      const first = round.looks?.[0];
      if (isLook(first)) defaults[`${id}/${mode}`] = first;
    }
  }
  return defaults;
}

/** A copied mode inherits its parent's pick until the host chooses a look for the copy. */
export function lookFor(picked: Picked, defaults: Record<string, LookId>, keys: string[]): LookId | "" {
  for (const key of keys) {
    const saved = picked[key];
    if (saved) return saved === "now" ? "" : saved;
  }
  for (const key of keys) if (defaults[key]) return defaults[key];
  return "";
}
