import { spawn, type ChildProcess } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Client, type Room } from "@colyseus/sdk";
import { afterAll, beforeAll, expect, test } from "vitest";
import { openBrowser } from "../../../scripts/browser.ts";

// With everything on the screen at the same time, nothing lies over anything else. In the Edge or Chrome of this PC.
const PORT = 6100 + (process.pid % 90), url = `http://localhost:${PORT}`, saves = mkdtempSync(join(tmpdir(), "breach-screen-"));
// Only a machine without a screen has to draw in software. That takes long.
const args = process.env.CI ? ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--mute-audio"] : ["--mute-audio", ...(process.platform === "darwin" ? ["--use-angle=metal"] : [])];
const browser = await openBrowser(args); let server: ChildProcess;
const there = test.skipIf(!browser);

beforeAll(async () => {
  if (!browser) return;
  // These people are new here, and a match should not wait for them to practise.
  writeFileSync(join(saves, "practice.json"), '{"when":"never"}');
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
  const guests: Room[] = [];
  try {
    await page.goto(`${url}/breach?as=ann`); await page.locator("#menu .big").waitFor({ timeout: 60_000 }); await page.evaluate(COVERS);
    await page.evaluate((bots) => {
      const b = (window as any).breach; b.room.send("match", { lobby: true }); const set = (key: string, value: unknown) => b.room.send("content", { op: "set", group: "modes", id: "clans", key, value });
      set("teams", 2); set("prepare", 10); set("fight", 200); b.room.send("match", { mode: "clans", level: "mountain", botCount: bots });
    }, people - 1);
    // A room allows eight bots. Give the other seats real connections so the twelve-person case exercises twelve rows.
    for (let n = 9; n < people; n++) {
      const room = await new Client(`ws://localhost:${PORT}/play/breach`).join("breach", { name: `Guest ${n}`, uid: `guest${n}` });
      guests.push(room);
      room.onMessage("*", () => {});
      room.send("profile", { ready: true });
    }
    await page.getByRole("button", { name: "Start match" }).click({ timeout: 90_000 });
    if (phone) await page.touchscreen.tap(width / 2, height / 2);
    await page.waitForFunction(() => (window as any).breach?.view.since > 6, null, { timeout: 120_000 }); await page.evaluate(COVERS);
    expect(await page.evaluate(() => [...(window as any).breach.state.players.values()].filter((p) => p.inGame).length)).toBe(people);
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
  } finally {
    await Promise.all(guests.map((room) => room.leave()));
    await context.close();
  }
}, 240_000);

there("hold a forge slice to preview, slide to the middle to cancel, release on the slice to buy", async () => {
  const context = await browser!.newContext({ viewport: { width: 390, height: 780 }, hasTouch: true, isMobile: true });
  const page = await context.newPage();
  try {
    await page.goto(`${url}/breach?as=ann`);
    await page.locator("#menu .big").waitFor({ timeout: 60_000 });
    await page.evaluate(() => {
      const room = (window as any).breach.room;
      room.send("match", { lobby: true });
      room.send("match", { mode: "quick", botCount: 3 });
      room.send("content", { op: "set", group: "goods", id: "bow1", key: "wood", value: 0 });
      room.send("content", { op: "set", group: "world", id: "main", key: "forgeReach", value: 8 });
    });
    await page.getByRole("button", { name: "Start match" }).tap();
    await page.waitForFunction(() => (window as any).breach.state.phase === "playing");
    // A gear offer must never paint an opaque panel across the cave.
    await page.locator("#gh.gear-offer").waitFor();
    expect(await page.locator("#gh").evaluate((e) => getComputedStyle(e).backgroundColor)).toBe("rgba(0, 0, 0, 0)");
    const make = page.locator("#touch .act.make");
    await make.waitFor();
    const hammer = (await make.boundingBox())!;
    await page.touchscreen.tap(hammer.x + hammer.width / 2, hammer.y + hammer.height / 2);
    const bow = page.locator(".slice .icon").nth(2);
    await bow.waitFor();
    const slice = (await bow.boundingBox())!, hub = (await page.locator(".hub").boundingBox())!;
    const touch = await context.newCDPSession(page);
    const hold = () => touch.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: slice.x + slice.width / 2, y: slice.y + slice.height / 2 }] });
    await hold();
    await page.locator(".hub b", { hasText: "Short bow" }).waitFor({ timeout: 5000 });
    await touch.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: hub.x + hub.width / 2, y: hub.y + hub.height / 2 }] });
    await touch.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await page.waitForTimeout(300);
    expect(await page.evaluate(() => { const b = (window as any).breach; return b.state.players.get(b.me).bow; })).toBe(0);
    await page.touchscreen.tap(slice.x + slice.width / 2, slice.y + slice.height / 2);
    await page.waitForFunction(() => { const b = (window as any).breach; return b.state.players.get(b.me).bow === 1; });
    await page.evaluate(() => (window as any).breach.room.send("match", { lobby: true }));
  } finally { await context.close(); }
}, 120_000);

there("cleaning up a hall leaves the material that everything shares", async () => {
  const context = await browser!.newContext({ viewport: { width: 800, height: 450 } }), page = await context.newPage();
  try {
    await page.goto(`${url}/breach?as=ann`);
    await page.locator("#menu .big").waitFor({ timeout: 60_000 });
    await page.evaluate(() => { const room = (window as any).breach.room; room.send("match", { lobby: true }); room.send("match", { mode: "clans", botCount: 1 }); });
    await page.getByRole("button", { name: "Start match" }).click();
    await page.waitForFunction(() => (window as any).breach.state.phase === "playing", null, { timeout: 60_000 });
    const [had, gone] = await page.evaluate(() => {
      const { view, state } = (window as any).breach, all = new Set<any>(); let gone = 0;
      view.celebrate(1, state);
      view.feast.obj.traverse((o: any) => { if (o.material?.userData.patches?.includes("stuff")) all.add(o.material); });
      for (const m of all) m.addEventListener("dispose", () => gone++);
      view.celebrate(0, state);
      return [all.size, gone];
    });
    expect(had).toBeGreaterThan(0); expect(gone).toBe(0);
    await page.evaluate(() => (window as any).breach.room.send("match", { lobby: true }));
  } finally { await context.close(); }
}, 120_000);
