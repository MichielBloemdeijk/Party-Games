import type { Page } from "playwright-core";
import { afterAll, beforeAll, expect, test } from "vitest";
import { A, B, drawn, hold, PLUS, press, pretendPad, R } from "../scripts/pretend-pad.ts";
import { openSite, testBrowser, visit } from "../scripts/site.ts";
import { ringTo } from "./pad-ring.ts";

const browser = await testBrowser("low"), Y = 2, X = 3, DOWN = 13, ZR = 7;
let site: Awaited<ReturnType<typeof openSite>>;
beforeAll(async () => { if (browser) site = await openSite(["flare", "crumble"], { practice: false }); }, 60_000);
afterAll(async () => { await browser?.close(); await site?.close(); });

async function start(as: string, mode: string): Promise<{ page: Page; errors: string[]; close(): Promise<void> }> {
  const device = await browser!.newContext({ viewport: { width: 1280, height: 720 } });
  await device.addInitScript(pretendPad);
  const { page, errors } = await visit(device, `${site.url}/flare?as=${as}`);
  // The match of the test before this one can still be going on.
  if (await page.evaluate(() => (window as any).flare.state.phase !== "lobby")) await page.evaluate(() => (window as any).flare.room.send("match", { lobby: true }));
  await page.waitForFunction(() => (window as any).flare.state.phase === "lobby");
  await page.evaluate((mode) => (window as any).flare.room.send("match", { mode, botCount: 3, start: true }), mode);
  await page.waitForFunction(() => (window as any).flare.state.phase !== "lobby");
  // On the card + means ready.
  await press(page, PLUS); await page.screenshot({ path: `test-results/pad-flare-${mode}-card.png` });
  // Before the card is there + opens the menu, and B closes that.
  await expect.poll(async () => { if (await page.locator("#menu").isVisible()) await press(page, B); return page.locator("#menu").isVisible(); }).toBe(false);
  await page.waitForFunction(() => (window as any).flare.plan(), undefined, { timeout: 30_000 });
  return { page, errors, close: () => device.close() };
}
const shot = (page: Page, name: string) => page.screenshot({ path: `test-results/pad-flare-${name}.png` });
const chosen = (page: Page) => page.evaluate(() => { const e = document.activeElement as HTMLElement; return e === document.body ? "" : `${e.className} ${e.innerText}`.toLowerCase(); });
/** Goes to a button with the arrows like somebody who looks at it: first the way that is furthest. */
async function go(page: Page, button: string): Promise<void> {
  const past: string[] = [];
  for (let i = 0; i < 14; i++) {
    const way = await page.evaluate((button) => {
      const to = document.querySelector(button)!, now = document.activeElement!; if (to === now) return null;
      const a = (now === document.body ? document.getElementById("pad-ring")! : now).getBoundingClientRect(), b = to.getBoundingClientRect(), dx = b.x + b.width / 2 - a.x - a.width / 2, dy = b.y + b.height / 2 - a.y - a.height / 2;
      return [Math.abs(dx), Math.abs(dy), dx < 0 ? 14 : 15, dy < 0 ? 12 : 13];
    }, button);
    if (!way) return;
    const flat = way[0] > way[1], before = await chosen(page);
    await press(page, way[flat ? 2 : 3]); if (await chosen(page) === before) await press(page, way[flat ? 3 : 2]);
    past.push(await chosen(page));
  }
  throw new Error(`${button} is not chosen, but: ${JSON.stringify(past)}`);
}

test.skipIf(!browser)("plays Burning Suns with a controller: fleets, the shop, undo, Done and the film", { timeout: 150_000 }, async ({ expect, onTestFinished }) => {
  const { page, errors, close } = await start("pad", "suns"); onTestFinished(close);
  await page.waitForTimeout(1500);
  const plan = () => page.evaluate(() => { const p = (window as any).flare.plan(); return { moves: p.moves.length as number, energy: p.energy as number, locked: p.locked as boolean }; }), at = (what: string) => `(() => { const f = window.flare, i = ${what}; return f.view.project(i, 0.2); })()`;
  // The nearest free star that the game lets you choose now: fleets go over lanes, so the nearest one can be too far.
  const free = `(() => { const v = f.seen(), o = f.seat(), from = f.fresh()[0], able = f.able(); let best = -1, d = 1e9; v.owners.forEach((w, k) => { if (!w && able.includes(k) && f.state.land[k] && f.state.land[k] !== 4 && f.distance(from, k) < d) { const p = f.view.project(k); if (p.y < 540 && p.y > 120) { d = f.distance(from, k); best = k; } } }); return best; })()`;
  // The ring lands on your fleet, and A picks it. Then a star next to it.
  await ringTo(page, at("f.fresh()[0]"));
  await shot(page, "ring"); await press(page, A);
  await page.waitForTimeout(700); await shot(page, "picked");
  await page.evaluate((code) => { Object.assign(window, { goal: new Function("f", `return ${code}`)((window as any).flare) }); }, free);
  await ringTo(page, at("window.goal")); await press(page, A);
  await expect.poll(async () => (await plan()).moves).toBe(1);
  // Y takes it back.
  await press(page, Y); await expect.poll(async () => (await plan()).moves).toBe(0);
  // Down to the shop, and with the ring to a place for it.
  await go(page, "#bar .item"); await shot(page, "shop");
  const { energy } = await plan(); await press(page, A); expect(await chosen(page)).toBe("");
  await page.evaluate((code) => { Object.assign(window, { goal: new Function("f", `return ${code}`)((window as any).flare) }); }, free);
  await ringTo(page, at("window.goal")); await shot(page, "place"); await press(page, A);
  await expect.poll(async () => (await plan()).energy).toBeLessThan(energy);
  await press(page, B);
  // X goes to the next fleet and takes the ring along, and ZR comes closer.
  await press(page, X); await drawn(page);
  const far = await page.evaluate(() => (window as any).flare.view.goal.d); await hold(page, ZR); await drawn(page); await drawn(page); await hold(page);
  expect(await page.evaluate(() => (window as any).flare.view.goal.d)).toBeLessThan(far);
  await press(page, R); await page.waitForFunction(() => (window as any).flare.replay.active, undefined, { timeout: 60_000 });
  await page.waitForTimeout(700); await shot(page, "film");
  await press(page, X); await expect.poll(() => page.evaluate(() => (window as any).flare.replay.active)).toBe(false);
  // Until there are cards: they are above the shop.
  for (let i = 0; i < 5 && !await page.locator("#hand").isVisible(); i++) { await page.waitForFunction(() => { const f = (window as any).flare; return f.plan() && !f.plan().locked && !f.replay.active; }, undefined, { timeout: 60_000 }); if (await page.locator("#hand").isVisible()) break; await press(page, R); await page.waitForFunction(() => (window as any).flare.replay.active, undefined, { timeout: 60_000 }); await press(page, X); await page.waitForTimeout(500); }
  await page.waitForTimeout(500); await go(page, "#hand .fl-card"); await shot(page, "cards"); await press(page, A);
  await expect.poll(() => page.evaluate(() => { const p = (window as any).flare.plan(); return !!p.card || !!document.querySelector("#hand.aiming"); })).toBe(true);
  expect(errors).toEqual([]);
});

test.skipIf(!browser)("plays a campaign with a controller: its card, its windows, and the game in the middle has it for itself", { timeout: 240_000 }, async ({ expect, onTestFinished }) => {
  const { page, errors, close } = await start("camp", "evening"); onTestFinished(close);
  await page.waitForTimeout(800);
  await go(page, "#hud .wide.main"); await shot(page, "campaign"); await press(page, A);
  await press(page, B); await page.evaluate(() => [...document.querySelectorAll("#hud button")].find((e) => e.textContent!.includes("Stars"))!.classList.add("t-stars")); await go(page, ".t-stars"); await press(page, A);
  await page.locator("#panel").waitFor(); await drawn(page); await press(page, DOWN); await shot(page, "window");
  expect(await page.evaluate(() => !!document.activeElement?.closest("#panel"))).toBe(true);
  await press(page, B); await page.locator("#panel").waitFor({ state: "hidden" });
  const stage = () => page.evaluate(() => (window as any).flare.camp.seen.stage as string);
  await expect.poll(async () => { if (await page.locator("#panel").isVisible()) await press(page, B); if (await stage() === "plan" && !await page.evaluate(() => (window as any).flare.plan()?.locked)) await press(page, R); return page.evaluate(() => document.activeElement?.id); }, { timeout: 120_000, interval: 1500 }).toBe("round");
  const inside = (await (await page.waitForSelector("#round")).contentFrame())!;
  await inside.waitForFunction(() => document.body.classList.contains("gh-on") || !!document.querySelector("#gh"), undefined, { timeout: 30_000 });
  await inside.evaluate(pretendPad); await inside.evaluate(() => { window.pad.down = [1]; });
  await expect.poll(() => inside.evaluate(() => document.body.classList.contains("pad"))).toBe(true);
  expect(await page.evaluate(() => document.getElementById("pad-ring")!.hidden)).toBe(true);
  // Back on the map the ring and the buttons are there again.
  await page.evaluate(() => (window as any).flare.camp.round.leave());
  await press(page, DOWN); await drawn(page); await shot(page, "back");
  expect(await page.evaluate(() => document.hasFocus() && document.activeElement?.tagName !== "IFRAME")).toBe(true);
  expect(errors).toEqual([]);
});
