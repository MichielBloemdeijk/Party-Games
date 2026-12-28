import { SHIP } from "./ship.ts";
import type { Prize } from "./story.ts";

/** Something for the home planet of everybody in `who`, in the ship. `n` is never used twice, so hearing it again changes nothing there. */
export interface News { n: string; k: "law" | "planet" | "war" | "battle" | "prize"; who: string[]; title: string; text: string; icon?: string }
/** What still has to be told. It stays when a game ends or the server restarts, until the ship has heard it. */
export interface Post { war: string; n: number; /** Who is in it, without bots, and whether the ship knows them: then everybody has a planet to visit. */ names: Record<string, string>; known: boolean; list: News[] }
/** So many at a time, and so many are kept when the ship never runs. */
const BUNDLE = 30, MOST = 400, AGAIN = 5, MARK = "news ", NAMES = "names";

/** Brings what happens in a long game to the ship. Nothing here waits for it, and nothing goes wrong without it. */
export class Courier {
  post: Post = { war: "", n: 0, names: {}, known: true, list: [] };
  /** Seconds until it tries again. */
  private wait = 0;
  private say: ((to: string, id: string, what: unknown) => void) | undefined;
  private people: () => Record<string, string>;
  /** `people` are the names of everybody in the game now, or nothing without one. */
  constructor(people: () => Record<string, string>, say?: (to: string, id: string, what: unknown) => void) { this.people = people; this.say = say; }

  /** A game begins or goes on. `about` is anything that is different in every one. */
  open(about: string): void {
    let h = 2166136261;
    for (let i = 0; i < about.length; i++) h = Math.imul(h ^ about.charCodeAt(i), 16777619);
    this.post = { war: `${(h >>> 0).toString(36)}${about.length.toString(36)}`, n: 0, names: {}, known: true, list: this.post.list };
    this.wait = 0;
    this.look();
  }
  /** Goes on with a saved game. It opens again when the news is about another one, like an older game or one that somebody took back. */
  resume(about: string): void { if (!this.post.war || !Object.keys(this.people()).some((id) => id in this.post.names)) this.open(about); }
  restore(p: Post | undefined): void { if (p && Array.isArray(p.list)) this.post = { ...p, known: !Object.keys(p.names).length }; this.wait = 0; }
  /** Everybody has a planet in the ship by now. */
  get known(): boolean { return this.post.known && !!Object.keys(this.post.names).length; }
  /** Somebody may have joined, or have another name. */
  private look(): void {
    const now = this.people(), all = Object.keys(now), old = this.post.names;
    if (all.length && (all.length !== Object.keys(old).length || all.some((id) => old[id] !== now[id]))) Object.assign(this.post, { names: now, known: false });
  }
  /** People in `who` who are not in the list of names are bots, and they have no planet to keep things on. */
  tell(k: News["k"], who: string[], title: string, text: string, icon?: string): void {
    this.look();
    const people = who.filter((id) => this.post.names[id] !== undefined);
    if (!this.say || !people.length) return;
    this.post.list = [...this.post.list, { n: `${this.post.war}:${this.post.n++}`, k, who: people, title, text, ...(icon ? { icon } : {}) }].slice(-MOST);
    this.wait = Math.min(this.wait, 0.5);
  }
  /** How it ended: cups for the winners, and the prizes. `all` says what kind of game it was. */
  end(title: string, all: string, stars: string[], battle: string[], others: number, prizes: Prize[]): void {
    this.tell("war", stars, title, all);
    this.tell("battle", battle, "Last battle", `Won against ${others} other${others === 1 ? "" : "s"}`);
    for (const p of prizes) this.tell("prize", [p.id], p.title, p.text, p.icon);
  }
  tick(dt: number): void {
    if ((this.wait -= dt) > 0) return;
    this.look();
    this.wait = this.post.list.length || !this.post.known ? AGAIN : 1;
    if (this.wait === 1) return;
    const list = this.post.list.slice(0, BUNDLE);
    this.say?.(SHIP, MARK + (list.at(-1)?.n ?? NAMES), { k: "news", names: this.post.names, list });
  }
  /** Returns true when this was an answer to some news, and something is off the list. */
  heard(from: string, id: string, answer: unknown): boolean {
    if (from !== SHIP || !id.startsWith(MARK) || !(answer as { ok?: unknown } | null)?.ok) return false;
    const i = this.post.list.findIndex((q) => MARK + q.n === id);
    if (i < 0 && (id !== MARK + NAMES || this.post.known)) return false;
    this.post.known = true;
    this.post.list = this.post.list.slice(i + 1);
    this.wait = 0;
    return true;
  }
}
