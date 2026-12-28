import type { HelpPart } from "../../../core/client/help.ts";
import type { Content } from "../spec.ts";

/** The text of the window that explains the game. */
export function rulesOf(c: Content, touch: boolean): HelpPart[] {
  const R = c.world.main, keys = touch
    ? ["Left thumb: steer. As long as it is down you drive.", "<b>Back</b>: brake, and then go backwards. Pulling your thumb down does the same.", "<b>Hitch</b>, <b>Boost</b> and <b>Hoot</b> are on the right."]
    : ["<kbd>W</kbd> gas, <kbd>S</kbd> brake and go backwards, <kbd>A</kbd> <kbd>D</kbd> steer. The arrow keys work too.", "<kbd>Space</kbd> hitch a load, steal one, or leave yours. <kbd>Shift</kbd> boost, <kbd>E</kbd> hoot."];
  return [
    ["How to play", ["Hitch a load, follow the arrows, and bring it home in one piece. Most money wins.", `Back it into a bay for more: a perfect parking pays ${R.perfect} times as much. No patience? Press the hitch button in the yard and get half.`, "Drive next to somebody and press the hitch button to steal what they pull.", ...keys]],
    ["What you carry", Object.values(c.loads).filter((l) => l.often > 0).map((l) => `<b>${l.name}</b>: ${l.says}.`)],
  ];
}
