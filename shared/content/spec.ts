/**
 * What can be tuned. Every field declared here automatically gets validation, syncing to all players,
 * saving, and a control in the admin console. To add a setting: add a field, then read it in the game code.
 */
export interface NumField { type: "num"; def: number; min: number; max: number; help: string }
export interface BoolField { type: "bool"; def: boolean; help: string }
export interface TextField { type: "text"; def: string; help: string; long?: boolean }
export interface ColorField { type: "color"; def: string; help: string }
export interface PickField<O extends string = string> { type: "pick"; def: O; options: readonly O[]; help: string }
export interface RefField { type: "ref"; def: string; group: string; optional?: boolean; help: string }
export type Field = NumField | BoolField | TextField | ColorField | PickField | RefField;

export const num = (def: number, min: number, max: number, help = ""): NumField => ({ type: "num", def, min, max, help });
export const bool = (def: boolean, help = ""): BoolField => ({ type: "bool", def, help });
export const text = (def: string, help = "", long = false): TextField => ({ type: "text", def, help, long });
export const color = (def: string, help = ""): ColorField => ({ type: "color", def, help });
export const pick = <const O extends string>(def: NoInfer<O>, options: readonly O[], help = ""): PickField<O> => ({ type: "pick", def, options, help });
export const ref = (def: string, group: string, help = "", optional = false): RefField => ({ type: "ref", def, group, optional, help });

// Distances are in units (1 = default player width). Times are in seconds.
// "Knock" is how many units a hit pushes a target that has 0% damage.
export const SPEC = {
  world: {
    speedScale: num(1, 0.2, 3, "Multiplies everyone's walking speed"),
    knockScale: num(1, 0, 5, "Multiplies all knockback"),
    damageScale: num(1, 0, 5, "Multiplies all damage"),
    cooldownScale: num(1, 0, 3, "Multiplies all cooldowns and reloads"),
    damageToKnock: num(1, 0, 5, "Extra knockback per 100% damage. 1 = double at 100%"),
    knockDecay: num(4, 1, 15, "Higher = knockback is snappier over the same distance"),
    knockControlLoss: num(0.7, 0, 1, "How much steering you lose during strong knockback"),
    playerRadius: num(0.5, 0.2, 1.5),
    coyoteTime: num(0.07, 0, 0.5, "Grace time over a hole before you fall"),
    fallTime: num(0.9, 0.2, 3),
    respawnDelay: num(0.6, 0, 10),
    tileWarning: num(0.5, 0, 3, "How long a tile shakes before it drops"),
    barriersNeedFloor: bool(true, "Barriers fall with the tile below them"),
    ghosts: bool(true, "Knocked out for the rest of the round? Then you float around and can push the others a little"),
    ghostSpeed: num(6, 1, 20),
    ghostPush: num(1, 0, 10, "How far a boo pushes, in units. Does no damage"),
    ghostRange: num(2, 0.5, 8, "How close a ghost has to be"),
    ghostCooldown: num(4, 0.2, 30),
    ghostRest: num(1.5, 0, 10, "Seconds in which the same player can't be pushed by a ghost again"),
  },
  view: {
    height: num(19, 6, 50, "Camera height"),
    tilt: num(11, 0, 40, "How far the camera sits behind you"),
    lookAhead: num(0.18, 0, 0.6, "How far the camera shifts toward the cursor"),
    follow: num(10, 1, 40, "Camera follow speed"),
    shake: num(1, 0, 4, "Screen shake"),
    particles: num(1, 0, 3),
    volume: num(0.5, 0, 1),
  },
  bots: {
    aimError: num(0.14, 0, 1, "Aim error in radians"),
    reaction: num(0.22, 0.05, 1, "Seconds between decisions"),
    aggression: num(0.6, 0, 1, "How often they fire"),
    abilityRate: num(0.5, 0, 3, "How eagerly they use bombs, barriers and dashes"),
    preferredRange: num(6, 1, 20),
  },
  weapons: {
    name: text("New weapon"),
    color: color("#ffd166"),
    kind: pick("bullet", ["bullet", "lob"], "bullet flies straight, lob is thrown to the cursor"),
    damage: num(3, 0, 200, "Damage % per hit"),
    knock: num(0.5, 0, 20),
    recoil: num(0, 0, 10, "Pushes the shooter back"),
    fireRate: num(5, 0.05, 30, "Shots per second"),
    magazine: num(12, 0, 200, "0 = no reloading"),
    reload: num(1.2, 0, 10),
    pellets: num(1, 1, 30, "Projectiles per shot"),
    spread: num(0.03, 0, 1.5, "Radians"),
    speed: num(28, 2, 80),
    range: num(22, 1, 60),
    size: num(1, 0.3, 5, "Projectile size"),
    passWalls: bool(false, "Goes through or over barriers"),
    wallDamage: num(1, 0, 200, "Damage to barriers per hit"),
    blastRadius: num(0, 0, 12, "0 = no explosion"),
    blastIgnoresWalls: bool(false),
    fuse: num(1, 0, 10, "Lobbed only: seconds from throw to explosion"),
    tileHits: num(0, 0, 2, "Hits to the tile at the centre. 2 = drops a solid tile"),
    tileSplash: num(0, 0, 2, "Hits to surrounding tiles"),
    tileSplashRadius: num(2.3, 0, 12),
  },
  classes: {
    name: text("New class"),
    primary: ref("blaster", "weapons", "Left mouse"),
    secondary: ref("bomb", "weapons", "Right mouse", true),
    moveSpeed: num(6, 1, 20),
    moveAccel: num(60, 5, 300, "Lower = more slippery"),
    weight: num(1, 0.2, 5, "Divides knockback taken"),
    dashSpeed: num(20, 5, 60),
    dashTime: num(0.2, 0.05, 1),
    dashCooldown: num(3, 0, 20),
    dashKnock: num(3, 0, 20),
    dashDamage: num(10, 0, 100),
    dashBreaksWalls: bool(true),
    barrierMax: num(2, 0, 10, "0 = no barriers"),
    barrierCooldown: num(5, 0, 30),
    barrierHealth: num(15, 1, 200),
    barrierLife: num(8, 0.5, 120),
    barrierLength: num(3, 0.5, 12),
    barrierDistance: num(1.4, 0.8, 5),
  },
  obstacles: {
    name: text("New obstacle"),
    symbol: text("", "The letter that places it in a level's Map text. Not x"),
    look: pick("crate", ["crate", "barrel", "rock", "pillar", "hedge"]),
    color: color("#c58b4b"),
    size: num(0.88, 0.3, 1.2, "Radius. From 0.75 nobody fits between two neighbours"),
    height: num(1.2, 0.3, 4, "Thrown bombs fly over it when they are higher than this"),
    bombsToBreak: num(1, 0, 20, "Explosions needed, also from rockets. 0 = bombs can't break it"),
    shotsToBreak: num(0, 0, 100, "Hits needed from a gun with wall damage 1. 0 = shots can't break it"),
    dashesToBreak: num(0, 0, 20, "0 = dashes can't break it"),
    blocksShots: bool(true, "Off = everyone can shoot over it"),
    blocksBlasts: bool(true, "Shields players, floor and other obstacles from explosions behind it"),
    blastRadius: num(0, 0, 8, "Explodes when broken. 0 = no explosion"),
    blastKnock: num(3.5, 0, 20),
    blastDamage: num(14, 0, 200),
    blastTileHits: num(1, 0, 2, "Hits to the floor around it. 2 = drops solid tiles"),
  },
  skins: {
    name: text("New skin"),
    shape: pick("capsule", ["capsule", "box", "cone", "ball"]),
    face: pick("visor", ["visor", "eyes", "cyclops", "angry"]),
    hat: pick("none", ["none", "cap", "tophat", "crown", "horns", "antenna", "mohawk", "party", "halo", "bunny", "wizard", "bear", "helmet"]),
    accent: color("#ffffff", "Hat and cape colour"),
    suit: pick("rogue", ["rogue", "knight", "barbarian", "mage"], "Body armour"),
    cape: bool(false),
    metal: bool(false, "Shiny body"),
  },
  levels: {
    name: text("New level"),
    shape: pick("disc", ["disc", "petals", "star"]),
    rings: num(8, 2, 12, "Arena size"),
    centerHole: num(0, 0, 10, "Rings missing from the middle"),
    randomHoles: num(0, 0, 0.6, "Share of tiles missing"),
    randomCracks: num(0, 0, 1, "Share of tiles already cracked"),
    seed: num(1, 1, 999, "Changes the random layout"),
    map: text("", "Optional hand-drawn map, replaces the shape. # floor, x cracked, . hole, or the letter of an obstacle. Odd rows shift half a tile.", true),
    randomObstacles: num(0, 0, 0.5, "Share of tiles with an obstacle. Only without a Map text"),
    obstacle: ref("crate", "obstacles", "Which obstacle that is"),
    floorColor: color("#8fa8c8"),
    skyColor: color("#141824"),
  },
  modes: {
    name: text("New mode"),
    respawn: bool(false, "Come back after falling"),
    teams: num(0, 0, 4, "0 = everyone for themselves"),
    friendlyFire: bool(false, "Teammates can hurt and push each other"),
    winBy: pick("last", ["none", "last", "kos"], "none = endless"),
    koTarget: num(10, 1, 100, "Knockouts needed when winning by kos"),
    timeLimit: num(0, 0, 900, "0 = no limit. Most knockouts wins"),
    winsNeeded: num(3, 1, 20, "Round wins to take the match"),
    countdown: num(3, 0, 10),
    resultsTime: num(3, 0.5, 15),
    tileRegrow: num(0, 0, 120, "Seconds until a tile returns. 0 = never"),
    obstacleRegrow: num(0, 0, 120, "Seconds until a broken obstacle returns. 0 = next round"),
    crumbleAfter: num(60, 0, 600, "The edge starts to crumble. 0 = never"),
    crumbleEvery: num(5, 0.3, 60, "Seconds per ring"),
  },
} as const satisfies Record<string, Record<string, Field>>;

type ValueOf<F> = F extends NumField ? number : F extends BoolField ? boolean : F extends PickField<infer O> ? O : string;
type EntryOf<S> = { -readonly [K in keyof S]: ValueOf<S[K]> };
export type Group = keyof typeof SPEC;
export type Entry<G extends Group> = EntryOf<(typeof SPEC)[G]>;
export type Content = { [G in Group]: Record<string, Entry<G>> };
export type WeaponDef = Entry<"weapons">;
export type ClassDef = Entry<"classes">;
export type ObstacleDef = Entry<"obstacles">;
export type LevelDef = Entry<"levels">;
export type SkinDef = Entry<"skins">;
export type ModeDef = Entry<"modes">;

/** Groups with exactly one entry, called "main". */
export const SINGLES: readonly Group[] = ["world", "view", "bots"];
