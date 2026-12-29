import { afterAll, beforeAll, describe, expect, test } from "vitest";
import type { Page } from "playwright-core";
import { openSite, testBrowser, visit } from "../scripts/site.ts";

// Plays with a controller that is not there: the page gets one from navigator.getGamepads.
const GAMES = { elastic: "Yank", heist: "Grab, get in", minigames: "First button", walk: "Hold, press STOP", truck: "Hitch, steal", race: "Drift" };
const browser = await testBrowser("low");
let site: Awaited<ReturnType<typeof openSite>>;
beforeAll(async () => { if (browser) site = await openSite(Object.keys(GAMES), { practice: false }); }, 60_000);
afterAll(async () => { await browser?.close(); await site?.close(); });

declare global { interface Window { pad: { id: string; down: number[]; axes: number[]; shakes: number }; heard: string[] } }
/** Runs in the page before the game does. */
function pretendPad(): void {
  window.pad = { id: "Pro Controller (STANDARD GAMEPAD Vendor: 057e Product: 2009)", down: [], axes: [0, 0, 0, 0], shakes: 0 }; window.heard = [];
  navigator.getGamepads = () => [{ id: window.pad.id, index: 0, connected: true, mapping: "standard", timestamp: 0, axes: window.pad.axes, buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: window.pad.down.includes(i), touched: false, value: window.pad.down.includes(i) ? 1 : 0 })), vibrationActuator: { playEffect: async () => { window.pad.shakes++; return "complete"; } } } as unknown as Gamepad];
  for (const type of ["keydown", "keyup"]) addEventListener(type, (e) => window.heard.push(`${type} ${(e as KeyboardEvent).code}`));
}
const hold = (page: Page, ...down: number[]) => page.evaluate((d) => { window.pad.down = d; }, down);
/** Counted in pictures and not in time, because a page that just opened draws slowly. */
const drawn = (page: Page) => page.evaluate(async () => { for (let i = 0; i < 4; i++) await new Promise(requestAnimationFrame); });
const press = async (page: Page, button: number) => { await hold(page, button); await drawn(page); await hold(page); await drawn(page); };
const heard = (page: Page) => page.evaluate(() => window.heard.splice(0));
const B = 0, A = 1, R = 5, PLUS = 9;

test.skipIf(!browser)("a game in a frame has the controller for itself", { timeout: 60_000 }, async ({ expect, onTestFinished }) => {
  const device = await browser!.newContext({ viewport: { width: 1000, height: 560 } });
  onTestFinished(() => device.close());
  await device.addInitScript(pretendPad);
  const { page } = await visit(device, `${site.url}/elastic?as=around`);
  await page.evaluate(() => { const f = document.createElement("iframe"); f.allow = "gamepad"; f.src = "/heist?as=inside"; f.style.cssText = "position: fixed; inset: 0; width: 100%; height: 100%; z-index: 999"; document.body.append(f); });
  const inside = (await (await page.waitForSelector("iframe")).contentFrame())!;
  await inside.locator("#menu .big").waitFor({ timeout: 30_000 });
  await page.evaluate(() => { const f = document.querySelector("iframe")!; f.contentWindow!.focus(); window.pad.down = [9]; });
  await drawn(page);
  expect(await page.evaluate(() => document.activeElement?.tagName)).toBe("IFRAME");
  await inside.evaluate(() => { window.pad.down = [15]; });
  await expect.poll(() => inside.evaluate(() => document.body.classList.contains("steered"))).toBe(true);
});

describe.concurrent.each(Object.entries(GAMES))("%s", (id, main) => {
  test.skipIf(!browser)("is played with a controller, and its buttons can be changed", { timeout: 120_000 }, async ({ expect, onTestFinished }) => {
    const device = await browser!.newContext({ viewport: { width: 1280, height: 720 } });
    onTestFinished(() => device.close());
    await device.addInitScript(pretendPad);
    const { page, errors } = await visit(device, `${site.url}/${id}`);
    await page.getByRole("button", { name: "Start match" }).focus();
    // A of a Nintendo controller is on the right, and says yes in the menu.
    await press(page, B); await press(page, A);
    await page.locator("#menu").waitFor({ state: "hidden", timeout: 20_000 });
    await drawn(page); await heard(page);

    await press(page, B);
    expect(await heard(page)).toEqual(["keydown Space", "keyup Space"]);
    await page.evaluate(() => { window.pad.axes = [1, 0, 0, 0]; }); await page.waitForTimeout(1500);
    await page.screenshot({ path: `test-results/${id}-pad.png` });
    await page.evaluate(() => { window.pad.axes = [0, 0, 0, 0]; });

    // While the card of the start is there, this button says ready. After that it opens the menu.
    // The menu opens with a button that goes down, and that same press does nothing in it.
    const menu = page.locator("#menu"), row = page.getByRole("group", { name: "Controls" }).getByRole("button", { name: `${main}, controller` });
    await expect.poll(async () => { if (!await menu.isVisible()) await press(page, PLUS); return menu.isVisible(); }, { timeout: 30_000 }).toBe(true);
    await page.getByRole("button", { name: "Settings", exact: true }).click();
    await row.click(); expect(await row.textContent()).toBe("Press…");
    await press(page, R);
    expect(await row.textContent()).toBe("R");
    await page.screenshot({ path: `test-results/${id}-pad-settings.png` });
    // And a key: F now does what Space did, and Space nothing.
    await page.getByRole("button", { name: `${main}, key` }).click(); await page.keyboard.press("f");
    expect(await page.getByRole("button", { name: `${main}, key` }).textContent()).toBe("F");
    await page.screenshot({ path: `test-results/${id}-pad-keys.png` });
    await heard(page);
    await page.getByRole("button", { name: "Resume" }).click(); await menu.waitFor({ state: "hidden" }); await drawn(page);
    await press(page, R); await press(page, B);
    // The old button does nothing now, or what R did before.
    expect((await heard(page)).filter((k) => k === "keydown Space")).toEqual(["keydown Space"]);
    await page.keyboard.press("f"); await page.keyboard.press("Space");
    expect((await heard(page)).filter((k) => /Space|KeyF/.test(k))).toEqual(["keydown Space", "keyup Space"]);
    // It is still so after the page opens again, and can go back.
    await page.reload();
    await page.waitForFunction(() => !!document.querySelector(".pads"), undefined, { timeout: 60_000 });
    expect(await page.locator(".pads button").evaluateAll((all) => all.map((b) => b.textContent))).toEqual(expect.arrayContaining(["R", "F"]));
    await page.locator(".pads button", { hasText: "Back to normal" }).evaluate((b: HTMLElement) => b.click());
    expect(await page.locator(".pads button").evaluateAll((all) => all.map((b) => b.textContent))).not.toContain("F");
    expect(errors).toEqual([]);
  });
});
