import type { Page } from "playwright-core";
import { afterAll, beforeAll, test } from "vitest";
import { A, B, drawn, hold, PLUS, press, pretendPad } from "../scripts/pretend-pad.ts";
import { openSite, testBrowser, visit } from "../scripts/site.ts";

// The ship with a controller: building and visiting without a mouse, and the two races.
const browser = await testBrowser("low");
let site: Awaited<ReturnType<typeof openSite>>;
beforeAll(async () => { if (browser) site = await openSite(["ship"], { practice: false }); }, 60_000);
afterAll(async () => { await browser?.close(); await site?.close(); });

const X = 3, L = 4, R = 5, ZL = 6, ZR = 7, UP = 12, RIGHT = 15;
const lean = (page: Page, ...axes: number[]) => page.evaluate((a) => { window.pad.axes = a; }, axes);
/** Leans on a stick for a moment. */
const push = async (page: Page, ms: number, ...axes: number[]) => { await lean(page, ...axes); await page.waitForTimeout(ms); await lean(page, 0, 0, 0, 0); await drawn(page); };
const now = (page: Page) => page.evaluate(() => { const s = (window as any).ship, p = s.state.players.get(s.me), ship = s.state.ships.get(s.me); return { x: p.x, y: p.y, on: p.on, ship: p.ship === s.me, yaw: s.look.yaw, pitch: s.look.pitch, mode: s.tools.mode as string, page: s.tools.pop.page as string, stickers: ship?.stickers.size as number, pieces: ship?.pieces.size as number, rooms: ship?.rooms.size as number }; });
const chosen = (page: Page) => page.evaluate(() => { const e = document.activeElement as HTMLElement; return e === document.body ? "" : (e.ariaLabel || e.innerText).trim(); });
const shot = (page: Page, name: string) => page.screenshot({ path: `test-results/ship-pad-${name}.png` });
/** Goes through the buttons until this one is chosen, and presses it. The way there is tested once with the stick, in the round menu. */
const choose = async (page: Page, css: string) => { await page.locator(css).first().focus(); await drawn(page); await press(page, A); };

async function board(size: { width: number; height: number }, as: string) {
  const device = await browser!.newContext({ viewport: size });
  await device.addInitScript(pretendPad);
  await device.addInitScript((key) => localStorage.setItem(key, "seen"), `${as}:ship-help`);
  const { page, errors } = await visit(device, `${site.url}/ship?as=${as}`);
  return { device, page, errors };
}

test.skipIf(!browser)("somebody walks, sticks, builds and visits with a controller", { timeout: 240_000 }, async ({ expect, onTestFinished }) => {
  const { device, page, errors } = await board({ width: 1280, height: 720 }, "padder");
  onTestFinished(() => device.close());
  await page.getByRole("button", { name: "Start match" }).or(page.locator("#menu .big")).first().focus();
  await press(page, B); await press(page, A);
  await page.locator("#menu").waitFor({ state: "hidden", timeout: 20_000 });
  await page.waitForTimeout(2500);
  // Walk and look, without a mouse that is caught.
  const a = await now(page); await push(page, 900, 0, -1, 0, 0); let b = await now(page);
  if (Math.hypot(a.x - b.x, a.y - b.y) < 0.4) { await push(page, 900, 0, 1, 0, 0); b = await now(page); }
  expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(0.4);
  await push(page, 500, 0, 0, 1, 0); const c = await now(page); expect(Math.abs(c.yaw - b.yaw)).toBeGreaterThan(0.3);
  await push(page, 300, 0, 0, 0, 1); expect((await now(page)).pitch).toBeLessThan(c.pitch - 0.1);
  await push(page, 300, 0, 0, 0, -1);
  expect(await page.evaluate(() => !!document.pointerLockElement || document.body.classList.contains("touch"))).toBe(false);
  await shot(page, "walk");

  // The round menu, with the stick: something is chosen at once, and it moves.
  await press(page, X);
  await expect.poll(() => chosen(page)).toBe("Stickers");
  await push(page, 120, 1, 0, 0, 0); expect(await chosen(page)).not.toBe("Stickers");
  await shot(page, "menu");
  await choose(page, "#popit .it");
  await expect.poll(async () => (await now(page)).page).toBe("stickers");
  await expect.poll(() => chosen(page)).not.toBe("");
  await page.waitForTimeout(500); await shot(page, "stickers");
  await press(page, R); await press(page, A);
  await expect.poll(async () => (await now(page)).page).toBe("");
  const before = await now(page);
  await press(page, RIGHT); await press(page, UP); await page.waitForTimeout(600); await shot(page, "stick");
  await press(page, ZR);
  await expect.poll(async () => (await now(page)).stickers).toBe(before.stickers + 1);
  await press(page, R);
  await expect.poll(async () => (await now(page)).stickers).toBe(before.stickers);
  await press(page, B); await press(page, B); await expect.poll(async () => (await now(page)).mode).toBe("");

  // A new thing: down, up in the hand, down again somewhere else, and away.
  await press(page, X); await choose(page, '#popit .it[aria-label="Decorate"]');
  await expect.poll(async () => (await now(page)).page).toBe("deco");
  await press(page, A); await expect.poll(async () => (await now(page)).page).toBe("");
  await push(page, 400, 0, 0, 0, 1);
  const pieces = (await now(page)).pieces;
  await press(page, ZR); await expect.poll(async () => (await now(page)).pieces).toBe(pieces + 1);
  await page.waitForTimeout(500);
  const piece = () => page.evaluate(() => { const s = (window as any).ship, p = [...s.state.ships.get(s.me).pieces.values()].at(-1); return { at: [p.x, p.y, p.z].join(), size: p.size as number }; });
  const first = await piece();
  await press(page, UP); await expect.poll(async () => (await piece()).size).toBeGreaterThan(first.size);
  await press(page, ZR); expect(await page.evaluate(() => (window as any).ship.tools.carries)).toBe(true);
  await shot(page, "carry");
  await push(page, 200, 0, 0, 0.8, 0); await press(page, ZR);
  await expect.poll(async () => (await piece()).at).not.toBe(first.at);
  // The rest of the tray.
  await press(page, L); await expect.poll(() => page.evaluate(() => !!document.activeElement?.closest("#tray"))).toBe(true);
  await shot(page, "tray"); await press(page, B);
  await press(page, ZL); await expect.poll(async () => (await now(page)).pieces).toBe(pieces);

  // From outside the left stick moves the dot.
  await press(page, X); await choose(page, '#popit .it[aria-label="Outside"]');
  await expect.poll(async () => (await now(page)).mode).toBe("outside");
  await push(page, 300, 0.7, 0, 0, 0); expect(await page.evaluate(() => document.getElementById("cross")!.getBoundingClientRect().x)).toBeGreaterThan(660);
  await push(page, 300, 0, 0, 1, 0); await shot(page, "outside"); await press(page, B);

  // A new room: a tile, and then a square on the ship.
  await press(page, X); await choose(page, '#popit .it[aria-label="Rooms"]');
  await expect.poll(async () => (await now(page)).mode).toBe("plan");
  const rooms = (await now(page)).rooms;
  await expect.poll(() => chosen(page)).not.toBe(""); await page.waitForTimeout(700);
  await choose(page, "#panel .tile:has(.extra)"); await push(page, 120, 0, -1, 0, 0);
  await expect.poll(() => chosen(page)).toMatch(/\d,-?\d$/);
  await shot(page, "rooms");
  await choose(page, '#panel .squares [aria-label^="Free square"]');
  await expect.poll(async () => (await now(page)).rooms).toBe(rooms + 1);
  await press(page, B); await expect.poll(async () => (await now(page)).mode).toBe("");

  // The buttons on the screen, and a visit.
  await page.waitForTimeout(500); await press(page, L);
  await expect.poll(() => chosen(page)).not.toBe(""); await shot(page, "more");
  await choose(page, "#acts button:last-child");
  await expect.poll(async () => (await now(page)).mode).toBe("ships");
  await page.waitForTimeout(500); await shot(page, "visit");
  await press(page, B); await expect.poll(async () => (await now(page)).mode).toBe("");
  await press(page, L); await choose(page, "#home-prizes"); await expect.poll(async () => (await now(page)).mode).toBe("prizes");
  await page.waitForTimeout(500); await shot(page, "prizes"); await press(page, B);
  // The menu opens, and goes away again.
  await press(page, PLUS); await page.locator("#menu").waitFor(); await press(page, B); await page.locator("#menu").waitFor({ state: "hidden" });
  // A seat flies.
  await page.evaluate(() => (window as any).ship.order({ k: "pilot" }));
  await page.waitForFunction(() => { const s = (window as any).ship; return s.state.players.get(s.me).seat > 0; });
  await lean(page, 0, -1, 0, 0); await page.waitForFunction(() => { const s = (window as any).ship; return s.state.ships.get(s.me).burn; }); await lean(page, 0, 0, 0, 0);
  await page.waitForTimeout(800); await shot(page, "fly");
  await press(page, A); await page.waitForFunction(() => { const s = (window as any).ship; return !s.state.players.get(s.me).seat; });
  expect(errors).toEqual([]);
});

test.skipIf(!browser)("both races fly with a controller", { timeout: 240_000 }, async ({ expect, onTestFinished }) => {
  const { device, page, errors } = await board({ width: 1280, height: 720 }, "racer");
  onTestFinished(() => device.close());
  for (const mode of ["race", "scrap"]) {
    await page.evaluate(() => (window as any).ship.room.send("match", { lobby: true }));
    await page.waitForFunction(() => (window as any).ship.state.phase === "lobby");
    await page.evaluate((mode) => { const { room } = (window as any).ship; room.send("content", { op: "set", group: "modes", id: mode, key: "timeLimit", value: 14 }); room.send("match", { mode }); room.send("match", { start: true }); }, mode);
    await page.waitForFunction((m) => (window as any).ship.state.derby === m, mode);
    await press(page, B); await page.waitForTimeout(900); await shot(page, `${mode}-card`);
    await page.waitForFunction(() => (window as any).ship.state.phase === "playing", undefined, { timeout: 60_000 });
    const at = () => page.evaluate(() => { const s = (window as any).ship, p = s.state.pilots.get(s.me); return [p.x, p.y] as [number, number]; });
    // How far it gets in a second depends on how busy the computer is, so the stick stays there until it is far enough. Alone it hardly drifts.
    const from = await at(), far = async () => { const to = await at(); return Math.hypot(from[0] - to[0], from[1] - to[1]); };
    await page.waitForTimeout(500); expect(await far()).toBeLessThan(1);
    await page.evaluate(() => { window.pad.axes = [0.7, -0.7, 0, 0]; });
    await expect.poll(far, { timeout: 10_000 }).toBeGreaterThan(4);
    await page.evaluate(() => { window.pad.axes = [0, 0, 0, 0]; });
    if (mode === "scrap") { await hold(page, ZR); await page.waitForFunction(() => { const s = (window as any).ship; return s.state.pilots.get(s.me).rest > 0; }); await hold(page); }
    await shot(page, mode);
    // Whether somebody rams you in these few seconds is luck, so the game hears about a crash from here.
    if (mode === "scrap") expect(await page.evaluate(() => { const s = (window as any).ship, p = s.state.pilots.get(s.me), had = window.pad.shakes; s.derby.event({ k: "crash", x: p.x, y: p.y, hard: 12, a: s.me, b: "" }); return window.pad.shakes - had; })).toBeGreaterThan(0);
    await page.locator("#derby .end").waitFor({ timeout: 90_000 });
    await expect.poll(() => chosen(page)).toMatch(/^Again/);
    await shot(page, `${mode}-end`);
  }
  await page.locator("#derby .end button", { hasText: "Back" }).focus(); await drawn(page); await press(page, A);
  await page.waitForFunction(() => (window as any).ship.state.derby === "");
  expect(errors).toEqual([]);
});
