export const yard = (r: number) => ({ hx: r * 1.24, hy: r * 0.76 });

/** Pairs of tables take the same size order. Stagger them to leave a winding
 * centre aisle, a short route down the left and a wide way around the right. */
export function layout(r: number) {
  const { hx, hy } = yard(r);
  const taps = [-0.75, -0.25, 0.25, 0.75, 0].map((x) => ({ x: x * hx, y: -hy }));
  const tables = [
    [-0.25, 0.16], [0.38, -0.01],
    [-0.79, 0.02], [0.81, 0.47],
    [-0.59, 0.66], [0.04, 0.76],
  ].map(([x, y], i) => ({ n: i + 1, v: 1 + Math.floor(i / 2), x: x * hx, y: y * hy, r: 0.74 }));
  return { taps, tables };
}
