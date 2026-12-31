import { afterEach, expect, test, vi } from "vitest";
import { Tilt, roll, steerFor } from "../client/tilt.ts";
import { TILT } from "../spec.ts";

afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

test("lowering the right edge turns right in portrait and either landscape grip", () => {
  for (const [beta, gamma, angle] of [[0, 20, 0], [20, 0, 90], [-20, 0, -90], [-20, 0, 270], [0, -20, 180]]) {
    expect(roll(beta, gamma, angle)).toBeCloseTo(20);
    expect(roll(-beta, -gamma, angle)).toBeCloseTo(-20);
  }
  expect(roll(45, 0, 0)).toBe(0);
  expect(steerFor(-TILT.dead)).toBe(0);
  expect(steerFor((TILT.dead + TILT.full) / 2)).toBe(0.5);
  expect(steerFor(-80)).toBe(-1);
});

function setup(permission?: () => Promise<string>) {
  vi.useFakeTimers();
  const device = Object.assign(new EventTarget(), {
    DeviceOrientationEvent: { requestPermission: permission }, isSecureContext: true, setTimeout, clearTimeout,
  });
  const doc = Object.assign(new EventTarget(), { hidden: false }), orientation = { angle: 0 };
  vi.stubGlobal("window", device); vi.stubGlobal("document", doc); vi.stubGlobal("screen", { orientation });
  const sample = (beta: number | null, gamma: number | null) =>
    device.dispatchEvent(Object.assign(new Event("deviceorientation"), { beta, gamma }));
  return { tilt: new Tilt(), device, orientation, doc, sample };
}

test("centres when enabled, when turned sideways and when returning to the game", async () => {
  const { tilt, sample, orientation, doc } = setup();
  sample(0, 45);
  expect(tilt.steer).toBe(0);
  await tilt.set(true);
  sample(null, null); sample(0, 9); sample(0, 11);
  expect(tilt.steer).toBe(0);
  sample(0, 40);
  expect(tilt.steer).toBe(1);
  orientation.angle = 90;
  sample(5, 65); expect(tilt.steer).toBe(0);
  sample(-25, 65); expect(tilt.steer).toBe(-1);
  doc.hidden = true; doc.dispatchEvent(new Event("visibilitychange"));
  sample(30, 65); expect(tilt.steer).toBe(0);
  doc.hidden = false; doc.dispatchEvent(new Event("visibilitychange"));
  sample(30, 65); expect(tilt.steer).toBe(0);
  await tilt.set(false); sample(-20, 60);
  expect(tilt.steer).toBe(0);
});

test("asks only after opt-in and ignores a late grant after switching off", async () => {
  let allow!: (value: string) => void;
  const ask = vi.fn(() => new Promise<string>((done) => { allow = done; }));
  const { tilt } = setup(ask);
  expect(ask).not.toHaveBeenCalled();
  const pending = tilt.set(true);
  expect(ask).toHaveBeenCalledOnce();
  await tilt.set(false); allow("granted"); await pending;
  expect(tilt.on).toBe(false);
});

test("insecure, denied and silent sensors leave steering available by touch", async () => {
  const ask = vi.fn(async () => "denied");
  const { tilt, device, sample } = setup(ask);
  device.isSecureContext = false;
  await tilt.set(true); expect(tilt.note).toContain("HTTPS"); expect(ask).not.toHaveBeenCalled();
  device.isSecureContext = true;
  await tilt.set(true); expect(tilt.on).toBe(false); expect(tilt.note).toContain("access");
  ask.mockResolvedValue("granted");
  await tilt.set(true); expect(tilt.on).toBe(true);
  sample(null, null); vi.advanceTimersByTime(TILT.wait);
  expect(tilt.on).toBe(false); expect(tilt.note).toContain("No motion");
});
