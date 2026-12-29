import { LAWS } from "../shared/laws.ts";
import type { Goal, Stake } from "../shared/round.ts";
import { COUNT, PRACTICE } from "../shared/match.ts";
import { el, setText } from "./dom.ts";
import { again, clamp, head, prizePicture, type Action, type Frame, type Free, type Someone } from "./game-bits.ts";
import { demoFor, film } from "./game-demos.ts";
import { sign, signFor } from "./game-signs.ts";
import { giveMouse, lendMouse } from "./mouse.ts";
import { hint, hintsNow, padOn } from "./pad.ts";
import { sounds } from "./game-sounds.ts";
import { lawCard } from "./law-cards.ts";
import { askPractice, isReady, lawsNow, now, sayReady } from "./session.ts";

/** At most this many words, or it can't be read while somebody looks for their character. */
const WORDS = 9;
/** The first sentence, and never more than fits on a line. */
const short = (text: string): string => { const words = (text.match(/^.+?[.!?](?=\s|$)/)?.[0] ?? text).split(/\s+/); return words.length > WORDS ? `${words.slice(0, WORDS).join(" ").replace(/[,.;:]$/, "")}…` : words.join(" "); };

/** What you are about to do, in big letters over the live picture. It stays until it had time to be read, or until everybody is ready. */
export class StartCard {
  readonly root = el("div", { className: "gh-card", hidden: true });
  folded = false;
  private readonly crew = el("div", { className: "crew" });
  private readonly button = el("div", { className: "gh-ready" });
  /** Everybody knows this game, but anybody can still want to practise it. The key is for whoever has no mouse to click with. */
  private readonly tryKey = el("kbd", { className: "gh-key" }, "P");
  private readonly try = el("button", { type: "button", className: "gh-try", hidden: true, onclick: () => this.practise() }, this.tryKey, "Practise first");
  /** When the match starts by itself. */
  private readonly left = el("i", { className: "left" });
  private readonly wait = el("div", { className: "gh-wait" }, "Waiting for the others", el("i"), el("i"), el("i"));
  private key = ""; private total = 0; private said = false; private who = "";
  private stuck = 0; private last = -1;

  constructor() {
    // Anywhere on the card, because nobody should have to look for a button. Taking it back is only on the button itself.
    addEventListener("pointerdown", (e) => { if (this.canSay && !(e.target as HTMLElement).closest?.("button, input, select, textarea, #menu, #admin, .panel") && (!this.said || this.button.contains(e.target as Node))) this.say(); });
    // Enter, and never a key that you play with.
    addEventListener("keydown", (e) => {
      const wants = e.code === "KeyP" && !this.try.hidden && !e.metaKey && !e.ctrlKey;
      if ((e.code !== "Enter" && !wants) || !this.canSay || document.body.classList.contains("in-menu") || (e.target as HTMLElement).matches?.("button, input, select, textarea")) return;
      e.preventDefault(); e.stopImmediatePropagation(); if (e.repeat) return; if (wants) this.practise(); else this.say();
    }, true);
    addEventListener("pad-ready", (e) => { if (this.canSay) { e.preventDefault(); this.say(); } });
    addEventListener("pad-practise", (e) => { if (this.canSay && !this.try.hidden) { e.preventDefault(); this.practise(); } });
  }
  clear(): void { this.key = ""; this.total = 0; this.said = false; this.folded = false; this.try.disabled = false; this.stuck = 0; this.last = -1; this.who = ""; }
  private get canSay(): boolean { return !this.root.hidden && !this.folded && this.last > COUNT + 0.2; }
  private practise(): void { if (this.try.disabled) return; this.try.disabled = true; askPractice(); }
  private say(): void { this.said = !(this.said || isReady(now()?.me ?? "")); sayReady(this.said); if (this.said) sounds.ready(); else sounds.unready(); this.root.classList.toggle("said", this.said); }

  /** The part of the picture that nothing covers, for the camera of the game. */
  free(W: number, H: number): Free { const n = lawsNow().length * (H < 520 ? 0.2 : 0.16); return W > H ? { x: 0.6, y: 0.1 + n, w: 0.4, h: 0.66 - n } : { x: 0, y: 0.585, w: 1, h: 0.215 }; }

  update(f: Frame, stake: Stake | null): void {
    // Everybody just practised, so there is nothing left to say.
    const practice = now()?.state.practice;
    if (f.card.interactive || practice === PRACTICE.over || practice === PRACTICE.on) { this.folded = true; this.drop(false); giveMouse(); return; }
    this.total = Math.max(this.total, f.timer);
    const laws = lawsNow(), key = [f.card.name, f.touch, hintsNow(), innerWidth > innerHeight, Math.min(innerWidth, innerHeight) < 520, stake?.title, laws.map((l) => l.law + l.title), ...f.actions.map((a) => a.how ?? a.label)].join("|");
    if (key !== this.key) { const first = !this.key; this.key = key; this.build(f, stake, first); }
    // In a round of another game the start waits for everybody.
    this.stuck = f.timer === this.last ? this.stuck + 1 : 0; this.last = f.timer;
    this.root.classList.toggle("waiting", this.stuck > 45);
    const long = this.total > COUNT + 1.5;
    if (!this.folded) {
      const offer = practice === PRACTICE.offer && this.last > COUNT + 0.5; if (this.try.hidden === offer) this.try.hidden = !offer;
      this.ready(f.people, f.me, long);
      // A game that holds the mouse lets go of it as long as there is something to click.
      if (long && this.canSay && !this.said && !document.body.classList.contains("in-menu")) lendMouse();
      const n = String(Math.max(1, Math.ceil(f.timer - COUNT))); setText(this.left, n);
    }
    // First the card leaves, and then the count begins.
    if (!this.folded && f.timer <= clamp(this.total - 2.4, 1.6, COUNT)) { this.folded = true; this.root.classList.add("fold"); sounds.away(); giveMouse(); }
    document.body.classList.toggle("gh-titled", !this.folded);
  }
  private ready(people: Someone[], me: string, long: boolean): void {
    const key = long ? people.map((p) => `${p.id}${p.id === me ? this.said || isReady(me) : isReady(p.id)}`).join() : "-";
    if (key === this.who) return;
    const was = this.who; this.who = key;
    this.root.classList.toggle("quick", !long);
    if (!long) return;
    // No room for all those heads on a phone, so there it is a number.
    if (people.length > 6 && Math.min(innerWidth, innerHeight) < 520) {
      const on = people.filter((p) => (p.id === me ? this.said || isReady(me) : isReady(p.id))).length, text = `${on} of ${people.length} ready`;
      if (this.crew.textContent !== text) { this.crew.replaceChildren(el("b", {}, text)); if (was) again(this.crew, "pop"); }
      return;
    }
    const order = [...people].sort((a, b) => Number(b.id === me) - Number(a.id === me));
    if (!was || this.crew.childElementCount !== order.length || order.some((p, i) => (this.crew.children[i] as HTMLElement).dataset.id !== p.id)) {
      this.crew.style.setProperty("--n", String(order.length));
      this.crew.replaceChildren(...order.map((p) => { const h = head(p); h.dataset.id = p.id; return h; }));
    }
    for (const h of this.crew.children as Iterable<HTMLElement>) { const on = h.dataset.id === me ? this.said || isReady(me) : isReady(h.dataset.id!); if (on !== h.classList.contains("on")) { h.classList.toggle("on", on); if (on && was) again(h, "pop"); } }
  }

  private build(f: Frame, s: Stake | null, first: boolean): void {
    const { card, touch } = f, root = this.root, style = root.style, laws = lawsNow(), me = f.people.find((p) => p.id === f.me);
    style.setProperty("--a", card.colors[0]); style.setProperty("--b", card.colors[1]); style.setProperty("--c", card.colors[2]);
    const keys = (a: Action, i: number) => touch ? el("i", { className: `gh-thumb ${i ? "two" : "one"}` }, sign(a.sign ?? signFor(a.label || a.how || ""))) : el("kbd", { className: "gh-key" }, hint(a.key));
    const move = touch || padOn() ? el("i", { className: "gh-stick" }, el("i")) : el("i", { className: "gh-wasd" }, ...["W", "A", "S", "D"].map((k) => el("kbd", { className: "gh-key" }, hint(k))));
    // On a phone there is only room for the word on the button.
    const tiny = Math.min(innerWidth, innerHeight) < 520;
    const words = card.name.split(" "), acts = f.actions.filter((a) => a.how ?? a.label);
    // As big as the longest word allows, and smaller for a name of many lines.
    let lines = 1, on = 0; const longest = Math.max(7, ...words.map((w) => w.length)); for (const w of words) { if (on && on + w.length + 1 > longest + 1) { lines++; on = 0; } on += w.length + 1; }
    style.setProperty("--fit", String(Math.min(12.5 / longest, 3.1 / lines, 1.5) * (s && lines > 1 ? 0.7 : 1)));
    setText(this.tryKey, hint("P"));
    this.button.replaceChildren(touch ? el("i", { className: "tap" }) : el("kbd", { className: "gh-key" }, hint("Enter")), el("b", {}, touch ? "Tap when ready" : "Ready?"), el("em", {}, "Ready!"), this.left);
    const first1 = acts[0], demo = card.demo ?? demoFor(first1 && (first1.sign ?? signFor(first1.label || first1.how || "")));
    root.replaceChildren(
      el("div", { className: "gh-panel back" }), el("div", { className: "gh-panel gold" }),
      el("div", { className: "gh-panel front" }, el("i", { className: "dots" }), sign(card.icon, "ghosted")),
      el("div", { className: "gh-screen" }, el("div", {}, film(demo, me?.color ?? "#ffc94d")), el("div", { className: "gh-badge" }, el("i", { className: "burst" }), sign(card.icon))),
      el("div", { className: `gh-words${s ? " staked" : ""}` },
        ...(s ? [this.ribbon(s, f.people, me)] : []),
        el("h1", {}, ...words.map((w) => el("span", {}, w))),
        el("p", { className: "goal" }, card.goal), el("p", { className: "about" }, card.tip ?? short(card.about)),
        el("div", { className: "gh-how" }, ...(card.still ? [] : [el("div", {}, move, el("span", {}, "Move"))]), ...acts.map((a) => el("div", {}, keys(a, f.actions.indexOf(a)), ...(touch ? [] : [sign(a.sign ?? signFor(a.label || a.how || ""))]), el("span", {}, tiny && a.label && (a.how ?? "").length > 20 ? a.label : a.how ?? a.label))))),
      ...(laws.length ? [el("div", { className: "gh-laws" }, ...laws.map((l) => { const by = f.people.find((p) => p.id === l.by); return lawCard(l.law, { ...(by ? { extra: head(by) } : {}), over: [l.title && l.title !== LAWS[l.law][0] ? `“${l.title}”` : "The law"] }); }))] : []),
      el("div", { className: "gh-crew" }, this.crew, this.button, this.try), this.wait,
    );
    root.hidden = false; root.classList.remove("gone"); root.classList.toggle("said", this.said); root.classList.toggle("fold", this.folded); root.classList.toggle("lawful", laws.length > 0); root.classList.toggle("two", laws.length > 1); this.who = "";
    // Rotating the phone or switching to touch should not hide the controls for another second.
    if (first) { again(root, "in"); sounds.card(); } else root.classList.remove("in");
  }
  /** What you play for. Your own goal comes first, and otherwise what it is about for everybody. */
  private ribbon(s: Stake, people: Someone[], me: Someone | undefined): HTMLElement {
    const g: Goal | undefined = me && s.goals?.[me.id], foes = (g?.foes ?? []).map((id) => people.find((p) => p.id === id)).filter((p): p is Someone => !!p), spoils = s.spoils ? el("i", { className: "spoils" }, sign("crown"), s.spoils) : "";
    let e: HTMLElement;
    if (g && me) e = el("div", { className: "gh-ribbon mine" }, prizePicture(g.planet), el("div", {}, el("b", {}, g.title), ...(g.about ? [el("small", {}, g.about)] : [])), ...(foes.length ? [el("div", { className: "sides" }, head(me), el("em", {}, "vs"), ...foes.slice(0, 2).map(head))] : [spoils]));
    else {
      const about = me && s.own?.[me.id] ? `You: ${s.own[me.id]}` : s.about, who = people.filter((p) => p.id !== s.holder && s.wants?.includes(p.id)), has = people.find((p) => p.id === s.holder);
      e = el("div", { className: "gh-ribbon" }, s.planet ? prizePicture(s.planet) : sign("flag"), el("div", {}, el("b", {}, s.title), ...(about ? [el("small", {}, about)] : [])), ...(who.length || has ? [el("div", { className: "sides" }, ...who.slice(0, 4).map(head), ...(has ? [el("em", {}, "vs"), head(has)] : []))] : [spoils]));
    }
    e.style.setProperty("--c", s.color ?? "#ffc94d");
    return e;
  }

  drop(slow: boolean): void {
    document.body.classList.remove("gh-titled"); giveMouse();
    const c = this.root;
    if (c.hidden) return;
    if (!slow) { c.hidden = true; return; }
    c.classList.add("fold", "gone");
    setTimeout(() => { if (c.classList.contains("gone")) c.hidden = true; }, 1300);
  }
}
