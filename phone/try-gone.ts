// npx tsx phone/try-gone.ts : the browser freezes the page of the host for so long that the connections break, and later the host closes it and goes on from the first page.
import type { Page } from "playwright-core";
import { openBrowser } from "../scripts/browser.ts";
const at = process.env.AT ?? "http://localhost:8200", game = process.argv[2] ?? "elastic", t0 = Date.now(), say = (...a: unknown[]) => console.log(((Date.now() - t0) / 1000).toFixed(1), ...a);
const browser = (await openBrowser())!, phone = { viewport: { width: 760, height: 360 }, hasTouch: true, isMobile: true };
const watch = (who: string, page: Page) => { page.on("pageerror", (e) => say(who, "ERROR", e.stack?.slice(0, 400))); page.on("console", (m) => { if (/Could not|starts again|is gone/.test(m.text())) say(who, m.text().slice(0, 300)); }); page.on("dialog", (d) => void d.accept()); };
const inside = (p: Page) => p.frames().find((f) => f !== p.mainFrame() && f.parentFrame() === p.mainFrame());
const look = async (p: Page) => await inside(p)?.evaluate((g) => { const s = (window as any)[g]?.state; return s ? { phase: s.phase as string, timer: s.timer as number, people: [...s.players.values()].filter((x: any) => !x.bot).length, where: JSON.stringify([...s.players.values()].map((x: any) => [x.x, x.y])) } : null; }, game).catch(() => null) ?? null;
const line = (p: Page) => p.evaluate(() => { const l = document.querySelector("#lost"); return l && !(l as HTMLElement).hidden ? l.textContent! : ""; });
const until = async (what: string, ok: () => Promise<boolean>, secs = 30) => { const from = Date.now(); while (Date.now() < from + secs * 1000) { if (await ok().catch(() => false)) { say("ok  ", what, `(${((Date.now() - from) / 1000).toFixed(1)} s)`); return; } await new Promise((r) => setTimeout(r, 150)); } say("FAIL", what); process.exitCode = 1; };
const home = await browser.newContext(phone), host = await home.newPage(), bob = await (await browser.newContext(phone)).newPage();
watch("host", host); watch("bob", bob);
await host.goto(`${at}/?as=ann`); await host.getByRole("button", { name: "Host", exact: true }).click();
await bob.goto(`${at}/j/${await host.locator(".code").textContent()}?as=bob`);
await host.getByRole("button", { name: "Pick a game" }).click();
await until("menu", async () => !!(await inside(host)?.locator("#title").isVisible()));
await inside(host)!.evaluate((g) => { location.href = `/${g}?as=ann`; }, game);
await until("both are in", async () => (await look(host))?.people === 2 && (await look(bob))?.people === 2);
await inside(host)!.evaluate(() => fetch("/practised", { method: "POST", body: JSON.stringify({ code: localStorage.getItem("ann:player"), when: "never" }) }));
await inside(host)!.evaluate((g) => (window as any)[g].room.send("match", { start: true }), game);
await until("the match plays", async () => (await look(host))?.phase === "playing");
await host.waitForTimeout(3500);
if (process.env.COST) { await host.waitForTimeout(25_000); say(game, "ms to keep it, each time:", await host.evaluate(() => (window as any).partyTook)); await browser.close(); process.exit(0); }

const hide = (on: boolean) => host.evaluate((h) => { Object.defineProperty(document, "hidden", { value: h, configurable: true }); document.dispatchEvent(new Event("visibilitychange")); }, on);
const before = (await look(host))!;
await hide(true); await host.waitForTimeout(300);
// The friend loses the connection, as when the phone of the host sleeps.
await bob.evaluate(() => (window as any).partyBreak());
await bob.waitForTimeout(500); say("     the friend reads:", await line(bob));
await bob.waitForTimeout(14_000);
await hide(false);
await until("after 15 s away, with a broken connection, both are in the match", async () => { const [a, b] = [await look(host), await look(bob)]; return a?.phase === "playing" && a.people === 2 && b?.people === 2 && !await line(bob) && a.where !== before.where; });
say("     clock", before.timer.toFixed(1), "→", (await look(host))!.timer.toFixed(1));

await host.waitForTimeout(3500);
const c = (await look(host))!;
await host.close({ runBeforeUnload: false }); await bob.waitForTimeout(8000); say("     the friend reads:", await line(bob));
const again = await home.newPage(); watch("again", again);
await again.goto(`${at}/?as=ann`); await again.screenshot({ path: "test-results/gone-front.png" });
await again.getByRole("button", { name: "Go on with your last game" }).click();
await until("the host closed the tab, and goes on from the first page", async () => { const a = await look(again); return a?.phase === "playing" && a.people === 2; });
await until("the friend is back too", async () => (await look(bob))?.people === 2 && !await line(bob));
say("     clock", c.timer.toFixed(1), "→", (await look(again))!.timer.toFixed(1));
await browser.close();
