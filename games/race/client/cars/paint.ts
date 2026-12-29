import * as THREE from "three";
import { CELLS } from "./build.ts";

// The one texture of all cars: white, numbers, the names of the cars, and made-up sponsors. Dark on white, so that the colour of the car comes through.

/** Which number a car has. It goes with the colour, so nobody has the same one. */
export const NUMBERS = [7, 23, 88, 12, 64, 5, 31, 9, 77, 42, 19, 56];
/** The first picture of every number, name and sponsor. Names and sponsors are two wide. */
export const NUMBER = 1, NAME: Record<string, number> = { comet: 16, badger: 18, wasp: 20, otter: 22 }, SPONSOR = 24;
const NAMES = ["COMET", "BADGER", "WASP", "OTTER"], SPONSORS = ["ZAPPO", "OOMPH", "BONK!", "HUM"];
const INK = "#14182e";

let made: THREE.CanvasTexture | null = null;
export function paint(): THREE.Texture {
  if (made) return made;
  const S = 128, c = document.createElement("canvas"); c.width = CELLS[0] * S; c.height = CELLS[1] * S;
  const g = c.getContext("2d")!, t = (made = new THREE.CanvasTexture(c)); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  const draw = () => {
    g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); g.fillStyle = INK; g.textAlign = "center"; g.textBaseline = "middle";
    const word = (text: string, cell: number, wide: number, size: number, lean = -0.16) => { g.save(); g.translate(((cell % CELLS[0]) + wide / 2) * S, (Math.floor(cell / CELLS[0]) + 0.53) * S); g.transform(1, 0, lean, 1, 0, 0); g.font = `400 ${size}px Party, Impact, sans-serif`; const most = wide * S * 0.86, w = g.measureText(text).width; if (w > most) g.scale(most / w, 1); g.fillText(text, 0, 0); g.restore(); };
    NUMBERS.forEach((n, i) => word(String(n), NUMBER + i, 1, 104, -0.08)); NAMES.forEach((n, i) => word(n, 16 + i * 2, 2, 92)); SPONSORS.forEach((n, i) => word(n, SPONSOR + i * 2, 2, 92));
    t.needsUpdate = true;
  };
  draw(); void document.fonts?.load('400 90px "Party"').then(draw, () => {});
  return t;
}
