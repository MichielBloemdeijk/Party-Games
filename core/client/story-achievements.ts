import type { Listed, Listing } from "../shared/achievements.ts";
import { el } from "./dom.ts";
import { sign } from "./game-signs.ts";
import { GAMES } from "./games.ts";
import { playerCode } from "./player.ts";
import "./story-achievements.css";

function badge(game: string, a: Listed): HTMLElement {
  const cover = GAMES[game]?.image;
  const picture = el("div", { className: "badge", ariaHidden: "true" },
    ...(cover ? [el("img", { alt: "", loading: "lazy", src: cover })] : []),
    sign(a.earned ? "star" : "aim"));
  const text = el("div", {}, el("small", {}, game ? GAMES[game]?.name ?? game : "Across games"), el("b", {}, a.title), el("p", {}, a.about));
  if (a.earned) text.append(el("strong", {}, "Earned"));
  else if (a.goal > 1) {
    const fill = el("i");
    fill.style.width = `${Math.min(100, 100 * a.times / a.goal)}%`;
    text.append(el("div", { className: "badge-progress" }, el("span", { ariaHidden: "true" }, fill), `${a.times} of ${a.goal}`));
  }
  return el("li", { className: a.earned ? "earned" : "" }, picture, text);
}

/** The server records lifetime totals. A completed badge may be from an earlier match. */
function collection(page: HTMLElement, data: Listing): void {
  const game = location.pathname.split("/")[1];
  const all = Object.entries(data).flatMap(([id, list]) => list.map((a) => ({ id, a })));
  if (!all.length) {
    page.replaceChildren(el("p", { role: "status" }, "No achievements are available in these games."));
    return;
  }
  const earned = all.filter(({ a }) => a.earned).length;
  // Earned first, then the goals closest to completion. Break ties in favour of this game.
  const priority = (id: string) => id === game ? 0 : id === "" ? 1 : 2;
  const progress = (a: Listed) => a.earned ? 2 : a.times / a.goal;
  all.sort((x, y) => progress(y.a) - progress(x.a) || priority(x.id) - priority(y.id));
  const items = el("ul", { tabIndex: 0, ariaLabel: "Your achievements" });
  const filters = el("div", { className: "filters", role: "group", ariaLabel: "Show achievements" });
  const tabs = [["All", null], ["Earned", true], ["To earn", false]] as const;
  const show = (got: boolean | null) => {
    filters.querySelectorAll("button").forEach((b, i) => { b.ariaPressed = String(tabs[i][1] === got); });
    const cards = all.filter(({ a }) => got === null || got === a.earned).map(({ id, a }) => badge(id, a));
    if (!cards.length) cards.push(el("li", { role: "status" }, got ? "No badges earned yet. Check To earn for your first goal." : "You earned every badge!"));
    items.replaceChildren(...cards);
    items.scrollTop = 0;
  };
  for (const [label, got] of tabs) filters.append(el("button", { onclick: () => show(got) }, label));
  show(null);
  page.replaceChildren(el("div", { className: "summary" }, el("h2", {}, "All-time badges ", el("span", {}, `${earned} / ${all.length}`)), filters), items);
}

export function showAchievements(page: HTMLElement): void {
  const status = el("p", { role: "status" }, "Loading your achievements…");
  page.replaceChildren(status);
  // A new tab or a resized story replaces this page. Never put a late reply on the new page.
  void fetch("/achievements", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ code: playerCode }), signal: AbortSignal.timeout(5000),
  }).then(async (response) => {
    if (!response.ok) throw new Error();
    const data: Listing = await response.json();
    if (status.isConnected) collection(page, data);
  }).catch(() => {
    if (!status.isConnected) return;
    status.textContent = "Couldn’t load your achievements.";
    page.append(el("button", { onclick: () => showAchievements(page) }, "Try again"));
  });
}
