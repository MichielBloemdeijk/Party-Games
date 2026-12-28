import { el } from "../../../core/client/dom.ts";

/** Little texts for everything with `data-tip`, as "title|text". With a mouse they come by themselves, with a finger you hold for a moment. What only shows something can also be tapped. */
export function startTips(): void {
  const box = el("div", { id: "tip", hidden: true });
  document.body.append(box);
  let on: HTMLElement | null = null, timer = 0, watch = 0, hold = false;
  const hide = () => { clearTimeout(timer); clearInterval(watch); on = null; box.hidden = true; };
  const show = (e: HTMLElement) => {
    if (!e.isConnected || !e.dataset.tip) return hide();
    const [title, text = ""] = e.dataset.tip.split("|"), at = e.getBoundingClientRect();
    on = e;
    // What it is about can be built again while the text is there.
    clearInterval(watch); watch = window.setInterval(() => { if (!e.isConnected || !e.offsetParent) hide(); }, 250);
    box.replaceChildren(el("b", {}, title), ...(text ? [el("span", {}, text)] : []));
    box.hidden = false;
    const w = box.offsetWidth, h = box.offsetHeight, above = at.top - h - 9;
    box.style.left = `${Math.round(Math.max(8, Math.min(innerWidth - w - 8, at.left + at.width / 2 - w / 2)))}px`;
    box.style.top = `${Math.round(above > 6 ? above : Math.min(innerHeight - h - 6, at.bottom + 9))}px`;
  };
  const of = (e: Event) => (e.target as HTMLElement).closest?.<HTMLElement>("[data-tip]") ?? null;
  addEventListener("pointerover", (e) => {
    if (e.pointerType !== "mouse") return;
    const t = of(e);
    if (t === on) return;
    hide();
    if (t) timer = window.setTimeout(() => show(t), 260);
  });
  addEventListener("pointerdown", (e) => {
    const t = of(e), was = on;
    hold = false; hide();
    if (e.pointerType === "mouse" || !t) return;
    if (!t.closest("button")) { if (t !== was) show(t); return; }
    timer = window.setTimeout(() => { hold = true; show(t); navigator.vibrate?.(12); }, 420);
  }, true);
  for (const k of ["pointerup", "pointercancel"]) addEventListener(k, () => clearTimeout(timer), true);
  // Holding a button only asks what it does.
  addEventListener("click", (e) => { if (!hold) return; hold = false; e.stopPropagation(); e.preventDefault(); }, true);
  addEventListener("contextmenu", (e) => { if (of(e)) e.preventDefault(); });
  addEventListener("scroll", hide, true);
}
