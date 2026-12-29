import { padKeys, stick } from "../../../core/client/pad.ts";

/** Keyboard and mouse. A quick tap is remembered until a game step has used it. */
const BINDS: Record<string, string> = {
  KeyW: "up", ArrowUp: "up", KeyS: "down", ArrowDown: "down", KeyA: "left", ArrowLeft: "left", KeyD: "right", ArrowRight: "right",
  Space: "yank", ShiftLeft: "yank",
};
/** A controller, with the buttons counted by place: 0 is the lowest of the four. */
padKeys("elastic", [["Yank", "Space", 0, 2, 7]]);

export class Controls {
  onKey: (code: string) => void = () => {};
  private held = new Set<string>();
  private tapped = new Set<string>();

  constructor(canvas: HTMLElement) {
    const press = (a: string) => { this.held.add(a); this.tapped.add(a); };
    addEventListener("keydown", (e) => {
      if ((e.target as HTMLElement).matches?.("input:not([type=range]):not([type=checkbox]):not([type=color]), textarea, select") || e.ctrlKey || e.metaKey || e.altKey) return;
      const a = BINDS[e.code];
      if (!a) { if (!e.repeat) this.onKey(e.code); return; }
      e.preventDefault();
      if (!e.repeat) press(a);
    });
    addEventListener("keyup", (e) => { this.held.delete(BINDS[e.code]); });
    addEventListener("blur", () => this.reset());
    canvas.addEventListener("pointerdown", (e) => {
      if (e.pointerType === "touch") return;
      (document.activeElement as HTMLElement | null)?.blur();
      press("yank");
      e.preventDefault();
    });
    addEventListener("pointerup", () => { this.held.delete("yank"); });
    canvas.addEventListener("contextmenu", (e) => e.preventDefault());
  }

  /** Lets go of everything, when the match takes over from practice. */
  reset(): void { this.held.clear(); this.tapped.clear(); }

  axis(): { x: number; y: number } {
    const pad = stick(); if (pad) return pad;
    const h = (k: string) => (this.down(k) ? 1 : 0), x = h("right") - h("left"), y = h("down") - h("up"), d = Math.hypot(x, y) || 1;
    return { x: x / d, y: y / d };
  }
  down(a: string): boolean { return this.held.has(a) || this.tapped.has(a); }
  /** Call after each step. */
  used(): void { this.tapped.clear(); }
}
