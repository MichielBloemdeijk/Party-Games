/** Rooms are squares of C by C metres, H high. In a room, x is to the left, y is forwards and 0, 0 is the middle. */
export const C = 3, H = 2.7;

export interface PartDef {
  name: string; about: string;
  /** Every ship has one seat. */
  kind: "seat" | "engine" | "extra";
  /** The furniture of a new room: what, where, how high, which way (in turns of a circle) and how large. */
  set: [what: string, x: number, y: number, z?: number, turn?: number, size?: number][];
  /** What a new room puts on its roof. */
  roof?: string;
  /** Loose things that lie here when the room is new. */
  things?: [kind: ThingKind, x: number, y: number, z: number][];
  /** A glass dome of this height in place of a ceiling. */
  dome?: number;
  /** Only comes out of a crate. */
  rare?: "handy" | "strange";
}

export const PARTS = {
  bathtub: { name: "Bathtub", about: "Seat. Your feet get wet", kind: "seat", dome: 1.6, set: [["bathtub", 0, 0]], things: [["duck", 0.9, 0.6, 0.4]] },
  chair: { name: "Garden chair", about: "Seat. As light as it looks", kind: "seat", dome: 1.6, set: [["chair", 0, 0]], things: [["ball", 0.9, 0.6, 0.4]] },
  rocket: { name: "Rocket", about: "Strong push", kind: "engine", set: [["rocket", 0, -0.35, 0.1], ["button", -0.95, 0.85]], roof: "rocket" },
  fan: { name: "Desk fan", about: "A soft push, and a lot of wind", kind: "engine", set: [["fan", 0, -0.95]], roof: "fan" },
  plank: { name: "Wooden plank", about: "An empty room. Whole walls for stickers", kind: "extra", set: [["paint", -1.05, 1.1], ["paint", -0.7, 1.12], ["paint", -0.9, 0.75]] },
  crate: { name: "Beer crate", about: "Somebody has to carry it", kind: "extra", set: [["crate", 0.95, -0.95], ["crate", 0.95, -0.95, 0.72, 0.02], ["crate", -0.05, -0.95, 0, -0.01], ["crate", 0.98, 0.1, 0, 0.01]], roof: "crate" },
  shed: { name: "Shed", about: "There is somebody in it", kind: "extra", set: [["shed", 0.6, -0.55, 0, -0.055], ["bench", -1.15, -0.2]], roof: "shed", things: [["wrench", -1.1, 0.1, 1]] },
  sheep: { name: "Sheep", about: "Kicks when you pet it too often", kind: "extra", set: [["sheep", 0, 0], ["trough", 0.7, -1.15]], roof: "sheep" },
  toilet: { name: "Toilet", about: "Seat. Everybody hears it flush", kind: "seat", dome: 1.6, set: [["toilet", 0, 0]], things: [["roll", 0.75, -1, 1]] },
  trampoline: { name: "Trampoline", about: "Mind the dome", kind: "extra", dome: 2.2, set: [["trampoline", 0, 0]] },
  anchor: { name: "Anchor", about: "Stops the ship at once", kind: "extra", set: [["anchor", 0, -0.5], ["winch", 1, -0.6]], roof: "anchor" },
  plunger: { name: "Plunger gun", about: "Fires plungers through your ship", kind: "extra", set: [["plunger", 0, -0.1]], roof: "plunger" },
  balloon: { name: "Balloon", about: "You weigh almost nothing here", kind: "extra", set: [["balloon", 0.6, -0.6]], roof: "balloon" },
  disco: { name: "Disco ball", about: "Everybody dances", kind: "extra", set: [["disco", 0, 0, H]], roof: "disco" },
  blower: { name: "Leaf blower", about: "Everything that is loose flies away", kind: "extra", set: [["blower", 0.55, -0.55]], roof: "blower" },
  // Only from a crate. A rare part pushes the same as a normal one.
  fishtank: { name: "Fish tank", about: "Seat. You fly under water", kind: "seat", dome: 1.6, rare: "handy", set: [["fishtank", 0, 0]] },
  bottle: { name: "Shaken soda", about: "Engine. Foam in place of fire", kind: "engine", rare: "handy", set: [["bottle", 0, 0]], roof: "bottle" },
  piano: { name: "Piano", about: "The keys are on the floor. Everybody hears you walk", kind: "extra", rare: "handy", set: [["piano", 0, -1.05], ["keys", 0, 0.5]], roof: "piano" },
  coop: { name: "Chicken coop", about: "Lays eggs you can throw", kind: "extra", rare: "strange", set: [["coop", 0.6, -0.6]], roof: "coop", things: [["egg", -0.6, 0.7, 0.3]] },
  phonebox: { name: "Phone box", about: "Call a friend, and they step out of it", kind: "extra", rare: "handy", set: [["phonebox", 0, -0.8]], roof: "phonebox" },
  booth: { name: "Photo booth", about: "Everybody aboard gets your photo as a sticker", kind: "extra", rare: "handy", set: [["booth", 0, -0.85]], roof: "booth" },
  cannon: { name: "People cannon", about: "Stand in front of it, and a friend fires you into another ship", kind: "extra", rare: "handy", set: [["cannon", 0, -0.4]], roof: "cannon" },
  gnome: { name: "Garden gnome", about: "Only moves when nobody looks", kind: "extra", rare: "strange", set: [["gnome", 0.8, -0.8]], roof: "gnome" },
  washer: { name: "Washing machine", about: "You come out in the colour of somebody else", kind: "extra", rare: "strange", set: [["washer", 0.7, -0.95]], roof: "washer" },
  copier: { name: "Photocopier", about: "Sit on it", kind: "extra", rare: "strange", set: [["copier", -0.6, -0.95]], roof: "copier" },
  castle: { name: "Bouncy castle", about: "The floor and the walls throw you back", kind: "extra", dome: 2.2, rare: "handy", set: [["castle", -0.98, -0.98]], roof: "castle" },
  fridge: { name: "Fridge", about: "There is cake, with the face of whoever came last", kind: "extra", rare: "strange", set: [["fridge", 0.75, -1.02]], roof: "fridge" },
  cuckoo: { name: "Cuckoo clock", about: "Shouts for everybody who is not here yet", kind: "extra", rare: "strange", set: [["cuckoo", 0, -1.12]], roof: "cuckoo" },
  croc: { name: "Inflatable crocodile", about: "Slowly goes flat while you sit on it", kind: "extra", rare: "strange", set: [["croc", 0, 0]], roof: "croc" },
  // Every ship has one, see bridge.ts.
  bridge: { name: "Bridge", about: "The heart of your ship", kind: "extra", dome: 1.1, set: [["holo", 0, -0.12], ["captain", 0, 0.92], ["mirror", 1.16, -1.16, 0, -0.875], ["trophies", -1.16, -1.16, 0, -0.125]] },
} as const satisfies Record<string, PartDef>;
/** Quick ways to do up a whole room. 0 is how it comes. What they look like is in client/hull.ts and client/themes.ts. */
export const THEMES = ["As it comes", "Retro diner", "Submarine", "Castle", "Disco", "Jungle"] as const;
export type PartId = keyof typeof PARTS;
/** All parts that you can choose. The bridge is not one of them. */
export const PART_IDS = (Object.keys(PARTS) as PartId[]).filter((p) => p !== "bridge");
export const partOf = (id: string): PartDef => (PARTS as Record<string, PartDef>)[id] ?? PARTS.plank;
export const isPart = (id: unknown): id is PartId => typeof id === "string" && Object.hasOwn(PARTS, id);
/** What everybody starts with when the rest has to come out of crates. */
export const FIRST: readonly PartId[] = ["bathtub", "chair", "rocket", "fan", "plank", "crate", "shed", "sheep"];

/** Small loose things. Everything rolls as a ball of this size. */
export const THINGS = {
  duck: { name: "rubber duck", r: 0.16, bounce: 0.6 },
  ball: { name: "football", r: 0.2, bounce: 0.75 },
  roll: { name: "toilet roll", r: 0.13, bounce: 0.3 },
  bottle: { name: "bottle", r: 0.11, bounce: 0.35 },
  wrench: { name: "wrench", r: 0.12, bounce: 0.3 },
  plunger: { name: "plunger", r: 0.14, bounce: 0.1 },
  egg: { name: "egg", r: 0.1, bounce: 0.15 },
  cake: { name: "slice of cake", r: 0.13, bounce: 0.1 },
  // From a bag. They stay on your ship.
  cone: { name: "traffic cone", r: 0.2, bounce: 0.3 },
  trophy: { name: "trophy for nothing", r: 0.16, bounce: 0.2 },
  cactus: { name: "cactus", r: 0.17, bounce: 0.2 },
  globe: { name: "snow globe", r: 0.16, bounce: 0.4 },
  crab: { name: "rubber crab", r: 0.15, bounce: 0.6 },
  boot: { name: "lost boot", r: 0.16, bounce: 0.3 },
  cheese: { name: "piece of cheese", r: 0.15, bounce: 0.2 },
  skull: { name: "plastic skull", r: 0.16, bounce: 0.4 },
  brick: { name: "brick", r: 0.13, bounce: 0.02, drag: 7 },
  beachball: { name: "beach ball", r: 0.29, bounce: 0.93, drag: 0.6 },
  tyre: { name: "spare tyre", r: 0.23, bounce: 0.7, drag: 0.25 },
  pumpkin: { name: "pumpkin", r: 0.19, bounce: 0.2 },
  donut: { name: "old donut", r: 0.13, bounce: 0.5 },
  teapot: { name: "teapot", r: 0.15, bounce: 0.15 },
  pan: { name: "frying pan", r: 0.15, bounce: 0.35, drag: 4 },
  chicken: { name: "rubber chicken", r: 0.13, bounce: 0.8 },
  fish: { name: "wet fish", r: 0.12, bounce: 0.25, drag: 0.4 },
  tophat: { name: "top hat", r: 0.16, bounce: 0.2 },
} as const satisfies Record<string, { name: string; r: number; bounce: number; /** How fast it stops on the floor. */ drag?: number }>;
export type ThingKind = keyof typeof THINGS;
/** What a bag can have in it. */
export const SMALL: readonly ThingKind[] = ["cone", "trophy", "cactus", "globe", "crab", "boot", "cheese", "skull", "brick", "beachball", "tyre", "pumpkin", "donut", "teapot", "pan", "chicken", "fish", "tophat"];
