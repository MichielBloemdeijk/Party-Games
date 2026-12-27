import type { IncomingMessage } from "node:http";
import { networkInterfaces } from "node:os";

const own = () => Object.entries(networkInterfaces()).flatMap(([name, list]) => (list ?? []).map((a) => ({ name, ...a })));

/**
 * For when friends come in from the internet through a tunnel: TUNNEL is the address they open, or 1 when you don't know it yet.
 * A tunnel makes everybody look like the PC that runs the server, so then nobody counts as that.
 */
export const tunnel = process.env.TUNNEL === "0" ? "" : process.env.TUNNEL ?? "";

/** The address friends on the same network should open. */
export function lanAddress(): string | null {
  const score = (ip: string) => (ip.startsWith("192.168.") ? 3 : ip.startsWith("10.") ? 2 : /^172\.(1[6-9]|2\d|3[01])\./.test(ip) ? 1 : 0);
  // A bridge on a Mac usually belongs to virtual machines. It only counts when there is nothing else, such as when the Mac shares its own connection.
  const bridge = (name: string) => Number(/^bridge\d/.test(name));
  const found = own()
    .filter((a) => a.family === "IPv4" && !a.internal && !/vethernet|virtual|vmware|wsl|docker|tailscale|zerotier|vpn/i.test(a.name))
    .filter((a) => score(a.address) > 0)
    .sort((a, b) => bridge(a.name) - bridge(b.name) || score(b.address) - score(a.address));
  return found[0]?.address ?? null;
}

/** Is this connection coming from the PC that runs the server? */
export function isThisPc(ip: unknown): boolean {
  if (tunnel) return false;
  const plain = String(ip).replace(/^::ffff:/, "");
  return /^(::1$|127\.)/.test(plain) || own().some((a) => a.address === plain);
}

/** Does this come from our own pages? Browsers say which website a request is from. Other programs, such as scripts/restart.mjs, say nothing. */
export function isOwnPage(req: IncomingMessage): boolean {
  const { origin, host } = req.headers;
  if (!origin) return true;
  // Some tunnels change the host on the way.
  return URL.canParse(origin) && (new URL(origin).host === host || new URL(origin).origin === publicUrl(0));
}

/** What to send to friends. Empty behind a tunnel with an unknown address. */
export const publicUrl = (port: number) => tunnel ? (URL.canParse(tunnel) ? new URL(tunnel).origin : "") : `http://${lanAddress() ?? "localhost"}${port === 80 ? "" : `:${port}`}`;
