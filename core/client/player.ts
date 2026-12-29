import type { SavedPlayer } from "../shared/result.ts";

/** Open a page with ?as=ann to be somebody else in this tab, for two people on one computer or to test alone. */
const as = new URLSearchParams(globalThis.location?.search).get("as")?.replace(/\W/g, "").slice(0, 14) ?? "", key = (k: string) => (as ? `${as}:${k}` : k);
export const saved = (k: string) => { try { return localStorage.getItem(key(k)) ?? ""; } catch { return ""; } };
export const save = (k: string, v: string) => { try { localStorage.setItem(key(k), v); } catch { /* private browsing */ } };

// Without letters that look alike.
const LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789", CODE = /^[A-Z2-9]{5}-[A-Z2-9]{5}$/;
/** Who you are, in all games and after closing the browser. It is a secret: whoever has it plays as you. */
export const playerCode: string = (() => {
  const old = saved("player");
  if (CODE.test(old)) return old;
  const all = Array.from(crypto.getRandomValues(new Uint8Array(10)), (b) => LETTERS[b % 32]).join(""), code = `${all.slice(0, 5)}-${all.slice(5)}`;
  save("player", code);
  return code;
})();

const NAMES = ["Biscuit", "Comet", "Pickle", "Waffle", "Turbo", "Noodle", "Pebble", "Mango", "Sprout", "Rocket", "Badger", "Pancake"];
if (!saved("name")) save("name", as || NAMES[Math.floor(Math.random() * NAMES.length)]);

/** Continues here as the person with this code. Returns what is wrong, or reloads the page when it worked. */
export async function becomePlayer(typed: string): Promise<string> {
  const letters = typed.toUpperCase().replace(/[^A-Z0-9]/g, ""), code = `${letters.slice(0, 5)}-${letters.slice(5)}`;
  if (!CODE.test(code)) return "A code looks like ABCDE-23456";
  if (code === playerCode) return "You are already playing as this person";
  try {
    const res = await fetch("/player", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code }) });
    if (res.status === 404) return "Nobody has played with this code yet";
    if (!res.ok) throw new Error(String(res.status));
    const p = await res.json() as SavedPlayer;
    save("player", code);
    save("name", p.name);
    save("skin", p.skin);
    save("color", String(p.color));
    for (const [game, cls] of Object.entries(p.classes)) save(`${game}-class`, cls);
    location.reload();
    return "";
  } catch { return "The server does not answer"; }
}
