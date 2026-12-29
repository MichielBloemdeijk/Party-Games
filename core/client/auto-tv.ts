import type { GameInfo } from "../shared/game.ts";

/** Times are seconds on the TV's own clock. Give the camera at least one full shot. */
const SHOT = 10, TOUR = 23, LONG_ROUND = 45, AWARDS = 12, RETURN = 6;

export interface Picture {
  /** A replay, camera choice, pinned player, or lead change is on screen. */
  hold?: boolean;
  /** The current channel is showing another game inside it. */
  round?: boolean;
  /** The page has had time to load but still cannot show this game. */
  stalled?: boolean;
}

export const available = (g: GameInfo) => g.people > 0 && (g.phase === "playing" || g.phase === "countdown");
function priority(g: GameInfo): number {
  if (g.tv === "quiet") return 0;
  if (g.phase === "countdown" || g.tv === "break") return 1;
  if (g.tv === "finish") return 5;
  if (g.tv === "action") return 4;
  if (g.tv === "round") return 3;
  return 2;
}

/** Schedule a single screen from the public room list. No game connections are needed to scout the other channels. */
export class AutoTV {
  channel = "";
  private since = 0;
  private missing = 0;
  private ended?: number;
  private roundSince?: number;
  private returned = -Infinity;
  private readonly waiting = new Map<string, number>();

  constructor(channel = "", now = 0) { this.channel = channel; this.since = now; }

  pick(games: Record<string, GameInfo>, now: number, picture: Picture = {}, next = false): string {
    const here = games[this.channel], age = now - this.since;
    for (const id of this.waiting.keys()) if (games[id] && !available(games[id])) this.waiting.delete(id);
    const others = Object.keys(games).filter(id => id !== this.channel && available(games[id]));
    for (const id of others) if (!this.waiting.has(id)) this.waiting.set(id, now);
    const wait = (id: string) => now - this.waiting.get(id)!;
    // Busy games get a head start, but a popular channel cannot own the evening.
    const weight = (id: string) => priority(games[id]) * 10 + Math.min(games[id].people, 5) + wait(id) * .85;
    others.sort((a, b) => weight(b) - weight(a));
    const best = (!next && others.find(id => priority(games[id]) > 0)) || others[0] || "";
    if (next && !best) return this.channel;

    if (this.channel && !next) {
      // One worker can miss a poll. A network outage is handled by the player and never tears down a picture.
      if (here) this.missing = 0;
      else if (++this.missing < 2) return this.channel;
      if (here?.phase === "results" && here.people) {
        this.ended ??= now;
        if (!picture.stalled && (now - this.ended < AWARDS || picture.hold && now - this.ended < AWARDS + RETURN)) return this.channel;
      } else this.ended = undefined;

      if (here && available(here)) {
        if (picture.round) this.roundSince ??= now;
        else if (this.roundSince !== undefined) { this.roundSince = undefined; this.returned = now; }
        if (!best) return this.channel;
        if (!picture.stalled) {
          if (picture.hold || now - this.returned < RETURN) return this.channel;
          if (this.roundSince !== undefined && now - this.roundSince < LONG_ROUND) return this.channel;
          const current = priority(here), target = priority(games[best]);
          if (current === 5 || target === 0 && current > 0) return this.channel;
          if (age < SHOT && !(current < 2 && target >= 2 && age >= 4)) return this.channel;
          if (age < TOUR && target <= current) return this.channel;
          if (target < current && wait(best) < TOUR) return this.channel;
        }
      }
    }

    if (here && available(here)) this.waiting.set(this.channel, now);
    this.waiting.delete(best);
    this.channel = best; this.since = now; this.missing = 0;
    this.ended = this.roundSince = undefined; this.returned = -Infinity;
    return best;
  }
}
