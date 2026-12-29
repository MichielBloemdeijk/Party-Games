import * as THREE from "three";

// One picture with everything that is printed or painted on boards: sponsors that do not exist, signs, arrows and numbers.

/** Left, bottom, right, top in the picture. */
export type Cell = readonly [number, number, number, number];
export type Draw = (g: CanvasRenderingContext2D) => void;
const W = 512, H = 128, COLS = 4, FONT = '"Party", "Arial Black", "Roboto Black", "Avenir Next Heavy", sans-serif';

export function words(g: CanvasRenderingContext2D, text: string, color: string, o: { x?: number; y?: number; size?: number; wide?: number; edge?: string; lean?: number } = {}): void {
  const size = o.size ?? 84, wide = o.wide ?? W - 56;
  g.save(); g.translate(o.x ?? W / 2, o.y ?? H / 2 + 4); if (o.lean) g.transform(1, 0, -o.lean, 1, 0, 0);
  g.font = `900 ${size}px ${FONT}`; g.textAlign = "center"; g.textBaseline = "middle"; const k = Math.min(1, wide / Math.max(1, g.measureText(text).width)); g.scale(k, 1);
  if (o.edge) { g.lineJoin = "round"; g.lineWidth = 16; g.strokeStyle = o.edge; g.strokeText(text, 0, 0); }
  g.fillStyle = color; g.fillText(text, 0, 0); g.restore();
}
export const fill = (g: CanvasRenderingContext2D, c: string) => { g.fillStyle = c; g.fillRect(0, 0, W, H); };
export const dot = (g: CanvasRenderingContext2D, x: number, y: number, r: number, c: string) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
export const poly = (g: CanvasRenderingContext2D, c: string, ...p: number[]) => { g.fillStyle = c; g.beginPath(); for (let i = 0; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.fill(); };
export const plain = (text: string, back: string, ink: string, more?: Draw, o: Parameters<typeof words>[3] = {}): Draw => (g) => { fill(g, back); more?.(g); words(g, text, ink, o); };

/** Nobody who really exists. Some of them are our own games. */
const SPONSORS: Record<string, Draw> = {
  whoosh: plain("WHOOSH", "#ff2d6f", "#ffffff", (g) => { for (let i = 0; i < 4; i++) poly(g, "#ffd23d", 0, 14 + i * 30, 70 - i * 12, 14 + i * 30, 58 - i * 12, 26 + i * 30, 0, 26 + i * 30); }, { lean: 0.18, x: 280, wide: 400, size: 96 }),
  volt: plain("VOLTINI", "#101a4a", "#5cf0ff", (g) => poly(g, "#ffe14a", 74, 8, 34, 74, 62, 74, 46, 120, 98, 52, 68, 52), { x: 300, wide: 370, lean: 0.12 }),
  juice: plain("JOLT JUICE", "#ff9a1f", "#fff7e0", (g) => { dot(g, 66, 66, 44, "#fff1c4"); dot(g, 66, 66, 36, "#ff7a1f"); for (let i = 0; i < 8; i++) { const a = i * 0.785; poly(g, "#fff1c4", 66, 66, 66 + Math.cos(a) * 36, 66 + Math.sin(a) * 36, 66 + Math.cos(a + 0.12) * 36, 66 + Math.sin(a + 0.12) * 36); } }, { x: 304, wide: 370, edge: "#b94700" }),
  wobble: plain("WOBBLE TYRES", "#ffd23d", "#1b1240", (g) => { dot(g, 62, 64, 48, "#1b1240"); dot(g, 62, 64, 24, "#ffd23d"); }, { x: 306, wide: 370 }),
  nope: plain("NOPE INSURANCE", "#f4f6ff", "#e02a4a", undefined, {}),
  snore: plain("SNORE BEDS", "#2b2a78", "#d8d4ff", (g) => { words(g, "z", "#8f8aff", { x: 34, y: 86, size: 44 }); words(g, "Z", "#b9b5ff", { x: 68, y: 52, size: 64 }); }, { x: 300, wide: 370 }),
  splat: plain("SPLAT PAINT", "#12b886", "#ffffff", (g) => { for (const [x, y, r] of [[60, 70, 38], [98, 40, 16], [26, 36, 13], [104, 98, 12], [20, 108, 9]]) dot(g, x, y, r, "#ff5fd0"); }, { x: 304, wide: 370 }),
  crumble: plain("CRUMBLE COOKIES", "#6b3d1e", "#ffdf9e", (g) => { dot(g, 60, 64, 44, "#d99a4e"); for (const [x, y] of [[44, 50], [76, 48], [62, 78], [40, 84], [84, 78]]) dot(g, x, y, 7, "#4a2510"); }, { x: 304, wide: 370 }),
  heist: plain("HEIST BANK", "#0c5c4a", "#ffe08a", undefined, { edge: "#063a2f" }),
  flare: plain("FLARE", "#1a0f45", "#ff8a3d", (g) => { poly(g, "#ffd23d", 0, 128, 120, 0, 150, 0, 40, 128); }, { lean: 0.2, size: 96 }),
  socks: plain("LEFT SOCK CO.", "#45c8ff", "#0c2350", undefined, {}),
  soup: plain("GRANNY'S SOUP", "#d8323f", "#fff3d8", undefined, { edge: "#8f1626" }),
  moo: plain("MOO", "#ffffff", "#17131f", (g) => { for (const [x, y, r] of [[60, 30, 34], [100, 96, 28], [430, 40, 38], [470, 110, 30], [360, 120, 22]]) dot(g, x, y, r, "#17131f"); }, { edge: "#ffffff", size: 104 }),
  bzzt: plain("BZZT!", "#17131f", "#ffe14a", (g) => { for (let i = 0; i < 9; i++) poly(g, "#ffe14a", i * 64 - 20, 0, i * 64 + 4, 0, i * 64 - 10, 14, i * 64 - 34, 14); for (let i = 0; i < 9; i++) poly(g, "#ffe14a", i * 64 - 20, 114, i * 64 + 4, 114, i * 64 - 10, 128, i * 64 - 34, 128); }, { size: 92 }),
};
const SIGNS: Record<string, Draw> = {
  // Arrows for a corner, which point to the right.
  turn: (g) => { fill(g, "#f7f8ff"); for (let i = 0; i < 4; i++) { const x = i * 128 + 14; poly(g, "#ff2440", x, 0, x + 46, 0, x + 98, 64, x + 46, 128, x, 128, x + 52, 64); } },
  turnneon: (g) => { fill(g, "#0b0d26"); for (let i = 0; i < 4; i++) { const x = i * 128 + 18; poly(g, "#ffd23d", x, 6, x + 38, 6, x + 90, 64, x + 38, 122, x, 122, x + 52, 64); } },
  start: plain("WHOOSH GRAND PRIX", "#11142f", "#ffffff", undefined, { size: 74 }),
  finish: (g) => { for (let x = 0; x < 16; x++) for (let y = 0; y < 4; y++) { g.fillStyle = (x + y) % 2 ? "#14162c" : "#f7f8ff"; g.fillRect(x * 32, y * 32, 32, 32); } },
  surge: plain("SURGE", "#b012b8", "#ffffff", (g) => { for (const x of [18, 58, 404, 444]) poly(g, "#ff8af5", x, 22, x + 20, 22, x + 48, 64, x + 20, 106, x, 106, x + 28, 64); }, { lean: 0.12, wide: 290, size: 88 }),
  wing: plain("WING ZONE", "#0d8f4f", "#eafff2", (g) => { poly(g, "#6dffb0", 14, 96, 92, 30, 98, 46, 30, 106); }, { x: 296, wide: 360 }),
  market: plain("FISH MARKET", "#0b2a55", "#7df3ff", undefined, { edge: "#0f4a8a" }),
  mine: plain("OLD MINE", "#4a2a16", "#ffcf7a", undefined, { edge: "#24120a" }),
  plank: plain("THE PLANK", "#5b1f8f", "#ffe14a", undefined, { edge: "#2b0c4a" }),
  noodles: plain("NOODLES", "#c21f3a", "#ffe9b0"), hotel: plain("HOTEL", "#1b2a6b", "#ffd98a"), arcade: plain("ARCADE", "#5a1fae", "#6dffea", undefined, { lean: 0.1 }), fish: plain("FRESH FISH", "#0e6f8f", "#ffffff"),
  tower: plain("HELTER SKELTER", "#ffcf3d", "#c2185b", undefined, { edge: "#fff6d0", size: 70 }), prizes: plain("PRIZES!", "#ff4fa0", "#fff6b0", undefined, { edge: "#8c1458" }), candy: plain("CANDY FLOSS", "#ff9ad5", "#7a1f6b"), ducks: plain("HOOK A DUCK", "#ffd23d", "#1668a8"),
  diner: plain("LAST DINER", "#12304a", "#ff6b8b", undefined, { lean: 0.08 }), charge: plain("CHARGE HERE", "#0f3d2e", "#8dffb8"), river: plain("DRY CREEK", "#7a3b1e", "#ffe6b8"), ferry: plain("NIGHT FERRY", "#f4f6ff", "#1d3f8f"),
  bridge: plain("BRIDGE IS OPEN!", "#ffd23d", "#15182f", (g) => { for (let i = 0; i < 12; i++) for (const y of [0, 110]) poly(g, "#15182f", i * 48 - 10, y, i * 48 + 14, y, i * 48 + 2, y + 18, i * 48 - 22, y + 18); }, { size: 62 }),
  // For Dave, who is late on every track of the One Day Cup.
  dave: plain("LAST CALL FOR DAVE", "#15182f", "#ffd23d", undefined, { size: 66 }), bus: plain("BUS STOP: BACK IN MAY", "#1f6fb8", "#ffffff", undefined, { size: 62 }),
  // The side of a container: ribs of light and dark, in the colour of whoever paints it.
  ribs: (g) => { for (let i = 0; i < 16; i++) { const x = i * 32; g.fillStyle = "#ffffff"; g.fillRect(x, 0, 12, H); g.fillStyle = "#8f8f9a"; g.fillRect(x + 12, 0, 5, H); g.fillStyle = "#c4c4cc"; g.fillRect(x + 17, 0, 10, H); g.fillStyle = "#e4e4ea"; g.fillRect(x + 27, 0, 5, H); } g.fillStyle = "#70707c"; g.fillRect(0, 0, W, 7); g.fillRect(0, H - 9, W, 9); },
};
// The boards of one place are only in the picture while somebody drives there, or the picture would be too large for a phone with this many places.
// There is room for two places: the one on the screen, and the next one, which is built while the points are shown.
/** The most boards of its own that a place can have. */
export const OWN = 16;
const ZONES: { mine: Record<string, Draw> | null; used: number }[] = [{ mine: null, used: 0 }, { mine: null, used: 0 }]; let uses = 0;
/** The boards that all places have, with the row of small ones, and then the room for places. */
const rowsOf = () => Math.ceil((Object.keys(SPONSORS).length + Object.keys(SIGNS).length + 1) / COLS);
/** How large the picture is, in pixels. Phones take no more than 4096. */
export const sizeOf = (): [number, number] => [W * COLS, H * (rowsOf() + (ZONES.length * OWN) / COLS)];
/** The boards of one place, drawn in its own file: `const S = signs({ lift: plain("SKI LIFT", "#fff", "#e02a4a") })`, and then `S().lift` is where it is. Call `S` only while the place is built. */
export function signs<K extends string>(mine: Record<K, Draw>): () => Record<K, Cell> {
  const names = Object.keys(mine) as K[]; if (names.length > OWN) throw new Error(`A place has room for ${OWN} boards, and not for ${names.length}`);
  return () => {
    const { place } = paper(); let n = ZONES.findIndex((z) => z.mine === mine);
    // The one that was used longest ago is not on the screen any more.
    if (n < 0) { n = ZONES[0].used <= ZONES[1].used ? 0 : 1; ZONES[n].mine = mine; place(n); }
    ZONES[n].used = ++uses; const first = rowsOf() * COLS + n * OWN; return Object.fromEntries(names.map((k, i) => [k, cellAt(first + i)])) as Record<K, Cell>;
  };
}
/** Two or four small ones next to each other: how far it still is to the corner. */
const SMALL: [string, Draw][] = [["150", (g) => number(g, "150")], ["100", (g) => number(g, "100")], ["50", (g) => number(g, "50")], ["blank", (g) => { g.fillStyle = "#fff"; g.fillRect(-20, -20, 200, 200); }]];
function number(g: CanvasRenderingContext2D, text: string): void { g.fillStyle = "#f7f8ff"; g.fillRect(0, 0, 128, 128); g.fillStyle = "#15182f"; g.fillRect(0, 0, 128, 14); g.fillRect(0, 114, 128, 14); words(g, text, "#15182f", { x: 64, y: 66, wide: 112, size: 66 }); }

const INSET = 0.008;
/** Where board number `i` is in the picture. */
function cellAt(i: number): Cell { const c = i % COLS, r = Math.floor(i / COLS), rows = sizeOf()[1] / H, Y = (n: number) => 1 - n / rows; return [(c + INSET) / COLS, Y(r + 1 - INSET * 3), (c + 1 - INSET) / COLS, Y(r + INSET * 3)]; }
export interface Paper { texture: THREE.CanvasTexture; cells: Record<string, Cell>; /** A white spot, for everything without a picture. */ blank: Cell; sponsors: Cell[]; /** Draws the boards of the place that has this room now. */ place(zone: number): void }
let made: Paper | null = null;
export function paper(): Paper {
  if (made) return made;
  const canvas = document.createElement("canvas"), all = [...Object.entries(SPONSORS), ...Object.entries(SIGNS)], cells: Record<string, Cell> = {}; [canvas.width, canvas.height] = sizeOf(); const ROWS = canvas.height / H;
  const g = canvas.getContext("2d")!, last = all.length, Y = (r: number) => 1 - r / ROWS;
  const put = (i: number, d: Draw) => { g.save(); g.setTransform(1, 0, 0, 1, (i % COLS) * W, Math.floor(i / COLS) * H); g.beginPath(); g.rect(0, 0, W, H); g.clip(); d(g); g.restore(); };
  const zone = (n: number) => { const mine = Object.values(ZONES[n].mine ?? {}), first = rowsOf() * COLS + n * OWN; for (let i = 0; i < OWN; i++) put(first + i, mine[i] ?? ((q) => fill(q, "#fff"))); };
  const draw = () => {
    g.setTransform(1, 0, 0, 1, 0, 0); fill(g, "#fff");
    all.forEach(([, d], i) => put(i, d)); ZONES.forEach((_, n) => zone(n));
    SMALL.forEach(([, d], i) => { g.save(); g.setTransform(1, 0, 0, 1, (last % COLS) * W + i * 128, Math.floor(last / COLS) * H); g.beginPath(); g.rect(0, 0, 128, 128); g.clip(); d(g); g.restore(); });
  };
  all.forEach(([k], i) => { cells[k] = cellAt(i); });
  SMALL.forEach(([k], i) => { const c = (last % COLS) + i / 4, r = Math.floor(last / COLS); cells[k] = [(c + 0.012) / COLS, Y(r + 0.96), (c + 0.238) / COLS, Y(r + 0.04)]; });
  draw();
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = 8; texture.generateMipmaps = true; texture.minFilter = THREE.LinearMipmapLinearFilter;
  void document.fonts?.load('90px "Party"').then((f) => { if (f.length) { draw(); texture.needsUpdate = true; } }, () => {});
  const b = cells.blank, mid: Cell = [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2, (b[0] + b[2]) / 2, (b[1] + b[3]) / 2];
  return (made = { texture, cells, blank: mid, sponsors: Object.keys(SPONSORS).map((k) => cells[k]), place: (n) => { zone(n); texture.needsUpdate = true; } });
}
