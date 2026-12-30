import { ARROW, OK, muchOf, nearest, PadScroll, shown, slide, type Way } from "./pad-scroll.ts";
import { asking, buttonName, findPad, menuButtons, menuHasSticks, padOn, pushed } from "./pad.ts";

/**
 * Goes through a menu with the arrow keys or a controller: the focus moves to the nearest button on that side.
 * Enter or A presses it, and Escape or B goes back, wherever A and B are on the controller. A mouse or a finger never notices.
 * What is longer than the screen scrolls, see pad-scroll.ts.
 */
export interface Steering { /** Where the buttons are, or null while there is no menu. */ root(): HTMLElement | null; /** The button that is chosen when nothing is. */ first?(): HTMLElement | null; back(): void; /** What + does here. Without it, + presses the chosen button. */ plus?(): void; /** What - does here. Without it, nothing. */ minus?(): void; /** Does something itself with this direction, and then nothing else happens. */ way?(way: Way): boolean; /** A window with arrow keys of its own, so only a controller goes through it. */ pad?(): HTMLElement | null; /** The two buttons on the shoulders of a controller: the group before this one, or the next. */ turn?(d: -1 | 1): void }
export type { Way };

/** Rows of tabs that somebody can see, the top one first: whatever has the class "pad-tabs" and more than one button. L and R go through the first, ZL and ZR through the second, or through the only one. */
const rows = (root: HTMLElement): HTMLElement[] => [...root.querySelectorAll<HTMLElement>(".pad-tabs")].filter((r) => { const all = r.querySelectorAll("button"); return all.length > 1 && shown(all[0]); }).slice(0, 2);
const isOn = (b: HTMLElement): boolean => b.ariaPressed === "true" || b.classList.contains("on");
export function steer(s: Steering): void {
  const rootNow = (): HTMLElement | null => s.pad?.() ?? s.root(), scroll = new PadScroll();
  const choose = (e: HTMLElement): void => { document.body.classList.add("steered"); e.focus({ preventScroll: true }); e.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "smooth" }); };
  /** With a controller it also scrolls. The browser does that itself for a keyboard. */
  const move = (way: Way, pad = false): boolean => {
    if (s.way?.(way)) { document.body.classList.add("steered"); return true; }
    const root = pad ? rootNow() : s.root(); if (!root) return false;
    const now = document.activeElement as HTMLElement | null, all = [...root.querySelectorAll<HTMLElement>(OK)].filter(shown);
    if (!all.length) { if (pad) scroll.step(root, way, root, all, performance.now()); return false; }
    const best = !now || !root.contains(now) || now === root || !shown(now) ? (pad ? first(root) : s.first?.()) ?? all[0] : pad ? scroll.step(root, way, now, all, performance.now()) : nearest(way, now, all);
    if (best) choose(best);
    return true;
  };
  /** What is chosen in a window that has nothing chosen. */
  const first = (root: HTMLElement): HTMLElement | null => { const f = s.first?.() ?? null; return f && root.contains(f) && shown(f) ? f : root.querySelector<HTMLElement>(".pad-tabs .on") ?? (f ? buttons(root)[0] ?? null : null); };
  const typing = () => (document.activeElement as HTMLElement | null)?.matches?.("input:not([type=range]):not([type=checkbox]), textarea, select") ?? false;
  addEventListener("keydown", (e) => {
    const way = ({ ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right" } as Record<string, Way>)[e.key];
    if (!way || e.ctrlKey || e.metaKey || e.altKey || !s.root()) return;
    if ((typing() || document.activeElement?.role === "slider") && (way === "left" || way === "right")) return;
    if ((document.activeElement as HTMLInputElement | null)?.type === "range" && (way === "left" || way === "right")) {
      // The browser moves the slider. A game under the menu must not take the key away.
      if (s.root()?.contains(document.activeElement)) e.stopPropagation();
      return;
    }
    if (move(way)) { e.preventDefault(); e.stopPropagation(); }
  }, true);
  addEventListener("pointermove", (e) => { if (e.movementX || e.movementY) document.body.classList.remove("steered"); }, { passive: true });

  // ---- a controller
  /** A page can't open a list for a controller, so every press takes the next one in it. */
  const next = (list: HTMLSelectElement): void => { list.selectedIndex = (list.selectedIndex + 1) % list.options.length; for (const type of ["input", "change"]) list.dispatchEvent(new Event(type, { bubbles: true })); };
  /** To the tab next to this one. Whoever was on a tab stays on the tabs, and everybody else starts at what is in the new one. */
  const tab = (n: number, d: -1 | 1): void => {
    const root = rootNow(), row = root && rows(root)[n]; if (!root || !row) { if (!n) s.turn?.(d); return; }
    const all = [...row.querySelectorAll<HTMLElement>("button")], to = all[all.findIndex(isOn) + d], stay = row.contains(document.activeElement);
    if (!to || (to as HTMLButtonElement).disabled) return;
    document.body.classList.add("steered"); to.click();
    const now = document.activeElement as HTMLElement | null, here = rootNow(), begin = here && first(here);
    if (!here || (!stay && now && now !== here && here.contains(now) && shown(now))) return;
    // Some windows draw their tabs again.
    const same = rows(here)[n]?.querySelectorAll<HTMLElement>("button"), on = same && [...same].find(isOn);
    (stay || !begin || begin.matches(".close, .next") ? on ?? begin : begin)?.focus({ preventScroll: true });
  };
  /** Next to the tabs stands which buttons go through them. */
  let named = 0;
  const name = (now: number): void => {
    if (now < named || !padOn()) return; named = now + 150;
    const root = rootNow(); if (!root) return;
    const seen = rows(root);
    for (const r of root.querySelectorAll<HTMLElement>(".pad-tabs[data-l]")) if (!seen.includes(r)) { delete r.dataset.l; delete r.dataset.r; }
    seen.forEach((r, i) => { const l = buttonName(i ? 6 : 4), right = buttonName(i ? 7 : 5); if (r.dataset.l !== l || r.dataset.r !== right) { r.dataset.l = l; r.dataset.r = right; } });
  };
  /** What was chosen last in every window, to find it again: a window can draw its buttons anew, and another one can come over it. */
  const kept = new WeakMap<HTMLElement, { e: HTMLElement; name: string; n: number }>(), nameOf = (e: Element): string => e.ariaLabel || e.textContent || "";
  const buttons = (root: HTMLElement): HTMLElement[] => [...root.querySelectorAll<HTMLElement>(OK)].filter(shown);
  const keep = (root: HTMLElement): void => { const e = document.activeElement as HTMLElement; if (e === root || !root.contains(e) || kept.get(root)?.e === e || !e.matches(OK)) return; kept.set(root, { e, name: nameOf(e), n: buttons(root).indexOf(e) }); };
  /** `back`: whoever comes back to a window also finds a button that says something else now, like the one that shows what was chosen. */
  const recall = (root: HTMLElement, back = false): HTMLElement | null => {
    const was = kept.get(root); if (!was) return null;
    if (root.contains(was.e) && was.e.matches(OK) && shown(was.e)) return was.e;
    const all = buttons(root), at = all[was.n];
    return at && nameOf(at) === was.name ? at : all.find((e) => nameOf(e) === was.name) ?? (back && at?.className === was.e.className ? at : null);
  };
  /** The windows under this one, the last one on top. */
  let under: HTMLElement[] = [];
  let old: boolean[] = [], open = false, held: Way | null = null, again = 0, place: HTMLElement | null = null, asked = -1e9, closed = -1e9, came: HTMLElement | null = null, wait = 0, last = 0, tilted = false;
  const poll = () => {
    requestAnimationFrame(poll);
    // A game in a frame on this page has the controller for itself.
    const pad = findPad(); if (!pad || document.hidden || !document.hasFocus() || document.activeElement instanceof HTMLIFrameElement) return;
    const b = pad.buttons, [ok, no] = menuButtons(pad), before = old, hit = (i: number) => b[i] && !before[i], { x, y } = pad, now = performance.now(), dt = Math.min(0.1, (now - last) / 1000); old = b; last = now;
    if (hit(8) || hit(9) || (place && hit(ok))) asked = now;
    if (place && hit(no)) closed = now;
    const root = rootNow();
    if (!root) { if (place) asked = closed = -1e9; came = null; held = null; open = false; place = null; under = []; scroll.stop(); return; }
    // Whoever opens something with the controller sees at once what is chosen, and whoever closes it is back where they were. A menu that comes by itself waits, or a press meant for the game starts something.
    // It can take a moment before that is there, because a page slides in.
    const back = root !== place && under.includes(root);
    if (root !== came) { came = root; wait = now - (back ? Math.max(asked, closed) : asked) < 1500 ? now + 700 : 0; }
    if (root !== place) {
      if (!root.contains(document.activeElement) && now < wait) { const f = (back ? recall(root, true) : null) ?? first(root); if (f && shown(f)) { document.body.classList.add("steered"); f.focus({ preventScroll: !back }); } }
      if (root.contains(document.activeElement) || now >= wait) { under = back ? under.slice(0, under.indexOf(root)) : place ? [...under, place].filter((w) => buttons(w).length) : []; if (!back) kept.delete(root); keep(root); place = root; scroll.stop(); }
    } else if (root.contains(document.activeElement)) keep(root);
    // Some buttons let go of the focus, and some windows draw them again.
    else if (padOn() && document.body.classList.contains("steered")) recall(root)?.focus({ preventScroll: true });
    menuHasSticks(); name(now);
    const way: Way | null = b[12] || y < -0.6 ? "up" : b[13] || y > 0.6 ? "down" : b[14] || x < -0.6 ? "left" : b[15] || x > 0.6 ? "right" : null, aim = pushed(pad.aimX, pad.aimY);
    // The press that opened this menu is not one in it, and neither is one that somebody chooses for a game. A stick that was already pushed first has to go back.
    if (!open || asking()) { open = true; held = way; again = Infinity; tilted = !!aim; return; }
    if (!aim) tilted = false;
    scroll.look(root, tilted ? null : aim, document.activeElement, now, dt);
    if (way && (way !== held || now > again)) { if (!root.contains(document.activeElement) || !slide(document.activeElement, way)) move(way, true); again = now + (way === held ? 130 : 380); }
    held = way; scroll.hold(way, b[12] || b[13] || b[14] || b[15] ? ARROW : muchOf(way, x, y), now, dt);
    if (!before.length) return;
    if (hit(9) && s.plus) { s.plus(); return; }
    if (hit(8) && s.minus) { s.minus(); return; }
    if (hit(ok) || hit(9)) { dispatchEvent(new Event("pad")); const f = document.activeElement as HTMLElement | null, r = rootNow(); if (f && r?.contains(f) && f.matches(OK)) { if (f instanceof HTMLSelectElement) next(f); else f.click?.(); } else if (r) (first(r) ?? s.first?.())?.focus(); }
    if (hit(no)) { if (s.pad?.()) s.pad()!.querySelector<HTMLElement>(".close")?.click(); else s.back(); }
    if (hit(4) || hit(5)) tab(0, hit(4) ? -1 : 1); else if (hit(6) || hit(7)) tab(root && rows(root).length > 1 ? 1 : 0, hit(6) ? -1 : 1);
  };
  poll();
}
