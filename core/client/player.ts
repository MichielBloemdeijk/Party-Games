import type { LoginAnswer, LoginAsk } from "../shared/login.ts";
import type { SavedPlayer } from "../shared/result.ts";

/** Open a page with ?as=ann to be somebody else in this tab, for two people on one computer or to test alone. */
const as = new URLSearchParams(globalThis.location?.search).get("as")?.replace(/\W/g, "").slice(0, 14) ?? "", key = (k: string) => (as ? `${as}:${k}` : k);
export const saved = (k: string) => { try { return localStorage.getItem(key(k)) ?? ""; } catch { return ""; } };
export const save = (k: string, v: string) => { try { localStorage.setItem(key(k), v); } catch { /* private browsing */ } };

// Without letters that look alike.
const LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789", CODE = /^[A-Z2-9]{5}-[A-Z2-9]{5}$/, PASS = /^p-[0-9a-f]{16}\.[\w-]{20}$/;
function newCode(): string {
  const all = Array.from(crypto.getRandomValues(new Uint8Array(10)), (b) => LETTERS[b % 32]).join(""), code = `${all.slice(0, 5)}-${all.slice(5)}`;
  save("player", code);
  return code;
}
/** Who you are, in all games and after closing the browser. It is a secret: whoever has it plays as you. A pass from logging in, or a code that this device made up. */
export let playerCode: string = CODE.test(saved("player")) || PASS.test(saved("player")) ? saved("player") : newCode();
/** You came in with your name and PIN, so you are the same player on other devices. */
export const loggedIn = (): boolean => PASS.test(playerCode);

const NAMES = ["Biscuit", "Comet", "Pickle", "Waffle", "Turbo", "Noodle", "Pebble", "Mango", "Sprout", "Rocket", "Badger", "Pancake"];
/** Everybody gets a name by themselves. This says whether it is one of those. */
export const madeUp = (name: string): boolean => NAMES.includes(name);
/** Pages for testing are somebody by themselves. */
export const pretending = !!as;
if (!saved("name")) save("name", as || NAMES[Math.floor(Math.random() * NAMES.length)]);

const post = (path: string, body: object) => fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal: AbortSignal.timeout(6000) });

/** Tries a name and a PIN. Once it is right, this device is that player. Null when the server does not answer. */
export async function login(name: string, pin: string, make = false): Promise<LoginAnswer | null> {
  try {
    const res = await post("/login", { name, pin, code: playerCode, make } satisfies LoginAsk);
    if (!res.ok) return null;
    const a = await res.json() as LoginAnswer;
    if (a.k === "in") {
      playerCode = a.code;
      save("player", a.code); save("name", a.player.name); save("later", "");
      if (!a.fresh) {
        save("skin", a.player.skin); save("color", String(a.player.color));
        for (const [game, cls] of Object.entries(a.player.classes)) save(`${game}-class`, cls);
      }
    }
    return a;
  } catch { return null; }
}
export async function newPin(pin: string): Promise<boolean> { try { return (await post("/pin", { code: playerCode, pin })).ok; } catch { return false; } }
/** This device forgets you. What you have stays with your name. */
export function logout(): void { playerCode = newCode(); for (const k of ["name", "skin", "color", "last", "later"]) save(k, ""); }

/** The name you log in with. Tell your new name when you changed it. A pass of another server is worth nothing here, and then you are nobody yet. */
export async function whoAmI(name?: string): Promise<string | undefined> {
  if (!loggedIn()) return;
  try {
    const res = await post("/player", { code: playerCode, name });
    if (res.status === 404) { playerCode = newCode(); save("later", ""); return; }
    return (await res.json() as SavedPlayer).login;
  } catch { return; }
}
