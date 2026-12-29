import { createHash, createHmac, timingSafeEqual } from "node:crypto";

/**
 * Every device has a secret code. Everybody else sees the id that is made from it.
 * That way nobody can play as somebody else by looking at the synced state.
 * Whoever logs in with a name and PIN gets a pass instead: the id of that player, signed by this server.
 */
export const playerId = (code: string): string => opened(code.trim()) ?? `p-${createHash("sha256").update(code.trim().toUpperCase()).digest("hex").slice(0, 16)}`;
/** False for bots, and for people without a code. */
export const isPlayerId = (id: string): boolean => /^p-[0-9a-f]{16}$/.test(id);

/** The front door keeps the key with the players, and every game gets it from there. Without a key no pass is good. */
const sign = (id: string): string | null => { const key = process.env.LOGIN_KEY; return key ? createHmac("sha256", key).update(id).digest("base64url").slice(0, 20) : null; };
export const passFor = (id: string): string => `${id}.${sign(id) ?? ""}`;
function opened(code: string): string | null {
  const [, id, signed] = /^(p-[0-9a-f]{16})\.([\w-]{20})$/.exec(code) ?? [], right = id ? sign(id) : null;
  return right && timingSafeEqual(Buffer.from(right), Buffer.from(signed)) ? id : null;
}
