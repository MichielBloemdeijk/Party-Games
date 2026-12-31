import { hint, padOn } from "../../../core/client/pad.ts";

// Three little moving pictures instead of a page of text: shoot, slide, and fill up your marker.
const INK = "#0b1030";
/** Somebody with a mask on, seen from the side. The feet are at (0, 0). */
const body = (c: string, more = "") => `<g stroke="${INK}" stroke-width="3" stroke-linejoin="round"><path class="legs" d="M-7 -16L-9 0h8l2-12 3 12h8L9-16z" fill="#26304f"/><rect x="-12" y="-40" width="24" height="27" rx="9" fill="${c}"/><rect x="-13" y="-66" width="27" height="27" rx="11" fill="${c}"/><path d="M1-58h13v12H3q-4-6-2-12z" fill="#8fe6ff"/>${more}</g>`;
const gun = `<g class="gun"><path d="M4-33h26v6H14l-2 8H6z" fill="#ffd23d"/><rect x="28" y="-32" width="9" height="4" fill="#26304f"/><ellipse cx="13" cy="-38" rx="8" ry="6" fill="#ff5fa2"/></g>`;
const ground = `<path d="M0 92h180v28H0z" fill="#d9c39a"/><path d="M0 92h180" stroke="${INK}" stroke-width="3"/>`;
const splat = (c: string) => `<path d="M0-11c4-4 6 1 9-3 3-2 6 2 3 5-3 3 3 5 5 7 2 3-3 6-6 3-3-1-1 6-4 8s-6-2-6-5-5 2-8 0-2-5 1-7-5-4-4-7 6-1 10-1z" fill="${c}" stroke="${INK}" stroke-width="2.500"/>`;
const frame = (name: string, inside: string, title: string, key: string) => `<figure class="${name}"><svg viewBox="0 0 180 120" aria-hidden="true"><rect width="180" height="120" fill="#86cdf2"/><path d="M0 70l26-22 24 14 32-26 38 28 26-16 34 22v24H0z" fill="#a9dcf4"/>${ground}${inside}</svg><figcaption><b>${title}</b><span>${key}</span></figcaption></figure>`;

/** `key` says how to do it: with a key, or with a thumb. */
export function howTo(touch: boolean, crouch: string, autoShoot: boolean): string {
  const k = (t: string) => `<kbd class="gh-key">${t}</kbd>`;
  return `<div class="howto">${[
    frame("shoot", `<g transform="translate(34 94)">${body("#ff5fa2", gun)}</g><circle class="ball" cx="74" cy="64" r="5" fill="#ff5fa2" stroke="${INK}" stroke-width="2.500"/><g transform="translate(144 94) scale(-1 1)"><g class="target">${body("#4bb8ff")}</g></g><g transform="translate(140 60)"><g class="mark">${splat("#ff5fa2")}</g></g>`, "Shoot", touch ? (autoShoot ? "Aim at a rival to fire" : "Hold Shoot to fire") : `Hold ${k(padOn() ? hint("Left click") : "Click")}`),
    frame("slide", `<g class="over"><circle cx="0" cy="40" r="5" fill="#ffd23d" stroke="${INK}" stroke-width="2.500"/><circle cx="26" cy="43" r="5" fill="#ffd23d" stroke="${INK}" stroke-width="2.500"/></g><g class="runner"><g class="lean">${body("#ff5fa2", gun)}</g><path class="dust" d="M-22-3h-16M-20-10h-22M-24-17h-12" stroke="#fff" stroke-width="4" stroke-linecap="round"/></g>`, "Slide under it", touch ? "Crouch while you run" : `Run and press ${k(crouch)}`),
    frame("fill", `<g transform="translate(92 74)"><ellipse rx="40" ry="28" fill="#26304f" stroke="${INK}" stroke-width="4"/><g clip-path="inset(0 round 40px)"><g class="level"><path d="M-36 6h72c-2 14-18 19-36 19S-34 20-36 6z" fill="#ff5fa2"/></g></g><path d="M-26-14q14-12 34-8" stroke="#fff" stroke-width="5" fill="none" stroke-linecap="round" opacity=".7"/><path d="M-30 24h60v12h-60z" fill="#ffd23d" stroke="${INK}" stroke-width="4"/></g><g class="tube"><rect x="-10" y="-34" width="20" height="40" rx="7" fill="#e8f4ff" stroke="${INK}" stroke-width="3.500"/><rect x="-10" y="-34" width="20" height="9" rx="4" fill="#ff5fa2" stroke="${INK}" stroke-width="3"/></g>${[0, 1, 2].map((i) => `<circle class="pour" style="animation-delay:${i * 0.14}s" cx="106" cy="30" r="5" fill="#ff5fa2" stroke="${INK}" stroke-width="2.500"/>`).join("")}`, "Fill up", touch ? "By itself when it is empty" : `Press ${k(hint("R"))}, or wait until it is empty`),
  ].join("")}</div>`;
}
