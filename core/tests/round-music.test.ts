import { afterEach, expect, test, vi } from "vitest";

const gate = vi.hoisted(() => ({ practice: false, menu: false, focus: true, laws: [] as { law: string }[], speaker: vi.fn(() => null) }));
vi.mock("../client/audio.ts", () => ({ speaker: gate.speaker, volume: { value: 0.5 } }));
vi.mock("../client/device.ts", () => ({ graphics: "low" }));
vi.mock("../client/menu-sounds.ts", () => ({ tune: { on: true } }));
vi.mock("../client/practice.ts", () => ({ practising: () => gate.practice }));
vi.mock("../client/session.ts", () => ({ lawsNow: () => gate.laws }));
afterEach(() => vi.unstubAllGlobals());

test("only the active round asks for audio, and a game's own score gets the page to itself", async () => {
  const page = new EventTarget();
  const doc = Object.assign(new EventTarget(), { hidden: false, hasFocus: () => gate.focus, body: { classList: { contains: () => gate.menu } } });
  vi.stubGlobal("document", doc);
  vi.stubGlobal("addEventListener", page.addEventListener.bind(page));
  const { roundMusic } = await import("../client/round-music.ts");
  const { tune } = await import("../client/menu-sounds.ts");
  const { volume } = await import("../client/audio.ts");
  for (const left of [null, 90, 0, -1, NaN]) roundMusic.update(left);
  tune.on = false; roundMusic.update(8); tune.on = true;
  volume.value = 0; roundMusic.update(8); volume.value = 0.5;
  gate.laws.push({ law: "statues" }); roundMusic.update(7); gate.laws.pop();
  gate.practice = true; roundMusic.update(6); gate.practice = false;
  gate.menu = true; roundMusic.update(5); gate.menu = false;
  gate.focus = false; roundMusic.update(4); gate.focus = true;
  doc.hidden = true; roundMusic.update(3); doc.hidden = false;
  expect(gate.speaker).not.toHaveBeenCalled();
  roundMusic.update(2);
  expect(gate.speaker).toHaveBeenCalledTimes(1);
  const hush = vi.fn();
  roundMusic.own(hush);
  roundMusic.update(1);
  expect(gate.speaker).toHaveBeenCalledTimes(1);
  page.dispatchEvent(new Event("blur"));
  doc.hidden = true;
  doc.dispatchEvent(new Event("visibilitychange"));
  page.dispatchEvent(new Event("pagehide"));
  expect(hush).toHaveBeenCalledTimes(3);
});
