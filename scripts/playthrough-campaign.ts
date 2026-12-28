// Plays one whole campaign of Flare for `npm run playthrough`, with every real game in it. See playthrough.ts.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { playerId } from "../core/server/player.ts";
import { rounds } from "../core/server/games.ts";
import { UNIT_IDS } from "../core/shared/finale.ts";
import { LAWS } from "../core/shared/laws.ts";
import { rngFrom } from "../core/shared/random.ts";
import { think } from "../games/flare/bots.ts";
import { CampaignSim } from "../games/flare/campaign-sim.ts";
import { prizes } from "../games/flare/campaign-story.ts";
import { MINDS } from "../games/flare/minds.ts";
import { SIZE } from "../games/flare/map.ts";
import { BUILD } from "../games/flare/rules.ts";
import { GOALS, IDEAS, KINDS } from "../games/flare/spec.ts";
import { ShipSim } from "../games/ship/sim.ts";
import { STEP_SLOW, emptyOutcome, playRound, type Job, type Outcome } from "./playthrough-rounds.ts";

const NAMES = ["Ann", "Ben", "Cas", "Dee", "Eli", "Fay", "Gus", "Hal", "Ivy", "Jan", "Kim", "Lou"];

/** From the lobby to the two winners. People plan like a simple bot, and also tap things that are not allowed. */
export function playCampaign(job: Job): Outcome {
  const rng = rngFrom(job.seed), luck = rngFrom(job.seed + 1e6), began = performance.now(), pick = <T>(list: readonly T[]): T => list[Math.floor(luck() * list.length)], chance = (p: number) => luck() < p;
  const out = emptyOutcome(job.seed);
  out.campaign = true;
  const say = (text: string) => { if (job.log) out.log.push(`${Math.floor(out.seconds / 60)}:${String(Math.floor(out.seconds % 60)).padStart(2, "0")} ${text}`); };
  const wrong = (text: string) => { say(`WRONG: ${text}`); if (out.wrong.length < 8) out.wrong.push(`after ${Math.round(out.seconds / 60)} minutes: ${text}`); };
  const now: { due?: { at: number; id: string; players: Parameters<CampaignSim["onRound"]>[0] }; room: string } = { room: "" };
  const harbour = new ShipSim({ rng: luck });
  const tellShip = (to: string, id: string, what: unknown) => {
    const goods = () => sim.camp!.state.empires.map((e, i) => { const p = sim.state.players.get(sim.state.seats[i]), d = sim.draftOf(sim.people[i].id); return [p?.energy ?? 0, d?.minerals ?? e.minerals, e.science]; }), before = goods();
    sim.onHeard(to, id, to === "ship" && chance(0.8) ? harbour.onSay("flare", id, what) : null);
    goods().forEach((g, i) => {
      const more = g.map((v, k) => v - before[i][k]).filter(Boolean);
      if (!more.length) return;
      if (more.length > 1 || more[0] < 0 || more[0] > 2) wrong(`the ship of ${sim.people[i].name} brought ${more.join(" and ")}`);
      out.gifts += more[0];
    });
  };
  const make = () => new CampaignSim({ rng, rounds, say: tellShip, ask: (order) => {
    const r = playRound(order, rng), game = `${order.game}/${order.mode}`;
    if (order.game === "flare") wrong("Flare was played inside Flare");
    if (r.wrong) wrong(`${game} ${order.level ?? ""} ${order.laws.join(" and ")} ${r.wrong}`);
    out.games.push({ game, laws: order.laws, seconds: r.seconds, dice: !r.players, finale: !!sim.front, winner: r.players?.find((p) => p.place === 1)?.name ?? "", wrong: r.wrong });
    say(`${game}${order.laws.length ? ` with ${order.laws.join(" and ")}` : ""}: ${Math.round(r.seconds)} s, ${r.players ? [...r.players].sort((a, b) => a.place - b.place).map((p) => p.name).join(", ") : "no result"}`);
    now.due = { at: out.seconds + r.seconds, id: order.id, players: (r.players ? { id: order.id, players: r.players } : { id: order.id, failed: true }) as never };
    now.room = order.id;
  } });
  let sim: CampaignSim = make();
  const people = NAMES.slice(0, job.people).map((x) => playerId(`TESTS-${x.toUpperCase().padEnd(5, "2")}`)), nameOf = (id: string) => NAMES[people.indexOf(id)];
  const comeIn = (id: string) => { sim.addPlayer(id, nameOf(id)); sim.enter(id); };
  sim.setBots(0); people.forEach(comeIn);
  for (const id of people) { harbour.addPlayer(id, nameOf(id)); if (chance(0.7)) harbour.order(id, { k: "shake" }); }
  sim.setMode(job.mode); sim.setBots(job.bots); sim.startMatch(); sim.tick(0.01);

  const order = (id: string, o: any): boolean => { const ok = sim.order(id, o), n = (out.orders[o.k] ??= [0, 0]); n[ok ? 0 : 1]++; return ok; };
  const act = new Map(people.map((id) => [id, 0])), away = new Map<string, number>();
  const live = (id: string) => {
    const s = sim.camp!.state, seat = sim.people.findIndex((p) => p.id === id), f = sim.front, other = Math.floor(luck() * s.empires.length), some = (): [string, number] => [pick(KINDS), 1 + Math.floor(luck() * 6)];
    if (s.writer === seat && chance(0.5)) order(id, { k: "law", law: pick(s.cards.length ? s.cards : Object.keys(LAWS)), title: chance(0.5) ? "Because I said so" : "" });
    if (["result", "chapter"].includes(sim.stage) || (f && sim.stage === "finale")) order(id, { k: "go" });
    if (sim.stage === "twist") order(id, { k: "twist", twist: pick(s.offer) });
    if (sim.stage === "finale" && f) for (let n = 0; n < 3; n++) {
      const held = f.state.nodes.map((_, i) => i).filter((i) => f.state.nodes[i].owner === seat), from = held.length && chance(0.9) ? pick(held) : Math.floor(luck() * f.state.nodes.length);
      order(id, { k: "send", from, to: pick(f.state.nodes[from].next.length ? f.state.nodes[from].next : [0]), share: pick([0.5, 1]) });
      order(id, { k: "make", at: from, unit: pick(UNIT_IDS) });
    }
    const d = sim.draftOf(id);
    if (sim.stage !== "plan" || !d || d.locked) return;
    for (const o of [{ k: "learn", idea: pick(Object.keys(IDEAS)) }, { k: "raise", at: pick(sim.camp!.wonderSites(sim.world.board, seat).concat(0)) }, { k: "trade", from: pick(KINDS), to: pick(KINDS), n: 1 }, { k: "goal", goal: pick(Object.keys(GOALS)) },
      { k: "offer", to: other, give: chance(0.5) ? some() : null, want: chance(0.7) ? some() : null, pact: chance(0.2) }, { k: "answer", id: sim.offers.find((x) => x.to === seat)?.id ?? 0, yes: chance(0.5) }, { k: "undo" }]) if (chance(0.2)) order(id, o);
    if (chance(0.01)) order(id, { k: "break", with: other });
    for (let n = 0; n < 12; n++) { const o = think(sim.worldOf(d), seat + 1, d.energy, MINDS.quick, luck, -1, 0.1); if (!o || !order(id, o)) { if (chance(0.6)) order(id, { k: "end" }); return; } }
  };

  let stage = "", since = 0;
  const bad = (v: unknown, path = ""): string => typeof v === "number" ? (Number.isFinite(v) ? "" : path) : v && typeof v === "object" ? Object.entries(v).map(([k, x]) => bad(x, `${path}.${k}`)).find(Boolean) ?? "" : "";
  while (sim.camp && sim.stage !== "over" && out.seconds < 3600 * 40) {
    const s = sim.camp.state, dt = sim.stage === "play" ? 0.5 : STEP_SLOW, at = `${sim.stage} ${s.chapter}.${s.turn}`;
    if (at !== stage) {
      stage = at; since = 0;
      say(`${at}  ${s.empires.map((e, i) => `${sim.people[i].name} ${sim.camp!.owned(sim.world.board, i).length}/${Math.round(e.stars)}`).join("  ")}`);
      const hole = bad(s, "campaign") || (sim.front ? bad(sim.front.state, "front") : "");
      if (hole) wrong(`${hole} is not a number`);
      s.empires.forEach((e, i) => { if (Math.min(e.minerals, e.science, e.stars) < 0) wrong(`${sim.people[i].name} has less than nothing`); if (sim.camp!.owned(sim.world.board, i).length < 1) wrong(`${sim.people[i].name} has no system left`); });
      const { owner, build } = sim.world.board, homes = Array.from({ length: SIZE }, (_, i) => i).filter((i) => build[i] & BUILD.CORE).map((i) => owner[i]).sort((x, y) => x - y);
      if (homes.join() !== s.empires.map((_, i) => i + 1).join()) wrong(`the Capitals belong to ${homes.join()}`);
      if (new Set(sim.people.map((p) => p.id)).size !== sim.people.length || JSON.stringify(sim.story.ids) !== JSON.stringify(sim.people.map((p) => p.id))) wrong("the graph has other people than the campaign");
      // The server can stop at any moment. Then everything goes on from the file.
      if (job.people && sim.stage !== "play" && chance(0.05)) {
        const kept = JSON.parse(JSON.stringify({ now: (sim as any).snapshot(), old: null })), before = JSON.stringify(s);
        sim = make(); sim.restore(kept); people.filter((p) => !away.has(p)).forEach(comeIn);
        out.restarts++; now.due = undefined; now.room = "";
        say("the server starts again");
        if (JSON.stringify(sim.camp!.state) !== before) wrong(`the campaign is different after a restart in ${at}`);
        continue;
      }
    }
    const kind = sim.stage;
    since += dt; out.seconds += dt; out.stages[kind] = (out.stages[kind] ?? 0) + dt;
    if (since > (kind === "wait" ? 3600 : 900)) { wrong(`nothing happens any more in ${at}`); break; }
    if (now.room) { sim.onRound({ id: now.room, room: "here" }); now.room = ""; }
    if (now.due && out.seconds >= now.due.at) { const d = now.due; now.due = undefined; sim.onRound(d.players); }
    for (const id of people) {
      const back = away.get(id);
      if (back !== undefined) { if (out.seconds > back) { away.delete(id); comeIn(id); say(`${nameOf(id)} is back`); } continue; }
      if (out.seconds < act.get(id)!) continue;
      act.set(id, out.seconds + 3 + luck() * 10);
      live(id);
      if (chance(0.0015)) { away.set(id, out.seconds + 30 + luck() * 900); if (chance(0.5)) sim.removePlayer(id); else sim.leaveMatch(id); say(`${nameOf(id)} walks away`); }
    }
    sim.tick(dt);
  }
  if (sim.camp && sim.stage === "over") {
    const s = sim.camp.state, t = sim.story, who = sim.people.map((p) => p.id), heard = harbour.loot.ledger.heard;
    if (job.people && !heard.length) wrong("the ship never heard about a chapter");
    if (new Set(heard).size !== harbour.loot.ledger.waiting.length) wrong("a chapter came to the ship twice");
    out.wonder = Object.values(s.wonders).reduce((a, n) => a + n, 0);
    out.twice = s.emperor === s.standing;
    out.winner = sim.people[s.emperor].name + (out.twice ? "" : ` and ${sim.people[s.standing].name}`);
    say(`over: ${sim.state.winner}`);
    if (job.save) { mkdirSync(join(job.save, "flare"), { recursive: true }); writeFileSync(join(job.save, "flare", "match.json"), JSON.stringify({ now: (sim as any).snapshot(), old: null })); }
    out.size = sim.state.campaign!.length;
    out.prizes = prizes(t, who, (g) => rounds[g.split("/")[0]]?.[g.split("/")[1]]?.name ?? g);
    for (const p of out.prizes) say(`${p.icon} ${sim.people[who.indexOf(p.id)].name}, ${p.title}: ${p.text}`);
    if (t.systems.length !== t.rounds.length + 1 || t.stars.length !== t.systems.length) wrong("the graphs have a different length");
    if (s.empires.some((e, i) => Math.abs(e.stars - t.stars.at(-1)![i]) > 0.06)) wrong("the graph of the stars ends somewhere else");
    if (sim.front!.state.crowns.some((v, i) => Math.abs(v - t.crowns.at(-1)![i]) > 0.06)) wrong("the graph of the last battle ends somewhere else");
    if (who.some((id) => !out.prizes.some((p) => p.id === id))) wrong("somebody has no prize");
    if (/NaN|undefined|Infinity|null/.test(JSON.stringify([t, out.prizes]))) wrong("a prize or a graph has a number that is none");
    // Everything comes along once before anything comes back.
    for (const big of [false, true]) {
      const all = Object.entries(rounds).flatMap(([id, modes]) => (id === "flare" ? [] : Object.keys(modes).filter((m) => !!modes[m].big === big).map((m) => `${id}/${m}`))), played = all.map((g) => t.games.filter((x) => x.game === g).length);
      if (played.reduce((a, n) => a + n, 0) >= all.length && played.includes(0)) wrong(`never played ${all.filter((_, i) => !played[i]).join(", ")}`);
    }
  } else if (!out.wrong.length) wrong(`never ended, in ${stage}`);
  out.took = performance.now() - began;
  return out;
}
