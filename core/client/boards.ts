import type { Rivals } from "../shared/rivals.ts";
import { PERIODS, type Boards, type Period, type StatBoard } from "../shared/stats.ts";
import { COLORS } from "./character.ts";
import { el } from "./dom.ts";
import { GAMES } from "./games.ts";
import { menuSounds } from "./menu-sounds.ts";
import { Pane } from "./pane.ts";
import { playerCode } from "./player.ts";
import { rivalBoard } from "./rivals.ts";

type Tab = "ranking" | "stats" | "awards" | "rivals";
const TABS: Record<Tab, string> = { ranking: "Skill", stats: "Stats", awards: "Awards", rivals: "Rivals" };
const PERIOD: Record<Period, string> = { all: "All time", month: "This month", tonight: "Tonight" };
const COLUMN = { total: "Total", each: "Per match", share: "Of matches", ratio: "Ratio", best: "Best match" };

const show = (kind: StatBoard["columns"][number], v: number, unit: string) =>
  kind === "share" ? `${Math.round(v * 100)}%` : kind === "ratio" ? v.toFixed(2) : `${kind === "each" ? v.toFixed(1) : Math.round(v).toLocaleString("en")}${unit}`;
const who = (p: { name: string; color: number }) => {
  const dot = el("i");
  dot.style.background = COLORS[p.color] ?? COLORS[0];
  return el("td", { className: "who" }, dot, p.name);
};

/** The first three get a medal. 0 is nobody's place. */
const place = (n: number) => el("td", { className: n && n < 4 ? `medal m${n}` : "" }, el("em", {}, n ? String(n) : "–"));

/** The leaderboards of every game, and of all games together. The button for it is in the menu and on the first page. */
export class BoardsPane extends Pane {
  readonly button = el("button", { onclick: () => { this.toggle(); this.button.blur(); if (!this.box.hidden) void this.refresh(); } }, "Leaderboards");
  private tab: Tab = "ranking";
  private game: string;
  private mode = "";
  private period: Period = "all";
  private stat = "";
  private sort = 0;
  private data: Boards | null = null;
  private duels: Rivals | null = null;
  private rival = 0;
  /** The server did not answer. */
  private failed = false;
  /** Goes up with every question, because an old answer can arrive late. */
  private asked = 0;
  /** `game` is what it shows first. Without one that is all games. */
  constructor(game = "") {
    super("boards"); this.game = game;
    // You can close it before the server answered.
    this.fill("Leaderboards", [], []);
  }

  async refresh(): Promise<void> {
    const asked = ++this.asked;
    const rivals = this.tab === "rivals";
    let data: Boards | Rivals | null = null;
    try {
      const res = await fetch(rivals ? "/rivals" : "/boards", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code: playerCode, game: this.game, mode: this.mode, period: this.period }), signal: AbortSignal.timeout(5000) });
      if (res.ok) data = await res.json();
    } catch { /* It says so below. */ }
    if (asked !== this.asked) return;
    this.failed = !data;
    if (data && "list" in data) { this.duels = data; this.rival = 0; }
    else if (data) this.data = data;
    this.draw();
  }
  private pick(change: () => void): void { change(); void this.refresh(); }

  private open(tab: Tab): void {
    const refresh = this.tab === "rivals" || tab === "rivals";
    this.tab = tab;
    this.box.querySelector(".sheet")!.scrollTop = 0;
    if (refresh) { this.failed = false; this.duels = null; void this.refresh(); }
    this.draw();
  }

  private draw(): void {
    const choose = (label: string, value: string, all: [string, string][], change: (v: string) => void) => {
      const s = el("select", { ariaLabel: label, onchange: () => change(s.value) }, ...all.map(([id, name]) => el("option", { value: id }, name)));
      s.value = value;
      return s;
    };
    const modes = this.data?.modes ?? [], list = this.duels?.list ?? [];
    const body = this.failed ? [el("p", { className: "nothing" }, "The server does not answer.")]
      : this.tab === "rivals" ? (this.duels ? [rivalBoard(this.duels.me, list[this.rival])] : [])
      : this.data ? this[this.tab](this.data) : [];
    this.fill("Leaderboards", [
      el("div", { className: "tabs pad-tabs" }, ...(Object.keys(TABS) as Tab[]).map((t) => el("button", { className: `candy small${t === this.tab ? " on" : ""}`, ariaPressed: String(t === this.tab), onclick: () => { menuSounds.press(); this.open(t); } }, TABS[t]))),
      this.tab === "rivals" ? el("div", { className: "filters rival-pick" }, el("span", {}, "Tonight"),
        ...(list.length > 1 ? [choose("Opponent", String(this.rival), list.map((r, i) => [String(i), r.who.name + (r.nemesis ? " ★" : "")]), (v) => {
          this.rival = Number(v); this.box.querySelector(".sheet")!.scrollTop = 0; this.draw();
        })] : [])) : el("div", { className: "filters" },
        choose("Game", this.game, [["", "All games"], ...Object.entries(GAMES).map(([id, g]): [string, string] => [id, g.name])], (v) => this.pick(() => { this.game = v; this.mode = ""; })),
        ...(this.game && (modes.length > 1 || this.mode) ? [choose("Mode", this.mode, [["", "All modes"], ...modes.map((m): [string, string] => [m.id, m.name])], (v) => this.pick(() => { this.mode = v; }))] : []),
        choose("Period", this.period, PERIODS.map((p): [string, string] => [p, PERIOD[p]]), (v) => this.pick(() => { this.period = v as Period; }))),
    ], [
      el("div", { className: "board" }, ...body),
    ]);
  }
  private nothing(): Node[] { return [el("p", { className: "nothing" }, el("b", {}, "Nothing here yet"), "Matches count when at least two people play against each other, until somebody wins.")]; }

  private ranking({ ranking }: Boards): Node[] {
    if (!ranking.length) return this.nothing();
    return [
      el("table", {}, el("thead", {}, el("tr", {}, ...["", "Player", "Matches", "Score"].map((t) => el("th", {}, t)))), el("tbody", {}, ...ranking.map((p) =>
        el("tr", { className: `${p.me ? "me" : ""} ${p.place ? "" : "few"}` }, place(p.place), who(p),
          ...(p.place ? [el("td", {}, String(p.matches)), el("td", {}, el("b", {}, String(Math.round(p.score))))] : [el("td", { colSpan: 2 }, p.need)]))))),
      el("p", {}, this.game ? "The score is your chance to beat an average friend. It matters who you play against, and newer matches count more. Bots don't count."
        : "The average of your scores in all games. A game that you don't play counts a little below average."),
    ];
  }

  private stats({ stats }: Boards): Node[] {
    if (!stats.length) return this.nothing();
    const s = stats.find((b) => b.id === this.stat) ?? stats[0], sort = Math.min(this.sort, s.columns.length - 1), average = (c: number) => ["each", "share", "ratio"].includes(s.columns[c]);
    // An average of one match says nothing, so those come last.
    const last = (r: { few: boolean }) => Number(average(sort) && r.few), rows = [...s.rows].sort((a, b) => last(a) - last(b) || b.values[sort] - a.values[sort]);
    return [
      el("div", { className: "chips" }, ...stats.map((b) => el("button", { className: `candy small${b === s ? " on" : ""}`, ariaPressed: String(b === s), onclick: () => { this.stat = b.id; this.sort = 0; this.draw(); } }, b.name))),
      el("table", {}, el("thead", {}, el("tr", {}, el("th"), el("th", {}, "Player"), ...s.columns.map((c, i) => el("th", {}, s.columns.length < 2 ? COLUMN[c]
        : el("button", { className: i === sort ? "on" : "", onclick: () => { this.sort = i; this.draw(); } }, COLUMN[c]))))),
        el("tbody", {}, ...rows.map((r) => el("tr", { className: `${r.me ? "me" : ""} ${last(r) ? "few" : ""}` }, place(last(r) ? 0 : 1 + rows.filter((o) => !last(o) && o.values[sort] > r.values[sort]).length), who(r),
          ...r.values.map((v, i) => el("td", {}, i === sort ? el("b", {}, show(s.columns[i], v, s.unit)) : show(s.columns[i], v, s.unit))))))),
      el("p", {}, [s.about && `${s.about}.`, s.columns.includes("best") && "The best match only counts with normal settings."].filter(Boolean).join(" ")),
    ];
  }

  private awards({ awards, you }: Boards): Node[] {
    const mine = [you.nemesis && `Your nemesis: ${you.nemesis}`, you.victim && `Your favourite victim: ${you.victim}`].filter(Boolean) as string[];
    if (!awards.length && !mine.length) return [el("p", { className: "nothing" }, el("b", {}, "No awards yet"), "They come by themselves after a few matches.")];
    return [...mine.map((t) => el("p", { className: "mine" }, t)), el("ul", { className: "awards" }, ...awards.map((a) => el("li", {}, el("b", {}, a.title), el("span", {}, a.about), el("em", {}, a.who, el("small", {}, a.detail)))))];
  }
}
