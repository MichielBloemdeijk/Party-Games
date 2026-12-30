import { saved, save } from "./player.ts";

/**
 * A controller in a game, and which button or key does what. Its buttons become the key presses that every game already listens to, so a game only has to say which:
 *
 *     padKeys("heist", [["Grab, throw", "Space", 0, 7], ["Dash", "ShiftLeft", 1]]);   // what it does, its key, and its buttons
 *     const s = stick(); if (s) return s;                                              // in what reads the direction
 *     const a = aimStick(); if (a) return a;                                           // the right stick, to aim or look around
 *
 * What only the mouse does has the key "MouseLeft", "MouseMiddle" or "MouseRight": let the game listen to that as if it were a key.
 *
 * Buttons have the numbers of the standard layout, which go by place: 0 is the lowest of the four, whatever is printed on it.
 * People can choose another button, and also another key: that one then does what the key of the game did.
 * The page fires "pad-on" when somebody starts using it, so that the buttons for thumbs can go away.
 */
/** `key` is what the game listens to, and `own` is what somebody presses for it. */
export interface PadKey { what: string; key: string; own: string; buttons: number[]; normal: number[] }
type Kind = "xbox" | "nintendo" | "playstation";

const NAMES: Record<Kind, string[]> = {
  xbox: ["A", "B", "X", "Y", "LB", "RB", "LT", "RT", "View", "Menu", "L3", "R3"],
  nintendo: ["B", "A", "Y", "X", "L", "R", "ZL", "ZR", "−", "+", "L3", "R3", "Up", "Down", "Left", "Right", "Home", "Capture", "GR", "GL", "C"],
  playstation: ["✕", "○", "□", "△", "L1", "R1", "L2", "R2", "Create", "Options", "L3", "R3"],
};
const SELECT = 8, START = 9, HOME = 16, WAYS: Record<number, string> = { 12: "ArrowUp", 13: "ArrowDown", 14: "ArrowLeft", 15: "ArrowRight" };
/** Less than this is a stick that nobody touches. */
const DEAD = 0.2;

let game = "", keys: PadKey[] = [], changes = 0;
let index = -1, using = false, fresh = true, menu = false, asked: ((button: number | null) => void) | null = null;
/** Buttons that were down before they meant anything here. They count again after somebody lets go. */
const stale = new Set<number>(), down = new Map<number, string>();

// ---- which controller

/** A controller as the standard layout has it: which buttons are down, and both sticks with down as +1. */
export interface Pad { id: string; index: number; buttons: boolean[]; x: number; y: number; aimX: number; aimY: number }
/** Chrome gives a Switch 2 Pro Controller on a cable as it comes. Per button of the standard layout: its own number. After those come Capture, GR, GL and C. */
const RAW = [0, 1, 2, 3, 12, 4, 13, 5, 14, 6, 15, 7, 11, 8, 10, 9, 16, 17, 18, 19, 20];
/** How far its sticks really go. Up is + there. */
const REACH = 0.75;
const isRaw = (p: Gamepad): boolean => !p.mapping && /057e/i.test(p.id) && /2069/.test(p.id);
const inside = (v: number): number => Math.max(-1, Math.min(1, v));
function read(p: Gamepad): Pad {
  const raw = isRaw(p), on = p.buttons.map((b) => b.pressed || b.value > 0.4), [x = 0, y = 0] = p.axes, [ax = 0, ay = 0] = raw ? [p.axes[3], p.axes[5]] : p.mapping ? [p.axes[2], p.axes[3]] : []; // on a controller that the browser does not know these can be anything
  const far = (v: number) => (raw ? inside(v / REACH) : v), up = raw ? -1 : 1;
  return { id: p.id, index: p.index, buttons: raw ? RAW.map((i) => !!on[i]) : on, x: far(x), y: far(y * up), aimX: far(ax), aimY: far(ay * up) };
}
const moves = (p: Pad): boolean => p.buttons.some(Boolean) || Math.hypot(p.x, p.y) > 0.5 || Math.hypot(p.aimX, p.aimY) > 0.5;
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
  const kept = (k: string): Record<string, unknown> => { try { return JSON.parse(saved(`${k}-${id}`) || "{}") ?? {}; } catch { return {}; } }, mine = kept("pad"), typed = kept("keys");
  const has = (key: string) => list.some((k) => k[1] === key);
  // The ways to walk have no button, because the stick does that. In a car that brakes with S the gas goes by itself.
  const ways = ([["Up", "KeyW"], ["Down", "KeyS"], ["Left", "KeyA"], ["Right", "KeyD"]] as [string, string][]).filter(([, key]) => !has(key) && (key !== "KeyW" || !has("KeyS")));
  game = id;
  keys = [...ways, ...list].map(([what, key, ...normal]) => { const own = mine[key], other = typed[key]; return { what, key, own: canType(other) ? other : key, normal, buttons: Array.isArray(own) && own.every(canUse) ? own : normal }; });
}
export const padList = (): readonly PadKey[] => keys;
const canUse = (b: unknown): b is number => Number.isInteger(b) && (b as number) >= 0 && b !== SELECT && b !== START && b !== HOME && !WAYS[b as number];
/** Not what the pages use themselves: help, practice, the console and the menu. The arrows always steer. */
const canType = (code: unknown): code is string => typeof code === "string" && /^(Key[^HPT]|Space|Shift(Left|Right)|Numpad\d|Comma|Period|Slash|Semicolon|Quote|Bracket(Left|Right)|Backslash|IntlBackslash|Backquote|Minus|Equal)$/.test(code);
function keep(): void { changes++; save(`keys-${game}`, JSON.stringify(Object.fromEntries(keys.filter((k) => k.own !== k.key).map((k) => [k.key, k.own])))); save(`pad-${game}`, JSON.stringify(Object.fromEntries(keys.filter((k) => k.buttons !== k.normal).map((k) => [k.key, k.buttons])))); }
/** Gives this key one button. Whatever had only that button gets the old ones, so that nothing is left without. */
export function rebind(key: string, button: number): void {
  const k = keys.find((o) => o.key === key); if (!k || !canUse(button)) return;
  const old = k.buttons;
  for (const o of keys) if (o !== k && o.buttons.includes(button)) { const rest = o.buttons.filter((b) => b !== button); o.buttons = rest.length ? rest : old.filter((b) => b !== button); }
  k.buttons = [button];
  keep();
}
/** Gives this another key. Whatever had that key gets the old one. */
export function retype(key: string, code: string): void {
  const k = keys.find((o) => o.key === key); if (!k || byMouse(key) || !canType(code)) return;
  const other = keys.find((o) => o !== k && o.own === code); if (other) other.own = k.own;
  k.own = code;
  keep();
}
export function resetPad(): void { for (const k of keys) { k.buttons = k.normal; k.own = k.key; } keep(); }
export const isNormal = (): boolean => keys.every((k) => k.buttons === k.normal && k.own === k.key);
export const keyName = (code: string): string => SIGNS[code] ?? code.replace(/^Key|(?<=Shift)(Left|Right)$/g, "").replace("Numpad", "Num ");
/** The mouse does this, and no key can take that over. */
export const byMouse = (code: string): boolean => code.startsWith("Mouse");
const SIGNS: Record<string, string> = { MouseLeft: "Left click", MouseMiddle: "Middle click", MouseRight: "Right click", Comma: ",", Period: ".", Slash: "/", Semicolon: ";", Quote: "'", BracketLeft: "[", BracketRight: "]", Backslash: "\\", IntlBackslash: "<", Backquote: "`", Minus: "-", Equal: "=" };
/** Waits for the next button. Null when somebody takes too long or changes their mind. Returns how to stop. */
export function askButton(f: (button: number | null) => void): () => void {
  asked?.(null);
  const pad = findPad(); if (pad) pad.buttons.forEach((on, i) => { if (on) stale.add(i); });
  const done = (b: number | null) => { if (asked !== done) return; asked = null; clearTimeout(timer); f(b); }, timer = setTimeout(() => done(null), 6000);
  asked = done;
  return () => done(null);
}
export const asking = (): boolean => !!asked;
/** The same for a key. Escape is a change of mind. */
let typed: ((code: string | null) => void) | null = null;
export function askKey(f: (code: string | null) => void): () => void {
  typed?.(null);
  const done = (code: string | null) => { if (typed !== done) return; typed = null; clearTimeout(timer); f(code); }, timer = setTimeout(() => done(null), 6000);
  typed = done;
  return () => done(null);
}

// ---- playing

/** Somebody plays with a controller now, and not with keys or thumbs. */
export const padOn = (): boolean => using;
/** The name of a key for a hint on the screen: with a controller, the button that does the same. */
export function hint(key: string): string {
  const k = keys.find((o) => keyName(o.key) === key);
  if (!using) return k ? keyName(k.own) : key;
  if (key === "Enter") return buttonName(START);
  if (key === "P" || key === "Esc") return buttonName(SELECT);
  return k?.buttons.length ? buttonName(k.buttons[0]) : key;
}
/** What walks or steers, for a text: "W A S D", or the stick. With `ways`, only those. */
export const walkHint = (ways = "WASD"): string => (using ? "Left stick" : [...ways].map(hint).join(" "));
/** This key or button, for a text that also tells what the mouse does. */
export const orMouse = (key: string, mouse: string): string => (using ? hint(key) : `${hint(key)} or ${mouse}`);
/** Changes when hints have to be drawn again. */
export const hintsNow = (): string => `${using ? index : "keys"} ${changes}`;
/** The left stick, at most 1 long, or null when nobody touches it. */
export function stick(): { x: number; y: number } | null {
  if (!using || lent()) return null;
  const now = navigator.getGamepads()[index]; if (!now) return null;
  const { x, y } = read(now); return pushed(x, y);
}
/** The right stick, the same way. */
export function aimStick(): { x: number; y: number } | null {
  if (!using || lent()) return null;
  const now = navigator.getGamepads()[index]; if (!now) return null;
  const { aimX, aimY } = read(now); return pushed(aimX, aimY);
}
/** Without the middle, where a stick is that nobody touches: from 0 to 1, or null. */
export function pushed(x: number, y: number): { x: number; y: number } | null {
  const d = Math.hypot(x, y);
  if (d < DEAD) return null;
  const k = Math.min(1, (d - DEAD) / (0.95 - DEAD)) / d;
  return { x: x * k, y: y * k };
}
/** A menu is open and reads the controller itself. Call it every frame. */
export function menuHasPad(): void { menu = true; }
/** The same, and the sticks are for the menu too: a game under it gets none, or it would walk while you scroll. */
export function menuHasSticks(): void { menu = sticks = true; }
let sticks = false, before = false;
/** The sticks are for a menu now. For what reads the controller itself. */
export const lent = (): boolean => sticks || before;
/** The browser can't shake a Switch 2 Pro Controller, but pad-usb.ts can. */
export const cable: { buzz: (() => void) | null } = { buzz: null };
/** Shakes the controller, when somebody plays with one. */
export function rumble(pattern: VibratePattern): boolean {
  const pad = using ? navigator.getGamepads()[index] : null, shaker = pad?.vibrationActuator;
  if (pad && !shaker && isRaw(pad) && cable.buzz) { cable.buzz(); return true; }
  if (!shaker) return false;
  const ms = typeof pattern === "number" ? pattern : [...pattern].reduce((n, t, i) => n + (i % 2 ? 0 : t), 0), much = Math.min(1, 0.3 + ms / 160);
  void shaker.playEffect("dual-rumble", { duration: Math.min(400, ms + 40), strongMagnitude: much, weakMagnitude: much }).catch(() => {});
  return true;
}

function send(type: "keydown" | "keyup", code: string, to: EventTarget = document.body): void {
  to.dispatchEvent(new KeyboardEvent(type, { code, key: code === "Space" ? " " : code.replace(/^Key|(?<=Shift)(Left|Right)$/g, ""), bubbles: true, cancelable: true }));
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
  const quiet = menu; menu = false; before = sticks; sticks = false;
  const pad = findPad();
  // A page inside this one has the controller when it has the focus.
  if (!pad || document.hidden || !document.hasFocus() || document.activeElement instanceof HTMLIFrameElement) { fresh = true; for (const b of [...down.keys()]) letGo(b); return; }
  const now = pad.buttons;
  if (!using && moves(pad)) { using = true; document.body.classList.add("pad"); dispatchEvent(new Event("pad-on")); }
  for (const b of [...down.keys()]) if (!now[b]) letGo(b);
  now.forEach((on, i) => { if (!on) stale.delete(i); else if (fresh) stale.add(i); });
  fresh = false;
  if (asked) { const b = now.findIndex((on, i) => on && !stale.has(i) && canUse(i)); if (b >= 0) { stale.add(b); asked(b); } return; }
  if (quiet) { for (const b of [...down.keys()]) letGo(b); now.forEach((on, i) => { if (on) stale.add(i); }); return; }
  if (keys.length) now.forEach((on, i) => { if (on && !stale.has(i) && !down.has(i)) { press(i); if (!down.has(i)) stale.add(i); } });
}
/** Turns the keys that somebody chose into those of the game. It hears them before the game does. */
function listen(): void {
  const sent = new Map<string, string>(), stop = (e: Event) => { e.preventDefault(); e.stopImmediatePropagation(); };
  addEventListener("keydown", (e) => {
    if (!e.isTrusted) return;
    if (typed) { stop(e); if (e.code === "Escape") typed(null); else if (canType(e.code) && !e.repeat) typed(e.code); return; }
    // With the mouse caught, Ctrl is a key of the game, and the others go on.
    if ((e.ctrlKey && !document.pointerLockElement) || e.metaKey || e.altKey || document.body.classList.contains("in-menu") || (e.target as HTMLElement).matches?.("input, textarea, select")) return;
    const k = keys.find((o) => o.own === e.code);
    if (k ? k.own === k.key : !keys.some((o) => o.key === e.code)) return;
    // A key that gave its work to another one does nothing, also when it goes up.
    stop(e);
    if (!e.repeat) sent.set(e.code, k?.key ?? "");
    if (k && !e.repeat) { send("keydown", k.key, e.target ?? undefined); }
  }, true);
  addEventListener("keyup", (e) => { if (!e.isTrusted || !sent.has(e.code)) return; const code = sent.get(e.code); sent.delete(e.code); stop(e); if (code) send("keyup", code, e.target ?? undefined); }, true);
  addEventListener("blur", () => sent.clear());
}
if (typeof navigator !== "undefined" && typeof requestAnimationFrame !== "undefined") {
  for (const type of ["keydown", "pointerdown"]) addEventListener(type, (e) => { if (!e.isTrusted || !using) return; using = false; document.body.classList.remove("pad"); }, { capture: true, passive: true });
  listen();
  poll();
}
