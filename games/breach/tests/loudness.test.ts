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

test("an earthquake is heavy, but not far above everything else", () => {
  // How much sound there is in all of it, because length counts too.
  const weight = (skin: keyof typeof TONES, name: ToneName, gain: number) => Math.sqrt(render(TONES[skin][name], 22050).reduce((sum, x) => sum + x * x, 0) / 22050) * levelOf(name, gain);
  for (const skin of Object.keys(TONES) as (keyof typeof TONES)[]) {
    const alarm = weight(skin, "alarm", 0.8);
    for (const name of ["quake", "open", "cave", "core", "boom"] as const) expect(weight(skin, name, 1), `${skin} ${name}`).toBeLessThan(alarm * 2);
  }
});
