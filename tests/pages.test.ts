import { afterAll, beforeAll, describe, expect, test, type TestContext } from "vitest";
import type { Locator, Page } from "playwright-core";
import { allGames, tables } from "../core/server/games.ts";
import { openSite, pageOf, testBrowser, visit } from "../scripts/site.ts";

// Opens every game in the Edge or Chrome of this PC. Pictures go to test-results/.
// Games are tested side by side, because every game has a room of its own. The tests of one game share that room, so those go in order.
// Tests that go side by side have to use the `expect` that they get for expect.poll.
const browser = await testBrowser(), inOrder = (name: string, run: (t: TestContext) => Promise<void>, timeout: number) => test.skipIf(!browser)(name, { concurrent: false, timeout }, run);
// The war has the most to test, so it starts first.
const all = [...allGames, ...Object.keys(tables)].sort((a, b) => Number(b === "war") - Number(a === "war"));
let site: Awaited<ReturnType<typeof openSite>>, url = "";

beforeAll(async () => { if (browser) ({ url } = site = await openSite()); }, 60_000);
afterAll(async () => { await browser?.close(); await site?.close(); });

/** Closes the help and ends a war that a test before this one left behind, so that this page can start its own. */
async function calm(page: Page, expect: TestContext["expect"]): Promise<void> {
  const quick = { timeout: 3000 }, tap = async (what: Locator) => { if (await what.isVisible()) await what.tap(quick).catch(() => {}); };
  await expect.poll(async () => {
    await tap(page.locator("#help .close"));
    // Ending it is behind the cog of the host.
    if (await page.getByRole("button", { name: "Join match" }).isVisible() && !await page.getByRole("button", { name: "End match for everyone" }).isVisible() && !await page.getByRole("button", { name: "Sure? Press again" }).isVisible()) await tap(page.getByRole("button", { name: "For the host" }));
    await tap(page.getByRole("button", { name: "End match for everyone" }));
    await tap(page.getByRole("button", { name: "Sure? Press again" }));
    const lobby = await page.getByRole("button", { name: "Start match" }).isVisible(), panel = await page.locator("#menu section.host").isVisible();
    // The match can also end by itself while the window of the host is open.
    if (lobby && panel) await tap(page.getByRole("button", { name: "For the host" }));
    return lobby && !panel && !await page.locator("#help").isVisible();
  }, { timeout: 45_000 }).toBe(true);
}

describe.concurrent.each(all)("%s", (id) => {
  inOrder("opens, starts a match and draws it without errors", async ({ onTestFinished }) => {
    const device = await browser!.newContext({ viewport: { width: 1280, height: 720 } });
    // Whoever stays behind is the host for the next test.
    onTestFinished(() => device.close());
    const { page, errors } = await visit(device, url + pageOf(id));
    await page.waitForTimeout(500);
    // Nobody asked for an explanation.
    expect(await page.locator("#help").isVisible()).toBe(false);
    await page.screenshot({ path: `test-results/${id}-menu.png` });
    await page.getByRole("button", { name: "Start match" }).click();
    await page.locator("#menu").waitFor({ state: "hidden", timeout: 20_000 });
    await page.waitForTimeout(2000);
    await page.screenshot({ path: `test-results/${id}-match.png` });
    // Another look or camera, in the games that have one.
    await page.keyboard.press("v");
    await page.waitForTimeout(1000);
    await page.screenshot({ path: `test-results/${id}-other.png` });
    expect(errors).toEqual([]);
  }, 120_000);

  inOrder("works on an Android phone", async ({ expect, onTestFinished }) => {
    const device = await browser!.newContext({ viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
    onTestFinished(() => device.close());
    // With the lightweight graphics. The test before this one has all of them.
    await device.addInitScript(() => localStorage.setItem("graphics", "low"));
    const { page, errors } = await visit(device, url + pageOf(id));
    // The match of the test before this one may still go on.
    await calm(page, expect);
    /** What sticks out of the screen, and which round buttons are on top of each other. */
    const wrong = () => page.evaluate(() => {
      const shown = (q: string) => [...document.querySelectorAll<HTMLElement>(q)].map((e) => ({ name: e.textContent || e.className, r: e.getBoundingClientRect() })).filter(({ r }) => r.width);
      // In practice the game is in a window, and everything of the game has to be inside that.
      const root = document.documentElement, screen = { left: 0, top: 0, right: root.clientWidth, bottom: root.clientHeight }, box = root.classList.contains("framed") ? document.body.getBoundingClientRect() : screen;
      const round = shown(".act, .stick"), out = [...round, ...shown(".gh-card:not(.fold) .gh-ready, #menu .big, #menu .records button, #menu .team button, #info button, #bar .acts button")].filter(({ r }) => r.left < box.left - 1 || r.right > box.right + 1).map((b) => `${b.name} sticks out`);
      // The bot controls live behind the host button on a phone, even when there are two rows of bots.
      if (shown("#menu.lobby .crew").length) out.push("the bot panel covers the dance floor");
      const title = document.querySelector<HTMLElement>("#menu.lobby header h1");
      if (title && title.clientHeight > 3 * parseFloat(getComputedStyle(title).lineHeight) + 1) out.push("the game title stacks up vertically");
      const ticket = shown("#menu.lobby .what")[0], controls = shown("#menu.lobby .go")[0];
      if (ticket && controls && ticket.r.bottom > controls.r.top + 1) out.push("the game ticket covers the controls");
      for (const { r, name } of shown("#menu.lobby:not(.floating) .who")) {
        if (ticket && r.right > ticket.r.left && r.bottom > ticket.r.top) out.push(`the game ticket covers ${name}`);
      }
      for (const b of [...round, ...shown("#menu .big")]) if (b.r.top < box.top - 1 || b.r.bottom > box.bottom + 1) out.push(`${b.name} is below the screen`);
      for (const b of shown("#practice button")) if (b.r.left < 0 || b.r.top < 0 || b.r.right > screen.right || b.r.bottom > screen.bottom) out.push(`${b.name} is not on the screen`);
      round.forEach((a, i) => { for (const b of round.slice(i + 1)) if (Math.hypot(a.r.x + a.r.width / 2 - b.r.x - b.r.width / 2, a.r.y + a.r.height / 2 - b.r.y - b.r.height / 2) < (a.r.width + b.r.width) / 2 - 8) out.push(`${a.name} covers ${b.name}`); });
      return out;
    });
    const upright = { width: 360, height: 740 }, sideways = { width: 740, height: 360 };
    for (const size of [sideways, upright]) {
      await page.setViewportSize(size); await page.waitForTimeout(400);
      expect(await wrong()).toEqual([]);
      await page.screenshot({ path: `test-results/${id}-phone-menu-${size === upright ? "upright" : "sideways"}.png` });
    }
    // The leaderboards fit too, with their button to close them.
    await page.getByRole("button", { name: "Leaderboards" }).tap();
    for (const tab of ["Stats", "Awards", "Skill"]) await page.locator("#boards .tabs").getByRole("button", { name: tab }).tap();
    await page.locator("#boards .board p").first().waitFor();
    expect(await page.locator("#boards").evaluate((b) => { const r = b.getBoundingClientRect(); return [r.left >= 0, r.right <= innerWidth, r.bottom <= innerHeight, b.scrollWidth <= b.clientWidth]; })).toEqual([true, true, true, true]);
    await page.screenshot({ path: `test-results/${id}-phone-leaderboards.png` });
    await page.locator("#boards .close").tap();
    expect(await page.locator("#menu .unfair").textContent()).toBe("");
    if (await page.getByRole("button", { name: /^Achievements/ }).isVisible()) await page.getByRole("button", { name: /^Achievements/ }).tap(), await page.locator("#list .close").tap();
    await page.locator("#menu .big").tap();
    await page.locator("#menu").waitFor({ state: "hidden", timeout: 20_000 });
    await page.waitForTimeout(1500);
    const both = async (name: string) => {
      for (const size of [upright, sideways]) {
        await page.setViewportSize(size); await page.waitForTimeout(800);
        expect(await wrong()).toEqual([]);
        await page.screenshot({ path: `test-results/${id}-${name}-${size === upright ? "upright" : "sideways"}.png` });
      }
    };
    // Somebody new practises first, and says when that is enough.
    const ready = page.getByRole("button", { name: /^I'm ready/i });
    if (await ready.isVisible()) {
      await both("practice"); await ready.tap();
      await page.locator("#practice").waitFor({ state: "hidden", timeout: 20_000 });
    }
    await both("phone");
    expect(await page.evaluate(() => document.body.classList.contains("touch"))).toBe(true);
    expect(errors).toEqual([]);
  }, 120_000);

  if (id === "minigames") inOrder("a link to one minigame opens the lobby with that one", async ({ expect, onTestFinished }) => {
    const device = await browser!.newContext({ hasTouch: true });
    onTestFinished(() => device.close());
    const { page, errors } = await visit(device, url + "/minigames?as=wish&play=sheep");
    await calm(page, expect);
    await expect.poll(() => page.evaluate(() => (window as any).minigames?.state?.mode), { timeout: 30_000 }).toBe("sheep");
    expect(errors).toEqual([]);
  }, 60_000);

  if (id === "minigames") inOrder("the host chooses another minigame in the lobby, and then takes everybody to a big game", async ({ expect, onTestFinished }) => {
    const device = await browser!.newContext({ hasTouch: true });
    onTestFinished(() => device.close());
    const { page, errors } = await visit(device, url + "/minigames?as=guide&play=sheep");
    await calm(page, expect);
    await page.locator("#menu button.ticket").tap();
    // It opens where you are.
    const games = page.locator("#menu .browse");
    await games.locator(".set.on", { hasText: "Minigames" }).waitFor();
    await games.locator(".game.on.here", { hasText: "Armed Sheep" }).waitFor();
    // Look at something else, go back and look again: still one screen, and at where you are.
    await games.locator(".set", { hasText: "Big games" }).tap();
    await page.locator("#menu .back").first().tap();
    await games.waitFor({ state: "hidden" });
    await page.locator("#menu button.ticket").tap();
    await games.locator(".game.on.here", { hasText: "Armed Sheep" }).waitFor();
    expect(await games.count()).toBe(1);
    await page.screenshot({ path: "test-results/what-do-we-play.png" });
    await games.locator(".game", { hasText: "Magnets" }).tap();
    // Nothing happens to the others before you press the large button.
    expect(await page.evaluate(() => (window as any).minigames.state.mode)).toBe("sheep");
    await games.getByRole("link", { name: "Choose" }).tap();
    await expect.poll(() => page.evaluate(() => (window as any).minigames.state.mode)).toBe("magnets");
    // This went wrong once in hundreds of times, so it says what was there instead.
    await page.locator("#menu .pick-step").first().tap();
    await games.waitFor().catch(async (e: Error) => {
      await page.screenshot({ path: "test-results/what-do-we-play-lost.png" });
      throw new Error(`${e.message}\nThe page was ${await page.locator("#menu").getAttribute("data-page") || "the lobby"} at ${page.url()}, with ${(await page.locator("#menu .pick-step").evaluateAll((all) => all.map((b) => `${b.textContent}${b.classList.contains("on") ? " (on)" : ""}`))).join(", ")}`);
    });
    // A change that arrives while somebody presses a button does not eat the click.
    await page.locator("#menu .pick-step", { hasText: "Place" }).tap();
    await games.waitFor({ state: "hidden" });
    const back = (await page.locator("#menu .pick-step").first().boundingBox())!;
    await page.mouse.move(back.x + back.width / 2, back.y + back.height / 2);
    await page.mouse.down();
    await page.evaluate(() => (window as any).minigames.room.send("match", { mode: "rocket" }));
    await page.locator("#menu .pick-step", { hasText: "Rocket Night" }).waitFor();
    await page.mouse.up();
    await games.locator(".set", { hasText: "Big games" }).tap();
    await games.locator(".game", { hasText: "Splat" }).tap();
    await games.getByRole("link", { name: "Go there" }).tap();
    // Not with the minigame of before in its address.
    await page.waitForURL((to) => to.pathname === "/splat" && !to.searchParams.has("play"), { waitUntil: "commit", timeout: 20_000 });
    expect(errors).toEqual([]);
  }, 120_000);

  if (id === "minigames") inOrder("the practice window follows a change of game or level", async ({ expect, onTestFinished }) => {
    const device = await browser!.newContext({ hasTouch: true });
    onTestFinished(() => device.close());
    const { page, errors } = await visit(device, url + "/minigames?as=practice");
    await calm(page, expect);
    const match = (change: object) => page.evaluate((settings) => (window as any).minigames.room.send("match", settings), change);
    await match({ mode: "rocket", level: "normal", start: true });
    await page.locator("#practice.in h2", { hasText: "Rocket Night" }).waitFor();
    await match({ mode: "magnets" });
    await page.locator("#practice.in h2", { hasText: "Magnets" }).waitFor();
    await match({ level: "small" });
    await expect.poll(() => page.evaluate(() => (window as any).minigames.lesson()?.sim.state.level)).toBe("small");
    await page.setViewportSize({ width: 320, height: 568 });
    await page.locator('#practice[data-shape="tall"]').waitFor();
    await expect.poll(() => page.evaluate(() => {
      const timer = document.querySelector("#practice .tag")!.getBoundingClientRect();
      const ready = document.querySelector("#practice .ready")!.getBoundingClientRect();
      return timer.left > 0 && ready.right < 320 && Math.abs(ready.top - timer.top) < 1 && ready.left - timer.right > 5;
    })).toBe(true);
    await page.screenshot({ path: "test-results/practice-narrow.png" });
    await page.locator("#practice.in button").tap();
    await page.locator("#practice").waitFor({ state: "hidden", timeout: 20_000 });
    expect(errors).toEqual([]);
  }, 120_000);

  if (id !== "war") return;
  for (const [width, height] of [[390, 780], [780, 390]]) inOrder(`a finger opens every window of the war on a phone of ${width} by ${height}`, async ({ expect }) => {
    const phone = await browser!.newContext({ viewport: { width, height }, isMobile: true, hasTouch: true });
    try {
      const { page, errors } = await visit(phone, url + `/war?as=thumb${width}`);
      const help = page.locator("#help .close"), leader = page.locator(".leader").nth(1);
      await calm(page, expect);
      // The quick war has no leaders and nothing to build.
      await page.locator("#menu button.ticket").tap();
      const picker = page.locator("#menu .picker");
      // All games come first, and then what kind of war.
      await picker.locator(".pick-step").nth(1).tap();
      await picker.getByRole("button", { name: /^One evening/ }).tap();
      await picker.locator('.pic.on[data-id="evening"]').waitFor();
      await picker.getByRole("button", { name: "Next" }).tap();
      await picker.getByRole("button", { name: "Done" }).tap();
      await page.getByRole("button", { name: "Start match" }).tap();
      // The first turn explains the goal and gives a direct route to the technology tree.
      const tech = page.locator("#help.short").getByRole("button", { name: "See tech tree" });
      await tech.waitFor({ timeout: 30_000 });
      expect(await tech.evaluate((e) => e.getBoundingClientRect().bottom <= document.querySelector("#help .foot")!.getBoundingClientRect().top + 1)).toBe(true);
      await tech.tap();
      await page.getByRole("heading", { name: "Technology tree" }).waitFor();
      expect(await page.locator("#help .war-branches b").allTextContents()).toEqual(["Fists", "Machines", "Friends"]);
      expect(await page.locator("#help .war-tech .tech-stars").textContent()).toBe("2");
      await expect.poll(() => page.locator("#help .war-branches img").evaluateAll((icons) =>
        icons.filter((icon) => (icon as HTMLImageElement).naturalWidth > 0).length)).toBe(3);
      await page.screenshot({ animations: "disabled", path: `test-results/war-${width}-tech-help.png` });
      await help.tap();
      // One tap ends the flight to your home, and the screen has to stay free for a while.
      let free = 0;
      await expect.poll(async () => {
        const flying = await page.locator("#opening").isVisible();
        if (flying) await page.touchscreen.tap(width / 2, height / 3);
        free = !flying && await page.locator("#dock .dock-key").count() === 5 ? free + 1 : 0;
        return free;
      }, { timeout: 45_000, interval: 500 }).toBeGreaterThan(6);
      // Whatever that tap opened. The buttons hide behind a window, and are back when it closes.
      const choose = page.getByRole("button", { name: "Choose your leader" });
      await expect.poll(async () => {
        if (await page.locator("#card .close").isVisible()) await page.locator("#card .close").tap({ timeout: 3000 }).catch(() => {});
        return choose.isVisible();
      }, { timeout: 20_000 }).toBe(true);
      // Nobody has to choose a leader before they saw the map. The first tap only looks at one, the second button decides.
      await choose.tap();
      await leader.tap();
      await page.getByRole("button", { name: /^Lead with/ }).tap();
      await page.locator("#panel").waitFor({ state: "hidden" });
      for (const name of ["fleets", "ideas", "wonders", "trade", "empire"]) {
        // News on a card hides the buttons until somebody closes it.
        await expect.poll(async () => {
          if (await page.locator("#card .close").isVisible()) await page.locator("#card .close").tap({ timeout: 3000 }).catch(() => {});
          const box = await page.locator(`.dock-key.${name}`).evaluateAll((all) => all.map((e) => e.getBoundingClientRect()).map((r) => ({ x: r.x, y: r.y, width: r.width, height: r.height })).find((r) => r.width));
          return !!box && box.width >= 38 && box.height >= 38 && box.x >= 0 && box.y >= 0 && box.x + box.width <= width && box.y + box.height <= height;
        }, { message: name, timeout: 10_000 }).toBe(true);
        await page.locator(`.dock-key.${name}`).tap();
        await page.locator(`#panel.window-${name}`).waitFor();
        await page.waitForTimeout(300);
        if (name === "ideas") {
          expect(await page.locator("#panel").innerText()).toMatch(/2 base stars per chapter/i);
          const clear = await page.locator("#panel .branch > b small").evaluateAll((counts) => counts.map((count) => {
            const r = count.getBoundingClientRect();
            return r.width > 0 && r.right <= count.closest(".branch")!.querySelector(".node")!.getBoundingClientRect().left;
          }));
          expect(clear).toEqual([true, true, true]);
        }
        await page.screenshot({ path: `test-results/war-${width}-${name}.png` });
        await page.locator("#panel .x").tap();
        await page.locator("#panel").waitFor({ state: "hidden" });
      }
      expect(errors).toEqual([]);
    } finally {
      // The next test starts its own war, also when this one broke halfway.
      await phone.close();
      const again = await browser!.newContext({ viewport: { width, height }, isMobile: true, hasTouch: true });
      await calm((await visit(again, url + `/war?as=thumb${width}`)).page, expect);
      await again.close();
    }
  }, 180_000);
});
