import type { Hole } from "./course.ts";
import { KINDS, handFor, sensible, settle, write, type Kind, type Thing } from "./things.ts";
import type { Command, Player } from "./schema.ts";

/** What only you hear: the three things you can choose from on this hole, and what the server has of you, for a page that opened again. */
export interface Hand { hole: number; kinds: Kind[]; mine: Omit<Thing, "by"> | null }
/** Bots need about as long as people: this many seconds, and up to so many more. */
const BUSY = 4, MORE = 7;
/** Seconds between telling people what they have. Often enough for somebody who comes back. */
const AGAIN = 1;

/** Before a hole of Sabotage: everybody secretly chooses something and puts it down. Until `reveal` nothing of it is in the state. */
export class Sabotage {
  private hands = new Map<string, { kinds: Kind[]; mine: Thing | null; /** Seconds until a bot is done. */ busy: number }>();
  private told = 0;
  private rng: () => number;
  private tell: (id: string, type: string, data: unknown) => void;
  constructor(rng: () => number, tell: (id: string, type: string, data: unknown) => void) { this.rng = rng; this.tell = tell; }

  begin(players: Iterable<[string, Player]>): void { this.hands.clear(); this.told = 0; for (const [, p] of players) p.set = false; }
  /** What somebody does now with one of their three. */
  hear(id: string, p: Player, cmd: Command): void {
    const hand = this.hands.get(id), kind = hand?.kinds[(cmd.pick ?? 0) - 1];
    if (!hand || !kind) return;
    hand.mine = { kind, x: cmd.x ?? 0, y: cmd.y ?? 0, turn: (cmd.turn ?? 0) % 8, by: id };
    p.set = !!cmd.done;
  }
  /** One step. True once nobody has to wait any longer: all people are done, or all bots when they are alone. */
  step(players: Iterable<[string, Player]>, hole: Hole, n: number, dt: number): boolean {
    const all = [...players].filter(([, p]) => p.inGame), people = all.filter(([, p]) => !p.bot), now = (this.told -= dt) <= 0;
    if (now) this.told = AGAIN;
    for (const [id, p] of all) {
      let hand = this.hands.get(id);
      if (!hand) this.hands.set(id, (hand = { kinds: handFor(hole, this.rng), mine: null, busy: BUSY + this.rng() * MORE }));
      if (p.bot) { if (!p.set && (hand.busy -= dt) <= 0) p.set = true; } else if (now) this.tell(id, "hand", { hole: n, kinds: hand.kinds, mine: hand.mine && { kind: hand.mine.kind, x: hand.mine.x, y: hand.mine.y, turn: hand.mine.turn } } satisfies Hand);
    }
    return (people.length ? people : all).every(([, p]) => p.set);
  }
  /** Everything together, where it fits, as text for the state. People go before bots, because on a full hole the last things have no place. After that luck decides. */
  reveal(players: Iterable<[string, Player]>, hole: Hole, map: string): string {
    const all: { t: Thing; luck: number }[] = [];
    for (const [id, p] of players) {
      p.set = false; if (!p.inGame) continue;
      const kinds = this.hands.get(id)?.kinds ?? handFor(hole, this.rng), t = this.hands.get(id)?.mine ?? (kinds.length ? sensible(hole, kinds[Math.floor(this.rng() * kinds.length)], id, this.rng) : null);
      if (t && KINDS[t.kind]) all.push({ t, luck: this.rng() + (p.bot ? 1 : 0) });
    }
    this.hands.clear();
    return write(settle(map, all.sort((a, b) => a.luck - b.luck).map((o) => o.t)));
  }
}
