// npm run covers [game ...] [-- --only=covers|stills|flight]
// Plays every game for a moment and makes all pictures of the menus out of it: the front of the box (games/<id>/cover.jpg), a still of every
// round and every place (games/<id>/rounds/<mode>.jpg and places/<level>.jpg), and what flies past while a page loads (core/client/flight/).
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Client, type Room } from "@colyseus/sdk";
import { chromium, type Browser, type Page } from "playwright-core";
import { RECIPES, STILLS } from "./covers/recipes.ts";

const words = process.argv.slice(2), only = words.find((w) => w.startsWith("--only="))?.slice(7) ?? "", want = words.filter((w) => !w.startsWith("--")), ids = want.length ? want : Object.keys(RECIPES), raw = "test-results/covers", PORT = 6100 + (process.pid % 90), url = `http://localhost:${PORT}`, saves = mkdtempSync(join(tmpdir(), "party-covers-"));
for (const id of ids) if (!RECIPES[id]) throw new Error(`There is no recipe for ${id}. Known: ${Object.keys(RECIPES).join(", ")}`);
mkdirSync(raw, { recursive: true });
const args = ["--mute-audio", ...(process.platform === "darwin" ? ["--use-angle=metal"] : [])]; let browser: Browser | null = null;
for (const channel of ["chrome", "msedge"]) browser ??= await chromium.launch({ channel, args }).catch(() => null);
if (!browser) throw new Error("This needs Chrome or Edge");
const server = spawn(process.execPath, ["--import", "tsx", "core/server/index.ts"], { env: { ...process.env, GAME_PORT: String(PORT), NO_OPEN: "1", SAVE_DIR: saves }, stdio: "ignore" });
for (const signal of ["SIGINT", "SIGTERM"] as const) process.once(signal, () => { server.kill(); process.exit(1); });
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** The picture in which the most happens is also the largest file. */
async function busiest(page: Page, shots: number, every: number): Promise<Buffer> { let best: Buffer | null = null; for (let i = 0; i < shots; i++) { const shot = await page.screenshot({ type: "jpeg", quality: 92, timeout: 60_000 }); if (!best || shot.length > best.length) best = shot; await page.waitForTimeout(every); } return best as Buffer; }
const HIDE = "body > *:not(#game), body > *:not(#game) * { visibility: hidden !important; }";

/** Somebody who only watches gives the orders, so that nobody else stands in the picture. */
async function orders(page: Page, id: string): Promise<{ boss: Room<any>; content: { modes: Record<string, { name?: string }>; levels: Record<string, { name?: string }> } }> {
  // The page is the host, and lets friends change things too.
  const press = (q: string) => page.evaluate((at) => document.querySelector<HTMLElement>(at)?.click(), q);
  await press("#menu .cog"); await wait(400); await press("#menu .switch:not(.on)"); await press("#menu .back"); await wait(400);
  const boss = (await new Client(`${url.replace("http", "ws")}/play/${id}`).join(id, { watch: true })) as Room<any>; boss.onMessage("*", () => {}); boss.reconnection.enabled = false;
  for (let i = 0; !(boss.state?.content?.length > 5) && i < 100; i++) await wait(100);
  return { boss, content: JSON.parse(boss.state.content) };
}
let studio: Page;
/** A small picture of the part in which the most happens, or nothing when all of it is black. */
const still = (shot: Buffer) => studio.evaluate(async (src: string) => {
  const i = new Image(); i.src = src; await i.decode();
  const w = 96, h = 60, eye = Object.assign(document.createElement("canvas"), { width: w, height: h }).getContext("2d")!; eye.drawImage(i, 0, 0, w, h); const px = eye.getImageData(0, 0, w, h).data, SIZE = 0.72;
  let light = 0; for (let k = 0; k < px.length; k++) if (k % 4 < 3) light += px[k]; if (light / (w * h * 3) < 5) return "";
  // How much every small square differs from the ones next to it. People, fire and colours do, an empty floor and the sky do not.
  let best = -1, at = [0, 0]; for (let y = 0; y <= h * (1 - SIZE); y += 2) for (let x = 0; x <= w * (1 - SIZE); x += 2) {
    let sum = 0; for (let v = y + 1; v < y + h * SIZE - 1; v++) for (let u = x + 1; u < x + w * SIZE - 1; u++) { const k = (v * w + u) * 4; sum += Math.min(60, Math.abs(px[k] - px[k + 4]) + Math.abs(px[k + 1] - px[k + 5]) + Math.abs(px[k + 2] - px[k + 6]) + Math.abs(px[k] - px[k + w * 4]) + Math.abs(px[k + 2] - px[k + w * 4 + 2])); }
    if (sum > best) { best = sum; at = [x / w, y / h]; } }
  const c = Object.assign(document.createElement("canvas"), { width: 512, height: 320 }), g = c.getContext("2d")!; g.filter = "saturate(1.15) contrast(1.05) brightness(1.06)"; g.imageSmoothingQuality = "high"; g.drawImage(i, i.width * at[0], i.height * at[1], i.width * SIZE, i.height * SIZE, 0, 0, 512, 320); return c.toDataURL("image/jpeg", 0.78);
}, `data:image/jpeg;base64,${shot.toString("base64")}`);
/** Every round and every place of a game, each a few seconds after the start, seen by somebody who plays. Every match shows a round and a place at the same time. */
async function stills(id: string): Promise<void> {
  if (id.includes("-") || STILLS[id] === false) return; const how = STILLS[id] || {}, context = await browser!.newContext({ viewport: { width: 960, height: 600 }, deviceScaleFactor: 1 }), page = await context.newPage();
  await page.goto(`${url}/${id}`); await page.locator("#menu .big").waitFor({ timeout: 240_000 });
  const { boss, content } = await orders(page, id), modes = Object.keys(content.modes), levels = Object.keys(content.levels), first = String(boss.state.level), done = new Map<string, Buffer>();
  const jobs = Array.from({ length: Math.max(modes.length, levels.length > 1 ? levels.length : 0) }, (_, i) => ({ mode: modes[i % modes.length], level: levels[i % levels.length] ?? first }));
  for (const j of jobs) {
    boss.send("match", { lobby: true }); await wait(700); boss.send("match", { mode: j.mode, level: j.level, botCount: how.bots ?? 6 }); await wait(500); boss.send("match", { start: true });
    for (let i = 0; boss.state.phase !== "playing" && i < 150; i++) await wait(100); await wait((how.after?.[j.mode] ?? how.wait ?? 7) * 1000);
    await page.addStyleTag({ content: HIDE }); let small = "";
    for (let i = 0; i < 6 && !small; i++) { small = await still(await busiest(page, 4, 600)); if (!small) await wait(2500); }
    if (!small) { console.warn(`${id}: ${j.mode} on ${j.level} stays black`); continue; }
    for (const [kind, name] of [["rounds", j.mode], ["places", j.level]]) { if (!name || done.has(`${kind}/${name}`) || (kind === "places" && levels.length < 2) || (kind === "rounds" && modes.length < 2)) continue; done.set(`${kind}/${name}`, Buffer.from(small.split(",")[1], "base64")); }
  }
  // All at once at the end: a new file makes Vite load the page again.
  for (const [file, data] of done) { mkdirSync(join("games", id, file, ".."), { recursive: true }); writeFileSync(`games/${id}/${file}.jpg`, data); }
  console.log(`games/${id}: ${done.size} stills`); await boss.leave().catch(() => {}); await context.close();
}

try {
  for (let i = 0; ; i++) { if (await fetch(`${url}/games`).then((r) => r.ok, () => false)) break; if (i > 200) throw new Error("The server does not start"); await wait(300); }
  studio = await browser.newPage(); await studio.route("**/core/client/title.ts*", (r) => r.fulfill({ contentType: "text/javascript", body: "" })); await studio.goto(url);
  if (!want.length || only === "flight") if (!only || only === "flight") {
    const art = () => studio.goto(url).then(() => studio.evaluate(async (from) => (await import(from as string)).flightArt(), "/scripts/covers/flight.ts")) as Promise<Record<string, string>>;
    for (const [name, data] of Object.entries(await art().catch(art))) writeFileSync(`core/client/flight/${name}.webp`, Buffer.from(data.split(",")[1], "base64")); console.log("core/client/flight");
  }
  for (const id of ids.filter(() => !only || only === "stills")) await stills(id).catch((e) => { console.warn(`${id} has no new stills: ${String(e).slice(0, 300)}`); process.exitCode = 1; });
  for (const id of ids.filter(() => !only || only === "covers")) {
    const r = RECIPES[id], context = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1.5 }), page = await context.newPage();
    try {
      await page.goto(`${url}${r.page ?? `/${id}`}`); await page.locator("#menu .big").waitFor({ timeout: 240_000 }); await page.waitForTimeout(1500);
      if (r.mode || r.level || r.bots !== undefined) {
        const { boss, content } = await orders(page, id), named = (all: Record<string, { name?: string }>, name?: string) => { const at = name && Object.keys(all).find((k) => all[k].name === name); if (name && !at) console.warn(`${id}: there is no "${name}" any more`); return at || undefined; };
        boss.send("match", { mode: named(content.modes, r.mode), level: named(content.levels, r.level), botCount: r.bots }); await wait(700); await boss.leave();
      }
      await page.locator("#menu .big").click(); await page.locator("#menu").waitFor({ state: "hidden", timeout: 30_000 });
      await page.addStyleTag({ content: HIDE }); await page.waitForTimeout((r.wait ?? 10) * 1000);
      const best = await busiest(page, 6, 700);
      writeFileSync(`${raw}/${id}.jpg`, best);
      const { crop, cast, glow, dark, confetti, rays } = r;
      const make = async () => {
        await studio.goto(url);
        return await studio.evaluate(async ([shot, art, from]) => (await import(from as string)).compose(shot, art), [`data:image/jpeg;base64,${best.toString("base64")}`, { crop, cast, glow, dark, confetti, rays }, "/scripts/covers/art.ts"] as const) as string;
      };
      // Vite may load the page again halfway, when it meets something new. Then the second time works.
      const data = await make().catch(make);
      writeFileSync(r.file, Buffer.from(data.split(",")[1], "base64")); console.log(`${r.file}`);
    } catch (e) { console.warn(`${id} has no new picture: ${String(e).slice(0, 300)}`); process.exitCode = 1; }
    await context.close();
  }
} finally { await browser.close(); server.kill(); await new Promise((r) => setTimeout(r, 600)); for (const dir of [saves, `node_modules/.vite/${PORT}`]) rmSync(dir, { recursive: true, force: true }); }
