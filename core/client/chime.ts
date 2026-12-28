import { speaker, volume } from "./audio.ts";

// A short rising fifth on opening a list or saving a choice, reversed on the way back.
export function chime(open: boolean): void {
  const s = volume.value > 0 ? speaker() : null; if (!s) return;
  const { c, to } = s;
  (open ? [392, 587] : [587, 392]).forEach((hz, i) => {
    const o = c.createOscillator(), gain = c.createGain(), t = c.currentTime + i * 0.06;
    o.frequency.value = hz;
    gain.gain.setValueAtTime(0, t).linearRampToValueAtTime(0.115, t + 0.005).exponentialRampToValueAtTime(0.0001, t + 0.2);
    o.connect(gain).connect(to); o.start(t); o.stop(t + 0.2);
  });
}
