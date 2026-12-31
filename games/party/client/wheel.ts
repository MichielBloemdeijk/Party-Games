import { el } from "../../../core/client/dom.ts";
import { sign } from "../../../core/client/game-signs.ts";
import { wheel } from "./sounds.ts";
import { gameIcon, gameName } from "../../../core/client/long.ts";
import type { Seen } from "../schema.ts";

const paints = ["#388afa", "#fc5263", "#20c597", "#ffb12e", "#a95cf5", "#ff7ac0", "#33c7e8", "#9bd13c"];
/** With every game to choose from, the wheel only has room for those that got a vote, or for a few when nobody voted. */
const MOST = 8;

/** The server already drew a ticket. Give each game its share of the wheel and land on that ticket's game. */
export function drawWheel(s: Seen, holder: HTMLElement): (progress: number) => void {
  const tickets = Object.entries(s.votes), few = s.options.length <= 3;
  const shown = s.options.map((game, i) => ({ game, i })).filter(({ i }) => few || (tickets.length ? tickets.some(([, n]) => n === i) : (i - s.won + s.options.length) % s.options.length < MOST));
  const total = tickets.length || shown.length, won = shown.findIndex(({ i }) => i === s.won);
  const disc = el("div", { className: "disc" }), key = el("div", { className: "wheel-key" });
  const colors: string[] = [], edges: number[] = [];
  let at = 0, target = 0;
  for (const [k, { game, i }] of shown.entries()) {
    const paint = paints[k % paints.length];
    const voters = tickets.filter(([, n]) => n === i).map(([id]) => s.guests[id].name);
    const arc = (tickets.length ? voters.length : 1) / total;
    const middle = at + arc / 2;
    if (i === s.won) target = middle;
    if (arc) {
      colors.push(`${paint} ${at}turn ${at + arc}turn`);
      const symbol = gameIcon(game);
      symbol.style.rotate = `${middle}turn`;
      disc.append(symbol);
    }
    at += arc;
    edges.push(at);
    const label = el("b", {}, gameName(game));
    if (voters.length) label.append(el("small", {}, voters.join(", ")));
    const row = el("div", { className: "wheel-row" }, gameIcon(game), label, el("strong", {}, tickets.length ? String(voters.length) : `1/${total}`));
    row.style.setProperty("--paint", paint);
    key.append(row);
  }
  disc.style.background = `conic-gradient(${colors.join(",")})`;
  const rim = el("div", { className: "rim" }, disc, sign("star"), el("i", { className: "pin" }));
  key.classList.toggle("long", shown.length > 5);
  holder.replaceChildren(rim, key);
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let previous = -1;
  return (progress) => {
    if (still) progress = 1;
    const turn = (5 - target) * (1 - (1 - progress) ** 2.6);
    disc.style.rotate = `${turn}turn`;
    const now = progress === 1 ? won : edges.findIndex((edge) => edge > (1 - turn % 1) % 1);
    if (now !== previous) {
      if (progress < 1) wheel("pin", progress);
      key.children[previous]?.classList.remove("lit");
      key.children[now]?.classList.add("lit");
      previous = now;
    }
    if (progress === 1) rim.classList.add("landed");
  };
}
