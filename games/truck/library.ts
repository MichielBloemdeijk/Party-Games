import { SKINS } from "../../core/shared/common.ts";
import { createStore } from "../../core/shared/store.ts";
import { SINGLES, SPEC, type Content, type Entry, type Group } from "./spec.ts";

/** Pudding Hills. README.md explains the words. */
const PUDDING = `
size 800 600 1
hill 290 70 190 31
hill 430 50 130 22
hill 620 50 150 15
hill 205 385 70 9
hill 590 410 80 9
hill 460 420 60 6
hill 50 190 80 12
hill 690 385 50 8
hill 560 215 55 7
hill 648 172 40 -7
water 26 : 500 135, 503 210, 498 300, 520 400, 515 512, 530 600
water 40 : 500 120, 500 150
water 110 : -100 594, 900 598
main 17 : harbour 130 462, . 205 482, m1 285 502, cross 395 506, . 478 504 7 bridge, . 556 502 7 bridge, . 625 494, mill 690 478
road 11 : harbour, . 72 425, . 66 340, town 118 272, . 130 208, . 196 186, . 262 176, . 272 130, . 206 118, . 196 74, . 262 58, hut 340 70, . 425 74, . 515 88, quarry 606 104, . 695 122, . 742 195, zoo 716 290, . 748 365, . 738 435, mill
road 11 : town, . 185 246, market 262 268, plaza 372 286, . 446 298 6 bridge, . 548 296 6 bridge, farm 630 300, zoo
road 11 : cross, . 384 440, . 392 360, plaza, . 366 205, . 336 150, hut
road 9 : farm, . 612 375, . 640 430, mill
dirt 8 : quarry, . 566 172, . 503 208 ford, . 436 232, plaza
dirt 8 : harbour, . 178 405, . 238 352, . 306 332, plaza
dirt 8 : quarry, . 641 158, . 652 228, farm
place harbour The_Harbour harbour right
place town Old_Pudding town left
place hut Thin_Air_Inn hut left
place market The_Market market right
place quarry The_Big_Hole quarry left
place zoo Knees_Zoo zoo left
place mill The_Soup_Works mill right
town 160 254 80 20
town 340 285 90 20
town 640 312 60 10
town 660 460 55 6
town 90 440 55 8
wood 190 90 130 130
wood 440 160 80 60
wood 230 420 70 50
wood 560 230 60 40
wood 460 420 60 45
wood 680 390 60 40
wood 50 180 70 45
wood 710 60 90 60
wood 600 420 70 40
wood 330 400 60 40
wood 320 440 90 30
wood 420 40 90 40
thing lighthouse 38 520
thing windmill 326 404 60
thing windmill 296 424 40
thing church 214 208 80
thing mast 392 46
thing tower 566 330 0
thing barn 446 352 100
thing silo 470 366 100
thing wheel 690 262 0
`;

/** The built-in content. Each entry lists only what differs from the defaults in spec.ts. */
export const LIBRARY: { [G in Group]: Record<string, Partial<Entry<G>>> } = {
  world: { main: {} },
  view: { main: {} },
  loads: {
    giraffe: { name: "Sleeping giraffe", says: "Shhh. No bumps, no hooting", looks: "giraffe", worth: 1.2, often: 1.2, moves: "side", swing: 2.6, calm: 0.3, reach: 0.75, spill: 0, least: 0.6, bursts: false, fragile: 0, trick: "sleeps", loadColor: "#e8b04a" },
    jelly: { name: "Tower of jelly", says: "It wobbles. Then it falls", looks: "jelly", worth: 1.2, pace: 0.86, pull: 0.75, moves: "side", swing: 3.4, calm: 0.17, reach: 0.72, spill: 0.09, fragile: 0.1, rough: 0.015, loadColor: "#ff5d8f" },
    piano: { name: "Piano without a brake", says: "It goes. It does not stop", looks: "piano", worth: 1.1, pace: 0.9, pull: 0.7, brakes: 0.3, heavy: 2.1, moves: "no", fragile: 0.16, trick: "chords", loadColor: "#26222e" },
    soup: { name: "Tank of soup", says: "Slosh. It pushes back", looks: "soup", worth: 1.2, pace: 0.84, heavy: 1.7, moves: "long", swing: 2.7, calm: 0.17, reach: 0.85, push: 4.5, spill: 0.12, fragile: 0.07, trick: "slick", loadColor: "#f08a3c" },
    wheel: { name: "Enormous wheel", says: "It wants to roll", looks: "wheel", worth: 1.2, pace: 1.02, pull: 0.6, brakes: 0.55, heavy: 2.6, follow: 0.5, moves: "side", swing: 2.2, calm: 0.28, reach: 0.7, push: 2, spill: 0.08, fragile: 0.06, loadColor: "#8a5a3a" },
    rockets: { name: "Box of fireworks", says: "Every bump is a party", looks: "rockets", worth: 1, often: 0.8, pace: 0.86, pull: 0.72, moves: "no", fragile: 0.1, trick: "bangs", loadColor: "#d8423c" },
    gold: { name: "The golden giraffe", says: "Everybody wants it", looks: "gold", worth: 1, often: 0, pace: 0.8, pull: 0.66, heavy: 1.5, moves: "no", fragile: 0.03, least: 0.5, bursts: false, trick: "gold", loadColor: "#ffc93c" },
  },
  gear: {
    ram: { name: "Cow catcher", says: "You push twice as hard", bump: 2.2, price: 80 },
    tank: { name: "Fizzy fuel", says: "Your boost lasts twice as long", boost: 2, price: 90 },
    tyres: { name: "Fresh rubber", says: "Faster through bends", grip: 1.22, price: 80 },
    magnet: { name: "Long arm", says: "Hitch and steal from further away", hook: 1.6, price: 60 },
    luck: { name: "Lucky duck", says: "Close shaves pay four times as much", tips: 4, price: 40 },
    engine: { name: "Bigger pipes", says: "Faster, and a lot louder", speed: 1.1, power: 1.25, price: 120 },
    horn: { name: "Ship's horn", says: "Your hoot blows others away, thieves first", horn: 6, price: 90 },
    leak: { name: "Leaky soup pot", says: "Every hoot leaves soup behind you", soup: true, price: 50 },
    pillow: { name: "Big pillow", says: "Your load feels half of every bump, and giraffes sleep on", soft: 0.5, price: 70 },
  },
  // They all drive the same. Only their faces are different.
  classes: {
    snout: { name: "Snout", about: "A long nose and a mouth full of chrome. Looks angry. Is not." },
    brick: { name: "Brick", about: "As tall as a house, and just as fast in the wind." },
    bubble: { name: "Bubble", about: "Everything is round. It has never been angry in its life." },
    tusk: { name: "Tusk", about: "Made for the mountain. The mountain was not asked." },
    loaf: { name: "Loaf", about: "Somebody lives in it. The stove is on." },
  },
  skins: SKINS,
  bots: {
    medium: { name: "Normal", skill: 0.6, speed: 0.95, mean: 0.55, think: 0.5 },
    easy: { name: "Easy", skill: 0.2, speed: 0.8, mean: 0.2, think: 0.9 },
    hard: { name: "Hard", skill: 1, speed: 1.1, mean: 0.35, think: 0.3 },
  },
  levels: {
    pudding: { name: "Pudding Hills", map: PUDDING.trim() },
  },
  modes: {
    evening: { name: "Three shifts", winBy: "kos", respawn: true, koTarget: 100, winsNeeded: 1, countdown: 9, resultsTime: 7 },
    shift: { name: "One shift", winBy: "kos", respawn: true, koTarget: 100, winsNeeded: 1, countdown: 9, resultsTime: 7, shifts: 1, shift: 130, order: "rush", goldAt: 40, shop: false },
  },
};

export const store = createStore<Content>(SPEC, LIBRARY, SINGLES);
export const defaultContent = (): Content => store.defaultContent();
