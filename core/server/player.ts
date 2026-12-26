import { createHash } from "node:crypto";

/**
 * People have a secret code, which only their own device knows. Everybody else sees the id that is made from it.
 * That way nobody can play as somebody else by looking at the synced state.
 */
export const playerId = (code: string): string => `p-${createHash("sha256").update(code.trim().toUpperCase()).digest("hex").slice(0, 16)}`;
/** False for bots, and for people without a code. */
export const isPlayerId = (id: string): boolean => /^p-[0-9a-f]{16}$/.test(id);
