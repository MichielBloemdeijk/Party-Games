import { $, el } from "../../../core/client/dom.ts";
import { overview } from "../../../core/client/games.ts";
import type { RoundFrame } from "../../../core/client/long.ts";
import type { StoryView } from "../../../core/client/story.ts";
import { SHIP } from "../../../core/shared/ship.ts";
import "./prize-visit.css";

/** Keep the results and room alive during a visit. No flight or countdown after the final battle. */
export function prizeVisit(story: StoryView, round: RoundFrame) {
  const back = el("button", { className: "main", onclick: () => round.leave() }, "Back to results");
  const bar = el("div", { className: "prize-back" }, back);
  let restore: (() => void) | undefined;
  let checked = false;
  const open = () => {
    if (round.frame || restore || !story.open) return;
    const { gate, keep, at } = round;
    restore = () => {
      round.gate = gate; round.keep = keep; round.at = at;
      bar.remove();
      document.body.classList.remove("prize-visit");
      $("story").inert = false;
      $("story").querySelector<HTMLButtonElement>("header button")?.focus();
    };
    $("story").inert = true;
    document.body.classList.add("prize-visit");
    document.body.append(bar);
    round.gate = null; round.keep = false; round.at = "prizes"; round.visiting = SHIP;
    round.show(null);
  };
  return (over: boolean): boolean => {
    // A long game can outlive a worker restart. Check when results open, and retry on reopening.
    if (!story.open) checked = false;
    else if (over && !checked && !story.openHome) {
      checked = true;
      void overview().then(info => { if (info?.games[SHIP]) story.openHome = open; });
    }
    if (!restore) return false;
    if (round.visiting && over && story.open) return true;
    if (round.visiting) round.leave();
    restore(); restore = undefined;
    return false;
  };
}
