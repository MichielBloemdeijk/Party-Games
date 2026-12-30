import type { HelpPart } from "../../../core/client/help.ts";
import { hint, padOn, walkHint } from "../../../core/client/pad.ts";
import { teamsIn } from "../../../core/shared/split.ts";
import type { BreachState } from "../schema.ts";
import type { Content } from "../spec.ts";
import { bowHint, digHint } from "./controls.ts";
import { say, skinOf } from "./skins.ts";

const time = (s: number) => (s < 100 ? `${Math.round(s)} seconds` : `${Math.round(s / 30) / 2} minutes`);
/** How to play, with the numbers of the settings and the words of the skin. */
export function rulesOf(c: Content, state: BreachState, touch = false): HelpPart[] {
  const m = c.modes[state.mode] ?? Object.values(c.modes)[0], R = c.world.main, teams = teamsIn(m, state.split), shared = R.materials === "shared", level = c.levels[state.level] ?? Object.values(c.levels)[0];
  const parts: HelpPart[] = [
    ["Before the wall falls", [
      `You have <b>${time(m.prepare)}</b>. <b>Dig</b> by ${touch ? "pushing the right stick all the way" : padOn() ? `holding <b>${digHint()}</b>` : "holding the left mouse button"}, and bring your <b>bag</b> home to the core or the forge. ${shared ? "It is for your whole clan." : "It is yours to spend."} Knocked out? Then you drop it.${R.bagMore ? " A better pickaxe comes with a bigger bag." : ""}`,
      ...(R.cartLoad >= 1 ? [
        `<b>The mine cart</b> takes your bag too, up to ${Math.floor(R.cartLoad)}. Dig along the old rails and it follows. <b>Walk into it</b> towards home, and it brings everything home by itself.`,
        `<b>Ride it</b>: ${touch ? "dash" : `press <b>${hint("Space")}</b> to dash`} into the cart when <b>Ride</b> shows above it, and steer along the rails. Another dash takes you out.`,
      ] : []),
      "<b>The best stuff is far from home</b>: iron towards the wall, gems next to it and in the corners.",
      `${touch ? "Tap the hammer" : `Press <b>${hint("E")}</b>`} for the wheel. ${!touch && padOn() ? `Point with the right stick and press <b>${digHint()}</b>, or <b>${bowHint()}</b> to cancel.` : "Hold to preview, release to choose, or slide to the middle to cancel."} <b>Forge</b> close to your forge${R.gear === "shared" ? ", for your whole clan" : ", for yourself"}. To <b>build</b>, ${touch ? "tap a nearby tile" : padOn() ? `aim at a nearby tile and press <b>${digHint()}</b>` : "click a nearby tile"}. Keep turrets off your own rails.`,
      "<b>Red kegs</b> are full of powder. Hit one and run. <b>Bombs</b> blow up rock too, best when you throw them right into it.",
      ...(R.events === "off" ? [] : [`<b>Surprises.</b> ${[R.events !== "vein" && "An earthquake opens new tunnels.", R.events !== "quake" && "A gem vein flashes on your map."].filter(Boolean).join(" ")} Every clan gets the same.`]),
      ...(level.streams >= 1 || level.pools >= 1 ? ["<b>Lava burns.</b> <b>Dash</b> over it, or put a <b>barricade</b> on it as a bridge."] : []),
      "<b>Knocking</b> on the wall means that somebody digs right behind it. A <b>peek</b> shows their whole side for a moment.",
    ]],
    ["After that", [
      `<b>Destroy ${teams > 2 ? "the other cores" : "their core"}.</b> As long as a core stands, that clan comes back after ${time(R.respawn)}. Without it, everybody has ${Math.floor(R.lastLives)} lives left.`,
      `Every third of a core that you break <b>heals your clan</b> and drops loot.${R.coreLives >= 1 ? ` Whoever breaks the last bit gives their whole clan <b>${Math.floor(R.coreLives) === 1 ? "an extra life" : `${Math.floor(R.coreLives)} extra lives`}</b> in the last stand.` : ""}`,
      ...(R.cartLoad >= 1 ? ["<b>Rob their cart</b> by standing next to it. A cart with somebody in it can't be robbed, and it runs over whoever is in the way. Hit them with your sword or a bomb to throw them out, or block the rails with a barricade."] : []),
      `<b>The last stand</b> starts after ${time(m.fight)}: all cores go out and the cave comes down, from the outside to the middle. A core that is still whole gives its clan more lives, so hit it before that.`,
      `${touch ? "The right stick also swings your sword. Tap bow or bomb for the closest enemy, or drag it to aim." : padOn() ? `<b>${digHint()}</b> also swings your sword, <b>${bowHint()}</b> shoots your bow, and <b>${hint("Q")}</b> throws a bomb.` : `The left mouse button also swings your sword, the right one shoots your bow, and ${hint("Q")} throws a bomb.`} Shooting slows you down. Dash out of red circles, even your own.`,
      "<b>A strong fort</b> takes a few raids, or patience: arrows reach further than turrets and slowly break them, and three bombs take out a turret. The core you break with your pickaxe.",
      "<b>Nobody walks, hits or shoots through a barricade</b>, also not through their own. Bombs go over it, and so do the arrows of your own turrets. A few swings open your own.",
      `Out of trouble for ${R.healAfter} seconds? Then you heal. Out for good? Your ghost can cheer and boo.`,
      "<b>Whoever glows white</b> can't be hurt yet: they only just came back, or the wall has only just come down.",
      "<b>The last clan standing</b> takes the round.",
    ]],
    touch ? ["On a phone", ["<b>Left thumb</b> walks. <b>Right thumb</b> aims, and digs and fights when you push further."]]
      : padOn() ? ["Buttons", [`<b>Left stick</b> to walk, <b>right stick</b> to aim, <b>${digHint()}</b> to dig and fight, <b>${bowHint()}</b> bow, <b>${hint("Q")}</b> bomb, <b>${hint("Space")}</b> dash, <b>${hint("E")}</b> forge and build, <b>${hint("Z")}</b> to zoom.`, "Push the right stick further to throw a bomb further."]]
      : ["Keys", [`<b>${walkHint()}</b> walk, <b>${hint("Space")}</b> dash, <b>left mouse button</b> dig and fight, <b>right mouse button</b> bow, <b>${hint("Q")}</b> bomb, <b>${hint("E")}</b> or <b>1 to 9</b> forge and build, <b>scroll</b> or <b>${hint("Z")}</b> to zoom.`]],
  ];
  return parts.map(([title, items]) => [say(skinOf(c), title), items.map((t) => say(skinOf(c), t))]);
}
