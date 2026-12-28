import { spawn, type ChildProcess } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Client, type Room } from "@colyseus/sdk";
import { devices, type BrowserContext, type Locator, type Page } from "playwright-core";
import { afterAll, beforeAll, expect, test } from "vitest";
import { allGames, openGames, tables } from "../core/server/games.ts";
import { openBrowser } from "../scripts/browser.ts";

// Opens every game in a real browser: the Edge or Chrome of this PC. Pictures go to test-results/.
const PORT = 6001 + (process.pid % 90), url = `http://localhost:${PORT}`, saves = mkdtempSync(join(tmpdir(), "party-games-pages-"));
const args = ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--mute-audio"];
const browser = await openBrowser(args); let server: ChildProcess;
if (!browser && process.env.CI) throw new Error("There is no Edge or Chrome to test the pages with");
if (!browser) console.warn("Skipping the page tests: there is no Edge or Chrome on this PC");
const there = test.skipIf(!browser);
/** Every room, and where its page is. */
const all = [...allGames, ...Object.keys(tables)], pageOf = (id: string) => (tables[id] ? `/${tables[id]}?table=${id.slice(tables[id].length + 1)}` : `/${id}`);

beforeAll(async () => {
  if (!browser) return;
  mkdirSync("test-results", { recursive: true });
  server = spawn(process.execPath, ["--import", "tsx", "core/server/index.ts"], { env: { ...process.env, GAME_PORT: String(PORT), NO_OPEN: "1", SAVE_DIR: saves }, stdio: "ignore" });
  const ready = async () => { try { return Object.keys((await (await fetch(`${url}/games`)).json()).games).length === all.length; } catch { return false; } };
  while (!await ready()) await new Promise((r) => setTimeout(r, 200));
}, 60_000);
afterAll(async () => {
  await browser?.close();
  if (server) { const gone = new Promise((r) => server.once("exit", r)); server.kill(); await gone; await new Promise((r) => setTimeout(r, 500)); }
  for (const dir of [saves, `node_modules/.vite/${PORT}`]) rmSync(dir, { recursive: true, force: true });
});

/** A page in a game's menu, and everything that goes wrong in it. */
async function visit(device: BrowserContext, path: string): Promise<{ page: Page; errors: string[] }> {
  const page = await device.newPage(), errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  await page.goto(url + path);
  await page.locator("#menu .big").waitFor({ timeout: 60_000 });
  return { page, errors };
}
/** Closes the help and ends a war that a test before this one left behind, so that this page can start its own. */
async function calm(page: Page): Promise<void> {
  const quick = { timeout: 3000 }, tap = async (what: Locator) => { if (await what.isVisible()) await what.tap(quick).catch(() => {}); };
  await expect.poll(async () => {
    await tap(page.locator("#help .close"));
    // Ending it is behind the cog of the host.
    if (await page.getByRole("button", { name: "Join match" }).isVisible() && !await page.getByRole("button", { name: "End match for everyone" }).isVisible() && !await page.getByRole("button", { name: "Sure? Press again" }).isVisible()) await tap(page.getByRole("button", { name: "For the host" }));
    await tap(page.getByRole("button", { name: "End match for everyone" }));
    await tap(page.getByRole("button", { name: "Sure? Press again" }));
    return await page.getByRole("button", { name: "Start match" }).isVisible() && !await page.locator("#help").isVisible();
  }, { timeout: 45_000 }).toBe(true);
}
/** Past the title. Somebody new comes in the dressing room, and everybody else in the main menu. */
async function start(page: Page): Promise<void> {
  const begin = page.getByRole("button", { name: /to start$/ });
  await begin.waitFor({ timeout: 30_000 });
  await begin.dispatchEvent("click");
  await begin.waitFor({ state: "hidden", timeout: 30_000 });
}
const dockReady = (page: Page) => page.locator("#title .home .dock").evaluate((e) => Promise.all(e.getAnimations().map((a) => a.finished)));
const myName = (page: Page) => page.locator("#menu .who.me b").textContent();

there("graphics start at Max and follow the browser into a game", async () => {
  const page = await browser!.newPage({ viewport: { width: 320, height: 640 }, hasTouch: true });
  try {
    await page.addInitScript(() => { localStorage.setItem("skin", "rookie"); sessionStorage.setItem("in", "yes"); });
    await page.goto(url);
    await page.getByRole("button", { name: "Settings", exact: true }).tap();
    const settings = page.getByRole("group", { name: "Graphics" });
    const button = (name: string) => settings.getByRole("button", { name, exact: true });
    expect(await button("Max").getAttribute("aria-pressed")).toBe("true");
    await button("Low").tap();
    expect(await button("Low").getAttribute("aria-pressed")).toBe("true");
    await page.goto(url + "/minigames");
    await page.locator("#menu .self.gear").tap();
    expect(await button("Low").getAttribute("aria-pressed")).toBe("true");
    await button("Max").tap();
    expect(await page.evaluate(() => localStorage.getItem("graphics"))).toBe("max");
    expect(await button("Reload now").isVisible()).toBe(false);
  } finally { await page.close(); }
}, 60_000);

there("Low graphics keeps the same room and controls through repeated network drops", async () => {
  const page = await browser!.newPage();
  try {
    await page.addInitScript(() => localStorage.setItem("graphics", "low"));
    await page.goto(url + "/splat?as=slow");
    await page.waitForFunction(() => (window as any).splat?.state.players?.size);
    const result = await page.evaluate(async () => {
      const { room, state } = (window as any).splat;
      const session = room.sessionId;
      for (const name of ["Back", "Back again"]) {
        const snapshot = new Promise<void>((resolve) => room.onReconnect.once(() => room.onStateChange.once(() => resolve())));
        window.dispatchEvent(new Event("offline"));
        await snapshot;
        const changed = new Promise<void>((resolve) => {
          const seen = () => {
            if (![...state.players.values()].some((p) => p.name === name)) return;
            room.onStateChange.remove(seen);
            resolve();
          };
          room.onStateChange(seen);
        });
        room.send("profile", { name });
        await changed;
      }
      return room.sessionId === session && state === room.state && !document.querySelector(".notice");
    });
    expect(result).toBe(true);
  } finally { await page.close(); }
}, 45_000);

there("the main menu shows every game", async () => {
  const page = await browser!.newPage();
  await page.goto(url);
  await start(page);
  // Somebody new first chooses a character.
  await page.getByRole("button", { name: "Hat", exact: true }).click();
  await page.getByRole("button", { name: "Cap", exact: true }).click();
  expect(await page.getByRole("button", { name: "Cap", pressed: true, exact: true }).count()).toBe(1);
  await page.getByRole("button", { name: "Paint", exact: true }).click();
  await page.getByRole("button", { name: "Coral", exact: true }).click();
  expect(await page.getByRole("button", { name: "Coral", pressed: true, exact: true }).count()).toBe(1);
  await page.getByRole("button", { name: "Done" }).click({ timeout: 30_000 });
  await dockReady(page);
  await page.screenshot({ path: "test-results/main-menu.png" });
  await page.getByRole("button", { name: "One game" }).click();
  // One machine at a time, and a small button for all of them at once.
  await page.getByRole("button", { name: "Next game" }).click({ timeout: 30_000 });
  await page.getByRole("button", { name: "All games" }).click();
  // The war, the party and your ship have a button of their own.
  const single = openGames.flatMap((id) => [id, ...Object.keys(tables).filter((t) => tables[t] === id)]).filter((id) => !["war", "party", "ship"].includes(id));
  await page.locator(".cards a").nth(single.length - 1).waitFor({ timeout: 30_000 });
  expect((await page.locator(".cards a").evaluateAll((all) => all.map((a) => a.getAttribute("href")))).sort()).toEqual(single.map(pageOf).sort());
  expect(await page.locator(".cards img").evaluateAll((all) => all.every((i) => (i as HTMLImageElement).naturalWidth > 0))).toBe(true);
  await page.close();
}, 60_000);

there.each([["with a mouse", 1280, 720, false], ["on a phone upright", 390, 780, true], ["on a phone sideways", 780, 390, true]] as const)("the leaderboards and achievements open from the main menu %s", async (_name, width, height, touch) => {
  const device = await browser!.newContext({ viewport: { width, height }, hasTouch: touch, isMobile: touch }), page = await device.newPage(), errors: string[] = [];
  const press = (name: string | RegExp) => { const b = page.getByRole("button", { name }); return touch ? b.tap() : b.click(); };
  const inside = (what: string) => page.locator(what).evaluateAll((all) => all.filter((e) => e.checkVisibility()).filter((e) => { const r = e.getBoundingClientRect(); return r.left < 0 || r.top < 0 || r.right > innerWidth || r.bottom > innerHeight || e.scrollWidth > e.clientWidth; }).map((e) => e.textContent));
  try {
    page.on("pageerror", (e) => errors.push(e.message));
    // With a match to join there is one more large button.
    await page.route("**/games", async (r) => {
      const now = await (await r.fetch()).json();
      Object.assign(now.games.war, { phase: "playing", people: 2 });
      if (!touch) Object.assign(now.games.party, { phase: "playing", people: 7 });
      await r.fulfill({ json: now });
    });
    await page.goto(url);
    await start(page);
    await page.getByRole("button", { name: "Done" }).waitFor({ timeout: 30_000 });
    await press("Done");
    await page.getByRole("button", { name: /^Achievements \(0 of \d+\)$/ }).waitFor();
    // The shortcut offers the busiest live game, even with two games running.
    await page.getByRole("button", { name: touch ? /^Join War/ : /^Join Party/ }).waitFor();
    // Nothing fell off the screen to make room for the two buttons.
    await dockReady(page);
    expect(await inside("#title .home nav button, #title .records button, #title .onward")).toEqual([]);
    await page.screenshot({ path: `test-results/main-menu-${width}.png` });
    await press("Leaderboards");
    for (const tab of ["Stats", "Awards", "Skill"]) await press(tab);
    await page.locator("#boards .board p").first().waitFor();
    // All games together, until you pick one.
    expect(await page.locator("#boards select").first().evaluate((s) => [(s as HTMLSelectElement).value, (s as HTMLSelectElement).selectedOptions[0].text])).toEqual(["", "All games"]);
    expect(await inside("#boards, #boards .close")).toEqual([]);
    await page.screenshot({ path: `test-results/main-menu-leaderboards-${width}.png` });
    await (touch ? page.locator("#boards .close").tap() : page.locator("#boards .close").click());
    expect(await page.locator("#boards").isVisible()).toBe(false);
    await press(/^Achievements/);
    // Every game that has some gets its own part.
    expect(await page.locator("#list h2").count()).toBe(allGames.filter((id) => existsSync(`games/${id}/achievements.ts`)).length + 1);
    expect(await inside("#list, #list .close")).toEqual([]);
    await page.screenshot({ path: `test-results/main-menu-achievements-${width}.png` });
    await page.keyboard.press("Escape");
    expect(await page.locator("#list").isVisible()).toBe(false);
    expect(errors).toEqual([]);
    // The menu asks for /games all the time, also at the moment that the page closes.
  } finally { await page.unrouteAll({ behavior: "ignoreErrors" }); await device.close(); }
}, 90_000);

there("the back button of a phone closes what lies over the main menu, and only leaves from the menu itself", async () => {
  const device = await browser!.newContext({ viewport: { width: 390, height: 780 }, hasTouch: true, isMobile: true }), page = await device.newPage(), menu = page.locator("#title .home"), errors: string[] = [];
  const back = async (closed: string) => { await page.goBack(); await page.locator(closed).waitFor({ state: "hidden" }); await menu.waitFor(); expect(page.url()).toBe(`${url}/`); };
  try {
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto(url);
    await start(page);
    await page.locator("#title .you").waitFor({ timeout: 30_000 });
    await back("#title .you");
    const all: [name: string | RegExp, what: string][] = [["One game", "#title .free"], ["My look", "#title .you"], ["Settings", "#title .box"], ["Leaderboards", "#boards"], [/^Achievements/, "#list"], [/^Friends join/, ".scrim.over"]];
    for (const [name, what] of all) {
      await page.getByRole("button", { name }).tap();
      await page.locator(what).waitFor({ timeout: 30_000 });
      await back(what);
    }
    // Whoever comes back from a game is where they were, and one more time back is the main menu.
    await page.getByRole("button", { name: "One game" }).tap();
    await page.locator("#title .free").waitFor({ timeout: 30_000 });
    await page.goto(`${url}/minigames`);
    await page.goBack();
    await page.locator("#title .free").waitFor({ timeout: 30_000 });
    await back("#title .free");
    // Closing something with its own button leaves nothing behind to go back through.
    await page.getByRole("button", { name: "Leaderboards" }).tap();
    await page.locator("#boards .close").tap();
    await page.getByRole("button", { name: "Settings" }).tap();
    await page.locator("#title .box").getByRole("button", { name: "Close" }).tap();
    await expect.poll(() => page.evaluate(() => (history.state as { deep?: number } | null)?.deep ?? 0)).toBe(0);
    await page.goBack();
    expect(page.url()).toBe("about:blank");
    expect(errors).toEqual([]);
  } finally { await device.close(); }
}, 120_000);

there("My ship in the main menu walks everybody straight into their own ship", async () => {
  const people = await Promise.all([[1280, 720, false], [390, 780, true]].map(([width, height, touch]) => browser!.newContext({ viewport: { width: width as number, height: height as number }, hasTouch: !!touch, isMobile: !!touch })));
  try {
    for (const [i, device] of people.entries()) {
      const page = await device.newPage(), errors: string[] = []; page.on("pageerror", (e) => errors.push(e.message));
      await page.goto(url); await start(page); await page.getByRole("button", { name: "Done" }).click({ timeout: 30_000 }); await dockReady(page);
      expect(await page.locator(".home nav button").evaluateAll((all) => all.filter((e) => { const r = e.getBoundingClientRect(); return r.left < 0 || r.right > innerWidth || r.bottom > innerHeight; }).length)).toBe(0);
      await page.locator(".tile", { hasText: "My ship" }).click(); await page.screenshot({ path: `test-results/main-menu-ship-${i}.png` });
      await page.waitForURL("**/ship#join", { waitUntil: "commit", timeout: 30_000 });
      // The badge says "Your ship" only aboard your own, also when somebody else is already in theirs.
      await page.getByText("Your ship", { exact: true }).first().waitFor({ timeout: 60_000 });
      expect(await page.locator("#menu").isVisible()).toBe(false); expect(errors).toEqual([]);
    }
  } finally { await Promise.all(people.map((p) => p.close())); }
}, 150_000);

there("one tap in the main menu joins the live war, and the guest can still get help and sit out", async () => {
  const host = await browser!.newContext(), guest = await browser!.newContext({ viewport: { width: 390, height: 780 }, isMobile: true, hasTouch: true });
  try {
    const { page, errors } = await visit(host, "/war?as=host");
    const phone = await guest.newPage();
    phone.on("pageerror", (e) => errors.push(e.message));
    await phone.goto(url + "/?as=guest");
    await start(phone);
    await phone.getByLabel("Your name").fill("Nova");
    await phone.getByRole("button", { name: "Done" }).tap();
    await page.getByRole("button", { name: "Start match" }).click();
    await phone.getByRole("button", { name: /^Join War/ }).tap();
    // A guest may inherit a bot's choice. Only a seated player gets the length vote.
    // Without a graphics card a page can take half a minute to open.
    await phone.getByRole("button", { name: "Length", exact: true }).waitFor({ timeout: 80_000 });
    expect(phone.url()).toBe(url + "/war?as=guest");
    expect(await phone.locator("#help").isVisible()).toBe(false);
    await phone.getByRole("button", { name: "How to play", exact: true }).tap();
    await phone.locator("#help button").last().tap();
    await phone.getByRole("button", { name: "Menu", exact: true }).tap();
    // A portrait pause screen has room for the buttons alone. Resume must still take a tap.
    await phone.getByRole("button", { name: "Resume", exact: true }).tap();
    await phone.getByRole("button", { name: "Menu", exact: true }).tap();
    await phone.getByRole("button", { name: "Players" }).tap();
    expect(await myName(phone)).toBe("Nova");
    await phone.locator("#menu .back").tap();
    await phone.getByRole("button", { name: "Sit out" }).tap();
    await phone.getByRole("button", { name: "Join match" }).waitFor();
    await page.getByRole("button", { name: "Menu", exact: true }).click();
    await page.getByRole("button", { name: "End match for everyone" }).click();
    await page.getByRole("button", { name: "Sure? Press again" }).click();
    await page.getByRole("button", { name: "Start match" }).waitFor();
    expect(errors).toEqual([]);
  } finally { await guest.close(); await host.close(); }
}, 180_000);

there("the host changes the bots, and finds every setting on top of everything else", async () => {
  const device = await browser!.newContext({ viewport: { width: 1280, height: 720 } }), { page, errors } = await visit(device, `/${allGames[0]}?as=boss`), bots = () => page.locator("#menu .host .bots .out").count();
  try {
    await page.getByRole("button", { name: "For the host" }).click();
    const before = await bots(); await page.locator("#menu .host .bots .more").click(); await expect.poll(bots).toBe(before + 1);
    await page.getByRole("button", { name: "More settings" }).click();
    /** What is really there in the middle and in the corners of the console. */
    await expect.poll(() => page.evaluate(() => { const box = document.querySelector("#admin")!, r = box.getBoundingClientRect(); return r.width > 100 && [[0.5, 0.5], [0.06, 0.06], [0.94, 0.94], [0.06, 0.94]].every(([x, y]) => box.contains(document.elementFromPoint(r.left + r.width * x, Math.min(innerHeight - 4, r.top + r.height * y)))); }), { timeout: 10_000 }).toBe(true);
    await page.screenshot({ path: "test-results/console.png" });
    expect(errors).toEqual([]);
  } finally { await device.close(); }
}, 60_000);

there("the flight to another page goes on where it was", async () => {
  const device = await browser!.newContext({ viewport: { width: 1280, height: 720 } }), page = await device.newPage(), id = allGames.find((g) => g !== "war" && g !== "party")!;
  await page.goto(url); await start(page); await page.getByRole("button", { name: "Done" }).click({ timeout: 30_000 }); await page.getByRole("button", { name: "One game" }).click(); await page.getByRole("button", { name: "All games" }).click({ timeout: 30_000 });
  await page.locator(`.cards a[href="${pageOf(id)}"]`).click();
  await page.locator("#curtain.open").waitFor({ state: "attached" });
  const name = () => page.evaluate(() => ({ name: document.querySelector("#curtain b")?.textContent, tip: document.querySelector("#curtain p")?.textContent })), one = await name();
  await page.waitForURL(`**${pageOf(id)}`, { waitUntil: "commit" }); await page.waitForFunction(() => !!document.querySelector("#curtain b")); expect(await name()).toEqual(one);
  // And it makes room for the lobby.
  await page.locator("#curtain.up").waitFor({ state: "attached", timeout: 60_000 }); await page.locator("#menu .big").waitFor({ timeout: 60_000 });
  await device.close();
}, 120_000);

there("the round of a party fills the screen, and its vote has a picture and a line for every game", async () => {
  const device = await browser!.newContext({ viewport: { width: 1280, height: 720 } });
  try {
    const { page, errors } = await visit(device, "/party?as=host");
    // Everybody votes at once, so that the round comes soon.
    await page.evaluate(() => { const { room } = (window as unknown as { party: { room: Room } }).party; for (const [key, value] of [["vote", 6], ["draw", 6]]) room.send("content", { op: "set", group: "world", id: "main", key, value }); });
    await page.getByRole("button", { name: "Start match" }).click();
    await page.locator(".option").first().waitFor({ timeout: 20_000 });
    expect(await page.locator(".option .about").evaluateAll((all) => all.map((a) => !!a.textContent))).toEqual([true, true, true]);
    await page.screenshot({ path: "test-results/party-vote.png" });
    const round = page.locator("#round"); await round.waitFor({ state: "attached", timeout: 60_000 });
    expect(await round.boundingBox()).toEqual({ x: 0, y: 0, width: 1280, height: 720 });
    // What is in the middle and in the corners is the round, and nothing of the party.
    expect(await page.evaluate(() => [[640, 360], [5, 5], [1275, 5], [5, 715], [1275, 715]].map(([x, y]) => document.elementFromPoint(x, y)?.id))).toEqual(Array(5).fill("round"));
    await page.waitForTimeout(3000); await page.screenshot({ path: "test-results/party-round.png" });
    // The next tests start a party of their own, with the normal settings.
    await page.evaluate(() => { const { room } = (window as unknown as { party: { room: Room } }).party; for (const key of ["vote", "draw"]) room.send("content", { op: "reset", group: "world", id: "main", key }); room.send("match", { lobby: true }); });
    await page.getByRole("button", { name: "Start match" }).waitFor({ timeout: 20_000 });
    expect(errors).toEqual([]);
  } finally { await device.close(); }
}, 150_000);

there("a sideways guest can see everyone above the ready and host controls", async () => {
  const phone = await browser!.newContext({ ...devices["Pixel 5"], viewport: { width: 780, height: 390 } });
  const guests: Room[] = [];
  const join = async (name: string) => {
    const room = await new Client(`ws://localhost:${PORT}/play/war`).join("war-battle", { name });
    guests.push(room);
    room.onMessage("*", () => {});
    return room;
  };
  try {
    await join("Mila");
    await join("Joost");
    const { page, errors } = await visit(phone, "/war?table=battle&as=Puck");
    const roster = async (size: number) => {
      await expect.poll(() => page.locator("#menu .who").evaluateAll((rows) => {
        const controls = document.querySelector("#menu .go")!.getBoundingClientRect();
        return rows.filter((row) => {
          const r = row.getBoundingClientRect();
          const label = row.querySelector("span")!;
          return r.top >= 0 && r.bottom <= controls.top && controls.bottom <= innerHeight && label.scrollWidth <= label.clientWidth &&
            row.contains(document.elementFromPoint(r.left + r.width / 2, r.bottom - 2));
        }).length;
      }), { timeout: 10_000 }).toBe(size);
    };
    await roster(8);
    await page.getByRole("button", { name: "I'm ready" }).tap();
    await page.locator("#menu .me .ready").waitFor();
    // The five starting bots give up their seats as people join.
    for (const name of ["Pip", "Moss", "Robin", "Nova", "Pablo", "Jasper", "Anne", "Fleur", "WindmillWizard"]) (await join(name)).send("profile", { ready: true });
    await page.locator("#menu .who", { hasText: "WindmillWizard" }).locator(".ready").waitFor();
    await roster(12);
    await page.getByRole("button", { name: "Take back host" }).tap();
    await page.getByRole("button", { name: "Start match" }).waitFor();
    await roster(12);
    expect(await page.locator("#menu .ticket span").textContent()).not.toMatch(/\bbots?\b/i);
    await page.getByRole("button", { name: "For the host" }).tap();
    await page.locator("#menu .hosting").waitFor();
    expect(await page.getByRole("button", { name: "One more bot" }).count()).toBe(0);
    expect(errors).toEqual([]);
  } finally {
    await phone.close();
    await Promise.all(guests.map((room) => room.leave()));
  }
}, 60_000);

there.each([[390, 780], [780, 390]])("a finger opens every window of the war on a phone of %i by %i", async (width, height) => {
  const phone = await browser!.newContext({ viewport: { width, height }, isMobile: true, hasTouch: true });
  try {
    const { page, errors } = await visit(phone, `/war?as=thumb${width}`);
    const help = page.locator("#help .close"), leader = page.locator(".leader").nth(1);
    await calm(page);
    // The quick war has no leaders and nothing to build.
    await page.locator("#menu button.ticket").tap();
    const picker = page.locator("#menu .picker");
    await picker.getByRole("button", { name: /^One evening/ }).tap();
    await picker.locator('.pic.on[data-id="evening"]').waitFor();
    await picker.getByRole("button", { name: "Next" }).tap();
    await picker.getByRole("button", { name: "Done" }).tap();
    await page.getByRole("button", { name: "Start match" }).tap();
    // Somebody new reads the short help first, however late it comes. Then a tap ends the flight to your home, and the screen has to stay free for a while.
    let free = 0;
    await expect.poll(async () => {
      if (await help.isVisible()) await help.tap();
      const flying = await page.locator("#opening").isVisible();
      if (flying) await page.touchscreen.tap(width / 2, height / 3);
      free = !flying && await page.locator("#dock .dock-key").count() === 5 ? free + 1 : 0;
      return free;
    }, { timeout: 45_000, interval: 500 }).toBeGreaterThan(6);
    // Whatever that tap opened. The buttons hide behind a window, and are back when it closes.
    if (await page.locator("#card .close").isVisible()) await page.locator("#card .close").tap({ timeout: 3000 }).catch(() => {});
    // Nobody has to choose a leader before they saw the map. The first tap only looks at one, the second button decides.
    await page.getByRole("button", { name: "Choose your leader" }).tap();
    await leader.tap();
    await page.getByRole("button", { name: /^Lead with/ }).tap();
    await page.locator("#panel").waitFor({ state: "hidden" });
    for (const name of ["fleets", "ideas", "wonders", "trade", "empire"]) {
      await page.locator(`.dock-key.${name}`).waitFor();
      const box = await page.locator(`.dock-key.${name}`).boundingBox();
      expect(box && box.width >= 38 && box.height >= 38 && box.x >= 0 && box.y >= 0 && box.x + box.width <= width && box.y + box.height <= height, name).toBe(true);
      await page.locator(`.dock-key.${name}`).tap();
      await page.locator(`#panel.window-${name}`).waitFor();
      await page.waitForTimeout(300);
      if (name === "ideas") {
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
    await calm((await visit(again, `/war?as=thumb${width}`)).page);
    await again.close();
  }
}, 180_000);

there.each(all)("%s opens, starts a match and draws it without errors", async (id) => {
  const device = await browser!.newContext({ viewport: { width: 1280, height: 720 } }), { page, errors } = await visit(device, pageOf(id));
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
  await device.close();
}, 120_000);

there.each(all)("%s works on an Android phone", async (id) => {
  const device = await browser!.newContext({ viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 }), { page, errors } = await visit(device, pageOf(id));
  // The bots of the test before this one may still be playing.
  const cog = page.getByRole("button", { name: "For the host" });
  if (!await page.getByRole("button", { name: "Start match" }).isVisible() && await cog.isVisible()) { await cog.tap(); await page.getByRole("button", { name: "End match for everyone" }).tap(); await page.getByRole("button", { name: "Sure? Press again" }).tap(); }
  await page.getByRole("button", { name: "Start match" }).waitFor();
  /** What sticks out of the screen, and which round buttons are on top of each other. */
  const wrong = () => page.evaluate(() => {
    const shown = (q: string) => [...document.querySelectorAll<HTMLElement>(q)].map((e) => ({ name: e.textContent || e.className, r: e.getBoundingClientRect() })).filter(({ r }) => r.width);
    // In practice the game is in a window, and everything of the game has to be inside that.
    const root = document.documentElement, screen = { left: 0, top: 0, right: root.clientWidth, bottom: root.clientHeight }, box = root.classList.contains("framed") ? document.body.getBoundingClientRect() : screen;
    const round = shown(".act, .stick"), out = [...round, ...shown(".gh-card:not(.fold) .gh-ready, #menu .big, #menu .records button, #menu .team button, #info button, #bar .acts button")].filter(({ r }) => r.left < box.left - 1 || r.right > box.right + 1).map((b) => `${b.name} sticks out`);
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
  await device.close();
}, 120_000);

there("you stay the same player after closing the tab, in a second tab, and on another device", async () => {
  const [game] = allGames, device = await browser!.newContext(), { page: first } = await visit(device, `/${game}`);
  await first.getByRole("button", { name: "Change character" }).click();
  await first.getByLabel("Your name").fill("Nomad");
  // Without a graphics card the dressing room can stop the page for a few seconds when it opens.
  await expect.poll(() => myName(first), { timeout: 10_000 }).toBe("Nomad");
  const { page: second } = await visit(device, `/${game}`);
  await first.locator(".notice", { hasText: "somewhere else" }).waitFor();
  expect(await myName(second)).toBe("Nomad");
  await first.close();

  // Another device has its own player, until somebody types the code there.
  const other = await browser!.newContext(), { page: phone } = await visit(other, `/${game}`);
  // The other page hears of it a moment later.
  await expect.poll(() => second.locator("#menu .who:not(.bot)").count(), { timeout: 10_000 }).toBe(2);
  await second.goto(url); await phone.goto(url);
  await start(second); await start(phone);
  await second.getByRole("button", { name: "Settings" }).click();
  const code = await second.getByLabel("Player code").inputValue();
  await second.goto(`${url}/${game}`); await second.locator("#menu .big").waitFor({ timeout: 60_000 });
  await phone.getByRole("button", { name: "Settings" }).click();
  await phone.getByLabel("Player code").fill("AAAAA-AAAAA");
  await phone.getByRole("button", { name: "Use", exact: true }).click();
  await phone.getByText("Nobody has played with this code yet").waitFor();
  await phone.getByLabel("Player code").fill(code.toLowerCase());
  await phone.getByRole("button", { name: "Use", exact: true }).click();
  await phone.waitForFunction(() => Object.values(localStorage).includes("Nomad"));
  await phone.goto(`${url}/${game}`);
  await second.locator(".notice", { hasText: "somewhere else" }).waitFor({ timeout: 30_000 });
  await phone.locator("#menu .big").waitFor({ timeout: 60_000 });
  await expect.poll(() => myName(phone)).toBe("Nomad");
  expect(await phone.locator("#menu .who:not(.bot)").count()).toBe(1);
  await device.close(); await other.close();
}, 180_000);

there("the picture of the lobby is gone during a match, and comes back after it", async () => {
  const device = await browser!.newContext({ viewport: { width: 640, height: 360 } }), { page, errors } = await visit(device, "/crumble");
  const lobby = () => page.locator("canvas.lounge").evaluate((e) => ({ wide: (e as HTMLCanvasElement).width, seen: getComputedStyle(e).visibility }));
  await expect.poll(async () => (await lobby()).wide, { timeout: 30_000 }).toBeGreaterThan(100);
  const before = await lobby();
  await page.getByRole("button", { name: "Start match" }).click();
  await expect.poll(lobby, { timeout: 60_000 }).toEqual({ wide: 2, seen: "hidden" });
  await page.evaluate(() => (window as any).crumble.room.send("match", { lobby: true }));
  await expect.poll(lobby, { timeout: 30_000 }).toEqual(before);
  expect(errors).toEqual([]);
  await device.close();
}, 180_000);

there("a lost connection comes back by itself", async () => {
  const [game] = allGames, device = await browser!.newContext(), { page } = await visit(device, `/${game}`), name = await myName(page);
  await fetch(`${url}/restart/${game}`, { method: "POST", headers: { "x-party-games": "1" } });
  await page.locator(".notice", { hasText: "Reconnecting" }).waitFor({ timeout: 20_000 });
  await page.waitForFunction(() => !document.querySelector(".notice") && !!document.querySelector("#menu .who.me"), undefined, { timeout: 60_000 });
  expect(await myName(page)).toBe(name);
  await device.close();
}, 120_000);

there("the war goal uses the real place when a phone pins your portrait beside the leader", async () => {
  const page = await browser!.newPage({ viewport: { width: 390, height: 780 }, hasTouch: true });
  try {
    await page.route("**/board-test", (route) => route.fulfill({ contentType: "text/html", body: `<iframe id="round"></iframe>
      <script type="module">
        import { Board } from "/core/client/game-board.ts";
        import { GoalSign } from "/games/war/client/goal.ts";
        import { Campaign } from "/games/war/campaign.ts";
        Object.assign(window, { Board, GoalSign, Campaign });
      </script>` }));
    await page.goto(url + "/board-test");
    const result = await page.evaluate(() => {
      const { Board, GoalSign, Campaign } = window as any;
      const frame = document.querySelector("iframe")!, d = frame.contentDocument!, board = new Board(), sign = new GoalSign();
      d.body.innerHTML = '<div class="gh-stake"><b>Fight</b></div>';
      d.body.append(board.root);
      const people = [8, 4, 4, 1].map((points, i) => ({ id: String(i), name: "Twin", skin: {}, color: "#ffff00", points }));
      const war = Campaign.start(() => 0.4, people.map((p) => [p.id]), { economy: false }).state;
      const seen = { stage: "play", round: { id: "r" }, choices: { 0: 0, 1: 1, 2: 2, 3: 0 }, war, people: Object.fromEntries(people.map((p) => [p.id, p])) };
      board.update({ phase: "playing", me: "3", people }, 0.1, 390, 780, 0.8);
      sign.update(seen, "3", frame, 1000);
      return {
        mine: document.querySelector("#war-goal em")?.textContent,
        rivals: [...d.querySelectorAll<HTMLElement>(".gh-row:has(.war-mark)")].map((e) => e.dataset.id),
        places: [...d.querySelectorAll<HTMLElement>(".gh-row")].map((e) => e.dataset.place),
      };
    });
    expect(result).toEqual({ mine: "4th", rivals: ["0"], places: ["1", "2", "2", "4"] });
  } finally { await page.close(); }
}, 30_000);

there("the map of a war starts whole again after a battle, and shows a ring for every planet in the list", async () => {
  const page = await browser!.newPage({ viewport: { width: 1280, height: 720 } });
  try {
    await page.route("**/map-test", (route) => route.fulfill({ contentType: "text/html", body: `<canvas id="game"></canvas>
      <script type="module">
        import { loadModels } from "/core/client/models.ts";
        import { WarView } from "/games/war/client/view.ts";
        import { Campaign } from "/games/war/campaign.ts";
        import { Finale } from "/games/war/finale.ts";
        import { defaultContent } from "/games/war/library.ts";
        await loadModels();
        Object.assign(window, { WarView, Campaign, Finale, defaultContent });
      </script>` }));
    await page.goto(url + "/map-test");
    await page.waitForFunction(() => "WarView" in window, undefined, { timeout: 30_000 });
    const result = await page.evaluate(() => {
      const { WarView, Campaign, Finale, defaultContent } = window as any, colors = ["#ff6b6b", "#4cc9f0", "#ffd166", "#80ed99", "#c77dff", "#ff9f1c"];
      const view = new WarView(document.querySelector("canvas")), { skins } = defaultContent(), ids = colors.map((_, i) => `p${i}`), people = Object.fromEntries(ids.map((id, i) => [id, { name: id, color: i, skin: "", bot: true }]));
      const war = (seed: number) => Campaign.start(() => seed, ids.map((id) => [id]), { chapters: 1, turns: 1, economy: false }), seen = (c: any, stage: string) => ({ stage, war: c.state, people, here: ids, chosen: [], go: [], choices: {}, flights: [], offers: [], round: null, last: null });
      const front = (c: any) => ({ ...structuredClone(Finale.from(() => 0.5, c, 60).state), pause: 0 }), show = (c: any, f: any, stage: string, reach: number[] = []) => { view.update(seen(c, stage), f, colors, skins, Object.fromEntries(ids.map((id, i) => [id, colors[i]])), { side: 0, reach: new Set(reach), mine: -1, selected: -1, targets: new Set(), routes: [] }); view.render(0.05); };
      const homes = () => [...view.places()].filter((p: any) => p.i < 0).map((p: any) => `${p.x.toFixed(2)} ${p.z.toFixed(2)}`), planets = () => [...view.places()].filter((p: any) => p.i >= 0).length;
      const one = war(0.2), eaten = front(one); show(one, front(one), "finale"); const before = homes();
      for (const i of [0, 1, 2]) eaten.nodes[i].gone = true;
      show(one, eaten, "finale"); const left = planets();
      const two = war(0.2); for (const x of two.state.sides) x.seat = (x.seat + 1) % 6; show(two, front(two), "finale");
      const again = { planets: planets(), moved: homes().every((h, i) => h !== before[i]), taps: [0, 1, 2].map((i) => { const at = view.screen(i); return view.pick(at.x, at.y); }) };
      // Rings: how many the graphics card draws, after a turn that began with fewer.
      const gl = view.renderer.getContext(), draw = gl.drawElementsInstanced.bind(gl); let drawn = 0;
      gl.drawElementsInstanced = (...a: any[]) => { if (drawing) drawn = a[4]; draw(...a); };
      let drawing = false; view.rings.mesh.onBeforeRender = () => { drawing = true; }; view.rings.mesh.onAfterRender = () => { drawing = false; };
      const three = war(0.2), rings = [[0], [0, 1, 2, 3, 4, 5, 6, 7], [0, 1]].map((reach) => { drawn = 0; show(three, null, "choose", reach); return drawn; });
      return { all: one.state.planets.length, left, again, rings };
    });
    expect(result).toEqual({ all: result.all, left: result.all - 3, again: { planets: result.all, moved: true, taps: [0, 1, 2] }, rings: [1, 8, 2] });
  } finally { await page.close(); }
}, 60_000);

there("a full phone scoreboard leaves the clock, tip and play area usable", async () => {
  const page = await browser!.newPage({ viewport: { width: 390, height: 780 }, hasTouch: true });
  try {
    await page.route("**/scores-test", (route) => route.fulfill({ contentType: "text/html", body: `
      <link rel="stylesheet" href="/core/client/style.css">
      <div id="plates"></div><div id="hud"></div>
      <script type="module">
        import { GameHud } from "/core/client/game-hud.ts";
        const hud = new GameHud({ menu() {} });
        const people = Array.from({ length: 12 }, (_, i) => ({ id: String(i), name: "Scout", skin: {}, color: "#ffc94d", hearts: 2 }));
        const draw = () => hud.update({ phase: "playing", me: "11", people, heads: new Map(), actions: [], touch: true, clock: 61, line: "Stay out of the light!" }, .1);
        draw();
        addEventListener("pointerup", draw);
      </script>` }));
    await page.goto(url + "/scores-test");
    await page.locator(".gh-row.me").waitFor();
    const hidden = await page.locator(".gh-row.away").evaluateAll((rows) => rows.filter((row) => {
      const r = row.getBoundingClientRect();
      return !document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)?.closest(".gh-board");
    }).length);
    expect(hidden).toBe(9);
    await page.locator(".gh-row.me").tap();
    await page.locator(".gh-board.open").waitFor();
    expect(await page.locator(".gh-row:not(.away)").count()).toBe(12);
    const clear = await page.locator(".gh-clock, .gh-line").evaluateAll((items) => {
      const board = document.querySelector(".gh-board")!.getBoundingClientRect();
      return items.every((item) => { const r = item.getBoundingClientRect(); return r.right <= board.left || r.top >= board.bottom; });
    });
    expect(clear).toBe(true);
  } finally { await page.close(); }
}, 30_000);

there("match awards, badges and crown graphs on a phone keep personal prizes off the big screen", async () => {
  const page = await browser!.newPage({ viewport: { width: 320, height: 568 }, hasTouch: true });
  try {
    await page.route("**/story-test", (route) => route.fulfill({ contentType: "text/html", body: `
      <link rel="stylesheet" href="/core/client/style.css">
      <div id="story" hidden></div>
      <script type="module">
        import { StoryView } from "/core/client/story.ts";
        const view = new StoryView({ again: "Another battle", back: "Winners", tabs: ["prizes", "battle", "numbers"] }, () => {});
        const people = { a: { name: "Rook" }, b: { name: "Juno" } };
        const sides = Object.keys(people).map(id => ({ people: [id], stars: 0, color: id === "a" ? "blue" : "red" }));
        const story = { games: [], crowns: [[0, 0], [4.4, 4.3]], acts: [0] };
        const prizes = () => [{ id: "a", icon: "👑", title: "Close call", text: "Won the battle." }];
        view.openHome = () => document.title = "My prizes";
        window.show = watch => { view.show(); view.update({ people, sides, story, prizes, counted: [], winners: [0], me: watch ? "" : "a", side: watch ? -1 : 0, watch }); };
        window.show(false);
      </script>` }));
    await page.goto(url + "/story-test");
    const button = (name: string) => page.getByRole("button", { name, exact: true });
    await button("My prizes").tap();
    expect(await page.title()).toBe("My prizes");
    await button("Achievements").tap();
    await page.locator("#story .achievements li").first().waitFor();
    await button("Last battle").tap();
    const line = page.locator("#story .lines button").first();
    await line.tap();
    expect(await line.getAttribute("aria-pressed")).toBe("true");
    await page.getByRole("slider").press("Home");
    expect(await line.locator("b").textContent()).toBe("0");
    await button("Numbers").tap();
    expect(await page.locator("#story td.top").textContent()).toBe("4.4");
    await page.keyboard.press("Escape");
    expect(await page.locator("#story").isHidden()).toBe(true);
    await page.evaluate(() => (window as any).show(true));
    expect(await page.locator("#story article b").textContent()).toBe("Close call");
    expect(await button("My prizes").count() + await button("Achievements").count()).toBe(0);
  } finally { await page.close(); }
}, 30_000);
