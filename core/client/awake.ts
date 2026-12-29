import type { Room } from "@colyseus/sdk";

/** Tell the server at most once in this many ms. */
const EVERY = 5000;
/** What a page inside this one says when somebody touches it, because its taps never arrive here. */
const INSIDE = "party-awake";

/** Calls you when somebody does something on this page, also with a controller. */
function onTouch(f: () => void): void {
  for (const type of ["pointerdown", "keydown", "wheel"]) addEventListener(type, f, { capture: true, passive: true });
  // The browser also says that the mouse moved when only the page below it did.
  let x = NaN, y = NaN;
  addEventListener("pointermove", (e) => { if (e.screenX === x && e.screenY === y) return; const first = Number.isNaN(x); x = e.screenX; y = e.screenY; if (!first) f(); }, { capture: true, passive: true });
  setInterval(() => { if (!document.hidden && navigator.getGamepads?.().some((p) => p?.connected && (p.buttons.some((b) => b.pressed) || p.axes.some((a) => Math.abs(a) > 0.5 && Math.abs(a) < 1.01)))) f(); }, 500);
}

/** Tells the server whether somebody is there, so that nobody waits for a page that was left open. */
export function sayAwake(room: Room): void {
  let last = 0;
  const say = (here: boolean) => { last = Date.now(); room.send("awake", here); };
  const touched = () => { if (Date.now() - last > EVERY) say(true); };
  onTouch(touched);
  addEventListener("message", (e) => { if (e.origin === location.origin && e.data === INSIDE) touched(); });
  document.addEventListener("visibilitychange", () => say(!document.hidden));
  // The server may not have heard the last one.
  room.onReconnect(() => say(!document.hidden));
  say(!document.hidden);
}
/** For a page inside another one: the page around it has the seat that counts. */
export function tellAround(): void {
  let last = 0;
  onTouch(() => { if (Date.now() - last > EVERY) { last = Date.now(); parent.postMessage(INSIDE, location.origin); } });
}
