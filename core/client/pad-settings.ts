import { el } from "./dom.ts";
import { cableButton } from "./pad-usb.ts";
import { askButton, buttonName, findPad, padList, rebind, resetPad } from "./pad.ts";

/** Which button of a controller does what in this game. Empty for a game that has no buttons for it yet. */
export function padSettings(): Node[] {
  if (!padList().length) return [];
  const note = el("p", { className: "note2", role: "status" }), reset = el("button", { className: "candy small", onclick: () => { resetPad(); show(); } }, "Back to normal");
  let waits = "", stop = () => {};
  const rows = padList().map((k) => {
    const b = el("button", { className: "candy small", onclick: () => {
      if (waits === k.key) { stop(); return; }
      stop = askButton((n) => { waits = ""; if (n !== null) rebind(k.key, n); show(); });
      waits = k.key; show();
    } });
    return { k, b, row: el("div", { className: "quality" }, el("b", {}, k.what), b) };
  });
  function show(): void {
    for (const { k, b } of rows) {
      b.textContent = waits === k.key ? "Press…" : k.buttons.map(buttonName).join(" / ");
      b.classList.toggle("on", waits === k.key);
      b.ariaLabel = `${k.what}: ${b.textContent}`;
    }
    reset.hidden = padList().every((k) => k.buttons === k.normal);
    note.textContent = waits ? "Press a button on your controller." : findPad() ? "Choose an action, then press the button you want. This is only for this game." : "Connect a controller and press a button on it.";
  }
  show();
  for (const type of ["gamepadconnected", "gamepaddisconnected", "pad-on"]) addEventListener(type, show);
  return [el("div", { className: "graphics pads", role: "group", ariaLabel: "Controller" }, el("b", { className: "fat" }, "Controller"), ...rows.map((r) => r.row), note, reset), ...cableButton()];
}
