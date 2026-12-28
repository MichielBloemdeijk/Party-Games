import "./party-ui.css";
import type { SkinDef } from "../shared/common.ts";
import { software } from "./device.ts";

/** Where a flight goes, and since when. The pages hand it to each other. */
interface Trip { name: string; tip: string; began: number; /** Pictures of the worlds. Without one it is the planet of the party. */ from?: string; to?: string }
/** What flight.js leaves on the page before the first module runs. It is not there inside another page or on a big screen. */
interface Flight { box: HTMLElement | null; trip: Trip; show(t: Trip): HTMLElement; tip(): string; as: string }
const flight = (window as { flight?: Flight }).flight;
/** The world that this page is, for when you leave it. */
let here = flight?.trip.to;

/**
 * Remembers how you look, for the next flight: a picture of your rocket with you in it, made in a quiet moment.
 * It is kept in the browser, so that it is also there when you open the game tomorrow.
 */
let paint = 0, worn = "";
export function pilot(color: string, skin: SkinDef): void {
  if (!flight || software) return; const key = `${color}${JSON.stringify(skin)}`; if (key === worn) return; worn = key; clearTimeout(paint);
  try { if (localStorage.getItem(`flight-key${flight.as}`) === key) return; } catch { return; }
  paint = window.setTimeout(async () => {
    const { shipPicture } = await import("./flight-art.ts"), picture = await shipPicture(color, skin); if (!picture || worn !== key) return;
    const r = new FileReader(); r.onload = () => { try { localStorage.setItem(`flight-ship${flight.as}`, r.result as string); localStorage.setItem(`flight-key${flight.as}`, key); } catch { /* full or private */ } }; r.readAsDataURL(picture);
  }, 1500);
}
/** Shows the page. Doing it again changes nothing. */
export function raise(): void {
  const box = flight?.box; if (!box || box.classList.contains("up")) return;
  requestAnimationFrame(() => requestAnimationFrame(() => { box.classList.add("up"); setTimeout(() => { if (box.classList.contains("up")) box.classList.add("off"); }, 800); }));
}
/** A smaller copy of a picture as text, so that the next page has it at once. */
async function small(src: string): Promise<string | undefined> {
  try {
    const i = new Image(); i.src = src; await Promise.race([i.decode(), new Promise((_, no) => setTimeout(no, 400))]);
    const c = document.createElement("canvas"); c.width = 640; c.height = Math.round((640 * i.naturalHeight) / i.naturalWidth); c.getContext("2d")!.drawImage(i, 0, 0, c.width, c.height); return c.toDataURL("image/webp", 0.8);
  } catch { return undefined; }
}
let gone = false;
/** Goes to another page. `name` is what people read on the way, and `picture` is the world that they see coming. */
export async function go(href: string, name = "", picture = ""): Promise<void> {
  if (!flight) { location.href = href; return; } if (gone) return; gone = true;
  const to = picture ? await small(picture) : undefined, trip: Trip = { name, tip: flight.tip(), began: Date.now(), from: here, to };
  const box = flight.show(trip); box.classList.add("in"); void box.offsetWidth; box.classList.add("open");
  try { sessionStorage.setItem("flight", JSON.stringify(trip)); } catch { /* private browsing */ }
  setTimeout(() => { location.href = href; }, 640);
}
/** The main menu. */
export const home = (): void => { const as = flight?.as; void go(as ? `/?as=${as}` : "/"); };
// Somebody comes back with the button of the browser.
addEventListener("pageshow", (e) => { if (e.persisted) { gone = false; raise(); } });
/** For a page that was opened directly: what world it is. */
export function world(picture: string): void { if (!here) void small(picture).then((p) => { here = p; }); }
