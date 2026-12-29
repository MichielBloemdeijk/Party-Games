import { save, saved } from "./player.ts";

// How loud somebody wants it on this device, from 0 to 1. It multiplies the volume that the host chose for everybody, and only the faders in audio.ts use it. The switch for music is here too, so that off means no music at all.

export type Kind = "effects" | "music";
const read = (k: Kind | "music-before"): number => { const v = saved(`volume-${k}`); return /^\d{1,3}$/.test(v) ? Math.min(100, Number(v)) / 100 : 1; };
const now: Record<Kind, number> = { effects: read("effects"), music: read("music") };
const switched = (): boolean => saved("tune") !== "off";
/** `before` is the last level of the music that somebody kept for a moment: what it goes back to after a slide to nothing. */
let on = switched(), before = read("music-before"), moving: ReturnType<typeof setTimeout> | undefined;
const listeners = new Set<() => void>();

/** What somebody chose. For music this is also remembered while its switch is off. */
export const levelOf = (k: Kind): number => now[k];
/** What the sliders show and the faders follow: no music while its switch is off. */
export const heard = (k: Kind): number => (k === "music" && !on ? 0 : now[k]);
export const musicOn = (): boolean => on;
export function setLevel(k: Kind, level: number): void {
  const percent = Math.round(Math.max(0, Math.min(1, level || 0)) * 100);
  now[k] = percent / 100;
  save(`volume-${k}`, String(percent));
  levelsChanged();
}
/** Off keeps the level for when it goes on again, and on after a slide to nothing takes the one from before. */
export function switchMusic(to: boolean): void {
  clearTimeout(moving); moving = undefined;
  if (to && !now.music) setLevel("music", before || 1);
  on = to; save("tune", on ? "on" : "off");
  levelsChanged();
}
/** The slider of the music. Up from nothing also turns it on. */
export function slideMusic(level: number): void {
  // Keys and controllers move in small steps, and each step looks like a choice. Only a level from before a pause counts.
  if (!moving && now.music) { before = now.music; save("volume-music-before", String(Math.round(before * 100))); }
  clearTimeout(moving); moving = setTimeout(() => { moving = undefined; }, 1000);
  setLevel("music", level);
  if (now.music && !on) { on = true; save("tune", "on"); levelsChanged(); }
}
/** Called after every change here, in another tab, or in a round in a frame. */
export const onLevels = (f: () => void): void => { listeners.add(f); };
function levelsChanged(): void { for (const f of listeners) f(); }
/** Other pages of the games on this device tell what changed there. */
globalThis.addEventListener?.("storage", (e) => {
  if (e.key && !/(volume-[\w-]+|tune)$/.test(e.key)) return;
  now.effects = read("effects"); now.music = read("music"); before = read("music-before"); on = switched();
  levelsChanged();
});
