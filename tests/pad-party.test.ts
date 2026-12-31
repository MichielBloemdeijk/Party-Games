import type { Frame, Page } from "playwright-core";
import { afterAll, beforeAll, expect, test } from "vitest";
import { A, B, drawn, hold, press, PLUS, pretendPad, R } from "../scripts/pretend-pad.ts";
import { openSite, testBrowser, visit } from "../scripts/site.ts";

interface Party { room: { send(type: string, message: unknown): void }; state: { phase: string; setup: string }; seen(): { stage: string; votes: Record<string, number>; go: string[] } | null }
declare const party: Party;

const browser = await testBrowser("low"), DOWN = 13, RIGHT = 15;
let site: Awaited<ReturnType<typeof openSite>>;
beforeAll(async () => { if (browser) site = await openSite(["party", "elastic", "heist", "walk"], { practice: false }); }, 60_000);
afterAll(async () => { await browser?.close(); await site?.close(); });

async function open(): Promise<Page> {
  const device = await browser!.newContext({ viewport: { width: 1100, height: 640 } }); await device.addInitScript(pretendPad);
  return (await visit(device, `${site.url}/party`)).page;
}
const chosen = (page: Page) => page.evaluate(() => { const e = document.activeElement as HTMLElement; return `${e.className} ${e.ariaLabel ?? e.innerText}`; });

// One party for both, so the tournament is before the match.
test.skipIf(!browser)("a controller makes a tournament, votes, plays the round and goes on", { timeout: 240_000 }, async ({ onTestFinished }) => {
  const page = await open(); onTestFinished(() => page.context().close());
  const stage = () => page.evaluate(() => party.seen()?.stage), setup = () => page.evaluate(() => JSON.parse(party.state.setup || "null"));

  // ---- the window of the tournament, over the lobby
  await page.evaluate(() => { for (const [key, value] of [["vote", 60], ["round", 12], ["points", 60]]) party.room.send("content", { op: "set", group: "world", id: "main", key, value }); party.room.send("order", { k: "tournament", op: "open" }); });
  await page.locator(".tourney[open]").waitFor(); await drawn(page);
  await press(page, R);
  expect(await page.locator(".tourney nav [aria-pressed=true]").innerText()).toMatch(/teams/i);
  await press(page, 4);
  for (let i = 0; i < 12 && !/^\s*Add /.test(await chosen(page)); i++) await press(page, DOWN);
  expect(await chosen(page)).toMatch(/Add /);
  await page.screenshot({ path: "test-results/pad-party-tournament.png" });
  await press(page, A);
  // Some games ask for a mode or a map first.
  const pick = page.locator(".cup-pick[open]");
  if (await pick.isVisible()) {
    await press(page, B); await pick.waitFor({ state: "hidden" }); expect(await chosen(page)).toMatch(/Add /);
    await press(page, A); await pick.waitFor();
    for (let i = 0; i < 20 && !/gold/.test(await chosen(page)); i++) await press(page, DOWN);
    await press(page, A);
  }
  await expect.poll(async () => (await setup())?.games.length).toBe(1);
  await press(page, B);
  await page.locator(".tourney").waitFor({ state: "hidden" });

  // ---- a tournament with votes: the host changes the round with the controller
  await page.evaluate(() => { for (const m of [{ op: "open" }, { op: "voting", pick: "all", rounds: 2 }, { op: "start" }]) party.room.send("order", { k: "tournament", ...m }); });
  await expect.poll(stage, { timeout: 20_000 }).toBe("vote");
  await page.locator(".option", { hasText: "STOP" }).click();
  await expect.poll(stage, { timeout: 30_000 }).toBe("adjust");
  await page.getByRole("button", { name: "Change settings" }).waitFor(); await drawn(page);
  await press(page, RIGHT); await press(page, RIGHT);
  expect(await chosen(page)).toMatch(/Change settings/i);
  await press(page, A); await pick.waitFor(); await drawn(page);
  await press(page, B); await pick.waitFor({ state: "hidden" });
  expect(await stage()).toBe("adjust");
  await page.evaluate(() => party.room.send("match", { lobby: true }));
  await expect.poll(() => page.evaluate(() => party.state.phase)).toBe("lobby");

  // ---- a vote
  await page.getByRole("button", { name: /start/i }).first().click();
  await expect.poll(stage, { timeout: 20_000 }).toBe("vote");
  await page.locator(".option").first().waitFor(); await drawn(page);
  const votes = () => page.evaluate(() => Object.keys(party.seen()!.votes).length);
  await press(page, PLUS); await page.locator("#menu").waitFor();
  await press(page, B); await page.locator("#menu").waitFor({ state: "hidden" });
  await press(page, RIGHT); await press(page, RIGHT);
  expect(await chosen(page)).toMatch(/^option/);
  await page.screenshot({ path: "test-results/pad-party-vote.png" });
  await press(page, A);
  await page.locator(".option.on").waitFor(); expect(await votes()).toBeGreaterThan(0);

  // ---- the round has the controller
  await page.locator("#round.in").waitFor({ timeout: 60_000 });
  const round = (await (await page.$("#round"))!.contentFrame()) as Frame;
  const press2 = async (b: number) => { for (const down of [[b], []]) { await round.evaluate((d) => { window.pad.down = d; }, down); await round.evaluate(async () => { for (let i = 0; i < 4; i++) await new Promise(requestAnimationFrame); }); } };
  await round.evaluate(() => { window.heard.length = 0; });
  await press2(B);
  expect(await round.evaluate(() => [document.body.classList.contains("pad"), window.heard.some((h) => h.startsWith("keydown"))])).toEqual([true, true]);
  await page.screenshot({ path: "test-results/pad-party-round.png" });

  // ---- the points
  await expect.poll(stage, { timeout: 90_000 }).toBe("points");
  await page.locator("#dock .big").waitFor({ timeout: 20_000 }); await hold(page); await drawn(page);
  for (let i = 0; i < 4 && !await page.evaluate(() => party.seen()!.stage !== "points" || party.seen()!.go.length > 0); i++) { await press(page, A); await page.waitForTimeout(300); }
  await expect.poll(stage, { timeout: 20_000 }).not.toBe("points");
});
