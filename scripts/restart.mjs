// npm run restart flare: builds the page of one game again and restarts only that game. The others play on.
import { execFileSync } from "node:child_process";
const id = process.argv[2];
if (!/^[\w-]+$/.test(id ?? "")) throw new Error("Which game? For example: npm run restart flare");
for (const port of process.env.GAME_PORT ? [process.env.GAME_PORT] : [80, 8080, 8090, 3000]) {
  const url = `http://localhost:${port}`;
  const running = await fetch(`${url}/games`, { signal: AbortSignal.timeout(1000) }).then((r) => r.json()).catch(() => null);
  if (!running?.games) continue;
  execFileSync(process.execPath, ["node_modules/vite/bin/vite.js", "build", "--logLevel", "warn", "--emptyOutDir", "false"], { stdio: "inherit", env: { ...process.env, GAMES: id } });
  const res = await fetch(`${url}/restart/${id}`, { method: "POST", headers: { "x-party-games": "1" } });
  if (!res.ok) throw new Error(res.status === 404 ? `${id} does not run on ${url}` : `${url} answered ${res.status}`);
  console.log(`${id} restarted on ${url}`);
  process.exit();
}
console.log("The games are not running, so there is nothing to restart.");
