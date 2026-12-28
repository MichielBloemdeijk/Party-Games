import { defaultLooks, isLook, lookFor, type LookId, type Picked } from "../../shared/looks.ts";
import { GAMES } from "../games.ts";
import { playerCode } from "../player.ts";

const defaults = defaultLooks(GAMES);
/** Without an answer from the server we can still draw the game's default. */
let picked: Picked = {};
/** `?look=ink` in the address is only for you. `?look=now` shows how it was made. */
const asked = new URLSearchParams(location.search).get("look");

export async function loadLooks(): Promise<Picked> {
  try { const r = await fetch("/look", { signal: AbortSignal.timeout(2500) }); if (r.ok) picked = await r.json(); } catch { /* The game goes on in the look that it has. */ }
  return picked;
}
/** The first answer. Wait for it before you draw, or people see another look for a moment. */
let first: Promise<unknown> | null = null;
/** From now on, this page follows what the host picks. */
export const followLooks = (): Promise<unknown> => first ??= (setInterval(() => { if (!document.hidden) void loadLooks(); }, 4000), loadLooks());

export const hasPick = (key: string): boolean => Object.hasOwn(picked, key);
export const pickedFor = (...keys: string[]): LookId | "" => lookFor(picked, defaults, keys);
/** What you should see in the game with one of these names. */
export const looked = (...keys: string[]): LookId | "" => isLook(asked) ? asked : asked ? "" : lookFor(picked, defaults, keys);

/** Picks a look for everybody. "" is how the game was made. Says in words why it did not work, or nothing. */
export async function pick(key: string, look: LookId | ""): Promise<string> {
  try {
    const r = await fetch("/look", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code: playerCode, key, look: look || "now" }), signal: AbortSignal.timeout(4000) });
    if (r.status === 403) return "Only the host of that game can pick its look while people are in it";
    if (!r.ok) return "That did not work";
    picked = await r.json();
    return "";
  } catch { return "The server does not answer"; }
}
