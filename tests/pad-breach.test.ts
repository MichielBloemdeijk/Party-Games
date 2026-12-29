import { afterAll, beforeAll, test } from "vitest";
import { A, B, drawn, hold, press, pretendPad, R } from "../scripts/pretend-pad.ts";
import { openSite, testBrowser, visit } from "../scripts/site.ts";

const TOP = 3, ZL = 6, ZR = 7, ZOOM = 11;
const browser = await testBrowser("low");
let site: Awaited<ReturnType<typeof openSite>>;
beforeAll(async () => { if (browser) site = await openSite(["breach"], { practice: false }); }, 60_000);
afterAll(async () => { await browser?.close(); await site?.close(); });

test.skipIf(!browser)("Breach is played with a controller", { timeout: 120_000 }, async ({ expect, onTestFinished }) => {
  const device = await browser!.newContext({ viewport: { width: 1280, height: 720 } });
  onTestFinished(() => device.close());
  await device.addInitScript(pretendPad);
  const { page, errors } = await visit(device, `${site.url}/breach?as=pad`);
  const sticks = async (...axes: number[]) => { await page.evaluate((a) => { window.pad.axes = a; }, axes); await drawn(page); };
  /** Something of the game, read in the page. */
  const game = <T>(what: string) => page.evaluate(`(() => { const b = window.breach, me = b.state.players.get(b.me); return ${what}; })()`) as Promise<T>;
  const shot = (name: string) => page.screenshot({ path: `test-results/breach-pad-${name}.png` });

  await game(`["prepare", "fight"].forEach((key) => b.room.send("content", { op: "set", group: "modes", id: "clans", key, value: 600 })), b.room.send("match", { mode: "clans", level: "mountain", botCount: 3 })`);
  await page.getByRole("button", { name: "Start match" }).focus();
  await press(page, B); await press(page, A);
  await page.locator("#menu").waitFor({ state: "hidden", timeout: 20_000 });
  await shot("card");
  await expect.poll(() => game("b.state.phase"), { timeout: 40_000 }).toBe("playing");
  await expect.poll(() => page.locator(".gh-line").textContent()).toMatch(/hold ZR/i);
  await shot("start");

  // Walking half as far goes slower, and the right stick aims on its own.
  await sticks(0, 0, 0, -1);
  expect(await game<number>("Math.atan2(b.aim().y - me.y, b.aim().x - me.x)")).toBeCloseTo(-Math.PI / 2, 0);
  const side = await game<number>("me.x < b.known().w / 2 ? 1 : -1"), x = await game<number>("me.x");
  await sticks(side, 0, 0, 0);
  await expect.poll(async () => Math.abs(await game<number>("me.x") - x)).toBeGreaterThan(0.8);
  // Digs where you walk until something comes out of the rock.
  const before = await game<string>("b.known().cells.join()");
  await hold(page, ZR);
  await expect.poll(() => game<string>("b.known().cells.join()"), { timeout: 20_000 }).not.toBe(before);
  await shot("dig");
  await hold(page); await sticks(0, 0, 0, 0);
  const zoom = await game<number>("b.view.zoom"); await press(page, ZOOM);
  expect(await game<number>("b.view.zoom")).toBeGreaterThan(zoom);
  await press(page, B); await expect.poll(() => game<number>("me.dashCd")).toBeGreaterThan(0);

  // The wheel: point, and take it. ZR does that, and the press does not dig or place.
  await page.evaluate(() => { const w = window as any; w.sent = []; const push = w.breach.acts.push.bind(w.breach.acts); w.breach.acts.push = (...a: any[]) => { w.sent.push(...a); return push(...a); }; });
  await press(page, TOP); await page.locator(".wheel").waitFor();
  await sticks(0, 0, 0.1, 1); await sticks(0, 0, 0, 0);
  await expect.poll(() => page.locator(".slice.over").count()).toBe(1); await shot("wheel");
  await press(page, B); await page.locator(".wheel").waitFor({ state: "hidden" });
  await game(`b.choose("barricade")`); await drawn(page); await shot("build");
  await press(page, ZR); expect(await game("window.sent.length")).toBe(1);
  await press(page, ZL); expect(await page.locator("body.placing").count()).toBe(0);

  // The bow and the bomb.
  await page.evaluate(() => { const b = (window as any).breach, me = b.state.players.get(b.me); setInterval(() => { me.bow = 2; me.bombs = 3; }, 4); });
  await sticks(0, 0, side * 0.8, 0.3); await hold(page, ZL, R); await drawn(page);
  expect(await game("[b.held.has('shoot'), b.held.has('bomb')]")).toEqual([true, true]); await shot("aim");
  await hold(page); await sticks(0, 0, 0, 0);

  // Hit: the controller shakes. Then a ghost picks somebody of its clan.
  const shakes = await page.evaluate(() => window.pad.shakes);
  await game("b.fx({ k: 'hit', id: b.me, by: '', x: me.x, y: me.y })");
  expect(await page.evaluate(() => window.pad.shakes)).toBeGreaterThan(shakes);
  await page.evaluate(() => { const b = (window as any).breach, me = b.state.players.get(b.me); setInterval(() => { me.alive = false; me.back = 9; }, 1); });
  await page.locator("#spirits button.on").waitFor(); await shot("ghost");
  await page.waitForTimeout(700); await press(page, A);
  await expect.poll(() => game("window.sent.some((a) => a.act >= 32)")).toBe(true);
  expect(errors).toEqual([]);
});
