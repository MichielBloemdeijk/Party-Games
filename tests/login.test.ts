import { DatabaseSync } from "node:sqlite";
import type { Page } from "playwright-core";
import { afterAll, beforeAll, expect, test } from "vitest";
import { Accounts } from "../core/server/accounts.ts";
import { History } from "../core/server/history.ts";
import { passFor, playerId } from "../core/server/player.ts";
import type { LoginAnswer } from "../core/shared/login.ts";
import type { Report } from "../core/shared/result.ts";
import { openBrowser } from "../scripts/browser.ts";
import { openSite } from "../scripts/site.ts";

const browser = await openBrowser(["--use-angle=swiftshader", "--mute-audio"], undefined, true);
let site: Awaited<ReturnType<typeof openSite>>;
beforeAll(async () => { if (browser) site = await openSite(["crumble"], { practice: false }); }, 60_000);
afterAll(async () => { await browser?.close(); await site?.close(); });

const seen = (id: string, name: string): Report => ({ k: "player", id, game: "crumble", name, skin: "viking", cls: "", color: 3, collection: false }) as Report;
const played = (id: string, name: string): Report => ({ k: "match", game: "crumble", tuned: false, result: { mode: "korace", level: "arena", seconds: 60, teams: false, players: [{ id, name, bot: false, team: 0, place: 1, score: 3, wins: 1, falls: 0 }] } }) as unknown as Report;
const inside = (a: LoginAnswer | null) => { if (a?.k !== "in") throw new Error(JSON.stringify(a)); return playerId(a.code); };

test("a name and a PIN open the same player on every device, and whoever played before gets everything back", () => {
  const h = new History(":memory:"), login = (name: string, pin: string, code = "NEWNE-22222", make = false) => h.accounts.login({ name, pin, code, make }, (id) => h.find(id));
  process.env.LOGIN_KEY = h.accounts.key();
  expect(h.accounts.key()).toBe(process.env.LOGIN_KEY);
  const old = playerId("OLDPC-22222"), looked = playerId("LOOKS-22222");
  h.report(seen(old, "Nomad")); h.report(played(old, "Nomad")); h.report(played(old, "Nomad")); h.report(seen(looked, "Nomad"));

  expect(login("  nomad ", "1234")).toMatchObject({ k: "new", matches: 2 });
  expect(h.find(old)!.login).toBeUndefined();
  const back = login("nomad", "1234", undefined, true);
  expect(back).toMatchObject({ k: "in", fresh: false, player: { name: "Nomad", skin: "viking", color: 3, login: "nomad" } });
  expect(inside(back)).toBe(old);
  // Asking for a new PIN again does not take it from them.
  expect(login("NOMAD", "9999", undefined, true)).toEqual({ k: "wrong", wait: 0 });
  expect(inside(login("Nomad", "1234", "PHONE-22222"))).toBe(old);

  // A new name belongs to the player of this device, once.
  expect(login("Rover", "0000")).toEqual({ k: "new", matches: 0, earned: 0 });
  expect(login("Rover", "0000", "NEWNE-22222", true)).toMatchObject({ k: "in", fresh: true });
  expect(inside(login("Rover", "0000"))).toBe(playerId("NEWNE-22222"));
  expect([old, playerId("NEWNE-22222")]).not.toContain(inside(login("Third", "1111", passFor(old), true)));

  for (const [name, pin] of [["", "1234"], ["!!!", "1234"], ["Ann", "123"], ["Ann", "12345"], ["Ann", "12a4"], ["Ann", 1234]]) expect(h.accounts.login({ name, pin, code: "x" } as never, () => null)).toBeNull();
  h.close();
});

test("you can change your name and PIN, but not to the name of somebody else", () => {
  const h = new History(":memory:"), login = (name: string, pin: string, code = "", make = false) => h.accounts.login({ name, pin, code, make }, (id) => h.find(id));
  process.env.LOGIN_KEY = h.accounts.key();
  const ann = inside(login("Ann", "1111", "ANNAA-22222", true)), bob = inside(login("Bob", "2222", "BBBBB-22222", true));
  h.report(seen(ann, "Anna"));
  expect(inside(login("anna", "1111"))).toBe(ann);
  expect(login("Ann", "1111")).toMatchObject({ k: "new", matches: 0 });
  h.rename(ann, "Bob");
  expect(h.find(ann)).toMatchObject({ name: "Bob", login: "anna" });
  expect(inside(login("Bob", "2222"))).toBe(bob);
  // Somebody who never logged in can't be renamed from outside.
  h.report(seen(playerId("GUEST-22222"), "Guest")); h.rename(playerId("GUEST-22222"), "Other");
  expect(h.find(playerId("GUEST-22222"))!.name).toBe("Guest");
  expect([h.accounts.setPin(bob, "3333"), h.accounts.setPin(bob, "33"), h.accounts.setPin(playerId("GUEST-22222"), "3333")]).toEqual([true, false, false]);
  expect([login("Bob", "2222")!.k, login("Bob", "3333")!.k]).toEqual(["wrong", "in"]);
  h.report(played(bob, "Bob"));
  expect([h.accounts.forget("BOB"), h.accounts.forget("nobody")]).toEqual([true, false]);
  expect(login("Bob", "4444")).toMatchObject({ k: "new", matches: 1 });
  expect(inside(login("Bob", "4444", "", true))).toBe(bob);
  h.close();
});

test("guessing a PIN takes longer each time, and nobody can write their own pass", () => {
  let now = 0;
  const db = new DatabaseSync(":memory:"); db.exec("CREATE TABLE players (id TEXT PRIMARY KEY, name TEXT, skin TEXT, color INTEGER, classes TEXT DEFAULT '{}', seen TEXT); CREATE TABLE results (player TEXT); CREATE TABLE achievements (player TEXT, earned TEXT)");
  const a = new Accounts(db, () => now), login = (pin: string, make = false) => a.login({ name: "Ann", pin, code: "ANNAA-22222", make }, () => ({ name: "Ann", skin: "", color: 0, classes: {} }));
  process.env.LOGIN_KEY = a.key();
  const id = inside(login("1111", true)), waits = Array.from({ length: 5 }, () => (login("0000") as { wait: number }).wait);
  expect(waits).toEqual([0, 0, 0, 0, 30]);
  // Also with the right PIN, or you could still go on guessing.
  expect(login("1111")).toEqual({ k: "wrong", wait: 30 });
  now += 30_001; expect(login("0000")).toEqual({ k: "wrong", wait: 60 });
  now += 60_001; expect(login("1111")!.k).toBe("in");
  expect(login("0000")).toEqual({ k: "wrong", wait: 0 });

  const pass = passFor(id);
  expect(pass.length).toBeLessThanOrEqual(40);
  expect(playerId(pass)).toBe(id);
  for (const wrong of [id, `${id}.`, `${id}.${"A".repeat(20)}`, pass.replace(/^p-./, "p-0") === pass ? pass.replace(/^p-./, "p-1") : pass.replace(/^p-./, "p-0")]) expect(playerId(wrong)).not.toBe(wrong.slice(0, 18));
  delete process.env.LOGIN_KEY;
  expect(playerId(pass)).not.toBe(id); expect(playerId(`${id}.`)).not.toBe(id);
});

test.skipIf(!browser)("a friend comes in, chooses a name and PIN, and is the same player on another device", async () => {
  const me = async (page: Page) => (await page.waitForFunction(() => { const id = localStorage.getItem("player")!.split(".")[0], p = (window as any).crumble?.state?.players?.get(id); return p && { id, name: p.name }; }, null, { timeout: 60_000 })).jsonValue();
  const fill = async (page: Page, name: string, pin: string) => { await page.getByLabel("Your name", { exact: true }).last().fill(name); await page.getByLabel("PIN", { exact: true }).fill(pin); await page.getByRole("button", { name: "Let's go" }).click(); };
  const device = await browser!.newContext({ viewport: { width: 390, height: 780 }, hasTouch: true, isMobile: true }), page = await device.newPage(), errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(`${site.url}/crumble`);
  await page.locator(".login").waitFor({ timeout: 60_000 });
  await page.screenshot({ path: "test-results/login.png" });
  await page.getByRole("button", { name: "Let's go" }).click();
  await page.getByText("Type your name first.").waitFor();
  await fill(page, "Rover", "12"); await page.getByText("A PIN is four digits.").waitFor();
  await fill(page, "Rover", "1234");
  await page.getByText("This name is still free.").waitFor();
  await page.getByLabel("PIN once more").last().fill("1235"); await page.getByRole("button", { name: "Make it mine" }).click();
  await page.getByText("Those two PINs are not the same.").waitFor();
  await page.screenshot({ path: "test-results/login-new.png" });
  await page.getByLabel("PIN once more").last().fill("1234"); await page.getByRole("button", { name: "Make it mine" }).click();
  await page.locator("#menu .big").waitFor({ timeout: 60_000 });
  const first = await me(page); expect(first.name).toBe("Rover");
  await page.reload(); await page.locator("#menu .big").waitFor({ timeout: 60_000 });
  expect((await me(page)).id).toBe(first.id);
  await device.close();

  const other = await browser!.newContext({ viewport: { width: 1280, height: 720 } }), pc = await other.newPage();
  pc.on("pageerror", (e) => errors.push(e.message));
  await pc.goto(`${site.url}/crumble`); await pc.locator(".login").waitFor({ timeout: 60_000 });
  await fill(pc, "rover", "4321"); await pc.getByText("That is not the right PIN for this name.").waitFor();
  await fill(pc, "rover", "1234"); await pc.locator("#menu .big").waitFor({ timeout: 60_000 });
  expect(await me(pc)).toEqual(first);
  await other.close();

  // Whoever only wants to play is asked once.
  const guest = await browser!.newContext({ viewport: { width: 780, height: 360 }, hasTouch: true, isMobile: true }), tab = await guest.newPage();
  await tab.goto(`${site.url}/crumble`); await tab.locator(".login").waitFor({ timeout: 60_000 });
  await tab.screenshot({ path: "test-results/login-sideways.png" });
  await tab.getByRole("button", { name: "Play without a name" }).click(); await tab.locator("#menu .big").waitFor({ timeout: 60_000 });
  await tab.reload(); await tab.locator("#menu .big").waitFor({ timeout: 60_000 });
  expect(await tab.evaluate(() => localStorage.getItem("player"))).toMatch(/^[A-Z2-9]{5}-[A-Z2-9]{5}$/);
  await guest.close();
  expect(errors).toEqual([]);
}, 240_000);
