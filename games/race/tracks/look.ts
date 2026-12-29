// Draws all tracks from above and says what is good to know about them: node --import tsx games/race/tracks/look.ts [folder]
import { mkdirSync, writeFileSync } from "node:fs";
import { openBrowser } from "../../../scripts/browser.ts";
import { defaultContent } from "../library.ts";
import { lineOf } from "../line.ts";
import { heightAt, nearest, trackOf, type Path, type Track } from "../track.ts";
import { TRACKS, type TrackId } from "./index.ts";

const out = process.argv[2] ?? "test-results/tracks", R = defaultContent().drive.main;
mkdirSync(out, { recursive: true });

export function drawTrack(t: Track): string {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const p of t.paths) for (let i = 0; i < p.n; i++) { minX = Math.min(minX, p.x[i]); maxX = Math.max(maxX, p.x[i]); minY = Math.min(minY, p.y[i]); maxY = Math.max(maxY, p.y[i]); }
  const at = (p: Path, i: number, lat: number) => `${(p.x[i] - Math.sin(p.a[i]) * lat).toFixed(1)},${(p.y[i] + Math.cos(p.a[i]) * lat).toFixed(1)}`;
  const strip = (p: Path, a: (i: number) => number, b: (i: number) => number, fill: string) => { let s = ""; for (let i = 0; i < p.n - (p.closed ? 0 : 1); i++) { const j = (i + 1) % p.n; s += `<path d="M${at(p, i, a(i))}L${at(p, j, a(j))}L${at(p, j, b(j))}L${at(p, i, b(i))}z" fill="${p.hole[i] ? "none" : fill.startsWith("z") ? `hsl(${220 - p.z[i] * 6} 25% ${35 + p.z[i]}%)` : fill}"/>`; } return s; };
  let svg = "";
  for (const p of [...t.paths].reverse()) svg += strip(p, (i) => -p.half[i] - p.left[i], (i) => p.half[i] + p.right[i], p.closed ? "#c9a56a" : "#8d8f6a") + strip(p, (i) => -p.half[i], (i) => p.half[i], "z");
  const main = t.paths[0], line = lineOf(t, R);
  svg += `<polyline points="${Array.from(line.lat, (lat, i) => at(main, i, lat)).join(" ")}" fill="none" stroke="#6cf" stroke-width="1"/>`;
  for (const w of t.wings) for (let s = w.from; ; s += 8) { const i = nearest(main, s); svg += `<circle cx="${main.x[i]}" cy="${main.y[i]}" r="1.4" fill="#4f4"/>`; if ((((w.to - s) % t.length) + t.length) % t.length < 8) break; }
  for (const p of t.pads) svg += `<circle cx="${p.x}" cy="${p.y}" r="3" fill="#0ff"/>`;
  for (const b of t.boxes) svg += `<rect x="${b.x - 1}" y="${b.y - 1}" width="2" height="2" fill="#fd0"/>`;
  for (const z of t.surges) for (let s = -z.long / 2; s <= z.long / 2; s += 3) { const i = nearest(main, z.s + s), [x, y] = at(main, i, z.lat * main.half[i]).split(","); svg += `<circle cx="${x}" cy="${y}" r="1.6" fill="#f3f"/>`; }
  for (const j of t.jumps) { const p = t.paths[j.path], i = nearest(p, j.s); svg += `<circle cx="${p.x[i]}" cy="${p.y[i]}" r="4" fill="none" stroke="red"/>`; }
  t.def.corners.forEach(([x, y], i) => { svg += `<text x="${x}" y="${y}" font-size="16" fill="#fff" font-family="sans-serif">${i}</text>`; });
  svg += `<circle cx="${main.x[0]}" cy="${main.y[0]}" r="5" fill="#fff"/>`;
  const m = 40;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${minX - m} ${minY - m} ${maxX - minX + 2 * m} ${maxY - minY + 2 * m}" width="1100" style="background:#223">${svg}</svg>`;
}

const pages: string[] = [];
for (const id of Object.keys(TRACKS) as TrackId[]) {
  const t = trackOf(TRACKS[id]), p = t.paths[0], line = lineOf(t, R);
  let time = 0, slow = Infinity; for (let i = 0; i < p.n; i++) { time += p.step / line.fast[i]; slow = Math.min(slow, line.fast[i]); }
  console.log(`\n${id}: ${t.length.toFixed(0)} m, a perfect lap without drifting or boosting takes ${time.toFixed(1)} s, slowest ${slow.toFixed(0)} m/s`);
  t.def.corners.forEach((_, k) => { const s = t.where(k); let b = 0; for (let d = -20; d <= 20; d += 2) { const v = p.bend[nearest(p, s + d)]; if (Math.abs(v) > Math.abs(b)) b = v; } console.log(`  corner ${k} at ${s.toFixed(0)} m: ${b > 0 ? "right" : "left"}, radius ${Math.abs(1 / b).toFixed(0)} m, height ${heightAt(p, s, 0).toFixed(1)}`); });
  for (const c of t.cuts) { const i = t.cuts.indexOf(c) + 1, long = (((c.to - c.from) % t.length) + t.length) % t.length; console.log(`  ${c.name}: ${t.paths[i].length.toFixed(0)} m instead of ${long.toFixed(0)} m`); }
  // Roads next to each other that touch. With height between them that is a bridge.
  let bad = 0; for (let i = 0; i < p.n; i += 4) for (let j = i + 30; j < p.n; j += 4) { if (p.n - (j - i) < 30) continue; const d = Math.hypot(p.x[i] - p.x[j], p.y[i] - p.y[j]), need = Math.max(p.half[i] + p.left[i], p.half[i] + p.right[i]) + Math.max(p.half[j] + p.left[j], p.half[j] + p.right[j]); if (d < need && Math.abs(p.z[i] - p.z[j]) < 5.5) { if (!bad++) console.log(`  ! the road touches itself at ${(i * p.step).toFixed(0)} m and ${(j * p.step).toFixed(0)} m (heights ${p.z[i].toFixed(1)} and ${p.z[j].toFixed(1)})`); } }
  let steep = 0; for (let i = 0; i < p.n; i++) steep = Math.max(steep, p.hole[i] || p.hole[(i + 1) % p.n] ? 0 : Math.abs(p.z[(i + 1) % p.n] - p.z[i]) / p.step);
  console.log(`  steepest: ${(steep * 100).toFixed(0)}%`);
  pages.push(`<h2 style="color:#fff;font-family:sans-serif">${id}</h2>${drawTrack(t)}`);
}
writeFileSync(`${out}/tracks.html`, `<body style="background:#223;margin:10px">${pages.join("")}</body>`);
const browser = await openBrowser(["--mute-audio"]);
if (browser) { const page = await browser.newPage({ viewport: { width: 1130, height: 900 } }); await page.setContent(`<body style="background:#223;margin:10px">${pages.join("")}</body>`); const all = await page.locator("svg").all(); for (const [i, s] of all.entries()) await s.screenshot({ path: `${out}/${Object.keys(TRACKS)[i]}.png` }); await browser.close(); console.log(`\nPictures in ${out}/`); }
