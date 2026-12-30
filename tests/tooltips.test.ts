import type { Locator, Page } from "playwright-core";
import { afterAll, beforeAll, expect, test } from "vitest";
import { openSite, testBrowser, visit } from "../scripts/site.ts";

const browser = await testBrowser("low"), there = browser ? test : test.skip;
let site: Awaited<ReturnType<typeof openSite>>;
beforeAll(async () => { if (browser) site = await openSite(["flare"], { practice: false }); });
afterAll(async () => { await browser?.close(); await site?.close(); });

const phone = { viewport: { width: 330, height: 710 }, hasTouch: true, isMobile: true };
async function hold(page: Page, button: Locator) {
  const touch = await page.context().newCDPSession(page);
  const r = (await button.boundingBox())!;
  await touch.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: r.x + r.width / 2, y: r.y + r.height / 2 }] });
  await page.getByRole("tooltip").waitFor({ timeout: 5000 });
  await touch.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await touch.detach();
}

const fits = (page: Page) => page.getByRole("tooltip").evaluate((e) => {
  const r = e.getBoundingClientRect(), v = visualViewport!;
  const inside = r.left >= v.offsetLeft && r.top >= v.offsetTop && r.right <= v.offsetLeft + v.width && r.bottom <= v.offsetTop + v.height;
  return inside && [...e.children].every((c) => { const t = c.getBoundingClientRect(); return t.left >= r.left && t.right <= r.right && t.top >= r.top && t.bottom <= r.bottom; });
});

there("one hint follows a mouse and keyboard around a zoomed lobby", async ({ onTestFinished }) => {
  const device = await browser!.newContext({ viewport: { width: 1860, height: 940 } });
  onTestFinished(() => device.close());
  const { page, errors } = await visit(device, site.url + "/flare?as=mouse");
  expect(await page.locator("[title]").count()).toBe(0);
  const help = page.locator("#menu .ask"), host = page.locator("#menu .cog"), hint = page.getByRole("tooltip");
  await host.hover();
  await hint.waitFor();
  expect(await hint.innerText()).toContain("Settings");
  expect(await fits(page)).toBe(true);
  await page.keyboard.press("Escape");
  expect(await hint.isVisible()).toBe(false);
  await help.focus();
  await page.keyboard.press("Tab");
  await hint.waitFor();
  expect(await host.getAttribute("aria-describedby")).toBe(await hint.getAttribute("id"));
  await page.keyboard.press("Shift+Tab");
  expect(await hint.innerText()).toContain("How to play");
  expect(await host.getAttribute("aria-describedby")).toBeNull();
  await page.setViewportSize({ width: 840, height: 500 });
  await hint.waitFor({ state: "hidden" });
  await host.click(); await page.getByRole("button", { name: "Game rules" }).click(); await page.waitForTimeout(500);
  const settings = page.getByRole("button", { name: "Advanced menu", exact: true });
  // Scrolling closes a hint, so first bring it in sight.
  await settings.scrollIntoViewIfNeeded(); await page.waitForTimeout(300);
  await settings.hover();
  await hint.waitFor();
  expect(await hint.innerText()).toContain("Fine-tune the rules");
  await settings.click();
  await hint.waitFor({ state: "hidden" });
  expect(errors).toEqual([]);
}, 90_000);

there("a hold gives advice, and does not log you out", async ({ onTestFinished }) => {
  const page = await browser!.newPage(phone);
  onTestFinished(() => page.close());
  await page.goto(site.url + "/?as=reader");
  await page.getByRole("button", { name: /to start$/ }).tap();
  await page.getByRole("button", { name: "Done" }).tap();
  const achievements = page.getByRole("button", { name: "Leaderboards and achievements" });
  await achievements.tap({ trial: true });
  await hold(page, achievements);
  expect(await page.getByRole("tooltip").innerText()).toContain("achievements");
  expect(await achievements.isVisible()).toBe(true);
  await page.getByRole("button", { name: "Settings" }).tap();
  await page.locator(".account").getByRole("button", { name: "Log in" }).tap();
  const login = page.locator(".login");
  await login.getByLabel("Your name").fill("Reader"); await login.getByLabel("PIN", { exact: true }).fill("5091");
  await page.getByRole("button", { name: "Let's go" }).tap();
  await login.getByLabel("PIN once more").last().fill("5091"); await page.getByRole("button", { name: "Make it mine" }).tap();
  await login.waitFor({ state: "detached" });
  // Holding it only tells what it does.
  const out = page.getByRole("button", { name: "Log out" });
  await hold(page, out);
  expect(await page.getByRole("tooltip").innerText()).toContain("stay with your name");
  expect(await fits(page)).toBe(true);
  expect(await out.isVisible()).toBe(true);
}, 90_000);

there("a long press in the shop explains a fleet and only the next tap chooses it", async ({ onTestFinished }) => {
  const device = await browser!.newContext(phone);
  onTestFinished(() => device.close());
  await device.addInitScript(() => localStorage.setItem("pilot:flare-coach", "2"));
  const { page, errors } = await visit(device, site.url + "/flare?as=pilot");
  await page.locator("#menu .big").tap();
  const fleet = page.locator("#bar .item.ship1"), tip = page.getByRole("tooltip");
  await page.locator('#bar .item.ship1[aria-disabled="false"]').waitFor({ timeout: 40_000 });
  expect(await page.getByRole("button", { name: "Whole galaxy", exact: true }).isVisible()).toBe(true);
  await hold(page, fleet);
  expect(await tip.innerText()).toContain("Strength 1");
  expect(await tip.innerText()).toContain("upkeep");
  expect(await tip.evaluate((e) => e.getBoundingClientRect().bottom <= document.getElementById("bar")!.getBoundingClientRect().top)).toBe(true);
  expect(await fits(page)).toBe(true);
  expect(await page.locator("#bar .item.on").count()).toBe(0);
  await fleet.tap();
  await page.locator("#bar .item.ship1.on").waitFor();
  expect(await tip.innerText()).toContain("Strength 1");
  await page.setViewportSize({ width: 710, height: 330 });
  await tip.waitFor({ state: "hidden" });
  await hold(page, page.locator("#bar .wallet .energy"));
  expect(await tip.innerText()).toContain("Energy per round");
  expect(await fits(page)).toBe(true);
  expect(await page.locator("#bar .item.ship1.on").isVisible()).toBe(true);
  expect(errors).toEqual([]);
}, 100_000);

there("the last line of a long warning stays visible at double magnification", async ({ onTestFinished }) => {
  const page = await browser!.newPage({ ...phone, viewport: { width: 320, height: 500 } });
  onTestFinished(() => page.close());
  await page.goto(site.url + "/?as=zoom");
  await page.locator(".press").waitFor();
  await page.addScriptTag({ type: "module", content: `
    import { el } from "/core/client/dom.ts";
    const button = el("button", { id: "offer", tip: {
      name: "Mine · 12 energy", stats: "0 built · 7 open sites · +5 energy/round",
      text: "One mine per system. Start at your Capital or one lane away. Expand from existing mines onto free planets. Each mine raises the next price.",
      warning: "Need 4 more energy",
    } }, "Mine");
    Object.assign(button.style, { position: "fixed", left: "4px", top: "4px", zIndex: "5000" });
    document.body.append(button);
  ` });
  const session = await page.context().newCDPSession(page);
  await session.send("Emulation.setPageScaleFactor", { pageScaleFactor: 2 });
  await page.waitForFunction(() => visualViewport!.scale === 2);
  await page.locator("#offer").hover();
  expect(await fits(page)).toBe(true);
  expect(await page.getByRole("tooltip").innerText()).toContain("Need 4 more energy");
  await page.locator("#offer").evaluate((e) => e.remove());
  await page.getByRole("tooltip").waitFor({ state: "hidden" });
}, 90_000);
