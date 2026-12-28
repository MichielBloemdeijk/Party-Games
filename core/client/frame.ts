// The page can be a small window in the middle of the screen, for practice. The whole <body> becomes that window, so everything of a game
// fits in it by itself: the picture is drawn at that size and stays sharp, and the names, buttons and calls stay inside.
// What belongs around the window goes next to <body>, straight into <html>.

/** Tests of the controls run without a page. */
const page = typeof document !== "undefined" && typeof window !== "undefined" && "innerWidth" in window;

/** Where the window is on the screen, in pixels. Only counts while it is on. */
export const frame = { x: 0, y: 0, w: 0, h: 0, on: false };
/** The size of the real screen. */
export const screenSize = (): { w: number; h: number } => ({ w: document.documentElement.clientWidth, h: document.documentElement.clientHeight });

// All games ask the browser how large the page is, at many places, and for them the window is the page.
if (page) for (const [name, side] of [["innerWidth", "w"], ["innerHeight", "h"]] as const) {
  const real = Object.getOwnPropertyDescriptor(window, name);
  Object.defineProperty(window, name, { configurable: true, get: () => (frame.on ? frame[side] : real?.get?.call(window) ?? screenSize()[side]) });
}

/** Where somebody points, in the window. */
export const pointed = (e: { clientX: number; clientY: number }): { x: number; y: number } => (frame.on ? { x: e.clientX - frame.x, y: e.clientY - frame.y } : { x: e.clientX, y: e.clientY });

/** Puts the page in a window, or with null back on the whole screen. */
export function setFrame(at: { x: number; y: number; w: number; h: number } | null): void {
  const { style } = document.body, was = `${frame.on} ${frame.w} ${frame.h}`;
  if (at) Object.assign(frame, { x: Math.round(at.x), y: Math.round(at.y), w: Math.round(at.w), h: Math.round(at.h), on: true });
  else frame.on = false;
  document.documentElement.classList.toggle("framed", frame.on);
  for (const [k, v] of [["--fx", frame.x], ["--fy", frame.y], ["--fw", frame.w], ["--fh", frame.h]] as const) if (at) document.documentElement.style.setProperty(k, `${v}px`); else document.documentElement.style.removeProperty(k);
  // The stylesheets measure in parts of the screen, which is not what this window is.
  if (at) style.setProperty("--u", `${Math.max(0.8, Math.min(2, Math.min(frame.w, frame.h) / 720))}px`); else style.removeProperty("--u");
  if (`${frame.on} ${frame.w} ${frame.h}` !== was) { told = true; dispatchEvent(new Event("resize")); told = false; }
}
/** Is the resize that everybody hears now one that the window itself made? */
export let told = false;
