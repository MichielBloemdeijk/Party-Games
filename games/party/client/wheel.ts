import { el } from "../../../core/client/dom.ts";
import { sign } from "../../../core/client/game-signs.ts";
import { wheel } from "./sounds.ts";
import { gameIcon, gameName } from "../../../core/client/long.ts";
import type { Seen } from "../schema.ts";

const paints = ["#388afa", "#fc5263", "#20c597"];

/** The server already drew a ticket. Give each game its share of the wheel and land on that ticket's game. */
export function drawWheel(s: Seen, holder: HTMLElement): (progress: number) => void {
  const tickets = Object.entries(s.votes), total = tickets.length || s.options.length;
  const disc = el("div", { className: "disc" }), key = el("div", { className: "wheel-key" });
  const colors: string[] = [], edges: number[] = [];
  let at = 0, target = 0;
  for (const [i, game] of s.options.entries()) {
    const voters = tickets.filter(([, n]) => n === i).map(([id]) => s.guests[id].name);
    const arc = (tickets.length ? voters.length : 1) / total;
    const middle = at + arc / 2;
    if (i === s.won) target = middle;
    if (arc) {
      colors.push(`${paints[i]} ${at}turn ${at + arc}turn`);
      const symbol = gameIcon(game);
      symbol.style.rotate = `${middle}turn`;
      disc.append(symbol);
    }
    at += arc;
    edges.push(at);
    const label = el("b", {}, gameName(game));
    if (voters.length) label.append(el("small", {}, voters.join(", ")));
    const row = el("div", { className: "wheel-row" }, gameIcon(game), label, el("strong", {}, tickets.length ? String(voters.length) : `1/${total}`));
    row.style.setProperty("--paint", paints[i]);
    key.append(row);
  }
  disc.style.background = `conic-gradient(${colors.join(",")})`;
  const rim = el("div", { className: "rim" }, disc, sign("star"), el("i", { className: "pin" }));
  holder.replaceChildren(rim, key);
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let previous = -1;
  return (progress) => {
    if (still) progress = 1;
    const turn = (5 - target) * (1 - (1 - progress) ** 2.6);
    disc.style.rotate = `${turn}turn`;
    const now = progress === 1 ? s.won : edges.findIndex((edge) => edge > (1 - turn % 1) % 1);
    if (now !== previous) {
      if (progress < 1) wheel("pin", progress);
      key.children[previous]?.classList.remove("lit");
      key.children[now]?.classList.add("lit");
      previous = now;
    }
    if (progress === 1) rim.classList.add("landed");
  };
}
