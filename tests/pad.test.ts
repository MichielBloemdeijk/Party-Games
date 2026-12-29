import { afterAll, beforeAll, describe, expect, test } from "vitest";
import type { Page } from "playwright-core";
import { openSite, testBrowser, visit } from "../scripts/site.ts";

// Plays with a controller that is not there: the page gets one from navigator.getGamepads.
const GAMES = { elastic: "Yank", heist: "Grab, get in", minigames: "First button", walk: "Hold, press STOP", truck: "Hitch, steal", race: "Drift", golf: "Putt" };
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

/** A Switch 2 Pro Controller on a cable, that somebody chose before. Keeps what it was sent. */
function pretendCable(): void {
  const sent: string[] = []; Object.assign(window, { sent });
  const ends = [{ endpointNumber: 2, type: "bulk", direction: "out" }, { endpointNumber: 2, type: "bulk", direction: "in" }];
  const d = { vendorId: 0x057e, productId: 0x2069, opened: false, configuration: { interfaces: [{ interfaceNumber: 1, alternates: [{ endpoints: ends }] }] }, open: async () => { d.opened = true; }, close: async () => { d.opened = false; }, selectConfiguration: async () => {}, claimInterface: async () => {}, transferIn: async () => ({}),
    transferOut: async (_: number, data: Uint8Array) => { if (!d.opened) throw new Error("closed"); sent.push([...data].map((b) => b.toString(16).padStart(2, "0")).join("")); return { status: "ok" }; } };
  Object.defineProperty(navigator, "usb", { value: { getDevices: async () => [d], requestDevice: async () => d, addEventListener: () => {} } });
  let down: number[] = [], tilt = 0;
  Object.assign(window, { hold: (b: number[], y = 0) => { down = b; tilt = y; } });
  const id = "Switch 2 Pro Controller (Vendor: 057e Product: 2069)", pad = (index: number, on: number[]) => ({ id, index, connected: true, mapping: "", axes: [0, tilt, 0, 0, 0, 0], vibrationActuator: null, buttons: Array.from({ length: 21 }, (_, i) => ({ pressed: on.includes(i), value: 0 })) });
  navigator.getGamepads = () => [pad(0, []), pad(1, down)] as unknown as Gamepad[];
}
test.skipIf(!browser)("wakes a controller on a cable, and shakes it when you get hit, also from a frame", { timeout: 90_000 }, async ({ expect, onTestFinished }) => {
  const device = await browser!.newContext({ viewport: { width: 1000, height: 560 } }), BUZZ = "0a9100020004000001000000";
  onTestFinished(() => device.close());
  await device.addInitScript(pretendCable);
  const { page } = await visit(device, `${site.url}/heist?as=cable`), sent = () => page.evaluate(() => (window as unknown as { sent: string[] }).sent);
  await expect.poll(async () => (await sent()).length).toBe(14);
  type Page_ = { evaluate: typeof page.evaluate };
  const shake = (where: Page_) => where.evaluate(async () => {
    (window as unknown as { hold(b: number[]): void }).hold([0]);
    for (let i = 0; i < 6; i++) await new Promise(requestAnimationFrame);
    const script = document.createElement("script"); script.type = "module"; script.textContent = 'import { buzz } from "/core/client/feel.ts"; buzz(60);'; document.body.append(script);
  });
  await page.waitForTimeout(500);
  await shake(page);
  await expect.poll(async () => (await sent()).filter((s) => s === BUZZ).length).toBe(1);
  await page.evaluate(() => { const f = document.createElement("iframe"); f.allow = "gamepad"; f.src = "/elastic?as=inside"; f.style.cssText = "position: fixed; inset: 0; width: 100%; height: 100%; z-index: 999"; document.body.append(f); });
  const inside = (await (await page.waitForSelector("iframe")).contentFrame())!;
  await inside.locator("#menu .big").waitFor({ timeout: 30_000 });
  await page.evaluate(() => document.querySelector("iframe")!.contentWindow!.focus());
  await shake(inside);
  await expect.poll(async () => (await sent()).filter((s) => s === BUZZ).length).toBe(2);
});

test.skipIf(!browser)("shows what is chosen in the menu, also after a click with the mouse", { timeout: 90_000 }, async ({ expect, onTestFinished }) => {
  // This menu check starts a race. The button mapping check needs its own untouched lobby.
  const { url, close } = await openSite(["race"], { practice: false });
  onTestFinished(close);
  const device = await browser!.newContext({ viewport: { width: 1000, height: 560 } });
  onTestFinished(() => device.close());
  await device.addInitScript(pretendCable);
  const { page } = await visit(device, `${url}/race?as=menu`), menu = page.locator("#menu");
  const tap = async (b: number[], y = 0) => { await page.evaluate(async ([b, y]) => { const w = window as unknown as { hold(b: number[], y?: number): void }, frames = async () => { for (let i = 0; i < 5; i++) await new Promise(requestAnimationFrame); }; w.hold(b, y); await frames(); w.hold([]); await frames(); }, [b, y] as const); };
  const chosen = () => page.evaluate(() => { const e = document.activeElement as HTMLElement, c = getComputedStyle(e); return `${e.innerText.trim().toLowerCase().slice(0, 20)}, ${c.outlineStyle === "solid" && parseFloat(c.outlineWidth) > 1 ? "seen" : "not seen"}`; });
  // The numbers of this controller itself: 6 is +, 1 is A and 0 is B.
  const PLUS = [6], A = [1], B = [0], DOWN = -0.75, UP = 0.75;
  await page.getByRole("button", { name: "Start match" }).click();
  await menu.waitFor({ state: "hidden" });
  // On the card and in practice + means ready.
  await expect.poll(async () => { if (!await menu.isVisible()) await tap(PLUS); return menu.isVisible(); }, { timeout: 30_000, interval: 600 }).toBe(true);
  await expect.poll(chosen).toBe("resume, seen");
  await tap([], DOWN); await expect.poll(chosen).toBe("how to play, seen");
  await tap([], DOWN); await expect.poll(chosen).toBe("settings, seen");
  await tap([], UP); await tap(A);
  await page.locator("#help").waitFor();
  await expect.poll(async () => await page.evaluate(() => !!document.activeElement?.closest("#help"))).toBe(true);
  await expect.poll(chosen).toMatch(/, seen$/);
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}/menu-help.png` });
  await tap(B); await page.locator("#help").waitFor({ state: "hidden" });
  await expect.poll(async () => { if (!await menu.isVisible()) await tap(PLUS); return menu.isVisible(); }, { timeout: 30_000, interval: 600 }).toBe(true);
  await expect.poll(chosen).toBe("resume, seen");
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}/menu-now.png` });
  await tap(B); await menu.waitFor({ state: "hidden" });
});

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
