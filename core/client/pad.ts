import { saved, save } from "./player.ts";

/**
 * A controller in a game. Its buttons become the key presses that every game already listens to, so a game only has to say which:
 *
 *     padKeys("heist", [["Grab, throw", "Space", 0, 7], ["Dash", "ShiftLeft", 1]]);   // what it does, its key, and its buttons
 *     const s = stick(); if (s) return s;                                              // in what reads the direction
 *
 * Buttons have the numbers of the standard layout, which go by place: 0 is the lowest of the four, whatever is printed on it.
 * The page fires "pad-on" when somebody starts using it, so that the buttons for thumbs can go away.
 */
export interface PadKey { what: string; key: string; buttons: number[]; normal: number[] }
type Kind = "xbox" | "nintendo" | "playstation";

const NAMES: Record<Kind, string[]> = {
  xbox: ["A", "B", "X", "Y", "LB", "RB", "LT", "RT", "View", "Menu", "L3", "R3"],
  nintendo: ["B", "A", "Y", "X", "L", "R", "ZL", "ZR", "−", "+", "L3", "R3", "Up", "Down", "Left", "Right", "Home", "Capture", "GR", "GL", "C"],
  playstation: ["✕", "○", "□", "△", "L1", "R1", "L2", "R2", "Create", "Options", "L3", "R3"],
};
const SELECT = 8, START = 9, HOME = 16, WAYS: Record<number, string> = { 12: "ArrowUp", 13: "ArrowDown", 14: "ArrowLeft", 15: "ArrowRight" };
/** Less than this is a stick that nobody touches. */
const DEAD = 0.2;

let game = "", keys: PadKey[] = [];
let index = -1, using = false, fresh = true, menu = false, asked: ((button: number | null) => void) | null = null;
/** Buttons that were down before they meant anything here. They count again after somebody lets go. */
const stale = new Set<number>(), down = new Map<number, string>();

// ---- which controller

/** A controller as the standard layout has it: which buttons are down, and the left stick with down as +1. */
export interface Pad { id: string; index: number; buttons: boolean[]; x: number; y: number }
/** Chrome gives a Switch 2 Pro Controller on a cable as it comes. Per button of the standard layout: its own number. After those come Capture, GR, GL and C. */
const RAW = [0, 1, 2, 3, 12, 4, 13, 5, 14, 6, 15, 7, 11, 8, 10, 9, 16, 17, 18, 19, 20];
/** How far its sticks really go. Up is + there. */
const REACH = 0.75;
const isRaw = (p: Gamepad): boolean => !p.mapping && /057e/i.test(p.id) && /2069/.test(p.id);
const inside = (v: number): number => Math.max(-1, Math.min(1, v));
function read(p: Gamepad): Pad {
  const raw = isRaw(p), on = p.buttons.map((b) => b.pressed || b.value > 0.4), [x = 0, y = 0] = p.axes;
  return { id: p.id, index: p.index, buttons: raw ? RAW.map((i) => !!on[i]) : on, x: raw ? inside(x / REACH) : x, y: raw ? inside(-y / REACH) : y };
}
const moves = (p: Pad): boolean => p.buttons.some(Boolean) || Math.hypot(p.x, p.y) > 0.5;
/** The controller that somebody used last. Chrome can keep one in the list that is not there any more. */
export function findPad(): Pad | null {
  const all = [...(navigator.getGamepads?.() ?? [])].flatMap((p) => (p?.connected ? [read(p)] : [])), kept = all.find((p) => p.index === index);
  const pad = (kept && moves(kept) ? kept : all.find(moves)) ?? kept ?? all[0] ?? null;
  index = pad?.index ?? -1;
  return pad;
}
export function kindOf(id: string): Kind {
  if (/xbox|045e/i.test(id)) return "xbox";
  if (/057e|nintendo|joy-?con|switch|pro controller/i.test(id)) return "nintendo";
  return /054c|dualsense|dualshock|playstation/i.test(id) ? "playstation" : "xbox";
}
/** What is printed on this button. */
export function buttonName(button: number): string {
  return NAMES[kindOf(navigator.getGamepads?.()[index]?.id ?? "")][button] ?? `Button ${button + 1}`;
}
/** The buttons for yes and back in a menu. On a Nintendo controller A is on the right. */
export function menuButtons(pad: Pad): [ok: number, back: number] { return kindOf(pad.id) === "nintendo" ? [1, 0] : [0, 1]; }

// ---- which button does what

export function padKeys(id: string, list: [what: string, key: string, ...buttons: number[]][]): void {
  let mine: Record<string, unknown> = {};
  try { mine = JSON.parse(saved(`pad-${id}`) || "{}") ?? {}; } catch { /* somebody changed it by hand */ }
  game = id;
  keys = list.map(([what, key, ...normal]) => { const own = mine[key]; return { what, key, normal, buttons: Array.isArray(own) && own.every(canUse) ? own : normal }; });
}
export const padList = (): readonly PadKey[] => keys;
const canUse = (b: unknown): b is number => Number.isInteger(b) && (b as number) >= 0 && b !== SELECT && b !== START && b !== HOME && !WAYS[b as number];
function keep(): void { save(`pad-${game}`, JSON.stringify(Object.fromEntries(keys.filter((k) => k.buttons !== k.normal).map((k) => [k.key, k.buttons])))); }
/** Gives this key one button. Whatever had only that button gets the old ones, so that nothing is left without. */
export function rebind(key: string, button: number): void {
  const k = keys.find((o) => o.key === key); if (!k || !canUse(button)) return;
  const old = k.buttons;
  for (const o of keys) if (o !== k && o.buttons.includes(button)) { const rest = o.buttons.filter((b) => b !== button); o.buttons = rest.length ? rest : old.filter((b) => b !== button); }
  k.buttons = [button];
  keep();
}
export function resetPad(): void { for (const k of keys) k.buttons = k.normal; keep(); }
/** Waits for the next button. Null when somebody takes too long or changes their mind. Returns how to stop. */
export function askButton(f: (button: number | null) => void): () => void {
  asked?.(null);
  const pad = findPad(); if (pad) pad.buttons.forEach((on, i) => { if (on) stale.add(i); });
  const done = (b: number | null) => { if (asked !== done) return; asked = null; clearTimeout(timer); f(b); }, timer = setTimeout(() => done(null), 6000);
  asked = done;
  return () => done(null);
}
export const asking = (): boolean => !!asked;

// ---- playing

/** Somebody plays with a controller now, and not with keys or thumbs. */
export const padOn = (): boolean => using;
/** The name of a key for a hint on the screen: with a controller, the button that does the same. */
export function hint(key: string): string {
  if (!using) return key;
  if (key === "Enter") return buttonName(START);
  if (key === "P") return buttonName(SELECT);
  const k = keys.find((o) => o.key.replace(/^Key|(Left|Right)$/g, "") === key);
  return k?.buttons.length ? buttonName(k.buttons[0]) : key;
}
/** The left stick, at most 1 long, or null when nobody touches it. */
export function stick(): { x: number; y: number } | null {
  if (!using) return null;
  const now = navigator.getGamepads()[index], { x, y } = now ? read(now) : { x: 0, y: 0 }, d = Math.hypot(x, y);
  if (d < DEAD) return null;
  const k = Math.min(1, (d - DEAD) / (0.95 - DEAD)) / d;
  return { x: x * k, y: y * k };
}
/** A menu is open and reads the controller itself. Call it every frame. */
export function menuHasPad(): void { menu = true; }
/** Shakes the controller, when somebody plays with one. */
export function rumble(pattern: VibratePattern): boolean {
  const shaker = using ? navigator.getGamepads()[index]?.vibrationActuator : null;
  if (!shaker) return false;
  const ms = typeof pattern === "number" ? pattern : [...pattern].reduce((n, t, i) => n + (i % 2 ? 0 : t), 0), much = Math.min(1, 0.3 + ms / 160);
  void shaker.playEffect("dual-rumble", { duration: Math.min(400, ms + 40), strongMagnitude: much, weakMagnitude: much }).catch(() => {});
  return true;
}

function send(type: "keydown" | "keyup", code: string): void {
  document.body.dispatchEvent(new KeyboardEvent(type, { code, key: code === "Space" ? " " : code.replace(/^Key|(?<=Shift)(Left|Right)$/g, ""), bubbles: true, cancelable: true }));
}
function letGo(button: number): void { const code = down.get(button); down.delete(button); if (code && ![...down.values()].includes(code)) send("keyup", code); }
function press(button: number): void {
  // Ready, on the card and in practice. Otherwise the menu.
  if (button === START || button === SELECT) { if (dispatchEvent(new Event(button === START ? "pad-ready" : "pad-practise", { cancelable: true }))) { send("keydown", "Escape"); send("keyup", "Escape"); } return; }
  const code = keys.find((k) => k.buttons.includes(button))?.key ?? WAYS[button];
  if (!code) return;
  const held = [...down.values()].includes(code);
  down.set(button, code);
  if (!held) send("keydown", code);
}
function poll(): void {
  requestAnimationFrame(poll);
  const quiet = menu; menu = false;
  const pad = findPad();
  // A page inside this one has the controller when it has the focus.
  if (!pad || document.hidden || !document.hasFocus() || document.activeElement instanceof HTMLIFrameElement) { fresh = true; for (const b of [...down.keys()]) letGo(b); return; }
  const now = pad.buttons;
  if (!using && moves(pad)) { using = true; dispatchEvent(new Event("pad-on")); }
  for (const b of [...down.keys()]) if (!now[b]) letGo(b);
  now.forEach((on, i) => { if (!on) stale.delete(i); else if (fresh) stale.add(i); });
  fresh = false;
  if (asked) { const b = now.findIndex((on, i) => on && !stale.has(i) && canUse(i)); if (b >= 0) { stale.add(b); asked(b); } return; }
  if (quiet) { for (const b of [...down.keys()]) letGo(b); now.forEach((on, i) => { if (on) stale.add(i); }); return; }
  if (keys.length) now.forEach((on, i) => { if (on && !stale.has(i) && !down.has(i)) { press(i); if (!down.has(i)) stale.add(i); } });
}
if (typeof navigator !== "undefined" && typeof requestAnimationFrame !== "undefined") {
  for (const type of ["keydown", "pointerdown"]) addEventListener(type, (e) => { if (e.isTrusted) using = false; }, { capture: true, passive: true });
  poll();
}
