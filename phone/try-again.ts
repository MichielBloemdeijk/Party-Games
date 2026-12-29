// npx tsx phone/try-again.ts [game...] : the host looks away for a while, and then loads the page again in the middle of a match. Needs `npm run phone`.
import { mkdirSync } from "node:fs";
import type { Page } from "playwright-core";
import { openBrowser } from "../scripts/browser.ts";
const at = process.env.AT ?? "http://localhost:8200", games = process.argv.length > 2 ? process.argv.slice(2) : ["crumble"], t0 = Date.now();
mkdirSync("test-results", { recursive: true });
const browser = (await openBrowser())!, phone = { viewport: { width: 760, height: 360 }, hasTouch: true, isMobile: true };
for (const game of games) {
  const say = (...a: unknown[]) => console.log(((Date.now() - t0) / 1000).toFixed(1), game, ...a);
  const open = async (who: string, url: string) => {
    const page = await (await browser.newContext(phone)).newPage();
    page.on("console", (m) => { if (m.type() === "error" || /Could not|starts again|is gone/.test(m.text())) say(who, m.type(), m.text().slice(0, 400)); });
    page.on("pageerror", (e) => say(who, "ERROR", e.stack?.slice(0, 400)));
    page.on("dialog", (d) => void d.accept());
    await page.goto(url); return page;
  };
  const inside = (p: Page) => p.frames().find((f) => f !== p.mainFrame() && f.parentFrame() === p.mainFrame());
  const look = async (p: Page) => await inside(p)?.evaluate((g) => { const s = (window as any)[g]?.state; if (!s) return null; const list = [...s.players.entries()] as [string, any][]; return { phase: s.phase as string, timer: s.timer as number, all: list.map(([id]) => id).sort().join(), people: list.filter(([, x]) => !x.bot).length, bots: list.filter(([, x]) => x.bot).length, scores: list.map(([id, x]) => `${id}:${x.wins}/${x.kos}/${x.falls}`).sort().join(" "), where: JSON.stringify([s.timer, s.clock, s.left, list.map(([, x]) => [x.x, x.y])]), host: list.find(([, x]) => x.host)?.[1].name as string }; }, game).catch(() => null) ?? null;
  const until = async (what: string, ok: () => Promise<boolean>, secs = 25) => { const from = Date.now(); while (Date.now() < from + secs * 1000) { if (await ok().catch(() => false)) { say("ok  ", what, `(${((Date.now() - from) / 1000).toFixed(1)} s)`); return true; } await new Promise((r) => setTimeout(r, 100)); } say("FAIL", what); process.exitCode = 1; return false; };
  const check = (what: string, ok: boolean, more: unknown = "") => { say(ok ? "ok  " : "FAIL", what, more); if (!ok) process.exitCode = 1; };
  const line = (p: Page) => p.evaluate(() => { const l = document.querySelector("#lost"); return l && !(l as HTMLElement).hidden ? l.textContent! : ""; });
  const hide = (p: Page, on: boolean) => p.evaluate((h) => { Object.defineProperty(document, "hidden", { value: h, configurable: true }); Object.defineProperty(document, "visibilityState", { value: h ? "hidden" : "visible", configurable: true }); document.dispatchEvent(new Event("visibilitychange")); }, on);
  try {
    const host = await open("host", `${at}/?as=ann`);
    await host.getByRole("button", { name: "Host", exact: true }).click();
    const code = (await host.locator(".code").textContent())!, bob = await open("bob", `${at}/j/${code}?as=bob`);
    await host.getByRole("button", { name: "Pick a game" }).click();
    await until("menu", async () => !!(await inside(host)?.locator("#title").isVisible()));
    await inside(host)!.evaluate((p) => { location.href = p; }, `/${game}?as=ann`);
    if (!await until("both are in", async () => (await look(host))?.people === 2 && (await look(bob))?.people === 2)) continue;
    // Nobody has to practise first.
    await inside(host)!.evaluate(() => fetch("/practised", { method: "POST", body: JSON.stringify({ code: localStorage.getItem("ann:player"), when: "never" }) }));
    await inside(bob)!.evaluate((g) => (window as any)[g].room.send("profile", { ready: true }), game);
    await inside(host)!.evaluate((g) => (window as any)[g].room.send("match", { start: true }), game);
    if (!await until("the match plays", async () => (await look(host))?.phase === "playing", 30)) { await host.screenshot({ path: `test-results/again-${game}-host.png` }); say(JSON.stringify(await look(host))); continue; }
    const round = (p: Page) => inside(p)!.evaluate(() => { const f = [...document.querySelectorAll("iframe")].find((x) => x.src.includes("round=")); if (!f) return null; const u = new URL(f.src), st = (f.contentWindow as any)?.[u.pathname.slice(1)]?.state; return { id: `${u.pathname} ${u.searchParams.get("round")}`, phase: st?.phase as string, left: st?.timer as number, people: st ? [...st.players.values()].filter((x: any) => !x.bot).length : 0 }; }).catch(() => null);
    if (["party", "war"].includes(game)) await until("both play a round of another game", async () => (await round(host))?.phase === "playing" && (await round(bob))?.phase === "playing", 110);
    else await host.waitForTimeout(3000);

    await hide(host, true); await bob.waitForTimeout(700);
    const a = await look(bob), text = await line(bob); await bob.waitForTimeout(5000); const b = await look(bob);
    check("the game stands still while the host is away", !!a && a.where === b?.where && a.timer === b?.timer, a?.where === b?.where ? "" : `${a?.where} ${b?.where}`);
    check("the friend can read why", /away/.test(text), text);
    await hide(host, false);
    await until("it goes on", async () => { const c = await look(bob); return !!c && c.where !== b!.where && !await line(bob); });
    await bob.waitForTimeout(4000);

    const c = (await look(host))!, was = await round(host);
    await host.reload();
    await until("the host is back in the match", async () => { const d = await look(host); return !!d && d.phase !== "lobby" && d.people === 2; });
    await until("the friend is back in the match", async () => { const d = await look(bob); return !!d && d.people === 2 && !await line(bob); });
    await host.waitForTimeout(1000); await host.screenshot({ path: `test-results/again-${game}-host.png` }); await bob.screenshot({ path: `test-results/again-${game}-bob.png` });
    const d = (await look(host))!;
    check("the same players", c.all === d?.all, `${c.people} people and ${c.bots} bots → ${d?.people} and ${d?.bots}`);
    check("the same host", c.host === d?.host, `${c.host} → ${d?.host}`);
    say("     clock", c.timer.toFixed(1), "→", d?.timer.toFixed(1), "| scores", c.scores === d?.scores ? "the same" : `${c.scores} → ${d?.scores}`);
    if (was) { await until("both are back in the same round", async () => { const [x, y] = [await round(host), await round(bob)]; return x?.id === was.id && y?.id === was.id && x.people === 2 && y.people === 2; }); await bob.screenshot({ path: `test-results/again-${game}-bob.png` }); await until("the round ends, and both are out of it", async () => !await round(host) && !await round(bob), Number(process.env.ROUND ?? 60)); }
    if (was) say("     round", JSON.stringify(was), JSON.stringify(await round(host)));
    const e = await look(bob); await bob.waitForTimeout(1500); check("it plays on", (await look(bob))?.where !== e?.where);
  } catch (e) { say("FAILED", String(e).slice(0, 400)); process.exitCode = 1; }
  for (const x of browser.contexts()) await x.close();
}
await browser.close();
