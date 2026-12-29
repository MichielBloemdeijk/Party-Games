import { MODE_FIELDS, SKIN_FIELDS, practiceField, type SkinDef } from "../../core/shared/common.ts";
import { anyway, bool, color, fair, longEnough, num, pick, text, type EntryOf, type Field } from "../../core/shared/fields.ts";

// Distances are in metres, times in seconds, speeds in metres per second, money in dollars.
export const SPEC = {
  world: {
    // The truck
    speed: num(30, 10, 60, "Top speed without a trailer"),
    power: num(12.5, 2, 40, "How fast it gets going without a trailer"),
    brake: num(17, 4, 50),
    back: num(8, 2, 20, "Top speed backwards"),
    coast: num(2.2, 0, 20, "How fast it slows down when you do nothing"),
    slope: num(13, 0, 30, "How much hills pull at you"),
    turn: num(8.5, 4, 30, "The smallest circle it can drive. Lower turns tighter"),
    grip: num(15, 3, 50, "How fast it can go through a bend"),
    answer: num(11, 2, 40, "How fast it does what your hands do. Lower is lazier"),
    slide: num(0.055, 0, 0.3, "How far the cab slides outwards in a bend"),
    offRoad: num(0.55, 0.2, 1, "Top speed in the grass, as a part of the normal one"),
    // The trailer
    follow: num(6.5, 1, 30, "How tightly a trailer follows. Lower swings out more"),
    fold: num(1.25, 0.6, 1.5, "How far a trailer can fold, in radians"),
    backTurn: num(0.115, 0.03, 0.2, "How tightly the tail of a trailer turns when you go backwards"),
    backBay: num(3.6, 1, 20, "Top speed backwards on the last metres of a parking bay"),
    help: fair(anyway, num(0.9, 0, 1, "How much a parking bay helps: your hands move the tail to the side, and it straightens when you let go. 0 = not at all")),
    across: num(0.42, 0.1, 1.2, "How far across you can go in a bay, in radians"),
    pull: num(0.08, 0, 0.5, "How much a bay pulls you to its middle"),
    save: num(0.22, 0, 0.6, "The same on the last metres, when it is about to go wrong"),
    steady: num(9, 0, 20, "How much a truck slows down by itself while its load leans over too far"),
    hook: num(12, 3, 25, "From how far away you can hitch a trailer"),
    // A burst of power
    boost: num(1.36, 1, 3, "Multiplies the top speed"),
    boostPower: num(13, 0, 60),
    boostTime: num(2.6, 0.5, 20, "How long a full tank lasts"),
    boostWait: num(16, 2, 120, "Seconds until an empty tank is full again"),
    boostShave: num(0.16, 0, 1, "What a close shave puts in the tank"),
    draft: num(1.14, 1, 2, "Multiplies the top speed right behind somebody"),
    // Each other
    bump: num(1, 0, 4, "Multiplies how hard trucks push each other"),
    stealRange: num(8, 2, 20, "How close to the truck or the trailer of somebody else you have to be"),
    stealTime: num(1.6, 0.1, 6, "Seconds. It runs back while the other one boosts"),
    tugBack: num(0.7, 0, 4, "How fast a boost pulls your load back out of the hands of a thief"),
    tired: num(2.2, 0, 20, "Seconds until a thief who was shaken off can try again"),
    guard: num(5, 0, 30, "Seconds in which nobody can steal what you just hitched"),
    calm: num(16, 0, 60, "Seconds at the start of a shift in which nobody can steal at all"),
    honkRange: num(26, 0, 100, "How far away a hoot wakes a giraffe"),
    // Money
    payBase: num(90, 0, 1000),
    payMetre: num(0.27, 0, 5, "For every metre of road"),
    perfect: num(1.6, 1, 4, "Multiplies the pay of a perfect parking"),
    good: num(1.25, 1, 4),
    sloppy: num(1, 0.5, 2),
    dump: num(0.5, 0, 1, "What you get when you leave it in the yard, without parking"),
    flawless: num(2, 1, 5, "For a parking of 99 or more"),
    asleep: num(1.4, 1, 3, "For a giraffe that never woke up"),
    perfectAt: num(90, 50, 100, "How good a parking has to be for that"),
    goodAt: num(62, 10, 100),
    shave: num(10, 0, 200, "For passing a car with a hair between you"),
    goldPay: num(480, 0, 5000, "What the golden load is worth, on top of the way. The weather does not change it"),
    consolation: num(0.35, 0, 1, "What you still get for a load that is ruined completely"),
    coin: num(3, 0, 50, "What one coin on the road is worth. Twice as much on a bad road"),
    knock: num(8, 0, 100, "What each of the five coins is worth that an empty truck knocks out of a loaded one"),
    block: num(20, 0, 200, "For every truck that runs into your road block, three at most"),
    // Getting back
    stuck: num(1.3, 0.3, 10, "Seconds of pushing against something until you are put back on the road"),
    cars: num(12, 0, 30, "Small cars on the road"),
    // What makes a load worth it, and worth stealing
    wantLeast: num(0.5, 0.1, 1, "Where they just got something, loads pay this much less"),
    wantMost: num(2.5, 1, 5, "Where nobody came for long, loads pay this much more"),
    wantDrop: num(0.8, 0, 3, "How much less they want when somebody sets off for that yard"),
    wantGrow: num(0.0022, 0, 0.05, "How much more they want per second, for every driver"),
    stealPay: num(0.5, 0, 2, "How much more a load is worth every time that somebody new steals it. Half of that for gold"),
    stealCash: num(0.25, 0, 1, "What a thief gets at once, as a part of the load. Twice as much from whoever is in front"),
    stealMost: num(2, 0, 20, "That often"),
    stealGuard: num(0.5, 0, 5, "How much longer nobody can steal it, for every time that it was stolen before"),
    stealBack: num(4, 0, 12, "Seconds until somebody who was robbed can take it back. Until then the thief gets a head start"),
    revenge: num(12, 0, 60, "Seconds in which whoever was robbed sees where the thief is, and may take it back before others"),
    fence: bool(true, "A stolen load goes to the nearest yard for the full pay, and no longer to its own"),
    nightSteal: num(0.6, 0.1, 2, "Multiplies how long stealing takes in the night"),
    yards: num(3, 2, 12, "How many yards are open in a shift, at least. With more than 7 people it is one for every 2.4 of them"),
    // On the way
    quiet: num(3, 1, 60, "Seconds without anything happening to you until something is on the road ahead"),
    geese: num(5, 0, 12, "Rows of geese at the same time"),
    gooseTime: num(6, 0, 30, "Seconds that an angry goose stays in your cab"),
    hikers: num(5, 0, 12, "Hitchhikers at the same time"),
    tip: num(90, 0, 1000, "What a hitchhiker pays"),
    tipBump: num(15, 0, 200, "What a bump takes off that"),
    cams: num(3, 0, 8, "Speed cameras"),
    camFrom: num(75, 0, 300, "In km/h. Slower than this is no record"),
    camPay: num(40, 0, 1000, "For the fastest so far"),
    camPrize: num(80, 0, 1000, "For whoever is the fastest at the end of a shift"),
    practice: practiceField(60),
  },
  view: {
    fov: num(62, 40, 100),
    near: num(1, 0.5, 2, "How far behind the truck the camera is"),
    shake: num(1, 0, 4),
    volume: num(0.5, 0, 1),
  },
  bots: {
    name: text("New difficulty"),
    skill: num(0.6, 0, 1, "How well they steer, brake and park"),
    speed: num(1, 0.4, 1.2, "How fast they dare to drive"),
    mean: num(0.4, 0, 1, "How often they steal and hoot"),
    think: num(0.5, 0.05, 3, "Seconds between two ideas"),
  },
  loads: {
    name: text("New load"),
    says: text("", "One short sentence on the sign"),
    looks: pick("crate", ["giraffe", "jelly", "piano", "soup", "wheel", "rockets", "gold", "crate"]),
    worth: num(1, 0.1, 5, "Multiplies the pay"),
    often: num(1, 0, 10, "How often it is there"),
    // How it drives
    pace: num(0.82, 0.3, 1.5, "Multiplies the top speed"),
    pull: num(0.62, 0.2, 1.5, "Multiplies how fast you get going"),
    brakes: num(0.75, 0.05, 1.5, "Multiplies the brakes"),
    heavy: num(1.2, 0.2, 4, "How much hills pull at it, and how hard it hits others"),
    follow: num(1, 0.2, 2, "Multiplies how tightly the trailer follows"),
    // The part that moves
    moves: pick("side", ["no", "side", "long"], "Swings sideways in bends, or forwards and backwards when you brake"),
    swing: num(4.5, 1, 15, "How fast it swings"),
    calm: num(0.18, 0.01, 1.5, "How soon it stops. Lower keeps swinging"),
    reach: num(1, 0, 5, "How far it swings"),
    push: num(0, 0, 10, "How hard it pushes the truck when it swings"),
    spill: num(1, 0, 5, "Swinging past 1 costs about this part of it, once every few seconds"),
    least: num(0.25, 0, 1, "What is always left of it"),
    bursts: bool(true, "When no more than that is left it bursts, and everybody close by gets a push"),
    fragile: num(0.18, 0, 1, "What a hard bump costs"),
    rough: num(0, 0, 1, "What a second on a bad road or in the grass costs"),
    trick: pick("none", ["none", "sleeps", "slick", "bangs", "chords", "gold"], "sleeps: wakes up from bumps and hoots. slick: leaves a wet trail. bangs: every bump gives a push. chords: plays along"),
    loadColor: color("#c98f55"),
  },
  gear: {
    name: text("New thing"),
    says: text(""),
    speed: num(1, 0.5, 2), power: num(1, 0.5, 3), grip: num(1, 0.5, 3), bump: num(1, 0.2, 5, "Multiplies how hard you push"), boost: num(1, 0.2, 5, "Multiplies how long a tank lasts"), hook: num(1, 0.2, 5), tips: num(1, 0, 10, "Multiplies what you get for close shaves"),
    price: num(80, 0, 1000),
    horn: num(0, 0, 20, "How hard your hoot pushes everybody close to you"), soup: bool(false, "Your hoot leaves soup behind you"), soft: num(1, 0, 2, "Multiplies what bumps do to your load"),
  },
  classes: { name: text("Truck"), about: text("") },
  skins: SKIN_FIELDS,
  levels: {
    name: text("New country"),
    map: text("", "See games/truck/README.md for how this works", true),
    grassColor: color("#7fae55"), roadColor: color("#62626f"), dirtColor: color("#a07a55"), treeColor: color("#4a8a4c"), waterColor: color("#3e7f96"),
  },
  modes: {
    ...MODE_FIELDS,
    shifts: num(3, 1, 6),
    shift: fair(longEnough, num(120, 20, 600, "Seconds")),
    rest: fair(anyway, num(9, 2, 60, "Seconds between two shifts")),
    order: text("dusk night|storm rush", "What every shift is like: dusk, night, storm or rush. night|storm is one of the two"),
    rushPay: num(1.25, 1, 5, "Multiplies all pay in the rush hour"),
    stormPay: num(1.15, 1, 5, "Multiplies all pay in a storm"),
    goldAt: fair(anyway, num(28, 0, 600, "From the second shift on: seconds until the golden load. 0 = never")),
    shop: fair(anyway, bool(true, "Choose something for your truck between shifts")),
  },
} as const satisfies Record<string, Record<string, Field>>;

export type Group = keyof typeof SPEC;
export type Entry<G extends Group> = EntryOf<(typeof SPEC)[G]>;
export type Content = { [G in Exclude<Group, "skins">]: Record<string, Entry<G>> } & { skins: Record<string, SkinDef> };
export type Rules = Entry<"world">;
export type LoadDef = Entry<"loads">;
export type GearDef = Entry<"gear">;
export type LevelDef = Entry<"levels">;
export type ModeDef = Entry<"modes">;
export const SINGLES: readonly Group[] = ["world", "view"];
