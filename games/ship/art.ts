/** All stickers, by number. Saved ships and albums use these numbers, so only add at the end. client/art.ts draws them. */
export const LETTERS = [..."ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!?&"];
export const ART: readonly string[] = [
  "", "Googly eyes", "Moustache", "Sheep", "Banana", "Flames", "Star", "Heart", "Arrow", "Splash", "Oops", "This side up", "Not my fault",
  // From here on they come out of bags.
  "Last place", "Plaster", "Ghost", "Mushroom", "Lightning", "Crown", "Flying saucer", "Fish", "Cactus", "Pizza", "Eye", "Rainbow", "Bomb", "Flower", "Footprint", "Snail", "Cheese",
  "Do not lick", "It was like this", "No refunds", "Beware of the sheep", "Exit, maybe", "Out of order", "Very important", "Made of planks", "Wet paint", "Please knock", "Best seat", "Push harder", "Lost and found",
  // These lie around on the small places, one on each. They never come out of a bag.
  "Lost sock", "Marble nose", "Fragile", "Went around it", "Washed here", "Marshmallow",
  // And these come out of bags again.
  "Rubber duck", "Robot", "Octopus", "Shark fin", "Moon", "Ringed planet", "Umbrella", "Sunglasses", "Big mouth", "Ice cream", "Dents", "Spider", "Target", "Dice", "Keyhole", "Extra window", "Extra door", "Bone", "Pancakes", "Tooth",
  "My other ship is a sheep", "Student driver", "Do not press", "Thin floor", "Best before yesterday", "Not a door", "You are here", "Sold", "Under repair", "Speed limit",
  // The big sticker book. Everybody has some of these from the start, see FREE_ART.
  "Toy rocket", "Comet", "Happy sun", "Satellite", "Little alien", "Space helmet", "Spiral galaxy", "Blue planet", "Black hole", "Moon buggy",
  "Doughnut", "Hamburger", "Avocado", "Strawberry", "Fried egg", "Cupcake", "Watermelon", "Ice lolly", "Toast", "Cherries", "Mug of cocoa", "Sushi",
  "Ginger cat", "Good dog", "Frog", "Penguin", "Bumblebee", "Fox", "Panda", "Whale", "Owl", "Pig", "Bunny", "Ladybird", "Turtle",
  "Big smile", "In love", "Wink", "Fast asleep", "Very angry", "Big cry", "Shocked", "Cheeky", "Cool cat glasses", "Party face",
  "Danger", "High voltage", "Slippery sheep", "Radioactive", "No entry", "No bananas", "Airlock", "Hot stuff", "This way to space", "Loading zone",
  "Gold medal", "Silver medal", "Bronze medal", "Winged star", "Crossed swords", "Shield", "Laurels", "Admiral stripes", "Peace dove", "Little fleet",
  "Sewing button", "Cloth patch", "Zip", "Red bow", "Strip of tape", "Paper crane", "Stitches", "Cloud", "Tartan heart",
  ...LETTERS.map((l) => `Letter ${l}`),
];
export const START_ART = Array.from({ length: 12 }, (_, i) => i + 1);
/** In the order of outposts.ts. */
export const FOUND_ART = ["Lost sock", "Marble nose", "Fragile", "Went around it", "Washed here", "Marshmallow"].map((name) => ART.indexOf(name));
/** Everybody has these from the start, also in an old save: all letters, and the first page of every set. */
export const FREE_ART = ["Toy rocket", "Comet", "Happy sun", "Satellite", "Little alien", "Doughnut", "Hamburger", "Avocado", "Strawberry", "Fried egg", "Ginger cat", "Good dog", "Frog", "Penguin", "Bumblebee", "Big smile", "In love", "Wink", "Fast asleep", "Very angry", "Danger", "High voltage", "Slippery sheep", "Radioactive", "No entry", "Gold medal", "Silver medal", "Bronze medal", "Winged star", "Crossed swords", "Sewing button", "Cloth patch", "Zip", "Red bow", "Strip of tape", ...LETTERS.map((l) => `Letter ${l}`)].map((name) => ART.indexOf(name));
export const BAG_ART = ART.map((_, i) => i).slice(START_ART.length + 1).filter((i) => !FOUND_ART.includes(i) && !FREE_ART.includes(i));
/** Photos and copies are made in the game. Their number says how to draw them, so they never have to be sent. */
export const COPY = 1000;
export const COLORS = 12, FACES = 2, PRINTS = 100;
/** A photo of somebody in this colour, with one of the faces. */
export const photoOf = (color: number, face: number): number => COPY + (color % COLORS) * FACES + (face % FACES);
/** What comes out of a photocopier when somebody in this colour sits on it. */
export const printOf = (color: number): number => COPY + PRINTS + (color % COLORS);
export const MADE: readonly number[] = [...Array.from({ length: COLORS * FACES }, (_, i) => COPY + i), ...Array.from({ length: COLORS }, (_, i) => printOf(i))];
export const artName = (art: number): string => ART[art] ?? (art >= COPY + PRINTS ? "Copy of a behind" : "Photo");
/** The pages of the sticker book. What is made in the game itself comes on a page of its own. */
export const SETS: readonly { name: string; arts: number[] }[] = ([
  ["Space", ["Star", "Flying saucer", "Moon", "Ringed planet", "Toy rocket", "Comet", "Happy sun", "Satellite", "Little alien", "Space helmet", "Spiral galaxy", "Blue planet", "Black hole", "Moon buggy"]],
  ["Food", ["Banana", "Pizza", "Cheese", "Mushroom", "Ice cream", "Pancakes", "Marshmallow", "Doughnut", "Hamburger", "Avocado", "Strawberry", "Fried egg", "Cupcake", "Watermelon", "Ice lolly", "Toast", "Cherries", "Mug of cocoa", "Sushi"]],
  ["Animals", ["Sheep", "Ghost", "Fish", "Snail", "Rubber duck", "Octopus", "Shark fin", "Spider", "Ginger cat", "Good dog", "Frog", "Penguin", "Bumblebee", "Fox", "Panda", "Whale", "Owl", "Pig", "Bunny", "Ladybird", "Turtle"]],
  ["Faces", ["Googly eyes", "Moustache", "Eye", "Sunglasses", "Big mouth", "Tooth", "Robot", "Marble nose", "Big smile", "In love", "Wink", "Fast asleep", "Very angry", "Big cry", "Shocked", "Cheeky", "Cool cat glasses", "Party face"]],
  ["Signs", ["This side up", "Oops", "Not my fault", "Arrow", "Do not lick", "It was like this", "No refunds", "Beware of the sheep", "Exit, maybe", "Out of order", "Very important", "Made of planks", "Wet paint", "Please knock", "Best seat", "Push harder", "Lost and found", "Fragile", "Washed here", "My other ship is a sheep", "Student driver", "Do not press", "Thin floor", "Best before yesterday", "Not a door", "You are here", "Sold", "Under repair", "Speed limit", "Danger", "High voltage", "Slippery sheep", "Radioactive", "No entry", "No bananas", "Airlock", "Hot stuff", "This way to space", "Loading zone"]],
  ["Medals", ["Last place", "Crown", "Went around it", "Gold medal", "Silver medal", "Bronze medal", "Winged star", "Crossed swords", "Shield", "Laurels", "Admiral stripes", "Peace dove", "Little fleet"]],
  ["Craft", ["Heart", "Splash", "Plaster", "Flames", "Lightning", "Rainbow", "Bomb", "Flower", "Footprint", "Umbrella", "Dents", "Target", "Dice", "Keyhole", "Extra window", "Extra door", "Bone", "Cactus", "Lost sock", "Sewing button", "Cloth patch", "Zip", "Red bow", "Strip of tape", "Paper crane", "Stitches", "Cloud", "Tartan heart"]],
  ["Letters", LETTERS.map((l) => `Letter ${l}`)],
] as [string, string[]][]).map(([name, list]) => ({ name, arts: list.map((n) => ART.indexOf(n)) }));
