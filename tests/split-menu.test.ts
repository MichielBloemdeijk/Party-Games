import { afterAll, beforeAll, expect, test } from "vitest";
import type { Page } from "playwright-core";
import { openSite, testBrowser, visit } from "../scripts/site.ts";

// The teams in the lobby, in the Edge or Chrome of this PC. Pictures go to test-results/.
const browser = await testBrowser();
let site: Awaited<ReturnType<typeof openSite>>, url = "";
beforeAll(async () => { if (browser) ({ url } = site = await openSite()); }, 60_000);
afterAll(async () => { await browser?.close(); await site?.close(); });

const seen = (page: Page, game: string) => page.evaluate((g) => { const w = (window as any)[g], s = w?.state; return s?.players?.size ? { split: s.split, mode: s.mode, phase: s.phase, teams: Object.fromEntries([...s.players.values()].filter((p: any) => !p.bot).map((p: any) => [p.name, p.team])) } : null; }, game);
const lobbyBar = (page: Page) => page.locator("#menu .what .split-bar"), pickerBar = (page: Page) => page.locator("#menu .picker .split-bar");

test.skipIf(!browser)("teams are chosen in the lobby, blank out what does not go with them, and come along to another game", { timeout: 240_000 }, async ({ onTestFinished }) => {
  const people = await Promise.all(["ann", "bob"].map(async (name) => {
    const device = await browser!.newContext({ viewport: { width: 1280, height: 720 } });
    onTestFinished(() => device.close());
    await device.addInitScript((n) => localStorage.setItem("name", n), name);
    return device;
  }));
  const ann = await visit(people[0], `${url}/breach?as=ann`);
  await expect.poll(() => seen(ann.page, "breach"), { timeout: 40_000 }).toBeTruthy();
  const bob = await visit(people[1], `${url}/breach?as=bob`);
  await expect.poll(async () => Object.keys((await seen(bob.page, "breach"))?.teams ?? {}).length, { timeout: 40_000 }).toBe(2);
  // Only the host can press them.
  expect(await lobbyBar(bob.page).getByRole("button", { name: "4 teams" }).isEnabled()).toBe(false);
  expect(await lobbyBar(ann.page).getByRole("button", { name: "Everybody for themselves" }).isEnabled()).toBe(false);
  await lobbyBar(ann.page).getByRole("button", { name: "4 teams" }).click();
  await expect.poll(async () => (await seen(bob.page, "breach"))?.split).toBe(4);
  await bob.page.getByRole("button", { name: "Join Yellow" }).click();
  await ann.page.getByRole("button", { name: "Join Green" }).click();
  const teams = Object.values((await seen(ann.page, "breach"))!.teams).length; expect(teams).toBe(2);
  await expect.poll(async () => Object.values((await seen(ann.page, "breach"))!.teams).sort()).toEqual([3, 4]);
  await ann.page.waitForTimeout(700); await ann.page.screenshot({ path: "test-results/teams-breach.png" });

  /** The host takes everybody to another game, as from the wall of games. */
  const travel = async (from: string, to: string, name: string) => {
    if (!await ann.page.locator("#menu .picker").isVisible()) await ann.page.locator("#menu button.ticket").click();
    const step = ann.page.locator("#menu .pick-step").first(); await step.click();
    await ann.page.locator("#menu .browse .game", { hasText: name }).first().click();
    await ann.page.locator("#menu .browse").getByRole("link", { name: "Go there" }).click();
    for (const p of [ann.page, bob.page]) await expect.poll(async () => Object.keys((await seen(p, to).catch(() => null))?.teams ?? {}).length, { timeout: 60_000, message: `${from} to ${to}` }).toBe(2);
    // On a busy computer Bob can be there first, and then he is the host. On this PC Ann can take that back.
    const back = ann.page.getByRole("button", { name: "Take back host" }); await ann.page.waitForTimeout(400);
    if (await back.isVisible()) { await back.click(); await back.waitFor({ state: "hidden" }); }
  };
  await travel("breach", "crumble", "Crumble");
  await expect.poll(async () => { const s = (await seen(ann.page, "crumble"))!; return [s.split, s.mode, Object.values(s.teams).sort()]; }).toEqual([4, "korace", [3, 4]]);
  // The host lands on the modes. The ones without teams are blank, and tell why.
  const card = (id: string) => ann.page.locator(`#menu .pic[data-id="${id}"]`);
  await expect.poll(async () => { if (await card("korace").isVisible()) return true; const ticket = ann.page.locator("#menu button.ticket"); if (await ticket.isVisible()) { await ticket.click(); await ann.page.locator("#menu .pick-step").nth(1).click(); } return false; }, { timeout: 20_000 }).toBe(true);
  expect(await ann.page.locator("#menu .pic.off").evaluateAll((all) => all.map((e) => (e as HTMLElement).dataset.id).sort())).toEqual(["korace", "lastgun", "laststanding", "practice", "range", "shootout"]);
  await ann.page.waitForTimeout(900); await ann.page.screenshot({ path: "test-results/teams-blank.png" });
  await card("laststanding").click();
  await expect.poll(() => ann.page.locator("#menu .tell").textContent()).toContain("This is played without teams. You chose 4 teams.");
  expect((await seen(ann.page, "crumble"))!.mode).toBe("korace");
  // The lobby says it too, and does not start.
  await ann.page.locator("#menu .back").first().click();
  await ann.page.getByRole("button", { name: "Pick a round" }).waitFor();
  await ann.page.waitForTimeout(900); await ann.page.screenshot({ path: "test-results/teams-clash.png" });
  await ann.page.evaluate(() => (window as any).crumble.room.send("match", { start: true }));
  await ann.page.waitForTimeout(400); expect((await seen(ann.page, "crumble"))!.phase).toBe("lobby");
  await ann.page.getByRole("button", { name: "Pick a round" }).click();
  await card("teamkorace").click();
  await expect.poll(async () => (await seen(ann.page, "crumble"))!.mode).toBe("teamkorace");
  await expect.poll(() => ann.page.locator("#menu .pick-step.clash").count()).toBe(0);
  // One button changes the teams for something that needs others.
  await card("korace").click(); await ann.page.getByRole("button", { name: "Play without teams" }).click();
  await expect.poll(async () => { const s = (await seen(ann.page, "crumble"))!; return [s.split, s.mode]; }).toEqual([1, "korace"]);
  await pickerBar(ann.page).getByRole("button", { name: "4 teams" }).click();
  await expect.poll(async () => (await seen(ann.page, "crumble"))!.split).toBe(4);

  // A game without teams plays as it always does, and the one after that has them again.
  await travel("crumble", "race", "Whoosh");
  await expect.poll(async () => (await seen(ann.page, "race"))!.split).toBe(0);
  await ann.page.waitForTimeout(900); await ann.page.screenshot({ path: "test-results/teams-race.png" });
  await travel("race", "breach", "Breach");
  await expect.poll(async () => { const s = (await seen(bob.page, "breach"))!; return [s.split, Object.values(s.teams).sort()]; }).toEqual([4, [3, 4]]);

  // On a phone.
  for (const [name, size] of [["upright", { width: 360, height: 740 }], ["sideways", { width: 740, height: 360 }]] as const) {
    await ann.page.setViewportSize(size); await ann.page.waitForTimeout(700);
    if (await ann.page.locator("#menu .picker").isVisible()) await ann.page.locator("#menu .back").first().click();
    await ann.page.waitForTimeout(500); await ann.page.screenshot({ path: `test-results/teams-phone-${name}.png` });
    await ann.page.locator("#menu button.ticket").click(); await ann.page.locator("#menu .pick-step").nth(1).click();
    await ann.page.waitForTimeout(700); await ann.page.screenshot({ path: `test-results/teams-phone-${name}-pick.png` });
  }
  expect([...ann.errors, ...bob.errors]).toEqual([]);
});
