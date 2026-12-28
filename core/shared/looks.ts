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
/** Which look was picked: "splat", or "minigames/rocket" for one minigame. What is not in here looks as it always did. */
export type Picked = Record<string, LookId>;
