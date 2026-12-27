// A short rising fifth on opening a list or saving a choice, reversed on the way back.
let audio: AudioContext | undefined;
export function chime(open: boolean): void {
  try {
    const c = audio ??= new AudioContext();
    (open ? [392, 587] : [587, 392]).forEach((hz, i) => {
      const o = c.createOscillator(), gain = c.createGain(), t = c.currentTime + i * 0.06;
      o.frequency.value = hz;
      gain.gain.setValueAtTime(0, t).linearRampToValueAtTime(0.08, t + 0.005).exponentialRampToValueAtTime(0.0001, t + 0.2);
      o.connect(gain).connect(c.destination); o.start(t); o.stop(t + 0.2);
    });
  } catch { /* No audio device. */ }
}
