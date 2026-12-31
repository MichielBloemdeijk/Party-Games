import type { Room } from "@colyseus/sdk";
import { TEAM_NAMES } from "../shared/config.ts";
import { killRatio, type MatchRow } from "../shared/stats.ts";
import { TEAM_COLORS } from "./character.ts";
import { el } from "./dom.ts";
import "./match-table.css";

interface Column { label: string; value(row: MatchRow): string | number }
const combat: Column[] = [
  { label: "Kills", value: p => p.kills },
  { label: "Deaths", value: p => p.deaths },
  { label: "K/D", value: killRatio },
];

/** Attach once to a player or TV room. Return a button for revisiting the last result in Settings. */
export function matchTable(room: Room, me = "", columns: Column[] = combat) {
  const title = el("h2", { className: "fat" }), scroll = el("div", { className: "mt-list" });
  function table(players: MatchRow[]) {
    const labels = ["#", "Player", ...columns.map(c => c.label)];
    const head = el("tr", {}, ...labels.map(label => el("th", { scope: "col" }, label)));
    const rows = players.map(p => {
      const who = el("div", {}, el("span", {}, p.name));
      if (p.bot || p.id === me) who.append(el("small", {}, p.bot ? "Bot" : "You"));
      const place = el("td", {}, String(p.place));
      if (p.team) {
        place.style.borderColor = TEAM_COLORS[p.team];
        place.ariaLabel = TEAM_NAMES[p.team] + ", place " + p.place;
      }
      return el("tr", { className: p.id === me ? "mine" : "" }, place, el("th", { scope: "row" }, who),
        ...columns.map(c => el("td", {}, String(c.value(p)))));
    });
    return el("table", {}, el("thead", {}, head), el("tbody", {}, ...rows));
  }
  const close = el("button", { className: "candy small", onclick: () => panel.close() }, "Close");
  const panel = el("dialog", { className: "match-table", ariaLabel: "Match results" },
    el("section", { className: "plate2" }, el("header", {}, el("div", {}, el("small", {}, "Match results"), title), close), scroll));
  panel.onkeydown = e => e.stopPropagation();
  document.body.append(panel);
  const last = el("button", { className: "candy small", hidden: true, onclick: () => {
    panel.close();
    close.hidden = false;
    panel.showModal();
    scroll.scrollTop = 0;
  } }, "Last match");

  let phase = "", ready = false;
  function show() {
    // Give the podium the first part of the celebration, using the same clock on every screen.
    if (!ready || room.state.timer > 6 || panel.open) return;
    ready = false;
    close.hidden = true;
    panel.show();
    scroll.scrollTop = 0;
    const mine = scroll.querySelector(".mine");
    if (mine) mine.scrollIntoView({ block: "center" });
  }
  room.onMessage("matchTable", (players: MatchRow[]) => {
    if (phase !== "results" || !players.length) return;
    title.textContent = room.state.winner;
    // Everyone should fit on a TV without having to reach for a mouse.
    const split = !me && players.length > 12, half = Math.ceil(players.length / 2);
    panel.classList.toggle("many", split);
    scroll.replaceChildren(...(split ? [players.slice(0, half), players.slice(half)] : [players]).map(table));
    last.hidden = false;
    ready = true;
    show();
  });
  room.onStateChange(() => {
    if (phase !== room.state.phase) {
      phase = room.state.phase;
      ready = false;
      panel.close();
      if (phase === "results") room.send("matchTable");
    }
    if (ready) show();
  });
  room.onReconnect(() => { if (phase === "results") room.send("matchTable"); });
  room.onLeave(() => panel.close());
  return last;
}
