import { expect, test } from "vitest";
import { TONES, levelOf, render, type ToneName } from "../client/sounds.ts";

const peak = (skin: keyof typeof TONES, name: ToneName, gain: number) => levelOf(name, gain) * render(TONES[skin][name], 22050).reduce((m, x) => Math.max(m, Math.abs(x)), 0);

test("a bang is not far louder than the small sounds that you have to hear", () => {
  for (const skin of Object.keys(TONES) as (keyof typeof TONES)[]) {
    // At the loudness of client/impact.ts, right next to you.
    const boom = peak(skin, "boom", 0.95), loot = peak(skin, "loot", 0.7), knock = peak(skin, "knock", 0.9);
    expect(boom, skin).toBeLessThan(0.5);
    expect(Math.min(loot, knock), skin).toBeGreaterThan(boom / 5);
  }
});
