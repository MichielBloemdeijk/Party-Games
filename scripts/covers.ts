// npm run covers [game ...]: plays every game for a moment and makes the pictures of the main menu out of it.
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium, type Browser, type Page } from "playwright-core";
import { RECIPES } from "./covers/recipes.ts";

const want = process.argv.slice(2), ids = want.length ? want : Object.keys(RECIPES), raw = "test-results/covers", PORT = 6100 + (process.pid % 90), url = `http://localhost:${PORT}`, saves = mkdtempSync(join(tmpdir(), "party-covers-"));
for (const id of ids) if (!RECIPES[id]) throw new Error(`There is no recipe for ${id}. Known: ${Object.keys(RECIPES).join(", ")}`);
mkdirSync(raw, { recursive: true });
const args = ["--mute-audio", ...(process.platform === "darwin" ? ["--use-angle=metal"] : [])]; let browser: Browser | null = null;
for (const channel of ["chrome", "msedge"]) browser ??= await chromium.launch({ channel, args }).catch(() => null);
if (!browser) throw new Error("This needs Chrome or Edge");
const server = spawn(process.execPath, ["--import", "tsx", "core/server/index.ts"], { env: { ...process.env, GAME_PORT: String(PORT), NO_OPEN: "1", SAVE_DIR: saves }, stdio: "ignore" });
/** Presses something when it is there. */
const tap = async (page: Page, q: string) => { const b = page.locator(q).first(); if (await b.isVisible().catch(() => false)) { await b.click({ timeout: 4000 }).catch(() => {}); return true; } return false; };

try {
  for (let i = 0; ; i++) { if (await fetch(`${url}/games`).then((r) => r.ok, () => false)) break; if (i > 200) throw new Error("The server does not start"); await new Promise((r) => setTimeout(r, 300)); }
  const studio = await browser.newPage(); await studio.route("**/core/client/title.ts*", (r) => r.fulfill({ contentType: "text/javascript", body: "" })); await studio.goto(url);
  for (const id of ids) {
    const r = RECIPES[id], context = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1.5 }), page = await context.newPage();
    try {
      await page.goto(`${url}${r.page ?? `/${id}`}`); await page.locator("#menu .big").waitFor({ timeout: 240_000 }); await page.waitForTimeout(1500); await tap(page, "#help .close");
      if (r.mode || r.level || r.bots !== undefined) {
        await tap(page, "#menu .ticket"); for (const [box, name] of [["modes", r.mode], ["levels", r.level]]) if (name && !await tap(page, `#menu .${box} button:has-text("${name}")`)) console.warn(`${id}: there is no "${name}" any more`);
        for (let i = 0; r.bots !== undefined && i < 8; i++) { const now = Number(await page.locator("#menu .stepper b").textContent()); if (now === r.bots) break; await tap(page, `#menu .stepper button[aria-label="${now < r.bots ? "More" : "Fewer"} bots"]`); await page.waitForTimeout(150); }
        await tap(page, "#menu .back");
      }
      await page.locator("#menu .big").click(); await page.locator("#menu").waitFor({ state: "hidden", timeout: 30_000 });
      await page.addStyleTag({ content: "body > *:not(#game) { visibility: hidden !important; } body > *:not(#game) * { visibility: hidden !important; }" }); await page.waitForTimeout((r.wait ?? 10) * 1000);
      // The picture in which the most happens is also the largest file.
      let best: Buffer | null = null; for (let i = 0; i < 6; i++) { const shot = await page.screenshot({ type: "jpeg", quality: 92, timeout: 60_000 }); if (!best || shot.length > best.length) best = shot; await page.waitForTimeout(700); }
      writeFileSync(`${raw}/${id}.jpg`, best!);
      const { crop, cast, glow, dark, confetti, rays } = r;
      const make = async () => {
        await studio.goto(url);
        return await studio.evaluate(async ([shot, art, from]) => (await import(from as string)).compose(shot, art), [`data:image/jpeg;base64,${best!.toString("base64")}`, { crop, cast, glow, dark, confetti, rays }, "/scripts/covers/art.ts"] as const) as string;
      };
      // Vite may load the page again halfway, when it meets something new. Then the second time works.
      const data = await make().catch(make);
      writeFileSync(r.file, Buffer.from(data.split(",")[1], "base64")); console.log(`${r.file}`);
    } catch (e) { console.warn(`${id} has no new picture: ${String(e).slice(0, 300)}`); process.exitCode = 1; }
    await context.close();
  }
} finally { await browser.close(); server.kill(); await new Promise((r) => setTimeout(r, 600)); for (const dir of [saves, `node_modules/.vite/${PORT}`]) rmSync(dir, { recursive: true, force: true }); }
