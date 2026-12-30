import { SKINS } from "../../core/shared/common.ts";
import { createStore } from "../../core/shared/store.ts";
import { SINGLES, SPEC, type Content, type Entry, type Group } from "./spec.ts";

/** A minigame is one round, and always ends with a complete order. */
const mini = { winBy: "kos", winsNeeded: 1, countdown: 9, resultsTime: 4.5 } as const;

/** Built-in content. Anything left out uses the default from spec.ts. */
export const LIBRARY: { [G in Group]: Record<string, Partial<Entry<G>>> } = {
  world: { main: {} },
  view: { main: {} },
  bots: {
    easy: { name: "Easy", skill: 0.35, reaction: 0.4, delay: 0.42, slip: 0.22, wobble: 0.3 },
    normal: { name: "Normal", skill: 0.6, reaction: 0.24, delay: 0.32, slip: 0.12, wobble: 0.18 },
    hard: { name: "Hard", skill: 0.85, reaction: 0.16, delay: 0.24, slip: 0.05, wobble: 0.08 },
  },
  rocket: { main: {} },
  bitterbal: { main: {} },
  magnets: { main: {} },
  sheep: { main: {} },
  airlock: { main: {} },
  chairs: { main: {} },
  chute: { main: {} },
  blanket: { main: {} },
  cheers: { main: {} },
  tiles: { main: {} },
  behind: { main: {} },
  midnight: { main: {} },
  walkies: { main: {} },
  shade: { main: {} },
  swapshot: { main: {} },
  photo: { main: {} },
  lift: { main: {} },
  tooslow: { main: {} },
  date: { main: {} },
  classes: { player: { name: "Player" } },
  levels: {
    normal: { name: "Normal" },
    small: { name: "Small", size: 0.82 },
    big: { name: "Big", size: 1.22 },
  },
  modes: {
    rocket: { ...mini, name: "Rocket Night", game: "rocket", about: "There is a lit rocket on your back. Run into somebody to pass it on, or fly into them with it.", floorColor: "#7d6f8f", edgeColor: "#4a4163", skyColor: "#2a2c5c" },
    bitterbal: { ...mini, name: "The Last Bitterbal", game: "bitterbal", about: "Wait until one is ripe, grab it, and hold to eat it before somebody runs it out of your hands. Two hands on one, and both burn.", floorColor: "#c9d4e6", edgeColor: "#7a4a2a", skyColor: "#6b2f35" },
    magnets: { ...mini, name: "Magnets", game: "magnets", about: "Red + and blue − pull together. Let your ring fill. When the gold arrow appears, flip to throw that rival off.", floorColor: "#8d98ab", edgeColor: "#4b5468", skyColor: "#3b3f52" },
    sheep: { ...mini, name: "Armed Sheep", game: "sheep", about: "The sheep have the shotguns. Sneak up from behind and scare one: it shoots whoever it is staring at.", floorColor: "#86c06a", edgeColor: "#6b4a30", skyColor: "#8fc7e8" },
    airlock: { ...mini, name: "Airlock", game: "airlock", about: "The door opens. Hold on to a bar, or to somebody who does. And kick them off yours.", floorColor: "#7c8799", edgeColor: "#495366", skyColor: "#141830" },
    chairs: { ...mini, name: "Fire Extinguisher Grand Prix", game: "chairs", about: "Race through the office on a chair by spraying backwards. Half of you go the other way around. Miss them by a hair and you get foam.", floorColor: "#c99a6e", edgeColor: "#3b5a8c", skyColor: "#2a2f78" },
    chute: { ...mini, name: "Let Go of Me", game: "chute", about: "Open your parachute as late as you dare, and land on the target. You can't open while somebody holds you.", floorColor: "#8fc25a", edgeColor: "#6b4a30", skyColor: "#b4dcf0" },
    blanket: { ...mini, name: "One Blanket", game: "blanket", about: "The blanket is too small. Pull it your way, but lie still when the door creaks. Cold feet make them jump.", floorColor: "#8a5f48", edgeColor: "#46588f", skyColor: "#1c2348" },
    cheers: { ...mini, name: "Cheers", game: "cheers", about: "Hold Pour at the bar. Take one beer or keep pouring for a bigger order. Follow the arrow to serve. Hold Steady in crowds to spill less. Score the most points to win.", floorColor: "#b9794a", edgeColor: "#6b3f28", skyColor: "#3a2430" },
    tiles: { ...mini, name: "Your Floor, My Screen", game: "tiles", about: "A bridge of glass. You see whose trap every tile is, but never your own. Count, ask, remember, and be early at the gates. Shout NO to warn the others. Or to fool them.", floorColor: "#8fc4ff", edgeColor: "#ff4f9a", skyColor: "#2b2f63" },
    behind: { ...mini, name: "Behind You", game: "behind", about: "Grab gold. A ghost follows you, and everybody sees it except you. Look back when it is close. Do you believe the others?", floorColor: "#6b4a5a", edgeColor: "#2f6a63", skyColor: "#231a3c" },
    midnight: { ...mini, name: "Midnight", game: "midnight", about: "All rockets go off at once. Turn them at the others, get out of the lines, and throw snowballs.", floorColor: "#e8eef6", edgeColor: "#7f93b5", skyColor: "#141a3c" },
    walkies: { ...mini, name: "Walkies", game: "walkies", about: "Everybody has a dog. Throw sausages, so that the dogs of the others pull them into a hole. A point for every fall.", floorColor: "#a8b04a", edgeColor: "#cdbda0", skyColor: "#f3d9ac" },
    shade: { ...mini, name: "Shade", game: "shade", about: "The sun is much too hot. Stand in the shadow of a parasol, or of somebody else.", floorColor: "#f2c878", edgeColor: "#c98d4a", skyColor: "#ffb86b" },
    swapshot: { ...mini, name: "Swap Shot", game: "swapshot", about: "Your gun swaps you with whoever you hit. Falling? Shoot somebody, and they fall instead.", floorColor: "#9ab8e6", edgeColor: "#56709f", skyColor: "#1b2350" },
    photo: { ...mini, name: "Group Photo", game: "photo", about: "The photographer wants something else in every picture: a pile of people, a jump, just you, or nobody at all. Be ready at the flash!", floorColor: "#c98f5a", edgeColor: "#d8455a", skyColor: "#7a3f9e" },
    lift: { ...mini, name: "One Too Many", game: "lift", about: "Get on before the bell. One too many and the lift drops. A suitcase counts too, so kick one in, or jump off in time.", floorColor: "#d8c39a", edgeColor: "#8a6f4d", skyColor: "#4b5d7a" },
    date: { ...mini, name: "Second Date", game: "date", about: "Charm the guests. Walk to a reply and send it. A less popular good answer earns extra hearts. Impress the same guest twice for a second date. One rose doubles a reply!", floorColor: "#e95d72", edgeColor: "#ffc46b", skyColor: "#523767" },
    tooslow: { ...mini, name: "Too Slow", game: "tooslow", about: "Meet somebody for a high five with an enormous hand. Or pull it back at the last moment. But liars get a red nose, and everybody may slap that.", floorColor: "#cdb48e", edgeColor: "#c93f4e", skyColor: "#4a2f6e" },
  },
  skins: SKINS,
};

export const store = createStore<Content>(SPEC, LIBRARY, SINGLES);
export const { defaultContent } = store;
