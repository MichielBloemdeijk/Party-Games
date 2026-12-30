import type { Theme } from "../../../core/client/round-score.ts";
import { CLOSED, FOLDING, OPEN } from "../rules/airlock.ts";
import { FAST, GOLD, kindOf } from "../rules/chute.ts";
import { WAITING } from "../rules/lift.ts";
import { COUNTING } from "../rules/midnight.ts";
import type { PartyState } from "../schema.ts";
import type { Content, MiniId } from "../spec.ts";

export const themes: Record<MiniId, Theme> = {
  rocket: "drive", bitterbal: "bounce", magnets: "drive", sheep: "swing", airlock: "chase",
  chairs: "drive", chute: "swing", blanket: "chase", cheers: "swing", tiles: "chase",
  behind: "chase", midnight: "drive", walkies: "bounce", shade: "swing", swapshot: "drive",
  date: "swing", photo: "bounce", lift: "swing", tooslow: "bounce",
};

/** Some clocks include a film or spare time. Finish at the last thing people can do. */
export function musicLeft(game: MiniId, s: PartyState, c: Content, left: number | null): number | null {
  const sooner = (seconds: number) => Math.min(left ?? Infinity, seconds);
  switch (game) {
    case "airlock": {
      let bars = 0;
      for (const t of s.things.values()) if (t.kind === "bar" && t.n !== FOLDING && ++bars > 1) break;
      if (bars === 1) return s.beat === OPEN ? null : sooner(s.clock + (s.beat === CLOSED ? c.airlock.main.warning : 0));
      break;
    }
    case "magnets": {
      const M = c.magnets.main;
      // The machine can hurry. Once the last ring shakes it keeps real time again.
      if (s.beat >= M.rings) return null;
      if (s.beat === M.rings - 1 && s.clock <= M.ringWarn) return sooner(s.clock);
      break;
    }
    case "date":
      if (s.beat + 1 >= 2 * Math.round(c.date.main.guests)) return s.clock > 0 ? sooner(s.clock) : null;
      break;
    case "photo":
      if (s.beat + 1 >= c.photo.main.photos) return s.clock > 0 ? sooner(s.clock) : null;
      break;
    case "cheers":
      if (s.beat + 1 >= c.cheers.main.toasts) return s.clock > 0 ? sooner(s.clock) : null;
      break;
    case "chairs":
      for (const t of s.things.values()) if (t.kind === "flag") return sooner(t.v - s.timer);
      break;
    case "tiles":
      for (const t of s.things.values()) if (t.kind === "size" && t.z) return sooner(t.z);
      break;
    case "lift":
      for (const t of s.things.values()) if (t.kind === "lift" && t.target) return s.beat === WAITING ? sooner(s.clock) : null;
      break;
    case "midnight":
      for (const t of s.things.values()) if (t.kind === "clock" && t.v === 1) return s.beat === COUNTING ? sooner(s.clock) : null;
      break;
    case "tooslow":
      for (const t of s.things.values()) if (t.kind === "spot" && t.n === t.a) return sooner(t.v);
      break;
    case "chute":
      // The final jump has no fixed landing time. Score the free fall to the gold target.
      if (s.beat + 1 >= c.chute.main.jumps) for (const t of s.things.values()) if (t.kind === "target" && t.n === GOLD) {
        const C = c.chute.main;
        return sooner(C.wait + t.z / (C.fall * (kindOf(s.beat) === FAST ? C.fast : 1)) - s.clock);
      }
      break;
  }
  return left;
}
