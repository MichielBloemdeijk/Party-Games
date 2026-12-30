import { el, setText } from "./dom.ts";
import { menuSounds } from "./menu-sounds.ts";

/** Something to set, which looks the same in every game. The menu keeps it up to date, also when somebody else changes it. */
export interface Option { root: HTMLElement; update(may: boolean): void }
type Say = string | (() => string);
const text = (s: Say): string => (typeof s === "string" ? s : s());

/** One of a few. Put it in `personal` when it is only for you, and in `shared` when it counts for everybody. */
export function pick<T extends string | number | boolean>(name: Say, all: readonly (readonly [label: string, value: T])[], now: () => T | undefined, set: (value: T) => void, more: { note?: Say; /** Only when it means something. */ when?(): boolean; /** Left out for people without a keyboard. */ keys?: boolean } = {}): Option {
  const head = el("b"), note = el("p", { className: "note2" }), seg = el("div", { className: "seg" });
  const buttons = all.map(([label, value]) => el("button", { className: "candy small", type: "button", onclick: () => { menuSounds.press(); set(value); show(may); } }, label));
  let may = true;
  function show(can: boolean): void {
    may = can; const on = more.when?.() ?? true; if (root.hidden === on) root.hidden = !on; if (!on) return;
    const v = now(), said = text(name); setText(head, said); if (root.ariaLabel !== said) root.ariaLabel = said; setText(note, more.note ? text(more.note) : "");
    buttons.forEach((b, i) => { const mine = all[i][1] === v; if (b.disabled === may) b.disabled = !may; if (b.ariaPressed !== String(mine)) { b.ariaPressed = String(mine); b.classList.toggle("on", mine); } });
  }
  seg.append(...buttons);
  const root = el("div", { className: "option" + (more.keys ? " by-key" : ""), role: "group" }, head, seg, note);
  return { root, update: show };
}
export const onOff = (name: Say, now: () => boolean, set: (on: boolean) => void, more?: Parameters<typeof pick>[4]): Option => pick(name, [["On", true], ["Off", false]], now, set, more);
/** A number, by sliding. */
export function slide(name: string, [min, max, step]: [number, number, number], now: () => number, set: (value: number) => void): Option {
  const bar = el("input", { type: "range", min: String(min), max: String(max), step: String(step), ariaLabel: name });
  bar.oninput = () => set(Number(bar.value));
  return { root: el("label", { className: "option" }, el("b", {}, name), bar), update: () => { if (Number(bar.value) !== now()) bar.value = String(now()); } };
}
/** Anything else that a game wants to show among the settings. */
export const node = (root: HTMLElement): Option => ({ root, update: () => {} });
/** The whole screen for the game. Some browsers also let the game have keys like Ctrl and W there. */
export function fullScreen(): Option[] {
  if (!document.documentElement.requestFullscreen) return [];
  const option = onOff("Full screen", () => !!document.fullscreenElement, async (on) => {
    if (!on) return void document.exitFullscreen();
    try {
      await document.documentElement.requestFullscreen();
      await (navigator as { keyboard?: { lock?(keys: string[]): Promise<void> } }).keyboard?.lock?.(["KeyW", "KeyT", "KeyN"]);
    } catch { /* not supported */ }
  });
  document.addEventListener("fullscreenchange", () => option.update(true));
  return [option];
}
