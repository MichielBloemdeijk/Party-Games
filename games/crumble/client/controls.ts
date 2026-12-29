import { pointed } from "../../../core/client/frame.ts";

/** Keyboard and mouse. Quick taps are remembered until a game step has used them. */
const BINDS: Record<string, string> = {
  KeyW: "up", ArrowUp: "up", KeyS: "down", ArrowDown: "down", KeyA: "left", ArrowLeft: "left", KeyD: "right", ArrowRight: "right",
  Space: "dash", ShiftLeft: "dash", KeyE: "barrier", KeyQ: "b", KeyR: "reload",
};

const typing = (t: EventTarget | null) =>
  t instanceof HTMLElement && (t.matches("textarea, select") || t.matches("input:not([type=range]):not([type=checkbox]):not([type=color])"));

/** Where the mouse is, from -1 to 1. In practice the page is a small window. */
const at = (e: PointerEvent) => { const p = pointed(e); return { x: (p.x / innerWidth) * 2 - 1, y: 1 - (p.y / innerHeight) * 2 }; };

export class Controls {
  ndc = { x: 0, y: -0.3 };
  onKey: (code: string) => void = () => {};
  private held = new Set<string>();
  private tapped = new Set<string>();

  constructor(canvas: HTMLElement) {
    const press = (a: string) => { this.held.add(a); this.tapped.add(a); };
    addEventListener("keydown", (e) => {
      if (typing(e.target) || e.ctrlKey || e.metaKey || e.altKey) return;
      const a = BINDS[e.code];
      if (a) {
        e.preventDefault();
        if (!e.repeat) press(a);
      } else if (!e.repeat) this.onKey(e.code);
    });
    addEventListener("keyup", (e) => { const a = BINDS[e.code]; if (a) this.held.delete(a); });
    addEventListener("blur", () => this.reset());
    canvas.addEventListener("pointerdown", (e) => {
      if (e.pointerType === "touch") return;
      (document.activeElement as HTMLElement | null)?.blur();
      this.ndc = at(e);
      press(e.button === 2 ? "b" : e.button === 1 ? "barrier" : "a");
      e.preventDefault();
    });
    addEventListener("pointerup", (e) => this.held.delete(e.button === 2 ? "b" : e.button === 1 ? "barrier" : "a"));
    addEventListener("contextmenu", (e) => { if (e.target === canvas) e.preventDefault(); });
    addEventListener("pointermove", (e) => {
      if (e.pointerType === "touch") return;
      this.ndc = at(e);
    });
  }

  axis() {
    const h = (k: string) => (this.held.has(k) || this.tapped.has(k) ? 1 : 0);
    const x = h("right") - h("left"), y = h("down") - h("up"), d = Math.hypot(x, y) || 1;
    return { x: x / d, y: y / d };
  }
  // Holding Space after landing must not spend the next dash.
  down(a: string): boolean { return this.tapped.has(a) || (a !== "dash" && this.held.has(a)); }
  /** Lets go of everything, when the match takes over from practice. */
  reset(): void { this.held.clear(); this.tapped.clear(); }
  /** Call after each step. */
  used(): void { this.tapped.clear(); }
}
