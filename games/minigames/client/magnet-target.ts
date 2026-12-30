import { magnetTarget, PLUS, ringAt } from "../rules/magnets.ts";
import type { PartyState } from "../schema.ts";
import type { Content } from "../spec.ts";

export { magnetTarget };

/** The button counts down its short lockout. Only the ring at your feet tells you when a flip can throw. */
export function magnetCue(s: PartyState, me: string, M: Content["magnets"]["main"], full: number) {
  const p = s.players.get(me), target = magnetTarget(s, me, M.kickRange);
  const seekBlue = p?.tag === PLUS;
  const button = target ? "Flip now!" : seekBlue ? "Flip blue" : "Flip red";
  const ready = !p?.alive || p.shield > 0 ? 0 : Math.max(0, 1 - p.meter / Math.max(0.05, M.flipPause));
  const cue = { target, button, ready, line: "", warning: false };
  if (s.phase !== "playing" || !p?.inGame) return cue;
  if (!p.alive) {
    if (p.lives > 0 && !p.ghost) cue.line = "Heart lost. Coming back!";
    return cue;
  }

  const falling = s.beat < M.rings && s.clock < M.ringWarn;
  const atEdge = falling && Math.hypot(p.x, p.y) >= ringAt(full, s.beat + 1, M);
  if (s.beat === M.rings - 1 && s.clock <= M.gather && p.shield > 0) cue.line = "Your hearts carry over!";
  else if (atEdge || p.hold === "hot") {
    cue.warning = true;
    cue.line = atEdge ? "Edge falling! Move in!" : "Avoid the centre!";
    if (target) cue.button = "Flip";
  } else if (p.shield > 0) cue.line = "Shielded. Get close!";
  else if (target) cue.line = "Flip now!";
  else if (p.barrierCd < 1) cue.line = "Your ring is charging";
  else if (p.meter > 0) cue.line = "Flip cooling down";
  else {
    let same = false;
    for (const [id, q] of s.players) {
      if (id === me || !q.inGame || !q.alive || q.shield > 0) continue;
      if (p.tag !== q.tag) {
        cue.line = seekBlue ? "Approach blue −" : "Approach red +";
        return cue;
      }
      same = true;
    }
    if (same) cue.line = "Flip to pull!";
  }
  return cue;
}
