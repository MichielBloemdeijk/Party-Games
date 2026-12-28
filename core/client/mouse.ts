// A game that you look around in holds the mouse. While there is something to click over it, the mouse is yours, and after that the game gets it back.

let from: Element | null = null;
/** Is the mouse only free for a moment? Then the game must not think that somebody pressed Escape. */
export const mouseLent = (): boolean => !!from;
export function lendMouse(): void {
  if (!document.pointerLockElement) return;
  from = document.pointerLockElement;
  document.exitPointerLock();
}
/** A browser allows this without a click, because the page itself let go. */
export function giveMouse(): void {
  const to = from; from = null;
  if (!to || document.pointerLockElement || document.hidden || document.body.classList.contains("in-menu") || document.body.classList.contains("console")) return;
  try { (to.requestPointerLock() as unknown as Promise<void> | undefined)?.catch?.(() => {}); } catch { /* A click brings it back. */ }
}
