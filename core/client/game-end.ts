import { duelOf, takerOf, type Goal, type Stake } from "../shared/round.ts";
import { software } from "./device.ts";
import { el } from "./dom.ts";
import type { Board } from "./game-board.ts";
import { HEART, again, clamp, head, nth, prizePicture, unit, type Frame, type Free, type Someone } from "./game-bits.ts";
import { Winner } from "./game-hero.ts";
import { sign } from "./game-signs.ts";
import { sounds } from "./game-sounds.ts";

/** Seconds that the winner has for themselves, before the order comes in. */
const ALONE = 1.9;

/** Paper that rains down. Only draws while there is some. */
class Confetti {
  readonly canvas = el("canvas", { className: "gh-confetti" });
  private g = this.canvas.getContext("2d")!;
  private bits: { x: number; y: number; vx: number; vy: number; a: number; va: number; w: number; c: string; t: number }[] = [];
  throw(colors: string[], n: number): void {
    const W = innerWidth, H = innerHeight, s = unit(), k = Math.min(1.5, devicePixelRatio);
    this.canvas.width = Math.round(W * k); this.canvas.height = Math.round(H * k); this.g.setTransform(k, 0, 0, k, 0, 0);
    for (let i = 0; i < n; i++) {
      const left = i % 2 === 0, up = 0.55 + Math.random() * 0.6;
      this.bits.push({ x: left ? -10 : W + 10, y: H * (0.55 + Math.random() * 0.3), vx: (left ? 1 : -1) * W * (0.15 + Math.random() * 0.75), vy: -H * up * 1.25, a: Math.random() * 6, va: (Math.random() - 0.5) * 14, w: (7 + Math.random() * 9) * s, c: colors[i % colors.length], t: -Math.random() * 0.5 });
    }
  }
  clear(): void { if (this.bits.length) { this.bits = []; this.g.clearRect(0, 0, innerWidth, innerHeight); } }
  draw(dt: number): void {
    if (!this.bits.length) return;
    const { g } = this, H = innerHeight;
    g.clearRect(0, 0, innerWidth, H);
    let left = 0;
    for (const b of this.bits) {
      b.t += dt;
      if (b.t < 0) { left++; continue; }
      const drag = Math.exp(-1.6 * dt);
      b.vx *= drag; b.vy = b.vy * drag + H * 1.05 * dt; b.vy = Math.min(b.vy, H * 0.34);
      b.x += (b.vx + Math.sin(b.t * 3 + b.va) * 40) * dt; b.y += b.vy * dt; b.a += b.va * dt;
      if (b.y > H + 20) continue;
      left++;
      const flip = Math.cos(b.t * 7 + b.va);
      g.save(); g.translate(b.x, b.y); g.rotate(b.a); g.scale(1, flip); g.fillStyle = b.c; g.fillRect(-b.w / 2, -b.w * 0.3, b.w, b.w * 0.6); g.restore();
    }
    if (!left) this.clear();
  }
}

/** The end of a match: the winner in large, then everybody in order, and what it meant for you. */
export class Ending {
  readonly root = el("div", { className: "gh-end", hidden: true });
  readonly paper = new Confetti();
  private hero: Winner | null = null;
  private act = 0; private t = 0;
  private readonly board: Board;
  constructor(board: Board) { this.board = board; }

  clear(): void { this.act = 0; this.t = 0; this.root.hidden = true; this.root.replaceChildren(); this.root.className = "gh-end"; this.paper.clear(); document.body.classList.remove("gh-over"); }
  /** The part of the picture that nothing covers, once the winner is there. */
  free(W: number, H: number): Free | null { return !this.act ? null : W < H ? this.act < 2 ? { x: 0, y: 0.06, w: 1, h: 0.5 } : { x: 0, y: 0.03, w: 1, h: 0.33 } : this.act < 2 ? { x: 0, y: 0, w: 1, h: 0.68 } : { x: 0, y: 0, w: 0.47, h: 0.66 }; }

  update(f: Frame, stake: Stake | null, me: Someone | undefined, t: number, dt: number): void {
    this.paper.draw(dt); this.t += dt;
    const done = f.people.filter((p) => p.place).sort((a, b) => a.place! - b.place!);
    if (f.hold || t < 0.9 || !done.length) return;
    if (this.act === 0) { this.act = 1; this.t = 0; this.win(f, done, stake); }
    if (this.act === 1 && this.t > ALONE) { this.act = 2; this.list(f, done, stake, me); }
    const first = done.filter((p) => p.place === 1).slice(0, 4), rest = done.filter((p) => p.place !== 1);
    this.hero?.draw(first, rest.length > 1 ? rest[0] : undefined, rest.at(-1), first[0].color, this.act > 1, dt);
  }
  private win(f: Frame, done: Someone[], s: Stake | null): void {
    const first = done.filter((p) => p.place === 1), color = first[0].color, own = first.some((p) => p.id === f.me), name = f.winner || (own && first.length === 1 ? "You" : first.map((p) => p.name).join(" & ")), many = own && !f.winner || first.length > 1 && !f.winner;
    this.root.style.setProperty("--c", color);
    this.hero ??= new Winner(); this.hero.begin();
    const spoils = s?.spoils ? el("p", { className: "gh-spoils" }, sign("star"), s.spoils) : null;
    this.root.replaceChildren(el("div", { className: "gh-rays" }), el("div", { className: "gh-hero" }, el("div", { className: "figures" }, this.hero.canvas), el("div", { className: "gh-name" }, sign("crown"), el("b", { className: name.length > 14 ? "long" : name.length > 8 ? "mid" : "" }, name), el("em", {}, many ? "win!" : "wins!"), ...(spoils ? [spoils] : []))));
    this.root.hidden = false; again(this.root, "in"); document.body.classList.add("gh-over");
    this.paper.throw([color, "#ffffff", "#ffd34d", color, "#ff5a8a", "#4cc9f0"], software ? 50 : 150);
    sounds.fanfare(); if (spoils) setTimeout(() => { if (this.act) sounds.stamp(); }, 800);
  }

  /** Everybody in order, with how close it was. */
  private list(f: Frame, done: Someone[], s: Stake | null, me: Someone | undefined): void {
    const lives = done.some((p) => p.hearts !== undefined), top = Math.max(...done.map((p) => p.points ?? 0), 1), long = Math.max(1, ...done.map((p) => this.board.outAt(p.id))), stay = (p: Someone) => this.board.outAt(p.id) || long;
    const much = (p: Someone) => stay(p) / long + (this.board.isOut(p.id) ? 0 : 0.35 * (p.hearts ?? 0)), most = Math.max(...done.map(much)), scored = done.some((q) => (q.points ?? 0) > 0);
    let before = 2;
    const rows = done.map((p, i) => {
      // Whoever comes after somebody always has a shorter bar, also when only a detail decided it.
      const part = lives ? much(p) / most : scored ? (p.points ?? 0) / top : 1 - i / done.length, w = Math.max(0.03, i && p.place !== done[i - 1].place ? Math.min(part, before - 0.025) : part); before = w;
      const near = (q?: Someone) => !!q && lives && !p.out && !q.out && q.hearts === p.hearts && q.points !== p.points, detail = near(done[i - 1]) || near(done[i + 1]);
      const value: (Node | string)[] = !lives ? [p.text ?? String(p.points ?? 0)] : this.board.isOut(p.id) ? [`${Math.round(stay(p))}s`] : [...(detail ? [el("small", {}, sign(f.tie ?? "hit"), String(Math.round(p.points ?? 0)))] : []), el("span", { className: "hearts", innerHTML: HEART.repeat(Math.min(3, p.hearts ?? 1)) })];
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
    const order = done.map((p) => ({ id: p.id, place: p.place! })), close = me?.place && me.place > 1 ? this.close(f, done, me, lives, stay) : "";
    if (goal && me) this.duel(goal, me, done, (foe) => this.close(f, done, me, lives, stay, foe), order); else if (close) box.append(el("p", { className: "gh-close" }, close));
    const taker = s?.prize ? takerOf(s, order) : null, who = taker && done.find((p) => p.id === taker.id);
    if (s && taker && who && !(goal && (s.wants?.includes(f.me) || s.holder === f.me))) {
      const wins = taker.kept ? s.keeps ?? s.prize : s.prize, you = who.id === f.me, e = el("p", { className: "gh-prize" }, head(who), el("span", {}, `${you ? "You" : who.name} ${you ? wins.replace(/^(\w+)s\b/, "$1") : wins}!`));
      e.style.setProperty("--c", s.color ?? "#ffc94d"); this.root.querySelector(".gh-name")!.append(e);
    }
  }
  /** You against whoever wanted the same. */
  private duel(g: Goal, me: Someone, done: Someone[], gap: (foe?: Someone) => string, order: { id: string; place: number }[]): void {
    const { won, foe } = duelOf(g, me.id, order), other = done.find((p) => p.id === foe), says = (won ? g.won : g.lost) ?? (won ? "You did it!" : "Not this time"), better = other && other.place! < me.place!, close = me.place! > 1 ? gap(other) : "";
    const e = el("div", { className: `gh-duel ${won ? "won" : "lost"}` },
      el("div", { className: "you" }, head(me), el("b", {}, nth(me.place!), el("small", {}, "You"))),
      ...(other ? [el("em", {}, other.place === me.place ? "ties" : better ? "lost to" : "beat"), el("div", { className: "foe" }, el("b", {}, nth(other.place!), el("small", {}, other.name)), head(other))] : []),
      el("div", { className: "so" }, prizePicture(g.planet), el("div", {}, el("b", {}, says), ...(!won && close ? [el("small", {}, close)] : []))));
    e.style.setProperty("--c", me.color); e.style.setProperty("--d", other?.color ?? "#1c2760");
    this.root.classList.add("dueled"); this.root.append(e);
    setTimeout(() => { if (this.act === 2) sounds.duel(won); }, 420);
  }
  /** What a loser wants to know: how close it was. */
  private close(f: Frame, done: Someone[], me: Someone, lives: boolean, stay: (p: Someone) => number, foe?: Someone): string {
    const next = foe ? foe.place! < me.place! ? foe : undefined : done.findLast((p) => p.place! < me.place!);
    if (!next) return "";
    const win = next.place === 1 ? "the win" : next.name, behind = next.place === 1 ? "the winner" : next.name, some = (n: number, one: string, more = `${one}s`) => `${n} ${n === 1 ? one : more}`;
    if (lives) {
      if (!me.out) { const d = (next.hearts ?? 0) - (me.hearts ?? 0), k = Math.round((next.points ?? 0) - (me.points ?? 0)); return d > 0 ? `${some(d, "heart")} from ${win}` : k > 0 ? f.tie ? `So close to ${win}` : `${some(k, "knock")} from ${win}` : next.why ? `${next.name}: ${next.why.toLowerCase()}` : ""; }
      if (next.out) { const d = stay(next) - stay(me); return d < 12 ? `${d < 9.95 ? Math.max(0.1, d).toFixed(1) : Math.round(d)} s behind ${behind}` : ""; }
      return `${some(next.hearts ?? 1, "heart")} from ${win}`;
    }
    const d = Math.round((next.points ?? 0) - (me.points ?? 0));
    return d > 0 ? me.text && next.text ? `${next.text} for ${behind}, ${me.text} for you` : `${some(d, "point")} from ${win}` : next.why ? `As many as ${behind}, but ${next.why.toLowerCase()}` : "";
  }
}
