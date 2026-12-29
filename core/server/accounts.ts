import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import { cleanName, LONGEST_WAIT, nameKey, PIN, TRIES, WAIT, type LoginAnswer, type LoginAsk } from "../shared/login.ts";
import type { SavedPlayer } from "../shared/result.ts";
import { isPlayerId, passFor, playerId } from "./player.ts";

const scramble = (pin: string, salt: string) => scryptSync(pin, salt, 32);

/**
 * A name and a PIN that open a player on any device. The player id stays what it was, and everything somebody has hangs on that.
 * So another way to log in can come next to this one without moving anybody.
 */
export class Accounts {
  /** Wrong PINs in a row by name, and until when nobody may try. */
  private wrong = new Map<string, { n: number; until: number }>();
  private db: DatabaseSync;
  private now: () => number;
  constructor(db: DatabaseSync, now: () => number = Date.now) {
    this.db = db; this.now = now;
    db.exec(`-- name is how somebody logs in: small letters, and only one of each. The name that others see is in players.
      CREATE TABLE IF NOT EXISTS accounts (player TEXT PRIMARY KEY, name TEXT NOT NULL UNIQUE, pin TEXT NOT NULL, salt TEXT NOT NULL, made TEXT NOT NULL) STRICT;
      CREATE TABLE IF NOT EXISTS door (what TEXT PRIMARY KEY, value TEXT NOT NULL) STRICT;`);
  }

  /** What passes are signed with. It stays with the players, so a pass is still good after a restart or on another computer with the same saves. */
  key(): string {
    this.db.prepare("INSERT OR IGNORE INTO door VALUES ('key', ?)").run(randomBytes(32).toString("base64url"));
    return String(this.db.prepare("SELECT value FROM door WHERE what = 'key'").get()!.value);
  }

  has(player: string): boolean { return !!this.db.prepare("SELECT 1 FROM accounts WHERE player = ?").get(player); }
  /** The name to log in with, or nothing for somebody who never chose a PIN. */
  loginName(player: string): string | undefined { const a = this.db.prepare("SELECT name FROM accounts WHERE player = ?").get(player); return a && String(a.name); }

  /** Null for a name or a PIN that cannot be one. */
  login(ask: Partial<LoginAsk>, find: (id: string) => SavedPlayer | null): LoginAnswer | null {
    const name = cleanName(ask.name), key = nameKey(name), pin = ask.pin;
    if (!key || typeof pin !== "string" || !PIN.test(pin)) return null;
    const a = this.db.prepare("SELECT player, pin, salt FROM accounts WHERE name = ?").get(key);
    if (!a) return this.first(name, key, pin, ask, find);
    const w = this.wrong.get(key), left = w ? Math.ceil((w.until - this.now()) / 1000) : 0;
    // While somebody has to wait, even the right PIN says nothing. Otherwise you could go on guessing.
    if (left > 0) return { k: "wrong", wait: left };
    if (!timingSafeEqual(scramble(pin, String(a.salt)), Buffer.from(String(a.pin), "base64url"))) {
      const n = (w?.n ?? 0) + 1, wait = n < TRIES ? 0 : Math.min(LONGEST_WAIT, WAIT * 2 ** (n - TRIES));
      this.wrong.set(key, { n, until: this.now() + wait * 1000 });
      return { k: "wrong", wait };
    }
    this.wrong.delete(key);
    const id = String(a.player);
    return { k: "in", code: passFor(id), player: find(id) ?? { name, skin: "rookie", color: 0, classes: {} }, fresh: false };
  }

  /** Nobody has a PIN for this name yet. Somebody who played as this before gets everything back, and otherwise the player of this device gets the name. */
  private first(name: string, key: string, pin: string, ask: Partial<LoginAsk>, find: (id: string) => SavedPlayer | null): LoginAnswer {
    const old = this.waiting(key);
    if (ask.make !== true) return { k: "new", matches: old?.matches ?? 0, earned: old?.earned ?? 0 };
    const here = typeof ask.code === "string" && ask.code.trim() ? playerId(ask.code) : "";
    const id = old?.id ?? (here && !this.has(here) ? here : `p-${randomBytes(8).toString("hex")}`), salt = randomBytes(16).toString("base64url"), at = new Date(this.now()).toISOString();
    this.db.prepare("INSERT INTO accounts VALUES (?, ?, ?, ?, ?)").run(id, key, scramble(pin, salt).toString("base64url"), salt, at);
    // Somebody from before keeps the name as they wrote it then.
    if (!old) this.db.prepare("INSERT INTO players (id, name, skin, color, seen) VALUES (?, ?, 'rookie', 0, ?) ON CONFLICT DO UPDATE SET name = excluded.name").run(id, name, at);
    return { k: "in", code: passFor(id), player: find(id)!, fresh: !old };
  }
  /** Who played under this name before there were PINs. With more than one, whoever did the most. Somebody who only looked around does not count. */
  private waiting(key: string): { id: string; matches: number; earned: number } | undefined {
    return this.db.prepare(`SELECT id, name, (SELECT count(*) FROM results WHERE player = p.id) matches, (SELECT count(*) FROM achievements WHERE player = p.id AND earned IS NOT NULL) earned
      FROM players p WHERE id NOT IN (SELECT player FROM accounts) ORDER BY matches DESC, earned DESC, seen DESC`).all()
      .map((p) => ({ id: String(p.id), name: String(p.name), matches: Number(p.matches), earned: Number(p.earned) })).find((p) => nameKey(p.name) === key && (p.matches || p.earned));
  }

  /** Whoever is logged in can choose another PIN. */
  setPin(player: string, pin: unknown): boolean {
    if (typeof pin !== "string" || !PIN.test(pin) || !isPlayerId(player)) return false;
    const salt = randomBytes(16).toString("base64url");
    return this.db.prepare("UPDATE accounts SET pin = ?, salt = ? WHERE player = ?").run(scramble(pin, salt).toString("base64url"), salt, player).changes > 0;
  }
  /** Somebody forgot it. The next one to log in with this name chooses a new one. */
  forget(name: string): boolean { return this.db.prepare("DELETE FROM accounts WHERE name = ?").run(nameKey(name)).changes > 0; }
  /** You log in with the name that others see. When somebody else has that one already, you keep the one you had. */
  renamed(player: string, name: string): void {
    const key = nameKey(name);
    if (key) this.db.prepare("UPDATE OR IGNORE accounts SET name = ? WHERE player = ? AND name <> ?").run(key, player, key);
  }
}
