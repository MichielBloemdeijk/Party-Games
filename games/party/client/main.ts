import { Admin } from "../../../core/client/admin.ts";
import { play, speaker, volume } from "../../../core/client/audio.ts";
import { COLORS } from "../../../core/client/character.ts";
import { chime } from "../../../core/client/chime.ts";
import { $, el, setText } from "../../../core/client/dom.ts";
import "../../../core/client/game-hud.css";
import { sign } from "../../../core/client/game-signs.ts";
import { sounds } from "../../../core/client/game-sounds.ts";
import { Help } from "../../../core/client/help.ts";
import { lawCard, lawCards } from "../../../core/client/law-cards.ts";
import { chord, tick, whoosh } from "../../../core/client/law-sounds.ts";
import { RoundFrame, gameIcon, gameName, joinToWatch } from "../../../core/client/long.ts";
import { GAMES } from "../../../core/client/games.ts";
import { Menu } from "../../../core/client/menu.ts";
import { loadModels } from "../../../core/client/models.ts";
import { face } from "../../../core/client/portraits.ts";
import { Session, giveStake, saved, startSound } from "../../../core/client/session.ts";
import { LAWS } from "../../../core/shared/laws.ts";
import { store } from "../library.ts";
import type { Fx, Guest, Order, PartyState, Seen, Stage as Part } from "../schema.ts";
import { worth, type Content } from "../spec.ts";
import { Stage, type Actor } from "./stage.ts";

const watch = new URLSearchParams(location.search).has("watch");
$("banner").textContent = "Loading…";
startSound();
await loadModels();
const session = watch ? null : await Session.join<PartyState, Content>("party"), room = session?.room ?? await joinToWatch("party"), me = session?.me ?? "", state = room.state as unknown as PartyState;
const stage = new Stage($("game") as HTMLCanvasElement), send = (o: Order) => room.send("order", o);
const round = new RoundFrame(() => { key = ""; });
let content: Content | null = null, seen: Seen | null = null, text = "", key = "", part: Part | "" = "", since = 0, lit = -1, ticked = -1;

const help = watch ? null : new Help("party");
help?.set([
  ["The idea", ["A row of short games out of the whole collection. Every place gives points, and your pillar grows with them. <b>The most points at the end wins.</b>", "The last round counts double."]],
  ["Every round", ["Vote for one of three games. Every vote is a ticket for the wheel, so more votes make a better chance, but nothing is certain.", "Whoever is last also chooses a law, which changes the next round for everybody."]],
]);
const admin = session && new Admin({ store, behaviour: false, ...session.console, content: () => content! });
const menu = session && new Menu(saved("name"), { ...session.actions, console: () => admin!.toggle() }, { game: "party", points: "points", help: () => help?.toggle(true), map: collection as (l: never) => SVGSVGElement });

/** A collection of games as a picture: small tiles are short games, wide ones are long. */
function collection(l: { long: string }): SVGSVGElement {
  const box = document.createElementNS("http://www.w3.org/2000/svg", "svg"), tile = (x: number, y: number, w: number, fill: string) => `<rect x="${x}" y="${y}" width="${w}" height="16" rx="3" fill="${fill}"/>`, C = COLORS;
  box.setAttribute("viewBox", "0 0 100 60");
  const small = (y: number, k: number) => [0, 1, 2, 3].map((i) => tile(11 + i * 20, y, 17, C[(i + k) % 8])).join(""), wide = (y: number, k: number) => [0, 1].map((i) => tile(11 + i * 40, y, 37, C[(i * 3 + k) % 8])).join("");
  box.innerHTML = l.long === "none" ? small(12, 0) + small(32, 4) : l.long === "only" ? wide(12, 1) + wide(32, 2) : small(12, 0) + wide(32, 2);
  return box;
}
// Bigger buttons for fingers.
const touching = (on: boolean) => { document.body.classList.toggle("touch", on); };
touching(matchMedia("(pointer: coarse)").matches);
addEventListener("pointerdown", (e) => touching(e.pointerType !== "mouse"), true);
addEventListener("keydown", (e) => {
  if (e.repeat || round.frame || (e.target as HTMLElement).matches?.("input, textarea, select")) return;
  if (e.code === "Escape" && menu) menu.open = !menu.open;
  const n = Number(/^Digit(\d)$/.exec(e.code)?.[1]) - 1;
  if (seen?.stage === "vote" && seen.options[n] && !menu?.visible) vote(n);
});
room.onMessage("fx", (all: Fx[]) => { if (!round.frame && !document.hidden) for (const f of all) if (f.k === "vote" && f.id !== me) tick(); else if (f.k === "law") chord(true); });

// ---------------------------------------------------------------- what is on the screen

const color = (g: Guest) => COLORS[g.color % COLORS.length], skin = (g: Guest) => content!.skins[g.skin] ?? Object.values(content!.skins)[0];
const mug = (id: string) => { const g = seen!.guests[id], f = el("i", { className: "gh-head mug", title: g.name }, face(color(g), skin(g))); f.style.setProperty("--c", color(g)); return f; };
const name = (id: string) => el("b", { style: `color:${color(seen!.guests[id])}` } as never, seen!.guests[id].name);
const mine = () => (seen && me in seen.guests ? seen.guests[me] : null);
function vote(n: number): void { if (!mine() || seen!.votes[me] === n) return; chime(true); send({ k: "vote", n }); }
const minutes = (game: string) => { const [id, mode] = game.split("/"), big = GAMES[id]?.rounds?.[mode]?.big; return big ? `Up to ${Math.ceil(big / 60)} minutes` : "About 2 minutes"; };
const from = (game: string) => { const g = GAMES[game.split("/")[0]]; return !g || g.name === gameName(game) || g.name === "Minigames" ? "" : g.name; };
/** Points for the first three places in this round. */
const prizes = () => [1, 2, 3].map((p) => Math.round(worth(content!.world.main.prizes, p) * seen!.times));

function top(...kids: (Node | string)[]): void {
  const s = seen!, dots = el("div", { className: "dots", ariaLabel: `Round ${s.round} of ${s.rounds}` }, ...Array.from({ length: s.rounds }, (_, i) => el("i", { className: `${i + 1 < s.round || part === "points" && i + 1 === s.round ? "done" : i + 1 === s.round ? "now" : ""}${i + 1 === s.rounds && s.rounds > 1 ? " last" : ""}` })));
  $("top").replaceChildren(el("div", { className: "count" }, el("span", {}, `Round ${s.round} of ${s.rounds}`), dots), ...kids);
}
const clock = el("em", { className: "clock" });
const title = (words: string, ...rest: (Node | string)[]) => el("h1", {}, words, ...rest);

function option(game: string, i: number): HTMLElement {
  const s = seen!, voters = Object.keys(s.votes).filter((id) => s.votes[id] === i && s.guests[id]);
  return el("button", { className: `option${s.votes[me] === i ? " on" : ""}`, disabled: !mine() || part !== "vote", onclick: () => vote(i) },
    el("div", { className: "picture" }, el("img", { src: GAMES[game.split("/")[0]]?.image ?? "", alt: "" }), gameIcon(game)),
    el("b", {}, gameName(game)), el("span", {}, [from(game), minutes(game)].filter(Boolean).join(" · ")),
    el("div", { className: "voters" }, ...voters.map((id) => mug(id))));
}

let built = "";
function build(): void {
  const s = seen!, cards = $("cards"), dock = $("dock");
  // Cards come in once, and not again with every vote.
  const now = `${s.round} ${part}`, laws = s.writer === me && !s.law; cards.className = part; dock.replaceChildren();
  $("hud").classList.toggle("seen", now === built); $("hud").classList.toggle("choosing", part === "vote" && laws); built = now;
  if (part === "vote") {
    const chosen = Object.keys(s.votes).length;
    top(title(s.times > 1 ? "The last one counts double" : "What do we play next?"), el("p", {}, clock, mine() ? s.votes[me] === undefined ? "Tap a game. Every vote is a ticket for the wheel." : `${chosen} of ${s.here.length} voted` : "Everybody is voting"));
    cards.replaceChildren(...s.options.map(option));
    if (s.writer) dock.append(s.writer === me && !s.law
      ? el("div", { className: "laws" }, el("p", {}, "You are last, so choose a law"), lawCards(s.cards, s.law, (l) => { chime(true); send({ k: "law", law: l }); }))
      : el("p", { className: "writer" }, mug(s.writer), s.writer === me ? "You wrote the law: " : name(s.writer), s.law ? s.writer === me ? el("b", {}, LAWS[s.law][0]) : " wrote a law. You will see it soon" : " is last, and chooses a law"));
  }
  if (part === "draw") {
    top(title("The wheel turns"));
    cards.replaceChildren(...s.options.map(option));
  }
  if (part === "play") {
    top(title(`Playing: ${gameName(s.trip?.game ?? "")}`), el("p", {}, s.invited.includes(me) ? "Your round is over. Waiting for the others" : "You are in from the next round on"));
    cards.replaceChildren();
  }
  if (part === "points") {
    const best = s.order.filter((id) => s.guests[id].place === 1), g = mine();
    const played = gameName(s.options[s.won] ?? "");
    top(title(best.length ? `${best.includes(me) && best.length === 1 ? "You" : best.map((id) => s.guests[id].name).join(" and ")} won ${s.dice ? "" : played}!` : "Nobody won"), s.dice ? el("p", {}, "That game did not answer, so luck decided") : "");
    // Everybody's place in the round, with what it is worth. The points fly from here to the pillars.
    cards.replaceChildren(...Object.keys(s.guests).filter((id) => s.guests[id].place).sort((a, b) => s.guests[a].place - s.guests[b].place).map((id) => { const e = el("div", { className: `payer${id === me ? " me" : ""}` }, el("b", {}, String(s.guests[id].place)), mug(id), el("i", {}, `+${s.guests[id].gain}`)); e.dataset.id = id; e.style.setProperty("--c", color(s.guests[id])); return e; }));
    if (counting) dock.append(el("p", { className: "close" }, close()));
    const ready = s.go.length, all = s.here.filter((id) => !s.guests[id].bot).length;
    if (g) dock.append(el("button", { className: "big", disabled: s.go.includes(me), onclick: () => { chime(true); send({ k: "go" }); } }, s.go.includes(me) ? "Ready" : s.round >= s.rounds ? "To the prizes" : "Go on", el("small", {}, all > 1 ? `${ready} of ${all}` : clock)));
  }
  if (part === "over") {
    const [first] = s.order, w = s.guests[first];
    $("top").replaceChildren(el("div", { className: "count" }, el("span", {}, `After ${s.rounds} ${s.rounds === 1 ? "round" : "rounds"}`)), title(first === me ? "You win the party!" : `${w.name} wins the party!`), el("p", {}, `${w.points} points and ${w.won} ${w.won === 1 ? "game" : "games"} won`));
    cards.replaceChildren();
    if (state.players.get(me)?.host) dock.append(el("button", { className: "big", onclick: () => { chime(true); room.send("match", { restart: true }); } }, "Another party"), el("button", { onclick: () => { chime(false); room.send("match", { lobby: true }); } }, "Back to the lobby"));
    else if (mine()) dock.append(el("p", {}, "The host can start another party"));
  }
}
/** How far you are behind, or in front: what makes somebody want another round. */
function close(): string {
  const s = seen!, i = s.order.indexOf(me), g = mine(), at = (k: number) => s.guests[s.order[k]];
  if (!g || i < 0) return `${at(0).name} leads with ${at(0).points}`;
  const d = i ? at(i - 1).points - g.points : g.points - (at(1)?.points ?? 0), p = `${d} ${d === 1 ? "point" : "points"}`;
  return i ? d ? `${p} behind ${at(i - 1).name}` : `As many as ${at(i - 1).name}` : d ? `You lead by ${p}` : "You lead by a hair";
}
const nth = (n: number) => `${n}${n === 1 ? "st" : n === 2 ? "nd" : n === 3 ? "rd" : "th"}`;
/** After the wheel: what everybody is about to play. */
function reveal(): void {
  const s = seen!, game = s.options[s.won], [a, b, c] = prizes();
  top();
  $("cards").className = "reveal";
  $("cards").replaceChildren(el("div", { className: "bill" },
    el("div", { className: "badge" }, el("i", { className: "burst" }), gameIcon(game)),
    el("div", {}, el("small", {}, s.round >= s.rounds && s.rounds > 1 ? s.trip?.stake?.title ?? "" : "Next up"), el("h1", {}, gameName(game)), el("p", {}, s.trip?.stake?.about ?? ""), el("p", { className: "stakes" }, el("i", {}, "1st"), el("b", {}, `+${a}`), el("i", {}, "2nd"), el("b", {}, `+${b}`), el("i", {}, "3rd"), el("b", {}, `+${c}`), ...(s.times > 1 ? [el("strong", {}, "Counts double")] : [])),
      ...(s.law ? [lawCard(s.law, { extra: mug(s.writer), over: [`“${s.title}”, by ${s.writer === me ? "you" : s.guests[s.writer]?.name ?? "nobody"}`] })] : []))));
}

// ---------------------------------------------------------------- the points of a round fly to the pillars

interface Pay { id: string; from: number; coins: number; gain: number; sent: number; landed: number }
/** Who gets paid when, the winner last. `done` is when everybody has their points, and `counting` when the new order stands. */
let pays: Pay[] = [], done = 0, counting = false, before: string[] = [];
const FLY = 0.55, COIN = 0.045;
function plan(): void {
  const s = seen!, was = (id: string) => s.guests[id].points - s.guests[id].gain, all = Object.keys(s.guests).filter((id) => s.guests[id].gain > 0).sort((a, b) => s.guests[b].place - s.guests[a].place), gap = Math.min(0.42, 2.8 / Math.max(1, all.length));
  let at = 0.9; counting = false;
  pays = all.map((id, i) => { if (i === all.length - 1) at += 0.35; const g = s.guests[id].gain, p = { id, from: at, coins: Math.min(14, g), gain: g, sent: 0, landed: 0 }; at += gap; return p; });
  done = Math.max(1.4, ...pays.map((p) => p.from + p.coins * COIN + FLY)) + 0.35;
  before = [...s.order].sort((a, b) => was(b) - was(a) || s.order.indexOf(a) - s.order.indexOf(b));
}
/** How much of their points somebody has by now, 0..1. */
const paid = (id: string): number => { if (part !== "points") return 1; const p = pays.find((q) => q.id === id); return !p ? 1 : p.landed / p.coins; };
function pay(): void {
  for (const p of pays) {
    while (p.sent < p.coins && since >= p.from + p.sent * COIN) { if (!document.hidden) coin(p.id, p.sent); p.sent++; }
    const landed = Math.max(0, Math.min(p.coins, Math.floor((since - p.from - FLY) / COIN) + 1));
    if (landed > p.landed) { sounds.coin(p.landed); stage.bump(p.id); p.landed = landed; }
  }
  if (counting || since < done) return;
  counting = true; key = ""; crowned = seen!.order[0];
  const s = seen!, up = before.some((id, i) => s.order[i] !== id);
  if (up) sounds.pass();
  const lead = s.order[0], you = lead === me;
  // In the first round nobody was in front yet.
  if (s.round === 1) shout(you ? "You lead!" : `${s.guests[lead].name} leads!`, lead); else if (before[0] !== lead) shout(`${you ? "You take" : `${s.guests[lead].name} takes`} the lead!`, lead);
  // The most exciting overtaking is close by: you, or otherwise the new number one.
  const rose = (id: string) => before.indexOf(id) - s.order.indexOf(id), who = rose(me) > 0 ? me : before[0] !== lead ? lead : "";
  if (who) stage.watch(who, s.order[s.order.indexOf(who) + 1] ?? who);
}
function coin(id: string, k: number): void {
  const a = $("cards").querySelector<HTMLElement>(`[data-id="${CSS.escape(id)}"]`)?.getBoundingClientRect(), b = stage.label(id);
  if (!a || !b) return;
  const e = el("i", { className: "coin" }, sign("star")), x = a.left + a.width / 2, y = a.bottom - 6, tx = b.x + (Math.random() - 0.5) * b.scale * 0.5, ty = b.y - b.scale * 1.5, out = (k % 2 ? 1 : -1) * (20 + Math.random() * 50);
  $("labels").append(e);
  if (k === 0) $("cards").querySelector(`[data-id="${CSS.escape(id)}"]`)?.classList.add("paying");
  e.animate([{ transform: `translate(${x}px, ${y}px) scale(.4)` }, { transform: `translate(${(x + tx) / 2 + out}px, ${Math.min(y, ty) + Math.abs(ty - y) * 0.3}px) scale(1.25) rotate(140deg)`, offset: 0.45 }, { transform: `translate(${tx}px, ${ty}px) scale(.6) rotate(320deg)` }], { duration: FLY * 1000, easing: "cubic-bezier(.4, 0, .9, .6)" }).finished.finally(() => e.remove());
}
/** Big words that become the crown of whoever they are about. */
function shout(words: string, id: string): void {
  const e = el("div", { className: "shout gh-call" }, el("b", {}, words)); e.style.setProperty("--c", color(seen!.guests[id])); e.style.setProperty("--n", String(words.length));
  document.querySelector(".shout")?.remove(); $("hud").append(e); sounds.fanfare(); crowned = "";
  setTimeout(() => {
    const at = stage.label(id), r = e.getBoundingClientRect();
    if (!e.isConnected || !at) { crowned = id; e.remove(); return; }
    const crown = el("i", { className: "coin crown" }, sign("crown")), x = innerWidth / 2, y = r.top + r.height / 2;
    e.classList.add("off"); $("labels").append(crown); setTimeout(() => e.remove(), 200);
    crown.animate([{ transform: `translate(${x}px, ${y}px) scale(.6)` }, { transform: `translate(${x}px, ${y}px) scale(3.4) rotate(-12deg)`, offset: 0.3 }, { transform: `translate(${at.x}px, ${at.y - at.scale * 2.3}px) scale(1.3)` }], { duration: 750, easing: "cubic-bezier(.5, 0, .7, 1)" }).finished.finally(() => { crown.remove(); crowned = id; stage.bump(id); sounds.stamp(); });
  }, 1200);
}
/** Whose crown has landed. The new number one waits for it. */
let crowned = "";

// ---------------------------------------------------------------- names below the pillars

const tags = new Map<string, { box: HTMLElement; name: HTMLElement; points: HTMLElement; gain: HTMLElement; rank: HTMLElement }>();
function tag(all: Actor[]): void {
  const left = new Set(tags.keys());
  for (const [i, a] of all.entries()) {
    left.delete(a.id);
    let t = tags.get(a.id);
    if (!t) { t = { box: el("div", { className: "tag" }), name: el("b"), points: el("span"), gain: el("i"), rank: el("em") }; t.box.append(t.rank, t.name, t.points, t.gain); tags.set(a.id, t); $("labels").append(t.box); }
    const g = seen?.guests[a.id], at = stage.label(a.id);
    if (!g || !at) { t.box.hidden = true; continue; }
    t.box.hidden = false;
    t.box.classList.toggle("me", a.id === me); t.box.classList.toggle("away", a.away); t.box.classList.toggle("flat", stage.crowded || (part === "over" && i > 2));
    t.box.style.setProperty("--c", a.color); t.box.style.width = `${Math.min(150, at.scale * 1.5)}px`; t.box.style.fontSize = `${Math.max(10, Math.min(16, at.scale * 0.23))}px`;
    t.box.style.transform = `translate(-50%, 0) translate(${at.x.toFixed(1)}px, ${at.y.toFixed(1)}px)`;
    setText(t.name, g.name);
    const got = paid(a.id), now = Math.round(g.points - g.gain * (1 - got)), rose = part === "points" && counting ? before.indexOf(a.id) - seen!.order.indexOf(a.id) : 0;
    setText(t.points, String(now)); setText(t.rank, part === "over" || Object.values(seen!.guests).some((q) => q.points) ? String(part === "over" || (part === "points" && !counting) ? i + 1 : 1 + seen!.order.findIndex((q) => seen!.guests[q].points === g.points)) : ""); t.box.classList.toggle("first", i === 0 && now > 0);
    setText(t.gain, rose > 0 && since < done + 5 ? `+${rose}` : ""); t.gain.classList.toggle("show", rose > 0 && since < done + 5);
  }
  for (const id of left) { tags.get(id)!.box.remove(); tags.delete(id); }
}

// ---------------------------------------------------------------- every frame

/** When the wheel jumps to which card. It gets slower, and ends at the one that was drawn. */
const SPIN = 3.4;
function wheel(): void {
  const s = seen!, n = s.options.length, jumps = n * 5 + s.won, k = Math.min(1, since / SPIN), at = Math.floor((1 - (1 - k) ** 2.4) * jumps + 0.001), now = n > 1 ? at % n : 0;
  if (now !== lit && n > 1) tick();
  lit = now;
  [...$("cards").children].forEach((c, i) => { c.classList.toggle("lit", i === now); c.classList.toggle("lost", k >= 1 && i !== s.won); });
}
let last = performance.now(), shown = false;
function frame(at: number): void {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, Math.max(0.0001, (at - last) / 1000)); last = at; since += dt;
  if (session) { if (!session.update(admin!, { content: (c) => { content = c; stage.film.glow = c.view.main.bloom; key = ""; } })) return; }
  else { if (!state.content || state.content === "{}") return; if (!content) { content = JSON.parse(state.content) as Content; speaker.volume = volume.value = content.view.main.volume; } }
  if (state.party !== text) { text = state.party; seen = text ? JSON.parse(text) as Seen : null; key = ""; }
  if ((seen?.stage ?? "") !== part) {
    part = seen?.stage ?? ""; since = 0; lit = -1; shown = false;
    if (part === "draw") whoosh(); else if (part === "points") { play("break"); plan(); } else if (part === "over") sounds.fanfare();
  }
  menu?.update(state as never, content as never, me);
  document.body.classList.toggle("party", !!seen); document.body.dataset.part = part;
  giveStake(seen?.trip?.stake);
  round.show(!watch && part === "play" && seen!.invited.includes(me) ? seen!.trip : null);
  if (round.frame) return;
  if (state.clock !== ticked) { ticked = state.clock; setText(clock, state.clock >= 0 ? String(state.clock) : ""); if (part === "vote" && ticked > 0 && ticked <= 5 && seen!.votes[me] === undefined) tick(ticked === 1); }
  const now = `${part} ${state.players.get(me)?.host} ${shown}`;
  if (seen && key !== now + text) {
    key = now + text;
    if (part === "draw" && shown) reveal(); else build();
  }
  if (part === "draw") { if (!shown) wheel(); if (since > SPIN + 1 && !shown) { shown = true; chord(); } }
  if (!seen && watch) { $("top").replaceChildren(el("h1", {}, "Party"), el("p", {}, state.winner ? `Last time: ${state.winner}` : "Nobody has started yet")); $("cards").replaceChildren(); }
  // ---- the stage
  if (part === "points") pay();
  const lobby = !seen, guests = seen?.guests ?? {};
  const most = Math.max(12, ...Object.values(guests).map((g) => g.points)), order = !seen ? [] : part === "points" && !counting ? before : seen.order, leader = seen && order.length && guests[order[0]].points - (part === "points" && !counting ? guests[order[0]].gain : 0) > 0 ? order[0] : "";
  const actors: Actor[] = lobby ? [] : order.map((id) => { const g = guests[id]; return {
    id, color: color(g), skin: skin(g), high: (g.points - g.gain * (1 - paid(id))) / most, first: id === leader && (part !== "points" || !counting || id === crowned), away: !seen!.here.includes(id),
    happy: part === "over" ? seen!.order.indexOf(id) < 3 : part === "points" && g.place === 1,
  }; });
  stage.party = part === "over";
  const box = $("floor").getBoundingClientRect();
  if (menu?.visible && lobby) return stage.draw(dt, [], { left: 0, top: innerHeight * 0.3, width: innerWidth, height: innerHeight * 0.6 }, false);
  // Next to a law to choose there may be no room for anybody. Then they wait below the screen.
  const full = part === "vote" && $("hud").classList.contains("choosing") && box.height < 120;
  stage.draw(dt, actors, full ? { left: 0, top: innerHeight * 1.3, width: innerWidth, height: innerHeight * 0.5 } : box.height ? box : { left: 0, top: innerHeight * 0.4, width: innerWidth, height: innerHeight * 0.5 }, part === "over");
  $("labels").hidden = full;
  tag(actors);
}
requestAnimationFrame(frame);

// For automated tests and debugging in the browser console.
Object.assign(window, { party: { room, state, menu, send, seen: () => seen, round: () => round.frame } });
