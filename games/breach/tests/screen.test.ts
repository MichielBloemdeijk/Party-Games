import { spawn, type ChildProcess } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright-core";
import { afterAll, beforeAll, expect, test } from "vitest";

// With everything on the screen at the same time, nothing lies over anything else. In the Edge or Chrome of this PC.
const PORT = 6100 + (process.pid % 90), url = `http://localhost:${PORT}`, saves = mkdtempSync(join(tmpdir(), "breach-screen-"));
// Only a machine without a screen has to draw in software. That takes long.
const args = process.env.CI ? ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--mute-audio"] : ["--mute-audio", ...(process.platform === "darwin" ? ["--use-angle=metal"] : [])];
let browser = await chromium.launch({ channel: "msedge", args }).catch(() => null), server: ChildProcess;
browser ??= await chromium.launch({ channel: "chrome", args }).catch(() => null);
const there = test.skipIf(!browser);

beforeAll(async () => {
  if (!browser) return;
  server = spawn(process.execPath, ["--import", "tsx", "core/server/index.ts"], { env: { ...process.env, GAMES: "breach", GAME_PORT: String(PORT), NO_OPEN: "1", SAVE_DIR: saves }, stdio: "ignore" });
  while (!await fetch(`${url}/games`).then((r) => r.ok, () => false)) await new Promise((r) => setTimeout(r, 200));
}, 60_000);
afterAll(async () => {
  await browser?.close();
  if (server) { const gone = new Promise((r) => server.once("exit", r)); server.kill(); await gone; await new Promise((r) => setTimeout(r, 300)); }
  for (const dir of [saves, `node_modules/.vite/${PORT}`]) rmSync(dir, { recursive: true, force: true });
});

const BOXES = ["#small", "#chips", ".gh-menu", ".gh-board .gh-row", ".gh-board .gh-left", ".gh-feed .gh-news", ".gh-acts", ".gh-clock", ".gh-line", ".gh-calls .gh-call", ".crest:nth-child(1)", ".crest:nth-child(2)", ".crest:nth-child(3)", ".crest:nth-child(4)", "#touch .act.dash", "#touch .act.shoot", "#touch .act.bomb", "#touch .act.make", "#touch .stick.left", "#touch .stick.right", "#pointers .arrow:not(.feet) > u"];
/** Runs in the page: everything that lies over something else. */
const COVERS = `window.covers = (boxes) => {
  const seen = (e) => { for (let p = e; p; p = p.parentElement) if (Number(getComputedStyle(p).opacity) < 0.05) return false; return true; }, out = [];
  const all = boxes.flatMap((q) => [...document.querySelectorAll(q)].filter(seen).map((e) => [q, e.getBoundingClientRect()])).filter(([, r]) => r.width > 1);
  all.forEach(([p, r], n) => { for (const [q, s] of all.slice(n + 1)) if (Math.min(r.right, s.right) - Math.max(r.left, s.left) > 3 && Math.min(r.bottom, s.bottom) - Math.max(r.top, s.top) > 3) out.push(p + " covers " + q); });
  return out;
}`;
there.each([["a phone held upright", 390, 780, true, [2, 3, 4]], ["a phone held sideways", 780, 390, true, [4]], ["a computer", 1280, 720, false, [4]], ["a small computer window", 920, 510, false, [4]]] as const)("nothing covers anything else on %s", async (_, width, height, phone, clans) => {
  const context = await browser!.newContext({ viewport: { width, height }, hasTouch: phone, isMobile: phone }), page = await context.newPage();
  try {
    await page.goto(`${url}/breach?as=ann`); await page.locator("#menu .big").waitFor({ timeout: 60_000 }); await page.evaluate(COVERS);
    for (const teams of clans) {
      await page.evaluate((teams) => {
        const b = (window as any).breach; b.room.send("match", { lobby: true }); const set = (id: string, key: string, value: unknown) => b.room.send("content", { op: "set", group: "modes", id, key, value });
        set("clans", "teams", teams); set("clans", "prepare", 60); b.room.send("match", { mode: "clans", level: "honeycomb", botCount: 7 });
      }, teams);
      await page.getByRole("button", { name: "Start match" }).click({ timeout: 90_000 });
      if (phone) await page.touchscreen.tap(width / 2, height / 2);
      await page.waitForFunction(() => (window as any).breach?.state.phase === "playing", null, { timeout: 60_000 }); await page.evaluate(COVERS);
      const over = await page.evaluate(async (boxes) => {
        const covers = (window as any).covers as (boxes: string[]) => string[];
        const b = (window as any).breach, me = b.state.players.get(b.me), k = b.known(), full = setInterval(() => { me.bow = 2; me.bombs = 3; }, 4), wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
        await wait(1500); b.fx({ k: "vein", i: Math.floor(k.h * 0.8) * k.w + Math.floor(k.w * 0.9) }); await wait(700);
        const out = covers(boxes);
        clearInterval(full); return out;
      }, BOXES);
      expect(over, `with ${teams} clans`).toEqual([]);
      await page.evaluate(() => (window as any).breach.room.send("match", { lobby: true }));
      await page.waitForFunction(() => (window as any).breach.state.phase === "lobby", null, { timeout: 10_000 });
    }
  } finally { await context.close(); }
}, 240_000);

const SCREENS = [["a phone held upright", 390, 780, true], ["a phone held sideways", 780, 390, true], ["a computer", 1280, 720, false]] as const;
there.each(SCREENS.flatMap((s) => [8, 12].map((n) => [...s, n] as const)))("the arrow to their core stays free on %s (%i x %i, touch %s) with %i players", async (_, width, height, phone, people) => {
  const context = await browser!.newContext({ viewport: { width, height }, hasTouch: phone, isMobile: phone }), page = await context.newPage();
  try {
    await page.goto(`${url}/breach?as=ann`); await page.locator("#menu .big").waitFor({ timeout: 60_000 }); await page.evaluate(COVERS);
    await page.evaluate((bots) => {
      const b = (window as any).breach; b.room.send("match", { lobby: true }); const set = (key: string, value: unknown) => b.room.send("content", { op: "set", group: "modes", id: "clans", key, value });
      set("teams", 2); set("prepare", 10); set("fight", 200); b.room.send("match", { mode: "clans", level: "mountain", botCount: bots });
    }, people - 1);
    await page.getByRole("button", { name: "Start match" }).click({ timeout: 90_000 });
    if (phone) await page.touchscreen.tap(width / 2, height / 2);
    await page.waitForFunction(() => (window as any).breach?.view.since > 6, null, { timeout: 120_000 }); await page.evaluate(COVERS);
    const seen = await page.evaluate(async (boxes) => {
      const b = (window as any).breach, me = b.state.players.get(b.me), foe = [...b.state.players].find(([, p]: any) => p.team !== me.team)[0], out = new Set<string>(); let arrows = 0;
      const live = setInterval(() => { me.alive = true; me.hp = 120; }, 4);
      for (let i = 0; i < 6; i++) {
        // News about knockouts comes in all the time during a fight.
        b.fx({ k: "ko", id: foe, by: b.me, x: 1, y: 1 }); await new Promise((r) => setTimeout(r, 700));
        arrows += document.querySelectorAll("#pointers .arrow:not([hidden])").length; for (const line of (window as any).covers(boxes)) if (line.includes(".arrow")) out.add(line);
      }
      clearInterval(live); return { arrows, over: [...out] };
    }, BOXES);
    expect(seen.over).toEqual([]); expect(seen.arrows).toBeGreaterThan(0);
    await page.evaluate(() => (window as any).breach.room.send("match", { lobby: true })); await page.waitForTimeout(300);
  } finally { await context.close(); }
}, 240_000);
