import { el } from "../../../core/client/dom.ts";

export interface Hint { name: string; text?: string; stats?: string; warning?: string }
const hints = new WeakMap<HTMLElement, Hint>();

/** Keep help available even when a purchase is out of reach. */
export function explain<T extends HTMLElement>(node: T, hint: Hint): T {
  hints.set(node, hint);
  node.ariaLabel = hint.name;
  node.ariaDescription = [hint.stats, hint.text, hint.warning].filter(Boolean).join(". ");
  return node;
}

export function tooltips(): void {
  const box = el("div", { id: "fl-hint", role: "tooltip", hidden: true });
  document.body.append(box);
  let current: HTMLElement | null = null, timer = 0;
  const hide = () => { box.hidden = true; current = null; clearTimeout(timer); };
  function source(target: EventTarget | null): HTMLElement | null {
    if (!(target instanceof Element)) return null;
    // The shared lobby, help and pause controls can also bring their own browser hints.
    const shared = target.closest<HTMLElement>("[title]");
    if (shared?.title) {
      if (!shared.ariaLabel && !shared.textContent?.trim()) shared.ariaLabel = shared.title;
      if (!hints.has(shared)) hints.set(shared, { name: shared.title });
      shared.removeAttribute("title");
    }
    for (let e: Element | null = target; e; e = e.parentElement) if (e instanceof HTMLElement && hints.has(e)) return e;
    return null;
  }
  function show(node: HTMLElement | null, finger = false) {
    if (node === current && !finger) return;
    hide();
    // While somebody learns the first turn, only that speaks.
    if (!node || (finger && document.querySelector("#coach:not([hidden])"))) return;
    current = node;
    // A finger is about to pick a star, so the map stays free. What you can't have still says why.
    box.classList.toggle("short", finger && node.ariaDisabled !== "true" && !hints.get(node)!.warning);
    const h = hints.get(node)!;
    box.replaceChildren(el("b", {}, h.name));
    if (h.stats) box.append(el("strong", {}, h.stats));
    if (h.text) box.append(el("span", {}, h.text));
    if (h.warning) box.append(el("em", {}, h.warning));
    box.hidden = false;
    const r = node.getBoundingClientRect(), bar = node.closest("#bar")?.getBoundingClientRect();
    const above = (bar ?? r).top - box.offsetHeight - 14;
    box.style.left = Math.max(8, Math.min(innerWidth - box.offsetWidth - 8, (r.left + r.right - box.offsetWidth) / 2)) + "px";
    box.style.top = Math.max(6, above >= 6 ? above : Math.min(r.bottom + 12, innerHeight - box.offsetHeight - 6)) + "px";
    if (finger) timer = window.setTimeout(hide, 5000);
  }
  addEventListener("pointerover", (e) => { if (e.pointerType === "mouse") show(source(e.target)); }, true);
  addEventListener("pointerout", (e) => { if (e.pointerType === "mouse" && !e.relatedTarget) hide(); }, true);
  addEventListener("focusin", (e) => { if (e.target instanceof Element && e.target.matches(":focus-visible")) show(source(e.target)); });
  addEventListener("focusout", () => { if (!timer) hide(); });
  addEventListener("pointerdown", (e) => {
    const node = source(e.target);
    if (e.pointerType !== "mouse" && node?.closest("#bar, .storm-key")) show(node, true);
    else hide();
  }, true);
  addEventListener("keydown", hide);
  addEventListener("resize", hide);
  addEventListener("scroll", hide, true);
  addEventListener("blur", hide);
}
