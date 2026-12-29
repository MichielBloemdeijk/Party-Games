// npm run covers [game ...] [-- --only=covers|stills|flight]
// Plays every game for a moment and makes all pictures of the menus out of it: the front of the box (games/<id>/cover.jpg), a still of every
// round and every place (games/<id>/rounds/<mode>.jpg and places/<level>.jpg), and what flies past while a page loads (core/client/flight/).
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Room } from "@colyseus/sdk";
import type { Page } from "playwright-core";
import { RECIPES, STILLS } from "./covers/recipes.ts";
import { openBrowser } from "./browser.ts";

const words = process.argv.slice(2), only = words.find((w) => w.startsWith("--only="))?.slice(7) ?? "", want = words.filter((w) => !w.startsWith("--")), ids = want.length ? want : Object.keys(RECIPES), raw = "test-results/covers", PORT = 6100 + (process.pid % 90), url = `http://localhost:${PORT}`, saves = mkdtempSync(join(tmpdir(), "party-covers-"));
for (const id of ids) if (!RECIPES[id]) throw new Error(`There is no recipe for ${id}. Known: ${Object.keys(RECIPES).join(", ")}`);
mkdirSync(raw, { recursive: true });
const args = ["--mute-audio", ...(process.platform === "darwin" ? ["--use-angle=metal"] : [])];
const browser = await openBrowser(args, ["chrome", "msedge"]);
if (!browser) throw new Error("This needs Chrome or Edge");
// These pictures are of the matches themselves.
writeFileSync(join(saves, "practice.json"), '{"when":"never"}');
const server = spawn(process.execPath, ["--import", "tsx", "core/server/index.ts"], { env: { ...process.env, GAME_PORT: String(PORT), NO_OPEN: "1", SAVE_DIR: saves }, stdio: "ignore" });
for (const signal of ["SIGINT", "SIGTERM"] as const) process.once(signal, () => { server.kill(); process.exit(1); });
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** The picture in which the most happens is also the largest file. */
async function busiest(page: Page, shots: number, every: number): Promise<Buffer> { let best: Buffer | null = null; for (let i = 0; i < shots; i++) { const shot = await page.screenshot({ type: "jpeg", quality: 92, timeout: 60_000 }); if (!best || shot.length > best.length) best = shot; await page.waitForTimeout(every); } return best as Buffer; }
const HIDE = "body > *:not(#game), body > *:not(#game) * { visibility: hidden !important; }";

/** Send settings from the player on the page, who already hosts this private game. */
async function orders(page: Page, id: string) {
  type State = { content: string; level: string; phase: string };
  const boss = await page.evaluateHandle((name) =>
    (window as unknown as Record<string, { room: Room<State> }>)[name].room, id.split("-")[0]);
  const { content, level } = await boss.evaluate(({ state }) => ({ content: state.content, level: state.level }));
  type Choices = Record<string, { name?: string }>;
  return {
    content: JSON.parse(content) as { modes: Choices; levels: Choices }, level,
    match: (settings: object) => boss.evaluate((room, m) => { room.send("match", m); }, settings),
    playing: () => boss.evaluate((room) => room.state.phase === "playing"),
  };
}
let studio: Page;
/** A small picture of the part in which the most happens, or nothing when all of it is black. */
const still = (shot: Buffer, size = 0.72) => studio.evaluate(async ([src, SIZE]) => {
  const i = new Image(); i.src = src; await i.decode();
  const w = 96, h = 60, eye = Object.assign(document.createElement("canvas"), { width: w, height: h }).getContext("2d")!; eye.drawImage(i, 0, 0, w, h); const px = eye.getImageData(0, 0, w, h).data;
  let light = 0; for (let k = 0; k < px.length; k++) if (k % 4 < 3) light += px[k]; if (light / (w * h * 3) < 5) return "";
  // How much every small square differs from the ones next to it. People, fire and colours do, an empty floor and the sky do not.
  let best = -1, at = [0, 0]; for (let y = 0; y <= h * (1 - SIZE); y += 2) for (let x = 0; x <= w * (1 - SIZE); x += 2) {
    let sum = 0; for (let v = y + 1; v < y + h * SIZE - 1; v++) for (let u = x + 1; u < x + w * SIZE - 1; u++) { const k = (v * w + u) * 4; sum += Math.min(60, Math.abs(px[k] - px[k + 4]) + Math.abs(px[k + 1] - px[k + 5]) + Math.abs(px[k + 2] - px[k + 6]) + Math.abs(px[k] - px[k + w * 4]) + Math.abs(px[k + 2] - px[k + w * 4 + 2])); }
    if (sum > best) { best = sum; at = [x / w, y / h]; } }
  const c = Object.assign(document.createElement("canvas"), { width: 512, height: 320 }), g = c.getContext("2d")!; g.filter = "saturate(1.15) contrast(1.05) brightness(1.06)"; g.imageSmoothingQuality = "high"; g.drawImage(i, i.width * at[0], i.height * at[1], i.width * SIZE, i.height * SIZE, 0, 0, 512, 320); return c.toDataURL("image/jpeg", 0.78);
}, [`data:image/jpeg;base64,${shot.toString("base64")}`, size] as const);
/** Slanted strips of a few stills next to each other, for a place that is a bit of everything. */
const strips = async (list: Buffer[]): Promise<Buffer> => Buffer.from((await studio.evaluate(async (all) => {
  const W = 512, H = 320, lean = 46, c = Object.assign(document.createElement("canvas"), { width: W, height: H }), g = c.getContext("2d")!, wide = (W + lean) / all.length;
  for (const [n, src] of all.entries()) {
    const i = new Image(); i.src = src; await i.decode(); const x = n * wide - lean, shape = new Path2D(`M${x + lean} 0H${x + lean + wide}L${x + wide} ${H}H${x}z`);
    g.save(); g.clip(shape); g.drawImage(i, x + (wide + lean) / 2 - W / 2, 0, W, H); g.restore(); if (n) { g.strokeStyle = "#fff"; g.lineWidth = 6; g.beginPath(); g.moveTo(x + lean, -4); g.lineTo(x, H + 4); g.stroke(); }
  }
  return c.toDataURL("image/jpeg", 0.88);
}, list.map((b) => `data:image/jpeg;base64,${b.toString("base64")}`))).split(",")[1], "base64");
/** Every round and every place of a game, each a few seconds after the start, seen by somebody who plays. Every match shows a round and a place at the same time. */
async function stills(id: string): Promise<void> {
  if (id.includes("-") || STILLS[id] === false) return; const how = STILLS[id] || {}, context = await browser!.newContext({ viewport: { width: 960, height: 600 }, deviceScaleFactor: 1 }), page = await context.newPage();
  await page.goto(`${url}/${id}`); await page.locator("#menu .big").waitFor({ timeout: 240_000 });
  const { match, playing, content, level: first } = await orders(page, id), modes = Object.keys(content.modes), levels = Object.keys(content.levels), done = new Map<string, Buffer>();
  const jobs = Array.from({ length: Math.max(modes.length, levels.length > 1 ? levels.length : 0) }, (_, i) => ({ mode: modes[i % modes.length], level: levels[i % levels.length] ?? first }));
  if (how.stage) {
    await match({ mode: modes[0], level: first, botCount: how.bots ?? 6 }); await wait(500); await match({ start: true }); for (let i = 0; i < 150 && !(await playing()); i++) await wait(100);
    await page.addStyleTag({ content: HIDE });
    for (const name of [...modes.map((m) => `rounds/${m}`), ...levels.map((l) => `places/${l}`)]) {
      const scene = await page.evaluate(async ([file, n]) => (await import(file)).stage(n) as boolean | string[], [how.stage, name] as const);
      if (!scene) { console.warn(`${id}: there is no scene of ${name}`); continue; }
      if (Array.isArray(scene)) { done.set(name, await strips(scene.flatMap((s) => done.get(s) ?? []))); continue; }
      await wait(1000 + (how.wait ?? 1) * 1000); done.set(name, Buffer.from((await still(await page.screenshot({ type: "jpeg", quality: 95 }), 1)).split(",")[1], "base64"));
    }
  } else for (const j of jobs) {
    await match({ lobby: true }); await wait(700); await match({ mode: j.mode, level: j.level, botCount: how.bots ?? 6 }); await wait(500); await match({ start: true });
    for (let i = 0; i < 150 && !(await playing()); i++) await wait(100); await wait((how.after?.[j.mode] ?? how.wait ?? 7) * 1000);
    await page.addStyleTag({ content: HIDE }); let small = "";
    for (let i = 0; i < 6 && !small; i++) { small = await still(await busiest(page, 4, 600)); if (!small) await wait(2500); }
    if (!small) { console.warn(`${id}: ${j.mode} on ${j.level} stays black`); continue; }
    for (const [kind, name] of [["rounds", j.mode], ["places", j.level]]) { if (!name || done.has(`${kind}/${name}`) || (kind === "places" && levels.length < 2) || (kind === "rounds" && modes.length < 2)) continue; done.set(`${kind}/${name}`, Buffer.from(small.split(",")[1], "base64")); }
  }
  // All at once at the end: a new file makes Vite load the page again.
  for (const [file, data] of done) { mkdirSync(join("games", id, file, ".."), { recursive: true }); writeFileSync(`games/${id}/${file}.jpg`, data); }
  console.log(`games/${id}: ${done.size} stills`); await context.close();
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
        const { match, content } = await orders(page, id), named = (all: Record<string, { name?: string }>, name?: string) => { const at = name && Object.keys(all).find((k) => all[k].name === name); if (name && !at) console.warn(`${id}: there is no "${name}" any more`); return at || undefined; };
        await match({ mode: named(content.modes, r.mode), level: named(content.levels, r.level), botCount: r.bots }); await wait(700);
      }
      await page.locator("#menu .big").click(); await page.locator("#menu").waitFor({ state: "hidden", timeout: 30_000 });
      await page.addStyleTag({ content: HIDE }); await page.waitForTimeout((r.wait ?? 10) * 1000);
      const how = STILLS[id]; if (how && how.stage && await page.evaluate(async (file) => (await import(file)).stage("cover") as boolean, how.stage)) await wait(2000);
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
