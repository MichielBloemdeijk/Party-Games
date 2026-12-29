/** Something wet on your windscreen: a few blobs that hit, run down and are gone. */
export class Splat {
  private readonly at = document.createElement("div");
  constructor() { Object.assign(this.at.style, { position: "fixed", inset: "0", overflow: "hidden", pointerEvents: "none", contain: "strict" }); document.getElementById("game")?.after(this.at); }
  /** `close` is 0 to 1: how much of it reaches you. It stays out of the middle, because you still have to drive. */
  throw(color: string, close: number): void {
    const n = Math.round(3 + close * 5), r = (a: number, b: number) => a + Math.random() * (b - a);
    for (let i = 0; i < n; i++) {
      const s = r(9, 13 + close * 9), left = i % 2 ? r(-4, 26) : r(66, 94), lobes = Array.from({ length: 9 }, (_, k) => { const a = (k / 9) * 6.283 + r(0, 0.4), d = r(22, 34); return `<circle cx="${50 + Math.cos(a) * d}" cy="${50 + Math.sin(a) * d}" r="${r(6, 15)}"/>`; }).join(""), svg = document.createElement("div");
      svg.innerHTML = `<svg viewBox="0 0 100 190" style="display:block;overflow:visible"><g fill="${color}"><circle cx="50" cy="50" r="30"/>${lobes}<rect class="d" x="${r(34, 44)}" y="50" width="9" height="${r(70, 130)}" rx="4.5"/><rect class="d" x="${r(54, 62)}" y="50" width="6" height="${r(50, 90)}" rx="3"/></g><ellipse cx="40" cy="37" rx="11" ry="6" fill="#fff" opacity=".75" transform="rotate(-28 40 37)"/></svg>`;
      Object.assign(svg.style, { position: "absolute", left: `${left}%`, top: `${r(-2, 62)}%`, width: `${s}vmax`, translate: "-50% -30%", opacity: "0" });
      this.at.append(svg);
      const wait = i * 45 + r(0, 60), life = r(1500, 2300);
      for (const d of svg.querySelectorAll<SVGElement>(".d")) { d.style.transformOrigin = "50px 50px"; d.animate([{ transform: "scaleY(.1)" }, { transform: "scaleY(1)" }], { delay: wait, duration: life, easing: "cubic-bezier(.3,.1,.5,1)", fill: "both" }); }
      svg.animate([{ opacity: 0, transform: "scale(.2)" }, { opacity: 0.94, transform: "scale(1.25,.85)", offset: 0.05 }, { opacity: 0.94, transform: "scale(1)", offset: 0.1 }, { opacity: 0.9, transform: "translateY(3vmin)", offset: 0.6 }, { opacity: 0, transform: "translateY(16vmin)" }], { delay: wait, duration: life }).onfinish = () => svg.remove();
    }
  }
}
