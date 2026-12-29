import { STEP, sumsOf, type Prize, type Story } from "../shared/story.ts";
import { el } from "./dom.ts";
import { sign } from "./game-signs.ts";
import { padOn } from "./pad.ts";
import { gameIcon, gameName } from "./long.ts";
import { showAchievements } from "./story-achievements.ts";
import "./story.css";

export type Tab = "achievements" | "prizes" | "stars" | "lands" | "battle" | "games" | "numbers";
const TABS: Tab[] = ["prizes", "stars", "lands", "battle", "games", "numbers"];
export const place = (n: number): string => `${n}${n % 10 === 1 && n % 100 !== 11 ? "st" : n % 10 === 2 && n % 100 !== 12 ? "nd" : n % 10 === 3 && n % 100 !== 13 ? "rd" : "th"}`;
/** On the big screen every page stays this long, in ms. */
const TURN = 14_000;
/** With more turns than this, the table of the map only has the end of every chapter. */
const WIDE = 36;
/** What is different in every game. The words are for a page of that game. */
export interface Words {
  /** On the button that ends this game for everybody. */
  again: string; back: string;
  /** Above the graph of the stars. */
  stars: string;
  /** What everybody has on the map: on the button, and above the table. */
  lands: string; map: string;
  /** Only these pages, in this order, when the others would be empty. */
  tabs?: Tab[];
}
/** Everything the graphs show, whatever the game. A side can have more than one person. */
export interface Tale {
  story: Story; people: Record<string, { name: string; bot: boolean }>;
  sides: { people: string[]; stars: number; color: string }[];
  /** What every side has on the map: at the start, and after every turn. */
  lands: number[][];
  /** All turns before the last battle, and what there is to say about each. */
  turns: { chapter: number; turn: number; text: string }[];
  /** The sides that won. */
  winners: number[]; prizes(who: string[]): Prize[];
  /** What was counted, for the page with all numbers. */
  counted: [label: string, value: (id: string) => number][];
  me: string; side: number; watch: boolean;
  /** A picture of somebody. Left out, there is a dot in the colour of their side. */
  face?(id: string): HTMLElement;
}

const NS = "http://www.w3.org/2000/svg";
function svg<K extends keyof SVGElementTagNameMap>(tag: K, props: Record<string, string | number>, ...kids: (Node | string)[]): SVGElementTagNameMap[K] {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(props)) e.setAttribute(k, String(v));
  e.append(...kids);
  return e;
}
/** Round numbers for the axis, at most five. */
function ticks(top: number): number[] {
  const step = [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000, 5000].find((s) => top / s <= 4) ?? 10_000;
  return Array.from({ length: Math.ceil(top / step) + 1 }, (_, i) => i * step);
}

/** With half stars, but without ".0". */
const number = (v: number) => String(Math.round(v * 10) / 10);
/** One colour for a number in a table, stronger for more. `part` goes from 0 to 1. */
function shade(td: HTMLElement, part: number): void { td.style.background = `rgb(255 200 87 / ${(0.05 + part ** 1.6 * 0.85).toFixed(2)})`; td.style.color = part > 0.72 ? "#221700" : ""; }

/** How everybody did in a long game: prizes, graphs and tables. It is there once the game is over. The page needs `<div id="story" hidden></div>`. */
export class StoryView {
  open = false;
  /** Open the player’s own prize collection without leaving the results. */
  openHome?: () => void;
  /** Takes only this player to the main menu, for a game where nothing else on the screen does. */
  leave?: () => void;
  private readonly tabs: Tab[];
  private tab: Tab;
  private box = document.getElementById("story")!;
  private key = "";
  private since = 0;
  private readonly again: () => void;
  private readonly words: Words;

  /** `again` ends this game for everybody. Only the host has a button for it. */
  constructor(words: Words, again: () => void) {
    this.words = words; this.tabs = words.tabs ?? TABS; this.tab = this.tabs[0]; this.again = again;
    addEventListener("resize", () => { this.key = ""; });
    // These controls own their keys while focused. Otherwise Space and Enter also reach the map.
    this.box.onkeydown = (event) => {
      if (event.key === "Escape") {
        const back = this.box.querySelector<HTMLButtonElement>("nav .main");
        if (!back) return;
        event.stopPropagation();
        back.click();
      } else if (event.key === "Enter" || event.key === " ") event.stopPropagation();
    };
  }
  show(tab: Tab = this.tabs[0]): void { this.open = true; this.tab = tab; this.key = ""; this.since = performance.now(); }

  /** Call it as often as you like. Null means that there is nothing to tell. */
  update(n: Tale | null, host = false): void {
    if (!n) this.open = false;
    this.box.hidden = !this.open;
    document.body.classList.toggle("story", this.open);
    if (!this.open || !n) { this.key = ""; return; }
    const tabs = this.tabs.filter((t) => t !== "games" || n.story.games.length);
    if (!n.watch) tabs.splice(tabs.indexOf("prizes") + 1, 0, "achievements");
    if (n.watch) this.turnPage(tabs);
    if (!tabs.includes(this.tab)) this.tab = tabs[0];
    const key = JSON.stringify([host, this.tab, tabs, !!this.openHome, n.side, n.me, n.sides, n.people]);
    if (key === this.key) return;
    this.key = key;
    const names: Record<Tab, string> = { prizes: "Prizes", achievements: "Achievements", stars: "Stars", lands: this.words.lands, battle: "Last battle", games: "Every game", numbers: "Numbers" };
    const page = el("div", { className: `page ${this.tab}` }), shut = el("button", { className: "main", onclick: () => { this.open = false; this.update(n); } }, this.words.back), { again: name } = this.words;
    shut.setAttribute("aria-keyshortcuts", "Escape");
    const again = el("button", {}, name);
    // It closes the graphs for everybody, so one tap by accident is not enough.
    let sure = false;
    again.onclick = () => { if (sure) this.again(); sure = true; again.textContent = "Sure? For everybody"; setTimeout(() => { sure = false; again.textContent = name; }, 3500); };
    const buttons = tabs.map((t) => el("button", {
      className: t === this.tab ? "on" : "", ariaPressed: String(t === this.tab),
      onclick: () => { this.tab = t; this.update(n, host); },
    }, names[t]));
    const nav = el("nav", { ariaLabel: "Results" }, ...buttons, ...(n.watch ? [] : [...(this.leave ? [el("button", { onclick: this.leave }, "Main menu")] : []), ...(host ? [again] : []), shut]));
    nav.onkeydown = (event) => {
      const i = buttons.indexOf(event.target as HTMLButtonElement);
      if (i < 0 || !["ArrowLeft", "ArrowRight"].includes(event.key)) return;
      event.preventDefault();
      buttons[(i + (event.key === "ArrowLeft" ? -1 : 1) + buttons.length) % buttons.length].click();
    };
    this.box.replaceChildren(nav, page);
    if (this.tab === "prizes" && !n.watch && this.openHome) {
      const home = el("button", { onclick: this.openHome }, sign("star"), "My prizes");
      page.before(el("header", {}, el("h2", {}, "Match awards"), home));
    }
    if (this.tab === "achievements") showAchievements(page);
    if (this.tab === "prizes") this.prizes(page, n);
    if (this.tab === "stars") this.stars(page, n);
    if (this.tab === "lands") this.lands(page, n);
    if (this.tab === "battle") this.battle(page, n);
    if (this.tab === "games") this.games(page, n);
    if (this.tab === "numbers") this.numbers(page, n);
    if (!n.watch) nav.querySelector<HTMLButtonElement>(".on")?.focus({ preventScroll: true });
  }

  /** Nobody can tap or scroll on a big screen, so it goes on by itself, and shows all of a page that is too large. */
  private turnPage(tabs: Tab[]): void {
    const t = performance.now() - this.since, part = Math.max(0, Math.min(1, (t - TURN * 0.2) / (TURN * 0.6)));
    for (const e of this.box.querySelectorAll(".page, .wide-table, .lines")) { e.scrollTop = (e.scrollHeight - e.clientHeight) * part; e.scrollLeft = (e.scrollWidth - e.clientWidth) * part; }
    if (t > TURN) { this.tab = tabs[(tabs.indexOf(this.tab) + 1) % tabs.length]; this.since = performance.now(); }
  }

  private sideOf(n: Tale, id: string): number { return n.sides.findIndex((x) => x.people.includes(id)); }
  private name(n: Tale, side: number): string { return side === n.side ? "You" : n.sides[side].people.map((id) => n.people[id].name).join(" & "); }
  private who(n: Tale, id: string): HTMLElement { const i = n.face?.(id) ?? el("i", { className: "dot" }); if (!n.face) i.style.background = n.sides[this.sideOf(n, id)]?.color ?? "#8892aa"; return el("span", { className: `who${id === n.me ? " me" : ""}` }, i, id === n.me ? "You" : n.people[id]?.name ?? "?"); }
  private everybody(n: Tale): string[] { return Object.keys(n.people).sort((a, b) => n.sides[this.sideOf(n, b)].stars - n.sides[this.sideOf(n, a)].stars); }

  private prizes(page: HTMLElement, n: Tale): void {
    const real = Object.keys(n.people).filter((id) => !n.people[id].bot), all = n.prizes(real.length ? real : Object.keys(n.people)), mine = all.filter((p) => p.id === n.me);
    page.append(...[...mine, ...all.filter((p) => p.id !== n.me)].map((p, i) => {
      const c = el("article", { className: p.id === n.me ? "me" : "" }, el("i", { ariaHidden: "true" }, p.icon), el("b", {}, p.title), this.who(n, p.id), el("p", {}, p.text));
      c.style.animationDelay = `${i * 0.18}s`; c.style.setProperty("--c", n.sides[this.sideOf(n, p.id)]?.color ?? "#8892aa");
      return c;
    }));
  }

  /** The name of a moment: 0 is the start, and then every turn. */
  private when(n: Tale, i: number): string { const t = n.turns[i - 1]; return t ? `Chapter ${t.chapter}, turn ${t.turn}${t.text ? `: ${t.text}` : ""}` : "At the start"; }
  private stars(page: HTMLElement, n: Tale): void {
    page.append(el("h2", {}, this.words.stars));
    this.lines(page, n, n.story.stars, n.turns.flatMap((t, i) => (t.turn === 1 ? [{ at: i, text: `Chapter ${t.chapter}` }] : [])), (i) => this.when(n, i));
  }
  /** Lines would be one tangle here, because this changes every turn. */
  private lands(page: HTMLElement, n: Tale): void {
    const all = n.turns.map((t, k) => ({ ...t, k })), long = all.length > WIDE, turns = long ? all.filter((t, k) => t.chapter !== all[k + 1]?.chapter) : all, most = Math.max(1, ...n.lands.flat());
    const heads = turns.filter((t, i) => t.chapter !== turns[i - 1]?.chapter).map((t) => el("th", { colSpan: turns.filter((x) => x.chapter === t.chapter).length }, `Chapter ${t.chapter}`));
    const rows = this.everybody(n).map((id) => {
      const side = this.sideOf(n, id);
      return el("tr", {}, el("th", {}, this.who(n, id)), ...turns.map(({ k }) => {
        const v = n.lands[k + 1]?.[side] ?? 0;
        const td = this.cell(v ? String(v) : "·", `${this.when(n, k + 1)} · ${n.people[id].name} · ${v}`);
        shade(td, v ? v / most : 0);
        return td;
      }));
    });
    this.table(page, n, `${this.words.map}, after every ${long ? "chapter" : "turn"}`, el("tr", {}, el("th"), ...heads), rows);
  }
  private battle(page: HTMLElement, n: Tale): void {
    const s = n.story;
    page.append(el("h2", {}, "Crowns in the last battle"));
    this.lines(page, n, s.crowns, s.acts.map((at, i) => ({ at: at / STEP, text: `Act ${i + 1}` })), (i) => { const t = i * STEP; return i === s.crowns.length - 1 ? "At the end" : `After ${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`; });
  }

  /** Slide across the chart to see everybody's score at one moment. */
  private lines(page: HTMLElement, n: Tale, points: number[][], marks: { at: number; text: string }[], title: (i: number) => string): void {
    if (points.length < 2) { page.append(el("p", { className: "note" }, "This was too short for a graph.")); return; }
    const last = points.length - 1, moment = el("output"), chart = el("div", { className: "graph" }), lines = el("div", { className: "lines" });
    const most = Math.max(1, ...points.flat());
    page.style.setProperty("--rows", String(Math.ceil(n.sides.length / 2)));
    page.style.setProperty("--points", `${String(Math.ceil(most)).length + 1.5}ch`);
    page.append(el("div", { className: "timeline" }, chart, lines), el("footer", {}, moment, ...(n.watch ? [] : [el("span", {}, `Slide for scores · ${padOn() ? "Pick" : "Tap"} a name to highlight`)])));

    const scale = ticks(most), top = scale.at(-1)!, W = chart.clientWidth, H = chart.clientHeight;
    const L = 14 + String(top).length * 9, T = 26, R = W - 10, bottom = H - 10;
    const x = (i: number) => L + (i / last) * (R - L), y = (v: number) => bottom - (v / top) * (bottom - T);
    const root = svg("svg", { viewBox: `0 0 ${W} ${H}`, role: "slider", tabindex: 0, "aria-label": "Scores over time", "aria-valuemin": 0, "aria-valuemax": last });
    for (const v of scale) root.append(svg("line", { x1: L, x2: R, y1: y(v), y2: y(v), class: "grid" }), svg("text", { x: L - 8, y: y(v) + 4, class: "tick", "text-anchor": "end" }, String(v)));
    let free = -99;
    for (const m of marks) {
      if (m.at > last) continue;
      root.append(svg("line", { x1: x(m.at), x2: x(m.at), y1: T - 8, y2: bottom, class: "grid" }));
      if (x(m.at) - free > 72 && x(m.at) < W - 67) { root.append(svg("text", { x: x(m.at) + 4, y: T - 10, class: "tick" }, m.text)); free = x(m.at); }
    }

    const hair = svg("line", { y1: T - 8, y2: bottom, class: "hair" });
    root.append(hair);
    const sides = n.sides.map((s, i) => {
      const path = svg("polyline", { points: points.map((p, k) => `${x(k).toFixed(1)},${y(p[i]).toFixed(1)}`).join(" "), stroke: s.color });
      const dot = svg("circle", { r: 5, fill: s.color });
      const group = svg("g", { class: "line" }, path, dot), score = el("b");
      const button = el("button", { onclick: () => highlight(picked === i ? -1 : i) }, el("span", {}, this.name(n, i)), score);
      button.style.setProperty("--c", s.color);
      return { i, group, dot, button, score };
    });
    let picked = -1;
    function highlight(side: number) {
      picked = side;
      for (const { i, group, button } of sides) {
        const strong = picked < 0 ? i === n.side || n.winners.includes(i) : picked === i;
        button.setAttribute("aria-pressed", String(i === picked));
        button.classList.toggle("strong", strong);
        group.classList.toggle("strong", strong);
        if (strong) root.append(group);
      }
    }
    for (const { group } of sides) root.append(group);
    // Keep the names in final score order so they stay still beneath a finger.
    for (const { button } of sides.sort((a, b) => points[last][b.i] - points[last][a.i])) lines.append(button);
    highlight(-1);
    let at = -1;
    function look(value: number) {
      const k = Math.max(0, Math.min(last, Math.round(value)));
      if (k === at) return;
      at = k;
      moment.value = title(k);
      root.setAttribute("aria-valuenow", String(k));
      root.setAttribute("aria-valuetext", moment.value);
      hair.setAttribute("x1", String(x(k))); hair.setAttribute("x2", String(x(k)));
      for (const { i, dot, score } of sides) {
        dot.setAttribute("cx", String(x(k))); dot.setAttribute("cy", String(y(points[k][i])));
        score.textContent = number(points[k][i]);
      }
    }
    const slide = (e: PointerEvent) => look((e.clientX - root.getBoundingClientRect().left - L) * last / (R - L));
    root.addEventListener("pointerdown", (e) => { root.setPointerCapture(e.pointerId); slide(e); });
    root.addEventListener("pointermove", slide);
    root.addEventListener("keydown", (e) => {
      const k = { ArrowLeft: at - 1, ArrowRight: at + 1, Home: 0, End: last }[e.key];
      if (k !== undefined) { e.preventDefault(); look(k); }
    });
    look(last);
    chart.append(root);
  }

  private cell(text: string, label: string): HTMLTableCellElement {
    return el("td", {}, el("button", { ariaLabel: label }, text));
  }

  /** Cell details belong inside the game, including on a phone. */
  private table(page: HTMLElement, n: Tale, title: string, head: HTMLElement, rows: HTMLElement[]): void {
    const table = el("table", {}, el("thead", {}, head), el("tbody", {}, ...rows));
    page.append(el("h2", {}, title), el("div", { className: "wide-table" }, table));
    if (n.watch) return;
    const detail = el("output", {}, `${padOn() ? "Pick" : "Tap"} a score for details`);
    page.append(el("footer", {}, detail));
    const show = (event: Event) => {
      const button = (event.target as Element).closest("button");
      if (!button?.ariaLabel) return;
      table.querySelector(".picked")?.classList.remove("picked");
      button.classList.add("picked");
      detail.value = button.ariaLabel;
    };
    for (const type of ["click", "focusin", "pointerover"]) table.addEventListener(type, show);
  }

  private games(page: HTMLElement, n: Tale): void {
    const who = this.everybody(n), s = n.story;
    const head = el("tr", {}, el("th"), ...s.games.map((g) => el("th", { className: g.big ? "big" : "" }, gameIcon(g.game), el("small", {}, gameName(g.game)))));
    const rows = who.map((id) => el("tr", {}, el("th", {}, this.who(n, id)), ...s.games.map((g) => {
      const p = g.places[s.ids.indexOf(id)], most = Math.max(...g.places), when = g.turn ? `Chapter ${g.chapter}, turn ${g.turn}` : "Last battle";
      const td = this.cell(p ? String(p) : "·", `${when} · ${gameName(g.game)} · ${n.people[id].name} ${p ? place(p) : "didn’t play"}`);
      if (p) shade(td, most > 1 ? 1 - (p - 1) / (most - 1) : 1);
      return td;
    })));
    this.table(page, n, "Everybody's place in every game", head, rows);
  }

  private numbers(page: HTMLElement, n: Tale): void {
    const s = n.story, crowns = s.crowns.at(-1) ?? [];
    const games: [string, (id: string) => number][] = s.games.length ? [["Games won", (id) => sumsOf(s, id).won], ["Average place", (id) => sumsOf(s, id).place], ["Last places", (id) => sumsOf(s, id).last]] : [];
    const cols: [string, (id: string) => number][] = [...(this.tabs.includes("stars") ? [["Stars", (id) => n.sides[this.sideOf(n, id)].stars] as [string, (id: string) => number]] : []), ["Crowns", (id) => crowns[this.sideOf(n, id)] ?? 0], ...games, ...n.counted];
    const who = this.everybody(n), best = cols.map(([label, f]) => (label === "Average place" ? Math.min(...who.map(f).filter((v) => v > 0)) : Math.max(...who.map(f))));
    page.append(el("h2", {}, "All the numbers"), el("div", { className: "wide-table" }, el("table", {},
      el("thead", {}, el("tr", {}, el("th"), ...cols.map(([label]) => el("th", {}, label)))),
      el("tbody", {}, ...who.map((id) => el("tr", {}, el("th", {}, this.who(n, id)), ...cols.map(([label, f], i) => { const v = f(id); return el("td", { className: v === best[i] && v > 0 ? "top" : "" }, label === "Average place" ? v.toFixed(1) : number(v)); })))))), el("p", { className: "note" }, `Yellow marks each column’s highest score.${games.length ? " For average place, lower is better." : ""}`));
  }
}
