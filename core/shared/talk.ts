import type { RoundMessage } from "./round.ts";

/** One game says something to another one, and hears back what it thinks of it: null when that game is not running, or does not listen. What they say is up to them, but it has to be plain JSON. */
export type TalkMessage = { k: "say"; from: string; to: string; id: string; what: unknown } | { k: "heard"; from: string; to: string; id: string; answer: unknown };
/** Everything that travels between the games, which all run in their own process. */
export type GameMessage = RoundMessage | TalkMessage;
export const isMessage = (m: unknown): m is GameMessage => ["ask", "answer", "say", "heard"].includes((m as Partial<GameMessage> | null)?.k ?? "");
