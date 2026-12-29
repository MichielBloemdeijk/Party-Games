// Whoever has the game on their phone counts as "this PC".
export const tunnel = "";
export const isThisPc = (ip: unknown): boolean => ip === "127.0.0.1";
