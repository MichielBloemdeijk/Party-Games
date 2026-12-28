import { DECO } from "./deco.ts";
import { GARDEN, type HomeDeed } from "./garden.ts";
import { H, isPart, type PartId } from "./parts.ts";
import type { Piece } from "./schema.ts";
import { SHAPES } from "./shapes.ts";

/** What happens on the server when somebody uses a thing. Everything else is only for the eyes, see client/pieces.ts. */
export type Deed = "sit" | "boost" | "foam" | "brake" | "toggle" | "dance" | "pet" | "blow" | "bottle" | "plunge" | "egg" | "show" | "call" | "photo" | "launch" | "wash" | "copy" | "helm" | "map" | "mirror" | "trophies" | ToyDeed | HomeDeed;
/** See toys.ts. */
export type ToyDeed = "cake" | "cuckoo" | "rope" | "pump" | "plug";
export interface Use { x: number; y: number; z: number; label: string; does: Deed; /** Said one after the other. A toggle says the first when it goes on. */ says?: string[] }
/** Something round that you bump into, and can stand on when it is low enough. It stands up from `low` to `h`. */
export type Solid = readonly [x: number, y: number, r: number, h: number, low?: number];
export interface PieceDef {
  name: string; solids: readonly Solid[]; uses?: readonly Use[];
  /** In kilos, at normal size. A larger one weighs more. */
  mass: number;
  /** You need this part before you can use it. */
  part?: PartId;
  /** Plain shapes have a menu of their own. */
  shape?: boolean;
  /** Belongs to the bridge. Nobody can move it, and it counts for nothing. */
  fixed?: boolean;
  /** You can write on it. */
  text?: boolean;
  /** Something to make a room nice with, in a menu of its own. */
  deco?: boolean;
  /** Hangs on a wall with its top up. */
  wall?: boolean;
  /** Hangs from a ceiling. */
  hangs?: boolean;
  /** Only for a home planet: you can put it there, or it came out of a war. See garden.ts. */
  home?: boolean; war?: boolean;
}
const sit: Use = { x: 0, y: 0.1, z: 0.9, label: "Sit down and fly", does: "sit" };
const seat = (part: PartId, name: string, mass: number, h = 0.72): PieceDef => ({ name, part, mass, solids: [[0, -0.25, 0.6, h], [0, 0.72, 0.16, 1]], uses: [sit] });
/** A box, as a row of round things. */
const row = (x: number, y: number, h: number): Solid[] => {
  const r = Math.min(x, y) / 2, long = Math.max(x, y), n = Math.max(1, Math.round((long - 2 * r) / r) + 1);
  return Array.from({ length: n }, (_, i): Solid => { const at = n > 1 ? -long / 2 + r + (i * (long - 2 * r)) / (n - 1) : 0; return x > y ? [at, 0, r, h] : [0, at, r, h]; });
};

/** Everything that you can put down, inside and outside. The part names look the same as the part. */
export const PIECES: Record<string, PieceDef> = {
  bathtub: { ...seat("bathtub", "Bathtub", 40), uses: [sit, { x: -0.5, y: -0.5, z: 0.6, label: "Splash", does: "show", says: ["Now your feet are wet."] }] },
  chair: seat("chair", "Garden chair", 8, 0.56),
  toilet: { ...seat("toilet", "Toilet", 30), uses: [sit, { x: 0.1, y: -0.75, z: 1.1, label: "Flush", does: "show", says: ["The whole ship heard that."] }] },
  fishtank: { ...seat("fishtank", "Fish tank", 60), uses: [sit, { x: 1, y: 0.9, z: 0.9, label: "Stare back", does: "show", says: ["The fish wins. It always wins."] }] },
  rocket: { name: "Rocket", part: "rocket", mass: 50, solids: [[0, 0.25, 0.62, 1.5], [0, -0.55, 0.72, 1.5]] },
  fan: { name: "Desk fan", part: "fan", mass: 20, solids: [[-0.38, 0, 0.42, 1.9], [0, 0, 0.5, 1.9], [0.38, 0, 0.42, 1.9]], uses: [{ x: 0, y: 0.05, z: 1.1, label: "Switch it on or off", does: "toggle", says: ["Hold on to your hat.", "Finally some quiet."] }] },
  bottle: { name: "Shaken soda", part: "bottle", mass: 40, solids: [[0, 0.35, 0.72, 1.6], [0, -0.5, 0.5, 1.6]], uses: [{ x: 0, y: 0.3, z: 0.95, label: "Shake the bottle", does: "foam", says: ["It gets hard.", "Better stop now.", "Last warning.", "Foam up to your knees. The ship likes it."] }] },
  crate: { name: "Beer crate", part: "crate", mass: 20, solids: [[0, 0, 0.5, 0.68]], uses: [{ x: 0, y: 0, z: 0.7, label: "Take a bottle", does: "bottle", says: ["Grab it and throw it at somebody.", "One more?", "Maybe that is enough."] }] },
  trampoline: { name: "Trampoline", part: "trampoline", mass: 25, solids: [[0, 0, 1.02, 0.78]] },
  anchor: { name: "Anchor", part: "anchor", mass: 80, solids: [[0, 0, 0.4, 2]], uses: [{ x: 0, y: 0, z: 1, label: "Drop the anchor", does: "brake", says: ["The ship stands still. At once."] }] },
  plunger: { name: "Plunger gun", part: "plunger", mass: 30, solids: [[0, -0.1, 0.5, 1.2], [0, 0.6, 0.4, 1.4]], uses: [{ x: 0, y: -0.3, z: 0.95, label: "Fire", does: "plunge" }] },
  balloon: { name: "Balloon", part: "balloon", mass: 1, solids: [[0, 0, 0.3, 0.5]], uses: [{ x: 0, y: 0, z: 1.3, label: "Listen to the balloon", does: "show", says: ["You weigh almost nothing in here. Jump!"] }] },
  shed: { name: "Shed", part: "shed", mass: 60, solids: [[-0.42, -0.34, 0.5, 2], [0.42, -0.34, 0.5, 2], [-0.42, 0.34, 0.5, 2], [0.42, 0.34, 0.5, 2]], uses: [{ x: -0.1, y: 0.55, z: 1, label: "Knock", does: "show", says: ['From the shed: "Occupied!"', 'From the shed: "Still occupied!"', 'From the shed: "Do you have paper?"', 'From the shed: "Go away!"'] }] },
  disco: { name: "Disco ball", part: "disco", mass: 10, solids: [[0, 0, 0.4, 0, -0.95]], uses: [{ x: 0, y: 0, z: -1.1, label: "Dance", does: "dance", says: ["Everybody dances."] }] },
  sheep: { name: "Sheep", part: "sheep", mass: 35, solids: [[0, 0, 0.42, 1]], uses: [{ x: 0, y: 0, z: 0.8, label: "Pet the sheep", does: "pet", says: ["Baa.", "Baa?", "BAA.", "It kicks. You were warned.", "Baa. Its bell rings."] }] },
  piano: { name: "Piano", part: "piano", mass: 90, solids: [-0.45, 0, 0.45].map((x): Solid => [x, 0, 0.42, 1.5]), uses: [{ x: 0, y: 0.25, z: 0.9, label: "Play a chord", does: "show", says: ["That was not a chord."] }] },
  coop: { name: "Chicken coop", part: "coop", mass: 30, solids: [[0, 0, 0.75, 2.2]], uses: [{ x: -0.25, y: 0.7, z: 0.7, label: "Take an egg", does: "egg", says: ["Catch it, and throw it hard at a wall. Or at somebody."] }] },
  blower: { name: "Leaf blower", part: "blower", mass: 15, solids: [[0, 0, 0.7, 1.4]], uses: [{ x: 0.05, y: 0.25, z: 1.1, label: "Blow", does: "blow", says: ["Everything that is loose flies away."] }] },
  phonebox: { name: "Phone box", part: "phonebox", mass: 60, solids: [[-0.25, -0.05, 0.42, 2.3], [0.25, -0.05, 0.42, 2.3]], uses: [{ x: 0, y: 0.3, z: 1.2, label: "Call somebody", does: "call" }] },
  booth: { name: "Photo booth", part: "booth", mass: 50, solids: [-0.45, 0, 0.45].map((x): Solid => [x, -0.05, 0.42, 2.1]), uses: [{ x: 0, y: 0.35, z: 1.2, label: "Take a photo", does: "photo", says: ["Everybody aboard has your photo now. As a sticker.", "That was not your best side.", "One more for the wall."] }] },
  cannon: { name: "People cannon", part: "cannon", mass: 70, solids: [[0, -0.35, 0.5, 1.1], [0, 0.35, 0.5, 1.4], [0, 0.85, 0.3, 2]], uses: [{ x: 0, y: 0.2, z: 1.1, label: "Light it", does: "launch" }] },
  gnome: { name: "Garden gnome", part: "gnome", mass: 5, solids: [], uses: [{ x: 0, y: 0, z: 0.5, label: "Look it in the eye", does: "show", says: ["It was standing somewhere else just now.", "It does not blink.", "Do not turn around."] }] },
  washer: { name: "Washing machine", part: "washer", mass: 50, solids: [[0, 0, 0.5, 0.95]], uses: [{ x: 0, y: 0.35, z: 0.6, label: "Climb in", does: "wash" }] },
  copier: { name: "Photocopier", part: "copier", mass: 40, solids: [[-0.2, 0, 0.36, 0.9], [0.2, 0, 0.36, 0.9]], uses: [{ x: 0, y: 0.2, z: 0.95, label: "Sit on the copier", does: "copy", says: ["A sticker comes out. It is not a good likeness.", "One was enough.", "It is out of paper. No, it is not."] }] },
  castle: { name: "Bouncy tower", part: "castle", mass: 6, solids: [[0, 0, 0.36, 1.9]], uses: [{ x: 0.3, y: 0.3, z: 1.1, label: "Pull the rope", does: "rope" }] },
  fridge: { name: "Fridge", part: "fridge", mass: 60, solids: [[0, 0, 0.45, 1.9]], uses: [{ x: 0, y: 0.4, z: 1.25, label: "Take a slice of cake", does: "cake" }, { x: 0, y: 0.4, z: 0.35, label: "Look in the bottom drawer", does: "show", says: ["Something in there looks back.", "It has grown.", "Close it. Slowly."] }] },
  cuckoo: { name: "Cuckoo clock", part: "cuckoo", mass: 30, solids: [[-0.2, 0, 0.32, 2.3], [0.2, 0, 0.32, 2.3]], uses: [{ x: 0, y: 0.3, z: 1.3, label: "Wind it up", does: "cuckoo" }] },
  croc: { name: "Inflatable crocodile", part: "croc", mass: 3, solids: [[0, -0.65, 0.3, 0.36], [0, -0.2, 0.42, 0.36], [0, 0.25, 0.42, 0.36], [0, 0.8, 0.3, 0.36]], uses: [{ x: 0.45, y: 0.1, z: 0.3, label: "Pump it up", does: "pump" }, { x: 0, y: -1, z: 0.25, label: "Pull the plug", does: "plug" }] },
  // The bridge. Its table, chair and mirror do their work on your own screen.
  holo: { name: "Star map", part: "bridge", fixed: true, mass: 0, solids: [[0, 0, 0.58, 0.86]], uses: [{ x: 0, y: 0, z: 1.15, label: "Open the star map", does: "map" }] },
  captain: { name: "Captain's chair", part: "bridge", fixed: true, mass: 0, solids: [[0, 0, 0.36, 1.4]], uses: [{ x: 0, y: 0, z: 0.8, label: "Sit in the captain's chair", does: "helm" }] },
  mirror: { name: "Mirror", part: "bridge", fixed: true, mass: 0, solids: [[-0.24, 0, 0.18, 1.9], [0, 0, 0.18, 1.9], [0.24, 0, 0.18, 1.9]], uses: [{ x: 0, y: 0.1, z: 1.25, label: "Change how you look", does: "mirror" }] },
  trophies: { name: "Trophies", part: "bridge", fixed: true, mass: 0, solids: [[0, -0.2, 0.36, 1.9]], uses: [{ x: 0, y: 0.1, z: 1.25, label: "Look at the trophies", does: "trophies" }] },
  // Small things that come with a room.
  button: { name: "Red button", part: "rocket", mass: 5, solids: [[0, 0, 0.22, 1]], uses: [{ x: 0, y: 0, z: 1, label: "Press it anyway", does: "boost", says: ["You are flying somewhere now. Nobody knows where."] }] },
  paint: { name: "Paint can", part: "plank", mass: 2, solids: [[0, 0, 0.15, 0.31]] },
  bench: { name: "Workbench", part: "shed", mass: 20, solids: row(0.55, 1.4, 0.89) },
  winch: { name: "Winch", part: "anchor", mass: 20, solids: [[0, 0, 0.4, 1]] },
  trough: { name: "Trough", part: "sheep", mass: 10, solids: row(0.9, 0.4, 0.32) },
  keys: { name: "Floor keys", part: "piano", mass: 10, solids: [] },
  // Plain shapes, to build with.
  block: { name: "Block", shape: true, mass: 12, solids: [[0, 0, 0.32, 0.6]] },
  plate: { name: "Plate", shape: true, mass: 8, solids: [[-0.3, -0.3, 0.3, 0.1], [0.3, -0.3, 0.3, 0.1], [-0.3, 0.3, 0.3, 0.1], [0.3, 0.3, 0.3, 0.1]] },
  beam: { name: "Beam", shape: true, mass: 8, solids: row(0.24, 1.8, 0.24) },
  tube: { name: "Tube", shape: true, mass: 6, solids: [[0, 0, 0.2, 1.2]] },
  ball: { name: "Ball", shape: true, mass: 10, solids: [[0, 0, 0.38, 0.8]] },
  cone: { name: "Cone", shape: true, mass: 6, solids: [[0, 0, 0.36, 0.9]] },
  wedge: { name: "Wedge", shape: true, mass: 8, solids: [[0, 0, 0.32, 0.45]] },
  hoop: { name: "Ring", shape: true, mass: 5, solids: [[0, 0, 0.5, 0.18]] },
  wing: { name: "Wing", shape: true, mass: 8, solids: row(1.6, 0.6, 0.1) },
  ...SHAPES,
  lamp: { name: "Lamp", shape: true, mass: 3, solids: [[0, 0, 0.16, 1.2]] },
  flag: { name: "Flag", shape: true, mass: 2, solids: [[0, 0, 0.06, 1.5]] },
  antenna: { name: "Antenna", shape: true, mass: 3, solids: [[0, 0, 0.12, 1.4]] },
  eye: { name: "Giant eye", shape: true, mass: 6, solids: [[0, 0, 0.4, 0.45]] },
  horn: { name: "Horn", shape: true, mass: 4, solids: [[0, 0, 0.2, 0.7]] },
  table: { name: "Table", shape: true, mass: 12, solids: [[0, 0, 0.5, 0.75]] },
  stool: { name: "Stool", shape: true, mass: 4, solids: [[0, 0, 0.2, 0.5]] },
  plant: { name: "Plant", shape: true, mass: 5, solids: [[0, 0, 0.22, 0.9]] },
  ...DECO,
  ...GARDEN,
};
/** Can it be on a ship? */
export const fitsShip = (what: string): boolean => !PIECES[what]?.home && !PIECES[what]?.war && !PIECES[what]?.fixed;
export const isFixed = (what: string): boolean => !!PIECES[what]?.fixed;
/** Can somebody sit in it? */
export const sitsIn = (what: string): boolean => isSeat(what) || what === "captain";
export const pieceOf = (what: string): PieceDef => PIECES[what] ?? PIECES.block;
export const isPiece = (what: unknown): what is string => typeof what === "string" && Object.hasOwn(PIECES, what);
/** Fly the ship when they are on the outside. */
export const ENGINES: readonly string[] = ["rocket", "fan", "bottle"];
/** Changes place by itself. */
export const roams = (what: string): boolean => what === "gnome";
export const isSeat = (what: string): boolean => PIECES[what]?.uses?.[0] === sit;
/** Colours for rooms and pieces, 0 = as it comes. They fit with the other games. */
export const PAINT = ["", "#f4f1e8", "#ff6b6b", "#ff9f43", "#ffd166", "#80ed99", "#2ec4b6", "#4cc9f0", "#4361ee", "#9b5de5", "#f15bb5", "#a8733f", "#8f9bb3", "#2b3145"] as const;
export const MATERIALS = ["As it comes", "Matt", "Shiny", "Metal", "Glass", "Glow", "Wood", "Felt", "Cardboard", "Fabric", "Rubber", "Stone", "Shag"] as const;

// ---------------------------------------------------------------- where it is

export type Vec = [number, number, number];
/** A direction in space, as a quaternion with x, y, z, w. */
export type Turn = [number, number, number, number];
export const UNIT = 32767;
export const turnOf = (p: Pick<Piece, "qx" | "qy" | "qz" | "qw">): Turn => [p.qx / UNIT, p.qy / UNIT, p.qz / UNIT, p.qw / UNIT];
export const spun = (a: number): Turn => [0, 0, Math.sin(a / 2), Math.cos(a / 2)];
export function rotate(q: Turn, [x, y, z]: Vec): Vec {
  const [a, b, c, w] = q, tx = 2 * (b * z - c * y), ty = 2 * (c * x - a * z), tz = 2 * (a * y - b * x);
  return [x + w * tx + b * tz - c * ty, y + w * ty + c * tx - a * tz, z + w * tz + a * ty - b * tx];
}
/** From a place on a piece to a place on the ship. */
export function placed(p: Piece, [x, y, z]: Vec): Vec {
  const k = p.size / 100, v = rotate(turnOf(p), [x * k * (p.flip ? -1 : 1), y * k, z * k]);
  return [v[0] + p.x / 1000, v[1] + p.y / 1000, v[2] + p.z / 1000];
}
/** Something round on a ship: a pillar from `low` to `h`. */
export interface Block { x: number; y: number; r: number; low: number; h: number; springy: boolean; /** It goes flat, see `air`. */ soft?: Piece }
/** What you bump into. A piece that lies on its side becomes a row of short pillars. */
export function blocksOf(p: Piece): Block[] {
  const def = pieceOf(p.what), k = p.size / 100, up = rotate(turnOf(p), [0, 0, 1])[2], out: Block[] = [];
  for (const [x, y, r, h, low = 0] of def.solids) {
    if (Math.abs(up) > 0.93) {
      const a = placed(p, [x, y, low]), b = placed(p, [x, y, h]);
      out.push({ x: a[0], y: a[1], r: r * k, low: Math.min(a[2], b[2]), h: Math.max(a[2], b[2]), springy: p.what === "trampoline" && up > 0, ...(p.what === "croc" ? { soft: p } : {}) });
    } else for (const [c, q] of knots(p, [x, y, r, h, low])) out.push({ x: c[0], y: c[1], r: q, low: c[2] - q, h: c[2] + q, springy: false });
  }
  return out;
}
/** Balls that together fill a piece, to see what touches it. */
function knots(p: Piece, [x, y, r, h, low = 0]: Solid): [Vec, number][] {
  const k = p.size / 100, long = h - low, q = Math.min(r, Math.max(long / 2, 0.05)), n = Math.max(1, Math.ceil((long - 2 * q) / (1.5 * q)) + 1), wide = r > q * 1.6 ? [[0, 0], [r - q, 0], [q - r, 0], [0, r - q], [0, q - r]] : [[0, 0]];
  return Array.from({ length: n }, (_, i) => (n > 1 ? low + q + (i * (long - 2 * q)) / (n - 1) : low + long / 2)).flatMap((z) => wide.map(([a, b]): [Vec, number] => [placed(p, [x + a, y + b, z]), q * k]));
}
export const ballsOf = (p: Piece): [Vec, number][] => { const l = pieceOf(p.what).solids; return l.length ? l.flatMap((s) => knots(p, s)) : [[placed(p, [0, 0, 0]), 0.2]]; };
export const massOf = (p: Piece): number => pieceOf(p.what).mass * (p.size / 100) ** 2;
export const partNeeded = (what: string): PartId | null => { const p = PIECES[what]?.part; return p && isPart(p) ? p : null; };
/** The roof of a room is this high. */
export const ROOF = H + 0.22;
