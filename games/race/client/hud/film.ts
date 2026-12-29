// The little film on the card before a race: a corner from above. You drift through it with sparks and tyre marks, and boost past somebody.

const INK = 'stroke="#0b1030" stroke-width="1.6" stroke-linejoin="round"', TIME = "3.4s";
const car = (color: string) => `<g ${INK}><path d="M-9-6h5v12h-5zM5-6.500h5v3H5zM5 3.500h5v3H5z" fill="#0b1030"/><path d="M-10-3.500L-3-4.500 4-3l8-1.500v9L4 3l-7 1.500-7-1z" fill="${color}"/><path d="M12-6h2.500V6H12zM-12-5.500h2.500v11H-12z" fill="${color}"/><circle cx="-1" r="2.600" fill="#fff"/></g>`;
const ROAD = "M-12 60H62C92 60 98 44 98 30V-14", LINE = "M-14 66H58C78 66 91 52 93 32L96-16";
const run = (path: string, times: string, points: string, extra = "") => `<animateMotion dur="${TIME}" repeatCount="indefinite" rotate="auto" calcMode="linear" path="${path}" keyTimes="${times}" keyPoints="${points}"/>${extra}`;
const anim = (what: string, values: string, times: string, kind = "") => (kind ? `<animateTransform attributeName="transform" type="${kind}" additive="sum" dur="${TIME}" repeatCount="indefinite" values="${values}" keyTimes="${times}"/>` : `<animate attributeName="${what}" dur="${TIME}" repeatCount="indefinite" values="${values}" keyTimes="${times}"/>`);

export function film(me: string): SVGSVGElement {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg"); svg.setAttribute("viewBox", "0 0 120 80"); svg.setAttribute("class", "gh-film race-film"); svg.setAttribute("aria-hidden", "true");
  svg.innerHTML = `<path d="${ROAD}" fill="none" stroke="#ffffff" stroke-width="35"/><path d="${ROAD}" fill="none" stroke="#ff4d6d" stroke-width="35" stroke-dasharray="7 7"/><path d="${ROAD}" fill="none" stroke="#3b4270" stroke-width="29"/><path d="${ROAD}" fill="none" stroke="#ffffff55" stroke-width="1.500" stroke-dasharray="7 6"/>
  <g fill="none" stroke="#141834" stroke-width="2.600" stroke-linecap="round" opacity=".75"><path d="M48 70C74 71 95 58 98 34" pathLength="1" stroke-dasharray="1 1">${anim("stroke-dashoffset", "1;1;0;0;1", "0;.3;.6;.97;1")}</path><path d="M46 62C70 63 86 52 89 34" pathLength="1" stroke-dasharray="1 1">${anim("stroke-dashoffset", "1;1;0;0;1", "0;.3;.6;.97;1")}</path></g>
  <g>${run("M-14 53H60C80 53 88 44 90 30V-20", "0;.62;1", ".22;.7;1")}${car("#c9d3f5")}</g>
  <g>${run(LINE, "0;.32;.62;.82;1", "0;.36;.7;1;1")}<g>${anim("", "0;0;-34;-30;0;0", "0;.28;.4;.58;.68;1", "rotate")}
    <g>${anim("opacity", "0;0;1;1;0;0", "0;.36;.37;.62;.63;1")}<g>${[[-13, -8], [-17, -4], [-15, 5], [-19, 8], [-22, 1], [-12, 11]].map(([x, y], i) => `<path d="M${x} ${y}l2.500-1.500 1 2.500-2.500 1z" fill="${i % 2 ? "#ffd23d" : "#ff8a1f"}"/>`).join("")}<animateTransform attributeName="transform" type="scale" dur=".16s" repeatCount="indefinite" values=".8;1.25;.8"/></g></g>
    <g>${anim("opacity", "0;0;1;1;0", "0;.64;.65;.96;1")}<path d="M-12-3.500L-34 0-12 3.500z" fill="#34e8ff"/><path d="M-12-1.800L-24 0-12 1.800z" fill="#fff"/></g>${car(me)}</g></g>`;
  return svg;
}
