// npx tsx phone/try.ts [game] : one page hosts and another joins, both on this computer. Needs `npm run phone`.
import { mkdirSync } from "node:fs";
import { openBrowser } from "../scripts/browser.ts";
const game = process.argv[2] ?? "splat", at = process.env.AT ?? "http://localhost:8200", CODE = Array.from({ length: 6 }, () => "ABCDEFGHJK"[Math.floor(Math.random() * 10)]).join("");
mkdirSync("test-results", { recursive: true });
const browser = (await openBrowser())!, t0 = Date.now(), say = (...a: unknown[]) => console.log(((Date.now() - t0) / 1000).toFixed(1), ...a);
const open = async (who: string, url: string) => {
  const page = await (await browser.newContext({ viewport: { width: 900, height: 420 } })).newPage();
  page.on("console", (m) => { if (["error", "warning"].includes(m.type())) say(who, m.type(), m.text().slice(0, 300)); });
  page.on("pageerror", (e) => say(who, "ERROR", e.stack?.slice(0, 500)));
  page.on("worker", () => say(who, "worker started"));
  await page.goto(url);
  return page;
};
const host = await open("host", `${at}/${game}?host=${CODE}&as=ann`);
await host.waitForTimeout(5000);
// The host may say that nobody has to practise first.
await host.evaluate(() => fetch("/practised", { method: "POST", body: JSON.stringify({ code: localStorage.getItem("ann:player"), when: "never" }) }));
const guest = await open("guest", `${at}/${game}?join=${CODE}&as=bob`);
await guest.waitForTimeout(5000);
for (const [n, p] of [["host", host], ["guest", guest]] as const) {
  say(n, "banner:", await p.locator("#banner").textContent().catch(() => "?"), "| text:", (await p.evaluate(() => document.body.innerText)).replace(/\s+/g, " ").slice(0, 300));
  await p.screenshot({ path: `test-results/phone-${game}-${n}.png` });
}
await guest.getByText("I'M READY").or(guest.getByText("I'm ready")).first().click({ timeout: 3000 }).catch((e) => say("ready:", String(e).slice(0, 200)));
await host.getByText(/^start match$/i).first().click({ timeout: 3000 }).catch((e) => say("start:", String(e).slice(0, 200)));
await guest.waitForTimeout(9000);
const reset = () => { Object.assign((window as any).partySeen, { packets: 0, bytes: 0, gap: 0 }); };
await host.evaluate(reset); await guest.evaluate(reset);
await guest.waitForTimeout(10000);
for (const [n, p] of [["host", host], ["guest", guest]] as const) {
  const s = await p.evaluate(() => (window as any).partySeen);
  say(n, `${(s.packets / 10).toFixed(0)} packets/s, ${(s.bytes / 10240).toFixed(1)} kB/s, longest silence ${s.gap.toFixed(0)} ms, phase`, await p.evaluate(async (g) => (await (await fetch("/games")).json()).games[g].phase, game));
  await p.screenshot({ path: `test-results/phone-${game}-${n}-match.png` });
}
say("games:", JSON.stringify(await guest.evaluate(async (g) => (await (await fetch("/games")).json()).games[g], game)));
say("pace of the worker:", JSON.stringify(await host.evaluate(() => (window as any).partyPace)));
await browser.close();
process.exit(0);
