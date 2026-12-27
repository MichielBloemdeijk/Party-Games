import type { IncomingMessage } from "node:http";
import { networkInterfaces } from "node:os";

const own = () => Object.entries(networkInterfaces()).flatMap(([name, list]) => (list ?? []).map((a) => ({ name, ...a })));

/** The address friends on the same network should open. */
export function lanAddress(): string | null {
  const score = (ip: string) => (ip.startsWith("192.168.") ? 3 : ip.startsWith("10.") ? 2 : /^172\.(1[6-9]|2\d|3[01])\./.test(ip) ? 1 : 0);
  const found = own()
    .filter((a) => a.family === "IPv4" && !a.internal && !/vethernet|virtual|vmware|wsl|docker|tailscale|zerotier|vpn/i.test(a.name))
    .map((a) => a.address)
    .filter((ip) => score(ip) > 0)
    .sort((a, b) => score(b) - score(a));
  return found[0] ?? null;
}

/** Is this connection coming from the PC that runs the server? */
export function isThisPc(ip: unknown): boolean {
  const plain = String(ip).replace(/^::ffff:/, "");
  return /^(::1$|127\.)/.test(plain) || own().some((a) => a.address === plain);
}

/** Does this come from our own pages? Browsers say which website a request is from. Other programs, such as scripts/restart.mjs, say nothing. */
export function isOwnPage(req: IncomingMessage): boolean {
  const { origin, host } = req.headers;
  if (!origin) return true;
  return URL.canParse(origin) && new URL(origin).host === host;
}

export const publicUrl = (port: number) => `http://${lanAddress() ?? "localhost"}${port === 80 ? "" : `:${port}`}`;
