import { Admin } from "../../../core/client/admin.ts";
import { speaker, volume } from "../../../core/client/audio.ts";
import { COLORS, skinOf } from "../../../core/client/character.ts";
import { chime } from "../../../core/client/chime.ts";
import { $, el, setText, toast } from "../../../core/client/dom.ts";
import "../../../core/client/game-hud.css";
import { sign } from "../../../core/client/game-signs.ts";
import { sounds } from "../../../core/client/game-sounds.ts";
import { Help } from "../../../core/client/help.ts";
import { lawCard, lawCards } from "../../../core/client/law-cards.ts";
import { chord, tick, whoosh } from "../../../core/client/law-sounds.ts";
import { RoundFrame, gameAbout, gameIcon, gameName, joinToWatch } from "../../../core/client/long.ts";
import { GAMES, roundImage } from "../../../core/client/games.ts";
import { Menu } from "../../../core/client/menu.ts";
import { loadModels } from "../../../core/client/models.ts";
import { closeNight, nightButton } from "../../../core/client/night.ts";
import { face } from "../../../core/client/portraits.ts";
import { openPane } from "../../../core/client/records.ts";
import { Session, giveStake, saved, startSound } from "../../../core/client/session.ts";
import { steer } from "../../../core/client/steer.ts";
import { TEAM_NAMES } from "../../../core/shared/config.ts";
import { LAWS } from "../../../core/shared/laws.ts";
import { store } from "../library.ts";
import type { Fx, Guest, Order, PartyState, Seen, Stage as Part } from "../schema.ts";
import { worth, type Content } from "../spec.ts";
import { chooseRound, roundOf, ticket } from "./round-picker.ts";
import { teamScores, TournamentEditor, watchSetup } from "./tournament.ts";
import { drawWheel } from "./wheel.ts";
import { Prizes } from "./prizes.ts";
import { initTones, wheel } from "./sounds.ts";
import { Stage, type Actor } from "./stage.ts";

const watch = new URLSearchParams(location.search).has("watch");
let planTournament = !watch && window === parent && location.hash === "#tournament";
$("banner").textContent = "Loading…";
startSound(initTones);
await loadModels();
const session = watch ? null : await Session.join<PartyState, Content>("party"), room = session?.room ?? await joinToWatch("party"), me = session?.me ?? "", state = room.state as unknown as PartyState;
const stage = new Stage($("game") as HTMLCanvasElement), send = (o: Order) => room.send("order", o);
const prizes = new Prizes(); $("hud").before(prizes.root);
const round = new RoundFrame(() => { key = ""; });
/** The game loads behind the wheel. It comes into view when it has something to show and the wheel stands still. */
let come: (() => void) | null = null;
round.gate = { come: (now) => { come = now; }, go: (now) => now() };
let content: Content | null = null, seen: Seen | null = null, text = "", key = "", part: Part | "" = "", since = 0, ticked = -1;

const editor = session && new TournamentEditor(state, me, send, (botCount) => session.actions.match({ botCount }), (ready) => session.profile({ ready }));
const help = watch ? null : new Help("party");
help?.set([
  ["The idea", ["Every round earns points for your pillar. <b>The highest score wins.</b>", "Last place gets a bonus with six or more players. The final counts double, including that bonus."]],
  ["Tournament", ["The host sets the number of rounds, and everybody votes before each one. After the vote the host can still change the mode, map or time. Or the host builds a playlist, and everybody can veto one game.", "Play solo or in teams. A team earns the average of its players’ points each round. The team with the most points wins."]],
  ["Every round", ["Pick one of three games. Each vote adds a ticket to the wheel. Bots play but don’t vote. If nobody votes, all games have an equal chance.", "Whoever is last also chooses a law, which changes the next round for everybody."]],
]);
const admin = session && new Admin({ store, behaviour: false, ...session.console, content: () => content! });
const menu = session && new Menu(saved("name"), { ...session.actions, console: () => admin!.toggle() }, { store, game: "party", other: editor!.other, points: "points", teams: () => state.players.get(me)?.inGame ? seen?.tournament?.teams ?? 0 : 0, pickerLabels: { place: "Games" }, called: () => (seen?.tournament ? "Tournament" : undefined), facts: ({ rounds }: { rounds: number }) => (seen?.tournament ? [`Round ${seen.round} of ${seen.rounds}`] : [`~${minutes(rounds)} min`]), help: () => help?.toggle(true), map: collection as (l: never) => SVGSVGElement });

if (editor) {
  $("menu").querySelector(".match")!.append(editor.schedule);
}
if (menu) $("hud").append(el("button", { className: "gh-menu", ariaLabel: "Menu", tip: { name: "Menu", key: "Esc" }, onclick: () => { menu.open = true; } }, sign("menu")));

/** A collection of games as a picture: small tiles are short games, wide ones are long. */
function collection(l: { long: string }): SVGSVGElement {
  const box = document.createElementNS("http://www.w3.org/2000/svg", "svg"), tile = (x: number, y: number, w: number, fill: string) => `<rect x="${x}" y="${y}" width="${w}" height="16" rx="3" fill="${fill}"/>`, C = COLORS;
  box.setAttribute("viewBox", "0 0 100 60");
  const small = (y: number, k: number) => [0, 1, 2, 3].map((i) => tile(11 + i * 20, y, 17, C[(i + k) % 8])).join(""), wide = (y: number, k: number) => [0, 1].map((i) => tile(11 + i * 40, y, 37, C[(i * 3 + k) % 8])).join("");
  box.innerHTML = l.long === "none" ? small(12, 0) + small(32, 4) : l.long === "only" ? wide(12, 1) + wide(32, 2) : small(12, 0) + wide(32, 2);
  return box;
}
/** With the vote, the wheel and the points a round takes a bit over three minutes. In steps of five, because nobody can say it better. */
const minutes = (rounds: number): number => Math.max(5, Math.round((rounds * 3.5) / 5) * 5);
/** A party as a picture: one tile for every round, and the last one is gold because it counts double. */
function course({ rounds }: { rounds: number }): SVGSVGElement {
  const box = document.createElementNS("http://www.w3.org/2000/svg", "svg"), rows = Math.max(1, Math.round(Math.sqrt(rounds / 2.6))), cols = Math.ceil(rounds / rows), step = Math.min(24, 96 / cols), size = step * 0.86, high = rows * step + 4;
  box.setAttribute("viewBox", `0 0 100 ${high}`);
  box.innerHTML = Array.from({ length: rounds }, (_, i) => {
    const row = Math.floor(i / cols), many = Math.min(cols, rounds - row * cols), last = i === rounds - 1, x = 50 + (i % cols - many / 2) * step + (step - size) / 2, y = high / 2 + (row - rows / 2) * step + (step - size) / 2;
    return `<rect x="${x}" y="${y}" width="${size}" height="${size}" rx="${size * 0.2}" fill="${last ? "#ffd23f" : COLORS[(i * 3) % 8]}" stroke="#1b1240" stroke-width="${size * 0.09}"/>${last ? `<path transform="translate(${x + size / 2} ${y + size / 2}) scale(${size / 30})" d="M0-11l3.300 6.900 7.500 1-5.500 5.200 1.400 7.500L0 6l-6.700 3.600 1.400-7.500-5.500-5.200 7.500-1z" fill="#fff" stroke="#1b1240" stroke-width="2.4" stroke-linejoin="round" paint-order="stroke"/>` : ""}`;
  }).join("");
  return box;
}
/** The window in which the host changes the round that won the vote. A controller asks for it at once, so it is declared before `steer`. */
let picker: HTMLDialogElement | undefined;
// Bigger buttons for fingers.
const touching = (on: boolean) => { document.body.classList.toggle("touch", on); };
touching(matchMedia("(pointer: coarse)").matches);
addEventListener("pointerdown", (e) => touching(e.pointerType !== "mouse"), true);
addEventListener("keydown", (e) => {
  if (e.repeat || round.frame || picker?.open || (e.target as HTMLElement).matches?.("input, textarea, select")) return;
  if (e.code === "Escape" && menu) menu.open = !menu.open;
  const n = Number(/^Digit(\d)$/.exec(e.code)?.[1]) - 1;
  if (seen?.options[n] && !menu?.visible) vote(n);
});
// Between the games the arrow keys and a controller choose too. A round has the controller for itself.
if (menu) steer({
  root: () => (picker?.open ? picker : !seen || menu.visible || openPane() || !document.getElementById("admin")?.hidden || (round.frame && !round.waits) ? null : $("hud")),
  first: () => (picker?.open ? picker.querySelector<HTMLElement>(".candy.gold") : null) ?? $("hud").querySelector<HTMLElement>(".option.on:not(:disabled), .option:not(:disabled), .laws button, .big:not(:disabled)"),
  back() { picker?.close(); }, plus: () => { menu.open = true; },
});
room.onMessage("fx", (all: Fx[]) => { if (!round.frame && !document.hidden) for (const f of all) if (f.k === "vote" && f.id !== me) tick(); else if (f.k === "law") chord(true); });

// ---------------------------------------------------------------- what is on the screen

const color = (g: Guest) => COLORS[g.color % COLORS.length], skin = (g: Guest) => skinOf(content!, g);
const mug = (id: string) => { const g = seen!.guests[id], f = el("i", { className: "gh-head mug", tip: g.name }, face(color(g), skin(g))); f.style.setProperty("--c", color(g)); return f; };
const name = (id: string) => el("b", { style: `color:${color(seen!.guests[id])}` } as never, seen!.guests[id].name);
const mine = () => (seen && me in seen.guests ? seen.guests[me] : null);
/** Not when the games of a tournament were picked in advance. */
const voting = (s: Seen) => !s.tournament || !!s.tournament.voting;
/** The host changes the round that won the vote. */
function adjust(): void {
  const s = seen!, item = s.tournament!.games[s.round - 1], game = s.options[s.won], world = content!.world.main;
  let set = false;
  send({ k: "adjust", op: "open" });
  picker = chooseRound(item, { excluded: world.skip.split(",").map((g) => g.trim()), teams: s.tournament!.teams }, "Play this", roundOf(game)?.big ?? world.round, (settings) => { set = true; send({ k: "adjust", op: "set", settings }); }, false);
  picker.addEventListener("close", () => { if (!set && seen?.stage === "adjust") send({ k: "adjust", op: "back" }); });
}
function canVote(s: Seen): boolean { return s.stage === "vote" && voting(s) && s.here.includes(me) && !s.guests[me].bot; }
function vote(n: number): void { if (!seen || !canVote(seen) || seen.votes[me] === n) return; chime(true); send({ k: "vote", n }); }
function details(game: string): string {
  const [id, mode] = game.split("/"), round = GAMES[id]?.rounds?.[mode];
  const time = round?.big ? `Up to ${Math.ceil(round.big / 60)} min` : "";
  return [from(game), time, seen!.writer && !round?.laws.length ? "No law" : ""].filter(Boolean).join(" · ");
}
const from = (game: string) => { const g = GAMES[game.split("/")[0]]; return !g || g.name === gameName(game) || g.name === "Minigames" ? "" : g.name; };
/** Points for the first three places in this round. */
const worths = () => [1, 2, 3].map((p) => Math.round(worth(content!.world.main.prizes, p) * seen!.times));

function top(...kids: (Node | string)[]): void {
  const s = seen!, dots = el("div", { className: "dots", hidden: s.rounds > 12, ariaLabel: `Round ${s.round} of ${s.rounds}` }, ...Array.from({ length: s.rounds }, (_, i) => el("i", { className: `${i + 1 < s.round || part === "points" && i + 1 === s.round ? "done" : i + 1 === s.round ? "now" : ""}${i + 1 === s.rounds && s.rounds > 1 ? " last" : ""}` })));
  $("top").replaceChildren(el("div", { className: "count" }, el("span", {}, `Round ${s.round} of ${s.rounds}`), dots), ...kids, ...teamScores(s.tournament, me, s.stage === "points"));
}
const clock = el("em", { className: "clock" });
const title = (words: string, ...rest: (Node | string)[]) => el("h1", {}, words, ...rest);

/** With its own picture a sign on top of it is not needed. */
function picture(game: string): HTMLElement { const src = roundImage(game), own = src !== GAMES[game.split("/")[0]]?.image; return el("div", { className: `picture${own ? " own" : ""}` }, el("img", { src, alt: "" }), gameIcon(game)); }
function option(game: string, i: number): HTMLElement {
  const detail = details(game), card = el("button", { className: "option", onclick: () => vote(i) },
    picture(game), el("b", {}, gameName(game)), el("span", { className: "about" }, gameAbout(game)),
    ...(detail ? [el("span", { className: "detail" }, detail)] : []),
    el("div", { className: "voters" }), el("strong", { className: "tickets" }));
  card.style.setProperty("--letters", String(gameName(game).length));
  return card;
}

/** Keep each tap target in place while other votes arrive. */
function ballot(cards: HTMLElement, fresh: boolean): void {
  const s = seen!;
  if (fresh) cards.replaceChildren(...s.options.map(option));
  for (const [i, card] of [...cards.querySelectorAll("button")].entries()) {
    card.disabled = !canVote(s);
    const voters = Object.keys(s.votes).filter((id) => s.votes[id] === i && s.guests[id]);
    card.classList.toggle("on", s.votes[me] === i);
    card.ariaPressed = String(s.votes[me] === i);
    const count = card.querySelector<HTMLElement>(".tickets")!, faces = card.querySelector<HTMLElement>(".voters")!;
    count.hidden = !voters.length;
    setText(count, String(voters.length));
    if (faces.dataset.ids === voters.join(",")) continue;
    faces.dataset.ids = voters.join(",");
    // Everybody who voted is there. The heads get smaller when there are many.
    faces.style.setProperty("--n", String(voters.length)); faces.replaceChildren(...voters.map(mug));
  }
}
let spin: ((progress: number) => void) | null = null;
let built = "";
function build(): void {
  const s = seen!, cards = $("cards"), dock = $("dock");
  // Cards come in once, and not again with every vote.
  // The buttons below are made again when somebody else is ready, and whoever had chosen one keeps it.
  const kept = dock.contains(document.activeElement) && document.activeElement!.classList.contains("big");
  const now = `${s.round} ${part} ${s.options.join()}`, fresh = now !== built, laws = part === "vote" && s.here.includes(me) && s.writer === me && !s.law;
  cards.className = part; cards.classList.toggle("many", part === "vote" && s.options.length > 3);
  // Do not replace the law buttons underneath a finger, either.
  if (fresh || !laws) dock.replaceChildren();
  $("hud").classList.toggle("seen", !fresh); $("hud").classList.toggle("choosing", laws); built = now;
  if (part === "vote") {
    if (!voting(s)) {
      top(title(ticket(s.tournament!.games[s.round - 1]).title), el("p", {}, clock, "Time for a law"));
      cards.replaceChildren();
    } else {
      const people = s.here.filter((id) => !s.guests[id].bot).length;
      const hint = canVote(s) && s.votes[me] === undefined ? "One ticket each" : `${Object.keys(s.votes).length} of ${people} voted`;
      top(title(s.times > 1 ? `Final · ×${s.times} points` : "Pick a game"), el("p", {}, clock, hint, people < s.here.length ? " · Bots don’t vote" : ""));
      ballot(cards, fresh);
    }
    if (laws) {
      if (!dock.querySelector(".laws")) dock.replaceChildren(el("div", { className: "laws" },
        el("p", {}, s.boost?.id === me ? `Comeback ×${s.boost.times} · Pick a law` : s.tournament?.teams ? "Pick a law for everybody" : "You’re last. Pick a law"),
        lawCards(s.cards, s.law, (l) => { chime(true); send({ k: "law", law: l }); })));
    } else if (s.writer) {
      const by = s.writer === me ? "You" : name(s.writer);
      const law = s.law ? s.writer === me ? `picked ${LAWS[s.law][0]}` : "picked a secret law" : "picks a law";
      dock.append(el("p", { className: "writer" }, mug(s.writer), by, law, ...(s.boost ? [el("b", {}, `×${s.boost.times} bonus`)] : [])));
    } else dock.append(...behind());
  }
  if (part === "draw") {
    if (!voting(s)) return reveal();
    top(title(Object.keys(s.votes).length ? "Spin the wheel!" : "No votes? Lucky dip!"));
    if (fresh) spin = drawWheel(s, cards);
  }
  if (part === "adjust") {
    reveal();
    const open = s.adjusting, host = state.players.get(me)?.host;
    if (open === undefined) dock.append(el("p", {}, "Here we go!"));
    else if (host) dock.append(el("button", { className: "big", onclick: () => { chime(true); send({ k: "adjust", op: "play" }); } }, "Play", el("small", {}, clock)), el("button", { onclick: () => { chime(true); adjust(); } }, "Change settings"));
    else dock.append(el("p", {}, clock, open ? `${s.guests[open]?.name ?? "The host"} is changing the settings` : "The host can change the settings"));
  }
  if (part === "play") {
    top(title(s.tournament ? ticket(s.tournament.games[s.round - 1]).title : gameName(s.trip?.game ?? "")), el("p", {}, watch ? "Round in progress" : s.invited.includes(me) ? "Waiting for the others" : "You join next round"));
    cards.replaceChildren();
  }
  if (part === "points") {
    const best = s.order.filter((id) => s.guests[id].place === 1), g = mine();
    const played = s.tournament ? ticket(s.tournament.games[s.round - 1]).title : gameName(s.options[s.won] ?? "");
    const winners = best.length > 2 ? `${best.length} players` : best.map((id) => id === me ? "You" : s.guests[id].name).join(" and ");
    top(title(!best.length ? "Nobody won" : best.length > 1 ? `${winners} share first place!` : `${winners} won${s.dice ? "" : ` ${played}`}!`), s.dice ? el("p", {}, "That game did not answer, so luck decided") : "");
    // Whoever was last gets more for the same place, so everybody has to see why.
    const bonus = s.boost && s.guests[s.boost.id]?.gain ? s.boost.id : "";
    // Everybody's place in the round, with what it is worth. The points fly from here to the pillars.
    cards.replaceChildren(...Object.keys(s.guests).filter((id) => s.guests[id].place).sort((a, b) => s.guests[a].place - s.guests[b].place).map((id) => { const e = el("div", { className: `payer${id === me ? " me" : ""}` }, el("b", {}, String(s.guests[id].place)), mug(id), el("i", {}, `+${id === bonus ? Math.round(s.guests[id].gain / s.boost!.times) : s.guests[id].gain}`)); if (id === bonus) e.append(el("em", { className: "stamp" }, `×${s.boost!.times} comeback`)); e.dataset.id = id; e.style.setProperty("--c", color(s.guests[id])); return e; }));
    const next = s.tournament?.games[s.round];
    if (counting && (next || !s.tournament?.teams)) dock.append(el("p", { className: "close" }, next ? `Next · ${ticket(next).title}` : close()));
    const people = s.here.filter((id) => !s.guests[id].bot), ready = people.filter((id) => s.go.includes(id)).length, all = people.length;
    if (g) dock.append(el("button", { className: "big", disabled: s.go.includes(me), onclick: () => { chime(true); send({ k: "go" }); } }, s.go.includes(me) ? "Ready" : s.round >= s.rounds ? "To the prizes" : "Go on", el("small", {}, all > 1 ? `${ready} of ${all}` : clock)));
  }
  if (part === "over") {
    $("top").replaceChildren(); cards.replaceChildren();
    // First everybody sees who won.
    if (!prizes.done) return;
    if (state.players.get(me)?.host) dock.append(el("button", { className: "big", onclick: () => { chime(true); room.send("match", { restart: true }); } }, s.tournament ? "Play again" : "Another party"), el("button", { onclick: () => { chime(false); room.send("match", { lobby: true }); } }, "Back to the lobby"));
    else if (mine()) dock.append(el("p", {}, s.tournament ? "The host can start a rematch" : "The host can start another party"));
    if (!watch) dock.append(nightButton());
  }
  if (kept) dock.querySelector<HTMLElement>(".big:not(:disabled)")?.focus({ preventScroll: true });
}
/** Equal points in the final order. This says what put somebody above the next one, by the same rules as `ranking` in sim.ts. */
function decided(i: number): string {
  const s = seen!, g = s.guests[s.order[i]], next = s.guests[s.order[i + 1]];
  if (!next || next.points !== g.points) return "";
  return g.won !== next.won ? "Won more games" : (g.place || 99) !== (next.place || 99) ? "Best in the last game" : "Won the coin toss";
}
/** How far you are behind, or in front: what makes somebody want another round. */
function close(): string {
  const s = seen!, i = s.order.indexOf(me), g = mine(), at = (k: number) => s.guests[s.order[k]];
  if (!g || i < 0) return `${at(0).name} leads with ${at(0).points}`;
  const d = i ? at(i - 1).points - g.points : g.points - (at(1)?.points ?? 0), p = `${d} ${d === 1 ? "point" : "points"}`;
  if (d) return i ? `${p} behind ${at(i - 1).name}` : `You lead by ${p}`;
  if (i) return `Level on points with ${at(i - 1).name}`;
  return `Level on points with ${at(1).name}`;
}
/** Show the combined prize, including the final round multiplier. */
function behind(): HTMLElement[] {
  const s = seen!, b = s.boost; if (!b || !s.guests[b.id]) return [];
  const who = b.id === me ? "You" : s.guests[b.id].name;
  return [el("p", { className: "behind" }, mug(b.id), `${who} · Comeback ×${b.times}`, el("b", {}, `+${Math.round(worths()[0] * b.times)} for 1st`))];
}
/** After the wheel: what everybody is about to play. */
function reveal(): void {
  const s = seen!, game = s.options[s.won], [a, b, c] = worths();
  const chosen = s.tournament && ticket(s.tournament.games[s.round - 1], s.trip?.seconds);
  top();
  $("cards").className = "reveal";
  $("cards").replaceChildren(el("div", { className: "bill" },
    el("div", { className: "badge" }, el("i", { className: "burst" }), gameIcon(game)),
    el("div", {}, el("small", {}, s.round >= s.rounds && s.rounds > 1 ? s.trip?.stake?.title ?? "" : "Next up"), el("h1", {}, chosen?.title ?? gameName(game)), el("p", {}, chosen?.about ?? gameAbout(game)), ...(chosen?.details ? [el("p", { className: "pick-detail" }, chosen.details)] : []), el("p", { className: "stakes" }, el("i", {}, "1st"), el("b", {}, `+${a}`), el("i", {}, "2nd"), el("b", {}, `+${b}`), el("i", {}, "3rd"), el("b", {}, `+${c}`), ...(s.times > 1 ? [el("strong", {}, `×${s.times} final`)] : [])), ...behind(),
      ...(s.law ? [lawCard(s.law, { extra: mug(s.writer), over: [`“${s.title}”, by ${s.writer === me ? "you" : s.guests[s.writer]?.name ?? "nobody"}`] })] : s.writer ? [el("p", {}, "No laws in this game")] : []))));
}

// ---------------------------------------------------------------- the points of a round fly to the pillars

interface Pay { id: string; from: number; coins: number; gain: number; sent: number; landed: number }
/** Who gets paid when, the winner last. `done` is when everybody has their points, and `counting` when the new order stands. */
let pays: Pay[] = [], done = 0, counting = false, before: string[] = [];
const FLY = 0.55, COIN = 0.045;
/** When the comeback bonus lands on the points of whoever was last. Their points fly after that. */
const STAMP = 1.1;
function plan(previous: string[]): void {
  const s = seen!, was = (id: string) => s.guests[id].points - s.guests[id].gain, all = Object.keys(s.guests).filter((id) => s.guests[id].gain > 0).sort((a, b) => s.guests[b].place - s.guests[a].place), gap = Math.min(0.34, 2.2 / Math.max(1, all.length)), more = s.boost && s.guests[s.boost.id]?.gain;
  let at = more ? STAMP + 0.6 : 0.8; counting = false;
  pays = all.map((id, i) => { if (i === all.length - 1) at += 0.35; const g = s.guests[id].gain, p = { id, from: at, coins: Math.min(14, g), gain: g, sent: 0, landed: 0 }; at += gap; return p; });
  done = Math.max(1.4, ...pays.map((p) => p.from + p.coins * COIN + FLY)) + 0.35;
  before = [...s.order].sort((a, b) => was(b) - was(a) || previous.indexOf(a) - previous.indexOf(b));
}
/** How much of their points somebody has by now, 0..1. */
const paid = (id: string): number => { if (part !== "points") return 1; const p = pays.find((q) => q.id === id); return !p ? 1 : p.landed / p.coins; };
function pay(): void {
  const more = seen!.boost, card = more && since > STAMP ? $("cards").querySelector<HTMLElement>(`[data-id="${CSS.escape(more.id)}"]:not(.boosted)`) : null;
  if (card?.querySelector(".stamp")) { card.classList.add("boosted"); setText(card.querySelector(":scope > i:not(.mug)")!, `+${seen!.guests[more!.id].gain}`); sounds.stamp(); }
  for (const p of pays) {
    while (p.sent < p.coins && since >= p.from + p.sent * COIN) { if (!document.hidden) coin(p.id, p.sent); p.sent++; }
    const landed = Math.max(0, Math.min(p.coins, Math.floor((since - p.from - FLY) / COIN) + 1));
    if (landed > p.landed) { sounds.coin(p.landed); stage.bump(p.id); p.landed = landed; }
  }
  if (counting || since < done) return;
  counting = true; key = ""; crowned = seen!.order[0];
  const s = seen!, up = before.some((id, i) => s.order[i] !== id);
  if (up) sounds.pass();
  if (s.tournament?.teams) return;
  // In the first round nobody was in front yet.
  const lead = s.order[0], you = lead === me, ahead = level(s.order, (id) => s.guests[id].points), were = level(before, (id) => s.guests[id].points - s.guests[id].gain), new1 = s.round === 1 || ahead.length !== were.length || ahead.some((id) => !were.includes(id));
  if (ahead.length > 1) {
    // Equal is equal: nobody gets the crown alone.
    if (new1 && s.guests[lead].points) star = { id: "", at: done + (up ? 0.95 : 0.3), said: false, who: ahead.slice(0, 4), words: [ahead.length === s.order.length ? "Everybody" : ahead.length === 2 && ahead.includes(me) ? "You two" : ["", "", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve"][ahead.length] ?? "Many", ahead.length === s.order.length ? "is level!" : "share the lead!"] };
  } else if (new1 && s.guests[lead].points) { crowned = ""; star = { id: lead, at: done + (up ? 0.95 : 0.3), said: false, who: s.round > 1 && s.guests[before[0]] ? [lead, before[0]] : [lead, s.order[1] ?? lead], words: [you ? "You" : s.guests[lead].name, s.round > 1 ? you ? "take the lead!" : "takes the lead!" : you ? "lead!" : "leads!"] }; }
}
function coin(id: string, k: number): void {
  const a = $("cards").querySelector<HTMLElement>(`[data-id="${CSS.escape(id)}"]`)?.getBoundingClientRect(), b = stage.label(id);
  if (!a || !b) return;
  const e = el("i", { className: "coin" }, sign("star")), x = a.left + a.width / 2, y = a.bottom - 6, tx = b.x + (Math.random() - 0.5) * b.scale * 0.5, ty = b.y - b.scale * 1.5, out = (k % 2 ? 1 : -1) * (20 + Math.random() * 50);
  $("labels").append(e);
  if (k === 0) $("cards").querySelector(`[data-id="${CSS.escape(id)}"]`)?.classList.add("paying");
  e.animate([{ transform: `translate(${x}px, ${y}px) scale(.4)` }, { transform: `translate(${(x + tx) / 2 + out}px, ${Math.min(y, ty) + Math.abs(ty - y) * 0.3}px) scale(1.25) rotate(140deg)`, offset: 0.45 }, { transform: `translate(${tx}px, ${ty}px) scale(.6) rotate(320deg)` }], { duration: FLY * 1000, easing: "cubic-bezier(.4, 0, .9, .6)" }).finished.finally(() => e.remove());
}
/** Somebody new leads. That gets a shot of its own: only them and whoever they passed, big words above their heads, and the crown that comes down. */
interface Lead { id: string; who: string[]; /** Seconds into the part. */ at: number; words: [string, string]; said: boolean }
let star: Lead | null = null;
const STAY = 2.7;
function leads(): void {
  const hud = $("hud");
  if (!star) return;
  const t = since - star.at;
  if (t >= 0 && !star.said) {
    star.said = true; hud.classList.add("shot"); sounds.fanfare();
    // The words get the upper part, and no head comes into that.
    const e = el("div", { className: "lead" }, el("b", {}, star.words[0]), el("em", {}, star.words[1])); e.style.setProperty("--c", star.id ? color(seen!.guests[star.id]) : "#ffc94d"); e.style.setProperty("--n", String(star.words[0].length)); hud.append(e);
    const top = innerHeight * (innerWidth < innerHeight ? 0.33 : 0.35); stage.frame(star.who, { left: innerWidth * 0.06, top, width: innerWidth * 0.88, height: innerHeight - top });
  }
  if (t > 0.75 && star.id && crowned !== star.id) crowned = star.id;
  if (star.id && t > 0.75 + Stage.fall && star.words[0]) { star.words[0] = ""; stage.bump(star.id); sounds.stamp(); }
  if (t > STAY) quiet();
}
function quiet(): void { if (star?.id) crowned = star.id; star = null; stage.frame([]); $("hud").classList.remove("shot"); $("hud").querySelector(".lead")?.remove(); }
/** Whose crown has landed. The new number one waits for it. */
let crowned = "";

// ---------------------------------------------------------------- names below the pillars

/** Everybody at the top with as many points as the first. */
function level(order: string[], points: (id: string) => number): string[] { return order.filter((id) => points(id) === points(order[0])); }
/** Their place in the party. People with as many points share it. While the points of a round still fly it is the old one, and nobody has one before the first points. */
function rank(id: string): string {
  const s = seen!, old = part === "points" && !counting, order = old ? before : s.order;
  const points = (o: string) => s.guests[o] ? s.guests[o].points - (old ? s.guests[o].gain : 0) : 0;
  return s.round === 1 && (old || part !== "points") ? "" : String(1 + order.filter((o) => points(o) > points(id)).length);
}
interface Tag { box: HTMLElement; name: HTMLElement; points: HTMLElement; gain: HTMLElement; rank: HTMLElement; mug: HTMLElement; /** How wide the name is when it is 100 pixels high, and for which name. */ long: number; said: string }
const tags = new Map<string, Tag>(), ruler = document.createElement("canvas").getContext("2d")!;
function tag(all: Actor[]): void {
  const left = new Set(tags.keys());
  for (const [i, a] of all.entries()) {
    left.delete(a.id);
    let t = tags.get(a.id);
    if (!t) { t = { box: el("div", { className: "tag" }), name: el("b"), points: el("span"), gain: el("i"), rank: el("em"), mug: mug(a.id), long: 0, said: "" }; t.box.append(t.rank, t.name, t.mug, t.points, t.gain); tags.set(a.id, t); $("labels").append(t.box); }
    const g = seen?.guests[a.id], at = stage.label(a.id), hide = !g || !at || (!!star?.said && !star.who.includes(a.id));
    if (t.box.hidden !== hide) t.box.hidden = hide;
    if (hide || !g || !at) continue;
    const team = seen?.tournament?.sides[a.id];
    if (team && t.box.dataset.team !== TEAM_NAMES[team]) t.box.dataset.team = TEAM_NAMES[team];
    if (!team && t.box.dataset.team) delete t.box.dataset.team;
    t.box.classList.toggle("me", a.id === me); t.box.classList.toggle("away", a.away);
    const width = Math.min(star?.said ? 400 : 150, at.scale * 1.5), called = a.id === me ? "You" : g.name;
    if (t.said !== called) { t.said = called; setText(t.name, called); ruler.font = `900 100px ${getComputedStyle(document.documentElement).getPropertyValue("--title") || "sans-serif"}`; t.long = ruler.measureText(called).width; }
    // The name is as large as fits. When that is too small to read, there is a head next to the number.
    const size = Math.max(10, Math.min(star?.said ? 40 : 17, width * 0.17)), fits = Math.min(size, (width - size * 0.9) / t.long * 100), short = fits < Math.min(9.5, size * 0.75);
    t.box.classList.toggle("short", short);
    t.box.style.setProperty("--c", a.color); t.box.style.width = `${width.toFixed(1)}px`; t.box.style.fontSize = `${size.toFixed(1)}px`; t.name.style.fontSize = `${fits.toFixed(1)}px`;
    t.box.style.transform = `translate(-50%, 0) translate(${at.x.toFixed(1)}px, ${at.y.toFixed(1)}px)`;
    const got = paid(a.id), now = Math.round(g.points - g.gain * (1 - got)), rose = part === "points" && counting && seen!.round > 1 ? before.indexOf(a.id) - seen!.order.indexOf(a.id) : 0;
    setText(t.points, String(now)); setText(t.rank, rank(a.id)); t.box.classList.toggle("first", i === 0 && now > 0);
    setText(t.gain, rose > 0 && since < done + 7 ? `+${rose}` : ""); t.gain.classList.toggle("show", rose > 0 && since < done + 7);
  }
  for (const id of left) { tags.get(id)!.box.remove(); tags.delete(id); }
}

// ---------------------------------------------------------------- every frame

let last = performance.now(), shown = false;
/** How long the wheel turns, and how long you see what it became. */
const turning = () => Math.min(3.4, content!.world.main.draw * 0.6), LANDED = 1.2;
function frame(at: number): void {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, Math.max(0.0001, (at - last) / 1000)); last = at; since += dt;
  if (session) { if (!session.update(admin!, { content: (c) => { content = c; stage.film.glow = c.view.main.bloom; key = ""; } })) return; }
  else { if (!state.content || state.content === "{}") return; if (!content) { content = JSON.parse(state.content) as Content; speaker.volume = volume.value = content.view.main.volume; } }
  if (state.party !== text) {
    const previous = seen?.order ?? [];
    text = state.party; seen = text ? JSON.parse(text) as Seen : null; key = "";
    prizes.tournament = seen?.tournament;
    editor?.showSchedule(seen);
    if (seen?.stage === "points") {
      if (part !== "points") plan(previous);
      else if (before.some((id) => !seen!.guests[id]) || before.length !== seen.order.length) {
        // A new guest took a bot's place mid-count. Settle the score without replaying the coins.
        quiet(); counting = true; pays = []; crowned = seen.order[0];
        before = [...seen.order];
      }
    }
  }
  if ((seen?.stage ?? "") !== part) {
    part = seen?.stage ?? ""; since = 0; spin = null; shown = false; built = "";
    if (part === "draw") whoosh(); else if (part === "points") wheel("points"); if (part === "over") prizes.start(Object.keys(seen!.guests).length); else prizes.clear();
    quiet();
    if (part !== "over") closeNight();
  }
  menu?.update(state as never, editor!.forMenu(content!, seen) as never, me);
  editor?.update(content!);
  if (picker?.open && (seen?.adjusting === undefined || !state.players.get(me)?.host)) picker.close();
  // The host can open the playlist from home. A friend arriving at the same time follows the host.
  if (planTournament && session) {
    planTournament = false;
    history.replaceState(history.state, "", location.pathname + location.search);
    if (state.phase === "lobby" && !state.setup) {
      if (state.players.get(me)?.host) send({ k: "tournament", op: "open" });
      else toast("The host chooses how to play.");
    }
  }
  document.body.classList.toggle("party", !!seen); document.body.dataset.part = part;
  giveStake(seen?.trip?.stake);
  round.show((part === "play" || part === "draw" || part === "adjust") && (watch || seen!.invited.includes(me)) ? seen!.trip : null);
  if (!round.frame) come = null;
  if (come && (part === "play" || since > turning() + LANDED)) { const now = come; come = null; now(); }
  if (round.covers) return;
  if (state.clock !== ticked) {
    ticked = state.clock; setText(clock, state.clock >= 0 ? String(state.clock) : "");
    if (seen?.stage === "vote" && ticked > 0 && ticked <= 5 && seen.here.includes(me) && (!voting(seen) ? seen.writer === me : seen.votes[me] === undefined)) tick(ticked === 1);
  }
  const now = `${part} ${state.players.get(me)?.host} ${shown} ${prizes.done}`;
  // While a game comes into view nothing changes behind it.
  if (seen && key !== now + text && !(round.frame && !round.waits)) {
    key = now + text;
    if ((part === "draw" && shown) || (part === "play" && round.waits)) {
      // Still loading. The room becoming ready must not restart the announcement.
      if (part === "play") $("dock").replaceChildren();
      if (!$("cards").classList.contains("reveal")) reveal();
    } else build();
  }
  if (part === "draw" && !shown) {
    const n = spin && since / turning();
    spin?.(Math.min(1, n!));
    if (n && n >= 1) { spin = null; wheel("land"); }
    // The card of the game itself says all this again, so it only comes up for whoever still has to wait.
    if (since > content!.world.main.draw + 0.4) shown = true;
  }
  if (!seen && watch && !watchSetup(state, $("top"), $("cards"), content!.world.main.round)) { $("top").replaceChildren(el("h1", {}, "Party"), el("p", {}, state.winner ? `Last time: ${state.winner}` : "Nobody has started yet")); $("cards").replaceChildren(); }
  // ---- the stage
  if (part === "points") { pay(); leads(); }
  if (prizes.on) {
    // The ceremony covers everything, so the stage does not have to be drawn.
    $("labels").hidden = true; document.body.classList.toggle("done", prizes.done);
    if (seen) prizes.draw(dt, seen.order.map((id, i) => { const g = seen!.guests[id]; return { id, name: g.name, color: color(g), skin: skin(g), points: g.points, won: g.won, place: i + 1, why: decided(i) }; }), me);
    return;
  }
  const lobby = !seen, guests = seen?.guests ?? {};
  const most = Math.max(12, ...Object.values(guests).map((g) => g.points)), order = !seen ? [] : part === "points" && !counting ? before : seen.order, had = (id: string) => guests[id].points - (part === "points" && !counting ? guests[id].gain : 0), leader = seen && !seen.tournament?.teams && order.length && level(order, had).length === 1 && had(order[0]) > 0 ? order[0] : "";
  const actors: Actor[] = lobby ? [] : order.map((id) => { const g = guests[id]; return {
    id, color: color(g), skin: skin(g), high: (g.points - g.gain * (1 - paid(id))) / most, first: id === leader && (part !== "points" || !counting || id === crowned), away: !seen!.here.includes(id),
    happy: part === "points" && (star?.said ? id === star.id || (!star.id && star.who.includes(id)) : g.place === 1),
  }; });
  const box = $("floor").getBoundingClientRect();
  if (menu?.visible && lobby) return stage.draw(dt, [], { left: 0, top: innerHeight * 0.3, width: innerWidth, height: innerHeight * 0.6 });
  // Next to a law to choose there may be no room for anybody. Then they wait below the screen.
  const least = box.width < box.height * 3 && actors.length > 6 ? 190 : seen?.round === 1 && part !== "points" ? 82 : 110, full = !lobby && box.height < least;
  stage.draw(dt, actors, full ? { left: 0, top: innerHeight * 1.3, width: innerWidth, height: innerHeight * 0.5 } : box.height ? box : { left: 0, top: innerHeight * 0.4, width: innerWidth, height: innerHeight * 0.5 });
  $("labels").hidden = full;
  tag(actors);
}
requestAnimationFrame(frame);

// For automated tests and debugging in the browser console.
Object.assign(window, { party: { room, state, menu, send, seen: () => seen, round: () => round.frame } });
