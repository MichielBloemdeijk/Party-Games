import { GLTFLoader, type GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";
import type { Slow } from "../shared/trouble.ts";
import { raise } from "./curtain.ts";

/** Without a single byte for this long, a download is dead. In ms. */
const SILENT = 8000;
/** Somebody who waits longer than this sees what the page is waiting for. In ms. */
const PATIENCE = 6000;

const since = performance.now();
let fails = 0, why = "";
/** Remembers what went wrong while the page was loading, for the window of the server. */
export function failed(what: string): void { fails++; why = what; }
/** What to tell the server about how loading went. */
export const loadingWas = (): Slow => ({ loading: (performance.now() - since) / 1000, fails, why });

/** A small line below "Loading…". Leaves the banner alone when it says something else. */
export function waiting(text: string): void {
  const banner = document.getElementById("banner");
  if (!banner || !/^(Loading…|$)/.test(banner.firstChild?.textContent ?? "")) return;
  raise();
  banner.replaceChildren("Loading…", Object.assign(document.createElement("small"), { textContent: text }));
}
/** Says what the page is waiting for when it takes long. Call the result when it is done. */
export function patience(text: string): () => void {
  const timer = setTimeout(() => waiting(text), PATIENCE);
  return () => clearTimeout(timer);
}

async function bytes(url: string, again: boolean): Promise<ArrayBuffer> {
  const stop = new AbortController();
  let timer = 0;
  const alive = () => { clearTimeout(timer); timer = window.setTimeout(() => stop.abort(new Error("it stood still")), SILENT); };
  alive();
  try {
    // A second try never trusts what the browser kept of the first one.
    const res = await fetch(url, { signal: stop.signal, cache: again ? "reload" : "default" });
    if (!res.ok || !res.body) throw new Error(`the server said ${res.status}`);
    const parts: Uint8Array<ArrayBuffer>[] = [], reader = res.body.getReader();
    for (;;) { const { done, value } = await reader.read(); if (done) break; parts.push(value); alive(); }
    return await new Blob(parts).arrayBuffer();
  } finally { clearTimeout(timer); }
}

/** Loads one model that the game cannot do without. On a bad network it tries again until it is there. */
export async function loadModel(url: string): Promise<GLTF> {
  const done = patience("Getting the characters");
  try {
    for (let n = 0; ; n++) {
      try { return await new GLTFLoader().parseAsync(await bytes(url, n > 0), url.slice(0, url.lastIndexOf("/") + 1)); }
      catch (e) {
        console.warn(`Could not load ${url}`, e);
        failed(`${url.split("/").pop()}: ${e instanceof Error ? e.message : e}`);
        waiting("The connection is bad. Trying again…");
        await new Promise((r) => setTimeout(r, Math.min(3000, 500 * (n + 1))));
      }
    }
  } finally { done(); }
}
