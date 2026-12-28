import "./ceremony.css";
import { el } from "../../../core/client/dom.ts";
import type { Source } from "../campaign.ts";
import { LEADERS, WONDERS } from "../deck.ts";
import type { Seen } from "../schema.ts";
import { nth } from "./aim.ts";
import { art, face } from "./cards.ts";
import { icon } from "./icons.ts";
import { tone } from "./sounds.ts";
import { SOURCES } from "./windows.ts";

interface Look { side: number; colors: string[]; name(side: number): string; /** To the home of whoever wins, or back with -1. */ camera(side: number): void }
interface Lane { side: number; root: HTMLElement; bar: HTMLElement; count: HTMLElement; tag: HTMLElement; stars: number; shown: number; rank: number }
interface Beat { at: number; run(): void }
const still = matchMedia("(prefers-reduced-motion: reduce)");
/** Seconds: how long the names stand before the first stars, how long each kind of star takes, how long everybody sees who changed places, and how long the crowning takes. */
const T = { start: 1.5, source: 1.35, fly: 0.62, swap: 1.1, words: 3.4, crown: 8.2 } as const;
/** So many kinds of stars get a turn of their own. The others come together. */
const KINDS_SHOWN = 5;
const star = `<svg viewBox="0 0 24 24"><path d="M12 1.800l3.100 6.600 7.200.9-5.300 4.900 1.400 7.100L12 17.800l-6.400 3.500L7 14.200 1.700 9.300l7.200-.9z" fill="#ffd34d" stroke="#5a2c00" stroke-width="1.600" stroke-linejoin="round"/></svg>`;
export const CROWN = `<svg viewBox="0 0 200 150"><defs><linearGradient id="gold" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff3b0"/><stop offset=".45" stop-color="#ffcb3d"/><stop offset="1" stop-color="#d97d0b"/></linearGradient></defs><path d="M22 118L8 42q26 22 48 24L100 12l44 54q22-2 48-24l-14 76z" fill="url(#gold)" stroke="#4a2400" stroke-width="7" stroke-linejoin="round"/><path d="M22 112q78 20 156 0l-4 24q-74 18-148 0z" fill="url(#gold)" stroke="#4a2400" stroke-width="7" stroke-linejoin="round"/><circle cx="8" cy="40" r="9" fill="#ff5d73" stroke="#4a2400" stroke-width="5"/><circle cx="100" cy="13" r="11" fill="#5ad1ff" stroke="#4a2400" stroke-width="5"/><circle cx="192" cy="40" r="9" fill="#ff5d73" stroke="#4a2400" stroke-width="5"/><circle cx="100" cy="129" r="8" fill="#ff5d73"/><circle cx="62" cy="126" r="6" fill="#7df29a"/><circle cx="138" cy="126" r="6" fill="#7df29a"/><path d="M34 100l-6-34q16 8 30 8zM100 34l22 32H92z" fill="#fff" opacity=".5"/></svg>`;

/** The end of a chapter: everybody in a row, the stars fly in kind by kind, and people pass each other. After the last chapter somebody gets a crown. */
export class Ceremony {
  private root = el("div", { id: "ceremony", hidden: true }); private head = el("div", { className: "cy-head" }); private from = el("div", { className: "cy-from" }); private floor = el("div", { className: "cy-lanes" }); private sky = el("div", { className: "cy-sky" }); private words = el("div", { className: "cy-words" }); private skip = el("button", { className: "cy-skip", onclick: () => this.end() }, "Skip");
  private lanes: Lane[] = []; private beats: Beat[] = []; private t = -1; private long = 0; private most = 1; private look: Look | null = null; private key = "";
  constructor() { this.root.append(this.head, this.from, this.floor, this.sky, this.words, this.skip); document.body.append(this.root); addEventListener("resize", () => { if (this.on) this.place(); }); }
  get on(): boolean { return this.t >= 0; }
  start(seen: Seen, look: Look): boolean {
    const { war } = seen, tally = war.tally; if (!tally || tally.sides.length !== war.sides.length) return false;
    this.end(); this.look = look; this.t = 0; this.root.hidden = false; document.body.classList.add("ceremony"); this.root.className = "";
    const last = war.phase === "finale", n = war.sides.length, name = (i: number) => look.name(i), many = (i: number) => i === look.side || war.sides[i].people.length > 1, all = tally.sides.map((s) => s.before + s.gain);
    const rankOf = (score: (i: number) => number) => { const o = war.sides.map((_, i) => i).sort((a, b) => score(b) - score(a) || war.sides[b].stars - war.sides[a].stars || a - b); return war.sides.map((_, i) => o.indexOf(i)); };
    const old = rankOf((i) => tally.sides[i].before), now = rankOf((i) => war.sides[i].stars); this.most = Math.max(6, ...all, ...war.sides.map((s) => s.stars));
    this.lanes = war.sides.map((s, i) => {
      const bar = el("div", { className: "cy-bar" }), count = el("b", {}, "0"), tag = el("em"), head = el("div", { className: "cy-face" }, s.leader ? face(s.leader, look.colors[i]) : face("", look.colors[i], "bare")), root = el("div", { className: `cy-lane${i === look.side ? " me" : ""}` }, bar, head, el("div", { className: "cy-count" }, count, tag), el("span", { className: "cy-name" }, name(i)));
      root.style.setProperty("--who", look.colors[i]); this.floor.append(root);
      return { side: i, root, bar, count, tag, stars: tally.sides[i].before, shown: tally.sides[i].before, rank: old[i] };
    });
    this.head.replaceChildren(el("small", {}, last ? "The last chapter is over" : "The end of"), el("h1", {}, last ? "Who gets the crown?" : `Chapter ${tally.chapter}`));
    // Which kinds of stars there are, small ones first, so that it stays open for as long as it can.
    const sum = new Map<Source, number>(); for (const s of tally.sides) for (const [k, q] of s.from) sum.set(k, (sum.get(k) ?? 0) + q);
    const kinds = [...sum].filter(([, q]) => q > 0).sort((a, b) => a[1] - b[1]).map(([k]) => k), shown = kinds.length > KINDS_SHOWN ? [kinds.slice(0, kinds.length - KINDS_SHOWN + 1), ...kinds.slice(-KINDS_SHOWN + 1).map((k) => [k])] : kinds.map((k) => [k]);
    const ofKind = (i: number, ks: Source[]) => { const { from, gain } = tally.sides[i], sum = (list: [Source, number][]) => list.reduce((a, [, q]) => a + q, 0); return sum(from.filter(([k]) => ks.includes(k))) * gain / Math.max(0.01, sum(from)); };
    let at: number = T.start; this.beats = [{ at: 0.05, run: () => tone("reveal", 0.6) }];
    shown.forEach((ks, k) => { this.beats.push({ at, run: () => this.pour(ks, k, (i) => ofKind(i, ks), k === shown.length - 1) }); at += T.source; });
    this.beats.push({ at, run: () => {
      // What came together is what everybody has now, whatever was rounded on the way.
      for (const l of this.lanes) { l.stars = war.sides[l.side].stars; l.rank = now[l.side]; } this.from.replaceChildren(); this.place(true); if (now.some((r, i) => r !== old[i])) tone("send", 0.7);
    } }); at += T.swap;
    const best = now.indexOf(0), climb = war.sides.map((_, i) => i).filter((i) => old[i] - now[i] > 0).sort((a, b) => (old[b] - now[b]) - (old[a] - now[a]) || now[a] - now[b])[0], jump = climb ?? war.sides.map((_, i) => i).sort((a, b) => tally.sides[b].gain - tally.sides[a].gain)[0];
    this.beats.push({ at, run: () => {
      this.lanes[best].root.classList.add("best"); this.lanes[best].root.append(el("i", { className: "cy-crown", innerHTML: CROWN })); tone("treasure", 0.6);
      if (last) return;
      const why = tally.sides[jump].from[0]?.[0] ?? "", great = why === "wonders" ? war.planets.find((p, i) => p.owner === jump && p.great && p.wonder >= war.rules.maxWonder && i >= 0)?.great : "", thanks = great ? WONDERS[great].name : why ? SOURCES[why][1].split(",")[0].toLowerCase() : "";
      const me = look.side, next = Math.round((1 + tally.chapter * war.rules.growth) * war.rules.star.planet * 10) / 10;
      this.words.replaceChildren(el("p", {}, el("b", {}, name(jump)), climb === undefined ? ` ${many(jump) ? "get" : "gets"} the most, +${Math.round(tally.sides[jump].gain)}` : ` ${many(jump) ? "jump" : "jumps"} to ${nth(now[jump] + 1)} place`, thanks ? `, most of it from ${thanks}` : ""),
        ...(me >= 0 && me !== jump ? [el("p", {}, el("b", {}, "You"), ` got +${Math.round(tally.sides[me].gain)} and are ${nth(now[me] + 1)}`)] : []),
        el("p", { className: "cy-next" }, icon("star"), `Chapter ${tally.chapter + 1} counts more: ${next} stars for every planet`)); this.words.classList.add("in");
    } });
    if (last) at = this.crown(seen, best, at + 1.3, name, many);
    this.long = last ? at : at + T.words;
    this.place(); this.root.classList.toggle("crowded", n > 7);
    return true;
  }
  /** One kind of stars, from the sign at the top to everybody who gets some. */
  private pour(kinds: Source[], k: number, stars: (side: number) => number, final: boolean): void {
    const [picture, text] = kinds.length > 1 ? (["star", "Many small things"] as const) : SOURCES[kinds[0]], sign = el("div", { className: "cy-sign" }, icon(picture), el("b", {}, text)); this.from.replaceChildren(sign); tone("card", 0.7);
    requestAnimationFrame(() => { if (!this.on) return; const a = sign.getBoundingClientRect(); let order = 0;
      for (const l of this.lanes) { const n = stars(l.side); if (n < 0.05) continue; const to = l.root.querySelector(".cy-face")!.getBoundingClientRect(), few = Math.min(5, Math.max(1, Math.round(n)));
        for (let i = 0; i < few && !still.matches; i++) {
          const s = el("i", { className: "cy-star", innerHTML: star }), x0 = a.left + a.width / 2, y0 = a.bottom - 6, x1 = to.left + to.width / 2, y1 = to.top + to.height * 0.4, side = (i - (few - 1) / 2) * 34; this.sky.append(s);
          s.animate([{ transform: `translate(${x0}px, ${y0}px) scale(.2)`, opacity: 0 }, { transform: `translate(${x0 + side}px, ${y0 + 34}px) scale(1.15) rotate(40deg)`, opacity: 1, offset: 0.25 }, { transform: `translate(${(x0 + x1) / 2 + side * 1.6}px, ${Math.min(y0, y1) + Math.abs(y1 - y0) * 0.36}px) scale(1) rotate(160deg)`, opacity: 1, offset: 0.62 }, { transform: `translate(${x1}px, ${y1}px) scale(.55) rotate(320deg)`, opacity: 1 }], { duration: T.fly * 1000, delay: i * 45 + order * 18, easing: "cubic-bezier(.5, 0, .7, 1)", fill: "both" }).onfinish = () => s.remove();
        }
        setTimeout(() => { if (!this.on) return; const was = Math.round(l.stars); l.stars += n; l.tag.textContent = `+${Math.max(1, Math.round(l.stars) - was)}`; l.root.classList.remove("hit"); void l.root.offsetWidth; l.root.classList.add("hit"); this.grow(l); tone("coin", 0.42); }, (T.fly + 0.05) * 1000 + order * 18); order++;
      }
      if (final && k > 0) tone("gamble", 0.4); });
  }
  /** To the home of the winner, a crown out of the sky, and then what is left to fight for. */
  private crown(seen: Seen, best: number, at: number, name: (i: number) => string, many: (i: number) => boolean): number {
    const { war } = seen, s = war.sides[best], color = this.look!.colors[best];
    this.beats.push({ at, run: () => {
      this.root.classList.add("crowning"); this.words.classList.remove("in"); this.look!.camera(best);
      const hero = el("div", { className: "cy-hero" }, el("div", { className: "cy-rays" }), el("div", { className: "cy-portrait" }, s.leader ? art(s.leader, "") : face("", color, "bare")), el("i", { className: "cy-fall", innerHTML: CROWN }), el("div", { className: "cy-title" }, el("h1", {}, name(best)), el("p", {}, `${many(best) ? "rule" : "rules"} the galaxy`), el("small", {}, s.leader ? `${LEADERS[s.leader].name}  ·  ` : "", `${s.stars} `, icon("star"))));
      hero.style.setProperty("--who", color); this.sky.replaceChildren(hero);
      for (let i = 0; i < 70 && !still.matches; i++) { const c = el("i", { className: "cy-paper" }), x = Math.random() * innerWidth, turn = Math.random() * 900 - 450; c.style.background = ["#ffd34d", "#ff6b81", "#5ad1ff", "#7df29a", color][i % 5]; this.sky.append(c); c.animate([{ transform: `translate(${x}px, -30px) rotate(0)`, opacity: 1 }, { transform: `translate(${x + Math.random() * 160 - 80}px, ${innerHeight + 30}px) rotate(${turn}deg) rotateX(${turn}deg)`, opacity: 1 }], { duration: 2600 + Math.random() * 2600, delay: 1050 + Math.random() * 1400, fill: "both", easing: "cubic-bezier(.2, .3, .7, 1)" }); }
    } }, { at: at + 1.05, run: () => { tone("law", 0.9); tone("wonder", 0.9); this.root.classList.add("crowned"); } },
    { at: at + T.crown - 3.2, run: () => { this.root.classList.add("last"); this.words.replaceChildren(el("h1", {}, "One last battle"), el("p", {}, best === this.look!.side ? "The galaxy is yours. Now win the battle too!" : "Win it, and your name stands next to the crown.")); this.words.classList.add("in"); tone("reveal", 0.8); tone("bell", 0.5); } });
    return at + T.crown;
  }
  /** Bars and faces on their places: next to each other, or one above the other on a phone. */
  private place(slide = false): void {
    const W = innerWidth, H = innerHeight, n = this.lanes.length, tall = H > W; this.root.classList.toggle("rows", tall); this.root.classList.toggle("slide", slide);
    const wide = tall ? W - 24 : Math.min(H < 520 ? 116 : H * 0.215, (W - 48) / n), high = tall ? Math.min(74, (H * 0.56) / n) : H, size = tall ? high * 0.82 : Math.min(wide * 0.86, H * 0.185), up = tall ? W - 24 - size - 92 : H * (H < 520 ? 0.24 : 0.33);
    this.root.style.setProperty("--size", `${size.toFixed(1)}px`); this.root.style.setProperty("--wide", `${wide.toFixed(1)}px`); this.root.style.setProperty("--high", `${high.toFixed(1)}px`); this.root.style.setProperty("--up", `${up.toFixed(1)}px`);
    for (const l of this.lanes) {
      // The best stands in the middle on a wide screen, like on a podium. Everybody else goes left and right by turns.
      const spot = l.rank, x = tall ? 12 : W / 2 + (spot - (n - 1) / 2) * wide - wide / 2, y = tall ? H * 0.235 + spot * high : 0;
      l.root.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`; this.grow(l);
    }
  }
  private grow(l: Lane): void { l.root.style.setProperty("--part", (0.06 + 0.94 * Math.max(0, l.stars) / this.most).toFixed(3)); }
  /** True on the frame that it ends by itself. */
  update(dt: number): void {
    if (this.t < 0) return; this.t += dt;
    while (this.beats.length && this.t >= this.beats[0].at) this.beats.shift()!.run();
    for (const l of this.lanes) { const d = l.stars - l.shown; if (Math.abs(d) < 0.01) continue; l.shown = Math.abs(d) < 0.3 ? l.stars : l.shown + d * Math.min(1, dt * 9); const text = String(Math.round(l.shown)); if (l.count.textContent !== text) l.count.textContent = text; }
    for (const l of this.lanes) if (l.count.textContent === "0" && Math.round(l.shown) > 0) l.count.textContent = String(Math.round(l.shown));
    if (this.t > this.long) this.end();
  }
  end(): void { if (this.t < 0) return; this.t = -1; this.beats = []; this.lanes = []; this.root.hidden = true; document.body.classList.remove("ceremony"); for (const e of [this.head, this.from, this.floor, this.sky, this.words]) e.replaceChildren(); this.words.classList.remove("in"); this.look?.camera(-1); this.look = null; }
}
