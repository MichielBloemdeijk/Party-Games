import "./curtain.css";
import { el } from "./dom.ts";

/**
 * A dark curtain between two screens, so that going from the main menu into a game feels like one program.
 * It is there from the first moment of a page, and goes up when the page has something to show.
 */
const inside = window !== parent || new URLSearchParams(location.search).has("watch"), name = el("b"), box = el("div", { id: "curtain" }, name, el("i"));
if (!inside) document.body.append(box);
try { name.textContent = sessionStorage.getItem("next") ?? ""; } catch { /* private browsing */ }

// Whatever goes wrong, nobody has to look at a curtain for long.
setTimeout(raise, 9000);

/** Shows the page. Doing it again changes nothing. */
export function raise(): void {
  if (box.classList.contains("up")) return;
  requestAnimationFrame(() => requestAnimationFrame(() => box.classList.add("up")));
}
/** Goes to another page behind the curtain. `title` is what people read while it loads. */
export function go(href: string, title = ""): void {
  name.textContent = title;
  try { sessionStorage.setItem("next", title); } catch { /* private browsing */ }
  box.classList.remove("up");
  setTimeout(() => { location.href = href; }, 260);
}
/** The main menu. */
export const home = (): void => { const as = new URLSearchParams(location.search).get("as"); go(as ? `/?as=${as}` : "/", ""); };
// Somebody comes back with the button of the browser.
addEventListener("pageshow", (e) => { if (e.persisted) raise(); });
