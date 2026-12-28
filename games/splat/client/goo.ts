import { dice } from "../../../core/client/nature.ts";

// Paint on the glass in front of your eyes: a thick lump with fingers, a dark edge and a highlight, never a flat circle.
const N = 256, SHAPES = 4;
interface Shape { mask: HTMLCanvasElement; shine: HTMLCanvasElement; /** Where drops hang: from the left and from the top, 0..1. */ low: [number, number][] }
let made: Shape[] | null = null;

function canvas(): [HTMLCanvasElement, CanvasRenderingContext2D] { const c = document.createElement("canvas"); c.width = c.height = N; return [c, c.getContext("2d", { willReadFrequently: true })!]; }

/** Works out a few shapes once. How thick the paint is comes from a blurred drawing, and the light from how thick it is. */
function shapes(): Shape[] {
  if (made) return made;
  return (made = Array.from({ length: SHAPES }, (_, k) => {
    const rnd = dice(40 + k * 7), [sharp, g] = canvas(), [, soft] = canvas(), M = N / 2;
    g.fillStyle = "#000"; g.fillRect(0, 0, N, N); g.fillStyle = "#fff";
    const blob = (x: number, y: number, r: number) => { g.beginPath(); g.arc(M + x, M + y, r, 0, 7); g.fill(); };
    blob(0, 0, N * 0.17); for (let i = 0; i < 10; i++) { const a = rnd() * 6.3, r = N * (0.08 + rnd() * 0.1); blob(Math.cos(a) * r, Math.sin(a) * r, N * (0.06 + rnd() * 0.06)); }
    const n = 9 + k * 2;
    for (let i = 0; i < n; i++) {
      const a = ((i + rnd() * 0.7) / n) * 6.283, far = N * (0.23 + rnd() * 0.17), end = N * (0.02 + rnd() * 0.03);
      for (let t = 0; t <= 1; t += 0.05) blob(Math.cos(a) * far * t, Math.sin(a) * far * t, N * 0.055 * (1 - t) ** 1.4 + end * (0.35 + 0.65 * t * t));
      if (rnd() < 0.6) blob(Math.cos(a + 0.1) * (far + N * 0.07), Math.sin(a + 0.1) * (far + N * 0.07), N * (0.012 + rnd() * 0.016));
    }
    soft.filter = "blur(6px)"; soft.drawImage(sharp, 0, 0); // once, because a blur for every dot takes a third of a second
    const src = soft.getImageData(0, 0, N, N).data, H = (x: number, y: number) => src[(Math.min(N - 1, Math.max(0, y)) * N + Math.min(N - 1, Math.max(0, x))) * 4] / 255;
    const [mask, m] = canvas(), [shine, s] = canvas(), a = m.createImageData(N, N), b = s.createImageData(N, N), low: [number, number][] = [];
    for (let y = 0, i = 0; y < N; y++) for (let x = 0; x < N; x++, i += 4) {
      const h = H(x, y), on = Math.min(1, Math.max(0, (h - 0.42) * 9)); a.data[i + 3] = on * 255;
      if (!on) continue;
      const gx = H(x + 2, y) - H(x - 2, y), gy = H(x, y + 2) - H(x, y - 2), edge = 1 - Math.min(1, Math.max(0, (h - 0.42) / 0.5)), lit = -(gx * 0.55 + gy) * 3.2 * edge, spot = Math.max(0, lit - 0.62) * 3.4;
      const dark = Math.max(0, -lit) * 0.42 + edge ** 3 * 0.3, bright = Math.max(0, lit) * 0.22 + spot;
      const v = bright > dark; b.data[i] = b.data[i + 1] = b.data[i + 2] = v ? 255 : 10; b.data[i + 3] = Math.min(1, v ? bright : dark) * 255;
    }
    m.putImageData(a, 0, 0); s.putImageData(b, 0, 0);
    for (let q = 0; q < 14 && low.length < 3; q++) { const x = Math.floor(N * (0.3 + rnd() * 0.4)); if (low.some(([l]) => Math.abs(l * N - x) < 26)) continue; let y = N - 1; while (y > 0 && a.data[(y * N + x) * 4 + 3] < 200) y--; if (y > N * 0.5) low.push([x / N, (y - 5) / N]); }
    return { mask, shine, low };
  }));
}

/** A lump in one colour. `i` picks the shape. */
export function goo(color: string, i: number): HTMLCanvasElement {
  const { mask, shine } = shapes()[i % SHAPES], [c, g] = canvas();
  g.drawImage(mask, 0, 0); g.globalCompositeOperation = "source-in"; g.fillStyle = color; g.fillRect(0, 0, N, N); g.globalCompositeOperation = "source-atop"; g.drawImage(shine, 0, 0);
  return c;
}
/** The same with drops that run down, as something to put on the screen. */
export function gooOn(color: string, size: number): HTMLElement {
  const i = Math.floor(Math.random() * SHAPES), box = document.createElement("div"), lump = document.createElement("div"); box.className = "goo"; lump.className = "lump"; box.style.cssText = `width:${size}px;height:${size}px;--c:${color}`;
  lump.append(goo(color, i)); lump.style.rotate = "0deg";
  for (const [x, y] of shapes()[i].low) { const r = document.createElement("i"), wide = size * (0.045 + Math.random() * 0.03); r.style.cssText = `left:${x * 100}%;top:${y * 100}%;width:${wide}px;margin-left:${-wide / 2}px;--long:${size * (0.1 + Math.random() * 0.28)}px;animation-delay:${Math.random() * 0.25}s`; box.append(r); }
  box.append(lump); return box;
}
/** Before the match, so that the first splat does not have to wait for it. */
export const mixGoo = (): void => { shapes(); };
