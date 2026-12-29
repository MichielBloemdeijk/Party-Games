import { SKINS, SKIN_FIELDS, type SkinDef } from "../shared/common.ts";
import { mixed } from "../shared/outfit.ts";
import type { Rival, RivalNews, RivalPerson, RivalScore } from "../shared/rivals.ts";
import { COLORS } from "./character.ts";
import { el } from "./dom.ts";
import { sign } from "./game-signs.ts";
import { GAMES, roundImage } from "./games.ts";
import { face } from "./portraits.ts";
import "./rivals.css";

function gameName({ game, mode }: { game: string; mode: string }): string {
  const g = GAMES[game], label = g?.rounds?.[mode]?.name;
  if (!g || !label || g.name === label) return g?.name ?? game;
  return g.collection ? label : `${g.name} · ${label}`;
}

/** A private nudge to the two people involved, wherever they started this rivalry. */
export function rivalNotice(n: RivalNews, me: string, name: string): HTMLElement {
  const won = n.by === me, title = n.run === 1 ? (won ? "Revenge!" : `${name} got revenge!`)
    : won ? `${n.run} in a row!` : n.nemesis ? `Nemesis! ${n.run} in a row` : `${name} got ${n.run} in a row!`;
  const score = won ? `${n.score} – ${n.against}` : `${n.against} – ${n.score}`;
  return el("div", { className: won ? "rival-win" : "rival-loss" },
    sign(n.run === 1 ? "turn" : "hit"), el("div", {}, el("strong", {}, title), el("span", {}, `You  ${score}  ${name}`),
      ...(n.previous.game !== n.game || n.previous.mode !== n.mode ? [el("small", {}, `Last time in ${gameName(n.previous)}`)] : [])));
}

const blank = Object.fromEntries(Object.entries(SKIN_FIELDS).map(([k, f]) => [k, f.def]));
function portrait(p: RivalPerson, me: boolean): HTMLElement {
  const color = COLORS[p.color] ?? COLORS[0], skin = mixed(p.skin) ?? { ...blank, ...SKINS[p.skin] } as SkinDef;
  const name = me ? "You" : p.name, mid = Math.ceil(name.length / 2);
  const label = name.length > 7 && !name.includes(" ") ? [name.slice(0, mid), el("wbr"), name.slice(mid)] : [name];
  const frame = el("div", { className: "rival-face" }, face(color, skin), el("b", {}, ...label));
  frame.style.setProperty("--letters", String(name.length));
  frame.style.setProperty("--player", color);
  return frame;
}
const pair = ([you, them]: number[]) => `${you} – ${them}`;
const draws = (s: RivalScore) => s.ties === 1 ? "1 draw" : `${s.ties} draws`;
const stat = (title: string, [you, them]: number[]) =>
  el("div", { className: "rival-stat" }, el("b", {}, String(you)), title, el("b", {}, String(them)));

/** Some modes have a name and a picture of their own. Keep the others together under the game. */
function cards(games: Rival["games"]): Rival["games"] {
  const all = new Map<string, Rival["games"][number]>();
  for (const g of games) {
    const key = gameName(g), row = all.get(key);
    if (!row) { all.set(key, { ...g, hits: [...g.hits], wins: [...g.wins] }); continue; }
    for (const side of [0, 1]) { row.wins[side] += g.wins[side]; row.hits[side] += g.hits[side]; }
    row.ties += g.ties;
    row.what ||= g.what;
  }
  return [...all.values()];
}

/** The order of the scores stays the same all the way down. */
export function rivalBoard(me: RivalPerson, r?: Rival): HTMLElement {
  if (!r) return el("p", { className: "nothing" }, el("b", {}, "No rivals yet"), "Finish a match against a friend or knock them out to start a rivalry. Bots and practice don’t count.");
  const moves = r.hits[0] + r.hits[1] > 0, finished = r.wins[0] + r.wins[1] + r.ties > 0;
  const run = Math.max(...r.run), side = r.run[0] ? 0 : 1, lead = side ? r.who.name : "You";
  const recent = run > 1 ? `${lead} won the last ${run} duels`
    : r.last ? `${lead} ${r.revenge[side] ? "got revenge" : "won a duel"} in ${gameName(r.last)}` : "";
  const total = el("b", {}, pair(moves ? r.hits : r.wins));
  total.style.setProperty("--digits", String(total.textContent!.length));
  return el("section", { className: "rivals" },
    el("div", { className: "rival-duel" }, portrait(me, true),
      el("div", { className: "rival-total" }, el("small", {}, r.nemesis ? "Your nemesis" : "Head to head"),
        total, el("strong", {}, moves ? "Duels won" : "Finished ahead")),
      portrait(r.who, false)),
    ...(recent ? [el("div", { className: "rival-streak" }, sign(run === 1 && r.revenge[side] ? "turn" : "hit"), recent)] : []),
    el("div", { className: "rival-stats" },
      ...(moves ? [stat("Revenge", r.revenge), stat("Best streak", r.best)] : []),
      ...(moves && finished ? [stat("Finished ahead", r.wins)] : []),
      ...(r.ties ? [el("div", { className: "rival-draw" }, draws(r))] : [])),
    el("div", { className: "rival-games" }, ...cards(r.games).map((g) =>
      el("div", {}, el("img", { alt: "", src: roundImage(`${g.game}/${g.mode}`) }),
        el("div", {}, el("b", {}, gameName(g)),
          ...(g.what ? [el("span", {}, `${g.what}  ${pair(g.hits)}`)] : []),
          ...(g.wins[0] + g.wins[1] + g.ties ? [el("span", {}, `Finished ahead  ${pair(g.wins)}${g.ties ? ` · ${draws(g)}` : ""}`)] : []))))),
    el("p", {}, moves ? "Knockouts, hits and steals win duels. Lose one and win the next against the same player for revenge. Your nemesis is the player who got you most often, at least twice."
      : "Across tonight’s matches, whoever finishes higher wins the head-to-head. Teammates, bots and practice don’t count."));
}
