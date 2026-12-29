import { el } from "./dom.ts";
import { cableButton } from "./pad-usb.ts";
import { askButton, askKey, buttonName, byMouse, findPad, isNormal, keyName, padList, rebind, resetPad, retype } from "./pad.ts";

/** Which key and which button of a controller does what in this game. Empty for a game that has no list yet. */
export function padSettings(): Node[] {
  if (!padList().length) return [];
  const note = el("p", { className: "note2", role: "status" }), reset = el("button", { className: "candy small", onclick: () => { resetPad(); show(); } }, "Back to normal");
  let waits = "", stop = () => {};
  /** Waits for a new one after a press on this button, or stops waiting. */
  const chooser = (name: string, ask: (done: () => void) => () => void) => el("button", { className: "candy small", onclick: () => {
    const same = waits === name; stop();
    if (same) return;
    stop = ask(() => { waits = ""; stop = () => {}; show(); });
    waits = name; show();
  } });
  const rows = padList().map((k) => {
    const key = byMouse(k.key) ? el("span", { className: "stick-too" }, keyName(k.key)) : chooser(`key ${k.key}`, (done) => askKey((code) => { if (code) retype(k.key, code); done(); }));
    const button = k.normal.length ? chooser(`pad ${k.key}`, (done) => askButton((n) => { if (n !== null) rebind(k.key, n); done(); })) : el("span", { className: "stick-too" }, "Stick");
    return { k, key, button, row: el("div", { className: "quality" }, el("b", {}, k.what), key, button) };
  });
  function show(): void {
    for (const { k, key, button } of rows) {
      const say = (b: HTMLElement, kind: string, text: string) => { const on = waits === `${kind} ${k.key}`; b.textContent = on ? "Press…" : text; b.classList.toggle("on", on); b.ariaLabel = `${k.what}, ${kind === "key" ? "key" : "controller"}: ${b.textContent}`; };
      if (!byMouse(k.key)) say(key, "key", keyName(k.own));
      if (k.normal.length) say(button, "pad", k.buttons.map(buttonName).join(" / "));
    }
    reset.hidden = isNormal();
    note.textContent = waits.startsWith("key") ? "Press a key. Escape keeps the old one." : waits ? "Press a button on your controller." : `Press what you want to change. This is only for this game.${findPad() ? "" : " For a controller: connect it and press a button on it."}`;
  }
  show();
  for (const type of ["gamepadconnected", "gamepaddisconnected", "pad-on"]) addEventListener(type, show);
  return [el("div", { className: "graphics pads", role: "group", ariaLabel: "Controls" }, el("div", { className: "quality heads" }, el("b", { className: "fat" }, "Controls"), el("span", {}, "Key"), el("span", {}, "Controller")), ...rows.map((r) => r.row), note, reset), ...cableButton()];
}
