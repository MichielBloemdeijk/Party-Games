import { hint, orMouse, walkHint } from "../../../core/client/pad.ts";
import type { HelpPart } from "../../../core/client/help.ts";
import type { HeistState } from "../schema.ts";
import type { Content } from "../spec.ts";
import { pictures } from "./pictures.ts";

const part = (n: number) => `${Math.round(n * 100)}%`;

/** Before crews are dealt, explain both kinds of car. During a robbery, lead with yours. */
export function rulesOf(c: Content, state: HeistState, touch = false, me = ""): HelpPart[] {
  const m = c.modes[state.mode] ?? Object.values(c.modes)[0], r = c.world.main;
  const team = state.players.get(me)?.team, car = state.phase !== "lobby" && team ? state.cars[team - 1] : undefined;
  const duo = car?.duo ?? (state.players.size === 2 || state.players.size === 4 || [...state.players.values()].filter((p) => !p.bot).length === 2);
  const move = touch ? "the left stick" : walkHint();
  const act = (label: string) => `<b>${touch ? label : hint("Space")}</b>`;
  const dash = (label: string) => `<b>${touch ? label : hint("Shift")}</b>`;
  const other = (label: string) => `<b>${touch ? label : hint("Q")}</b>`;
  const map = touch ? "Tap the map" : `Press <b>${hint("M")}</b>`;
  const partners = [
    `<b>First in drives.</b> While parked, press ${act("Cover")} to free your partner and keep guards away for ${r.cover}s. Both in? You leave together right away.`,
    r.pickup ? `After ${r.pickup}s the driver rolls out alone. Bring your last bag to the <b>pickup bay</b> and press ${act("Zip in")} before the alarm ends.` : "Your partner’s seat stays reserved until the alarm ends.",
    `Missed the car? ${r.shortcut ? `Use ${other("Shortcut")} to cut ahead. ` : ""}Hold ${act("Climb in")} as it passes to take your seat.`,
  ];
  const contest = [
    "Crews of three or more are <b>one seat short</b>. You can board any car with unreserved seats.",
    `<b>Outside?</b> Hold ${act("Pull")} at a full car to pull someone out and take their seat. Extra hands speed it up.`,
    `<b>Inside?</b> Hold ${act("Brace")} to resist a pull. Press ${dash("Kick")} to send the attackers flying. Wait for it to recharge before kicking again.`,
    "Your belt loosens over time. Load loot during the alarm for a tighter belt.",
  ];
  return [
    ["How to play", [
      pictures(duo),
      `Move with <b>${move}</b>. Press ${act("Grab")} near loot. Carry it to your car to load it. Lift big prizes together.`,
      car ? (duo ? `At the alarm, press ${act("Get in")} at your car. First in steers into gold. Second opens gates.` : `Press ${act("Get in")} to board. Full? Hold ${act("Pull")} to pull someone out. Inside, hold ${act("Brace")} or press ${dash("Kick")} to kick attackers away.`) :
        `At the alarm, press ${act("Get in")} at your car. Pairs clear gates together. Larger crews fight for seats.`,
      `${map} to find your <b>gold key</b>. Walk over it, then use ${act("Unlock")} at any lock.`,
    ]],
    [duo ? "Escape together" : "The last seat", [
      `Loot for up to <b>${Math.round(m.quiet)}s</b>. Noise sets off the alarm early. You then have up to <b>${Math.round(m.getaway)}s</b> to press ${act("Get in")} at your car.`,
      ...(duo ? partners : contest),
      `Press ${other("Get out")} to leave a parked car. Empty cars lose all their loot.`,
    ]],
    ["The chase", [
      ...(duo ? [
        `<b>Driver</b> · Tap ${act("Switch")} to follow the gold arrows. Stay in lane until you pass the gate. Dodge bins between gates.`,
        `<b>Lookout</b> · Press ${other("Open")} when you see <b>Open now!</b> Throw junk at the police with ${act("Throw")}. Press ${dash("Guard")} just before a hit to protect the loot.`,
        `Driving alone? Steer with <b>${move}</b> and use ${other("Open")} and ${act("Throw")} until your partner joins.`,
      ] : [
        `Steer with <b>${move}</b>. Follow the gold arrows. Press ${other("Open")} when lined up and stay there until you pass the gate.`,
        `Dodge bins. Press ${act("Throw")} to throw junk at the police. Hits cost you loot.`,
      ]),
      ...(!duo && r.bumpers ? [
        `<b>Missed a seat?</b> Get behind a car and press ${act("Hold on")} to grab the bumper. Lean with <b>${move}</b> to avoid bins. Press ${act("Brace")} just before a hit to stay on.`,
        `From a seat, press ${dash("Kick")} to kick riders off your bumper.`,
      ] : []),
      ...(!duo ? [`On foot, pick up spilled loot or press ${act("Cone")} to throw cones.${r.shortcut ? ` Far from any car? Use ${other("Shortcut")} once to cut ahead of the richest car.` : ""}`] : []),
      "Once your car clears the roadblock, you’re safe.",
    ]],
    ["Keys and loot", [
      `${map} to find your <b>master key</b>. Anyone in your crew can collect it. Each of you can then use ${act("Unlock")} at every lock for this robbery, including the vault.`,
      `Without the key, press ${act("Pick lock")} and stand still. Picking together is quicker. Dashing into a lock is loud.`,
      `The <b>star</b> marks the prize. Press ${other("Whistle")} to call for help with heavy loot. ${dash("Heave")} gives a push. Hitting walls costs money.`,
      `${touch ? "Tap the car total" : `Press <b>${hint("I")}</b>`} to see who’s in the car and what you’ve loaded.`,
      `Press ${act("Steal")} at a rival car and stay close for ${r.stealTime}s. The crew gets a warning. Giving fresh loot to another crew earns a ${part(r.tip)} tip.`,
    ]],
    ["Guards and controls", [
      touch ? "The left stick moves you. Read the buttons on the right to see what you can do right now." :
        `<b>${orMouse("Space", "left click")}</b> to grab, drop or interact. <b>${orMouse("Shift", "right click")}</b> to dash, throw or heave. ${other("Whistle")} to whistle.`,
      `Step out of the light, lure guards away with ${other("Whistle")}, or dash into them with ${dash("Dash")}. If caught, tap any button quickly or have a friend free you.`,
      "Wait for red beams to go dark. The <b>fuse box</b> disables cameras and lasers. The <b>red phone</b> sends guards to the richest other crew.",
    ]],
    ["Payday", [
      duo ? "<b>Escape together.</b> Driver and lookout each earn a full share and the usual bonus for what they carried." : "You get a full share of the car you escape in.",
      `Each gate pays <b>$${r.gateCash}k + ${part(r.cleanGate)}</b> of the loot on board. Crash and lose ${part(r.gateLoss)} of your loot. Gate cash stays safe.`,
      `${r.bumpers ? `A bumper pays ${part(r.bumperShare)} of a share. ` : ""}If your crew leaves you behind, you get ${part(r.leftShare)} of a share.`,
      `You also earn ${part(r.carryShare)} of the value you carried if that loot escapes. Helpers split this bonus. Being left behind cuts your bonus to ${part(r.leftCarry)}.`,
      Math.floor(m.heists) > 1 ? `Your earnings add up over ${Math.floor(m.heists)} robberies${r.crews === "mix" ? " with changing crews" : ""}. The richest thief wins.` : "The richest thief wins.",
    ]],
  ];
}
