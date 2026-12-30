import { hint, padOn, walkHint } from "../../../core/client/pad.ts";
import type { HelpPart } from "../../../core/client/help.ts";
import type { Player } from "../schema.ts";
import { BLOW_RANGE, type Content } from "../spec.ts";

/** A regular hoot can sound again before the ship's horn can shake off a thief. */
export function theftWarning(c: Content, self: Player, thief: Player | undefined, touch: boolean): string {
  const ready = c.gear[self.gear]?.horn && !self.honkCd && !self.gearCd;
  if (!ready || !thief || Math.hypot(self.x - thief.x, self.y - thief.y) > BLOW_RANGE) return "is stealing it! Boost!";
  return touch ? "is stealing it! Hoot!" : `is stealing it! Hoot (${hint("E")})!`;
}

/** The text of the window that explains the game. */
export function rulesOf(c: Content, touch: boolean): HelpPart[] {
  const R = c.world.main, keys = touch
    ? ["Left thumb: steer. As long as it is down you drive.", "<b>Back</b>: brake, and then go backwards. Pulling your thumb down does the same.", "<b>Hitch</b>, <b>Boost</b> and <b>Hoot</b> are on the right."]
    : [padOn() ? `<kbd>Left stick</kbd> steer and drive. Pull it down, or hold <kbd>${hint("S")}</kbd>, to brake and go backwards.` : `<kbd>${hint("W")}</kbd> gas, <kbd>${hint("S")}</kbd> brake and go backwards, <kbd>${walkHint("AD")}</kbd> steer. The arrow keys work too.`, `<kbd>${hint("Space")}</kbd> hitch a load, steal one, or leave yours. <kbd>${hint("Shift")}</kbd> boost, <kbd>${hint("E")}</kbd> hoot.`];
  return [
    ["How to play", ["Hitch a load, follow the arrows, and bring it home in one piece. Most money wins.", `Back it into a bay for more: a perfect parking pays ${R.perfect} times as much. No patience? Press the hitch button in the yard and get half.`, "Drive next to somebody and press the hitch button to steal what they pull. Every time a load is stolen it is worth more.", ...keys]],
    ["What you carry", Object.values(c.loads).filter((l) => l.often > 0).map((l) => `<b>${l.name}</b>: ${l.says}.`)],
    ["On the way", [
      "<b>HUNGRY</b>: nobody brought anything there for a while, so it pays much more.",
      "Hitchhikers pay when you reach a yard. Slow down to pick them up, and do not bump them around.",
      "Hoot at geese, or one of them gets into your cab.",
      "The fastest past a speed camera gets money, and more when it is still theirs at the end of the shift.",
      "Between two shifts you can buy one thing for your truck.",
    ]],
  ];
}
