import type { Opened, LootAsk, Played } from "../shared/loot.ts";
import { readOpened } from "../shared/loot.ts";
import type { Report } from "../shared/result.ts";
import { SHIP } from "../shared/ship.ts";
import type { GameMessage } from "../shared/talk.ts";
import { isPlayerId } from "./player.ts";

/** What the front door is called when it talks to a game. */
const DOOR = "door";
/** How long somebody waits for the ship, and how long until a match that it did not hear is told again, in ms. */
const PATIENCE = 2500, AGAIN = 4000;
/** So many matches wait for a ship that is not running. */
const MOST = 100;

/** Tells the ship about every match that people finished, and brings what somebody asks about their bags and boxes to it. */
export class LootDoor {
  private n = 0;
  private waits: GameMessage[] = [];
  private asked = new Map<string, (answer: unknown) => void>();
  private timer?: NodeJS.Timeout;
  private readonly tell: (m: GameMessage) => boolean;
  /** `tell` brings a message to the ship, and says whether it is there. */
  constructor(tell: (m: GameMessage) => boolean) { this.tell = tell; }

  private say(what: unknown): Extract<GameMessage, { k: "say" }> { return { k: "say", from: DOOR, to: SHIP, id: `${Date.now().toString(36)}-${++this.n}`, what }; }

  /** Every report of every game passes here. Winning only counts from somebody, but that can be a bot. A round of a longer game is part of that game, which has a result of its own. */
  report(r: Report): void {
    if (r.k !== "match" || r.round) return;
    const players = r.result.players.filter((p) => !p.bot && isPlayerId(p.id)).sort((a, b) => a.place - b.place).map((p) => ({ id: p.id, name: p.name, won: r.result.players.length > 1 && p.place === 1 && !p.none }));
    if (!players.length) return;
    this.waits = [...this.waits, this.say({ k: "played", game: r.game, seconds: r.result.seconds, players } satisfies Played)].slice(-MOST);
    this.bring();
  }
  private bring(): void {
    clearTimeout(this.timer); this.timer = undefined;
    while (this.waits.length && this.tell(this.waits[0])) this.waits.shift();
    if (this.waits.length) { this.timer = setTimeout(() => this.bring(), AGAIN); this.timer.unref(); }
  }

  /** What somebody has, after they opened or picked something. Null when the ship does not answer. */
  ask(id: string, { open, pick }: LootAsk): Promise<Opened | null> {
    // A match from a moment ago comes first.
    if (this.waits.length) this.bring();
    const m = this.say({ k: "loot", id, open, pick });
    return new Promise((done) => {
      const finish = (answer: unknown) => { clearTimeout(timer); this.asked.delete(m.id); done(readOpened(answer)); }, timer = setTimeout(() => finish(null), PATIENCE);
      this.asked.set(m.id, finish);
      if (!this.tell(m)) finish(null);
    });
  }
  /** Returns true for an answer that is for the front door itself. */
  heard(m: GameMessage): boolean {
    if (m.k !== "heard" || m.to !== DOOR) return false;
    this.asked.get(m.id)?.(m.answer);
    return true;
  }
}
