import { afterAll, beforeAll, expect, onTestFinished, test } from "vitest";
import type { Page } from "playwright-core";
import { openSite, testBrowser, visit } from "../scripts/site.ts";

// Teams, modes that are one card, and several matches in the lobby, in the Edge or Chrome of this PC. Pictures go to test-results/.
const browser = await testBrowser();
let site: Awaited<ReturnType<typeof openSite>>, url = "";
beforeAll(async () => { if (browser) ({ url } = site = await openSite(["breach", "crumble", "race", "splat"], { practice: false, places: true })); }, 60_000);
afterAll(async () => { await browser?.close(); await site?.close(); });

const seen = (page: Page, game: string) => page.evaluate((g) => { const w = (window as any)[g], s = w?.state; return s?.players?.size ? { split: s.split, mode: s.mode, level: s.level, random: s.random, planIndex: s.planIndex, plan: s.plan, phase: s.phase, teams: Object.fromEntries([...s.players.values()].filter((p: any) => !p.bot).map((p: any) => [p.name, p.team])) } : null; }, game);
const teamsOf = (page: Page) => page.locator("#menu .side .pick-one", { hasText: "Teams" });
async function two(game: string) {
  const people = await Promise.all(["ann", "bob"].map(async (name) => {
    const device = await browser!.newContext({ viewport: { width: 1280, height: 720 } });
    onTestFinished(() => device.close());
    await device.addInitScript((n) => localStorage.setItem("name", n), name);
    return device;
  }));
  const ann = await visit(people[0], `${url}/${game}?as=ann`); await expect.poll(() => seen(ann.page, game), { timeout: 40_000 }).toBeTruthy();
  const bob = await visit(people[1], `${url}/${game}?as=bob`); await expect.poll(async () => Object.keys((await seen(bob.page, game))?.teams ?? {}).length, { timeout: 40_000 }).toBe(2);
  return { ann, bob };
}

test.skipIf(!browser)("teams are chosen in the lobby, nothing is ever blocked, and they come along to another game", { timeout: 240_000 }, async () => {
  const { ann, bob } = await two("breach");
  // Everybody sees it, and only the host can press it.
  expect(await teamsOf(bob.page).textContent()).toContain("2");
  expect(await teamsOf(bob.page).getByRole("button").count()).toBe(0);
  expect(await teamsOf(ann.page).getByRole("button").allTextContents()).toEqual(["2", "3", "4"]);
  await teamsOf(ann.page).getByRole("button", { name: "4" }).click();
  await expect.poll(async () => (await seen(bob.page, "breach"))?.split).toBe(4);
  await bob.page.getByRole("button", { name: "Join Yellow" }).click();
  await ann.page.getByRole("button", { name: "Join Green" }).click();
  await expect.poll(async () => Object.values((await seen(ann.page, "breach"))!.teams).sort()).toEqual([3, 4]);
  await ann.page.waitForTimeout(700); await ann.page.screenshot({ path: "test-results/teams-breach.png" });

  /** The host takes everybody to another game. */
  const travel = async (from: string, to: string) => {
    if (!await ann.page.locator("#menu .picker").isVisible()) await ann.page.locator("#menu .gname").click();
    await ann.page.locator("#menu .pick-step").first().click();
    await ann.page.locator(`#menu .picker .pic[data-id="${to}"]`).click();
    for (const p of [ann.page, bob.page]) await expect.poll(async () => Object.keys((await seen(p, to).catch(() => null))?.teams ?? {}).length, { timeout: 60_000, message: `${from} to ${to}` }).toBe(2);
    // On a busy computer Bob can be there first, and then he is the host. On this PC Ann can take that back.
    const back = ann.page.getByRole("button", { name: "Take back host" }); await ann.page.waitForTimeout(400);
    if (await back.isVisible()) { await back.click(); await back.waitFor({ state: "hidden" }); }
  };
  await travel("breach", "crumble");
  // KO Race is one card, with and without teams. With four of them it is the one with teams.
  await expect.poll(async () => { const s = (await seen(ann.page, "crumble"))!; return [s.split, s.mode, Object.values(s.teams).sort()]; }, { timeout: 20_000 }).toEqual([4, "teamkorace", [3, 4]]);
  const card = (id: string) => ann.page.locator(`#menu .pic[data-id="${id}"]`);
  // The host goes on with the modes.
  await expect.poll(async () => { if (await card("korace").isVisible()) return true; const ticket = ann.page.locator("#menu button.ticket"); if (await ticket.isVisible()) await ticket.click(); return false; }, { timeout: 20_000 }).toBe(true);
  expect(await ann.page.locator("#menu .picker .pic").evaluateAll((all) => all.map((e) => (e as HTMLElement).dataset.id))).toEqual(["practice", "laststanding", "korace", "shootout", "lastgun", "range"]);
  await ann.page.waitForTimeout(900); await ann.page.screenshot({ path: "test-results/teams-modes.png" });
  // Something without teams can always be chosen. The teams come back with the next one that has them.
  await card("practice").click(); await expect.poll(async () => { const s = (await seen(ann.page, "crumble"))!; return [s.mode, s.split]; }).toEqual(["practice", 0]);
  await ann.page.locator("#menu .pick-step", { hasText: "Mode" }).click(); await card("shootout").click();
  await expect.poll(async () => { const s = (await seen(ann.page, "crumble"))!; return [s.mode, s.split]; }).toEqual(["teamshootout", 4]);
  await ann.page.locator("#menu .back").first().click();
  await teamsOf(ann.page).getByRole("button", { name: "None" }).click();
  await expect.poll(async () => { const s = (await seen(bob.page, "crumble"))!; return [s.mode, s.split]; }).toEqual(["shootout", 1]);
  await teamsOf(ann.page).getByRole("button", { name: "4" }).click();
  await expect.poll(async () => (await seen(ann.page, "crumble"))!.mode).toBe("teamshootout");

  // A game without teams plays as it always does, and the one after that has them again.
  await travel("crumble", "race");
  await expect.poll(async () => (await seen(ann.page, "race"))!.split).toBe(0);
  await ann.page.waitForTimeout(900); await ann.page.screenshot({ path: "test-results/teams-race.png" });
  await travel("race", "breach");
  await expect.poll(async () => { const s = (await seen(bob.page, "breach"))!; return [s.split, Object.values(s.teams).sort()]; }, { timeout: 20_000 }).toEqual([4, [3, 4]]);
  expect([...ann.errors, ...bob.errors]).toEqual([]);
});

test.skipIf(!browser)("only teams that a map has room for can be chosen, and friends can look at everything", { timeout: 120_000 }, async () => {
  const { ann, bob } = await two("splat"), now = async () => { const s = (await seen(ann.page, "splat"))!; return [s.mode, s.split, s.random === "on" ? "random" : s.level]; };
  // Every place in Splat has two sides.
  expect(await teamsOf(ann.page).getByRole("button").allTextContents()).toEqual(["None", "2"]);
  await teamsOf(ann.page).getByRole("button", { name: "2" }).click(); await expect.poll(now).toEqual(["teamsplat", 2, "random"]);
  await ann.page.locator("#menu button.shot").click(); await ann.page.locator('#menu .pic[data-id="castle"]').click();
  await expect.poll(now).toEqual(["teamsplat", 2, "castle"]);
  // The last list closes by itself.
  await ann.page.locator("#menu .picker").waitFor({ state: "hidden" });
  // Big Battle has a place of its own, and the map is free again for the next one.
  await ann.page.locator("#menu button.ticket").click(); await ann.page.locator('#menu .pic[data-id="battle"]').click(); await expect.poll(async () => (await seen(ann.page, "splat"))!.level).toBe("paintburg");
  // Bob sees what there is, but his taps change nothing.
  await bob.page.locator("#menu button.ticket").click(); await bob.page.locator('#menu .pic[data-id="flags"]').click();
  await expect.poll(() => bob.page.locator("#menu .tell").textContent()).toContain("Only ann can choose");
  await bob.page.waitForTimeout(300); expect((await now())[0]).toBe("battle"); await bob.page.screenshot({ path: "test-results/friend-looks.png" });
  expect([...ann.errors, ...bob.errors]).toEqual([]);
});

test.skipIf(!browser).each([["on a computer", 1280, 720], ["upright", 360, 740], ["sideways", 740, 360]])("several matches after each other, %s", { timeout: 120_000 }, async (name, width, height) => {
  const touch = name !== "on a computer", device = await browser!.newContext({ viewport: { width, height }, hasTouch: touch, isMobile: touch }); onTestFinished(() => device.close());
  const { page, errors } = await visit(device, `${url}/crumble?as=plan${width}`), card = page.locator("#menu .now"), plan = async () => JSON.parse((await seen(page, "crumble"))!.plan) as { mode: string; level: string }[];
  const press = (what: ReturnType<Page["locator"]>) => (touch ? what.tap() : what.click()), back = page.locator("#menu .back").first();
  await page.evaluate(() => (window as any).crumble.room.send("match", { plan: [], mode: "korace", split: 0, random: true })); await expect.poll(plan).toEqual([]);
  // One more, and at once you choose what it is.
  await press(card.getByRole("button", { name: "One more match after this" })); await page.locator("#menu .picker").waitFor();
  await press(page.locator('#menu .pic[data-id="laststanding"]')); await press(page.locator('#menu .pic[data-id="donut"]')); await page.locator("#menu .picker").waitFor({ state: "hidden" });
  await expect.poll(async () => (await plan()).map((r) => [r.mode, r.level])).toEqual([["korace", ""], ["laststanding", "donut"]]);
  for (let i = 0; i < 4; i++) { await press(card.getByRole("button", { name: "One more match after this" })); await page.locator("#menu .picker").waitFor(); await press(back); await page.locator("#menu .picker").waitFor({ state: "hidden" }); }
  await expect.poll(async () => (await plan()).length).toBe(6);
  await press(card.getByRole("button", { name: /^Match 6/ })); await page.waitForTimeout(500); await page.screenshot({ path: `test-results/matches-${width}.png` });
  expect(await card.locator(".drop").evaluate((e) => { const r = e.getBoundingClientRect(), row = e.closest(".row")!.getBoundingClientRect(); return !row.width || (r.left >= row.left && r.right <= row.right + 1); })).toBe(true);
  // The one you look at is always in sight, and what isn't is counted.
  await page.evaluate(() => (window as any).crumble.room.send("match", { turn: 0 })); await expect.poll(async () => (await seen(page, "crumble"))!.planIndex).toBe(0); await page.waitForTimeout(300);
  const out = await card.locator(".row").evaluate((row) => { const r = row.getBoundingClientRect(); return !r.width ? 0 : [...row.querySelectorAll(".nr")].filter((e) => e.getBoundingClientRect().right > r.right + 2).length; });
  if (touch) expect(out).toBeGreaterThan(0); expect(await card.locator(".rest").evaluate((e: HTMLElement) => (e.hidden ? "" : e.textContent))).toBe(out ? `${out} more ›` : "");
  await press(card.getByRole("button", { name: "Remove match 1" })); await expect.poll(async () => (await plan()).length).toBe(5); expect((await seen(page, "crumble"))!.mode).toBe("laststanding");
  await page.getByRole("button", { name: "Start all 5" }).waitFor();
  expect(errors).toEqual([]);
});
