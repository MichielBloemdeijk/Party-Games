/** What lies over a page. `deep` is how many things are open now, `close` closes the one on top, and `name` helps to open it again after coming back from another page. */
interface Layers { deep(): number; close(): void; name(): string }
interface Step { deep?: number; name?: string }
const step = (): Step => (history.state as Step | null) ?? {};

/** What was open when somebody left this page and came back to it. */
export const wasOpen = (): string => step().name ?? "";
/**
 * The back button of a phone or a browser closes what lies over the page, one thing at a time.
 * With nothing open it leaves, as always. Call what this returns whenever something opened or closed.
 */
export function backCloses(layers: Layers): () => void {
  // The browser is right about where we are. Every open thing has one step of its own in its history.
  let kept = step().deep ?? 0;
  const keep = () => {
    const deep = layers.deep();
    while (kept < deep) history.pushState({ deep: ++kept, name: layers.name() }, "");
    if (kept > deep) { history.go(deep - kept); kept = deep; }
  };
  addEventListener("popstate", () => {
    kept = step().deep ?? 0;
    for (let n = layers.deep() - kept; n > 0; n--) layers.close();
    keep();
  });
  return keep;
}
