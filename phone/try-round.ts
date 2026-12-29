// npx tsx phone/try-round.ts party|war|war-battle|flare : waits until a round of another game is played on top of both pages. Needs `npm run phone`.
import { mkdirSync } from "node:fs";
import type { Page } from "playwright-core";
import { openBrowser } from "../scripts/browser.ts";
const what = process.argv[2] ?? "party", [game, table] = what.split("-"), LIMIT = Number(process.argv[3] ?? 80), at = process.env.AT ?? "http://localhost:8200", CODE = Array.from({ length: 6 }, () => "ABCDEFGHJK"[Math.floor(Math.random() * 10)]).join("");
mkdirSync("test-results", { recursive: true });
const browser = (await openBrowser())!, t0 = Date.now(), say = (...a: unknown[]) => console.log(((Date.now() - t0) / 1000).toFixed(1), what, ...a);
const open = async (who: string, url: string) => {
  const page = await (await browser.newContext({ viewport: { width: 900, height: 420 } })).newPage();
  page.on("console", (m) => { if (["error", "warning"].includes(m.type()) && !/onMessage\(\) not registered|GPU stall|WebGL/.test(m.text())) say(who, m.type(), m.text().slice(0, 260)); });
  page.on("pageerror", (e) => { say(who, "ERROR", e.stack?.slice(0, 400)); if (Date.now() - t0 < 8000) process.exit(1); });
  await page.goto(url); return page;
};
const host = await open("host", `${at}/${game}?host=${CODE}&as=ann${table ? `&table=${table}` : ""}`);
await host.waitForFunction((g) => (window as any)[g]?.state?.players?.size > 0, game, { timeout: 30_000 });
await host.evaluate(() => fetch("/practised", { method: "POST", body: JSON.stringify({ code: localStorage.getItem("ann:player"), when: "never" }) }));
const guest = await open("guest", `${at}/${game}?join=${CODE}&as=bob${table ? `&table=${table}` : ""}`);
await guest.waitForFunction((g) => [...((window as any)[g]?.state?.players?.values() ?? [])].filter((p: any) => !p.bot).length === 2, game, { timeout: 30_000 });
if (game === "flare") await host.evaluate(() => (window as any).flare.room.send("content", { op: "set", group: "modes", id: "campaign", key: "turnTime", value: 8 }));
if (game === "flare") await host.evaluate(() => (window as any).flare.room.send("match", { mode: "campaign" }));
await guest.evaluate((g) => (window as any)[g].room.send("profile", { ready: true }), game);
await host.evaluate((g) => (window as any)[g].room.send("match", { start: true }), game);
const look = (p: Page) => p.evaluate((g) => {
  const w = (window as any)[g], f = [...document.querySelectorAll("iframe")].find((x) => x.src.includes("round=")), id = f && new URL(f.src).pathname.slice(1), inner = f && (f.contentWindow as any)?.[id!];
  return { phase: w?.state?.phase as string, mode: w?.state?.mode as string, round: id ?? "", inRound: (inner?.state?.phase ?? "") as string, here: inner?.state?.players?.size ?? 0 };
}, game);
let last = "", over = false, seen = false;
while ((Date.now() - t0) / 1000 < LIMIT && !over) {
  const [a, b] = await Promise.all([look(host), look(guest)]), now = JSON.stringify([a, b]);
  if (now !== last) { say(now); last = now; }
  if (a.inRound === "playing" && b.inRound === "playing" && !seen) { seen = true; say("ROUND PLAYS on both pages"); await guest.waitForTimeout(2000); await guest.screenshot({ path: `test-results/phone-round-${what}.png` }); }
  if (seen && !a.round && !b.round) { over = true; say("ROUND OVER, back in", game); }
  await host.waitForTimeout(500);
}
if (!seen) { await host.screenshot({ path: `test-results/phone-round-${what}.png` }); say("no round seen"); }
await browser.close(); process.exit(0);
