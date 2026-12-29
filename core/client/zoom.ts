/**
 * Two quick taps on a button, like shooting fast, must not zoom the page. Safari on an iPhone does not always listen to
 * `touch-action` and never to `user-scalable=no`. The touch controls use pointer events, so nothing there needs what comes after a tap.
 */
document.addEventListener("touchend", (e) => { if (e.cancelable && (e.target as Element | null)?.closest?.("#touch, #game")) e.preventDefault(); }, { passive: false });
// Only Safari has this one: two fingers at the same time, one to walk and one to shoot.
document.addEventListener("gesturestart", (e) => e.preventDefault(), { passive: false });
