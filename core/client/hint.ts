import { cpu, graphics, graphicsChoice, software } from "./device.ts";
import { el, toast } from "./dom.ts";

/** Tells people whose browser draws everything on the processor how to get smoother and prettier graphics. */
export function accelerationHint(): Node[] {
  // Phones have no such setting.
  if (!cpu || /Android|iPhone|iPad/i.test(navigator.userAgent)) return [];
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

/** The choice is local. Never disconnect someone from a match to rebuild their renderer. */
export function graphicsSettings(home = false): HTMLElement {
  const hint = el("p", { className: "note2", role: "status" });
  const reload = el("button", { className: "candy small", onclick: () => location.reload() }, "Reload now");
  function choose(mode: typeof graphics) {
    try { localStorage.setItem("graphics", mode); }
    catch { hint.textContent = "This browser couldn’t save your choice."; return; }
    show();
  }
  const max = el("button", { className: "candy small", onclick: () => choose("max") }, "Max");
  const low = el("button", { className: "candy small", onclick: () => choose("low") }, "Low");
  function show() {
    const choice = graphicsChoice(), changed = choice !== graphics;
    for (const [button, selected] of [[max, choice === "max"], [low, choice === "low"]] as const) {
      button.classList.toggle("on", selected);
      button.ariaPressed = String(selected);
    }
    reload.hidden = !home || !changed;
    hint.textContent = changed ? "Saved. Takes effect when you reload or open a game."
      : software && choice === "max" ? "This browser needs simpler graphics."
      : choice === "low" ? "Fewer effects and softer detail on this device." : "Full effects. Try Low for smoother play on slower devices.";
  }
  show();
  addEventListener("storage", (e) => { if (!e.key || e.key === "graphics") show(); });
  return el("div", { className: "graphics", role: "group", ariaLabel: "Graphics" },
    el("div", { className: "quality" }, el("b", { className: "fat" }, "Graphics"), max, low), hint, reload);
}
