import type { Style } from "./look.ts";

/**
 * The mouse pointer as a crosshair in the player's colour, with a dark edge and a white dot so that it stands out on any floor.
 * It is a real mouse pointer, so it never lags behind the hand, not even when the game itself runs slowly.
 */
let current = "";
export function setCrosshair(color: string, style: Style): void {
  if (current === color + style) return;
  current = color + style;
  const ticks = (w: number, from: number, to: number) => [[16 - w / 2, from, w, to - from], [16 - w / 2, 32 - to, w, to - from], [from, 16 - w / 2, to - from, w], [32 - to, 16 - w / 2, to - from, w]]
    .map(([x, y, a, b]) => `<rect x="${x}" y="${y}" width="${a}" height="${b}"${style === "modern" ? ` rx="1.5"` : ""}/>`).join("");
  const art = style === "retro"
    ? `<g shape-rendering="crispEdges"><g fill="#1b182e">${ticks(8, 0, 12)}<rect x="12" y="12" width="8" height="8"/></g><g fill="${color}">${ticks(4, 2, 10)}</g><rect x="14" y="14" width="4" height="4" fill="#fff"/></g>`
    : `<circle cx="16" cy="16" r="9" fill="none" stroke="#0b0e1a" stroke-width="5.5"/><g fill="#0b0e1a">${ticks(6, 0, 11)}</g><circle cx="16" cy="16" r="9" fill="none" stroke="${color}" stroke-width="2.5"/><g fill="${color}">${ticks(3, 1.5, 9.5)}</g><circle cx="16" cy="16" r="2.6" fill="#fff" stroke="#0b0e1a" stroke-width="1.3"/>`;
  // Browsers drop pointers larger than 32 pixels near the edge of the window.
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32">${art}</svg>`;
  document.documentElement.style.setProperty("--crosshair", `url("data:image/svg+xml,${encodeURIComponent(svg)}") 16 16, crosshair`);
}
