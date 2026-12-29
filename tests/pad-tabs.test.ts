import type { Page } from "playwright-core";
import { afterAll, beforeAll, expect, onTestFinished, test } from "vitest";
import { B, drawn, press, pretendPad } from "../scripts/pretend-pad.ts";
import { openSite, testBrowser, visit } from "../scripts/site.ts";

// L and R go through the tabs of every menu, and ZL and ZR through a second row below those.
const browser = await testBrowser("low"), L = 4, R = 5, ZL = 6, ZR = 7, DOWN = 13;
let site: Awaited<ReturnType<typeof openSite>>;
beforeAll(async () => { if (browser) site = await openSite(["splat", "minigames"], { practice: false }); }, 60_000);
afterAll(async () => { await browser?.close(); await site?.close(); });

/** What is chosen in a row of tabs, and the names of the buttons next to it. */
const row = (page: Page, where: string) => page.locator(where).evaluate((r: HTMLElement) => { const all = [...r.querySelectorAll("button")]; return { at: all.findIndex((b) => b.ariaPressed === "true" || b.classList.contains("on")), l: r.dataset.l, r: r.dataset.r }; });
const at = async (page: Page, where: string) => (await row(page, where)).at;
/** Something that people can see is chosen, and the row of tabs fits on the screen. */
async function fine(page: Page, where: string): Promise<void> {
  expect(await page.evaluate(() => { const e = document.activeElement!; return e !== document.body && e.checkVisibility() && e.getBoundingClientRect().width > 2; })).toBe(true);
  expect(await page.locator(where).evaluate((r) => { const b = r.getBoundingClientRect(); return b.left >= -1 && b.right <= innerWidth + 1 && r.scrollWidth <= r.clientWidth + 1; })).toBe(true);
}

test.skipIf(!browser).each([[1280, 720], [390, 780], [780, 390]])("a controller goes through the tabs, %i by %i", { timeout: 120_000 }, async (width, height) => {
  const device = await browser!.newContext({ viewport: { width, height } }); onTestFinished(() => device.close()); await device.addInitScript(pretendPad);
  const { page, errors } = await visit(device, `${site.url}/splat`), shot = (name: string) => page.screenshot({ path: `test-results/pad-tabs-${name}-${width}.png` });
  // What do we play?
  await press(page, DOWN); await page.locator("#menu .ticket").first().click(); await page.locator(".pick-step").first().waitFor(); await page.waitForTimeout(400);
  const first = await at(page, ".steps");
  await press(page, R); await expect.poll(() => at(page, ".steps")).toBe(first + 1); await fine(page, ".steps");
  await press(page, L); await press(page, L); await press(page, L); await expect.poll(() => at(page, ".steps")).toBe(0);
  await expect.poll(() => row(page, ".steps")).toEqual({ at: 0, l: "L", r: "R" });
  await expect.poll(() => row(page, ".sets")).toEqual({ at: 0, l: "ZL", r: "ZR" });
  await press(page, ZR); await expect.poll(async () => [await at(page, ".steps"), await at(page, ".sets")]).toEqual([0, 1]); await fine(page, ".sets"); await fine(page, ".steps"); await page.waitForTimeout(400); await shot("games");
  await press(page, ZL); await expect.poll(() => at(page, ".sets")).toBe(0);
  await press(page, B);
  // The dressing room.
  await page.getByRole("button", { name: "Change character" }).first().click(); await page.locator(".ward .tab").first().waitFor(); await page.waitForTimeout(400);
  await press(page, R); await expect.poll(() => at(page, ".ward .tabs")).toBe(1); await fine(page, ".ward .tabs"); await shot("dress");
  await press(page, L); await expect.poll(() => at(page, ".ward .tabs")).toBe(0); await press(page, B);
  // The rules and the leaderboards.
  await page.keyboard.press("h"); await page.locator("#help .turn").waitFor(); await press(page, DOWN);
  await press(page, R); await expect.poll(() => at(page, "#help .turn")).toBe(1); await fine(page, "#help .turn"); await shot("rules"); await press(page, B);
  await page.locator("#help").waitFor({ state: "hidden" });
  // The names go away for whoever takes the mouse.
  await page.mouse.click(2, 2); await drawn(page); expect(await page.evaluate(() => document.body.classList.contains("pad"))).toBe(false);
  expect(errors).toEqual([]);
});

test.skipIf(!browser)("L and R on the first page of the site", { timeout: 90_000 }, async () => {
  const device = await browser!.newContext({ viewport: { width: 1280, height: 720 } }); onTestFinished(() => device.close()); await device.addInitScript(pretendPad);
  const page = await device.newPage(); await page.goto(site.url); await page.waitForTimeout(1500); await press(page, 1);
  await expect.poll(async () => { if (!await page.locator(".sets").isVisible()) await page.locator('.tile[data-place="arcade"]').first().evaluate((e: HTMLElement) => e.click()); return page.locator(".sets").isVisible(); }, { timeout: 20_000, interval: 1200 }).toBe(true); await press(page, DOWN);
  await expect.poll(() => row(page, ".sets")).toMatchObject({ l: "L", r: "R" });
  const was = await at(page, ".sets"); await press(page, was ? L : R); await expect.poll(() => at(page, ".sets")).toBe(was ? 0 : 1); await fine(page, ".sets"); await page.screenshot({ path: "test-results/pad-tabs-title.png" });
  // With one row the lower two do the same.
  await press(page, was ? ZR : ZL); await expect.poll(() => at(page, ".sets")).toBe(was);
});
