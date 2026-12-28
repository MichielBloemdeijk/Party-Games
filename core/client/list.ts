import type { Listed, Listing } from "../shared/achievements.ts";
import { el } from "./dom.ts";
import { GAMES } from "./games.ts";
import { Pane } from "./pane.ts";
import { playerCode } from "./player.ts";

/** How many names fit behind an achievement. */
const NAMES = 5;
const names = (who: string[]) => who.length > NAMES ? `${who.slice(0, NAMES - 1).join(", ")} and ${who.length - NAMES + 1} others` : who.join(", ");

function row(a: Listed): HTMLElement {
  const bar = el("u", {}, el("i")), counts = a.goal > 1 && !a.earned;
  (bar.firstChild as HTMLElement).style.width = `${Math.min(100, (100 * a.times) / a.goal)}%`;
  return el("li", { className: a.earned ? "got" : "" }, el("b", {}, a.title), el("span", {}, a.about),
    ...(counts ? [bar, el("small", {}, `${a.times} of ${a.goal}`)] : []), ...(a.who.length ? [el("small", {}, `Earned by ${names(a.who)}`)] : []));
}

/** What you can earn in this game, or without one in every game, and who has it. The button for it is in the menu and the main menu. */
export class AchievementList extends Pane {
  readonly button = el("button", { hidden: true, onclick: () => { this.toggle(); this.button.blur(); void this.refresh(); } });
  private game: string;
  private title: string;
  constructor(game = "", title = "") { super("list"); this.game = game; this.title = title; }

  async refresh(): Promise<void> {
    let all: Listing;
    try { all = await (await fetch("/achievements", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code: playerCode }), signal: AbortSignal.timeout(3000) })).json(); }
    catch { return; }
    const own: [string, Listed[]][] = this.game ? [[this.title, all[this.game] ?? []]] : Object.entries(GAMES).map(([id, g]) => [g.name, all[id] ?? []]);
    const parts = [...own, ["In all games", all[""] ?? []] as [string, Listed[]]].filter(([, list]) => list.length), got = (list: readonly Listed[]) => `${list.filter((a) => a.earned).length} of ${list.length}`;
    this.button.hidden = !parts.length;
    this.button.textContent = `Achievements (${got(parts.flatMap(([, list]) => list))})`;
    const at = this.box.scrollTop;
    this.fill(...parts.flatMap(([title, list]) => [el("h2", {}, title, el("small", {}, got(list))), el("ul", { className: "earnable" }, ...list.map(row))]));
    this.box.scrollTop = at;
  }
}
