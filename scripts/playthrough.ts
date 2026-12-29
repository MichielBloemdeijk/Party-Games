// npm run playthrough [wars]: plays whole wars with every real game in them, without a screen, a server or a clock, on most processor cores.
import { availableParallelism } from "node:os";
import { Worker, isMainThread, parentPort } from "node:worker_threads";
import { WarSim } from "../games/war/sim.ts";
import { BUILDINGS, GOALS, LAWS } from "../games/war/spec.ts";
import { IDEA_IDS, PLANS, WONDER_IDS } from "../games/war/deck.ts";
import { UNIT_IDS } from "../games/war/finale.ts";
import { KINDS } from "../games/war/map.ts";
import { defaultContent } from "../games/war/library.ts";
import { ShipSim } from "../games/ship/sim.ts";
import { allGames, rounds } from "../core/server/games.ts";
import { defaultContent as flareContent } from "../games/flare/library.ts";
import { prizes, type Story } from "../games/war/story.ts";
import { rngFrom } from "../core/shared/random.ts";
import type { PlayerResult } from "../core/shared/result.ts";
import { longRun } from "../core/arena/progress.ts";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { playerId } from "../core/server/player.ts";
import { playCampaign } from "./playthrough-campaign.ts";
import { STEP_SLOW as SLOW, emptyOutcome, load, playRound, type Job, type Outcome, type Played } from "./playthrough-rounds.ts";

const HELP = `npm run playthrough [wars] [anything below, in any order]

  Without anything below it also plays one campaign of Flare for every six wars.

  24            how many wars to play. This is also the number if you leave it out
  mode=every    how long a war is: ${Object.keys(defaultContent().modes).join(", ")}
  campaign      play campaigns of Flare, not wars. Then mode is ${Object.keys(flareContent().modes).filter((m) => flareContent().modes[m].chapters).join(" or ")}
  level=...     ${Object.keys(defaultContent().levels).join(" or ")}
  people=4      how many of the players act like people: they build, trade, write laws, walk away and come back
  bots=4        how many are bots
  seed=1        the first war has this number, the next one a number higher. The same number is always the same war
  threads=4     use only so many processor cores. Normally it takes three quarters of them
  log           tell what happens, step by step. Handy with one war
  save=folder   keep how the last war ended. Start the games with SAVE_DIR=folder to look at it. The code TESTS-ANN22 makes you the first person, TESTS-BEN22 the second

It says how far it is, and shows the results so far after half a minute, then up to every two minutes, and when you stop it.
Stop it whenever you like: the same command goes on from there. With log or save it starts again.`;

/** A whole war, from the lobby to the winner. */
function playWar(job: Job): Outcome {
  const rng = rngFrom(job.seed), began = performance.now(), pick = <T>(list: readonly T[]): T => list[Math.floor(rng() * list.length)], chance = (p: number) => rng() < p;
  const out = emptyOutcome(job.seed);
  const say = (text: string) => { if (job.log) out.log.push(`${Math.floor(out.seconds / 60)}:${String(Math.floor(out.seconds % 60)).padStart(2, "0")} ${text}`); };
  const wrong = (text: string) => { say(`WRONG: ${text}`); if (out.wrong.length < 8) out.wrong.push(`after ${Math.round(out.seconds / 60)} minutes: ${text}`); };
  /** The round that is being played, and when its result comes in. */
  const now: { due?: { at: number; id: string; players: PlayerResult[] | null }; room: string } = { room: "" };
  // The real ships, with luck of their own. Sometimes that game is not running.
  const luck = rngFrom(job.seed + 1e6), harbour = new ShipSim({ rng: luck }), brought = new Set<string>();
  const tellShip = (to: string, id: string, what: unknown) => {
    const { sides, rules } = sim.war!.state, before = sides.map((x) => ({ ...x.goods }));
    sim.onHeard(to, id, to === "ship" && luck() < 0.8 ? harbour.onSay("war", id, what) : null);
    sides.forEach((x, i) => {
      const more = KINDS.map((k) => x.goods[k] - before[i][k]).filter(Boolean), key = `${id} ${i}`;
      if (!more.length) return;
      if (more.length > 1 || more[0] < 0 || more[0] > rules.shipGift || !rules.economy || brought.has(key)) wrong(`the ship of ${sim.nameOf(i)} brought ${more.join(" and ")}`);
      brought.add(key); out.gifts += more[0];
      say(`the ship of ${sim.nameOf(i)} brought ${more[0]}`);
    });
  };
  const make = (): WarSim => new WarSim({ rng, rounds, say: tellShip, ask: (order) => {
    const r = playRound(order, rng), game = `${order.game}/${order.mode}`;
    if (r.wrong) wrong(`${game} ${order.level ?? ""} ${order.laws.join(" and ")} ${r.wrong}`);
    out.games.push({ game, laws: order.laws, seconds: r.seconds, dice: !r.players, finale: !!sim.front, winner: r.players?.find((p) => p.place === 1)?.name ?? "", wrong: r.wrong });
    say(`${game}${order.laws.length ? ` with ${order.laws.join(" and ")}` : ""}: ${Math.round(r.seconds)} s, ${r.players ? [...r.players].sort((a, b) => a.place - b.place).map((p) => p.name).join(", ") : "no result"}`);
    now.due = { at: out.seconds + r.seconds, id: order.id, players: r.players };
    now.room = order.id;
  } });
  let sim = make();
  const names = ["Ann", "Ben", "Cas", "Dee", "Eli", "Fay", "Gus", "Hal", "Ivy", "Jan", "Kim", "Lou"], people = names.slice(0, job.people).map((x) => playerId(`TESTS-${x.toUpperCase().padEnd(5, "2")}`));
  /** Whoever is still here lets a bot play for somebody who walked away. */
  const lend = (id: string) => {
    const host = people.find((p) => !away.has(p)), p = host && sim.state.players.get(host);
    if (!p) return;
    p.host = true;
    if (sim.order(host, { k: "stand", id })) say(`a bot plays for ${names[people.indexOf(id)]}`);
  };
  const comeIn = (id: string) => { sim.addPlayer(id, names[people.indexOf(id)]); sim.enter(id); };
  sim.setMode(job.mode); sim.setLevel(job.level); sim.toLobby();
  people.forEach(comeIn);
  for (const id of people) { harbour.addPlayer(id, names[people.indexOf(id)]); if (luck() < 0.7) harbour.order(id, { k: "shake" }); }
  sim.setBots(job.bots);
  sim.startMatch();

  const order = (id: string, o: any) => { const ok = sim.order(id, o), n = (out.orders[o.k] ??= [0, 0]); n[ok ? 0 : 1]++; return ok; };
  const act = new Map(people.map((id) => [id, 0])), away = new Map<string, number>();
  /** What somebody does now and then. Also things that are not allowed, because people tap everything. */
  const live = (id: string) => {
    const war = sim.war!, s = war.state, side = war.sideOf(id), own = war.owned(side), planet = own.length && chance(0.7) ? pick(own) : Math.floor(rng() * s.planets.length), f = sim.front;
    if (s.writer === id && chance(0.5)) order(id, { k: "law", law: pick(s.cards.length ? s.cards : Object.keys(LAWS)), title: chance(0.5) ? "Because I said so" : "" });
    if (["result", "chapter"].includes(sim.stage) || (f && sim.stage === "finale") || (sim.stage === "choose" && !sim.go.has(id) && chance(0.3))) order(id, { k: "go" });
    if (sim.stage === "twist") order(id, { k: "twist", twist: pick(s.offer) });
    if (sim.stage === "finale" && f) for (let n = 0; n < 3; n++) {
      const held = f.state.nodes.map((_, i) => i).filter((i) => f.state.nodes[i].owner === side), from = held.length && chance(0.9) ? pick(held) : Math.floor(rng() * f.state.nodes.length);
      order(id, { k: "send", from, to: pick(f.state.nodes[from].next.length ? f.state.nodes[from].next : [0]), share: pick([0.25, 0.5, 1]) });
      order(id, { k: "make", planet: from, unit: pick(UNIT_IDS) });
    }
    if (sim.stage !== "choose") return;
    const other = Math.floor(rng() * s.sides.length), some = () => [pick(KINDS), 1 + Math.floor(rng() * 4)];
    for (const o of [{ k: "fleet" }, { k: "palace" }, { k: "build", planet, what: pick(Object.keys(BUILDINGS)) }, { k: "raise", planet, what: pick(WONDER_IDS) }, { k: "learn", idea: pick(chance(0.8) && s.sides[side].cards.length ? s.sides[side].cards : IDEA_IDS) }, { k: "shuffle" }, { k: "trade", from: pick(KINDS), to: pick(KINDS), n: 1 },
      { k: "leader", leader: pick(s.sides[side].leaders) }, { k: "plan", plan: pick([...Object.keys(PLANS), ""]), foe: other }, { k: "event", n: Math.floor(rng() * 3) }, { k: "vote", yes: chance(0.5) }, { k: "befriend", planet: pick(war.reach(side)) ?? planet }, { k: "goal", goal: pick(Object.keys(GOALS)) }, { k: "offer", to: other, give: chance(0.5) ? some() : null, want: chance(0.7) ? some() : null, pact: chance(0.2), route: chance(0.2) }, { k: "gate", planet }, { k: "answer", id: Math.floor(rng() * 50), yes: chance(0.5) }]) if (chance(0.25)) order(id, o);
    if (chance(0.3)) order(id, { k: "escort", planet: pick(war.reach(side)) ?? planet });
    if (chance(0.3)) order(id, { k: "fly", fleet: Math.floor(rng() * 3), to: pick([-1, ...war.reach(side)]) });
    if (!(id in s.choices) && chance(0.4)) { const r = war.reach(side); order(id, { k: "choose", planet: r.length && chance(0.95) ? pick(r) : planet }); }
  };

  let stage = "", since = 0, same = 0, spot = "";
  const bad = (v: unknown, path = ""): string => typeof v === "number" ? (Number.isFinite(v) ? "" : path) : v && typeof v === "object" ? Object.entries(v).map(([k, x]) => bad(x, `${path}.${k}`)).find(Boolean) ?? "" : "";
  while (sim.war && sim.stage !== "over" && out.seconds < 3600 * 40) {
    const war = sim.war, s = war.state, dt = sim.stage === "play" ? 0.5 : SLOW;
    if (sim.stage !== stage) {
      const step = `${sim.stage} ${s.chapter}.${s.turn}`;
      stage = sim.stage; since = 0;
      say(`${step}  ${s.sides.map((x, i) => `${sim.nameOf(i)} ${war.owned(i).length}/${Math.round(x.stars)}`).join("  ")}`);
      const hole = bad(s, "war") || (sim.front ? bad(sim.front.state, "front") : "");
      if (hole) wrong(`${hole} is not a number`);
      for (const [i, x] of s.sides.entries()) for (const k of KINDS) if (x.goods[k] < 0 || x.goods[k] > s.rules.gives.store) wrong(`${sim.nameOf(i)} has ${x.goods[k]} ${k}`);
      // The server can stop at any moment. Then everything goes on from the file.
      if (job.people && stage !== "play" && stage !== "over" && chance(0.03)) {
        const kept = JSON.parse(JSON.stringify({ now: (sim as any).snapshot(), old: null })), before = JSON.stringify(s), id = sim.matchId;
        sim = make(); sim.matchId = id; sim.restore(kept); people.filter((p) => !away.has(p)).forEach(comeIn);
        out.restarts++; now.due = undefined; now.room = "";
        say("the server starts again");
        if (JSON.stringify({ ...sim.war!.state, choices: 0, sides: 0 }) !== JSON.stringify({ ...JSON.parse(before), choices: 0, sides: 0 })) wrong(`the war is different after a restart in ${stage}`);
        continue;
      }
    }
    since += dt; out.seconds += dt; out.stages[stage] = (out.stages[stage] ?? 0) + dt;
    if (since > (stage === "wait" ? 3600 : stage === "finale" ? 700 : 600)) { wrong(`nothing happens any more in ${stage}`); break; }
    if (now.room) { sim.onRound({ id: now.room, room: "here" }); now.room = ""; }
    if (now.due && out.seconds >= now.due.at) { const d = now.due; now.due = undefined; sim.onRound(d.players ? { id: d.id, players: d.players } : { id: d.id, failed: true }); }
    for (const id of people) {
      const back = away.get(id);
      if (back !== undefined) { if (out.seconds > back) { away.delete(id); comeIn(id); say(`${names[people.indexOf(id)]} is back`); } else if (luck() < 0.005) lend(id); continue; }
      if (out.seconds < act.get(id)!) continue;
      act.set(id, out.seconds + 2 + rng() * 8);
      live(id);
      if (chance(0.0015)) { away.set(id, out.seconds + 30 + rng() * 900); sim.removePlayer(id); say(`${names[people.indexOf(id)]} walks away`); }
    }
    sim.tick(dt);
    spot = stage; same++;
  }
  if (sim.stage === "over") {
    const w = sim.war!.state;
    if (job.people && !harbour.loot.ledger.heard.length) wrong("the ship never heard about a chapter");
    if (new Set(harbour.loot.ledger.heard).size !== harbour.loot.ledger.waiting.length) wrong("a chapter came to the ship twice");
    out.wonder = w.planets.reduce((a, p) => a + p.wonder, 0);
    out.winner = sim.nameOf(w.emperor) + (w.standing === w.emperor ? "" : ` and ${sim.nameOf(w.standing)}`);
    say(`over: ${sim.state.winner}`);
    if (job.save) { mkdirSync(join(job.save, "war"), { recursive: true }); writeFileSync(join(job.save, "war", "match.json"), JSON.stringify({ now: (sim as any).snapshot(), old: null })); }
    // What the graphs at the end show has to be the same as what happened.
    const t: Story = sim.story, who = Object.keys(sim.people), turns = t.games.filter((g) => g.turn).length;
    out.size = sim.state.war.length;
    out.prizes = prizes(t, who, (id) => t.hoard[sim.war!.sideOf(id)] ?? 0, (g) => rounds[g.split("/")[0]]?.[g.split("/")[1]]?.name ?? g);
    for (const p of out.prizes) say(`${p.icon} ${sim.people[p.id].name}, ${p.title}: ${p.text}`);
    if (t.planets.length !== turns + 1) wrong(`the graph has ${t.planets.length} points for ${turns} turns`);
    if (sim.war!.state.sides.some((x, i) => Math.abs(x.stars - t.stars.at(-1)![i]) > 0.06)) wrong("the graph of the stars ends somewhere else");
    if (JSON.stringify([...t.ids].sort()) !== JSON.stringify([...who].sort())) wrong("the graph has other people than the war");
    if (sim.front!.state.crowns.some((v, i) => Math.abs(v - t.crowns.at(-1)![i]) > 0.06)) wrong("the graph of the last battle ends somewhere else");
    if (who.some((id) => !out.prizes.some((p) => p.id === id))) wrong("somebody has no prize");
    if (/NaN|undefined|Infinity/.test(JSON.stringify([t, out.prizes]))) wrong("a prize or a graph has a number that is none");
  } else if (!out.wrong.length) wrong(`never ended, in ${spot} after ${same} steps`);
  // The promise of this length.
  if (job.mode === "every") for (const g of allGames.flatMap((id) => Object.entries(rounds[id]).filter(([, m]) => !m.big).map(([m]) => `${id}/${m}`))) if (!out.games.some((x) => x.game === g)) wrong(`${g} did not come along`);
  out.took = performance.now() - began;
  return out;
}

if (!isMainThread && parentPort) {
  await load();
  const port = parentPort;
  port.on("message", (job: Job) => {
    try { port.postMessage(job.campaign ? playCampaign(job) : playWar(job)); }
    catch (e) { port.postMessage({ ...emptyOutcome(job.seed), campaign: job.campaign, wrong: [`crash: ${(e as Error).stack?.split("\n").slice(0, 4).map((l) => l.trim().replace(/\(.*\/party[^/]*\//, "(")).join(" ")}`] } satisfies Outcome); }
  });
  port.postMessage("ready");
} else {
  const words = process.argv.slice(2), opt: Record<string, string> = {};
  for (const w of words) {
    const [, name, value] = /^(mode|level|people|bots|seed|save|threads)=(.+)$/.exec(w) ?? [];
    if (/^\d+$/.test(w)) opt.wars = w; else if (w === "log" || w === "campaign") opt[w] = "yes"; else if (name) opt[name] = value; else { console.log(HELP); process.exit(/help$/.test(w) ? 0 : 1); }
  }
  const only = !!opt.campaign, c = only ? flareContent() : defaultContent(), mode = opt.mode ?? (only ? "evening" : "every"), level = opt.level ?? Object.keys(c.levels)[0];
  if (!c.modes[mode] || !c.levels[level] || (only && !(c.modes[mode] as { chapters?: number }).chapters)) { console.log(HELP); process.exit(1); }
  const count = Number(opt.wars ?? (only ? 8 : 24)), first = Number(opt.seed ?? 1), extra = words.every((w) => /^(threads=)?\d+$/.test(w)) ? Math.floor(count / 6) : 0;
  const jobs = Array.from({ length: count }, (_, i): Job => ({ seed: first + i, mode, level, people: Number(opt.people ?? 4), bots: Number(opt.bots ?? 4), log: !!opt.log, save: i === count - 1 ? opt.save : undefined, campaign: only }));
  // These take longest, so they go first.
  jobs.unshift(...Array.from({ length: extra }, (_, i): Job => ({ seed: i + 1, mode: "evening", level: "", people: 4, bots: 4, log: false, campaign: true })));
  const began = performance.now(), size = Math.max(1, Math.floor(Number(opt.threads) || availableParallelism() * 0.75));
  const play = (list: Job[], each: (n: number, o: Outcome) => void) => new Promise<Outcome[]>((ok, fail) => {
    const all: Outcome[] = [];
    let next = 0, done = 0;
    for (let i = 0; i < Math.min(size, list.length); i++) {
      let n = -1;
      const w = new Worker(new URL(import.meta.url));
      w.on("error", fail);
      w.on("message", (m: Outcome | "ready") => {
        if (m !== "ready") { all[n] = m; for (const l of m.log) console.log(l); each(n, m); if (++done === list.length) ok(all); }
        if (next < list.length) w.postMessage(list[n = next++]); else void w.terminate();
      });
    }
  });
  const sum = (list: number[]) => list.reduce((a, b) => a + b, 0), n = (v: number, d = 0) => v.toFixed(d).padStart(6);
  const report = (what: string, name: string, list: Outcome[]): string => {
    const lines: string[] = [], tell = (...parts: string[]) => lines.push(parts.join(" ")), took = (performance.now() - began) / 1000, wars = list.length, seconds = sum(list.map((o) => o.seconds));
    const games = new Map<string, Played[]>();
    for (const g of list.flatMap((o) => o.games)) games.set(g.game, [...(games.get(g.game) ?? []), g]);
    tell(`\n${wars} ${what} (${name}), ${(seconds / 3600).toFixed(1)} hours of play in ${took.toFixed(0)} seconds. One is ${Math.round(seconds / 60 / wars)} minutes for people, and took ${(sum(list.map((o) => o.took)) / wars / 1000).toFixed(1)} seconds here.\n`);
    tell("game                        played  seconds  longest  with a law");
    for (const [g, rows] of [...games].sort()) tell(g.padEnd(26), n(rows.length), " ", n(sum(rows.map((x) => x.seconds)) / rows.length), " ", n(Math.max(...rows.map((x) => x.seconds))), "    ", n(rows.filter((x) => x.laws.length).length));
    tell(`\nminutes for each: ${Object.entries(list.reduce((a, o) => { for (const [k, v] of Object.entries(o.stages)) a[k] = (a[k] ?? 0) + v / 60 / wars; return a; }, {} as Record<string, number>)).map(([k, v]) => `${k} ${v.toFixed(1)}`).join(", ")}`);
    const orders: Record<string, [number, number]> = {};
    for (const o of list) for (const [k, [a, b]] of Object.entries(o.orders)) { const x = (orders[k] ??= [0, 0]); x[0] += a; x[1] += b; }
    tell(`orders done/refused: ${Object.entries(orders).map(([k, [a, b]]) => `${k} ${a}/${b}`).join(", ")}`);
    tell(`restarts of the server: ${sum(list.map((o) => o.restarts))}, parts of wonders: ${sum(list.map((o) => o.wonder))}, brought by ships: ${sum(list.map((o) => o.gifts))}`);
    const won: Record<string, number> = {};
    for (const p of list.flatMap((o) => o.prizes)) won[p.title] = (won[p.title] ?? 0) + 1;
    tell(`prizes: ${Object.entries(won).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join(", ")}. The end is at most ${Math.round(Math.max(...list.map((o) => o.size)) / 1000)} kB`);
    const broken = list.filter((o) => o.wrong.length).sort((a, b) => a.seed - b.seed);
    for (const o of broken) tell(`\nNumber ${o.seed} of the ${what} (npm run playthrough 1 ${o.campaign ? "campaign " : ""}seed=${o.seed} log):\n  ${o.wrong.join("\n  ")}`);
    tell(broken.length ? `\n${broken.length} of ${wars} ${what} had something wrong` : `\nAll ${wars} ${what} went well`);
    return lines.join("\n");
  };
  const show = (all: Outcome[]) => ([["wars", c.modes[mode].name, all.filter((o) => !o.campaign)], ["campaigns", only ? c.modes[mode].name : flareContent().modes.evening.name, all.filter((o) => o.campaign)]] as [string, string, Outcome[]][])
    .filter(([, , l]) => l.length).map(([what, name, l]) => report(what, name, l)).join("\n");
  // Every game takes part, so a change to any of them means playing again.
  const all = await longRun<Job, Outcome>("war", jobs, { play, show: (_, l) => show(l), code: ["games", "core/server", "scripts"], fresh: !!(opt.log || opt.save), what: only ? "campaigns" : extra ? "wars and campaigns" : "wars" });
  console.log(show(all));
  process.exit(all.some((o) => o.wrong.length) ? 1 : 0);
}
