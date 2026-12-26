import { software } from "./device.ts";
import { el, toast } from "./dom.ts";

/** Tells people whose browser draws everything on the processor how to get smoother and prettier graphics. */
export function accelerationHint(): Node[] {
  // Phones have no such setting.
  if (!software || /Android|iPhone|iPad/i.test(navigator.userAgent)) return [];
  const firefox = /Firefox\//.test(navigator.userAgent), edge = /Edg\//.test(navigator.userAgent);
  const address = firefox ? "about:preferences" : edge ? "edge://settings/system" : "chrome://settings/system";
  const setting = firefox ? "“Use recommended performance settings”, or “Use hardware acceleration when available” below it" : "“Use graphics acceleration when available”";
  // Web pages are not allowed to open the browser's settings, so the address has to be pasted.
  const url = el("strong", {}, address);
  const copy = el("button", { onclick: async () => {
    try { await navigator.clipboard.writeText(address); toast("Copied. Paste it in a new tab"); }
    catch { getSelection()?.selectAllChildren(url); toast("Press Ctrl+C to copy"); }
  } }, "Copy");
  return [el("details", { className: "hint" },
    el("summary", {}, el("b", {}, "The game can look better and run smoother here"), " Turn on graphics acceleration in your browser."),
    el("ol", {}, el("li", {}, "Open ", url, " in a new tab ", copy), el("li", {}, `Turn on ${setting}`), el("li", {}, "Restart the browser and come back here")),
  )];
}
