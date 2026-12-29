// npx tsx phone/try-load.ts [game] : what a friend sees, and when, after scanning the code with a slow phone (20 Mbit/s, four times slower than this computer).
import { mkdirSync } from "node:fs";
import type { Page } from "playwright-core";
import { openBrowser } from "../scripts/browser.ts";
const at = process.env.AT ?? "http://localhost:8200", game = process.argv[2] ?? "splat", b = (await openBrowser())!, phone = { viewport: { width: 390, height: 760 }, hasTouch: true, isMobile: true };
mkdirSync("test-results", { recursive: true });
const inside = (p: Page) => p.frames().find((f) => f !== p.mainFrame() && f.parentFrame() === p.mainFrame());
const host = await (await b.newContext(phone)).newPage(); await host.goto(`${at}/?as=ann`); await host.getByRole("button", { name: "Host", exact: true }).click(); const code = await host.locator(".code").textContent();
await host.getByRole("button", { name: "Pick a game" }).click();
while (!(await inside(host)?.locator("#title").isVisible().catch(() => false))) await host.waitForTimeout(200);
await inside(host)!.evaluate((g) => { location.href = `/${g}?as=ann`; }, game); await host.waitForTimeout(6000);
const guest = await b.newContext(phone);
for (const turn of ["first", "second"]) {
  const p = await guest.newPage(), c = await guest.newCDPSession(p); let bytes = 0, files = 0;
  await c.send("Network.enable"); await c.send("Network.emulateNetworkConditions", { offline: false, latency: 20, downloadThroughput: 20e6 / 8, uploadThroughput: 10e6 / 8 }); await c.send("Emulation.setCPUThrottlingRate", { rate: 4 });
  c.on("Network.loadingFinished", (e) => { bytes += e.encodedDataLength; files++; });
  const t0 = Date.now(), log: string[] = []; let last = "", joined = 0;
  await p.goto(`${at}/j/${code}?as=bob`, { waitUntil: "commit" });
  while (Date.now() - t0 < 40_000) {
    const now = await p.evaluate((g) => { const s = document.querySelector("#shell") as HTMLElement | null, f = document.querySelector("#games") as HTMLIFrameElement | null, d = f?.contentDocument, up = d?.getElementById("curtain"); if (s && !s.hidden && s.textContent) return `"${s.querySelector("h2")?.textContent}"`; if (!f) return "nothing"; if (up && !up.classList.contains("up")) return "the flight"; return (f.contentWindow as any)[g]?.state?.players?.size ? "the game" : "BLACK"; }, game).catch(() => "nothing");
    if (now !== last) { log.push(`${((Date.now() - t0) / 1000).toFixed(1)} s ${now}`); last = now; if (now === "the flight") { await p.waitForTimeout(600); await p.screenshot({ path: `test-results/load-${turn}.png` }); } }
    if (!joined && await inside(p)?.evaluate((g) => !!(window as any)[g]?.state?.players?.size, game).catch(() => false)) { joined = Date.now(); log.push(`(${((joined - t0) / 1000).toFixed(1)} s joined)`); }
    if (now === "the game") break;
    await p.waitForTimeout(60);
  }
  console.log(`${turn} time:`, log.join(" → "), `| ${files} files, ${(bytes / 1048576).toFixed(1)} MB`);
  await p.close();
}
await b.close();
