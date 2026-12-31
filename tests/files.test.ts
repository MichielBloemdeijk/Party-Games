import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import type { AddressInfo } from "node:net";
import { get } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import express from "express";
import { afterAll, beforeAll, expect, test } from "vitest";
import { compressed } from "../core/server/files.ts";

const root = mkdtempSync(join(tmpdir(), "party-files-")), dist = join(root, "dist"), code = "const a = 1;\n".repeat(500);
const app = express(), server = app.listen(0);
beforeAll(() => {
  mkdirSync(join(dist, "assets"), { recursive: true }); mkdirSync(join(dist, "games/flare"), { recursive: true });
  writeFileSync(join(dist, "assets/index-Ab3_x-9Z.js"), code); writeFileSync(join(dist, "games/flare/index.html"), `<p>${code}`); writeFileSync(join(root, "secret.json"), code); writeFileSync(join(dist, ".hidden.json"), code);
  writeFileSync(join(dist, "index.html"), `<style>font</style><script>window.flightArt={};\n${code}</script><script>game()</script>`);
  app.use(compressed(dist, (path) => (path === "/flare" ? "games/flare/index.html" : null)));
  app.use((_req, res) => { res.status(404).send("nobody"); });
});
afterAll(() => { server.close(); rmSync(root, { recursive: true, force: true }); });

/** Not with fetch, because that cleans up the address and unpacks the answer. */
const ask = (path: string, headers: Record<string, string> = { "accept-encoding": "gzip, br" }) => new Promise<{ status: number; size: number; headers: Record<string, unknown> }>((done, fail) => {
  get({ port: (server.address() as AddressInfo).port, path, headers }, (res) => { let size = 0; res.on("data", (d: Buffer) => { size += d.length; }); res.on("end", () => done({ status: res.statusCode!, size, headers: res.headers })); }).on("error", fail);
});

test("files travel compressed, and a built one is asked for once", async () => {
  const js = await ask("/assets/index-Ab3_x-9Z.js"), page = await ask("/flare");
  expect([js.status, js.headers["content-encoding"], js.headers["cache-control"]]).toEqual([200, "br", "public, max-age=31536000, immutable"]);
  expect(js.size).toBeLessThan(code.length / 10);
  // The name of a page stays the same when it changes, so a browser has to ask.
  expect([page.status, page.headers["content-type"], page.headers["cache-control"]]).toEqual([200, "text/html; charset=utf-8", "public, max-age=0"]);
  expect((await ask("/flare", { "accept-encoding": "br", "if-none-match": page.headers.etag as string })).status).toBe(304);
  expect((await ask("/flare", { "accept-encoding": "gzip" })).headers["content-encoding"]).toBe("gzip");
  expect(await (await fetch(`http://localhost:${(server.address() as AddressInfo).port}/flare`)).text()).toBe(`<p>${code}`);
});
test("TV pages skip the flight pictures without changing the player page or its cache", async () => {
  const url = `http://localhost:${(server.address() as AddressInfo).port}/`;
  const player = await fetch(url);
  expect(await player.text()).toContain("window.flightArt");
  for (const query of ["?watch", "?watch=auto", "?round=123&watch="]) {
    const tv = await fetch(url + query, { headers: { "If-None-Match": player.headers.get("etag")! } });
    expect(tv.status).toBe(200);
    expect(await tv.text()).toBe("<style>font</style><script>game()</script>");
  }
  expect(await (await fetch(url)).text()).toContain("window.flightArt");
});
test("a page that changed is sent again", async () => {
  await ask("/flare"); writeFileSync(join(dist, "games/flare/index.html"), "new ".repeat(900));
  expect(await (await fetch(`http://localhost:${(server.address() as AddressInfo).port}/flare`)).text()).toBe("new ".repeat(900));
});
test("nothing outside the folder, nothing hidden, and nothing in parts", async () => {
  for (const path of ["/../secret.json", "/assets/../../secret.json", "/%2e%2e/secret.json", "/.hidden.json", "/%00.js", "/%E0%A4%A", "/nope.js"]) expect((await ask(path)).status, path).toBe(404);
  expect((await ask("/flare", { "accept-encoding": "br", range: "bytes=0-9" })).status).toBe(404);
  expect((await ask("/flare", { "accept-encoding": "identity" })).status).toBe(404);
});
