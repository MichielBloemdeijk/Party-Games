import { Admin } from "../../../core/client/admin.ts";
import { play, speaker, volume } from "../../../core/client/audio.ts";
import { COLORS } from "../../../core/client/character.ts";
import { chime } from "../../../core/client/chime.ts";
import { $, el, setText } from "../../../core/client/dom.ts";
import { Help } from "../../../core/client/help.ts";
import { chord, tick, whoosh } from "../../../core/client/law-sounds.ts";
import { RoundFrame, gameAbout, gameIcon, gameName, joinToWatch } from "../../../core/client/long.ts";
import { GAMES, roundImage } from "../../../core/client/games.ts";
import { Menu } from "../../../core/client/menu.ts";
import { loadModels } from "../../../core/client/models.ts";
import { face } from "../../../core/client/portraits.ts";
import { Session, saved, startSound } from "../../../core/client/session.ts";
import { LAWS, type Law } from "../../../core/shared/laws.ts";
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
const menu = session && new Menu(saved("name"), { ...session.actions, console: () => admin!.toggle() }, { store, game: "party", points: "points", help: () => help?.toggle(true), map: collection as (l: never) => SVGSVGElement });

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
const mug = (id: string, className = "mug") => { const g = seen!.guests[id], f = face(color(g), skin(g), className); f.title = g.name; f.style.setProperty("--c", color(g)); return f; };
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

/** With its own picture a sign on top of it is not needed. */
function picture(game: string): HTMLElement { const src = roundImage(game), own = src !== GAMES[game.split("/")[0]]?.image; return el("div", { className: `picture${own ? " own" : ""}` }, el("img", { src, alt: "" }), gameIcon(game)); }
function option(game: string, i: number): HTMLElement {
  const s = seen!, voters = Object.keys(s.votes).filter((id) => s.votes[id] === i && s.guests[id]);
  return el("button", { className: `option${s.votes[me] === i ? " on" : ""}`, disabled: !mine() || part !== "vote", onclick: () => vote(i) },
    picture(game),
    el("b", {}, gameName(game)), el("span", { className: "about" }, gameAbout(game)), el("span", {}, [from(game), minutes(game)].filter(Boolean).join(" · ")),
    el("div", { className: "voters" }, ...voters.map((id) => mug(id))));
}
const lawCard = (law: Law, act?: () => void, on = false) => el(act ? "button" : "div", { className: `law${on ? " on" : ""}`, ...(act ? { onclick: act } : {}) } as never, el("b", {}, LAWS[law][0]), el("span", {}, LAWS[law][1]));

function build(): void {
  const s = seen!, cards = $("cards"), dock = $("dock");
  cards.className = part; dock.replaceChildren();
  if (part === "vote") {
    const chosen = Object.keys(s.votes).length;
    top(title(s.times > 1 ? "The last one counts double" : "What do we play next?"), el("p", {}, clock, mine() ? s.votes[me] === undefined ? "Tap a game. Every vote is a ticket for the wheel." : `${chosen} of ${s.here.length} voted` : "Everybody is voting"));
    cards.replaceChildren(...s.options.map(option));
    if (s.boost && s.writer !== s.boost.id) dock.append(...behind());
    if (s.writer) dock.append(s.writer === me && !s.law
      ? el("div", { className: "laws" }, el("p", {}, s.boost?.id === me ? `You are last: ${s.boost.times === 2 ? "double points" : `points × ${s.boost.times}`}. Choose a law:` : "You are last, so you make the rules. Choose a law:"), el("div", { className: "row" }, ...s.cards.map((l) => lawCard(l, () => { chime(true); send({ k: "law", law: l }); }))))
      : el("p", { className: "writer" }, mug(s.writer), s.writer === me ? "You wrote the law: " : name(s.writer), s.law ? s.writer === me ? el("b", {}, LAWS[s.law][0]) : " wrote a law. You will see it soon" : s.boost?.id === s.writer ? ` is last: ${s.boost.times === 2 ? "double" : `${s.boost.times} times the`} points, and chooses a law` : " is last, and chooses a law"));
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
    top(title(best.length ? `${best.map((id) => s.guests[id].name).join(" and ")} won` : "Nobody won"), el("p", {}, s.dice ? "That game did not answer, so luck decided" : s.times > 1 ? "This round counted double" : g?.place ? `You came ${nth(g.place)}: +${g.gain}` : ""));
    cards.replaceChildren();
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
const nth = (n: number) => `${n}${n === 1 ? "st" : n === 2 ? "nd" : n === 3 ? "rd" : "th"}`;
/** Whoever is last can come back in this round. */
function behind(): HTMLElement[] {
  const s = seen!, b = s.boost; if (!b || !s.guests[b.id]) return [];
  const more = b.times === 2 ? "double" : `${b.times} times as many`;
  return [el("p", { className: "behind" }, mug(b.id), b.id === me ? "You are last, so you get " : `${s.guests[b.id].name} is last and gets `, el("b", {}, `${more} points`))];
}
/** After the wheel: what everybody is about to play. */
function reveal(): void {
  const s = seen!, game = s.options[s.won], [a, b, c] = prizes();
  top();
  $("cards").className = "reveal";
  $("cards").replaceChildren(el("div", { className: "bill" },
    el("img", { src: roundImage(game), alt: "" }),
    el("div", {}, gameIcon(game), el("h1", {}, gameName(game)), el("p", { className: "about" }, gameAbout(game)), el("p", { className: "stakes" }, el("i", {}, "1st"), el("b", {}, `+${a}`), el("i", {}, "2nd"), el("b", {}, `+${b}`), el("i", {}, "3rd"), el("b", {}, `+${c}`), ...(s.times > 1 ? [el("strong", {}, "Counts double")] : [])), ...behind(),
      ...(s.law ? [el("div", { className: "decree" }, mug(s.writer), el("div", {}, el("small", {}, s.title, ", by ", name(s.writer)), el("b", {}, LAWS[s.law][0]), el("span", {}, LAWS[s.law][1])))] : []))));
}

// ---------------------------------------------------------------- names below the pillars

const tags = new Map<string, { box: HTMLElement; name: HTMLElement; points: HTMLElement; gain: HTMLElement }>();
function tag(all: Actor[], counted: number): void {
  const left = new Set(tags.keys());
  for (const [i, a] of all.entries()) {
    left.delete(a.id);
    let t = tags.get(a.id);
    if (!t) { t = { box: el("div", { className: "tag" }), name: el("b"), points: el("span"), gain: el("i") }; t.box.append(t.name, t.points, t.gain); tags.set(a.id, t); $("labels").append(t.box); }
    const g = seen?.guests[a.id], at = stage.label(a.id);
    if (!g || !at) { t.box.hidden = true; continue; }
    t.box.hidden = false;
    t.box.classList.toggle("me", a.id === me); t.box.classList.toggle("away", a.away); t.box.classList.toggle("flat", stage.crowded || (part === "over" && i > 2));
    t.box.style.setProperty("--c", a.color); t.box.style.width = `${Math.min(150, at.scale * 1.5)}px`; t.box.style.fontSize = `${Math.max(10, Math.min(16, at.scale * 0.23))}px`;
    t.box.style.transform = `translate(-50%, 0) translate(${at.x.toFixed(1)}px, ${at.y.toFixed(1)}px)`;
    setText(t.name, g.name);
    setText(t.points, part === "over" ? `${nth(i + 1)} · ${g.points}` : String(Math.round(part === "points" ? g.points - g.gain * (1 - counted) : g.points)));
    setText(t.gain, part === "points" && g.gain ? `+${g.gain}` : ""); t.gain.classList.toggle("show", part === "points" && since > 0.7 && since < 4.5);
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
    if (part === "draw") whoosh(); else if (part === "points") play("break"); else if (part === "over") play("win");
  }
  menu?.update(state as never, content as never, me);
  document.body.classList.toggle("party", !!seen); document.body.dataset.part = part;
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
  const counted = Math.max(0, Math.min(1, (since - 0.9) / 1.4)), lobby = !seen, guests = seen?.guests ?? {};
  const most = Math.max(24, ...Object.values(guests).map((g) => g.points)), order = part === "over" ? seen!.order : Object.keys(guests), leader = seen && seen.guests[seen.order[0]].points > 0 && (part !== "points" || counted >= 1) ? seen.order[0] : "";
  const actors: Actor[] = lobby ? [] : order.map((id) => { const g = guests[id]; return {
    id, color: color(g), skin: skin(g), high: (part === "points" ? g.points - g.gain * (1 - counted) : g.points) / most, first: id === leader, away: !seen!.here.includes(id),
    happy: part === "over" ? seen!.order.indexOf(id) < 3 : part === "points" && g.place === 1,
  }; });
  stage.party = part === "over";
  const box = $("floor").getBoundingClientRect();
  if (menu?.visible && lobby) return stage.draw(dt, [], { left: 0, top: innerHeight * 0.3, width: innerWidth, height: innerHeight * 0.6 }, false);
  stage.draw(dt, actors, box.height ? box : { left: 0, top: innerHeight * 0.4, width: innerWidth, height: innerHeight * 0.5 }, part === "over");
  // Next to a law to choose there may be no room for anybody.
  $("labels").hidden = box.height > 0 && box.height < 120;
  tag(actors, counted);
}
requestAnimationFrame(frame);

// For automated tests and debugging in the browser console.
Object.assign(window, { party: { room, state, menu, send, seen: () => seen, round: () => round.frame } });
