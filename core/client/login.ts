import "./login.css";
import { cleanName, PIN } from "../shared/login.ts";
import { raise } from "./curtain.ts";
import { el, setText } from "./dom.ts";
import { menuSounds } from "./menu-sounds.ts";
import { loggedIn, login, madeUp, pretending, save, saved, whoAmI } from "./player.ts";

/** Four digits. Dots instead of the numbers, without a browser that wants to keep it as a password. */
export function pinField(label: string): HTMLInputElement {
  const i = el("input", { className: "pin", type: "text", inputMode: "numeric", maxLength: 4, placeholder: "••••", ariaLabel: label, autocomplete: "off", spellcheck: false });
  i.addEventListener("input", () => { i.value = i.value.replace(/\D/g, "").slice(0, 4); });
  i.addEventListener("focus", () => i.select());
  return i;
}
const soon = (s: number) => (s < 90 ? `${s} seconds` : `${Math.ceil(s / 60)} minutes`);
const many = (n: number, what: string) => `${n} ${what}${n === 1 ? "" : what === "match" ? "es" : "s"}`;

let open: HTMLElement | null = null, later: (() => void) | null = null;
/** The window, as long as it is there. */
export const loginOpen = (): HTMLElement | null => open;
/** Goes away without logging in. */
export function closeLogin(): void { later?.(); }

/** Asks for a name and a PIN. "old": you are somebody who was here before, so load the page again. "new": the name is yours now. "later": somebody just wants to play. */
export function askLogin(cover = false): Promise<"old" | "new" | "later"> {
  // On the page of a game the curtain is still down.
  if (cover) raise();
  return new Promise((done) => {
    const name = el("input", { className: "who", maxLength: 14, placeholder: "Your name", ariaLabel: "Your name", autocomplete: "off", spellcheck: false, value: madeUp(saved("name")) ? "" : saved("name") });
    const pin = pinField("PIN"), again = pinField("PIN once more"), title = el("h2", { className: "fat" }, "Who are you?"), about = el("p", { className: "note2" }), said = el("p", { className: "said", role: "alert" });
    const FIRST = "Your ship, prizes and matches come with you, on every device.";
    const repeat = el("label", { hidden: true }, el("span", {}, "PIN once more"), again), sure = el("button", { className: "candy gold", type: "submit" }), skip = el("button", { className: "candy small", type: "button", onclick: () => { if (making) return start(); menuSounds.back(); save("later", "yes"); end("later"); } });
    const form = el("form", { className: "plate2 login", noValidate: true }, title, about, el("label", {}, el("span", {}, "Name"), name), el("label", {}, el("span", {}, "PIN, four digits"), pin), repeat, said, sure, skip);
    const root = el("div", { className: `scrim over login-over${cover ? " cover" : ""}`, role: "dialog", ariaLabel: "Log in", ariaModal: "true" }, form);
    let making = false, busy = false;
    function start(): void {
      making = false; repeat.hidden = true; again.value = ""; name.readOnly = pin.readOnly = false;
      setText(title, "Who are you?"); setText(about, FIRST); setText(sure, "Let's go"); setText(skip, "Play without a name"); setText(said, "");
    }
    function end(how: "old" | "new" | "later"): void { root.remove(); open = later = null; dispatchEvent(new Event("layer")); done(how); }
    const wrong = (text: string, field?: HTMLInputElement) => { setText(said, text); form.classList.remove("no"); void form.offsetWidth; form.classList.add("no"); if (field) { field.focus(); field.select(); } };
    form.onsubmit = async (e) => {
      e.preventDefault();
      if (busy) return;
      if (!cleanName(name.value)) return wrong("Type your name first.", name);
      if (!PIN.test(pin.value)) return wrong("A PIN is four digits.", pin);
      if (making && again.value !== pin.value) return wrong("Those two PINs are not the same.", again);
      menuSounds.press(); busy = sure.disabled = true; setText(said, "");
      const a = await login(name.value, pin.value, making);
      busy = sure.disabled = false;
      if (!a) return wrong("The server does not answer. Try again.");
      if (a.k === "in") { menuSounds.ready(); return end(a.fresh ? "new" : "old"); }
      if (a.k === "wrong") { start(); pin.value = ""; return wrong(a.wait ? `That is not the right PIN. Wait ${soon(a.wait)} and try again.` : "That is not the right PIN for this name.", pin); }
      // Nobody has a PIN for this name yet.
      making = true; repeat.hidden = false; name.readOnly = pin.readOnly = true;
      const waits = [a.matches && many(a.matches, "match"), a.earned && many(a.earned, "achievement")].filter(Boolean).join(" and ");
      setText(title, waits ? `Welcome back, ${cleanName(name.value)}!` : `Hi, ${cleanName(name.value)}!`);
      setText(about, waits ? `We kept your ${waits}. Is this you? Then type your new PIN once more.` : "This name is still free. Type your PIN once more, and it is yours.");
      setText(sure, waits ? "That's me" : "Make it mine"); setText(skip, "Another name"); again.focus();
    };
    // The page underneath must not hear what is typed here.
    for (const type of ["keydown", "keyup"] as const) root.addEventListener(type, (e) => { e.stopPropagation(); if (type === "keydown" && e.key === "Escape") skip.click(); });
    start(); document.body.append(root); open = root; later = () => skip.click(); dispatchEvent(new Event("layer"));
    (name.value ? pin : name).focus({ preventScroll: true });
  });
}

/** Asks who you are when this device does not know yet. Only once: whoever wants to play without a name is left alone. */
export async function knowMe(cover = false): Promise<"known" | "old" | "new" | "later"> {
  if (pretending) return "known";
  await whoAmI();
  if (loggedIn() || saved("later")) return "known";
  return askLogin(cover);
}
