import type { Page } from "playwright-core";
import { afterAll, beforeAll, expect, test } from "vitest";
import { openSite, testBrowser, visit } from "../scripts/site.ts";

// Plays golf with a controller that is not there: the page gets one from navigator.getGamepads.
const browser = await testBrowser("low");
let site: Awaited<ReturnType<typeof openSite>>;
beforeAll(async () => { if (browser) site = await openSite(["golf"]); }, 60_000);
afterAll(async () => { await browser?.close(); await site?.close(); });

declare const golf: any, fake: { down: number[]; axes: number[] };
function pretend(): void {
  const pad = { down: [] as number[], axes: [0, 0, 0, 0] }; Object.assign(window, { fake: pad });
  navigator.getGamepads = () => [{ id: "Xbox (STANDARD GAMEPAD Vendor: 045e Product: 02ea)", index: 0, connected: true, mapping: "standard", timestamp: 0, axes: pad.axes, buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: pad.down.includes(i), touched: false, value: pad.down.includes(i) ? 1 : 0 })) }] as unknown as Gamepad[];
}
const A = 0, B = 1, LB = 4, START = 9, LEFT = 14, UP = 12;
const drawn = (page: Page) => page.evaluate(async () => { for (let i = 0; i < 4; i++) await new Promise(requestAnimationFrame); });
const hold = async (page: Page, ...down: number[]) => { await page.evaluate((d) => { fake.down = d; }, down); await drawn(page); };
const press = async (page: Page, button: number) => { await hold(page, button); await hold(page); };
const push = async (page: Page, x: number, y: number) => { await page.evaluate((a) => { fake.axes = [...a, 0, 0]; }, [x, y]); await drawn(page); };

async function open(as: string, url = site.url) {
  const device = await browser!.newContext({ viewport: { width: 1280, height: 720 } });
  await device.addInitScript(pretend);
  const { page, errors } = await visit(device, `${url}/golf?as=${as}`);
  return { device, page, errors };
}

test.skipIf(!browser)("you pull with the stick and putt with a button", { timeout: 120_000 }, async ({ onTestFinished }) => {
  const { device, page, errors } = await open("putt"); onTestFinished(() => device.close());
  await push(page, 0, 0.9); await push(page, 0, 0);
  await page.locator("#menu .big").click();
  await page.waitForFunction(() => !!golf.lesson(), undefined, { timeout: 30_000 });
  // The mouse was last, so the controller has to move first.
  await press(page, B);
  await page.screenshot({ path: "test-results/golf-pad-practice.png" });
  const pull = () => page.evaluate(() => golf.controls.pull as { aim: number; power: number } | null), shots = () => page.evaluate(() => golf.lesson().sim.state.players.get(golf.me).shots as number);
  await page.waitForFunction(() => golf.lesson().sim.state.players.get(golf.me).shots === 0);
  // Back is forward: the stick down hits up.
  await push(page, 0, 0.5); const half = (await pull())!; await push(page, 0, 1); const full = (await pull())!;
  expect(half.aim).toBeCloseTo(-Math.PI / 2, 1); expect(half.power).toBeGreaterThan(0.1); expect(half.power).toBeLessThan(0.5); expect(full.power).toBeCloseTo(1, 1);
  await page.screenshot({ path: "test-results/golf-pad-pull.png" });
  await push(page, 0, 0); expect(await pull()).toBeNull();
  await press(page, A); expect(await shots()).toBe(0);
  await push(page, 0, 0.6); await press(page, A);
  await expect.poll(shots).toBe(1);
  // It has to come back to the middle before it pulls again.
  expect(await pull()).toBeNull(); await push(page, 0, 0); await push(page, 0, 0.5); expect(await pull()).not.toBeNull(); await push(page, 0, 0);
  // The arrows change it bit by bit, and it stays like that.
  await hold(page, LEFT); await page.waitForTimeout(500); await hold(page); const turned = (await pull())!;
  await hold(page, UP); await page.waitForTimeout(500); await hold(page); const harder = (await pull())!;
  expect(harder.aim).toBeCloseTo(turned.aim, 5); expect(harder.power).toBeGreaterThan(turned.power);
  expect(errors).toEqual([]);
});

test.skipIf(!browser)("you put something down in Sabotage", { timeout: 150_000 }, async ({ onTestFinished }) => {
  // Without a match of somebody else, and without practice.
  const own = await openSite(["golf"], { practice: false }); onTestFinished(own.close);
  const { device, page, errors } = await open("place", own.url); onTestFinished(() => device.close());
  page.on("framenavigated", (f) => console.log("NAV", f.url())); page.on("console", (m) => console.log("LOG", m.type(), m.text().slice(0, 300)));
  await page.evaluate(() => { const set = (key: string, value: unknown) => golf.room.send("content", { op: "set", group: "modes", id: "rush", key, value }); set("placeTime", 60); set("count", "strokes"); });
  await page.waitForFunction(() => golf.content().modes.rush.placeTime === 60);
  await page.locator("#menu .big").click();
  await press(page, START);
  await page.waitForFunction(() => !!golf.placer.thing && golf.placer.open, undefined, { timeout: 60_000 });
  const thing = () => page.evaluate(() => ({ ...golf.placer.thing })), before = await thing();
  await page.screenshot({ path: "test-results/golf-pad-place.png" });
  await push(page, before.x > 8 ? -1 : 1, 0); await page.waitForTimeout(700); await push(page, 0, 0); const moved = await thing();
  expect(Math.hypot(moved.x - before.x, moved.y - before.y)).toBeGreaterThan(1);
  await press(page, LB); expect((await thing()).kind).not.toBe(before.kind);
  await press(page, A); await expect.poll(() => page.evaluate(() => golf.state.players.get(golf.me).set)).toBeTruthy();
  // Ready means that nothing moves any more, until you press it again.
  const there = await thing(); await push(page, 0, 1); await page.waitForTimeout(300); await push(page, 0, 0); expect(await thing()).toMatchObject({ x: there.x, y: there.y });
  expect(errors).toEqual([]);
});
