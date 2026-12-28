import type { PieceDef } from "./pieces.ts";

// What makes a room nice: things without any use for flying. Everybody has them from the start. client/deco.ts draws them.

const d = (name: string, solids: PieceDef["solids"], mass: number, o: Partial<PieceDef> = {}): PieceDef => ({ name, solids, mass, deco: true, ...o });
const use = (z: number, label: string, does: "show" | "toggle", ...says: string[]): PieceDef["uses"] => [{ x: 0, y: 0, z, label, does, says }];
/** Things for on a wall lie on their back here: the wall is the floor, and the top of the thing is forwards. */
export const DECO: Record<string, PieceDef> = {
  // On the wall.
  fairy: d("Fairy lights", [], 1, { wall: true, uses: use(0.15, "Switch the lights", "toggle", "Cosy.", "Dark. Also cosy.") }),
  bunting: d("Bunting", [], 1, { wall: true }),
  neon: d("Neon sign", [], 3, { wall: true, text: true, uses: use(0.15, "Switch the sign", "toggle", "Bzzzt.", "Off. It still hums.") }),
  poster: d("Space poster", [], 1, { wall: true }),
  poster2: d("Sheep poster", [], 1, { wall: true }),
  poster3: d("Holiday poster", [], 1, { wall: true }),
  clock: d("Wall clock", [], 2, { wall: true }),
  shelf: d("Bookshelf", [], 5, { wall: true }),
  torch: d("Torch", [], 2, { wall: true }),
  banner: d("Banner", [], 1, { wall: true }),
  // Hangs from a ceiling.
  lantern: d("Paper lantern", [], 1, { hangs: true }),
  planets: d("Little planets", [], 1, { hangs: true }),
  hanger: d("Hanging plant", [], 2, { hangs: true }),
  // On the floor.
  rug: d("Round rug", [], 2),
  rugstar: d("Star rug", [], 2),
  runner: d("Striped rug", [], 2),
  teddy: d("Teddy bear", [[0, 0, 0.2, 0.6]], 2, { uses: use(0.5, "Hug the bear", "show", "It hugs back. A bit.", "It smells of biscuits.", "It will never tell anybody.") }),
  octo: d("Plush octopus", [[0, 0, 0.22, 0.45]], 2, { uses: use(0.4, "Squeeze", "show", "Squeak.", "SQUEAK.", "Eight hugs at once.") }),
  cushion: d("Cushion", [[0, 0, 0.26, 0.2]], 1),
  monstera: d("Big plant", [[0, 0, 0.2, 0.5]], 6),
  lava: d("Lava lamp", [[0, 0, 0.12, 0.6]], 2, { uses: use(0.5, "Switch the lamp", "toggle", "It needs a minute to get warm.", "The blob goes to sleep.") }),
  kettle: d("Kettle", [[0, 0, 0.24, 0.6]], 6, { uses: use(0.7, "Put the kettle on", "show", "Tea in a minute.", "You forgot the tea.", "It sings. Badly.") }),
  jukebox: d("Jukebox", [[-0.16, 0, 0.3, 1.4], [0.16, 0, 0.3, 1.4]], 30, { uses: use(1, "Play something", "show", "This one is about a sheep.", "This one is about the same sheep.", "Everybody knows this one.") }),
  telescope: d("Telescope", [[0, 0, 0.2, 1.1]], 6, { uses: use(1.1, "Look through it", "show", "You see a very large eye. It is yours.", "Stars. Quite a lot of them.", "Somebody waves back.") }),
  books: d("Pile of books", [[0, 0, 0.18, 0.32]], 3),
};
