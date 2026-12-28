import { MODE_FIELDS, SKIN_FIELDS, type SkinDef } from "../../core/shared/common.ts";
import { bool, color, num, pick, text, type EntryOf, type Field } from "../../core/shared/fields.ts";

// Distances are in metres, times in seconds, legs go from 0 (jelly) to 100 (fresh).
export const SPEC = {
  world: {
    part: num(120, 60, 300, "Length of one part of the road. Every part has its own moment"),
    half: num(3.5, 2, 8, "Half the width of the road"),
    verge: num(2.6, 0, 8, "Grass on both sides. Walking there is slow"),
    size: num(1, 0.5, 2, "How big everybody is"),
    grip: num(1, 0.1, 1, "1 is a normal road, 0.2 is ice"),
    pace: num(3, 1, 8, "Speed of the bus at the start"),
    stroll: num(0.86, 0.2, 1.2, "Your speed without touching the stick, compared to that"),
    top: num(1.58, 1, 3, "Your fastest speed with fresh legs, compared to that"),
    accel: num(7, 1, 40),
    side: num(2.7, 0.5, 8, "Speed sideways"),
    drain: num(1, 0, 5, "How much of your legs a second costs, alone and as fast as the bus"),
    rest: num(3.2, 0, 20, "How much a second of standing still gives back"),
    company: num(0.52, 0.1, 1, "What walking costs with three or more people around you"),
    wind: num(24, 4, 200, "Metres in front of the others where walking costs twice as much"),
    groove: num(0.075, 0, 0.18, "What every good step saves. It counts up to five"),
    beat: num(3.3, 1, 8, "Metres between two steps on the beat"),
    wobble: num(1, 0, 3, "How much tired legs sway"),
    down: num(1.7, 0.3, 6, "Seconds on the ground after a fall"),
    push: num(1, 0, 4, "Multiplies all pushes"),
    pushCooldown: num(2.6, 0.3, 15),
    reach: num(1.7, 0.6, 4, "How close you must be to touch somebody"),
    snake: num(22, 0, 120, "Seconds that nobody takes your arm after you made somebody fall"),
    water: num(24, 0, 100, "What a bottle does for your legs"),
    stumble: num(0.46, 0, 2, "How much a branch or a loose brick makes you sway"),
    coffee: num(16, 0, 100, "What coffee does for your legs. It also makes every step a good one for a while"),
    kebab: num(42, 0, 100, "What a kebab does for your legs"),
    queue: num(1, 0.2, 5, "Seconds that you must stand still for one"),
    wet: num(0.55, 0, 4, "How much of your legs the rain takes every second, away from the umbrella"),
    dry: num(2.1, 0.5, 6, "Metres around the umbrella where it does not rain"),
    ride: num(7.5, 1, 30, "Seconds on the back of a bicycle"),
    bells: num(3.4, 1, 10, "Seconds between the bells and the barriers of the railway"),
    train: num(4.6, 1, 15, "Seconds that the barriers are down"),
    food: num(34, 0, 100, "What a sandwich does for your legs. Dogs like them too"),
    bag: num(2, 0, 6, "How many things you can carry in your pockets"),
    mirror: bool(false, "Left is right and right is left, for people and not for bots"),
  },
  bus: {
    gap: num(13, 4, 60, "It never drives further behind the last one than this"),
    start: num(20, 5, 60, "How far behind it starts"),
    shove: num(9, 0, 30, "How far it pushes you with a warning"),
    pause: num(2.4, 0, 10, "Seconds it stands still after that"),
    mercy: num(4, 0, 15, "Seconds in which it cannot get you again"),
    hurry: num(0.085, 0, 0.3, "How much faster it goes for everybody who should be out by now"),
    hearts: num(2, 0, 5, "How many hearts you can have. A heart is one time that the driver looks away"),
    last: num(1.75, 1, 4, "Speed at the snack bar, compared to the start"),
  },
  view: {
    height: num(4.6, 2, 20, "How high the camera is"),
    back: num(7.6, 3, 30, "How far behind you it is"),
    follow: num(6, 1, 20),
    fog: num(1, 0.2, 3, "Higher = you see less far"),
    shake: num(1, 0, 4),
    particles: num(1, 0, 3),
    volume: num(0.5, 0, 1),
  },
  bots: {
    name: text("New difficulty"),
    skill: num(0.7, 0, 1, "How well they walk"),
    reaction: num(0.2, 0.05, 1.5, "Seconds between decisions"),
  },
  classes: { name: text("Walker") },
  skins: SKIN_FIELDS,
  levels: {
    name: text("New road"),
    moments: text("hill,bridge,tunnel,dog,storm,fork,gap,piano,cows,mud,rain,crossing,station,kebab,bike", "What can happen here. Twice is more often"),
    plants: pick("field", ["field", "forest", "coast"]),
    skyColor: color("#3d4470", "The sky above you"),
    glowColor: color("#ff9a5a", "The sky around the sun, and the fog"),
    sunColor: color("#ffc27a"),
    grassColor: color("#6f7a4a"),
    roadColor: color("#5b5763"),
    treeColor: color("#3f5240"),
  },
  modes: {
    ...MODE_FIELDS,
    about: text("", "Shown in the menu"),
    parts: num(22, 1, 60, "Parts of the road before the last stretch"),
    stops: num(5, 0, 20, "A bus stop to rest after every so many parts. 0 = none"),
    back: bool(true, "At a bus stop somebody gets off the bus and walks on"),
    warnings: num(3, 1, 9, "Whoever gets this many has to get on the bus"),
    faster: num(0.26, 0, 2, "How much faster the bus drives at the end of the road"),
    left: num(3, 1, 12, "How many people should be left for the last stretch. The driver keeps an eye on it"),
    stretch: num(260, 40, 900, "Length of the last stretch"),
  },
} as const satisfies Record<string, Record<string, Field>>;
export type Spec = typeof SPEC;
export type Group = keyof Spec;
export type Entry<G extends Group> = G extends "skins" ? SkinDef : EntryOf<Spec[G]>;
export type Content = { [G in Group]: Record<string, Entry<G>> };
/** Groups that always have exactly one entry, called "main". */
export const SINGLES = ["world", "bus", "view"] as const;
export type World = Entry<"world">;
