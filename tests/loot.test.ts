import { afterAll, beforeAll, expect, test } from "vitest";
import { LootDoor } from "../core/server/loot.ts";
import { playerId } from "../core/server/player.ts";
import type { Report } from "../core/shared/result.ts";
import type { GameMessage } from "../core/shared/talk.ts";
import { openSite, testBrowser, visit } from "../scripts/site.ts";

const CODE = "LLLLL-22222", ANN = playerId(CODE), BOB = playerId("BBBBB-22222");
const browser = await testBrowser("low");
let site: Awaited<ReturnType<typeof openSite>>;
beforeAll(async () => {
  if (browser) site = await openSite(["splat", "ship"], { practice: false, files: { "ships/crates.json": { session: 0, found: {}, shared: [], heard: [], people: { [ANN]: { crates: 1, owed: 2, kept: [{ group: "handy", pick: true }] } } } } });
}, 60_000);
afterAll(async () => { await browser?.close(); await site?.close(); });

const player = (id: string, place: number, more: object = {}) => ({ id, name: id.slice(0, 4), place, bot: false, ...more });
const match = (players: object[], more: object = {}) => ({ k: "match", game: "splat", result: { seconds: 90, players }, ...more }) as unknown as Report;

test("the front door tells the ship about matches of people, best first, and keeps them while the ship is away", async () => {
  const sent: GameMessage[] = []; let here = false;
  const door = new LootDoor((m) => { if (here) sent.push(m); return here; });
  door.report(match([player(BOB, 2), player("bot1", 3, { bot: true }), player(ANN, 1)]));
  // A round of a party counts with the party.
  door.report(match([player(ANN, 1)], { round: true }));
  door.report(match([player("", 1), player("bot1", 2, { bot: true })]));
  // Nobody wins from nobody.
  door.report(match([player(ANN, 1)]));
  expect(sent).toEqual([]);
  here = true;
  const answer = door.ask(ANN, { open: true });
  const what = sent.map((m) => (m as { what: { k: string; players?: { id: string; won: boolean }[] } }).what);
  expect(what.map((w) => [w.k, w.players?.map((p) => [p.id, p.won])])).toEqual([["played", [[ANN, true], [BOB, false]]], ["played", [[ANN, false]]], ["loot", undefined]]);
  const { id } = sent[2] as { id: string }, pile = { bags: 0, boxes: 1, next: 4, got: [], offer: ["piano", "phone"] };
  expect(door.heard({ k: "heard", to: "war", from: "ship", id, answer: pile } as unknown as GameMessage)).toBe(false);
  expect(door.heard({ k: "heard", to: "door", from: "ship", id, answer: pile } as unknown as GameMessage)).toBe(true);
  expect(await answer).toEqual(pile);
  here = false;
  expect(await door.ask(ANN, {})).toBe(null);
});

test.skipIf(!browser)("bags and boxes open all at once in a lobby, your ship is one tap away, and a match brings more", async () => {
  const device = await browser!.newContext({ viewport: { width: 390, height: 780 }, hasTouch: true, isMobile: true });
  await device.addInitScript((code) => localStorage.setItem("player", code), CODE);
  const { page, errors } = await visit(device, `${site.url}/splat`), sign = page.locator("#loot"), opening = page.frameLocator(".over-lobby");
  await sign.getByText("Open all 3").waitFor({ timeout: 20_000 });
  await page.screenshot({ path: "test-results/loot-lobby.png" });
  await sign.tap();
  await opening.locator(".unseal").tap();
  await opening.locator(".pick").first().tap({ timeout: 10_000 });
  await opening.getByText("A rare find!").waitFor({ timeout: 10_000 });
  await page.screenshot({ path: "test-results/loot-open.png" });
  // A slow reply after closing must not bring back the same three prizes.
  let resume!: () => void;
  const gate = new Promise<void>((done) => { resume = done; });
  await page.route("**/loot", async (route) => { await gate; await route.continue(); }, { times: 1 });
  const refresh = page.waitForRequest("**/loot");
  await opening.getByRole("button", { name: "Done" }).tap();
  await page.locator(".over-lobby").waitFor({ state: "detached" });
  await refresh;
  try { expect(await sign.isVisible()).toBe(false); } finally { resume(); }

  const aboard = async () => { await page.getByRole("button", { name: "You", exact: true }).tap(); await page.locator("#menu .aboard").tap(); };
  await aboard();
  await page.locator(".over-lobby-bar").getByRole("button", { name: "Back to Splat" }).tap();
  await page.locator(".over-lobby").waitFor({ state: "detached" });
  await aboard();
  await opening.locator("#hud, #menu").first().waitFor({ state: "attached", timeout: 30_000 });
  // The match starts while you are away, and then you are back. With this many bots it hardly ever ends in a draw, which would go on.
  await page.evaluate(() => {
    const { room } = (window as any).splat;
    room.send("content", { op: "set", group: "modes", id: "splatrace", key: "timeLimit", value: 31 });
    room.send("match", { mode: "splatrace", botCount: 5, start: true });
  });
  await page.locator(".over-lobby").waitFor({ state: "detached", timeout: 15_000 });
  await sign.waitFor({ timeout: 75_000 });
  expect(await sign.innerText()).toMatch(/open|loot box/i);
  await page.screenshot({ path: "test-results/loot-results.png" });
  expect(errors).toEqual([]);
  await device.close();
}, 170_000);
