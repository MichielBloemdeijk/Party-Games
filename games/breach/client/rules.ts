import type { HelpPart } from "../../../core/client/help.ts";
import type { BreachState } from "../schema.ts";
import type { Content } from "../spec.ts";
import { say, skinOf } from "./skins.ts";

const time = (s: number) => (s < 100 ? `${Math.round(s)} seconds` : `${Math.round(s / 30) / 2} minutes`);
/** How to play, with the numbers of the settings and the words of the skin. */
export function rulesOf(c: Content, state: BreachState, touch = false): HelpPart[] {
  const m = c.modes[state.mode] ?? Object.values(c.modes)[0], R = c.world.main, teams = Math.floor(m.teams), shared = R.materials === "shared", level = c.levels[state.level] ?? Object.values(c.levels)[0];
  const parts: HelpPart[] = [
    ["Before the wall falls", [
      `${["Two", "Three", "Four"][teams - 2]} clans, one mountain, and ${teams > 2 ? "walls" : "a wall"} in between. You have <b>${time(m.prepare)}</b> to get ready, and can't see what the others do.`,
      `<b>Dig</b> by ${touch ? "pushing the right stick all the way" : "holding the left mouse button"}. What you find goes into your <b>bag</b>. Bring it home, to the core or the forge, to use it. ${shared ? "It is for your whole clan." : "It is yours to spend."} Who is knocked out drops the bag, so do you go home now, or dig a bit more?`,
      "<b>The best stuff is far from home</b>: iron towards the wall, gems next to it and in the corners. You only see it once you dig close to it.",
      `${touch ? "Tap the hammer" : "Press <b>E</b>"} to open the wheel. <b>Forge</b> close to your forge. ${R.gear === "shared" ? "A better pickaxe, sword, bow or armour is for your whole clan." : "What you forge is only for you."} <b>Build</b> anywhere: ${touch ? "tap" : "click"} where it goes. Your own buildings let your clan through.`,
      "<b>Red kegs are full of powder.</b> Hit one and run. It blows a hole in the rock, and in whoever stands next to it.",
      ...(R.events === "off" ? [] : [`<b>Surprises.</b> ${[R.events !== "vein" && "An earthquake opens new tunnels.", R.events !== "quake" && "A gem vein appears, and flashes on your map."].filter(Boolean).join(" ")} Every clan gets the same.`]),
      ...(level.streams >= 1 || level.pools >= 1 ? ["<b>Lava burns.</b> Walk or dig around it, <b>dash</b> over it, or put a <b>barricade</b> on it. That makes a bridge for everybody, until a bomb hits it."] : []),
      `<b>Listen.</b> Knocking on the wall means that somebody digs right behind it. A <b>peek</b> shows their whole side for a moment.`,
    ]],
    ["After that", [
      `<b>Destroy ${teams > 2 ? "the other cores" : "their core"}.</b> As long as a core stands, that clan comes back after ${time(R.respawn)}. When it breaks, they all come back one last time, and hit much harder. After that, who falls stays a ghost.`,
      "Knocked out? Tap a name to send your ghost. Cheer a teammate or boo a rival. Neither does damage.",
      "<b>The last clan standing</b> takes the round. There is treasure where the wall was.",
      `${touch ? "The right stick also swings your sword. Tap the button of your bow or bomb for the closest enemy it can reach, or drag it to aim: a line shows where it goes." : "The left mouse button also swings your sword, the right one shoots your bow, and Q throws a bomb."} Bombs go over rock, and blow up walls and turrets.`,
      `<b>The last stand</b> starts after ${time(m.fight)} of fighting. Whoever waits to come back does so one last time, and then all cores go out. The cave comes down from the outside to the middle, so stay out of the red.`,
      `Out of trouble for ${R.healAfter} seconds? Then you heal.`,
    ]],
    touch ? ["On a phone", ["<b>Left thumb</b> walks. <b>Right thumb</b> aims, and digs and fights when you push further.", "Leave this page for long, or lock your phone, and you are out until you come back."]]
      : ["Keys", ["<b>WASD</b> walk, <b>Space</b> dash, <b>left mouse button</b> dig and fight, <b>right mouse button</b> bow, <b>Q</b> bomb, <b>E</b> or <b>1 to 9</b> forge and build, <b>scroll</b> to zoom."]],
  ];
  return parts.map(([title, items]) => [say(skinOf(c), title), items.map((t) => say(skinOf(c), t))]);
}
