// npm run phone  → shows dist-phone and is the meeting point, to try it at home. Knows nothing about games.
import { createServer } from "node:http";
import { existsSync, readFileSync, statSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { networkInterfaces } from "node:os";
import { WebSocketServer } from "ws";

const root = join(import.meta.dirname, "..", process.env.OUT ?? "dist-phone"), port = Number(process.env.PHONE_PORT ?? 8200);
const lan = Object.values(networkInterfaces()).flat().find((a) => a.family === "IPv4" && !a.internal && /^(192\.168|10)\./.test(a.address))?.address ?? "localhost";
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".webp": "image/webp", ".jpg": "image/jpeg", ".png": "image/png", ".woff2": "font/woff2", ".mp3": "audio/mpeg", ".glb": "model/gltf-binary", ".svg": "image/svg+xml" };
const server = createServer((req, res) => {
  const url = new URL(req.url, "http://x"), join_ = /^\/j\/([A-Z2-9]{6})(\/.*)?$/.exec(url.pathname);
  // /j/CODE/splat is what friends scan. Whoever hosts may be in another game by then, so everybody starts at the front page.
  if (join_) { url.searchParams.set("join", join_[1]); res.writeHead(302, { Location: `/?${url.searchParams}` }).end(); return; }
  let path = normalize(decodeURIComponent(url.pathname));
  if (path === "/") path = "/index.html"; else if (/^\/[a-z]+$/.test(path)) path = `/games${path}/index.html`;
  const file = join(root, path);
  if (!file.startsWith(root) || !existsSync(file) || !statSync(file).isFile()) { res.writeHead(404).end(); return; }
  let body = readFileSync(file);
  if (path.endsWith(".html")) body = body.toString().replace("<head>", `<head><script>window.partyAddress="http://${lan}:${port}"</script>`);
  res.writeHead(200, { "Content-Type": TYPES[extname(file)] ?? "application/octet-stream", "Cache-Control": path.startsWith("/assets/") ? "max-age=31536000, immutable" : "no-cache" }).end(body);
});

const doors = new Map(); // code → { key, host, guests }
new WebSocketServer({ server, maxPayload: 64 * 1024 }).on("connection", (ws, req) => {
  const url = new URL(req.url, "http://x"), code = /^\/meet\/([A-Z2-9]{6})$/.exec(url.pathname)?.[1], door = doors.get(code);
  if (!code) return ws.close();
  const say = (to, m) => { if (to?.readyState === 1) to.send(JSON.stringify(m)); };
  if (url.searchParams.get("as") === "host") {
    const key = url.searchParams.get("key");
    if (!key || (door && door.key !== key)) return ws.close(4001, "this code is taken");
    const mine = door ?? { key, guests: new Map(), n: 0 };
    clearTimeout(mine.old); mine.host?.close(); mine.host = ws; doors.set(code, mine);
    ws.on("message", (d) => { try { const m = JSON.parse(d); say(mine.guests.get(m.to), { signal: m.signal }); } catch { ws.close(); } });
    ws.on("close", () => { if (mine.host !== ws) return; mine.host = null; mine.old = setTimeout(() => doors.delete(code), 10 * 60_000); });
    return;
  }
  if (!door?.host) { say(ws, { none: true }); return ws.close(); }
  const id = ++door.n;
  door.guests.set(id, ws);
  say(door.host, { from: id, come: true });
  ws.on("message", (d) => { try { say(door.host, { from: id, signal: JSON.parse(d).signal }); } catch { ws.close(); } });
  ws.on("close", () => { door.guests.delete(id); say(door.host, { from: id, gone: true }); });
});
server.listen(port, () => console.log(`  Host on this device:  http://localhost:${port}\n  Friends then open the address in the menu, at http://${lan}:${port}`));
