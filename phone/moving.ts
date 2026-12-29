// An icon on the home screen of an iPhone is a browser of its own: it does not have what Safari saved. Only cookies are copied, once, when somebody makes the icon.
// So who you are and what you earned is also in cookies, and a browser that knows nothing yet reads them. Import this before player.ts.
import type { Book } from "./book.ts";

const PART = 3600, PARTS = 4, ME = "party-me", HAS = "party-has";
const cookie = (k: string): string => document.cookie.split("; ").find((c) => c.startsWith(`${k}=`))?.slice(k.length + 1) ?? "";
const bake = (k: string, v: string): void => { document.cookie = `${k}=${v}; path=/; max-age=${v ? 31536000 : 0}; samesite=lax`; };
interface Me { code: string; name: string; skin: string; color: string }

/** Writes it down, for when somebody makes an icon. Matches are too big, but the friends who were there have those too. */
export function pack(code: string, book: Book): void {
  try {
    const get = (k: string) => localStorage.getItem(k) ?? "";
    // Not for somebody who is only here with ?as=.
    if (get("player") !== code) return;
    bake(ME, encodeURIComponent(JSON.stringify({ code, name: get("name"), skin: get("skin"), color: get("color") } satisfies Me)));
    const all = Object.entries(book.has).map(([k, a]) => `${k}:${a.times.toString(36)}:${a.earned ? Math.floor(Date.parse(a.earned) / 1000).toString(36) : ""}`), parts = [""];
    // What was earned goes first.
    for (const one of all.sort((a, b) => Number(a.endsWith(":")) - Number(b.endsWith(":")))) { const i = parts.length - 1; if (parts[i].length + one.length > PART) parts.push(one); else parts[i] += parts[i] ? `~${one}` : one; }
    for (let i = 0; i < PARTS; i++) if (parts[i] || cookie(HAS + i)) bake(HAS + i, parts[i] ?? "");
  } catch { /* private browsing */ }
}
try {
  const old = cookie(ME);
  if (window.parent === window && old && !localStorage.getItem("player")) {
    const me = JSON.parse(decodeURIComponent(old)) as Me, has: Book["has"] = {};
    for (let i = 0; i < PARTS; i++) for (const one of cookie(HAS + i).split("~").filter(Boolean)) { const [k, times, earned] = one.split(":"); has[k] = { times: parseInt(times, 36) || 0, earned: earned ? new Date(parseInt(earned, 36) * 1000).toISOString() : "" }; }
    if (/^[A-Z2-9]{5}-[A-Z2-9]{5}$/.test(me.code)) {
      for (const k of ["name", "skin", "color"] as const) if (me[k]) localStorage.setItem(k, me[k]);
      localStorage.setItem("player", me.code);
      if (!localStorage.getItem(`book:${me.code}`)) localStorage.setItem(`book:${me.code}`, JSON.stringify({ name: me.name, has }));
    }
  }
} catch (e) { console.warn("Could not read who you are", e); }
