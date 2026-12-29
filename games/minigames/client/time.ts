import { MINIS } from "../rules/index.ts";
import type { PartyState } from "../schema.ts";
import type { PartySim } from "../sim.ts";
import type { Content } from "../spec.ts";

/** The players and the TV count down to the same finish, including an extra turn for a tie. */
export class RoundClock {
  private mode?: Content["modes"][string];
  private limit = 0;

  reset(): void { this.mode = undefined; }
  extend(now: number, seconds: number): void { this.limit = now + seconds; }

  remaining(state: PartyState, content: Content): number | undefined {
    if (state.phase !== "playing") { this.reset(); return; }
    const mode = content.modes[state.mode];
    if (!mode) return;
    if (mode !== this.mode) {
      this.mode = mode;
      this.limit = 0;
      // Some stages have their own clock. The other rules only need the settings.
      try {
        const most = new MINIS[mode.game].rules({ content, state } as unknown as PartySim).limit;
        this.limit = mode.timeLimit > 0 ? Math.min(mode.timeLimit, most) : most;
      } catch { /* No public time limit. */ }
    }
    if (this.limit) return Math.max(0, this.limit - state.timer);
  }
}
