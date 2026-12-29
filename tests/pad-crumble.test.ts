import { afterAll, beforeAll, test } from "vitest";
import { A, B, drawn, heard, hold, PLUS, press, pretendPad, R } from "../scripts/pretend-pad.ts";
import { openSite, testBrowser, visit } from "../scripts/site.ts";

const X = 2, Y = 3, L = 4, ZL = 6, ZR = 7;
const browser = await testBrowser("low");
let site: Awaited<ReturnType<typeof openSite>>;
beforeAll(async () => { if (browser) site = await openSite(["crumble"], { practice: false }); }, 60_000);
afterAll(async () => { await browser?.close(); await site?.close(); });

test.skipIf(!browser)("Crumble is played with a controller", { timeout: 150_000 }, async ({ expect, onTestFinished }) => {
  const device = await browser!.newContext({ viewport: { width: 1280, height: 720 } });
  onTestFinished(() => device.close());
  await device.addInitScript(pretendPad);
  const { page, errors } = await visit(device, `${site.url}/crumble`), select = page.locator("#select"), shot = (name: string) => page.screenshot({ path: `test-results/crumble-pad-${name}.png` });
  const sticks = async (...axes: number[]) => { await page.evaluate((a) => { window.pad.axes = a; }, axes); await drawn(page); };
  /** What the server knows about you. */
  const self = () => page.evaluate(() => { const g = (window as any).crumble, p = g.state.players.get(g.room.sessionId) ?? [...g.state.players.values()].find((o: any) => !o.bot); return { phase: g.state.phase as string, cls: p.cls as string, x: p.x as number, aim: p.aim as number, ammo: p.a.ammo as number, bomb: p.b.cd as number, wall: p.barrierCd as number, dash: p.dashCd as number, alive: p.alive && p.fall === 0 }; });
  const chosen = () => page.evaluate(() => { const e = document.activeElement as HTMLElement; return e.closest("#select") ? e.className : ""; });

  // From the lobby the fighters open over the menu, and only they listen to the controller.
  await page.getByRole("button", { name: "Start match" }).focus();
  await press(page, B);
  await page.evaluate(() => { (window as any).crumble.select.open = true; }); await drawn(page);
  const was = (await self()).cls;
  await press(page, A); expect(await chosen()).toContain("on");
  await sticks(1, 0, 0, 0); await sticks(0, 0, 0, 0); expect(await chosen()).not.toContain("on");
  await shot("select");
  await press(page, A); await expect.poll(async () => (await self()).cls).not.toBe(was);
  await drawn(page); await press(page, A); await select.waitFor({ state: "hidden" });
  expect((await self()).phase).toBe("lobby");
  // Back to the fighter with a bomb and a wall.
  const first = await page.evaluate(() => { const g = (window as any).crumble, c = g.content().classes, id = Object.keys(c).find((k) => c[k].secondary && c[k].barrierMax > 0)!; g.room.send("profile", { cls: id }); return id; });
  await expect.poll(async () => (await self()).cls).toBe(first);

  await page.getByRole("button", { name: "Start match" }).focus(); await press(page, A);
  // Whatever comes before the match: + says ready.
  await expect.poll(async () => { const { phase } = await self(); if (phase === "countdown" && await select.isVisible()) await press(page, PLUS); return phase; }, { timeout: 60_000 }).toBe("playing");
  await drawn(page); await heard(page);

  await sticks(0, 0, 0, -1);
  await expect.poll(async () => (await self()).aim).toBeCloseTo(-Math.PI / 2, 1);
  await sticks(0.5, 0, 0.6, 0); await shot("aim"); await sticks(0, 0, 0, -1);
  await hold(page, ZL); await expect.poll(async () => (await self()).bomb).toBeGreaterThan(0); await hold(page);
  await hold(page, R); await expect.poll(async () => (await self()).wall).toBeGreaterThan(0); await hold(page);
  await shot("play");
  // Without the right stick you look where you walk.
  await sticks(0, 0, 0, 0);
  await sticks(-0.6, 0, 0, 0);
  await expect.poll(async () => Math.abs((await self()).aim)).toBeCloseTo(Math.PI, 1);
  await sticks(0, 0, 0, 0);
  await heard(page);
  await press(page, ZR); await press(page, X); await press(page, L);
  expect((await heard(page)).filter((k) => k.startsWith("keydown"))).toEqual(["keydown MouseLeft", "keydown KeyR", "keydown Space"]);
  await expect.poll(async () => (await self()).dash).toBeGreaterThan(0);
  expect((await page.locator(".gh-acts").innerText()).toUpperCase()).toMatch(/ZR[^]*ZL[^]*\bR\b[^]*\bB\b/);

  // The fighters during a match: B goes back, and the game did not hear it.
  await press(page, Y); await select.waitFor(); await heard(page);
  await press(page, B); await select.waitFor({ state: "hidden" });
  expect(await heard(page)).toEqual([]);
  await press(page, PLUS); await page.locator("#menu").waitFor();
  await sticks(0, 1, 0, 0); await sticks(0, 0, 0, 0); await press(page, A);
  await expect.poll(() => page.locator("#help").innerText()).toContain("Right stick"); await shot("help");
  expect(errors).toEqual([]);
});
