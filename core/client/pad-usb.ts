import { el } from "./dom.ts";
import { cable } from "./pad.ts";

/**
 * A Switch 2 Pro Controller on a cable says nothing until somebody sends it a start signal, and only the page can do that.
 * The browser allows it on localhost and on https, after somebody has chosen the controller once. It stays awake until the cable goes out.
 * Over Bluetooth it has a language of its own, which no browser speaks.
 */
interface Usb { getDevices(): Promise<Device[]>; requestDevice(o: { filters: object[] }): Promise<Device>; addEventListener(type: "connect", f: (e: { device: Device }) => void): void }
interface Device { productId: number; opened: boolean; configuration: { interfaces: { interfaceNumber: number; alternates: { endpoints: { endpointNumber: number; type: string; direction: string }[] }[] }[] } | null; open(): Promise<void>; close(): Promise<void>; selectConfiguration(n: number): Promise<void>; claimInterface(n: number): Promise<void>; transferOut(n: number, data: BufferSource): Promise<{ status: string }>; transferIn(n: number, length: number): Promise<unknown> }

const usb = typeof navigator === "undefined" ? undefined : (navigator as { usb?: Usb }).usb, PRO = 0x2069, PORT = 1;
/** Without the commands about Bluetooth pairing, so that it still knows its own Switch. Tried on a real one. */
const SIGNAL = [
  "0391000d000800000100ffffffffffff", "0791000100000000", "1691000100000000", "09910007000800000000000000000000", "0c9100020004000027000000",
  "1191000300000000", "0a9100080014000001ffffffffffffffff3500460000000000000000", "0c9100040004000027000000", "0391000a0004000009000000",
  "1091000100000000", "0191000c00000000", "03910001000000", "0a91000200040000030000", "09910007000800000100000000000000",
].map((hex) => Uint8Array.from(hex.match(/../g)!, (h) => parseInt(h, 16)));
const pause = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** A short shake that the controller has of its own. */
const BUZZ = new Uint8Array([0x0a, 0x91, 0, 0x02, 0, 0x04, 0, 0, 1, 0, 0, 0]), GAP = 150;
/** What a game in a frame says to the page around it, which has the cable. */
const INSIDE = "party-buzz";

let busy = false, awake: Device | null = null, last = 0;
/** Opens the way in for commands, and closes it again so that another page can use it too. */
async function talk(d: Device, f: (send: (data: Uint8Array<ArrayBuffer>) => Promise<void>, hear: () => Promise<unknown>) => Promise<void>): Promise<void> {
  busy = true;
  try {
    if (!d.opened) await d.open();
    if (!d.configuration) await d.selectConfiguration(1);
    await d.claimInterface(PORT);
    const ends = d.configuration!.interfaces.find((i) => i.interfaceNumber === PORT)!.alternates[0].endpoints.filter((e) => e.type === "bulk"), out = ends.find((e) => e.direction === "out")!, back = ends.find((e) => e.direction === "in");
    await f(async (data) => { const { status } = await d.transferOut(out.endpointNumber, data); if (status !== "ok") throw new Error(status); }, async () => back && d.transferIn(back.endpointNumber, 64).catch(() => {}));
  } finally { await d.close().catch(() => {}); busy = false; }
}
function buzz(): void {
  const now = performance.now();
  if (!awake || busy || now - last < GAP) return;
  last = now;
  void talk(awake, (send) => send(BUZZ)).catch(() => {});
}
async function wake(d: Device): Promise<void> {
  if (busy || d.productId !== PRO) return;
  await talk(d, async (send, hear) => {
    // It answers, but not always.
    for (const s of SIGNAL) { await send(s); await Promise.race([hear(), pause(150)]); await pause(40); }
  });
  awake = d;
}
/** Wakes the controllers that somebody chose before, also when the cable goes in later. The page around a frame does it for the frame. */
if (usb && parent === window) {
  usb.addEventListener("connect", (e) => { void wake(e.device).catch(() => {}); });
  addEventListener("message", (e) => { if (e.origin === location.origin && e.data === INSIDE) buzz(); });
  cable.buzz = buzz;
  void usb.getDevices().then(async (all) => { for (const d of all) await wake(d); }).catch(() => {});
}

if (typeof window !== "undefined" && parent !== window) cable.buzz = () => parent.postMessage(INSIDE, location.origin);

/** The button to choose it the first time. Nothing where the browser can't do it, or on a phone. */
export function cableButton(): Node[] {
  if (!usb || parent !== window || matchMedia("(pointer: coarse)").matches) return [];
  const note = el("p", { className: "note2", role: "status" });
  const b = el("button", { className: "candy small", onclick: async () => {
    let d: Device;
    try { d = await usb.requestDevice({ filters: [{ vendorId: 0x057e, productId: PRO }] }); } catch { note.textContent = "Not chosen. Is the cable in?"; return; }
    try { await wake(d); note.textContent = "It is awake. Press a button on it."; } catch { note.textContent = "That did not work. Take the cable out, put it in and try again."; }
  } }, "Connect");
  return [el("div", { className: "graphics" }, el("div", { className: "quality" }, el("b", {}, "Switch 2 Pro Controller on a cable"), b), note)];
}
