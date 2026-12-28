import "./party-ui.css";
import "./curtain.css";
import { el } from "./dom.ts";

/**
 * The way from one screen to the next: your rocket flies through space with you behind the window, and somebody tells
 * you something useful. It is there from the first moment of a page, and goes away when the page has something to show.
 */
const inside = window !== parent || new URLSearchParams(location.search).has("watch");
const read = (k: string): string => { try { return sessionStorage.getItem(k) ?? ""; } catch { return ""; } }, write = (k: string, v: string) => { try { sessionStorage.setItem(k, v); } catch { /* private browsing */ } };
const TIPS = [
  "Tap yourself in the lobby to jump.", "Walk into a friend in the lobby. Go on, try it.", "Friends can join in the middle of a match.", "The host can take everybody along to another game.",
  "Every game works with fingers, a mouse and a keyboard.", "A new hat makes you about zero percent faster.", "Bots leave when friends come in.", "Point the camera of your phone at the square code to join.",
  "Put this page on full screen. It looks better big.", "Bots never complain about losing. Friends do.", "Everything you win stays yours, also tomorrow.", ...(matchMedia("(pointer: coarse)").matches ? [] : ["Press H in a game to read how it works."]),
];
const you = el("img", { alt: "" }), name = el("b"), tip = el("p");
/** The rocket lies on its side. You look out of its window. */
const ship = el("div", { className: "fly" }, el("i", { className: "fire" }), el("div", { className: "hull", innerHTML: '<svg viewBox="0 0 300 170"><g stroke="#1b1240" stroke-width="7" stroke-linejoin="round"><path d="M62 42 20 8c-8-6-16 0-14 10l16 58z" fill="var(--c)"/><path d="M62 128 20 162c-8 6-16 0-14-10l16-58z" fill="var(--c)"/><path d="M14 66h40v38H14z" fill="#7c74b8"/><path d="M44 40c50-28 128-30 178 4l34 30c8 7 8 15 0 22l-34 30c-50 34-128 32-178 4-14-26-14-64 0-90z" fill="#fff6e6"/><path d="M206 34c36 14 66 32 82 46 4 3 4 7 0 10-16 14-46 32-82 46 14-32 14-70 0-102z" fill="var(--c)"/><path d="M66 74h-52c-6 0-6 22 0 22h52z" fill="var(--c)"/></g><path d="M52 112c48 24 116 26 160 4-3 10-5 14-8 19-46 24-110 20-154-2z" fill="#1b124022"/><circle cx="140" cy="84" r="43" fill="#ffc93d" stroke="#1b1240" stroke-width="7"/><circle cx="140" cy="84" r="32" fill="#2c3f9a" stroke="#1b1240" stroke-width="5"/></svg>' }, el("div", { className: "pane" }, you)));
const box = el("div", { id: "curtain" }, el("div", { className: "deep" }), el("div", { className: "warp" }, ...Array.from({ length: 26 }, (_, i) => { const s = el("i"); s.style.cssText = `top:${(i * 37.7) % 100}%;--w:${60 + (i * 53) % 190}px;--t:${(0.5 + ((i * 29) % 17) / 14).toFixed(2)}s;--d:-${((i * 0.371) % 1.6).toFixed(2)}s;opacity:${(0.25 + ((i * 7) % 10) / 14).toFixed(2)}`; return s; })), el("div", { className: "world" }), ship, el("div", { className: "sign" }, name, tip));
const COLORS = ["#4cc9f0", "#ff5f6d"];
function fill(): void {
  name.textContent = read("next"); tip.textContent = TIPS[Math.floor(Math.random() * TIPS.length)];
  const face = read("me-face"); you.src = face; you.hidden = !face; ship.style.setProperty("--c", read("me-color") || COLORS[0]);
}
fill();
if (!inside) document.body.append(box);
// Until now style.css showed the same dark sky.
document.body.classList.add("here");

// Whatever goes wrong, nobody has to look at a curtain for long.
setTimeout(raise, 9000);

/** Remembers how you look, for the next flight. */
export function pilot(color: string, picture: string): void { write("me-color", color); if (picture) write("me-face", picture); }
/** Shows the page. Doing it again changes nothing. */
export function raise(): void {
  if (box.classList.contains("up")) return;
  requestAnimationFrame(() => requestAnimationFrame(() => { box.classList.add("up"); setTimeout(() => { if (box.classList.contains("up")) box.classList.add("off"); }, 800); }));
}
/** Goes to another page behind the curtain. `title` is what people read while it loads. */
export function go(href: string, title = ""): void {
  write("next", title); fill();
  box.classList.remove("off"); box.classList.add("in"); void box.offsetWidth; box.classList.remove("up", "in");
  setTimeout(() => { location.href = href; }, 520);
}
/** The main menu. */
export const home = (): void => { const as = new URLSearchParams(location.search).get("as"); go(as ? `/?as=${as}` : "/", ""); };
// Somebody comes back with the button of the browser.
addEventListener("pageshow", (e) => { if (e.persisted) raise(); });
