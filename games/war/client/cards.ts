import { el } from "../../../core/client/dom.ts";
import { explain } from "../../../core/client/tooltip.ts";
import { ALSO, BRANCHES, HONOURS, LEADERS, TECHS, type Also, type Choice, type Idea, type Leader, type Part, type Title } from "../deck.ts";
import { KINDS, type Kind } from "../map.ts";
import { chip, emblem } from "./emblems.ts";
import { amount, icon, type Icon } from "./icons.ts";

/** Every picture in this folder has the name of what it is about: a technology, a leader, an event, a wonder. art/cards makes them. */
const PICTURES = Object.fromEntries(Object.entries(import.meta.glob("./pictures/*.webp", { eager: true, query: "?url", import: "default" }) as Record<string, string>).map(([k, v]) => [k.slice(11, -5), v]));
export const art = (name: string, className = "art"): HTMLImageElement => el("img", { src: PICTURES[name] ?? "", alt: "", className, decoding: "async", draggable: false });
/** So that a window opens with its pictures. */
let loaded = false;
export function preload(): void {
  if (loaded) return;
  loaded = true;
  for (const src of Object.values(PICTURES)) { const i = new Image(); i.decoding = "async"; i.src = src; }
}
export const dot = chip;
/** The face of an empire: its leader, in the colour of its people. */
export function face(leader: Leader | "", color: string, className = ""): HTMLElement {
  const f = el("i", { className: `face ${className}` }, ...(leader ? [art(leader, "")] : [emblem(color)]));
  f.style.setProperty("--who", color);
  return f;
}
/** Readouts also open with a quick tap. Buttons keep that tap for their action. */
export function tip<T extends HTMLElement>(e: T, title: string, text = ""): T {
  e.ariaLabel ??= title;
  if (e.matches(".stat, .good")) e.tabIndex = 0;
  return explain(e, { name: title, text, tap: e.matches("button") ? undefined : "full" });
}

/** Half a star is easier to read as a sign. */
export const halves = (n: number): string => (n % 1 === 0.5 ? `${Math.floor(n) || ""}½` : String(n));
const each = (p: Part, sign: "+" | "-" | "") => KINDS.filter((k) => p[k]).map((k) => { const e = amount(`${sign}${p[k]}`, k); e.classList.add("chip", ...(sign ? [sign === "+" ? "plus" : "minus"] : [])); return e; });
export const chips = each;
/** What you get of everything, as short as it can be. */
export function goods(p: Part, sign: "+" | "-" | "" = "+"): Node[] {
  const n = p.energy ?? 0;
  return n && KINDS.every((k) => p[k] === n) ? [el("span", { className: `amt chip ${sign === "-" ? "minus" : "plus"}` }, `${sign}${n}`, ...KINDS.map((k) => icon(k)))] : each(p, sign);
}
const ALSO_ICON = { fleet: "fleet", train: "admiral", star: "star", mine: "hammer", gate: "gate", sale: "idea", look: "eye", dare: "star", lose: "fleet" } as const satisfies Record<Also, Icon>;
const also = (a: Also) => el("span", { className: `amt chip ${a === "lose" ? "minus" : "plus"}` }, icon(ALSO_ICON[a]), ALSO[a]);
function reward(c: Choice, fleetEnergy?: number): Node[] {
  if (fleetEnergy !== undefined) return [el("span", { className: "amt chip" }, fleetEnergy ? "Fleets full" : "Energy full"), ...goods({ energy: fleetEnergy })];
  return [...(c.get ? goods(c.get) : []), ...(c.also ? [also(c.also)] : [])];
}
/** What a choice costs and brings. */
export function terms(c: Choice, fleetEnergy?: number): Node[] {
  return [...(c.pay ? goods(c.pay, "-") : []), ...(c.luck === undefined ? [] : [el("span", { className: "amt chip luck" }, icon("dice"), `${Math.round(c.luck * 100)}%`)]),
    ...reward(c, fleetEnergy), ...(c.oops ? [el("span", { className: "or" }, "or"), ...goods(c.oops, "-")] : [])];
}
/** What came of a choice. */
export function outcome(c: Choice, won: boolean, fleetEnergy?: number): Node[] {
  if (!won) return c.oops ? goods(c.oops, "-") : [];
  return [...(fleetEnergy !== undefined && c.pay ? goods(c.pay, "-") : []), ...reward(c, fleetEnergy)];
}

/** The card and its place on the tree show the reward of this war. */
export function techAbout(idea: Idea, masterpiece: number): string {
  const t = TECHS[idea];
  return t.tier === 3 ? `${t.about} +${masterpiece} base stars per chapter.` : t.about;
}

/** A small round picture of a technology. */
export function node(idea: Idea, state: "known" | "open" | "shut" | "card", masterpiece: number): HTMLElement {
  const t = TECHS[idea];
  return tip(el("i", { className: `node ${t.branch} ${state}` }, art(idea, ""), ...(state === "known" ? [icon("check")] : state === "shut" ? [icon("lock")] : [])), t.name, `${BRANCHES[t.branch]}, step ${t.tier}. ${techAbout(idea, masterpiece)}`);
}
export const honour = (t: Title): HTMLElement => tip(el("i", { className: "honour-mark" }, icon(t)), HONOURS[t].name, HONOURS[t].about);
/** Good and bad about a leader. */
export const traits = (l: Leader): Node[] => [el("p", { className: "good-side" }, icon("check"), el("span", {}, LEADERS[l].good)), el("p", { className: "bad-side" }, icon("close"), el("span", {}, LEADERS[l].bad))];
export const kindOf = (p: Part): Kind | undefined => KINDS.find((k) => p[k]);
/** A line with a picture, for everything that happened. */
export function tile(picture: string | HTMLElement, title: (Node | string)[], text: (Node | string)[] = [], className = ""): HTMLElement {
  return el("div", { className: `tile ${className}` }, typeof picture === "string" ? art(picture) : picture, el("div", {}, el("b", {}, ...title), ...(text.length ? [el("span", {}, ...text)] : [])));
}
