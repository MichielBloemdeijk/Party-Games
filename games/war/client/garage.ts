import { drawing } from "../../../core/client/drawing.ts";
import { el } from "../../../core/client/dom.ts";
import { save, saved } from "../../../core/client/session.ts";
import { HORNS, TRAILS } from "../helm.ts";

/** What you buy with stardust: tails and horns that everybody sees and hears. They never change how you fly. */
const DRAWN = [
  `<path d="M8 40C24 40 26 22 56 20" stroke="var(--own)" stroke-width="9" fill="none" stroke-linecap="round"/>`,
  `<g fill="none" stroke-width="4.5" stroke-linecap="round"><path d="M8 34C24 34 26 16 56 14" stroke="#ff5a5a"/><path d="M8 38.500C24 38.500 26 20.500 56 18.500" stroke="#ffd84d"/><path d="M8 43C24 43 26 25 56 23" stroke="#5be07a"/><path d="M8 47.500C24 47.500 26 29.500 56 27.500" stroke="#5aa8ff"/></g>`,
  `<g fill="#fff0a8"><path d="m14 34 3 6 6 1-4.500 4.500 1 6.500-5.500-3-5.500 3 1-6.500L5 41l6-1z"/><path d="m33 22 2.500 5 5.500 1-4 4 1 5.500-5-2.500-5 2.500 1-5.500-4-4 5.500-1z"/><path d="m51 10 2 4.500 5 .5-3.500 3.500 1 5-4.500-2.500-4.500 2.500 1-5L44 15l5-.5z"/></g>`,
  `<path d="M6 44C22 46 20 30 34 34 30 24 44 26 58 14 56 32 44 42 28 46 20 48 12 48 6 44z" fill="#ff7a2e"/><path d="M22 42c9 1 9-7 17-6 4-6 10-8 15-14-2 12-10 18-20 20-5 1-9 1-12 0z" fill="#ffe07a"/>`,
];
const HORN = [
  `<circle cx="17" cy="38" r="9" fill="#ff5a4d"/><path d="M23 34 48 18v32L24 43z" fill="#ffd166"/>`,
  `<path d="M12 40c0-8 8-10 14-9-6-9 0-19 10-19 8 0 12 5 12 11l10 3-10 4c1 14-8 20-20 20-9 0-16-4-16-10z" fill="#ffd84d"/><path d="m46 22 13 4-13 5z" fill="#ff8a2e"/><circle cx="38" cy="21" r="2.600" fill="#222"/>`,
  `<path d="M6 28h30l18-13v32L36 34H6z" fill="#ffd166"/><path d="M18 28v-8M25 28v-8M32 28v-8" stroke="#fff3c4" stroke-width="4" stroke-linecap="round"/>`,
  `<path d="M6 40h50l-7 12H14z" fill="#e8eeff"/><path d="M20 40V28h20v12z" fill="#ff5a4d"/><path d="M26 28V14h9v14z" fill="#ffd166"/><path d="M40 14c6-6 10 2 16-3" stroke="#fff" stroke-width="4" fill="none" stroke-linecap="round"/>`,
];
interface Own { dust: number; trail: number; horn: number; has: string[] }
export class Garage {
  readonly root = el("div", { className: "helm-shop", hidden: true });
  readonly own: Own = { dust: 0, trail: 0, horn: 0, has: ["t0", "h0"] };
  constructor(private changed: (horn: boolean) => void) {
    try { const o = JSON.parse(saved("war-garage") || "{}") as Partial<Own>; for (const k of ["dust", "trail", "horn"] as const) if (Number.isInteger(o[k])) this.own[k] = o[k]!; if (Array.isArray(o.has)) this.own.has = [...new Set(["t0", "h0", ...o.has.filter((x) => typeof x === "string")])]; } catch { /* starts empty */ }
    this.own.trail = Math.max(0, Math.min(TRAILS.length - 1, this.own.trail)); this.own.horn = Math.max(0, Math.min(HORNS.length - 1, this.own.horn));
  }
  earn(n: number): void { this.own.dust += n; this.keep(); if (!this.root.hidden) this.draw(); }
  private keep(): void { save("war-garage", JSON.stringify(this.own)); }
  toggle(on = this.root.hidden): void { this.root.hidden = !on; if (on) this.draw(); }
  private draw(): void {
    const o = this.own, row = (kind: "trail" | "horn", list: typeof TRAILS | typeof HORNS, art: string[]) => el("div", { className: "row" }, ...list.map((x, i) => {
      const id = `${kind[0]}${i}`, has = o.has.includes(id), picked = o[kind] === i, b = el("button", { className: `${picked ? "on" : ""}${has ? "" : " new"}`, disabled: !has && o.dust < x.price, ariaLabel: x.name, tip: { name: x.name, stats: has ? (picked ? "Equipped" : "Yours") : `${x.price} stardust`, warning: !has && o.dust < x.price ? `Need ${x.price - o.dust} more stardust` : undefined }, onclick: () => { if (!has) { o.dust -= x.price; o.has.push(id); } o[kind] = i; this.keep(); this.draw(); this.changed(kind === "horn"); } }, drawing(`war-${id}`, () => ({ viewBox: "0 0 64 64", svg: art[i] })), el("small", {}, has ? x.name : el("i"), has ? "" : String(x.price)));
      return b;
    }));
    this.root.replaceChildren(el("header", {}, el("b", {}, "Stardust shop"), el("span", {}, el("i"), String(o.dust)), el("button", { className: "shut", ariaLabel: "Close", tip: "Close", onclick: () => this.toggle(false) }, "×")), row("trail", TRAILS, DRAWN), row("horn", HORNS, HORN));
  }
}
