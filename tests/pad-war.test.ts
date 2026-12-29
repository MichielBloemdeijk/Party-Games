import type { Page } from "playwright-core";
import { afterAll, beforeAll, test } from "vitest";
import { A, B, hold, press, pretendPad } from "../scripts/pretend-pad.ts";
import { openSite, testBrowser, visit } from "../scripts/site.ts";
import { ringTo } from "./pad-ring.ts";

const browser = await testBrowser("low"), Y = 2, X = 3, L = 4, DOWN = 13, ZR = 7;
let site: Awaited<ReturnType<typeof openSite>>;
beforeAll(async () => { if (browser) site = await openSite(["war", "crumble"], { practice: false }); }, 60_000);
afterAll(async () => { await browser?.close(); await site?.close(); });

async function open(address: string): Promise<{ page: Page; errors: string[]; close(): Promise<void> }> {
  const device = await browser!.newContext({ viewport: { width: 1280, height: 720 } });
  await device.addInitScript(pretendPad);
  await device.addInitScript(() => { localStorage.setItem("war-opening", "seen"); });
  return { ...await visit(device, site.url + address), close: () => device.close() };
}
const shot = (page: Page, name: string) => page.screenshot({ path: `test-results/pad-war-${name}.png` });
const stage = (page: Page) => page.evaluate(() => (window as any).war.stage() as string);
/** Where a planet is on the screen. The battle counts homes after the planets, and the map from -1 down. */
const at = (what: string) => `(() => { const w = window.war, n = w.seen().war.planets.length, i = ${what}; return w.view.screen(i < n ? i : n - 1 - i, 0); })()`;

test.skipIf(!browser)("fights a last battle with a controller: fleets, half or all, flying, the keys and the end", { timeout: 200_000 }, async ({ expect, onTestFinished }) => {
  const { page, errors, close } = await open("/war?table=battle&as=pad"); onTestFinished(close);
  await page.evaluate(() => { const { room } = (window as any).war; for (const [key, value] of Object.entries({ countdown: 1, acts: 1, act: 75 })) room.send("content", { op: "set", group: "modes", id: "quick", key, value }); room.send("match", { mode: "quick", practice: "never", botCount: 2, start: true }); });
  await page.waitForFunction(() => { const f = (window as any).war.front?.(); return f && f.pause <= 0 && f.phase === "map"; }, undefined, { timeout: 60_000 });
  await press(page, X); await page.waitForTimeout(700); await shot(page, "fleet");
  // L is half or all, and the ring sends them to a place with a flight time.
  await press(page, L); await page.evaluate(() => { const w = (window as any).war, f = w.front(), n = w.seen().war.planets.length, here = n + w.side(); (window as any).goal = f.nodes[here].next.find((i: number) => { const p = w.view.screen(i < n ? i : n - 1 - i, 0); return !f.nodes[i].gone && p.y > 80 && p.y < 690 && p.x > 370; }); });
  await ringTo(page, at("window.goal")); await shot(page, "target"); await press(page, A);
  await page.locator("#hud .dispatch").waitFor();
  // At the helm the stick steers, and B goes back.
  await press(page, Y); await expect.poll(() => page.evaluate(() => document.body.classList.contains("helm"))).toBe(true);
  const heading = () => page.evaluate(() => { const p = (window as any).war.flight.helm.pilot.p; return [p.x, p.z] as [number, number]; }), from = await heading();
  await page.evaluate(() => { window.pad.axes = [0.6, -0.8, 0, 0]; }); await hold(page, ZR); await page.waitForTimeout(1500); await shot(page, "helm");
  const to = await heading(); expect(Math.hypot(to[0] - from[0], to[1] - from[1])).toBeGreaterThan(4);
  await page.evaluate(() => { window.pad.axes = [0, 0, 0, 0]; }); await hold(page);
  await press(page, B); await expect.poll(() => page.evaluate(() => document.body.classList.contains("helm"))).toBe(false);
  // The end can be skipped, and its buttons can be chosen.
  await expect.poll(() => stage(page), { timeout: 100_000, interval: 1000 }).toBe("over");
  await expect.poll(async () => { await press(page, X); return page.locator("#victory .we-ways button").first().isVisible(); }, { timeout: 30_000, interval: 700 }).toBe(true);
  await press(page, DOWN); await shot(page, "end");
  expect(await page.evaluate(() => !!document.activeElement?.closest("#victory"))).toBe(true);
  expect(errors).toEqual([]);
});

test.skipIf(!browser)("plays a turn of a war with a controller: a planet, the windows, the game in the middle and the way back", { timeout: 240_000 }, async ({ expect, onTestFinished }) => {
  const { page, errors, close } = await open("/war?as=pad"); onTestFinished(close);
  await page.evaluate(() => (window as any).war.room.send("match", { mode: "every", practice: "never", botCount: 3, start: true }));
  await expect.poll(() => stage(page), { timeout: 60_000 }).toBe("choose"); await page.waitForTimeout(2500);
  const picked = () => page.evaluate(() => (window as any).war.mine().planet as number);
  // The first turn is explained in a window, and A closes that.
  const rules = page.locator("#help"); await rules.waitFor(); await press(page, A); if (await rules.isVisible()) { expect(await rules.locator(".close").evaluate((e) => e === document.activeElement)).toBe(true); await shot(page, "rules"); await press(page, A); }
  await rules.waitFor({ state: "hidden", timeout: 5000 });
  // Anything that asks something first is answered with A.
  for (let i = 0; i < 6 && await page.locator("#panel").isVisible(); i++) { await shot(page, `asks-${i}`); await page.waitForTimeout(400); await press(page, A); await page.waitForTimeout(500); if (await page.locator("#panel").isVisible()) await press(page, B); }
  await page.evaluate(() => { const w = (window as any).war; w.goal = w.reach()[0]; });
  await ringTo(page, at("w.goal")); await shot(page, "planet"); await press(page, A);
  await page.locator("#card .go-there").waitFor(); await shot(page, "card"); await press(page, X);
  await expect.poll(picked).toBeGreaterThanOrEqual(0);
  // The big button opens what is next, B closes it, and the last one ends the turn.
  await press(page, X); await page.waitForTimeout(500); await shot(page, "next");
  for (let i = 0; i < 20 && await stage(page) === "choose"; i++) {
    // Look closer at the first one, and take it with the button below.
    if (await page.locator("#panel").isVisible()) { for (const b of [A, DOWN, DOWN, A, B]) if (await page.locator("#panel").isVisible()) { await press(page, b); await page.waitForTimeout(250); } }
    const skip = page.locator("#turn button", { hasText: "End turn" }).first();
    if (await skip.isVisible()) { await skip.focus(); await page.evaluate(() => (document.activeElement as HTMLElement).click()); } else await press(page, X);
    await page.waitForTimeout(500);
  }
  await expect.poll(() => page.evaluate(() => document.activeElement?.id), { timeout: 90_000 }).toBe("round");
  await page.waitForTimeout(1500); await shot(page, "game");
  expect(await page.evaluate(() => document.getElementById("pad-ring")!.hidden)).toBe(true);
  await page.evaluate(() => (window as any).war.flight.w.round.leave());
  await page.waitForFunction(() => !(window as any).war.round() && document.activeElement?.tagName !== "IFRAME");
  await page.waitForTimeout(1500); await press(page, DOWN);
  expect(await page.evaluate(() => !!document.activeElement?.closest("#hud"))).toBe(true); await shot(page, "back");
  expect(errors).toEqual([]);
});
