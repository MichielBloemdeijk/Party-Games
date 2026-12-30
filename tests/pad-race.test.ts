import type { Page } from "playwright-core";
import { afterAll, beforeAll, test } from "vitest";
import { A, B, PLUS, R, press, pretendPad } from "../scripts/pretend-pad.ts";
import { openSite, testBrowser, visit } from "../scripts/site.ts";

const browser = await testBrowser("low"), RIGHT = 15, DOWN = 13;
let site: Awaited<ReturnType<typeof openSite>>;
beforeAll(async () => { if (browser) site = await openSite(["race"], { practice: false }); }, 60_000);
afterAll(async () => { await browser?.close(); await site?.close(); });

const race = <T>(page: Page, what: string) => page.evaluate(what) as Promise<T>;
const chosen = (page: Page) => page.evaluate(() => { const e = document.activeElement as HTMLElement; return e === document.body ? "" : e.ariaLabel || e.textContent || ""; });
/** A window slides in, and only then there is something to choose in it. */
const settled = async (page: Page, button: number) => { await press(page, button); await page.waitForTimeout(700); };

test.skipIf(!browser)("plays Whoosh with a controller: a cup, a car, the rules and the pause menu", { timeout: 240_000 }, async ({ expect, onTestFinished }) => {
  const device = await browser!.newContext({ viewport: { width: 1280, height: 720 } }); onTestFinished(() => device.close());
  await device.addInitScript(pretendPad);
  const { page, errors } = await visit(device, site.url + "/race?as=pad");
  const open = async (selector: string) => { await page.locator(selector).first().focus(); await settled(page, A); };

  // A Grand Prix is a whole cup, and R goes on to the cups.
  await open("#menu button.ticket");
  await settled(page, R);
  await expect.poll(() => chosen(page)).toContain("One Day Cup");
  await settled(page, RIGHT); await settled(page, A);
  await expect.poll(() => race<string>(page, "window.race.state.level")).toBe(await race<string>(page, "Object.keys(window.race.content().levels)[4]"));
  // The last list closes by itself, and you are back on the card.
  await page.locator("#menu .picker").waitFor({ state: "hidden" });
  await expect.poll(() => page.evaluate(() => !!document.activeElement?.closest("#menu .now"))).toBe(true);

  // Another car, and B goes back to the button that opened the page.
  await open("#menu .self.gear");
  await settled(page, RIGHT); await settled(page, A);
  await expect.poll(() => race<string>(page, "window.race.state.players.get(window.race.me).cls")).toBe(await race<string>(page, "Object.keys(window.race.content().classes)[1]"));
  await settled(page, B);
  expect(await page.evaluate(() => !!document.activeElement?.matches(".self.gear"))).toBe(true);

  // Next goes through the rules, and on the last card the choice is on the button that closes them.
  await open("#menu button[aria-label='How to play']");
  for (let i = 0; i < 4 && await page.locator("#help .next").isVisible(); i++) await settled(page, A);
  await expect.poll(() => chosen(page)).toBe("Got it");
  await settled(page, A);
  await page.locator("#help").waitFor({ state: "hidden" });

  await page.evaluate(() => (window as any).race.room.send("match", { mode: "grandprix", practice: "never", start: true }));
  // + pauses. While the menu is open the stick is for the menu and the car gets none of it.
  await page.waitForFunction(() => (window as any).race.state.stage === "race", undefined, { timeout: 60_000 });
  await settled(page, PLUS);
  await expect.poll(() => chosen(page)).toBe("Resume");
  await page.evaluate(() => { window.pad.axes = [1, 0, 0, 0]; }); await page.waitForTimeout(400);
  expect(await race<number>(page, "window.race.input.data.steer")).toBe(0);
  await page.evaluate(() => { window.pad.axes = [0, 0, 0, 0]; });
  await settled(page, DOWN); await settled(page, B);
  await expect.poll(() => race<boolean>(page, "window.race.menu.visible")).toBe(false);
  expect(errors).toEqual([]);
});
