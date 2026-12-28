import { el } from "./dom.ts";
import type { RoundFrame } from "./long.ts";

/** Over a game that you visit during a break: how long you can stay, and who waits for you. The page needs `<div id="visit" hidden></div>` and long.css. */
export class VisitBar {
  private box = document.getElementById("visit")!;
  private before = el("span");
  private left = el("b");
  private go = el("span");
  private readonly round: RoundFrame;
  private readonly name: string;
  /** `name` is what goes on after the visit, like "war". */
  constructor(round: RoundFrame, name: string) {
    this.round = round; this.name = name;
    this.box.append(el("span", {}, this.before, this.left, this.go), el("button", { className: "main", onclick: () => { round.leave(); } }, "Back to the map"));
  }
  /** `seconds` is -1 when nothing hurries. `ready` of `all` people want to go on. With `need` everything waits until so many people are there. */
  update(seconds: number, ready: number, all: number, need = 0): void {
    this.box.hidden = !this.round.visiting;
    // The other game starts below the bar with the time.
    document.body.classList.toggle("aboard", !!this.round.visiting);
    if (!this.round.visiting) return;
    const t = Math.max(0, Math.ceil(seconds)), text = need ? `${all} of ${need} people` : seconds < 0 ? "Take your time" : `${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`, before = seconds < 0 && !need ? "" : `The ${this.name} ${need ? "waits:" : "goes on in"} `, more = need ? " are here" : ready ? `, ${ready} of ${all} are ready` : "";
    if (this.before.textContent !== before) this.before.textContent = before;
    if (this.left.textContent !== text) this.left.textContent = text;
    if (this.go.textContent !== more) this.go.textContent = more;
    this.box.classList.toggle("soon", !need && seconds >= 0 && t <= 15);
  }
}
