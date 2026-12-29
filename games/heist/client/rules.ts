import { hint, orMouse, padOn, walkHint } from "../../../core/client/pad.ts";
import type { HelpPart } from "../../../core/client/help.ts";
import type { HeistState } from "../schema.ts";
import type { Content } from "../spec.ts";
import { THREE_PICTURES } from "./pictures.ts";

const part = (n: number) => `${Math.round(n * 100)}%`;
/** How to play, with the numbers of the settings. */
export function rulesOf(c: Content, state: HeistState, touch = false): HelpPart[] {
  const m = c.modes[state.mode] ?? Object.values(c.modes)[0], R = c.world.main, n = Math.floor(m.heists), big = Object.values(c.loot).filter((l) => l.people > 1).slice(0, 3).map((l) => l.name.split(",")[0].toLowerCase()).join(", a ");
  const more: HelpPart[] = [
    ["Rob the place", [
      `You and your crew have <b>${Math.round(m.quiet)} seconds</b> to carry whatever you can to <b>the car in your colour</b>. Loot that comes close goes in by itself.`,
      `<b>Big things need friends.</b> A ${big}: everybody who holds on helps to pull. Walls make dents, dents cost money, and guards hear it.`,
      "<b>Locked doors</b> open by picking them, quicker together. Or dash into them, which is quick and very loud. The best stuff is in the <b>vault</b>.",
      `<b>Guards</b> need a moment to be sure. Get out of the light, whistle to send them somewhere else, or dash into their back. Caught? ${touch ? "Tap" : "Press"} any button quickly to wriggle out, or let a friend free you. You are never out.`,
      "<b>The red telephone</b> sends the guards to the richest other crew. <b>The fuse box</b> turns off the cameras and the lasers. The goose is angry with everybody.",
      "<b>Red beams</b> go on and off. Walk through while they are off, or everybody hears it. Dash into a <b>desk</b> and it breaks, which is loud, and sometimes there is money in it.",
      "<b>The star</b> marks the one big thing that every crew wants. You see who drags it, and you can grab hold of it too.",
      `<b>Steal</b> at another car. Stay close for ${R.stealTime}s. Their crew gets a warning and the horn alerts guards. Give fresh loot for a ${part(R.tip)} tip. No tips on stolen goods.`,
    ]],
    ["One seat too few", [
      `At the <b>alarm</b>, or sooner with too much noise, you have <b>${Math.round(m.getaway)} seconds</b> to get in a car. Every car has one seat less than its crew, and any car will do.`,
      "All seats taken? <b>Pull</b> somebody out: press fast, and quicker together. Whoever is pulled can <b>hold tight</b>, and everybody in a seat can <b>kick</b>.",
      "A <b>belt</b> gets looser all the time, so sitting down early is risky. Whoever brings loot during the alarm gets a tight belt.",
      `Too late? <b>Hold on to a bumper</b> and stay away from the bins, for ${part(R.bumperShare)} of the loot. Or stay behind as a guard, and throw traffic cones at everybody.`,
      "On the road, <b>steer</b> around the bins and <b>throw</b> things at the police. Past the roadblock, you are safe!",
      ...(R.shortcut ? [`On foot on an empty road? ${touch ? "Tap <b>Shortcut</b>" : `Press <b>${hint("Q")}</b>`} once to get ahead of the richest car still in town.`] : []),
      "A car without anybody in it stays, with all of its loot.",
    ]],
    ["Money", [
      `What is in a car is shared by its crew. A seat pays the full part, a bumper ${part(R.bumperShare)}, and staying behind ${part(R.leftShare)}.`,
      `Whoever <b>carried</b> something gets ${part(R.carryShare)} of its value on top, when that car gets away.`,
      n > 1 ? `<b>${n} robberies</b>, ${R.crews === "mix" ? "each with new crews" : "with the same crew"}. Your own money adds up, and the richest thief wins.` : "The richest thief wins.",
    ]],
    touch ? ["On a phone", ["<b>Left thumb</b> walks. <b>The big button</b> does whatever it says. The others dash, throw and whistle."]]
      : [padOn() ? "Buttons" : "Keys", [`<b>${walkHint()}</b> to walk, <b>${orMouse("Space", "left mouse button")}</b> for what the screen says, <b>${orMouse("Shift", "right mouse button")}</b> to dash, throw or push hard, <b>${hint("Q")}</b> to whistle.`]],
  ];
  // Three pictures are enough to start. Whoever wants to know everything opens the rest.
  return [["How to play", [THREE_PICTURES,
    touch ? "<b>Left thumb</b> walks. <b>The big button</b> does what it says." : `<b>${walkHint()}</b> to walk. <b>${hint("Space")}</b> does what the screen says.`,
    `${touch ? "Tap the map" : `Press <b>${hint("M")}</b>`} to find your <b>master key</b>. Walk over it. Everyone in your crew can unlock every door, including the vault.`,
    `<details><summary>More</summary>${more.map(([title, items]) => `<h2>${title}</h2><ul>${items.map((t) => `<li>${t}</li>`).join("")}</ul>`).join("")}</details>`]]];
}
