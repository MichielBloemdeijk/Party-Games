import type { PieceDef, Solid } from "./pieces.ts";

// More plain shapes, mostly to give a ship a face. client/shapes.ts draws them.
const wide = (xs: number[], r: number, h: number, low?: number): Solid[] => xs.map((x): Solid => (low === undefined ? [x, 0, r, h] : [x, 0, r, h, low]));
export const SHAPES = {
  dome: { name: "Dome", shape: true, mass: 10, solids: [[0, 0, 0.52, 0.5]] },
  arch: { name: "Arch", shape: true, mass: 12, solids: [...wide([-0.7, 0.7], 0.14, 1.3), ...wide([-0.4, 0, 0.4], 0.16, 1.75, 1.4)] },
  steps: { name: "Steps", shape: true, mass: 14, solids: [[-0.3, 0.42, 0.2, 0.2], [0.3, 0.42, 0.2, 0.2], [-0.3, 0, 0.2, 0.4], [0.3, 0, 0.2, 0.4], [-0.3, -0.42, 0.2, 0.6], [0.3, -0.42, 0.2, 0.6]] },
  bend: { name: "Bent tube", shape: true, mass: 6, solids: [[0, 0, 0.2, 0.6], [0, 0.35, 0.2, 0.75, 0.35]] },
  spring: { name: "Spring", shape: true, mass: 5, solids: [[0, 0, 0.26, 0.9]] },
  gear: { name: "Gear", shape: true, mass: 9, solids: [[0, 0, 0.55, 0.16]] },
  star: { name: "Star", shape: true, mass: 5, solids: [[0, 0, 0.45, 0.14]] },
  heart: { name: "Heart", shape: true, mass: 5, solids: [[0, 0, 0.45, 0.16]] },
  railing: { name: "Little fence", shape: true, mass: 6, solids: wide([-0.6, -0.3, 0, 0.3, 0.6], 0.1, 0.8) },
  ladder: { name: "Ladder", shape: true, mass: 5, solids: wide([-0.2, 0.2], 0.08, 1.9) },
  sail: { name: "Sail", shape: true, mass: 6, solids: [[0, 0, 0.08, 2.1]] },
  screw: { name: "Propeller", shape: true, mass: 7, solids: [[0, 0, 0.16, 0.5]] },
  chimney: { name: "Chimney", shape: true, mass: 12, solids: [[0, 0, 0.27, 1]] },
  snout: { name: "Big nose", shape: true, mass: 6, solids: [[0, 0, 0.32, 0.5]] },
  mouth: { name: "Mouth", shape: true, mass: 8, solids: wide([-0.4, 0, 0.4], 0.26, 0.3) },
  ear: { name: "Ear", shape: true, mass: 4, solids: [[0, 0, 0.24, 0.75]] },
  hand: { name: "Waving hand", shape: true, mass: 5, solids: [[0, 0, 0.16, 1.1]] },
  legs: { name: "Chicken legs", shape: true, mass: 6, solids: wide([-0.28, 0.28], 0.14, 0.95) },
  tail: { name: "Curly tail", shape: true, mass: 3, solids: [[0, 0, 0.18, 0.5]] },
} satisfies Record<string, PieceDef>;
