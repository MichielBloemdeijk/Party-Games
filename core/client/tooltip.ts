import { hint as keyHint, padOn } from "./pad.ts";

/** Only text chosen for a hint belongs here. Never infer one from a form field or a player's code. */
export interface Hint {
  name: string;
  key?: string;
  stats?: string;
  text?: string;
  warning?: string;
  /** A quick tap can also explain a readout or give a short reminder while choosing. */
  tap?: "full" | "short";
  /** A button that repeats while held keeps that gesture. */
  repeat?: boolean;
}

const HOLD = 440;
const hints = new WeakMap<HTMLElement, Hint>();
let listening = false;
export function explain<T extends HTMLElement>(node: T, tip: Hint | string): T {
  const hint = typeof tip === "string" ? { name: tip } : tip;
  hints.set(node, hint);
  // Name unlabelled icons only. An empty button may still be waiting for text like the achievement count.
  const label = node.ariaLabel || node.textContent?.trim();
  if (!label && !node.hasAttribute("aria-labelledby") && node.querySelector("svg, canvas, img")) node.ariaLabel = hint.name;
  const more = [label && label !== hint.name ? hint.name : "", hint.stats, hint.text, hint.warning].filter(Boolean).join(". ");
  node.ariaDescription = more || null;
  if (!listening) { listening = true; listen(); }
  return node;
}

function source(target: EventTarget | null): HTMLElement | null {
  for (let e = target instanceof Element ? target : null; e; e = e.parentElement) {
    if (e instanceof HTMLElement && hints.has(e)) return e;
    if (e.matches("input, textarea, select, [contenteditable]")) break;
  }
  return null;
}

function listen(): void {
  // Practice transforms the whole body into a small window. Put the balloon next to it.
  const layer = document.createElement("div"), box = document.createElement("div");
  layer.id = "game-tips"; box.id = "game-tip"; box.role = "tooltip"; box.hidden = true;
  layer.append(box); document.documentElement.append(layer);
  let on: HTMLElement | null = null, pending = 0, watch = 0, lifetime = 0;
  let press: { node: HTMLElement; id: number; x: number; y: number; at: number } | null = null;
  let held: number | null = null;
  const hide = () => {
    clearTimeout(pending); clearInterval(watch); clearTimeout(lifetime); press = null;
    if (!on) return;
    if (on.getAttribute("aria-describedby") === box.id) on.removeAttribute("aria-describedby");
    box.hidden = true; box.replaceChildren(); on = null; lifetime = 0;
  };
  const show = (node: HTMLElement, touch = false, short = false) => {
    const hint = hints.get(node)!;
    hide();
    if (!node.isConnected || !node.checkVisibility({ visibilityProperty: true }) || !layer.offsetWidth) return;
    on = node;
    const line = (tag: string, value?: string) => {
      if (!value) return;
      const e = document.createElement(tag); e.textContent = value; box.append(e);
    };
    // A key that no button of a controller does says nothing to whoever plays with one.
    const key = hint.key && keyHint(hint.key);
    if (!touch && (!padOn() || key !== hint.key)) line("kbd", key);
    line("b", hint.name); line("strong", hint.stats);
    if (!short || hint.warning) line("span", hint.text);
    line("em", hint.warning);
    box.classList.toggle("short", short && !hint.warning);
    box.hidden = false;
    if (!node.hasAttribute("aria-describedby")) node.setAttribute("aria-describedby", box.id);
    place(layer, box, node);
    // A turn may end, or a panel be rebuilt, without the pointer ever leaving.
    // A brief confirmation belongs to the tap, even if the tap replaces the button.
    if (!short) watch = window.setInterval(() => {
      if (!node.isConnected || !node.checkVisibility({ visibilityProperty: true }) || hints.get(node) !== hint) hide();
    }, 160);
    if (touch) lifetime = window.setTimeout(hide, 6000);
  };
  addEventListener("pointerover", (e) => {
    if (e.pointerType !== "mouse" || e.buttons) return;
    const node = source(e.target);
    if (node && node !== on && node !== source(e.relatedTarget)) {
      hide(); pending = window.setTimeout(() => show(node), 270);
    }
  }, true);
  addEventListener("pointerout", (e) => {
    if (e.pointerType === "mouse" && source(e.target) !== source(e.relatedTarget)) hide();
  }, true);
  addEventListener("focusin", (e) => {
    const node = source(e.target);
    if (node && !press && (node.matches(":focus-visible") || document.body.classList.contains("steered"))) show(node);
  }, true);
  addEventListener("focusout", (e) => { if (!lifetime && on === e.target) hide(); }, true);
  addEventListener("pointerdown", (e) => {
    const node = source(e.target);
    hide();
    if (e.pointerId === held) held = null;
    if (e.pointerType === "mouse" || !e.isPrimary || !node || hints.get(node)!.repeat) return;
    press = { node, id: e.pointerId, x: e.clientX, y: e.clientY, at: e.timeStamp };
    pending = window.setTimeout(() => { held = e.pointerId; show(node, true); }, HOLD);
  }, true);
  addEventListener("pointermove", (e) => {
    if (press?.id === e.pointerId && Math.hypot(e.clientX - press.x, e.clientY - press.y) > 10) { held = e.pointerId; hide(); }
  }, { capture: true, passive: true });
  addEventListener("pointerup", (e) => {
    if (press?.id !== e.pointerId) return;
    const { node } = press, tap = hints.get(node)!.tap;
    // Input can reach a busy game before the timer catches up.
    if (e.timeStamp - press.at >= HOLD) { held = e.pointerId; show(node, true); return; }
    hide();
    if (tap && !node.parentElement?.closest("button, a[href]")) show(node, true, tap === "short");
  }, true);
  addEventListener("pointercancel", (e) => {
    if (held === e.pointerId) held = null;
    hide();
  }, true);
  // Only eat the click from this hold. Keep the guard even if the shop redraws before release.
  addEventListener("click", (e) => {
    if (held === null || (e as PointerEvent).pointerId !== held) return;
    held = null; e.preventDefault(); e.stopImmediatePropagation();
  }, true);
  addEventListener("contextmenu", (e) => { if ((e as PointerEvent).pointerType !== "mouse" && source(e.target)) e.preventDefault(); }, true);
  for (const event of ["keydown", "blur", "resize", "scroll", "pagehide"]) addEventListener(event, hide, event === "scroll" || event === "keydown");
  visualViewport?.addEventListener("resize", hide);
  visualViewport?.addEventListener("scroll", hide);
}

/** The trigger may be in a zoomed menu. Work in screen coordinates, then convert to the layer's pixels. */
function place(layer: HTMLElement, box: HTMLElement, node: HTMLElement): void {
  const r = node.getBoundingClientRect(), screen = layer.getBoundingClientRect(), scale = screen.width / layer.offsetWidth;
  const v = visualViewport, x = v?.offsetLeft ?? 0, y = v?.offsetTop ?? 0;
  const left = Math.max(screen.left, x + 10), top = Math.max(screen.top, y + 10);
  const right = Math.min(screen.right, x + (v?.width ?? document.documentElement.clientWidth) - 10);
  const bottom = Math.min(screen.bottom, y + (v?.height ?? document.documentElement.clientHeight) - 10);
  box.classList.remove("tight"); box.style.fontSize = "";
  const size = parseFloat(getComputedStyle(box).fontSize);
  box.style.maxWidth = `${Math.min(23 * size, (right - left) / scale)}px`;
  // At high magnification reclaim padding first. Recheck after wrapping so even the last warning fits.
  if (box.getBoundingClientRect().height > bottom - top) {
    box.classList.add("tight");
    const min = Math.max(8, Math.ceil(11 / (v?.scale ?? 1)));
    for (let px = size; px > min && box.getBoundingClientRect().height > bottom - top; px--) box.style.fontSize = `${px - 1}px`;
  }
  const { width, height } = box.getBoundingClientRect(), xMid = (r.left + r.right) / 2, yMid = (r.top + r.bottom) / 2;
  const row = node.closest("[data-tip-row]")?.getBoundingClientRect() ?? r;
  const above = row.top - height - 14, below = row.bottom + 14;
  let l = xMid - width / 2, t = yMid - height / 2, edge = "";
  // In landscape a tall tile can leave no space above or below without covering the next control.
  if (row === r && (r.height > (bottom - top) / 3 || (above < top && below + height > bottom))) {
    if (r.left - 14 - width >= left) { l = r.left - 14 - width; edge = "left"; }
    else if (r.right + 14 + width <= right) { l = r.right + 14; edge = "right"; }
  }
  const sideways = !!edge;
  if (!sideways) {
    const up = above >= top || (below + height > bottom && row.top - top > bottom - row.bottom);
    t = up ? above : below; edge = up ? "above" : "below";
  }
  l = Math.max(left, Math.min(l, right - width));
  t = Math.max(top, Math.min(t, bottom - height));
  box.dataset.edge = edge;
  box.style.left = `${(l - screen.left) / scale}px`;
  box.style.top = `${(t - screen.top) / scale}px`;
  box.style.setProperty("--point", `${(sideways ? yMid - t : xMid - l) / scale}px`);
}
