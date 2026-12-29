import { padKeys, stick } from "../../../../core/client/pad.ts";

/** Keyboard and mouse. The gas goes by itself, so its keys do nothing but tell you that. A quick tap is remembered until a game step has used it. */
const BINDS: Record<string, string> = {
  KeyA: "left", ArrowLeft: "left", KeyD: "right", ArrowRight: "right", KeyS: "brake", ArrowDown: "brake",
  Space: "drift", ShiftLeft: "boost", ShiftRight: "boost", KeyW: "gas", ArrowUp: "gas", KeyE: "item", Enter: "item",
};
/** A controller, with the buttons counted by place: 0 is the lowest of the four. */
padKeys("race", [["Drift", "Space", 0, 7], ["Boost", "ShiftLeft", 1, 5], ["Use item", "KeyE", 2, 4], ["Brake", "KeyS", 6]]);
export type Key = "left" | "right" | "brake" | "drift" | "boost" | "item" | "gas";

export class Controls {
  onKey: (code: string) => void = () => {};
  private held = new Set<string>(); private tapped = new Set<string>();
  /** The last one of left and right counts, when both are down. */
  private last = 0;
  constructor(canvas: HTMLElement) {
    const press = (a: string) => { this.held.add(a); this.tapped.add(a); if (a === "left") this.last = -1; if (a === "right") this.last = 1; };
    addEventListener("keydown", (e) => {
      if ((e.target as HTMLElement).matches?.("input:not([type=range]):not([type=checkbox]):not([type=color]), textarea, select") || e.metaKey || e.altKey) return;
      const a = BINDS[e.code];
      if (!a) { if (!e.repeat && !e.ctrlKey) this.onKey(e.code); return; }
      // Enter and Space also press the button that has the focus.
      if ((e.code === "Enter" || e.code === "Space") && (e.target as HTMLElement).closest?.("#menu, #admin")) return;
      e.preventDefault();
      if (!e.repeat) press(a);
    });
    addEventListener("keyup", (e) => { const a = BINDS[e.code]; if (a) this.held.delete(a); });
    addEventListener("blur", () => { this.held.clear(); this.tapped.clear(); });
    canvas.addEventListener("pointerdown", (e) => { if (e.pointerType === "touch") return; (document.activeElement as HTMLElement | null)?.blur(); press(e.button === 2 ? "drift" : "item"); e.preventDefault(); });
    addEventListener("pointerup", (e) => { this.held.delete(e.button === 2 ? "drift" : "item"); });
    canvas.addEventListener("contextmenu", (e) => e.preventDefault());
  }
  get steer(): number { const pad = stick(); if (pad) return pad.x; const l = this.down("left"), r = this.down("right"); return l && r ? this.last : l ? -1 : r ? 1 : 0; }
  down(a: Key): boolean { return this.held.has(a) || this.tapped.has(a); }
  /** Call after each step. */
  used(): void { this.tapped.clear(); }
}
