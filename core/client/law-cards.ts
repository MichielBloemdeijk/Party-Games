import "./law-cards.css";
import { LAWS, type Law } from "../shared/laws.ts";
import { el } from "./dom.ts";
import { LAW_SIGNS, sign } from "./game-signs.ts";

/** One law as a card: its symbol on a seal, its name and what it does. With `pick` you can choose it. `extra` stands at the end, for example the head of who wrote it, and `over` above the name. */
export function lawCard(law: Law, o: { pick?: () => void; on?: boolean; extra?: HTMLElement; over?: (Node | string)[] } = {}): HTMLElement {
  const kids = [el("i", { className: "seal" }, sign(LAW_SIGNS[law])), el("div", {}, ...(o.over ? [el("small", {}, ...o.over)] : []), el("b", {}, LAWS[law][0]), el("span", {}, LAWS[law][1])), ...(o.extra ? [o.extra] : [])], className = `edict${o.on ? " on" : ""}`;
  return o.pick ? el("button", { className, onclick: o.pick }, ...kids) : el("div", { className }, ...kids);
}
/** A few laws to choose from. */
export const lawCards = (laws: Law[], chosen: Law | "" | null | undefined, pick: (l: Law) => void): HTMLElement => el("div", { className: "edicts" }, ...laws.map((l) => lawCard(l, { pick: () => pick(l), on: l === chosen })));
