import { TEAM_COLORS } from "../../../core/client/character.ts";
import { $, el, setText } from "../../../core/client/dom.ts";
import type { HelpPart } from "../../../core/client/help.ts";
import { TEAM_NAMES } from "../../../core/shared/config.ts";
import { hanging, matesOf, tied } from "../group.ts";
import type { ElasticState, Fx, Player } from "../schema.ts";
import type { Content } from "../spec.ts";
import type { Pos, View } from "./view.ts";

/** The text of the window that explains the game, with the numbers of this match. */
export function rulesText(content: Content, state: ElasticState, touch: boolean): HelpPart[] {
  const m = content.modes[state.mode] ?? Object.values(content.modes)[0], three = m.groupSize > 2, group = three ? "trio" : "pair", s = (n: number) => `${n} ${n === 1 ? "second" : "seconds"}`;
  const rules: HelpPart = ["How to play", [
    three ? "You and your two partners are on one rubber band, with a knot in the middle that follows you. Bots fill the empty places." : "You and your partner are tied together by a rubber band. Without a partner you get a bot.",
    "Walk apart until the band is <b>tight</b>. It then knocks away everybody it touches. A loose band does nothing.",
    `<b>Yank</b> to pull your ${three ? "partners" : "partner"} towards you at full speed. They bowl over everybody in their way.`,
    `Somebody over the edge dangles from the band. ${three ? `Anybody who still stands can yank them back, even two at once. After ${s(m.hangTime)} you all fall.` : `Yank them back within ${s(m.hangTime)}, or you both fall.`}`,
    `One point for every ${group} you knock off completely.${m.timeLimit ? ` Most points after ${s(m.timeLimit)} wins.` : ""}${m.crumbleAfter ? " Meanwhile the floor breaks away, until one piece is left." : ""}`,
  ]];
  // On a phone the controls come first, because the rest may not fit.
  return touch
    ? [["Controls", ["Left thumb: walk.", "Right thumb: tap anywhere on the right to yank."]], rules]
    : [rules, ["Controls", ["<kbd>WASD</kbd> or arrow keys: walk.", "<kbd>Space</kbd> or click: yank.", "<kbd>H</kbd> this window, <kbd>Esc</kbd> menu."]]];
}

/** Everything on the screen that is not 3D. */
export class Hud {
  private plates = new Map<string, HTMLElement>();
  private name = el("b", {}, "Yank");
  private fill = el("u");
  private slot = el("div", { className: "slot" }, this.name, el("span", {}, "Space / click"), this.fill);
  private scoreKey = "";

  constructor(onMenu: () => void, help: HTMLElement) {
    help.classList.add("how");
    $("info").append(el("button", { onclick: onMenu }, "Menu", el("span", { className: "key" }, " (Esc)")), " ", help);
    $("slots").append(this.slot);
  }

  /** `ready` is how far your yank has recharged, from 0 to 1. */
  update(state: ElasticState, content: Content, me: string, view: View, pos: Pos, ready: number): void {
    this.banner(state, content, me);
    this.names(state, me, view, pos);
    this.scores(state, me);
    this.slot.classList.toggle("wait", ready < 1);
    this.fill.style.transform = `scaleX(${ready.toFixed(3)})`;
  }

  private banner(state: ElasticState, content: Content, me: string): void {
    const self = state.players.get(me), mode = content.modes[state.mode], seconds = (p: Player) => Math.max(1, Math.ceil(p.hang));
    let text = "", small = "";
    if (state.phase === "countdown") { text = String(Math.max(1, Math.ceil(state.timer))); small = content.levels[state.level]?.name ?? ""; }
    else if (state.phase === "results") text = state.winner;
    else if (state.phase === "playing") {
      const low = matesOf<Player>(state.players as never, me, mode?.groupSize ?? 2).map(([, q]) => q).filter(hanging), left = mode?.timeLimit ? Math.max(0, mode.timeLimit - state.timer) : 0;
      if (self && low.length && tied(self) && !hanging(self)) text = `YANK! ${Math.min(...low.map(seconds))}`;
      else if (self && hanging(self)) text = `Hold on! ${seconds(self)}`;
      if (left) small = `${Math.floor(left / 60)}:${String(Math.floor(left % 60)).padStart(2, "0")}`;
    }
    if ($("banner").dataset.k === text + small) return;
    $("banner").dataset.k = text + small;
    $("banner").replaceChildren(text, el("small", {}, small));
  }

  /** The name above everybody, and a cry for help from whoever dangles. */
  private names(state: ElasticState, me: string, view: View, pos: Pos): void {
    for (const [id, plate] of this.plates) if (!state.players.has(id)) { plate.remove(); this.plates.delete(id); }
    const shown: { plate: HTMLElement; x: number; y: number; w: number; h: number }[] = [];
    for (const [id, p] of state.players) {
      let plate = this.plates.get(id);
      if (!plate) {
        this.plates.set(id, (plate = el("div", { className: "plate" }, el("b"), el("span"))));
        $("plates").append(plate);
      }
      plate.style.display = tied(p) ? "" : "none";
      const help = state.phase !== "lobby" && hanging(p) ? `HELP ${Math.max(1, Math.ceil(p.hang))}` : "", name = id === me && state.phase !== "lobby" ? "" : p.name;
      setText(plate.firstElementChild!, help);
      setText(plate.lastElementChild!, name);
      if (!tied(p)) continue;
      const at = pos(p), { x, y } = view.stage.toScreen(at.x, 1.95, at.y);
      // Letters of the name are about 7 pixels wide, and those of HELP 13.
      shown.push({ plate, x, y, w: Math.max(name.length * 7, help.length * 13), h: (help ? 27 : 0) + (name ? 16 : 0) });
    }
    // In a crowd the texts move up for each other, starting with the lowest.
    shown.sort((a, b) => b.y - a.y);
    shown.forEach((a, i) => {
      for (const b of shown.slice(0, i).sort((p, q) => q.y - p.y)) if (a.h && b.h && Math.abs(a.x - b.x) < (a.w + b.w) / 2 && a.y > b.y - b.h && b.y > a.y - a.h) a.y = b.y - b.h;
      a.plate.style.transform = `translate(${a.x.toFixed(1)}px, ${a.y.toFixed(1)}px) translate(-50%, -100%)`;
    });
  }

  /** One line for every group. */
  private scores(state: ElasticState, me: string): void {
    const all = [...state.players].filter(([, p]) => p.inGame), key = all.map(([id, p]) => [id, p.name, p.kos, p.team].join()).join("|");
    if (key === this.scoreKey) return;
    this.scoreKey = key;
    $("scores").replaceChildren(...TEAM_COLORS.flatMap((color, t) => {
      const team = all.filter(([, p]) => p.team === t);
      if (!t || !team.length) return [];
      const dot = el("i");
      dot.style.background = color;
      // On a phone there is only room for the colour.
      const names = el("span", {}, team.map(([id, p]) => (id === me ? "You" : p.name)).join(" + "));
      names.dataset.team = team.some(([id]) => id === me) ? `${TEAM_NAMES[t]} (you)` : TEAM_NAMES[t];
      return [el("div", { className: "team" }, dot, names, el("span", {}, String(team.reduce((n, [, p]) => n + p.kos, 0))))];
    }));
  }

  event(f: Fx, state: ElasticState): void {
    if (f.k !== "out") return;
    const team = (id: string) => { const t = state.players.get(id)?.team ?? 0, name = el("b", {}, TEAM_NAMES[t]); name.style.color = TEAM_COLORS[t]; return name; };
    const line = f.by ? el("div", {}, team(f.by), " knocked off ", team(f.id)) : el("div", {}, team(f.id), " fell off");
    $("feed").append(line);
    while ($("feed").children.length > 5) $("feed").firstChild!.remove();
    setTimeout(() => line.remove(), 4000);
  }
}
