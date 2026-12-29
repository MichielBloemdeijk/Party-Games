// The places of the screen under the notch and the bar at the bottom. A page inside another one may not hear about them, so it asks the page around the games.
// The build makes the styles of the games look at --safe-top and so on first.
const SIDES = ["top", "right", "bottom", "left"] as const;
type Edges = Record<(typeof SIDES)[number], number>;
const top_ = window.top as (Window & { partySafe?: () => Edges }) | null;

/** In the page around the games. */
export function tellSafe(): void {
  const ruler = document.createElement("div");
  ruler.style.cssText = `position:fixed;visibility:hidden;pointer-events:none;${SIDES.map((s) => `padding-${s}:env(safe-area-inset-${s},0px)`).join(";")}`;
  document.documentElement.append(ruler);
  (window as { partySafe?: () => Edges }).partySafe = () => { const c = getComputedStyle(ruler); return { top: parseFloat(c.paddingTop), right: parseFloat(c.paddingRight), bottom: parseFloat(c.paddingBottom), left: parseFloat(c.paddingLeft) }; };
}
/** In every page inside it. */
export function useSafe(): void {
  const fit = () => {
    try {
      const edges = top_?.partySafe?.(), root = document.documentElement;
      // Only a page that fills the screen has a notch in it.
      const whole = innerWidth === top_?.innerWidth && innerHeight === top_?.innerHeight;
      for (const s of SIDES) if (edges && whole) root.style.setProperty(`--safe-${s}`, `${edges[s]}px`); else root.style.removeProperty(`--safe-${s}`);
    } catch { /* not ours */ }
  };
  fit(); addEventListener("resize", () => { fit(); setTimeout(fit, 400); });
}
