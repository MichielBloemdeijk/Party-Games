// npm run phone  → shows dist-phone and is the meeting point, to try it at home. Knows nothing about games.
import { createServer } from "node:http";
import { existsSync, readFileSync, statSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { extname, join, normalize } from "node:path";
import { networkInterfaces } from "node:os";
import { WebSocketServer } from "ws";

const root = join(import.meta.dirname, "..", process.env.OUT ?? "dist-phone"), port = Number(process.env.PHONE_PORT ?? 8200);
const lan = Object.values(networkInterfaces()).flat().find((a) => a.family === "IPv4" && !a.internal && /^(192\.168|10)\./.test(a.address))?.address ?? "localhost";
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".webp": "image/webp", ".webmanifest": "application/manifest+json", ".jpg": "image/jpeg", ".png": "image/png", ".woff2": "font/woff2", ".mp3": "audio/mpeg", ".glb": "model/gltf-binary", ".svg": "image/svg+xml" };
/** Compressed once, and again when the file changed. That makes a game about three times as small. */
const SMALLER = new Set([".html", ".js", ".css", ".json", ".glb"]), made = new Map();
const small = (tag, body) => { if (!made.has(tag)) made.set(tag, gzipSync(body)); return made.get(tag); };
const server = createServer((req, res) => {
  const url = new URL(req.url, "http://x"), join_ = /^\/j\/([A-Z2-9]{6})(\/.*)?$/.exec(url.pathname);
  // /j/CODE/splat is what friends scan. Whoever hosts may be in another game by then, so everybody starts at the front page.
  if (join_) { url.searchParams.set("join", join_[1]); res.writeHead(302, { Location: `/?${url.searchParams}` }).end(); return; }
  // Games that somebody hosts right now. This only runs at home, so everybody who can ask is on the same network. A real website has to look at that first.
  if (url.pathname === "/near") { res.writeHead(200, { "Content-Type": "application/json", "Cache-Control": "no-store" }).end(JSON.stringify([...doors].filter(([, d]) => d.host).map(([code, d]) => ({ code, name: d.name })).slice(-6).reverse())); return; }
  let path = normalize(decodeURIComponent(url.pathname));
  if (path === "/") path = "/index.html"; else if (/^\/[a-z]+$/.test(path)) path = `/games${path}/index.html`;
  const file = join(root, path);
  if (!file.startsWith(root) || !existsSync(file) || !statSync(file).isFile()) { res.writeHead(404).end(); return; }
  const type = extname(file), { size, mtimeMs } = statSync(file), zip = SMALLER.has(type) && /\bgzip\b/.test(req.headers["accept-encoding"] ?? ""), tag = `"${size.toString(36)}-${Math.round(mtimeMs).toString(36)}${zip ? "-z" : ""}"`;
  const head = { "Content-Type": TYPES[type] ?? "application/octet-stream", ETag: tag, Vary: "Accept-Encoding", "Cache-Control": path.startsWith("/assets/") ? "max-age=31536000, immutable" : "no-cache" };
  // The browser has it already.
  if (req.headers["if-none-match"]?.includes(tag)) { res.writeHead(304, head).end(); return; }
  let body = readFileSync(file);
  if (path.endsWith(".html")) body = body.toString().replace("<head>", `<head><script>window.partyAddress="http://${lan}:${port}"</script>`);
  if (zip) { body = small(`${file} ${tag}`, body); head["Content-Encoding"] = "gzip"; }
  res.writeHead(200, { ...head, "Content-Length": Buffer.byteLength(body) }).end(body);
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
    clearTimeout(mine.old); mine.host?.close(); mine.host = ws; mine.name = (url.searchParams.get("name") ?? "").slice(0, 14); doors.set(code, mine);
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
