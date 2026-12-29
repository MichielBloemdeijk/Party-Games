import { el, toast } from "./dom.ts";
import { menuSounds } from "./menu-sounds.ts";
import { qrImage } from "./qr.ts";

/** The address for friends with its square code. A tap makes both as large as the screen, to hold up to somebody. */
export function invite(url: string): HTMLButtonElement {
  const short = url.replace(/^https?:\/\//, ""), code = () => { const q = qrImage(url); return q ? [q] : []; };
  return el("button", { className: "share", tip: "Show the QR code to friends on the same WiFi.", ariaLabel: `Friends join at ${short}`, onclick: () => {
    menuSounds.press();
    const text = el("strong", {}, short), shut = () => { menuSounds.back(); box.remove(); dispatchEvent(new Event("layer")); };
    const box: HTMLElement = el("div", { className: "scrim over", onclick: (e) => { if (e.target === box) shut(); } }, el("div", { className: "plate2 bigqr" }, el("h2", { className: "fat" }, "Friends join here"), ...code(), text,
      el("p", { className: "note2" }, "Same wifi. Point a camera at it, or type it in a browser."),
      el("div", { className: "two" }, el("button", { className: "candy", onclick: async () => { menuSounds.press(); try { await navigator.clipboard.writeText(url); toast("Link copied"); } catch { getSelection()?.selectAllChildren(text); } } }, "Copy"), el("button", { className: "candy gold shut", onclick: shut }, "Close"))));
    document.body.append(box); box.querySelector<HTMLElement>(".shut")!.focus({ preventScroll: true }); dispatchEvent(new Event("layer"));
  } }, el("span", {}, "Friends join at"), el("strong", {}, short), ...code());
}
/** The large code, when it is open. */
export const invited = (): HTMLElement | null => document.querySelector<HTMLElement>(".scrim.over");
export const uninvite = (): boolean => { const b = invited(); b?.remove(); if (b) dispatchEvent(new Event("layer")); return !!b; };
