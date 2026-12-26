const drawings = new Map<string, SVGSVGElement>();
/** A small picture that is only drawn again when `key` changes, for the levels in the menu. */
export function drawing(key: string, draw: () => { viewBox: string; svg: string }): SVGSVGElement {
  let el = drawings.get(key);
  if (!el) {
    if (drawings.size > 80) drawings.clear();
    const { viewBox, svg } = draw();
    el = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    el.setAttribute("viewBox", viewBox);
    el.setAttribute("aria-hidden", "true");
    el.innerHTML = svg;
    drawings.set(key, el);
  }
  return el.cloneNode(true) as SVGSVGElement;
}
