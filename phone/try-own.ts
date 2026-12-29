// npx tsx phone/try-own.ts : a match is played to the end, and everybody has it on their own phone. Then the friend hosts, and still has everything.
import type { Page } from "playwright-core";
import { openBrowser } from "../scripts/browser.ts";
const at = process.env.AT ?? "http://localhost:8200", game = "crumble", t0 = Date.now(), say = (...a: unknown[]) => console.log(((Date.now() - t0) / 1000).toFixed(1), ...a);
const browser = (await openBrowser())!, phone = { viewport: { width: 760, height: 360 }, hasTouch: true, isMobile: true };
const watch = (who: string, page: Page) => { page.on("pageerror", (e) => say(who, "ERROR", e.stack?.slice(0, 400))); page.on("console", (m) => { if (/Could not|does not work|Strange/.test(m.text())) say(who, m.text().slice(0, 300)); }); page.on("dialog", (d) => void d.accept()); };
const inside = (p: Page) => p.frames().find((f) => f !== p.mainFrame() && f.parentFrame() === p.mainFrame());
const until = async (what: string, ok: () => Promise<boolean>, secs = 25) => { const from = Date.now(); while (Date.now() < from + secs * 1000) { if (await ok().catch(() => false)) { say("ok  ", what, `(${((Date.now() - from) / 1000).toFixed(1)} s)`); return; } await new Promise((r) => setTimeout(r, 200)); } say("FAIL", what); process.exitCode = 1; };
const people = (p: Page) => inside(p)!.evaluate((g) => [...((window as any)[g]?.state?.players?.values() ?? [])].filter((x: any) => !x.bot).length, game);
const book = (p: Page, who: string) => p.evaluate((w) => { const b = JSON.parse(localStorage.getItem(`book:${localStorage.getItem(`${w}:player`)}`) ?? "{}"); return { name: b.name as string, matches: (b.matches ?? []).length as number, has: Object.keys(b.has ?? {}) as string[] }; }, who);
const ask = (p: Page, who: string, path: string, more = {}) => inside(p)!.evaluate(async ([w, to, m]) => (await fetch(to as string, { method: "POST", body: JSON.stringify({ code: localStorage.getItem(`${w as string}:player`), ...m as object }) })).json(), [who, path, more] as const);
const hostIt = async (p: Page, who: string) => { await p.goto(`${at}/?as=${who}`); await p.getByRole("button", { name: "Host", exact: true }).click(); const code = await p.locator(".code").textContent(); await p.getByRole("button", { name: "Pick a game" }).click(); await until(`${who} hosts`, async () => !!(await inside(p)?.locator("#title").isVisible())); return code!; };
const homes = [await browser.newContext(phone), await browser.newContext(phone)], ann = await homes[0].newPage(), bob = await homes[1].newPage();
watch("ann", ann); watch("bob", bob);
const code = await hostIt(ann, "ann");
await bob.goto(`${at}/j/${code}?as=bob`);
await inside(ann)!.evaluate((g) => { location.href = `/${g}?as=ann`; }, game);
await until("both are in", async () => await people(ann) === 2 && await people(bob) === 2);
await inside(ann)!.evaluate(async (g) => { await fetch("/practised", { method: "POST", body: JSON.stringify({ code: localStorage.getItem("ann:player"), when: "never" }) }); const w = (window as any)[g], m = w.state.mode; for (const [key, value] of [["timeLimit", 40], ["countdown", 1], ["wins", 1], ["rounds", 1]]) w.room.send("content", { op: "set", group: "modes", id: m, key, value }); w.room.send("match", { start: true }); }, game);
await until("the match is written on both phones", async () => (await book(ann, "ann")).matches === 1 && (await book(bob, "bob")).matches === 1, 170);
say("     ann", JSON.stringify(await book(ann, "ann"))); say("     bob", JSON.stringify(await book(bob, "bob")));
const had = await ask(bob, "bob", "/achievements"), one = (l: any) => Object.values(l).flat().filter((a: any) => a.times > 0).map((a: any) => `${a.title} ${a.times}/${a.goal}`).sort().join(", ");
say("     bob sees:", one(had));
const b1 = await ask(bob, "bob", "/boards", { game: "", mode: "", period: "all" }); say("     leaderboard:", JSON.stringify(b1.ranking), "| stats", b1.stats.length);
// Later: the friend hosts, on an own phone.
await ann.close(); await hostIt(bob, "bob");
await until("bob still has everything while hosting", async () => one(await ask(bob, "bob", "/achievements")) === one(had) && one(had) !== "");
await browser.close();
