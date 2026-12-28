import { software } from "../../../core/client/device.ts";
import { COLORS as INKS } from "../../../core/client/character.ts";
import { ART, COLORS, COPY, FACES, MADE, PRINTS } from "../art.ts";
import { DRAW_BOOK } from "./artwork.ts";
import { DRAW_MORE } from "./more.ts";

// Stickers drawn in code. Every sticker gets a white edge, as if it is cut out.
export type C2 = CanvasRenderingContext2D;
export const CELL = 256;
const canvas = (w: number, h = w): [HTMLCanvasElement, C2] => { const c = document.createElement("canvas"); c.width = w; c.height = h; return [c, c.getContext("2d")!]; };
function cut(draw: (c: C2) => void): HTMLCanvasElement {
  const [a, x] = canvas(CELL), [w, y] = canvas(CELL), [o, z] = canvas(CELL);
  x.lineJoin = x.lineCap = "round";
  draw(x);
  y.drawImage(a, 0, 0);
  y.globalCompositeOperation = "source-in";
  y.fillStyle = "#fff";
  y.fillRect(0, 0, CELL, CELL);
  for (let i = 0; i < 20; i++) z.drawImage(w, Math.cos((i / 20) * 6.283) * 9, Math.sin((i / 20) * 6.283) * 9);
  // A thin dark line between the picture and the white, and light from the top left over all of it.
  y.fillStyle = "#2a1f3d"; y.fillRect(0, 0, CELL, CELL);
  z.globalAlpha = 0.5; for (let i = 0; i < 8; i++) z.drawImage(w, Math.cos(i * 0.785) * 2.2, Math.sin(i * 0.785) * 2.2); z.globalAlpha = 1;
  x.globalCompositeOperation = "source-atop"; const l = x.createLinearGradient(40, 10, 200, 246); l.addColorStop(0, "#ffffff3c"); l.addColorStop(0.42, "#ffffff00"); l.addColorStop(1, "#1a0b3c2e"); x.setTransform(1, 0, 0, 1, 0, 0); x.fillStyle = l; x.fillRect(0, 0, CELL, CELL);
  z.drawImage(a, 0, 0);
  return o;
}
export const disc = (c: C2, x: number, y: number, r: number, f: string, ry = r) => {
  c.fillStyle = f;
  c.beginPath();
  c.ellipse(x, y, r, ry, 0, 0, 7);
  c.fill();
};
export const path = (c: C2, d: string, f: string) => {
  c.fillStyle = f;
  c.fill(new Path2D(d));
};
const label = (c: C2, lines: string[], bg: string, ink: string, turn = 0, h = 120) => {
  c.save();
  c.translate(128, 128);
  c.rotate(turn);
  c.fillStyle = bg;
  c.beginPath();
  c.roundRect(-108, -h / 2, 216, h, 18);
  c.fill();
  c.fillStyle = ink;
  c.textAlign = "center";
  c.textBaseline = "middle";
  let s = (h / lines.length) * 0.8;
  const f = () => {
    c.font = `900 ${s}px system-ui, sans-serif`;
  };
  f();
  while (lines.some((l) => c.measureText(l).width > 190)) {
    s *= 0.94;
    f();
  }
  lines.forEach((l, i) => c.fillText(l, 0, (i - (lines.length - 1) / 2) * s * 1.1 + 3));
  c.restore();
};
export const star = (c: C2, x: number, y: number, r: number, f: string, k = 0.45, n = 5) => {
  c.fillStyle = f;
  c.beginPath();
  for (let i = 0; i < n * 2; i++) {
    const a = (i / n) * Math.PI - Math.PI / 2,
      q = i % 2 ? r * k : r;
    c.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q);
  }
  c.closePath();
  c.fill();
};
export const arc = (c: C2, x: number, y: number, r: number, from: number, to: number, f: string, w: number) => { c.strokeStyle = f; c.lineWidth = w; c.beginPath(); c.arc(x, y, r, from, to); c.stroke(); };
export const INK = "#1b1f2e";
export const text = (lines: string[], bg: string, ink = "#fff", turn = 0, h = 140) => (c: C2) => label(c, lines, bg, ink, turn, h);

const DRAW: Record<string, (c: C2) => void> = {
  "Googly eyes": (c) => {
    for (const s of [-1, 1]) {
      disc(c, 128 + s * 56, 128, 54, "#1b1f2e");
      disc(c, 128 + s * 56, 128, 48, "#fff");
      disc(c, 128 + s * 56 + 12, 146, 24, "#1b1f2e");
      disc(c, 128 + s * 56 + 5, 138, 7, "#fff");
    }
  },
  "Moustache": (c) => path(c, "M128 112c-20-26-62-20-72 8-6 18-26 20-38 12 6 40 84 52 110 8 26 44 104 32 110-8-12 8-32 6-38-12-10-28-52-34-72-8z", "#5a3420"),
  "Sheep": (c) => {
    for (const [x, y, r] of [
      [88, 122, 44],
      [132, 104, 48],
      [170, 126, 42],
      [130, 146, 46],
    ])
      disc(c, x, y, r, "#f4efe4");
    for (const x of [96, 156]) {
      c.fillStyle = "#3a3440";
      c.fillRect(x, 176, 14, 34);
    }
    disc(c, 196, 112, 26, "#3a3440", 32);
    disc(c, 204, 104, 7, "#fff");
    disc(c, 206, 105, 3.5, "#1b1f2e");
  },
  "Banana": (c) => {
    path(c, "M58 62c4 90 60 146 146 138 14-2 16-14 4-20-62-18-104-58-122-124-6-16-28-12-28 6z", "#ffd23f");
    path(c, "M56 66l28-10-4-22-20 4zM200 200l18-6 2-16-14-2z", "#6b4a1e");
  },
  "Flames": (c) => {
    path(c, "M20 190c10-60 40-50 40-100 30 20 26 44 40 50 4-40 10-70 46-96-4 44 24 50 26 84 12-10 14-26 14-40 34 30 50 66 50 102z", "#ff6a2b");
    path(c, "M54 190c8-30 24-30 30-52 14 14 16 26 24 28 6-26 16-40 30-54 2 28 18 34 22 56 8-4 10-10 12-18 14 14 20 28 20 40z", "#ffd166");
  },
  "Star": (c) => {
    star(c, 128, 134, 108, "#ffd166");
    star(c, 128, 134, 70, "#ffe39a");
  },
  "Heart": (c) => path(c, "M128 220C-20 120 50 20 128 82c78-62 148 38 0 138z", "#ff5470"),
  "Arrow": (c) => path(c, "M24 96h112V48l96 80-96 80v-48H24z", "#4cc9f0"),
  "Splash": (c) => {
    star(c, 128, 128, 104, "#ff5fa2", 0.72, 9);
    disc(c, 128, 128, 66, "#ff5fa2");
    disc(c, 40, 60, 14, "#ff5fa2");
    disc(c, 214, 208, 18, "#ff5fa2");
    disc(c, 108, 106, 14, "#ff9cc6", 9);
  },
  "Last place": (c) => {
    path(c, "M88 140l-30 100 44-22 16 30 18-90zM168 140l30 100-44-22-16 30-18-90z", "#8a4fd0");
    star(c, 128, 104, 92, "#c77dff", 0.86, 14);
    disc(c, 128, 104, 60, "#fff4d6");
    c.fillStyle = "#1b1f2e";
    c.font = "900 38px system-ui, sans-serif";
    c.textAlign = "center";
    c.fillText("LAST", 128, 118);
  },
  "Oops": (c) => label(c, ["OOPS"], "#ffd166", "#1b1f2e", -0.12, 104),
  "This side up": (c) => label(c, ["THIS", "SIDE UP"], "#ff5470", "#fff", 0.06, 140),
  "Not my fault": (c) => label(c, ["NOT MY", "FAULT"], "#80ed99", "#15301d", -0.05, 140),
  "Plaster": (c) => {
    c.translate(128, 128);
    c.rotate(-0.6);
    c.fillStyle = "#f2bd90";
    c.beginPath();
    c.roundRect(-112, -36, 224, 72, 36);
    c.fill();
    c.fillStyle = "#fbe0c8";
    c.fillRect(-36, -36, 72, 72);
    for (let i = 0; i < 9; i++) disc(c, ((i % 3) - 1) * 20, (Math.floor(i / 3) - 1) * 20, 3.5, "#cf9566");
  },
  Ghost: (c) => {
    path(c, "M52 216V118c0-104 152-104 152 0v98l-25-22-26 22-25-22-25 22-26-22z", "#eef2ff");
    for (const x of [102, 154]) disc(c, x, 112, 13, INK, 19);
    disc(c, 128, 154, 12, INK, 15);
  },
  Mushroom: (c) => {
    path(c, "M94 134h68l10 72c2 20-90 20-88 0z", "#fbe9cf");
    path(c, "M26 142c0-138 204-138 204 0 0 16-204 16-204 0z", "#ff5a4d");
    for (const [x, y, r] of [[84, 92, 19], [138, 70, 22], [186, 114, 16], [54, 126, 11]]) disc(c, x, y, r, "#fff");
    for (const x of [112, 144]) disc(c, x, 172, 6, INK, 9);
  },
  Lightning: (c) => path(c, "M150 14L52 142h56l-22 100 118-140h-62z", "#ffd23f"),
  Crown: (c) => {
    path(c, "M34 192L22 78l58 50 48-86 48 86 58-50-12 114z", "#ffc62e");
    c.fillStyle = "#e09a1a"; c.fillRect(38, 180, 180, 22);
    for (const [x, y, f] of [[22, 74, "#ff5470"], [128, 40, "#4cc9f0"], [234, 74, "#ff5470"]] as const) disc(c, x, y, 13, f);
  },
  "Flying saucer": (c) => {
    path(c, "M92 154h72l40 78H52z", "#d9f99dcc");
    disc(c, 128, 100, 58, "#bfe6ff", 56);
    disc(c, 128, 134, 108, "#8f9bb3", 34);
    disc(c, 128, 128, 108, "#c9d1dd", 27);
    ["#ff5470", "#ffd166", "#80ed99", "#ffd166", "#ff5470"].forEach((f, i) => disc(c, 52 + i * 38, 132 + (2 - Math.abs(i - 2)) * 6, 9, f));
    for (const x of [112, 144]) disc(c, x, 84, 7, "#15301d", 11);
  },
  Fish: (c) => {
    path(c, "M168 128l68-54c-12 40-12 68 0 108z", "#ff7a1a");
    disc(c, 112, 128, 88, "#ff9f43", 60);
    path(c, "M96 72c20-34 56-30 66 8z", "#ff7a1a");
    disc(c, 62, 112, 17, "#fff"); disc(c, 57, 114, 8, INK);
    disc(c, 40, 146, 11, "#e2433f", 7);
  },
  Cactus: (c) => {
    c.fillStyle = "#3fb265";
    c.beginPath(); c.roundRect(98, 26, 60, 156, 30); c.roundRect(38, 74, 34, 74, 17); c.roundRect(48, 114, 70, 32, 16); c.roundRect(184, 50, 34, 74, 17); c.roundRect(138, 92, 70, 32, 16); c.fill();
    path(c, "M76 172h104l-14 64H90z", "#d98a5a");
    disc(c, 128, 26, 15, "#ff5fa2");
    for (const x of [114, 142]) disc(c, x, 84, 6, INK, 9);
  },
  Pizza: (c) => {
    path(c, "M22 60c70-44 142-44 212 0L128 240z", "#ffd166");
    path(c, "M14 62c72-54 156-54 228 0l-13 25c-66-46-136-46-202 0z", "#c9803f");
    for (const [x, y] of [[92, 104], [156, 98], [126, 154]]) disc(c, x, y, 19, "#e2433f");
    for (const [x, y] of [[126, 92], [108, 138], [150, 134]]) disc(c, x, y, 6, "#3fb265");
  },
  Eye: (c) => {
    path(c, "M14 128c60-94 168-94 228 0-60 94-168 94-228 0z", "#fff");
    c.strokeStyle = INK; c.lineWidth = 9; c.stroke(new Path2D("M14 128c60-94 168-94 228 0-60 94-168 94-228 0z"));
    disc(c, 128, 128, 46, "#4cc9f0"); disc(c, 128, 128, 23, INK); disc(c, 143, 112, 10, "#fff");
  },
  Rainbow: (c) => {
    ["#ff5470", "#ff9f43", "#ffd166", "#80ed99", "#4cc9f0", "#9b5de5"].forEach((f, i) => { c.strokeStyle = f; c.lineWidth = 15; c.beginPath(); c.arc(128, 176, 102 - i * 14, Math.PI, 0); c.stroke(); });
    for (const x of [56, 200]) for (const [a, b, r] of [[-20, 0, 22], [4, -10, 27], [24, 4, 20]]) disc(c, x + a, 184 + b, r, "#fff");
  },
  Bomb: (c) => {
    c.strokeStyle = "#a8733f"; c.lineWidth = 10; c.stroke(new Path2D("M164 74c16-36 40-30 46-16"));
    c.save(); c.translate(160, 82); c.rotate(0.7); c.fillStyle = "#3a4260"; c.fillRect(-24, -14, 48, 28); c.restore();
    disc(c, 116, 146, 78, "#2b3145"); disc(c, 88, 114, 18, "#5b678c");
    star(c, 214, 50, 32, "#ffd166", 0.5, 8); star(c, 214, 50, 17, "#ff7a1a", 0.5, 8);
  },
  Flower: (c) => {
    for (let i = 0; i < 7; i++) disc(c, 128 + Math.cos(i * 0.898) * 62, 128 + Math.sin(i * 0.898) * 62, 40, i % 2 ? "#ff8ac2" : "#ff5fa2");
    disc(c, 128, 128, 42, "#ffd166");
    for (const x of [114, 142]) disc(c, x, 120, 6, INK, 9);
    c.strokeStyle = INK; c.lineWidth = 6; c.beginPath(); c.arc(128, 130, 18, 0.4, 2.7); c.stroke();
  },
  Footprint: (c) => {
    path(c, "M92 116c4-44 84-40 84 14 0 38-22 42-18 76 4 40-56 44-58 4-2-36-12-54-8-94z", "#5a3420");
    [[84, 74, 14], [106, 54, 14], [132, 46, 15], [158, 52, 16], [184, 72, 20]].forEach(([x, y, r]) => disc(c, x, y, r, "#5a3420", r * 1.25));
  },
  Snail: (c) => {
    path(c, "M22 208c0-22 34-16 54-24 14-8 12-70 34-74 20-2 22 22 22 40 30 16 90 20 104 58z", "#ffcf9a");
    disc(c, 160, 134, 66, "#c77dff");
    c.strokeStyle = "#7b3fc0"; c.lineWidth = 11; c.beginPath();
    for (let i = 0; i < 60; i++) { const a = i * 0.24, r = 52 - i * 0.82; c.lineTo(160 + Math.cos(a) * r, 134 + Math.sin(a) * r); }
    c.stroke();
    c.strokeStyle = "#ffcf9a"; c.lineWidth = 8; c.stroke(new Path2D("M100 118L80 74M112 114l10-46"));
    disc(c, 80, 70, 11, "#fff"); disc(c, 122, 66, 11, "#fff"); disc(c, 78, 70, 5, INK); disc(c, 120, 66, 5, INK);
  },
  Cheese: (c) => {
    path(c, "M20 130L190 52c30 8 46 40 46 78z", "#ffe08a");
    path(c, "M20 130h216v72H20z", "#ffd23f");
    for (const [x, y, r] of [[70, 168, 16], [134, 178, 12], [184, 154, 19], [168, 104, 10]]) disc(c, x, y, r, "#e0a92a");
  },
  "Do not lick": text(["DO NOT", "LICK"], "#c5303b", "#fff", -0.05),
  "It was like this": text(["IT WAS", "LIKE THIS"], "#fff4d6", INK, 0.06),
  "No refunds": text(["NO", "REFUNDS"], "#2b3145", "#ffd166", -0.04),
  "Beware of the sheep": text(["BEWARE", "OF THE", "SHEEP"], "#ffd23f", INK, 0, 170),
  "Exit, maybe": text(["EXIT", "(maybe)"], "#2f9e57", "#fff", 0.03),
  "Out of order": text(["OUT OF", "ORDER"], "#ff9f43", INK, -0.08),
  "Very important": text(["VERY", "IMPORTANT"], "#4361ee", "#fff", 0.05),
  "Made of planks": text(["MADE OF", "PLANKS"], "#a8733f", "#fff4d6", -0.03),
  "Wet paint": text(["WET", "PAINT"], "#fff", "#e2433f", 0.09),
  "Please knock": text(["PLEASE", "KNOCK"], "#4cc9f0", INK, -0.05),
  "Best seat": text(["BEST", "SEAT"], "#f15bb5", "#fff", 0.07),
  "Push harder": text(["PUSH", "HARDER"], "#80ed99", "#15301d", -0.06),
  "Lost and found": text(["LOST", "AND", "FOUND"], "#9b5de5", "#fff", 0.04, 170),
};
/** A broken egg on a wall. */
const egg = (c: C2) => { star(c, 128, 128, 104, "#fffaf0", 0.74, 8); disc(c, 128, 128, 78, "#fffaf0"); disc(c, 122, 124, 40, "#ffc02e"); disc(c, 110, 110, 11, "#ffe08a"); };
export const EGG = 0;
/** A photo of a member of the crew. The eyes are never quite right. */
const photo = (color: string, face: number) => (c: C2) => {
  c.save(); c.translate(128, 128); c.rotate(face ? 0.09 : -0.07); c.translate(-128, -128);
  c.fillStyle = "#fffaf0"; c.fillRect(36, 22, 184, 212);
  c.fillStyle = "#6b5b95"; c.fillRect(50, 36, 156, 150);
  c.save(); c.beginPath(); c.rect(50, 36, 156, 150); c.clip();
  disc(c, 128, 214, 62, color, 54); disc(c, 128, 116, 58, color); disc(c, 128, 122, 46, "#141726", 32);
  c.strokeStyle = "#fff"; c.fillStyle = "#fff"; c.lineWidth = 7;
  if (face) { for (const x of [108, 148]) { c.beginPath(); c.moveTo(x - 11, 113); c.lineTo(x + 11, 119); c.stroke(); } c.beginPath(); c.arc(128, 140, 7, 0, 7); c.fill(); }
  else { disc(c, 107, 115, 13, "#fff"); disc(c, 150, 117, 9, "#fff"); disc(c, 111, 118, 5, "#141726"); disc(c, 147, 114, 4, "#141726"); c.beginPath(); c.arc(128, 128, 17, 0.2, 2.9); c.stroke(); }
  c.restore(); c.restore();
};
const behind = (color: string) => (c: C2) => {
  c.fillStyle = "#ffffff"; c.fillRect(34, 26, 188, 204);
  c.globalAlpha = 0.85; disc(c, 93, 124, 45, color, 56); disc(c, 163, 124, 45, color, 56); c.globalAlpha = 0.35; disc(c, 93, 118, 30, "#fff", 40); disc(c, 163, 118, 30, "#fff", 40); c.globalAlpha = 1;
  c.fillStyle = "#2b3145"; c.textAlign = "center"; c.font = "800 24px system-ui, sans-serif"; c.fillText("COPY 1 OF 1", 128, 212);
};
const crew = (art: number) => { const n = art - COPY; return n >= PRINTS ? behind(INKS[n - PRINTS]) : photo(INKS[Math.floor(n / FACES)], n % FACES); };
/** Where a sticker is in the atlas. */
export const cellOf = (art: number): number => (art < COPY ? art : art >= COPY + PRINTS ? ART.length + COLORS * FACES + art - COPY - PRINTS : ART.length + art - COPY);

const made = new Map<number, HTMLCanvasElement>();
/** A picture of one sticker. Number 0 is the broken egg. */
export function picture(art: number): HTMLCanvasElement {
  let c = made.get(art);
  if (!c) made.set(art, (c = cut(art === EGG ? egg : MADE.includes(art) ? crew(art) : DRAW[ART[art]] ?? DRAW_MORE[ART[art]] ?? DRAW_BOOK[ART[art]] ?? text(["?"], "#8f9bb3"))));
  return c;
}
export const COLS = 16, ROWS = Math.ceil((ART.length + MADE.length) / COLS);
/** All stickers in one picture, so that everything that is stuck on a wall is drawn at once. */
export function atlas(): HTMLCanvasElement {
  // A phone gets a smaller one.
  const k = Math.min(4096, matchMedia("(pointer: coarse)").matches || software ? 2560 : 4096) / COLS, [c, g] = canvas(COLS * k, ROWS * k);
  g.imageSmoothingQuality = "high";
  for (const art of [...ART.keys(), ...MADE]) { const i = cellOf(art); g.drawImage(picture(art), (i % COLS) * k, Math.floor(i / COLS) * k, k, k); }
  return c;
}
