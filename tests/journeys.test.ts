import { existsSync, readFileSync } from "node:fs";
import { Client, type Room } from "@colyseus/sdk";
import { devices, type Page } from "playwright-core";
import { afterAll, beforeAll, describe, expect, test, type TestContext } from "vitest";
import { allGames, openGames, tables } from "../core/server/games.ts";
import { openSite, pageOf, testBrowser, visit } from "../scripts/site.ts";

// What people do in the main menu, between games and with several devices, in the Edge or Chrome of this PC. Every game by itself is in pages.test.ts.
// These go side by side. Tests that need the same room are in one group, and go in order.
const browser = await testBrowser(), there = browser ? test.concurrent : test.skip, inOrder = (name: string, run: (t: TestContext) => Promise<void>, timeout: number) => test.skipIf(!browser)(name, { concurrent: false, timeout }, run);
let site: Awaited<ReturnType<typeof openSite>>, url = "";

beforeAll(async () => { if (browser) ({ url } = site = await openSite()); }, 60_000);
afterAll(async () => { await browser?.close(); await site?.close(); });

/** Past the title. Somebody new comes in the dressing room, and everybody else in the main menu. */
async function start(page: Page): Promise<void> {
  const begin = page.getByRole("button", { name: /to start$/ });
  await begin.waitFor({ timeout: 30_000 });
  await begin.dispatchEvent("click");
  await begin.waitFor({ state: "hidden", timeout: 30_000 });
}
const dockReady = (page: Page) => page.locator("#title .home .dock").evaluate((e) => Promise.all(e.getAnimations().map((a) => a.finished)));
const myName = (page: Page) => page.locator("#menu .who.me b").textContent();

// The main menu shows which match goes on, so only one of these can go on at a time.
describe.concurrent("a match that others can join", () => {
  inOrder("Auto TV waits for the first game, pins in place and switches without taking a seat", async ({ expect, onTestFinished }) => {
    // Other journeys visit Ship and join Splat. Only these two matches should be on air here.
    const { url, port, close } = await openSite(["splat", "crumble"]);
    onTestFinished(close);
    const device = await browser!.newContext(), tv = await device.newPage(), errors: string[] = [], players: Room[] = [];
    tv.on("pageerror", e => errors.push(e.message));
    const join = async (id: string) => {
      const room = await new Client(`ws://localhost:${port}/play/${id}`).join(id, { name: "Player" });
      players.push(room); room.onMessage("*", () => {}); room.send("match", { start: true });
      return room;
    };
    const press = (name: string) => tv.getByRole("button", { name, exact: true }).click();
    const screen = tv.locator(".channel-screen");
    try {
      await tv.goto(url + "/?watch");
      await press("Watch Auto TV");
      await tv.getByText("Waiting for a match").waitFor();
      expect(await screen.count()).toBe(0);
      const length = await tv.evaluate(() => history.length), a = await join("splat");
      await screen.waitFor();
      await tv.frameLocator(".channel-screen").locator("body.watch").waitFor();
      expect(await screen.getAttribute("src")).toContain("/splat?watch");
      await press("Stay here");
      const saved = await screen.elementHandle();
      expect(tv.url()).toBe(url + "/?watch=splat");
      const b = await join("crumble");
      await press("Auto TV");
      await tv.getByRole("button", { name: "Next" }).waitFor();
      expect(await saved!.evaluate(frame => frame.isConnected)).toBe(true);
      await press("Next");
      await expect.poll(() => screen.getAttribute("src")).toContain("/crumble?watch");
      const { games } = await (await fetch(url + "/games")).json();
      expect([games.splat.people, games.crumble.people, await screen.count()]).toEqual([1, 1, 1]);
      b.send("match", { lobby: true });
      await expect.poll(() => screen.getAttribute("src")).toContain("/splat?watch");
      expect(await tv.evaluate(() => history.length)).toBe(length);
      a.send("match", { lobby: true });
      await tv.getByText("Waiting for a match").waitFor();
      await press("Channels");
      await tv.locator(".station").first().waitFor();
      expect(tv.url()).toBe(url + "/?watch");
      expect(errors).toEqual([]);
    } finally { await device.close(); await Promise.all(players.map(room => room.leave())); }
  }, 100_000);

  inOrder("Party goes straight to its lobby, and a friend comes to the host's tournament", async ({ expect }) => {
    const host = await browser!.newContext({ viewport: { width: 390, height: 780 }, isMobile: true, hasTouch: true });
    const guest = await browser!.newContext();
    try {
      const page = await host.newPage(), friend = await guest.newPage(), errors: string[] = [];
      for (const p of [page, friend]) p.on("pageerror", (e) => errors.push(e.message));
      await page.goto(url + "/?as=planner"); await start(page);
      await page.getByRole("button", { name: "Done" }).tap({ timeout: 30_000 }); await dockReady(page);
      const party = page.locator('.tile[data-place="party"]'), war = page.locator('.tile[data-place="war"]');
      expect(await war.evaluate((el) => el.clientHeight)).toBeGreaterThan(await party.evaluate((el) => el.clientHeight));
      await party.tap();
      await page.locator("#menu .other").getByRole("button", { name: "Tournament" }).tap({ timeout: 60_000 });
      await page.getByRole("button", { name: "Start tournament" }).waitFor();
      expect(page.url()).toBe(url + "/party?as=planner");
      await friend.goto(url + "/?as=friend"); await start(friend);
      await friend.getByRole("button", { name: "Done" }).click({ timeout: 30_000 });
      await friend.locator('.tile[data-place="party"] i:not(:empty)').waitFor();
      await friend.locator('.tile[data-place="party"]').click();
      await friend.getByRole("dialog", { name: "Tournament" }).waitFor();
      expect(await friend.getByRole("button", { name: "Start tournament" }).count()).toBe(0);
      await page.getByRole("button", { name: "Back to Party" }).tap();
      await friend.locator("dialog.tourney").waitFor({ state: "hidden" });
      expect(errors).toEqual([]);
    } finally { await guest.close(); await host.close(); }
  }, 120_000);

  inOrder("one tap in the main menu joins the live war, and the guest can still get help and sit out", async () => {
    const host = await browser!.newContext(), guest = await browser!.newContext({ viewport: { width: 390, height: 780 }, isMobile: true, hasTouch: true });
    try {
      const { page, errors } = await visit(host, url + "/war?as=host");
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

  inOrder("a host can put two different Splat rounds on a tournament playlist from a phone", async ({ expect }) => {
    const device = await browser!.newContext({ viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true });
    try {
      const { page, errors } = await visit(device, url + "/party?as=planner");
      const tap = (name: string) => page.getByRole("button", { name, exact: true }).tap();
      await tap("Tournament");
      await page.getByLabel("Find a game").fill("Capture the Flag");
      await tap("Add Splat"); await tap("Capture the Flag"); await tap("Map"); await tap("Dry Crossing");
      await tap("Rules"); await tap("1:30"); await tap("Add round");
      await page.getByLabel("Find a game").fill("Splat");
      await tap("Add Splat"); await tap("Gun Game"); await tap("Map"); await tap("Main Street");
      await tap("Add round"); await tap("Playlist");
      await tap("Edit Splat, row 2"); await tap("Rules"); await tap("1:00"); await tap("Save changes");
      const row = (n: number) => page.locator(".round-name").nth(n).innerText();
      await expect.poll(() => row(1)).toMatch(/Gun Game\s+Main Street · 1:00/i);
      expect(await row(0)).toMatch(/Capture the Flag\s+Dry Crossing · 1:30/i);
      await page.screenshot({ path: "test-results/tournament-playlist.png" });
      await tap("Remove Splat, row 2"); await tap("Remove Splat, row 1"); await tap("Back to Party");
      await page.locator("dialog.tourney").waitFor({ state: "hidden" });
      expect(errors).toEqual([]);
    } finally { await device.close(); }
  }, 90_000);

  inOrder("a tournament where everybody votes from all games, and the host changes the winner on a phone", async ({ expect, onTestFinished }) => {
    const { url, close } = await openSite(["party", "crumble", "splat", "golf", "minigames", "race"], { practice: false });
    onTestFinished(close);
    const small = await browser!.newContext({ viewport: { width: 390, height: 780 }, isMobile: true, hasTouch: true }), big = await browser!.newContext({ viewport: { width: 1280, height: 720 } });
    try {
      const { page, errors } = await visit(small, url + "/party?as=host");
      const friend = await visit(big, url + "/party?as=friend"), tap = (name: string) => page.getByRole("button", { name, exact: true }).tap();
      await tap("Tournament"); await tap("Vote · All games"); await tap("4 rounds");
      await expect.poll(() => page.locator(".tourney footer b").innerText()).toMatch(/4 rounds/i);
      await page.screenshot({ path: "test-results/tournament-voting-setup.png" });
      await tap("Vote · 3 games"); await tap("Vote · All games");
      await tap("Start tournament");
      const option = (p: Page) => p.locator(".option", { has: p.locator("b", { hasText: /^Splat$/i }) });
      await option(friend.page).waitFor({ timeout: 20_000 });
      expect(await friend.page.locator(".option").count()).toBeGreaterThan(20);
      await option(friend.page).click();
      await page.waitForTimeout(1500);
      await friend.page.screenshot({ path: "test-results/tournament-voting-all.png" });
      await page.screenshot({ path: "test-results/tournament-voting-all-phone.png" });
      await option(page).tap();
      await friend.page.locator(".wheel-row").first().waitFor(); await friend.page.screenshot({ path: "test-results/tournament-voting-wheel.png" });
      const change = page.getByRole("button", { name: "Change settings" });
      await change.waitFor({ timeout: 30_000 });
      await friend.page.getByText("The host can change the settings").waitFor();
      await page.screenshot({ path: "test-results/tournament-voting-adjust.png" });
      await change.tap();
      await friend.page.getByText("is changing the settings").waitFor();
      await friend.page.screenshot({ path: "test-results/tournament-voting-wait.png" });
      await tap("Gun Game"); await tap("Map"); await tap("Main Street"); await tap("Rules"); await tap("1:00");
      await page.screenshot({ path: "test-results/tournament-voting-picker.png" });
      await tap("Play this");
      await friend.page.locator("#round.in").waitFor({ state: "attached", timeout: 60_000 });
      const seen = await page.evaluate(() => (window as unknown as { party: { seen(): { stage: string; trip: { seconds: number }; tournament: { games: unknown[] } } } }).party.seen());
      expect(seen.tournament.games).toEqual([{ game: "splat/splatrace", settings: { mode: "gungame", level: "street", seconds: 60 } }]);
      expect(seen.trip.seconds).toBe(60);
      expect([...errors, ...friend.errors]).toEqual([]);
    } finally { await small.close(); await big.close(); }
  }, 180_000);

  inOrder("the round of a party fills the screen, and its vote has a picture and a line for every game", async ({ expect }) => {
    const device = await browser!.newContext({ viewport: { width: 1280, height: 720 } });
    try {
      const { page, errors } = await visit(device, url + "/party?as=host");
      const tv = await device.newPage(), streams: URL[] = [];
      tv.on("websocket", socket => {
        const address = new URL(socket.url());
        if (address.pathname.startsWith("/play/")) streams.push(address);
      });
      tv.on("pageerror", e => errors.push(e.message));
      await tv.goto(url + "/?watch");
      const channels = tv.locator(".station");
      await expect.poll(() => channels.count(), { timeout: 20_000 }).toBe(openGames.length + Object.keys(tables).length);
      const party = channels.filter({ has: tv.locator("strong", { hasText: /^Party$/i }) });
      await party.click();
      const stage = tv.frameLocator(".channel-screen");
      await stage.locator("body.watch").waitFor();
      // Everybody votes at once, so that the round comes soon.
      await page.evaluate(() => { const { room } = (window as unknown as { party: { room: Room } }).party; for (const [key, value] of [["vote", 6], ["draw", 6]]) room.send("content", { op: "set", group: "world", id: "main", key, value }); });
      await page.getByRole("button", { name: "Start match" }).click();
      await page.locator(".option").first().waitFor({ timeout: 20_000 });
      expect(await page.locator(".option .about").evaluateAll((all) => all.map((a) => !!a.textContent))).toEqual([true, true, true]);
      await page.screenshot({ path: "test-results/party-vote.png" });
      const round = page.locator("#round"); await round.waitFor({ state: "attached", timeout: 60_000 });
      expect(await round.boundingBox()).toEqual({ x: 0, y: 0, width: 1280, height: 720 });
      // It loads behind the wheel. After that, what is in the middle and in the corners is the round, and nothing of the party.
      await expect.poll(() => page.evaluate(() => [[640, 360], [5, 5], [1275, 5], [5, 715], [1275, 715]].map(([x, y]) => document.elementFromPoint(x, y)?.id)), { timeout: 30_000 }).toEqual(Array(5).fill("round"));
      await page.waitForTimeout(3000); await page.screenshot({ path: "test-results/party-round.png" });
      const onAir = stage.locator("#round");
      await onAir.waitFor({ state: "attached" });
      const link = new URL((await onAir.getAttribute("src"))!, url);
      expect(link.searchParams.has("watch")).toBe(true);
      expect(link.searchParams.get("round")).toBe(new URL((await round.getAttribute("src"))!, url).searchParams.get("round"));
      await stage.frameLocator("#round").locator(".tv-show").waitFor({ timeout: 30_000 });
      // Both the Party channel and the round inside it use TV delivery.
      await expect.poll(() => streams.length).toBeGreaterThanOrEqual(2);
      expect(streams.every(s => s.searchParams.get("tv") === "1")).toBe(true);
      const info = (await (await fetch(url + "/games")).json()).games.party;
      expect(info.people).toBe(1);
      await tv.screenshot({ path: "test-results/party-tv.png" });
      // When both connections drop, the round must not keep playing behind another reconnect screen.
      const lost = await stage.locator("body").evaluate(async () => {
        await (window as unknown as { party: { room: Room } }).party.room.leave(false);
        return [document.querySelectorAll("#round").length, document.querySelectorAll(".notice[role=status]").length];
      });
      expect(lost).toEqual([0, 1]);
      await tv.getByRole("button", { name: "Channels" }).click();
      await channels.first().waitFor();
      expect(info.mode).toBeTruthy();
      await expect.poll(() => party.locator("small").innerText(), { timeout: 10_000 }).toContain(info.mode);
      expect(await tv.locator(".channel-screen").count()).toBe(0);
      // The next tests start a party of their own, with the normal settings.
      await page.evaluate(() => { const { room } = (window as unknown as { party: { room: Room } }).party; for (const key of ["vote", "draw"]) room.send("content", { op: "reset", group: "world", id: "main", key }); room.send("match", { lobby: true }); });
      await page.getByRole("button", { name: "Start match" }).waitFor({ timeout: 20_000 });
      expect(errors).toEqual([]);
    } finally { await device.close(); }
  }, 150_000);

  inOrder("the picture of the lobby is gone during a match, and comes back after it", async ({ expect }) => {
    const device = await browser!.newContext({ viewport: { width: 640, height: 360 } }), { page, errors } = await visit(device, url + "/crumble");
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
});

// These all use the room of the first game.
describe.concurrent("the first game", () => {
  inOrder("the host changes the bots, and finds every setting on top of everything else", async ({ expect }) => {
    const device = await browser!.newContext({ viewport: { width: 1280, height: 720 } }), { page, errors } = await visit(device, url + `/${allGames[0]}?as=boss`), bots = () => page.locator("#menu .crew .who.bot").count();
    try {
      await page.setViewportSize({ width: 900, height: 540 });
      await page.locator("#menu .cog").click(); await page.getByRole("button", { name: "Game rules" }).click();
      await page.setViewportSize({ width: 1280, height: 720 });
      const before = await bots(); await page.locator("#menu .crew .more").click(); await expect.poll(bots).toBe(before + 1);
      // And away with one of them.
      await page.locator("#menu .crew .who.bot").first().click(); await expect.poll(bots).toBe(before);
      await page.getByRole("button", { name: "Advanced menu" }).click();
      /** What is really there in the middle and in the corners of the console. */
      await expect.poll(() => page.evaluate(() => { const box = document.querySelector("#admin")!, r = box.getBoundingClientRect(); return r.width > 100 && [[0.5, 0.5], [0.06, 0.06], [0.94, 0.94], [0.06, 0.94]].every(([x, y]) => box.contains(document.elementFromPoint(r.left + r.width * x, Math.min(innerHeight - 4, r.top + r.height * y)))); }), { timeout: 10_000 }).toBe(true);
      await page.screenshot({ path: "test-results/console.png" });
      expect(errors).toEqual([]);
    } finally { await device.close(); }
  }, 60_000);

  inOrder("the flight to another page goes on where it was", async () => {
    const device = await browser!.newContext({ viewport: { width: 1280, height: 720 } }), page = await device.newPage(), id = "party";
    await page.goto(url); await start(page); await page.getByRole("button", { name: "Done" }).click({ timeout: 30_000 }); await dockReady(page);
    await page.locator(`.tile[data-place="${id}"]`).click();
    await page.locator("#curtain.open").waitFor({ state: "attached" });
    const name = () => page.evaluate(() => ({ name: document.querySelector("#curtain b")?.textContent, tip: document.querySelector("#curtain p")?.textContent })), one = await name();
    await page.waitForURL(`**${pageOf(id)}`, { waitUntil: "commit" }); await page.waitForFunction(() => !!document.querySelector("#curtain b")); expect(await name()).toEqual(one);
    // And it makes room for the lobby.
    await page.locator("#curtain.up").waitFor({ state: "attached", timeout: 60_000 }); await page.locator("#menu .big").waitFor({ timeout: 60_000 });
    await device.close();
  }, 120_000);

  inOrder("you stay the same player after closing the tab, in a second tab, and on another device", async ({ expect }) => {
    const [game] = allGames, device = await browser!.newContext(), { page: first } = await visit(device, url + `/${game}`);
    await first.getByRole("button", { name: "You", exact: true }).click(); await first.getByRole("button", { name: "Change character" }).click();
    await first.getByLabel("Your name").fill("Nomad");
    // Without a graphics card the dressing room can stop the page for a few seconds when it opens.
    await expect.poll(() => myName(first), { timeout: 10_000 }).toBe("Nomad");
    const { page: second } = await visit(device, url + `/${game}`);
    await first.locator(".notice", { hasText: "somewhere else" }).waitFor();
    expect(await myName(second)).toBe("Nomad");
    await first.close();

    const other = await browser!.newContext(), { page: phone } = await visit(other, url + `/${game}`);
    // The other page hears of it a moment later.
    await expect.poll(() => second.locator("#menu .who:not(.bot, .more)").count(), { timeout: 10_000 }).toBe(2);
    // Another device has its own player, until somebody logs in there.
    await second.goto(url); await phone.goto(url);
    await start(second); await start(phone);
    const logIn = async (page: Page, sure: string) => {
      await page.getByRole("button", { name: "Settings" }).click();
      await page.locator(".account").getByRole("button", { name: "Log in" }).click();
      await page.getByLabel("Your name", { exact: true }).last().fill("nomad");
      await page.getByLabel("PIN", { exact: true }).fill("2468");
      await page.getByRole("button", { name: "Let's go" }).click();
      if (sure) { await page.getByLabel("PIN once more").last().fill("2468"); await page.getByRole("button", { name: sure }).click(); }
    };
    await logIn(second, "Make it mine");
    await second.locator(".login").waitFor({ state: "detached" });
    await second.goto(`${url}/${game}`); await second.locator("#menu .big").waitFor({ timeout: 60_000 });
    // The page saves who you are now and then loads itself again. Going somewhere else before that is done can hang.
    await Promise.all([phone.waitForEvent("load", { timeout: 60_000 }), logIn(phone, "")]);
    await phone.goto(`${url}/${game}`);
    await second.locator(".notice", { hasText: "somewhere else" }).waitFor({ timeout: 30_000 });
    await phone.locator("#menu .big").waitFor({ timeout: 60_000 });
    await expect.poll(() => myName(phone)).toBe("nomad");
    expect(await phone.locator("#menu .who:not(.bot, .more)").count()).toBe(1);
    await device.close(); await other.close();
  }, 180_000);

  inOrder("a lost connection comes back by itself", async () => {
    const [game] = allGames, device = await browser!.newContext(), { page } = await visit(device, url + `/${game}`), name = await myName(page);
    // It is there for half a second only, so look before the restart.
    const seen = page.locator(".notice", { hasText: "Reconnecting" }).waitFor({ timeout: 20_000 });
    await Promise.all([seen, fetch(`${url}/restart/${game}`, { method: "POST", headers: { "x-party-games": "1" } })]);
    await page.waitForFunction(() => !document.querySelector(".notice") && !!document.querySelector("#menu .who.me"), undefined, { timeout: 60_000 });
    expect(await myName(page)).toBe(name);
    await device.close();
  }, 120_000);
});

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
    await page.locator("#menu .cog").tap();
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

there("the main menu shows every game", async ({ expect }) => {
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
  // Games goes straight to a lobby, where everything there is stands in one list: the evenings, the big games and every minigame.
  const info = (id: string) => JSON.parse(readFileSync(`games/${id}/game.json`, "utf8")) as { collection?: boolean; rounds?: Record<string, { name: string }> };
  const single = openGames.flatMap((id) => [id, ...Object.keys(tables).filter((t) => tables[t] === id)]).filter((id) => id !== "ship"), sets = single.filter((id) => !tables[id] && info(id).collection);
  const small = sets.flatMap((id) => Object.keys(info(id).rounds!).map((mode) => `${id}/${mode}`));
  await page.getByRole("button", { name: "Games", exact: true }).click();
  await page.locator("#menu .picker .pic").first().waitFor({ timeout: 60_000 });
  await expect.poll(async () => (await page.locator(".picker .pic[data-id]:not([data-id=''])").evaluateAll((all) => all.map((a) => (a as HTMLElement).dataset.id))).sort(), { timeout: 30_000 }).toEqual([...single.filter((id) => !sets.includes(id)), ...small].sort());
  await expect.poll(() => page.locator(".picker .pic img").evaluateAll((all) => all.every((i) => (i as HTMLImageElement).naturalWidth > 0))).toBe(true);
  await page.screenshot({ path: "test-results/all-games.png" });
  // One click on a minigame goes to its lobby, with that one on the card.
  const last = small.at(-1)!, [to, round] = last.split("/");
  await page.locator(`.picker .pic[data-id="${last}"]`).click();
  await page.waitForURL(`**${pageOf(to)}*`, { waitUntil: "commit" });
  await expect.poll(() => page.evaluate((g) => (window as any)[g]?.state?.mode, to), { timeout: 60_000 }).toBe(round);
  await page.close();
}, 120_000);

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
    await page.getByRole("button", { name: "Leaderboards and achievements" }).waitFor();
    // The shortcut offers the busiest live game, even with two games running.
    await page.getByRole("button", { name: touch ? /^Join War/ : /^Join Party/ }).waitFor();
    // Nothing fell off the screen to make room for the two buttons.
    await dockReady(page);
    expect(await inside("#title .home nav button, #title .records button, #title .onward")).toEqual([]);
    await page.screenshot({ path: `test-results/main-menu-${width}.png` });
    if (touch) {
      // The practice button used to cover the square on a phone held sideways.
      await page.locator("#title .share .qr").tap();
      await page.locator(".bigqr .shut").tap();
    }
    await press("Leaderboards and achievements");
    for (const tab of ["Stats", "Awards", "Skill"]) await press(tab);
    await page.locator("#boards .board p").first().waitFor();
    // All games together, until you pick one.
    expect(await page.locator("#boards select").first().evaluate((s) => [(s as HTMLSelectElement).value, (s as HTMLSelectElement).selectedOptions[0].text])).toEqual(["", "All games"]);
    expect(await inside("#boards, #boards .close")).toEqual([]);
    await page.screenshot({ path: `test-results/main-menu-leaderboards-${width}.png` });
    await (touch ? page.locator("#boards .close").tap() : page.locator("#boards .close").click());
    expect(await page.locator("#boards").isVisible()).toBe(false);
    await press("Leaderboards and achievements"); await press(/^Achievements$/);
    // Every game that has some gets its own part.
    await page.locator("#list h2").first().waitFor(); expect(await page.locator("#list h2").count()).toBe(allGames.filter((id) => existsSync(`games/${id}/achievements.ts`)).length + 1);
    expect(await inside("#list, #list .close")).toEqual([]);
    await page.screenshot({ path: `test-results/main-menu-achievements-${width}.png` });
    await page.keyboard.press("Escape");
    expect(await page.locator("#list").isVisible()).toBe(false);
    expect(errors).toEqual([]);
    // The menu asks for /games all the time, also at the moment that the page closes.
  } finally { await page.unrouteAll({ behavior: "ignoreErrors" }); await device.close(); }
}, 90_000);

there("the back button of a phone closes what lies over the main menu, and only leaves from the menu itself", async ({ expect }) => {
  const device = await browser!.newContext({ viewport: { width: 390, height: 780 }, hasTouch: true, isMobile: true }), page = await device.newPage(), menu = page.locator("#title .home"), errors: string[] = [];
  const back = async (closed: string) => { await page.goBack(); await page.locator(closed).waitFor({ state: "hidden" }); await menu.waitFor(); expect(page.url()).toBe(`${url}/`); };
  try {
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto(url);
    await start(page);
    await page.locator("#title .you").waitFor({ timeout: 30_000 });
    await back("#title .you");
    const all: [name: string | RegExp, what: string][] = [["My look", "#title .you"], ["Settings", "#title .box"], ["Leaderboards and achievements", "#boards"], [/^Friends join/, ".scrim.over"]];
    for (const [name, what] of all) {
      await page.getByRole("button", { name }).tap();
      await page.locator(what).waitFor({ timeout: 30_000 });
      await back(what);
    }
    // Closing something with its own button leaves nothing behind to go back through.
    await page.getByRole("button", { name: "Leaderboards and achievements" }).tap();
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

// Both journeys below use Last Battle. The first fills every seat, the second needs its own host.
inOrder("a sideways guest can see everyone, and the ready and host controls", async ({ expect }) => {
  const phone = await browser!.newContext({ ...devices["Pixel 5"], viewport: { width: 780, height: 390 } });
  const guests: Room[] = [];
  const join = async (name: string) => {
    const room = await new Client(`ws://localhost:${site.port}/play/war`).join("war-battle", { name });
    guests.push(room);
    room.onMessage("*", () => {});
    return room;
  };
  try {
    await join("Mila");
    await join("Joost");
    const { page, errors } = await visit(phone, url + "/war?table=battle&as=Puck");
    const roster = async (size: number) => {
      await expect.poll(() => page.locator("#menu .who").evaluateAll((rows) => {
        const controls = document.querySelector("#menu .go")!.getBoundingClientRect();
        return rows.filter((row) => {
          const r = row.getBoundingClientRect();
          return r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth && controls.bottom <= innerHeight + 1 && row.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 3));
        }).length;
      }), { timeout: 10_000 }).toBe(size);
    };
    await roster(8);
    await page.getByRole("button", { name: "I'm ready" }).tap();
    await page.locator("#menu .crew .who.me.set").waitFor();
    // The five starting bots give up their seats as people join.
    for (const name of ["Pip", "Moss", "Robin", "Nova", "Pablo", "Jasper", "Anne", "Fleur", "WindmillWizard"]) (await join(name)).send("profile", { ready: true });
    await page.locator("#menu .crew .who.set", { hasText: "WindmillWizard" }).waitFor();
    await roster(12);
    await page.getByRole("button", { name: "Take back host" }).tap();
    await page.getByRole("button", { name: "Start match" }).waitFor();
    await roster(12);
    // No bots, and no room for one more.
    expect(await page.locator("#menu .side .count").textContent()).toBe("12 players");
    expect(await page.locator("#menu .crew .more").count()).toBe(0);
    // How good the bots are stands with the players, for everybody to see.
    const level = page.locator("#menu .side").getByRole("combobox", { name: "Bots" });
    expect(await level.inputValue()).toBe("");
    for (const value of ["on", ""]) { await level.selectOption(value); await page.waitForTimeout(500); expect(await level.inputValue()).toBe(value); }
    expect(errors).toEqual([]);
  } finally {
    await phone.close();
    await Promise.all(guests.map((room) => room.leave()));
  }
}, 60_000);

inOrder("at the end of a battle everybody can go to the main menu, and the host can take all back to the lobby", async () => {
  const contexts = [await browser!.newContext({ viewport: { width: 1280, height: 720 } }), await browser!.newContext({ viewport: { width: 390, height: 780 }, hasTouch: true, isMobile: true })];
  try {
    const [{ page: host, errors }, { page: guest }] = [await visit(contexts[0], url + "/war?table=battle&as=Rook"), await visit(contexts[1], url + "/war?table=battle&as=Juno")];
    await host.getByRole("button", { name: "Start match" }).waitFor();
    // As short as a battle can be.
    await host.evaluate(() => { const { room } = (window as any).war; for (const [key, value] of Object.entries({ countdown: 1, acts: 1, act: 20 })) room.send("content", { op: "set", group: "modes", id: "quick", key, value }); room.send("match", { mode: "quick", practice: "never", start: true }); });
    const way = (page: Page, name: string) => page.locator("#victory .we-ways button", { hasText: name });
    for (const page of [host, guest]) await page.waitForFunction(() => (window as any).war.stage() === "over", undefined, { timeout: 60_000 });
    for (const page of [host, guest]) { while (!(await way(page, "Main menu").isVisible())) { await page.locator("#victory footer button", { hasText: "Skip" }).click({ timeout: 2000 }).catch(() => {}); } }
    expect(await way(guest, "Lobby").count()).toBe(0);
    const covered = (page: Page) => page.locator("#victory :is(.we-ways, footer) button").evaluateAll((all) => all.filter((b) => { const r = b.getBoundingClientRect(); return r.left < 0 || r.right > innerWidth || !b.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)); }).map((b) => b.textContent));
    for (const [page, width, height] of [[host, 1280, 720], [host, 740, 340], [host, 360, 700], [guest, 390, 780]] as const) {
      await page.setViewportSize({ width, height }); await page.waitForTimeout(1200);
      expect(await covered(page)).toEqual([]);
      await page.screenshot({ path: `test-results/battle-end-${page === host ? "host" : "guest"}-${width}.png` });
    }
    // The graphs have a way out too.
    await guest.getByRole("button", { name: "Prizes and graphs" }).tap();
    await guest.screenshot({ path: "test-results/battle-end-graphs.png" });
    await guest.locator("#story nav button", { hasText: "Main menu" }).tap();
    await guest.waitForURL((to) => to.pathname === "/");
    await way(host, "Lobby").click();
    await host.getByRole("button", { name: "Start match" }).waitFor();
    expect(errors).toEqual([]);
  } finally { for (const c of contexts) await c.close(); }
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
      const mine = document.querySelector("#war-goal span")?.textContent;
      // The visible rows put me last. A team game gives me a separate individual place.
      const team = { ...seen, round: { id: "team", stake: { individual: "War", title: "Battle", prize: "" } } };
      const ranks = { order: ["0", "3", "1", "2"].map((id, i) => ({ id, place: i + 1 })), teams: { 0: 1, 3: 1, 1: 2, 2: 2 }, final: false };
      Object.assign(frame.contentWindow!, { partyRanks: { ...ranks, drawOnly: true } });
      sign.update(team, "3", frame, 1250);
      const opening = document.querySelector("#war-goal:not(.good):not(.bad) small")?.textContent;
      Object.assign(frame.contentWindow!, { partyRanks: ranks });
      sign.update(team, "3", frame, 1500);
      const live = document.querySelector("#war-goal small")?.textContent;
      ranks.final = true;
      // The game hides its own chip as soon as the finish animation starts.
      d.querySelector<HTMLElement>(".gh-stake")!.hidden = true;
      sign.update(team, "3", frame, 2000);
      return {
        mine, opening, live, final: document.querySelector("#war-goal:not([hidden]) small")?.textContent, team: document.querySelector("#war-goal span")?.textContent,
        rivals: [...d.querySelectorAll<HTMLElement>(".gh-row:has(.war-mark)")].map((e) => e.dataset.id),
        places: [...d.querySelectorAll<HTMLElement>(".gh-row")].map((e) => e.dataset.place),
      };
    });
    // Last of four, so nobody beaten, against the three that the first one beat.
    expect(result).toEqual({ mine: "0 against 3", rivals: ["0"], places: ["1", "2", "2", "4"], opening: "All tied", live: "Now · Behind", final: "Final · Lost", team: "War #2 · 2 vs 3" });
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

there("the podium survives a winner leaving before the reveal or before opening the page", async () => {
  const page = await browser!.newPage({ viewport: { width: 390, height: 780 } });
  try {
    await page.route("**/podium-test", route => route.fulfill({ contentType: "text/html", body: `
      <link rel="stylesheet" href="/core/client/style.css">
      <div id="plates"></div><div id="hud"></div>
      <script type="module">
        import { Ending } from "/core/client/game-end.ts";
        import { Board } from "/core/client/game-board.ts";
        import { defaultContent } from "/games/race/library.ts";
        import { loadModels } from "/core/client/models.ts";
        await loadModels();
        const skin = Object.values(defaultContent().skins)[0];
        const board = new Board(), view = new Ending(board);
        document.getElementById("hud").append(view.root);
        const first = { id: "p", name: "Pep", skin, color: "#ffc94d", place: 1, points: 7 };
        const me = { id: "me", name: "Pip", skin, color: "#44ddff", place: 2, points: 6 };
        const out = { id: "s", name: "Sol", skin, color: "#bb1188", place: 3, hearts: 0, out: true };
        window.finish = (present, time) => {
          board.isOut = id => present && id === out.id;
          board.outAt = id => board.isOut(id) ? 37 : 0;
          view.update({ me: me.id, people: present ? [me, first, out] : [me] }, null, me, time, time);
        };
        window.nextMatch = () => view.clear();
      </script>` }));
    await page.goto(url + "/podium-test");
    await page.waitForFunction(() => "finish" in window);
    await page.evaluate(() => {
      const w = window as any;
      w.finish(true, 0.1);
      w.finish(false, 1);
      w.finish(false, 3);
    });
    expect(await page.locator(".gh-name b").textContent()).toBe("Pep");
    expect(await page.locator(".gh-line-up").count()).toBe(3);
    expect(await page.locator(".gh-line-up").last().textContent()).toContain("37s");
    await page.evaluate(() => {
      const w = window as any;
      w.nextMatch();
      w.finish(false, 1);
      w.finish(false, 3);
    });
    expect(await page.locator(".gh-name b").textContent()).toBe("Results");
    expect(await page.locator(".gh-line-up .nr").textContent()).toBe("2");
  } finally { await page.close(); }
}, 60_000);
