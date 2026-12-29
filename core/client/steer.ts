import { asking, buttonName, findPad, menuButtons, menuHasPad, padOn } from "./pad.ts";

/**
 * Goes through a menu with the arrow keys or a controller: the focus moves to the nearest button on that side.
 * Enter or A presses it, and Escape or B goes back, wherever A and B are on the controller. A mouse or a finger never notices.
 */
const OK = "button:not(:disabled), a[href], input, select, summary, [tabindex]:not([tabindex='-1'])";
export interface Steering { /** Where the buttons are, or null while there is no menu. */ root(): HTMLElement | null; /** The button that is chosen when nothing is. */ first?(): HTMLElement | null; back(): void; /** What + does here. Without it, + presses the chosen button. */ plus?(): void; /** Does something itself with this direction, and then nothing else happens. */ way?(way: Way): boolean; /** The two buttons on the shoulders of a controller: the group before this one, or the next. */ turn?(d: -1 | 1): void }
export type Way = "up" | "down" | "left" | "right";

const shown = (e: HTMLElement): boolean => { const b = e.getBoundingClientRect(); return b.width > 2 && b.height > 2 && e.checkVisibility({ visibilityProperty: true }) && getComputedStyle(e).pointerEvents !== "none"; };
/** Rows of tabs that somebody can see, the top one first: whatever has the class "pad-tabs" and more than one button. L and R go through the first, ZL and ZR through the second, or through the only one. */
const rows = (root: HTMLElement): HTMLElement[] => [...root.querySelectorAll<HTMLElement>(".pad-tabs")].filter((r) => { const all = r.querySelectorAll("button"); return all.length > 1 && shown(all[0]); }).slice(0, 2);
const isOn = (b: HTMLElement): boolean => b.ariaPressed === "true" || b.classList.contains("on");
export function steer(s: Steering): void {
  const move = (way: Way): boolean => {
    if (s.way?.(way)) { document.body.classList.add("steered"); return true; }
    const root = s.root(); if (!root) return false;
    const now = document.activeElement as HTMLElement | null, all = [...root.querySelectorAll<HTMLElement>(OK)].filter(shown);
    if (!all.length) return false;
    let best: HTMLElement | null = null;
    if (!now || !root.contains(now) || now === root || !shown(now)) best = s.first?.() ?? all[0];
    else {
      const a = now.getBoundingClientRect(), x = a.left + a.width / 2, y = a.top + a.height / 2; let least = 1e9;
      for (const e of all) {
        if (e === now) continue;
        const b = e.getBoundingClientRect(), dx = b.left + b.width / 2 - x, dy = b.top + b.height / 2 - y, [on, off] = way === "left" ? [-dx, dy] : way === "right" ? [dx, dy] : way === "up" ? [-dy, dx] : [dy, dx];
        if (on < 6) continue;
        // Sideways it has to be on the same height, or the eye does not follow.
        const over = way === "left" || way === "right" ? Math.max(0, Math.max(a.top, b.top) - Math.min(a.bottom, b.bottom)) : Math.max(0, Math.max(a.left, b.left) - Math.min(a.right, b.right)), far = on + Math.abs(off) * 0.6 + over * 4;
        if (far < least) { least = far; best = e; }
      }
    }
    if (!best) return true;
    document.body.classList.add("steered");
    best.focus({ preventScroll: true }); best.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "smooth" });
    return true;
  };
  const typing = () => (document.activeElement as HTMLElement | null)?.matches?.("input:not([type=range]):not([type=checkbox]), textarea, select") ?? false;
  addEventListener("keydown", (e) => {
    const way = ({ ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right" } as Record<string, Way>)[e.key];
    if (!way || e.ctrlKey || e.metaKey || e.altKey || !s.root()) return;
    if (typing() && (way === "left" || way === "right")) return;
    if ((document.activeElement as HTMLInputElement | null)?.type === "range" && (way === "left" || way === "right")) {
      // The browser moves the slider. A game under the menu must not take the key away.
      if (s.root()?.contains(document.activeElement)) e.stopPropagation();
      return;
    }
    if (move(way)) { e.preventDefault(); e.stopPropagation(); }
  }, true);
  addEventListener("pointermove", (e) => { if (e.movementX || e.movementY) document.body.classList.remove("steered"); }, { passive: true });

  // ---- a controller
  /** On a slider left and right change it, as the arrow keys do. A twentieth at a time, or it takes for ever. */
  const slide = (way: Way): boolean => {
    const bar = document.activeElement as HTMLInputElement | null;
    if (bar?.type !== "range" || (way !== "left" && way !== "right") || !s.root()?.contains(bar)) return false;
    const low = Number(bar.min || 0), high = Number(bar.max || 100), one = Math.max(Number(bar.step) || 0, (high - low) / 20);
    bar.value = String(Number(bar.value) + (way === "right" ? one : -one));
    for (const type of ["input", "change"]) bar.dispatchEvent(new Event(type, { bubbles: true }));
    return true;
  };
  /** A page can't open a list for a controller, so every press takes the next one in it. */
  const next = (list: HTMLSelectElement): void => { list.selectedIndex = (list.selectedIndex + 1) % list.options.length; for (const type of ["input", "change"]) list.dispatchEvent(new Event(type, { bubbles: true })); };
  /** To the tab next to this one. Whoever was on a tab stays on the tabs, and everybody else starts at what is in the new one. */
  const tab = (n: number, d: -1 | 1): void => {
    const root = s.root(), row = root && rows(root)[n]; if (!root || !row) { if (!n) s.turn?.(d); return; }
    const all = [...row.querySelectorAll<HTMLElement>("button")], to = all[all.findIndex(isOn) + d], stay = row.contains(document.activeElement);
    if (!to || (to as HTMLButtonElement).disabled) return;
    document.body.classList.add("steered"); to.click();
    const now = document.activeElement as HTMLElement | null, here = s.root(), first = s.first?.();
    if (!here || (!stay && now && now !== here && here.contains(now) && shown(now))) return;
    // Some windows draw their tabs again.
    const same = rows(here)[n]?.querySelectorAll<HTMLElement>("button"), on = same && [...same].find(isOn);
    (stay || !first || first.matches(".close, .next") ? on ?? first : first)?.focus({ preventScroll: true });
  };
  /** Next to the tabs stands which buttons go through them. */
  let named = 0;
  const name = (now: number): void => {
    if (now < named || !padOn()) return; named = now + 150;
    const root = s.root(); if (!root) return;
    const seen = rows(root);
    for (const r of root.querySelectorAll<HTMLElement>(".pad-tabs[data-l]")) if (!seen.includes(r)) { delete r.dataset.l; delete r.dataset.r; }
    seen.forEach((r, i) => { const l = buttonName(i ? 6 : 4), right = buttonName(i ? 7 : 5); if (r.dataset.l !== l || r.dataset.r !== right) { r.dataset.l = l; r.dataset.r = right; } });
  };
  let old: boolean[] = [], open = false, held: Way | null = null, again = 0, place: HTMLElement | null = null, asked = 0;
  const poll = () => {
    requestAnimationFrame(poll);
    // A game in a frame on this page has the controller for itself.
    const pad = findPad(); if (!pad || document.hidden || !document.hasFocus() || document.activeElement instanceof HTMLIFrameElement) return;
    const b = pad.buttons, [ok, no] = menuButtons(pad), before = old, hit = (i: number) => b[i] && !before[i], { x, y } = pad, now = performance.now(); old = b;
    if (hit(8) || hit(9) || (place && hit(ok))) asked = now;
    const root = s.root();
    if (!root) { held = null; open = false; place = null; return; }
    // Whoever opens something with the controller sees at once what is chosen. A menu that comes by itself waits, or a press meant for the game starts something.
    if (root !== place) { if (!root.contains(document.activeElement) && now - asked < 700) { const f = s.first?.(); if (f && shown(f)) { document.body.classList.add("steered"); f.focus({ preventScroll: true }); } } if (root.contains(document.activeElement) || now - asked >= 700) place = root; }
    menuHasPad(); name(now);
    // The press that opened this menu is not one in it, and neither is one that somebody chooses for a game.
    if (!open || asking()) { open = true; return; }
    const way: Way | null = b[12] || y < -0.6 ? "up" : b[13] || y > 0.6 ? "down" : b[14] || x < -0.6 ? "left" : b[15] || x > 0.6 ? "right" : null;
    if (way && (way !== held || now > again)) { if (!slide(way)) move(way); again = now + (way === held ? 130 : 380); }
    held = way;
    if (!before.length) return;
    if (hit(9) && s.plus) { s.plus(); return; }
    if (hit(ok) || hit(9)) { dispatchEvent(new Event("pad")); const f = document.activeElement as HTMLElement | null, r = s.root(); if (f && r?.contains(f) && f.matches(OK)) { if (f instanceof HTMLSelectElement) next(f); else f.click(); } else s.first?.()?.focus(); }
    if (hit(no)) s.back();
    if (hit(4) || hit(5)) tab(0, hit(4) ? -1 : 1); else if (hit(6) || hit(7)) tab(root && rows(root).length > 1 ? 1 : 0, hit(6) ? -1 : 1);
  };
  poll();
}
