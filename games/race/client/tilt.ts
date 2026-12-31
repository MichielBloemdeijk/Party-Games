import { TILT } from "../spec.ts";

const RAD = Math.PI / 180;

/** Gravity along the screen's right edge axis, even when the phone is held upright.
 * Orientation angles belong to the device, so the two landscape grips use opposite signs. */
export function roll(beta: number, gamma: number, angle: number): number {
  const x = Math.sin(gamma * RAD) * Math.cos(beta * RAD), y = Math.sin(beta * RAD);
  const side = x * Math.cos(angle * RAD) + y * Math.sin(angle * RAD);
  return Math.asin(Math.max(-1, Math.min(1, side))) / RAD;
}

export function steerFor(degrees: number): number {
  const amount = Math.abs(degrees) - TILT.dead;
  return amount <= 0 ? 0 : Math.sign(degrees) * Math.min(1, amount / (TILT.full - TILT.dead));
}

type Motion = typeof DeviceOrientationEvent & { requestPermission?: () => Promise<string> };

/** A player opts in from the menu. No sensor readings leave this page. */
export class Tilt {
  on = false;
  steer = 0;
  private zero: number | null = null;
  private angle = 0;
  private attempt = 0;
  private timeout = 0;
  private message = "";

  get note(): string {
    if (!window.isSecureContext) return "Open the HTTPS game link for gyro steering. You can still steer by touch.";
    if (!window.DeviceOrientationEvent) return "Motion sensors are unavailable. Use your left thumb to steer.";
    if (this.message) return this.message;
    return this.on ? "Tilt to turn. Your left thumb takes over. Tap On to centre again." : "Hold the phone straight and tap On, then tilt left or right.";
  }

  private centre = (): void => {
    this.zero = null;
    this.steer = 0;
    window.clearTimeout(this.timeout);
    if (!document.hidden) this.timeout = window.setTimeout(() => this.stop("No motion detected. Use touch or tap On to retry."), TILT.wait);
  };

  private read = (event: DeviceOrientationEvent): void => {
    const { beta, gamma } = event;
    if (document.hidden || beta == null || gamma == null || !Number.isFinite(beta) || !Number.isFinite(gamma)) return;
    const angle = screen.orientation?.angle ?? window.orientation ?? 0;
    const side = roll(beta, gamma, angle);
    if (this.zero == null || angle !== this.angle) {
      this.zero = side;
      this.angle = angle;
      window.clearTimeout(this.timeout);
      this.message = "";
    }
    this.steer = steerFor(side - this.zero);
  };

  private stop(message = ""): void {
    this.attempt++;
    this.on = false;
    this.steer = 0;
    this.message = message;
    window.clearTimeout(this.timeout);
    window.removeEventListener("deviceorientation", this.read);
    document.removeEventListener("visibilitychange", this.centre);
  }

  async set(on: boolean): Promise<void> {
    this.stop();
    const sensor = window.DeviceOrientationEvent as Motion | undefined;
    if (!on || !window.isSecureContext || !sensor) return;
    const attempt = this.attempt;
    this.message = "Hold your phone straight…";
    if (sensor.requestPermission) {
      let allowed = false;
      try { allowed = await sensor.requestPermission() === "granted"; } catch { /* Motion may be blocked by the browser. */ }
      if (attempt !== this.attempt) return;
      if (!allowed) { this.stop("Motion access is off. Allow motion in your browser or steer by touch."); return; }
    }
    this.on = true;
    this.centre();
    window.addEventListener("deviceorientation", this.read);
    document.addEventListener("visibilitychange", this.centre);
  }
}
