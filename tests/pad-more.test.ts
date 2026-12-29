import { afterAll, beforeAll, expect, test } from "vitest";
import { A, drawn, hold, press, PLUS, pretendPad } from "../scripts/pretend-pad.ts";
import { openSite, testBrowser, visit } from "../scripts/site.ts";

const browser = await testBrowser("low"), RIGHT = 15, DOWN = 13;
let site: Awaited<ReturnType<typeof openSite>>;
beforeAll(async () => { if (browser) site = await openSite(["splat"], { practice: false }); }, 60_000);
afterAll(async () => { await browser?.close(); await site?.close(); });

test.skipIf(!browser)("a controller changes a slider in the settings", { timeout: 90_000 }, async ({ onTestFinished }) => {
  const device = await browser!.newContext({ viewport: { width: 1000, height: 560 } });
  onTestFinished(() => device.close());
  await device.addInitScript(pretendPad);
  const { page } = await visit(device, `${site.url}/splat`), menu = page.locator("#menu");
  await page.getByRole("button", { name: "Start match" }).click();
  await menu.waitFor({ state: "hidden" });
  await expect.poll(async () => { if (!await menu.isVisible()) await press(page, PLUS); return menu.isVisible(); }, { timeout: 30_000, interval: 600 }).toBe(true);
  const at = () => page.evaluate(() => { const e = document.activeElement as HTMLElement; return `${e.tagName} ${e.ariaLabel ?? e.innerText.slice(0, 30)}`; }), went: string[] = [];
  await expect.poll(at).toMatch(/resume/i);
  await press(page, DOWN); await press(page, DOWN);
  expect(await at()).toMatch(/settings/i);
  await press(page, A);
  // Down to what folds out, and open it.
  const fold = () => page.evaluate(() => document.activeElement?.tagName === "SUMMARY");
  for (let i = 0; i < 40 && !await fold(); i++) { await press(page, DOWN); went.push(await at()); }
  expect(await fold(), went.join(", ")).toBe(true);
  await press(page, A); await press(page, DOWN);
  const bar = page.locator("#menu input[type=range]:visible").first();
  expect(await bar.evaluate((e) => e === document.activeElement)).toBe(true);
  const before = Number(await bar.inputValue());
  await press(page, RIGHT);
  await expect.poll(async () => Number(await bar.inputValue())).toBeGreaterThan(before);
  expect(await bar.evaluate((e) => e === document.activeElement)).toBe(true);
  await hold(page); await drawn(page);
  await page.screenshot({ path: "test-results/pad-slider.png" });
});
