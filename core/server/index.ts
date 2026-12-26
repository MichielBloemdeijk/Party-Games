import { exec } from "node:child_process";
import { createServer } from "node:net";
import { matchMaker } from "@colyseus/core";
import app from "./app.ts";
import { publicUrl } from "./address.ts";

const serving = process.argv.includes("--serve");

const isFree = (port: number) => new Promise<boolean>((done) => {
  const probe = createServer();
  probe.once("error", () => done(false));
  probe.listen(port, () => probe.close(() => done(true)));
});

/** Shows a page of the games in the browser of this PC. */
function openPage(port: number): void {
  const page = process.argv.includes("--paintball") ? "/paintball" : process.argv.includes("--flare") ? "/flare" : "/crumble";
  if (process.platform === "win32" && !process.env.NO_OPEN) exec(`start "" "http://localhost${port === 80 ? "" : `:${port}`}${page}"`);
}
/** Are the games already running there, for example because the other start file is open? */
async function runsOn(port: number): Promise<boolean> {
  try { return !!(await (await fetch(`http://localhost:${port}/games`, { signal: AbortSignal.timeout(1000) })).json()).games; }
  catch { return false; }
}

/** Port 80 keeps the address short: friends can leave the port out. */
async function choosePort(): Promise<number> {
  if (process.env.GAME_PORT) return Number(process.env.GAME_PORT);
  if (!serving) return 2567;
  for (const port of [80, 8080, 8090, 3000]) {
    if (await isFree(port)) return port;
    if (await runsOn(port)) {
      console.log("\n  The games are already running in another window, so this one is not needed.\n");
      openPage(port);
      process.exit(0);
    }
  }
  throw new Error("Ports 80, 8080, 8090 and 3000 are all in use");
}

const port = await choosePort();
// In development, Vite serves the page on its own port.
process.env.JOIN_URL = publicUrl(serving ? port : 5173);
await app.listen(port);
// One permanent room per game, so everybody who opens its page ends up together.
for (const game of ["game", "paintball", "flare"]) await matchMaker.createRoom(game, {});

if (serving) {
  console.log(`\n  Crumble, Splat and Flare are running. Keep this window open.\n\n  Friends on this network open  ${process.env.JOIN_URL}\n`);
  openPage(port);
}
