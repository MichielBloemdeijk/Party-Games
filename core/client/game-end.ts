import { duelOf, goalOrder, goalWords, payOf, takerOf, type Came, type Goal, type RoundRanks, type Stake } from "../shared/round.ts";
import { ranksOf } from "./session.ts";
import { el } from "./dom.ts";
import { earnedRoom } from "./earned.ts";
import "./game-end.css";
import type { Board } from "./game-board.ts";
import { HEART, again, clamp, head, nth, prizePicture, unit, type Frame, type Someone } from "./game-bits.ts";
import { Triumph, type Shot } from "./game-hero.ts";
import { sign } from "./game-signs.ts";
import { sounds } from "./game-sounds.ts";

/** Seconds that the winner has for themselves, before the order comes in. */
const ALONE = 1.9;

/** The end of a match: the winner in large, then everybody in order, and what it meant for you. */
export class Ending {
  readonly root = el("div", { className: "gh-end", hidden: true });
  private hero: Triumph | null = null;
  private readonly shot: Shot = { left: 0, right: 1, top: 0, feet: 1 };
  private act = 0; private t = 0;
  private readonly board: Board;
  private finish: Someone[] = [];
  private ranks: RoundRanks | null = null;
  private eliminated = new Map<string, number>();
  constructor(board: Board) { this.board = board; }

  clear(): void { this.finish = []; this.eliminated.clear(); this.act = 0; this.t = 0; this.root.hidden = true; this.root.replaceChildren(); this.root.className = "gh-end"; this.hero?.paper.clear(); document.body.classList.remove("gh-over"); }
  /** It covers the whole game, so that does not have to be drawn. */
  get covers(): boolean { return this.act > 1 || (this.act === 1 && this.t > 0.6); }

  update(f: Frame, stake: Stake | null, me: Someone | undefined, t: number, dt: number): void {
    this.t += dt;
    // A player can leave during the finish animation. Games also reuse the objects in people.
    if (!this.act) {
      this.ranks = stake?.individual ? ranksOf() : null;
      const official = this.ranks?.final ? this.ranks : null;
      const ranked = (official ? f.people.map((p) => ({ ...p, place: official.teams?.[p.id] ?? official.order.find((q) => q.id === p.id)?.place })) : f.people).filter(p => p.place).sort((a, b) => a.place! - b.place!);
      if (ranked.length > this.finish.length && (ranked[0].place === 1 || (!f.hold && t >= 0.9 && !this.finish.length))) {
        this.finish = ranked.map(p => ({ ...p }));
        for (const p of ranked) if (this.board.isOut(p.id)) this.eliminated.set(p.id, this.board.outAt(p.id));
      }
    }
    const done = this.finish;
    if (f.hold || t < 0.9 || !done.length) return;
    me = done.find(p => p.id === f.me) ?? me;
    if (this.act === 0) { this.act = 1; this.t = 0; this.win(f, done, stake); }
    if (this.act === 1 && this.t > ALONE) { this.act = 2; this.hero!.paper.calm(); this.list(f, done, stake?.individual && !this.ranks?.final ? null : stake, me); }
    // Everybody who shares a place stands there.
    const first = done.filter((p) => p.place === 1), others = done.filter((p) => p.place! > 1 && p.place! <= 3);
    this.hero!.draw(first, others, first[0]?.color ?? "#ffc94d", this.where(innerWidth, innerHeight), dt);
  }
  /** Pull back when the scores slide in. The steps add about a third of the winner's height below their feet. */
  private where(W: number, H: number): Shot {
    const s = this.shot, listed = this.act > 1, duel = this.root.classList.contains("dueled");
    const high = H * (W < H ? !listed ? 0.53 : duel ? 0.21 : 0.245 : duel ? 0.4 : 0.51);
    s.left = 0; s.right = W < H || !listed ? W : W * 0.47; s.top = H * (W < H ? (listed ? 0.015 : 0.075) : 0.05); s.feet = s.top + high; s.top = Math.max(s.top, earnedRoom()); s.hang = W < H && listed;
    return s;
  }
  private win(f: Frame, done: Someone[], s: Stake | null): void {
    const first = done.filter((p) => p.place === 1), own = first.some((p) => p.id === f.me), names = first.map((p) => (p.id === f.me ? "You" : p.name)).sort((a, b) => Number(b === "You") - Number(a === "You"));
    const label = names.length > 2 ? `${names.slice(0, -1).join(", ")} & ${names.at(-1)}` : names.join(" & ");
    const name = f.winner || (!first.length ? "Results" : names.length > 3 || label.length > 26 ? `${names.length} players` : label), many = !f.winner && (own || first.length > 1), noVerb = f.winner === "Draw" || (!first.length && !f.winner);
    let text = first.length ? s?.spoils : undefined;
    if (s?.pays && text && !f.winner) {
      const order = done.map(({ id, place, none }) => ({ id, place: place!, none }));
      const awards = order.filter((p) => p.place === 1).map((p) => payOf(s.pays!, p, order, s.multipliers));
      const [low, high] = [Math.min(...awards), Math.max(...awards)];
      if (first.length > 1) text = low === high ? `+${low} each` : `+${low} to +${high} points`;
      else if (awards.length) text = `+${low} ${low === 1 ? "point" : "points"}`;
    }
    const spoils = text ? el("p", { className: "gh-spoils" }, sign("star"), text) : null;
    this.hero ??= new Triumph();
    this.root.replaceChildren(this.hero.root, el("div", { className: "gh-name" }, sign("crown"), el("b", { className: name.length > 14 ? "long" : name.length > 8 ? "mid" : "" }, name), ...(noVerb ? [] : [el("em", {}, `${many ? "win" : "wins"}${f.verb ? ` ${f.verb}` : ""}!`)]), ...(spoils ? [spoils] : []), ...(f.note && !spoils ? [el("p", { className: "gh-note" }, f.note)] : [])));
    this.root.classList.toggle("more", !!f.more);
    // The size counts on "wins!" behind it.
    this.root.style.setProperty("--letters", String(name.length + (noVerb ? -5 : f.verb ? f.verb.length + 1 : 0)));
    this.root.hidden = false; again(this.root, "in"); this.hero.begin(first[0]?.color ?? "#ffc94d"); document.body.classList.add("gh-over");
    if (f.more) { this.hero.paper.clear(); sounds.stamp(); } else sounds.fanfare(); if (spoils) setTimeout(() => { if (this.act) sounds.stamp(); }, 800);
  }

  /** Everybody in order, with how close it was. */
  private list(f: Frame, done: Someone[], s: Stake | null, me: Someone | undefined): void {
    const lives = done.some((p) => p.hearts !== undefined), top = Math.max(...done.map((p) => p.points ?? 0), 1), long = Math.max(1, ...this.eliminated.values()), stay = (p: Someone) => this.eliminated.get(p.id) || long;
    const much = (p: Someone) => stay(p) / long + (this.eliminated.has(p.id) ? 0 : 0.35 * (p.hearts ?? 0)), most = Math.max(...done.map(much)), scored = done.some((q) => (q.points ?? 0) > 0);
    // A whole team can share a place with different points each. Then the bar is only about the points.
    const own = !lives && scored && done.some((p, i) => i && p.place === done[i - 1].place && p.points !== done[i - 1].points);
    let before = 2;
    const rows = done.map((p, i) => {
      // Whoever comes after somebody always has a shorter bar, also when only a detail decided it.
      const part = lives ? much(p) / most : scored ? (p.points ?? 0) / top : 1 - i / done.length, w = own ? Math.max(0.03, part) : i && p.place === done[i - 1].place ? before : Math.max(0.03, i ? Math.min(part, before - 0.025) : part); before = w;
      const near = (q?: Someone) => !!q && lives && !p.out && !q.out && q.hearts === p.hearts && q.points !== p.points, same = done.filter((q) => q.place === p.place), detail = same.some((q) => { const k = done.indexOf(q); return near(done[k - 1]) || near(done[k + 1]); });
      const hearts = p.hearts ?? 1;
      const value: (Node | string)[] = !lives ? [p.text ?? String(p.points ?? 0)] : this.eliminated.has(p.id) ? [`${Math.round(stay(p))}s`] : [...(detail ? [el("small", {}, sign(f.tie ?? "hit"), String(Math.round(p.points ?? 0)))] : []), ...(hearts > 3 ? [String(hearts)] : []), el("span", { className: "hearts", innerHTML: HEART.repeat(hearts > 3 ? 1 : hearts) })];
      const e = el("div", { className: `gh-line-up${p.id === f.me ? " me" : ""}${p.place === 1 ? " first" : ""}` }, el("b", { className: "nr" }, String(p.place)), head(p), el("div", { className: "bar" }, el("i"), el("span", {}, p.id === f.me ? "You" : p.name), ...(p.why ? [el("small", {}, p.why)] : [])), el("b", { className: "how" }, ...value));
      e.style.setProperty("--c", p.color); e.style.setProperty("--i", String(i)); e.style.setProperty("--w", String(clamp(w, 0.03, 1)));
      return e;
    });
    const box = el("div", { className: "gh-order" }, ...rows), goal = me && s?.goals?.[me.id];
    this.root.style.setProperty("--n", String(done.length));
    // Bars stop where the longest value begins.
    box.style.setProperty("--room", String(lives ? done.some((p) => p.points !== undefined) ? 2.3 : 1.6 : Math.max(1.5, ...done.map((p) => (p.text ?? "").length * 0.29))));
    this.root.classList.add("listed"); this.root.append(box);
    sounds.stamp(); rows.slice(0, 6).forEach((_, i) => setTimeout(() => { if (this.act === 2) sounds.row(i); }, 80 + i * 60));
    // First what it meant for you, then how the battle went that everybody talked about.
    const order: Came[] = this.ranks?.final ? goalOrder(s, this.ranks.order) : done.map((p) => ({ id: p.id, place: p.place!, ...(p.none && { none: true }) })), close = me?.place && me.place > 1 ? this.close(f, done, me, lives, stay) : "";
    if (goal && me && (goal.won || goal.lost || goal.tied)) this.duel(goal, me, done, (foe) => this.close(f, done, me, lives, stay, foe), order, this.ranks?.teams ? s?.individual : undefined); else if (close) box.append(el("p", { className: "gh-close" }, close));
    // A personal goal can concern a different planet from the one that picked the game.
    if (s?.individual && goal) return;
    const taker = s?.prize ? takerOf(s, order) : null, who = taker && done.find((p) => p.id === taker.id);
    if (s && taker && who && !(goal && (s.wants?.includes(f.me) || s.holder === f.me))) {
      const wins = taker.kept ? s.keeps ?? s.prize : s.prize, you = who.id === f.me, e = el("p", { className: "gh-prize" }, s.planet ? prizePicture(s.planet) : head(who), el("span", {}, `${you ? "You" : who.name} ${you ? wins.replace(/^(\w+)s\b/, "$1") : wins}!`));
      e.style.setProperty("--c", s.color ?? "#ffc94d"); this.root.querySelector(".gh-name")!.append(e);
    }
  }
  /** You against whoever wanted the same. */
  private duel(g: Goal, me: Someone, done: Someone[], gap: (foe?: Someone) => string, order: Came[], individual?: string): void {
    const { won, tied, level, foe } = duelOf(g, me.id, order), other = done.find((p) => p.id === foe);
    const place = (p: Someone) => order.find((q) => q.id === p.id)?.place ?? p.place!, better = other && place(other) < place(me);
    const message = (won ? g.won : tied ? g.tied : g.lost) ?? (won ? "You did it!" : tied ? "Nothing changed" : "Not this time");
    const says = goalWords(message, g, me.id, order, other?.name), close = level && g.ties?.[foe] ? g.ties[foe] : individual ? `Team ${nth(me.place!)} · ${individual} ${nth(place(me))}` : !won && me.place! > 1 && (!other || better) ? gap(other) : "";
    // A lower place can still win the goal. Compare the places and leave the verdict to the goal.
    const versus = this.ranks?.final ? "vs" : other && place(other) === place(me) ? "level" : better ? "lost to" : "beat";
    const e = el("div", { className: `gh-duel ${won ? "won" : tied ? "tied" : "lost"}` },
      el("div", { className: "you" }, head(me), el("b", {}, nth(place(me)), el("small", {}, individual ? `You · ${individual}` : "You"))),
      ...(other ? [el("em", {}, versus), el("div", { className: "foe" }, el("b", {}, nth(place(other)), el("small", {}, other.name)), head(other))] : []),
      el("div", { className: "so" }, prizePicture(g.planet), el("div", {}, el("b", {}, says), ...(close ? [el("small", {}, close)] : []))));
    e.style.setProperty("--c", me.color); e.style.setProperty("--d", other?.color ?? "#1c2760");
    this.root.classList.add("dueled"); this.root.append(e);
    setTimeout(() => { if (this.act === 2) { if (tied) sounds.stamp(); else sounds.duel(won); } }, 420);
  }
  /** What a loser wants to know: how close it was. It only says "so close" when it was, and otherwise both numbers. */
  private close(f: Frame, done: Someone[], me: Someone, lives: boolean, stay: (p: Someone) => number, foe?: Someone): string {
    const next = foe ? foe.place! < me.place! ? foe : undefined : done.findLast((p) => p.place! < me.place!);
    if (!next) return "";
    const win = next.place === 1 ? "the win" : next.name, behind = next.place === 1 ? "the winner" : next.name, some = (n: number, one: string, more = `${one}s`) => `${n} ${n === 1 ? one : more}`;
    if (lives) {
      if (!me.out) { const d = (next.hearts ?? 0) - (me.hearts ?? 0), k = Math.round((next.points ?? 0) - (me.points ?? 0)); return d > 0 ? `${some(d, "heart")} from ${win}` : k > 0 ? f.tie ? k < Math.max(2, (next.points ?? 0) * 0.1) ? `So close to ${win}` : `${Math.round(next.points ?? 0)} for ${behind}, ${Math.round(me.points ?? 0)} for you` : `${some(k, "knock")} from ${win}` : next.why ? `${next.name}: ${next.why.toLowerCase()}` : ""; }
      if (next.out) { const d = stay(next) - stay(me); return d < 12 ? `${d < 9.95 ? Math.max(0.1, d).toFixed(1) : Math.round(d)} s behind ${behind}` : ""; }
      return `${some(next.hearts ?? 1, "heart")} from ${win}`;
    }
    const d = Math.round((next.points ?? 0) - (me.points ?? 0));
    return d > 0 ? me.text && next.text ? me.text === next.text ? `${next.name} was just ahead` : `${next.text} for ${behind}, ${me.text} for you` : d <= Math.max(1, (next.points ?? 0) * 0.1) ? `So close! ${some(d, "point")} from ${win}` : `${next.points} for ${behind}, ${me.points ?? 0} for you` : next.why ? `As many as ${behind}, but ${next.why.toLowerCase()}` : "";
  }
}
