import { MODE_FIELDS, SKIN_FIELDS, practiceField, type SkinDef } from "../../core/shared/common.ts";
import { bool, color, num, pick, text, type EntryOf, type Field } from "../../core/shared/fields.ts";

// Distances are in metres, times in seconds. x goes to the front of the bus, y to its right side.
export const SPEC = {
  world: {
    practice: practiceField(60),
    run: num(5.4, 1, 15, "How fast people run"),
    accel: num(46, 2, 200, "How fast you get going. Low is ice"),
    brake: num(34, 1, 200, "How fast you stop. Low is ice"),
    ice: num(9, 1, 200, "How fast you get going in the ride with the icy floor"),
    size: num(1, 0.5, 2, "How big everybody is"),
    body: num(0.4, 0.1, 1, "Half the width of a body"),
    reach: num(1.15, 0.4, 3, "How close a pole or a button must be"),
    grip: num(2.4, 0.3, 20, "Seconds that a sweaty hand can hold on. It never slips while the bus brakes"),
    dry: num(1.7, 0.1, 20, "Seconds until a hand is dry again"),
    again: num(0.3, 0, 1, "How dry a hand must be to grab something again"),
    poles: num(0.62, 0, 2, "Poles for every person"),
    slip: num(0.4, 0, 3, "Seconds that you stumble when your hand slips off"),
    dash: num(10.5, 1, 30, "Speed of a shove"),
    dashTime: num(0.18, 0.05, 1),
    dashCooldown: num(1.5, 0.1, 10),
    dashMiss: num(0.5, 0, 3, "Seconds that you stumble when you hit nobody"),
    push: num(6.4, 0, 40, "How hard a shove is"),
    stun: num(0.4, 0, 3, "Seconds that you can do nothing after a shove"),
    tough: num(0.9, 0, 5, "Seconds that nobody can shove you again after that"),
    fly: num(0.8, 0.1, 4, "Seconds of flying when you are out"),
    hang: num(1.35, 0, 9, "Seconds above the bus after that, to choose where you drop"),
    glide: num(8, 1, 30, "How fast you steer there"),
    drop: num(0.95, 0, 4, "Whoever stands this close to where you land is knocked over"),
    away: num(2.5, 0, 10, "Nobody drops closer to a wheel than this"),
    mirror: bool(false, "Left is right and right is left, for people and not for bots"),
    cases: num(0.4, 0, 2, "Suitcases for every person. There are never less than two, unless this is 0"),
    carry: num(0.86, 0.2, 1.5, "How fast you walk with a suitcase, as a part of your own speed"),
    throw: num(14, 2, 40, "How fast a suitcase flies"),
    throwTime: num(0.62, 0.1, 3, "Seconds that it flies"),
    lost: num(3, 0.2, 30, "Seconds until another suitcase falls in when one is gone"),
    trip: num(4.2, 0, 30, "A suitcase that slides past you faster than this knocks you over"),
    // The road outside. Only what you see.
    speed: num(11, 0, 30, "How fast the bus drives"),
  },
  wheel: {
    pay: num(1.6, 0.2, 20, "Seconds at the wheel for one point"),
    few: num(1.3, 0.2, 10, "With two or three people it takes this many times longer"),
    seat: num(1.4, 0.5, 4, "How close you must be to take the wheel"),
    belt: num(2, 0, 5, "Seconds that nobody can pull out a new driver"),
    ring: num(1.3, 1, 2, "People at the wheel keep this many times more room between them than anywhere else, so that you can see who is who"),
    pull: num(1.6, 0.1, 5, "Seconds of pulling to get somebody out of the seat"),
    behind: num(1.4, 0, 3, "Somebody without points pulls this much faster than the leader"),
    load: num(1, 0.1, 6, "Seconds of driving straight ahead for the hardest swing"),
    least: num(0.3, 0, 1, "The wheel must be this full to swing at all"),
    start: num(0.45, 0, 1, "How full it is when you sit down"),
    warn: num(0.3, 0.05, 1, "Seconds between the wheel and the swing. This hides what the network needs"),
    swing: num(30, 0, 90, "How hard the bus throws everybody to the side"),
    swingTime: num(0.34, 0.05, 1),
    splat: num(4.6, 1, 30, "Whoever hits the side faster than this is stuck to it for a moment"),
    stuck: num(0.5, 0, 3),
    toss: num(0.65, 0.2, 2, "Seconds in the air when you are pulled out of the seat"),
  },
  bell: {
    rest: num(3.5, 0, 30, "Seconds between a stop and the next lit button, at the least"),
    late: num(10, 0, 60, "The same at the most. Nobody knows which it will be"),
    end: num(0.6, 0.1, 3, "At the end of a ride both of these are this many times as long"),
    warn: num(0.95, 0.1, 3, "Seconds between the bell and the brakes"),
    grace: num(0.25, 0, 1, "Seconds after that in which you can still grab a pole"),
    pull: num(30, 5, 90, "How hard the brakes throw you"),
    fastest: num(13, 3, 40, "How fast you slide through the bus"),
    driver: num(2, 0, 20, "Points for throwing out a driver"),
    each: num(1, 0, 20, "Points for everybody else you throw out"),
    first: num(1, 1, 50, "The most that a button gives as it lights up"),
    grow: num(0.8, 0.1, 20, "Seconds until it can give one point more. So waiting pays, until somebody else is there"),
    most: num(8, 1, 50, "One stop never gives more than this, however long you wait"),
    crown: num(3, 0, 50, "Points on top of that for throwing out whoever wears the crown"),
    final: num(2, 1, 9, "In the last ride a stop gives this many times as much. With only one ride: once the sides are gone"),
    luggage: num(1, 0, 20, "Points for throwing a driver out of the seat with a suitcase"),
    stay: num(1, 0, 20, "Points for whoever holds on through a stop"),
    shove: num(1, 0, 20, "Points for shoving somebody who flies out because of it"),
    memory: num(1.4, 0.2, 10, "Seconds that it is still your fault"),
    open: num(0.68, 0, 1, "From this part the sides of the bus are gone and two buttons light up"),
    crowd: num(9, 3, 99, "With this many people there is a longer bus with two wheels"),
  },
  view: {
    shake: num(1, 0, 4), particles: num(1, 0, 3), volume: num(0.5, 0, 1), fog: num(1, 0.2, 3, "Higher = you see less far"),
  },
  bots: {
    name: text("New difficulty"),
    skill: num(0.7, 0, 1, "How well they judge a race, and how patient they are"),
    reaction: num(0.28, 0.05, 1.5, "Seconds between decisions"),
  },
  classes: { name: text("Passenger") },
  skins: SKIN_FIELDS,
  levels: {
    name: text("New road"),
    moments: text("hill,bridge,road", "What the road looks like: road, hill, bridge, farm, crossing"),
    plants: pick("field", ["field", "forest", "coast"]),
    skyColor: color("#3d4470"), glowColor: color("#ff9a5a"), sunColor: color("#ffc27a"), grassColor: color("#6f7a4a"), roadColor: color("#5b5763"), treeColor: color("#3f5240"),
  },
  modes: {
    ...MODE_FIELDS,
    about: text("", "Shown in the menu"),
    rides: num(1, 1, 9, "Rides in one match. The points of all of them count"),
    longest: num(90, 20, 3600, "One ride never takes longer than this. With more time there are more rides"),
    pause: num(7, 2, 30, "Seconds between two rides"),
    twists: text("", "What can be different from the second ride on: ice, wheels, poles, open"),
  },
} as const satisfies Record<string, Record<string, Field>>;
export type Spec = typeof SPEC;
export type Group = keyof Spec;
export type Entry<G extends Group> = G extends "skins" ? SkinDef : EntryOf<Spec[G]>;
export type Content = { [G in Group]: Record<string, Entry<G>> };
/** Groups that always have exactly one entry, called "main". */
export const SINGLES = ["world", "wheel", "bell", "view"] as const;
export type World = Entry<"world">;
export type Rules = { W: World; D: Entry<"wheel">; B: Entry<"bell"> };
