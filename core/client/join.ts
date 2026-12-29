import type { Room } from "@colyseus/sdk";

export const STUCK = 15_000;

/** A full room or an expired seat can open up again. Only a missing room ends the trip. */
export const roundGone = (error: unknown): boolean => /\broom\s+(?:"[^"]+"\s+)?not found\b/i.test(String(error));

/** A socket stuck opening never says so. Try again, leaving the old seat if it eventually arrives. */
export async function joinInTime(joining: Promise<Room>): Promise<Room> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<never>((_, no) => {
    timer = setTimeout(() => {
      void joining.then(r => r.leave(), () => {});
      no(new Error("joining took too long"));
    }, STUCK);
  });
  try { return await Promise.race([joining, late]); } finally { clearTimeout(timer); }
}
