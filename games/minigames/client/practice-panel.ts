import { el, setText } from "../../../core/client/dom.ts";
import { sign } from "../../../core/client/game-signs.ts";
import "./practice-panel.css";

interface PracticeInfo {
  title: string; goal: string; try: string; extra?: string;
  /** What the two buttons do. */
  how: [string, string]; touch: boolean;
  seconds: number; ready: boolean; count: number; total: number;
}

function show(node: HTMLElement, visible: boolean): void { if (node.hidden === visible) node.hidden = !visible; }
const key = (name: string) => el("kbd", { className: "gh-key" }, name);
const hint = (name: string, word = "") => el("span", {}, key(name), el("b", {}, word));

/** Keep the arena playable while everybody tries the controls. */
export class PracticePanel {
  private title = el("strong");
  private goal = el("b");
  private tip = el("span");
  private extra = el("small");
  private time = el("b");
  private action = el("b");
  private count = el("small");
  private enter = key("Enter");
  private skip = el("button", { type: "button" }, el("span", {}, this.action, this.enter), this.count);
  private first = hint("Space");
  private second = hint("Shift");
  private keys = el("div", { className: "keys" }, hint("WASD", "Move"), this.first, this.second);
  private root = el("section", { id: "practice", hidden: true },
    el("div", { className: "timer" }, "Practice", el("span", {}, sign("wait"), this.time)),
    el("div", { className: "lesson" }, this.title, this.goal, this.tip, this.extra),
    this.skip, this.keys);

  constructor(onReady: () => void) {
    this.skip.onpointerdown = (e) => e.stopPropagation();
    this.skip.onclick = (e) => { e.stopPropagation(); this.skip.blur(); onReady(); };
    document.body.append(this.root);
  }

  update(info: PracticeInfo): void {
    setText(this.title, info.title);
    setText(this.goal, info.goal);
    setText(this.tip, info.try);
    setText(this.extra, info.extra ?? "");
    setText(this.time, Math.ceil(info.seconds) + "s");
    setText(this.action, info.ready ? "✓ Ready" : "Skip");
    setText(this.count, `${info.count}/${info.total} ready`);
    if (this.skip.disabled !== info.ready) this.skip.disabled = info.ready;
    show(this.enter, !info.touch && !info.ready);
    show(this.keys, !info.touch);
    const [a, b] = info.how;
    setText(this.first.lastElementChild!, a);
    setText(this.second.lastElementChild!, b);
    show(this.first, !!a);
    show(this.second, !!b);
    show(this.root, true);
  }

  hide(): void { show(this.root, false); }
}
