import { afterEach, expect, test, vi } from "vitest";
import { HalfFloatType, UnsignedByteType } from "three";

async function device(choice: string | null, half = true, name = "GPU", full = false) {
  vi.resetModules();
  const context = {
    getParameter: () => name,
    getExtension: (id: string) => id === "EXT_color_buffer_half_float" && half ? {} : null,
    RGBA16F: 1, DEPTH_COMPONENT24: 2,
    getInternalformatParameter: (_target: number, format: number) => new Int32Array(format === 1 ? [4, 2] : [2]),
  };
  vi.stubGlobal("document", { createElement: () => ({ getContext: () => context }), documentElement: { dataset: { graphics: full ? "full" : "" } } });
  vi.stubGlobal("localStorage", { getItem: () => choice });
  return import("../core/client/device.ts");
}
afterEach(() => { vi.unstubAllGlobals(); vi.resetModules(); });

test("Max uses supported effects and samples common to both buffers", async () => {
  const d = await device(null);
  expect(d.graphics).toBe("max");
  expect(d.software).toBe(false);
  expect(d.colourTarget).toBe(HalfFloatType);
  expect(d.filmSamples(4)).toBe(2);
  expect(d.filmSamples(0)).toBe(0);
});

test("Low selects lightweight materials without treating the GPU as a CPU", async () => {
  const d = await device("low");
  expect(d.software).toBe(true);
  expect(d.cpu).toBe(false);
  expect((await device("low", true, "GPU", true)).software).toBe(false);
});

test("unsupported effects fall back without overwriting the preference", async () => {
  const d = await device("max", false);
  expect(d.graphics).toBe("max");
  expect(d.software).toBe(true);
  expect(d.colourTarget).toBe(UnsignedByteType);
  expect(d.filmSamples(4)).toBe(0);
  expect((await device("max", true, "SwiftShader")).software).toBe(true);
});
