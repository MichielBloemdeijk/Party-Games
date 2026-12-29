import { explain, type Hint } from "./tooltip.ts";

export const $ = (id: string) => document.getElementById(id)!;
export function el<K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]> & { tip?: string | Hint; title?: never } = {}, ...kids: (Node | string)[]): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if ("tip" in props) {
    const { tip, ...attrs } = props;
    Object.assign(e, attrs); e.append(...kids);
    if (tip) explain(e, tip);
  } else { Object.assign(e, props); e.append(...kids); }
  return e;
}
export const setText = (e: Element, t: string) => { if (e.textContent !== t) e.textContent = t; };

let toastTimer = 0;
export function toast(text: string): void {
  $("toast").textContent = text;
  $("toast").classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => $("toast").classList.remove("show"), 2200);
}
