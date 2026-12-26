/** How many pixels to draw without graphics acceleration, from sharp to fast. */
export const STEPS = [1920 * 1080, 1600 * 900, 1360 * 765, 1120 * 630, 960 * 540, 800 * 450, 640 * 360];
const FRAMES = 60;

/** Finds the sharpest picture that still runs at about 60 frames per second, and keeps adjusting it while you play. */
export class Pace {
  step = 2;
  private gaps: number[] = [];
  private good = 0;
  /** So many good rounds before trying a sharper picture again. Grows each time that turns out too slow. */
  private patience = 1;
  private tried = false;

  /** Something else is on the screen now, so what was too slow may work again. */
  fresh(): void { this.patience = 1; this.good = 0; this.tried = false; }

  /** Call every frame with the milliseconds since the last one. Returns true when the step changed. */
  frame(ms: number): boolean {
    if (ms > 1000) { this.gaps = []; return false; }
    this.gaps.push(ms);
    if (this.gaps.length < FRAMES) return false;
    // Leave out the slowest few: those are hiccups, not the usual speed.
    const n = Math.round(FRAMES * 0.95), usual = this.gaps.sort((a, b) => a - b).slice(0, n).reduce((a, b) => a + b, 0) / n, was = this.step;
    this.gaps = [];
    if (usual > 17.7) {
      this.good = 0;
      this.patience = this.tried ? Math.min(20, this.patience * 2) : this.patience;
      this.step = Math.min(STEPS.length - 1, this.step + (usual > 28 && !this.tried ? 2 : 1));
    } else if (this.tried) this.patience = 1;
    if (usual <= 17.7 && ++this.good >= this.patience && this.step > 0) {
      this.step--;
      this.good = 0;
      this.tried = true;
      return true;
    }
    this.tried = false;
    return this.step !== was;
  }
}
