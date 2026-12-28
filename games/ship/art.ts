/** All stickers, by number. Saved ships and albums use these numbers, so only add at the end. client/art.ts draws them. */
export const ART = [
  "", "Googly eyes", "Moustache", "Sheep", "Banana", "Flames", "Star", "Heart", "Arrow", "Splash", "Oops", "This side up", "Not my fault",
  // From here on they come out of bags.
  "Last place", "Plaster", "Ghost", "Mushroom", "Lightning", "Crown", "Flying saucer", "Fish", "Cactus", "Pizza", "Eye", "Rainbow", "Bomb", "Flower", "Footprint", "Snail", "Cheese",
  "Do not lick", "It was like this", "No refunds", "Beware of the sheep", "Exit, maybe", "Out of order", "Very important", "Made of planks", "Wet paint", "Please knock", "Best seat", "Push harder", "Lost and found",
  // These lie around on the small places, one on each. They never come out of a bag.
  "Lost sock", "Marble nose", "Fragile", "Went around it", "Washed here", "Marshmallow",
  // And these come out of bags again.
  "Rubber duck", "Robot", "Octopus", "Shark fin", "Moon", "Ringed planet", "Umbrella", "Sunglasses", "Big mouth", "Ice cream", "Dents", "Spider", "Target", "Dice", "Keyhole", "Extra window", "Extra door", "Bone", "Pancakes", "Tooth",
  "My other ship is a sheep", "Student driver", "Do not press", "Thin floor", "Best before yesterday", "Not a door", "You are here", "Sold", "Under repair", "Speed limit",
] as const;
export const START_ART = Array.from({ length: 12 }, (_, i) => i + 1);
/** In the order of outposts.ts. */
export const FOUND_ART = ["Lost sock", "Marble nose", "Fragile", "Went around it", "Washed here", "Marshmallow"].map((name) => (ART as readonly string[]).indexOf(name));
export const BAG_ART = ART.map((_, i) => i).slice(START_ART.length + 1).filter((i) => !FOUND_ART.includes(i));
/** Photos and copies are made in the game. Their number says how to draw them, so they never have to be sent. */
export const COPY = 1000;
export const COLORS = 12, FACES = 2, PRINTS = 100;
/** A photo of somebody in this colour, with one of the faces. */
export const photoOf = (color: number, face: number): number => COPY + (color % COLORS) * FACES + (face % FACES);
/** What comes out of a photocopier when somebody in this colour sits on it. */
export const printOf = (color: number): number => COPY + PRINTS + (color % COLORS);
export const MADE: readonly number[] = [...Array.from({ length: COLORS * FACES }, (_, i) => COPY + i), ...Array.from({ length: COLORS }, (_, i) => printOf(i))];
export const artName = (art: number): string => ART[art] ?? (art >= COPY + PRINTS ? "Copy of a behind" : "Photo");
