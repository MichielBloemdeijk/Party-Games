import { el } from "../../../core/client/dom.ts";

const INK = "#0b1030", LINE = `stroke="${INK}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"`;
/** Somebody with a helmet, like in the game. */
const guy = (x: number, y: number, color: string, turn = 0, face: "ok" | "wide" | "grin" | "grit" = "ok", size = 1) => {
  const eyes = face === "wide" ? '<circle cx="-4" cy="-1" r="2.900" fill="#fff"/><circle cx="5" cy="-1" r="2.900" fill="#fff"/><ellipse cx=".5" cy="6" rx="2" ry="2.800" fill="#fff"/>' : face === "grin" ? '<path d="M-7 0q2.500-4 5 0M2.500 0q2.500-4 5 0M-4 4q4.500 5 9 0z" fill="#fff" stroke="#fff" stroke-width="1.800" stroke-linejoin="round"/>' : face === "grit" ? '<path d="m-7-4 5 2.600M8-4 3-1.400M-4 5h9" stroke="#fff" stroke-width="2.600" stroke-linecap="round"/>' : '<rect x="-5.500" y="-3" width="3" height="6" rx="1.500" fill="#fff"/><rect x="3" y="-3" width="3" height="6" rx="1.500" fill="#fff"/>';
  return `<g transform="translate(${x} ${y}) rotate(${turn}) scale(${size})"><path d="M-9 13h18l2.500 15h-23z" fill="${color}" ${LINE}/><rect x="-13" y="-15" width="26" height="31" rx="13" fill="${color}" ${LINE}/><path d="M-9-10q3-4 8-3" stroke="#fff" stroke-width="2.600" stroke-linecap="round" fill="none" opacity=".7"/><rect x="-10" y="-7" width="21" height="16" rx="8" fill="#12162c"/>${eyes}</g>`;
};
/** The car from the side, open at the top. */
const car = (x: number, y: number, people: string, back = "") => `<g transform="translate(${x} ${y})">${back}${people}<path d="M-46 4q0-9 8-9h36l4 5h22q18 1 20 13v9h-90z" fill="#ff5047" ${LINE}/><path d="m4 0 7-15h4l-3 16" fill="#bfe6ff" ${LINE}/><path d="M-20-4v22M0 1v17" ${LINE} fill="none"/><rect x="33" y="5" width="9" height="6" rx="3" fill="#fff3b8" ${LINE}/><circle cx="-28" cy="22" r="9" fill="#2a2f45" ${LINE}/><circle cx="26" cy="22" r="9" fill="#2a2f45" ${LINE}/><circle cx="-28" cy="22" r="3" fill="#cfd8ee"/><circle cx="26" cy="22" r="3" fill="#cfd8ee"/></g>`;
const bag = (x: number, y: number, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-6-9q6-5 12 0l-2 5q11 6 10 15-1 8-14 8t-14-8q-1-9 10-15z" fill="#e9c98f" ${LINE}/><path d="M-6-9q6 4 12 0" fill="none" ${LINE}/><text y="13" text-anchor="middle" font-size="14" font-weight="900" fill="${INK}" font-family="system-ui">$</text></g>`;
const arm = (d: string, color: string) => `<path d="${d}" fill="none" stroke="${INK}" stroke-width="10" stroke-linecap="round"/><path d="${d}" fill="none" stroke="${color}" stroke-width="5" stroke-linecap="round"/>`;
type Panel = [string, string, string];
const load: Panel = ["#2b6bd8", "Load your car", `${car(92, 60, "", bag(-32, -12, 0.8) + bag(-14, -13, 0.7))}<path d="M42 24q12-15 26-4" fill="none" stroke="#fff" stroke-width="4" stroke-dasharray="1 8" stroke-linecap="round"/>${guy(22, 54, "#ffb02e", 6, "grin")}${bag(37, 47, 0.95)}${arm("M22 71q8 1 14-9", "#ffb02e")}
  <g transform="translate(92 21) rotate(-17)" fill="#ffda40" ${LINE}><path d="M9-4h30v12h-7V4h-5v7h-7V4H9"/><circle r="11"/><circle r="4" fill="#2b6bd8"/></g>`];
const alarm = (duo: boolean): Panel => ["#d8362f", "Alarm? Get in!", `<g transform="translate(70 24)"><path d="M-26-6q-8 8 0 18M26-6q8 8 0 18M-36-12q-13 14 0 30M36-12q13 14 0 30" fill="none" stroke="#ffd34d" stroke-width="4.500" stroke-linecap="round"/><path d="M0-17a13 13 0 0 1 13 13c0 9 2 12 5 15h-36c3-3 5-6 5-15a13 13 0 0 1 13-13z" fill="#ffd34d" ${LINE}/><path d="M-6 14h12a6 6 0 0 1-12 0z" fill="#ffd34d" ${LINE}/></g>
  ${guy(duo ? 35 : 20, 66, "#ffb02e", 18, "wide", 0.9)}${guy(duo ? 72 : 52, 68, "#a46bff", 18, "wide", 0.9)}${duo ? "" : guy(84, 66, "#37d0b2", 18, "wide", 0.9)}<path d="M108 66h20m-8-9 9 9-9 9" fill="none" stroke="#fff" stroke-width="5.500" stroke-linecap="round" stroke-linejoin="round"/>`];
const contest: Panel = ["#7a3bd6", "Fight for a seat", `${car(88, 59, guy(-30, -17, "#37d0b2", -4, "grin", 0.95) + guy(-6, -20, "#a46bff", -34, "wide", 0.95))}${arm("M34 60q17 2 32-10", "#ffb02e")}${guy(24, 56, "#ffb02e", -22, "grit")}<path d="M104 14q-20-12-42 2m10-9-10 9 13 3" fill="none" stroke="#fff" stroke-width="4.500" stroke-linecap="round" stroke-linejoin="round"/>`];
const partners: Panel = ["#078276", "Clear the gates", `<path d="M6 57h22M15 66h19M7 75h14" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round"/>
  ${car(87, 59, guy(-34, -18, "#a46bff", -10, "grit") + guy(-6, -18, "#ffb02e", 10, "grin"))}
  <path d="M8 20l10 10-10 10m15-20 10 10-10 10" fill="none" stroke="#ffd34d" stroke-width="7" stroke-linejoin="round"/>
  <g ${LINE}><path d="M123 76V47h11v29z" fill="#173057"/><g transform="translate(128 49) rotate(-23)">
    <path d="M-5 0v-44H5V0z" fill="#ffd34d"/><path d="M-5-7l10-6m-10-6 10-6m-10-6 10-6"/></g><circle cx="128" cy="49" r="7" fill="#8affab"/></g>`];

const picture = ([back, words, art]: Panel) => `<div style="--back:${back}"><svg viewBox="0 0 140 92" aria-hidden="true">${art}</svg><b>${words}</b></div>`;
const strip = (duo: boolean) => `<div class="hs-three">${[load, alarm(duo), duo ? partners : contest].map(picture).join("")}</div>`;
const two = strip(true), many = strip(false);
/** The same instructions on the start card and in Help, for the crew you actually have. */
export const pictures = (duo: boolean): string => duo ? two : many;
export function three(duo: boolean): HTMLElement { const e = el("div"); e.innerHTML = pictures(duo); return e.firstElementChild as HTMLElement; }
