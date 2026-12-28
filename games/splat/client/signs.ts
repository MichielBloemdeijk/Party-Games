import * as THREE from "three";
import { software, solid, type Solid } from "../../../core/client/device.ts";
import { dice } from "../../../core/client/nature.ts";
import { paintable } from "./paintwork.ts";
import { simplePicture } from "./soft.ts";

/** Everything that is written or sprayed on the walls, in one picture. Cells are x, y, wide and high, out of 8. */
const CELLS = {
  splatline: [0, 0, 4, 1], drip: [4, 0, 2, 1], blot: [6, 0, 2, 1], stripes: [0, 1, 4, 0.5], arrow: [4, 1, 1, 1], seven: [5, 1, 1, 1], four: [6, 1, 1, 1], drop: [7, 1, 1, 1],
  works: [0, 1.5, 4, 1], tag1: [0, 2.5, 3, 1.5], tag2: [3, 2.5, 2, 1.5], face: [5, 2, 1.5, 1.5], star: [6.5, 2, 1.5, 1.5], skate: [0, 4, 4, 1.5], wet: [4, 4, 1, 1.5], poster: [5, 3.5, 1.2, 1.7], poster2: [6.2, 3.5, 1.2, 1.7],
  bakery: [0, 5.5, 3, 0.9], cafe: [3, 5.5, 2, 0.9], camp: [5, 5.4, 3, 0.9], eyes: [5, 6.4, 2, 1], leak: [0, 6.5, 1.5, 1.5], moss: [1.5, 6.5, 1.5, 1.5], crack: [3, 6.5, 1.5, 1.5], manhole: [4.5, 7, 1, 1], ring: [5.5, 7.2, 0.8, 0.8], sun: [7, 6.4, 1, 1],
} as const;
export type Sign = keyof typeof CELLS;
export const cellOf = (s: Sign): number[] => { const [x, y, w, h] = CELLS[s]; return [x / 8, 1 - (y + h) / 8, w / 8, h / 8]; };
export const shapeOf = (s: Sign): number => CELLS[s][2] / CELLS[s][3];
const FONT = "'Arial Black', 'Arial Rounded MT Bold', Impact, sans-serif";

function draw(): HTMLCanvasElement {
  const U = 256, c = document.createElement("canvas"), g = c.getContext("2d")!, rnd = dice(21);
  c.width = c.height = U * 8;
  const at = (s: Sign, go: (w: number, h: number) => void, wear = 0) => {
    const [x, y, w, h] = CELLS[s].map((v) => v * U); g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.translate(x, y); g.lineJoin = g.lineCap = "round"; g.textAlign = "center"; g.textBaseline = "middle"; go(w, h);
    g.globalCompositeOperation = "destination-out"; for (let i = 0; i < wear * w * 0.5; i++) { g.globalAlpha = 0.3 + rnd() * 0.7; const r = 1 + rnd() ** 3 * 9; g.beginPath(); g.ellipse(rnd() * w, rnd() * h, r, r * (0.4 + rnd()), rnd() * 6, 0, 7); g.fill(); }
    g.restore();
  };
  const word = (t: string, w: number, h: number, size: number, fill = "#fff", line = "", thick = 0, tilt = 0) => { g.save(); g.translate(w / 2, h / 2); g.rotate(tilt); g.font = `900 ${size}px ${FONT}`; const k = Math.min(1, (w * 0.92) / g.measureText(t).width); g.scale(k, 1); if (line) { g.strokeStyle = line; g.lineWidth = thick; g.strokeText(t, 0, 0); } g.fillStyle = fill; g.fillText(t, 0, 0); g.restore(); };
  at("splatline", (w, h) => { word("SPLAT LINE", w, h * 1.08, h * 0.62); }, 0.4);
  at("drip", (w, h) => word("DRIP", w, h * 1.08, h * 0.74), 0.4);
  at("blot", (w, h) => word("BLOT", w, h * 1.08, h * 0.74), 0.4);
  at("stripes", (w, h) => { g.fillStyle = "#ffc928"; g.fillRect(0, 0, w, h); g.fillStyle = "#23283c"; for (let x = -h; x < w; x += h) { g.beginPath(); g.moveTo(x, h); g.lineTo(x + h, 0); g.lineTo(x + h * 1.5, 0); g.lineTo(x + h * 0.5, h); g.fill(); } }, 0.6);
  at("arrow", (w, h) => { g.strokeStyle = "#fff"; g.lineWidth = w * 0.15; g.beginPath(); g.moveTo(w * 0.15, h / 2); g.lineTo(w * 0.8, h / 2); g.moveTo(w * 0.5, h * 0.2); g.lineTo(w * 0.82, h / 2); g.lineTo(w * 0.5, h * 0.8); g.stroke(); }, 0.8);
  at("seven", (w, h) => word("07", w, h * 1.08, h * 0.8), 0.8);
  at("four", (w, h) => word("4", w, h * 1.08, h * 0.9), 0.8);
  at("drop", (w, h) => { g.fillStyle = "#fff"; g.beginPath(); g.moveTo(w / 2, h * 0.08); g.bezierCurveTo(w * 0.62, h * 0.35, w * 0.84, h * 0.5, w * 0.84, h * 0.66); g.arc(w / 2, h * 0.64, w * 0.34, 0, Math.PI); g.bezierCurveTo(w * 0.16, h * 0.5, w * 0.38, h * 0.35, w / 2, h * 0.08); g.fill(); }, 0.5);
  at("works", (w, h) => { word("PAINT WORKS", w, h * 1.08, h * 0.66, "#fff"); }, 0.2);
  const spray = (t: string, w: number, h: number, a: string, b: string, line: string, tilt: number) => { g.shadowColor = line; g.shadowBlur = 16; word(t, w, h, h * 0.62, line, line, 56, tilt); g.shadowBlur = 0; word(t, w, h, h * 0.62, line, "#fff", 34, tilt); const f = g.createLinearGradient(0, -h * 0.3, 0, h * 0.3); f.addColorStop(0, a); f.addColorStop(1, b); g.save(); g.translate(w / 2, h / 2); g.rotate(tilt); g.font = `900 ${h * 0.62}px ${FONT}`; const k = Math.min(1, (w * 0.92) / g.measureText(t).width); g.scale(k, 1); g.strokeStyle = line; g.lineWidth = 14; g.strokeText(t, 0, 0); g.fillStyle = f; g.fillText(t, 0, 0); g.restore(); };
  at("tag1", (w, h) => spray("SPLAT", w, h, "#ffd84a", "#ff5f8a", "#2a1f5c", -0.07));
  at("tag2", (w, h) => spray("yo!", w, h, "#7af0e0", "#3a7cf0", "#1c2350", 0.08));
  at("skate", (w, h) => spray("GO BIG", w, h, "#ff9a5a", "#e8407a", "#31215c", -0.04));
  at("face", (w, h) => { g.strokeStyle = "#ffd23f"; g.lineWidth = 22; g.beginPath(); g.arc(w / 2, h / 2, w * 0.38, 0, 7); g.stroke(); g.beginPath(); g.arc(w / 2, h * 0.52, w * 0.2, 0.3, 2.9); g.stroke(); for (const x of [0.37, 0.63]) { g.beginPath(); g.moveTo(w * x, h * 0.34); g.lineTo(w * x, h * 0.44); g.stroke(); } });
  at("star", (w, h) => { g.strokeStyle = "#ff6fa8"; g.lineWidth = 24; g.beginPath(); for (let i = 0; i < 6; i++) { const a = -1.57 + (i * 4 * Math.PI) / 5; g.lineTo(w / 2 + Math.cos(a) * w * 0.4, h * 0.53 + Math.sin(a) * h * 0.4); } g.closePath(); g.stroke(); });
  at("wet", (w, h) => { g.fillStyle = "#ffd23f"; g.beginPath(); g.roundRect(w * 0.05, h * 0.03, w * 0.9, h * 0.94, 26); g.fill(); g.lineWidth = 10; g.strokeStyle = "#2a2440"; g.stroke(); g.translate(w / 2, 0); g.fillStyle = "#2a2440"; g.textAlign = "center"; g.font = `900 ${w * 0.27}px ${FONT}`; g.fillText("WET", 0, h * 0.66); g.fillText("PAINT", 0, h * 0.84, w * 0.8); g.beginPath(); g.arc(0, h * 0.35, w * 0.2, 0, Math.PI); g.lineTo(0, h * 0.08); g.fill(); });
  const poster = (bg: string, fg: string, a: string, b: string) => (w: number, h: number) => { g.fillStyle = "#f6efe0"; g.fillRect(8, 8, w - 16, h - 16); g.fillStyle = bg; g.fillRect(20, 20, w - 40, h - 40); g.fillStyle = fg; g.beginPath(); g.arc(w / 2, h * 0.44, w * 0.27, 0, 7); g.fill(); for (let i = 0; i < 9; i++) { const t = (i / 9) * 6.28; g.beginPath(); g.arc(w / 2 + Math.cos(t) * w * 0.33, h * 0.44 + Math.sin(t) * w * 0.33, w * (0.04 + (i % 3) * 0.018), 0, 7); g.fill(); } word(a, w, h * 0.27, h * 0.13); word(b, w, h * 1.68, h * 0.13); };
  at("poster", poster("#e8543f", "#ffd23f", "TONIGHT", "BIG SPLAT"), 0.15);
  at("poster2", poster("#2a7f8c", "#ff8fb0", "WANTED", "PAINTERS"), 0.15);
  at("bakery", (w, h) => word("BAKERY", w, h * 1.08, h * 0.7, "#fff3d8"));
  at("cafe", (w, h) => word("CAFE", w, h * 1.08, h * 0.7, "#fff3d8"));
  at("camp", (w, h) => word("CAMP PINE", w, h * 1.08, h * 0.62, "#fff0cc", "#5a3418", 12));
  at("eyes", (w, h) => { for (const x of [0.28, 0.72]) { g.fillStyle = "#fff"; g.beginPath(); g.ellipse(w * x, h / 2, w * 0.19, h * 0.42, 0, 0, 7); g.fill(); g.lineWidth = 12; g.strokeStyle = "#231c40"; g.stroke(); g.fillStyle = "#231c40"; g.beginPath(); g.arc(w * (x + 0.05), h * 0.58, h * 0.17, 0, 7); g.fill(); } });
  at("leak", (w, h) => { for (let i = 0; i < 16; i++) { const x = w * (0.08 + rnd() * 0.84), l = h * (0.3 + rnd() * 0.68), f = g.createLinearGradient(0, 0, 0, l); f.addColorStop(0, "rgba(255,255,255,.75)"); f.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = f; g.fillRect(x, 0, 5 + rnd() * 24, l); } });
  at("moss", (w, h) => { for (let i = 0; i < 260; i++) { const y = rnd() ** 2.2; g.fillStyle = `rgba(255,255,255,${0.15 + rnd() * 0.5 * (1 - y)})`; g.beginPath(); g.arc(rnd() * w, h * (1 - y), 4 + rnd() * 20 * (1 - y), 0, 7); g.fill(); } });
  at("crack", (w, h) => { g.strokeStyle = "rgba(255,255,255,.8)"; for (let k = 0; k < 4; k++) { let x = w * 0.5, y = h * 0.5, a = k * 1.6 + rnd(); for (let i = 0; i < 12; i++) { g.lineWidth = 7 * (1 - i / 13); g.beginPath(); g.moveTo(x, y); a += (rnd() - 0.5) * 1.3; x += Math.cos(a) * w * 0.045; y += Math.sin(a) * h * 0.045; g.lineTo(x, y); g.stroke(); } } });
  at("manhole", (w, h) => { g.translate(w / 2, h / 2); g.fillStyle = "#9aa0ae"; g.beginPath(); g.arc(0, 0, w * 0.46, 0, 7); g.fill(); g.strokeStyle = "#5c6274"; g.lineWidth = 12; g.beginPath(); g.arc(0, 0, w * 0.38, 0, 7); g.stroke(); g.lineWidth = 8; for (let i = -3; i <= 3; i++) for (const s of [0, 1]) { g.save(); g.rotate(s * 1.571); g.beginPath(); g.moveTo(i * w * 0.09, -w * 0.28); g.lineTo(i * w * 0.09, w * 0.28); g.stroke(); g.restore(); } });
  at("ring", (w, h) => { g.strokeStyle = "rgba(255,255,255,.7)"; g.lineWidth = 14; g.beginPath(); g.arc(w / 2, h / 2, w * 0.4, 0.4, 6); g.stroke(); });
  at("sun", (w, h) => { g.fillStyle = "#fff"; g.beginPath(); g.arc(w / 2, h / 2, w * 0.2, 0, 7); g.fill(); g.strokeStyle = "#fff"; g.lineWidth = 14; for (let i = 0; i < 9; i++) { const a = (i / 9) * 6.283; g.beginPath(); g.moveTo(w / 2 + Math.cos(a) * w * 0.28, h / 2 + Math.sin(a) * w * 0.28); g.lineTo(w / 2 + Math.cos(a) * w * 0.42, h / 2 + Math.sin(a) * w * 0.42); g.stroke(); } });
  return c;
}

let made: { flat: Solid; glow: THREE.MeshBasicMaterial } | null = null;
/** Writing on walls: `flat` takes light and paint, `glow` gives light. */
export function signs(): { flat: Solid; glow: THREE.MeshBasicMaterial } {
  if (made) return made;
  const map = new THREE.CanvasTexture(draw()); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8; simplePicture(map);
  const o = { map, transparent: true, vertexColors: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 };
  const flat = solid({ ...o, roughness: 0.75 });
  if (!software) paintable(flat);
  return (made = { flat, glow: new THREE.MeshBasicMaterial({ ...o, toneMapped: false }) });
}
