import { el, setText } from "../../../core/client/dom.ts";
import { menuSounds } from "../../../core/client/menu-sounds.ts";
import { LIMITS, minutesOf } from "../spec.ts";
import { icon, type Icon } from "./icons.ts";

/** What a host can choose about a war, besides its games. They have the same names as in the settings of a war. */
export interface Setup { chapters: number; turns: number; acts: number; economy: boolean; pace: number; tech: boolean; leaders: boolean; events: boolean; twists: boolean; hold: number }
const KEYS = ["chapters", "turns", "acts", "economy", "pace", "tech", "leaders", "events", "twists", "hold"] as const;
type Count = "chapters" | "turns" | "acts";
type Part = "economy" | "tech" | "leaders" | "events" | "twists";

const COUNTS: [Count, string, string, readonly [number, number]][] = [
  ["chapters", "Chapters", "You get stars after each", LIMITS.chapters], ["turns", "Turns in a chapter", "One game every turn", LIMITS.turns], ["acts", "Last battle", "Maximum acts, with games between", [1, 8]]];
const PARTS: [Part, Icon, string, string][] = [
  ["economy", "minerals", "Resources", "Buildings, fleets, wonders and trade"], ["tech", "idea", "Tech tree", "Learn upgrades with science"], ["leaders", "crown", "Leaders", "Everybody gets a strong and a weak side"],
  ["events", "news", "Events and votes", "Surprises, votes and comets"], ["twists", "law", "New rules", "One more after every chapter"]];
const PACES = ["Normal", "Twice as fast", "Three times"];
export const lasts = (minutes: number): string => { const m = Math.max(5, Math.round(minutes / 5) * 5), h = Math.floor(m / 60), rest = m % 60; return `About ${h ? `${h} hour${h > 1 ? "s" : ""}${rest ? ` and ${rest} minutes` : ""}` : `${m} minutes`}`; };

/** How long a war is and what is in it. Resources in a short war come twice as fast at first, or you see little of the tech tree. Changing one of the ready-made wars turns it into your own, which starts from there. */
export class SetupPart {
  private now: Setup = { chapters: 4, turns: 6, acts: 4, economy: true, pace: 1, tech: true, leaders: true, events: true, twists: true, hold: 0 };
  private id = ""; private bigs = 1;
  private time = el("b", { role: "status" }); private from = el("p");
  private counts = COUNTS.map(([key, name, about, [least, most]]) => {
    const n = el("b"), step = (by: number) => el("button", { ariaLabel: `${by < 0 ? "Less" : "More"}: ${name}`, onclick: () => { menuSounds.press(); this.change({ [key]: Math.max(least, Math.min(most, this.now[key] + by)) }); } }, by < 0 ? "−" : "+"), less = step(-1), more = step(1);
    return { key, least, most, n, less, more, box: el("div", { className: "ws-count" }, el("span", {}, el("strong", {}, name), el("small", {}, about)), el("div", { className: "wg-step" }, less, n, more)) };
  });
  private parts = PARTS.map(([key, picture, name, about]) => ({ key, box: el("button", { className: "wg-game ws-part", onclick: () => { menuSounds.press(); this.change(key !== "economy" ? { [key]: !this.now[key] } : this.now.economy ? { economy: false, hold: 2 } : { economy: true, hold: 0, ...(this.now.chapters < 3 && this.now.pace < 2 ? { pace: 2 } : {}) }); } }, el("em", {}, icon(picture)), el("span", {}, name, el("small", {}, about)), el("i")) }));
  private paces = PACES.map((name, i) => el("button", { onclick: () => { menuSounds.press(); this.change({ pace: i + 1 }); } }, name));
  private speed = el("div", { className: "ws-speed" }, el("span", {}, el("strong", {}, "How fast you grow"), el("small", {}, "Planets give more. Handy in a short war")), el("div", { className: "ws-paces" }, ...this.paces));
  readonly root = el("section", { className: "ws-setup" },
    el("div", { className: "wg-ratio ws-time" }, el("div", {}, this.time, this.from)),
    el("div", { className: "ws-counts" }, ...this.counts.map((c) => c.box)),
    el("div", { className: "ws-parts" }, ...this.parts.map((p) => p.box)), this.speed);
  private send: (changes: Partial<Setup>, own: boolean) => void;
  /** `send` gets what changes. When it is not your own war yet, that is everything. */
  constructor(send: (changes: Partial<Setup>, own: boolean) => void) { this.send = send; }
  private change(by: Partial<Setup>): void {
    const next = { ...this.now, ...by }, own = this.id === "own";
    this.send(own ? by : next, own); this.update(next, "own", "", this.bigs);
  }
  get text(): string { return `${lasts(minutesOf(this.now, this.bigs))}. ${this.now.chapters} chapter${this.now.chapters === 1 ? "" : "s"} of ${this.now.turns} turns, ${!this.now.economy ? "without resources" : this.now.tech ? "with resources and the tech tree" : "with resources, without the tech tree"}.`; }
  update(mode: Setup, id: string, name: string, bigs: number): void {
    this.now = Object.fromEntries(KEYS.map((k) => [k, mode[k]])) as unknown as Setup; this.id = id; this.bigs = bigs; const s = this.now;
    setText(this.time, lasts(minutesOf(s, bigs))); setText(this.from, id === "own" ? "Your own war. It is remembered for next time." : `This is ${name}. Change something and it becomes your own war.`);
    for (const c of this.counts) { setText(c.n, String(s[c.key])); c.less.disabled = s[c.key] <= c.least; c.more.disabled = s[c.key] >= c.most; }
    for (const p of this.parts) { const without = !s.economy && (p.key === "tech" || p.key === "leaders" || p.key === "events"); p.box.disabled = without; p.box.ariaPressed = String(s[p.key] && !without); }
    this.paces.forEach((b, i) => { b.ariaPressed = String(s.pace === i + 1); b.disabled = !s.economy; }); this.speed.classList.toggle("idle", !s.economy);
  }
}
