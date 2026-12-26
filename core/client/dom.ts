export const $ = (id: string) => document.getElementById(id)!;
export function el<K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]> = {}, ...kids: (Node | string)[]): HTMLElementTagNameMap[K] {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...kids);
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
