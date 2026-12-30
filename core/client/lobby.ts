import "./lobby.css";
import { TEAM_NAMES } from "../shared/config.ts";
import type { SkinDef } from "../shared/common.ts";
import { TEAM_COLORS } from "./character.ts";
import { el } from "./dom.ts";
import { menuSounds } from "./menu-sounds.ts";
import { face } from "./portraits.ts";
import { icon } from "./wardrobe.ts";

export const CROWN = '<path d="M2 6.500l5.500 4L12 3l4.500 7.500 5.500-4L19.800 20H4.200z"/>', CHECK = '<path d="M9.300 20.500L1.800 13l3.500-3.500 4 4L18.700 4l3.500 3.500z"/>', PLUS = '<path d="M9 2.500h6V9h6.500v6H15v6.500H9V15H2.500V9H9z"/>';
const CROSS = '<path d="M4.500 1L12 8.500 19.500 1 23 4.500 15.500 12 23 19.500 19.500 23 12 15.500 4.500 23 1 19.500 8.500 12 1 4.500z"/>';
/** The head of a small robot. */
const ROBOT = '<path fill-rule="evenodd" d="M12 1a2 2 0 0 1 1 3.700V7h5a4 4 0 0 1 4 4v7a4 4 0 0 1-4 4H6a4 4 0 0 1-4-4v-7a4 4 0 0 1 4-4h5V4.700A2 2 0 0 1 12 1zM8 11.500a2.200 2.200 0 1 0 0 4.400a2.200 2.200 0 1 0 0-4.400zM16 11.500a2.200 2.200 0 1 0 0 4.400a2.200 2.200 0 1 0 0-4.400z"/>';
/** The little arrow of something that opens a list. */
export const down = (): SVGSVGElement => { const s = icon('<path d="M1 1h10L6 7z"/>'); s.setAttribute("viewBox", "0 0 12 8"); s.setAttribute("class", "dn"); return s; };

const press = (f: () => void) => () => { menuSounds.press(); f(); };
const mark = (d: string, className: string): HTMLElement => el("i", { className }, icon(d));

/** Somebody in the bar at the bottom. */
export interface Seat { id: string; name: string; color: string; skin: SkinDef; team: number; bot: boolean; host: boolean; me: boolean; ready: boolean }
export interface CrewDoes { join(team: number): void; away(id: string): void; more(): void }
/** Everybody who plays as small faces, in their teams when there are any. Whoever may choose sends bots away here, and gets more of them. */
export function crewBar(seats: Seat[], o: { teams: number; mine: number; may: boolean; room: boolean }, act: CrewDoes): Node[] {
  const seat = (p: Seat): HTMLElement => {
    const name = el("b", {}, p.name), inner = [face(p.color, p.skin), name], className = `who${p.bot ? " bot" : ""}${p.me ? " me" : ""}${p.host ? " host" : ""}${p.ready ? " set" : ""}`;
    if (p.bot) inner.push(mark(ROBOT, "robot")); if (p.host) inner.push(mark(CROWN, "crown")); if (p.ready) inner.push(mark(CHECK, "ready"));
    const e = p.bot && o.may ? el("button", { className: `${className} out`, ariaLabel: `Send ${p.name} away`, tip: `Send ${p.name} away`, onclick: press(() => act.away(p.id)) }, ...inner, mark(CROSS, "cross"))
      : el("div", { className, tip: { name: p.name, text: [p.bot ? "A bot" : p.me ? "You" : "", p.host ? "The host" : "", p.ready ? "Ready" : ""].filter(Boolean).join(". ") } }, ...inner);
    e.dataset.id = p.id; e.style.setProperty("--c", p.color); return e;
  };
  const more = o.may && o.room ? [el("button", { className: "who more", ariaLabel: "One more bot", tip: "One more bot", onclick: press(act.more) }, el("span", { className: "plus" }, icon(PLUS)), el("b", {}, "Bot"))] : [];
  if (!o.teams) return [el("div", { className: "faces" }, ...seats.map(seat), ...more)];
  return [...Array.from({ length: o.teams }, (_, i) => {
    const t = i + 1, mine = o.mine === t, head = el("button", { className: "join-team" + (mine ? " yours" : ""), disabled: mine, ariaLabel: mine ? `You are ${TEAM_NAMES[t]}` : `Join ${TEAM_NAMES[t]}`, onclick: press(() => act.join(t)) }, mine ? TEAM_NAMES[t] : o.teams > 4 ? "Join" : `Join ${TEAM_NAMES[t]}`);
    const box = el("div", { className: "team" }, el("div", { className: "faces" }, ...seats.filter((p) => p.team === t).map(seat)), head); box.style.setProperty("--c", TEAM_COLORS[t]); return box;
  }), ...more];
}

/** One of a few, for on a card: buttons where there is room, and a list that folds out on a phone unless it is `open`. Whoever may not choose reads what it is. */
export function choice(name: string, all: [id: string, name: string][], on: string, may: boolean, act: (id: string) => void, open = false): HTMLElement {
  const now = all.find(([id]) => id === on)?.[1] ?? "";
  if (!may || all.length < 2) return el("div", { className: "pick-one fixed" }, el("b", {}, name), el("span", {}, now));
  const list = el("select", { ariaLabel: name, onchange: () => { menuSounds.press(); act(list.value); } }, ...all.map(([id, n]) => el("option", { value: id, selected: id === on }, n)));
  return el("div", { className: "pick-one" + (open ? " open" : "") + (all.length > 5 ? " many" : ""), role: "group", ariaLabel: name }, el("b", {}, name), el("div", { className: "seg" }, ...all.map(([id, n]) => el("button", { className: "candy small" + (id === on ? " on" : ""), ariaPressed: String(id === on), onclick: press(() => { if (id !== on) act(id); }) }, n))), ...(open ? [] : [list]));
}
