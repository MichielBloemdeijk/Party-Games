import { constants, copyFileSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { CloseCode, Room, ServerError, type AuthContext, type Client } from "@colyseus/core";
import { MAX_PLAYERS, TICK_RATE } from "../shared/config.ts";
import type { Achievements, Earned, Progress } from "../shared/achievements.ts";
import type { RivalNews } from "../shared/rivals.ts";
import type { GameStats } from "../shared/stats.ts";
import type { ContentOp, Store } from "../shared/store.ts";
import type { Game, GameDef, GameInfo, TVCue } from "../shared/game.ts";
import { PRACTICE, type Profile } from "../shared/match.ts";
import { AFK, DOZED, REPLACED, RESUME_SECONDS } from "../shared/config.ts";
import type { News, Report } from "../shared/result.ts";
import type { RoundOrder, RoundReport } from "../shared/round.ts";
import { cleanPlan, nextOf, readPlan, type Planned } from "../shared/plan.ts";
import { splitName } from "../shared/split.ts";
import { describe } from "../shared/trouble.ts";
import { isThisPc } from "./address.ts";
import { rounds, tables } from "./games.ts";
import { isWhen, knows, learn, readWhen, remember, writeWhen } from "./knowing.ts";
import { cleanName } from "../shared/login.ts";
import { isPlayerId, playerId } from "./player.ts";
import { Tally } from "./tally.ts";
import { Watcher } from "./watcher.ts";

/** One entry per running game. */
export const live = new Map<string, () => GameInfo>();
/** The names of the modes of every running game. */
export const modesOf = new Map<string, () => Record<string, string>>();
/** Where results and players go. Without a front door, as in tests, nowhere. */
export const outbox = { send: (_r: Report): void => {} };
/** Where a game asks for a round of another game. Filled in by app.ts. */
export const ask = { send: (_from: string, _order: RoundOrder): void => {} };
/** The games that ask for rounds, and how they hear about them. */
export const askers = new Map<string, (r: RoundReport) => void>();

/** Where a game says something to another game, also filled in by app.ts, and the games that can hear it. */
export const mouth = { say: (_from: string, _to: string, _id: string, _what: unknown): void => {} };
export const ears = new Map<string, Pick<Game<unknown>, "onSay" | "onHeard">>();

const listeners = new Map<string, (n: Exclude<News, RivalNews>) => void>();
/** A game can have several rounds in flight at once. */
const duels = new Map<string, (n: RivalNews) => void>();
/** The answer of the front door: somebody earned something, or moved up on the leaderboard. */
export const hear = (n: News): void => {
  if (n.k === "rival") return duels.get(n.room)?.(n);
  if (n.k === "knows") for (const f of students) f(n);
  if (n.k === "when") { for (const f of clocks) f(n.when); return; }
  listeners.get(n.game)?.(n);
};
/** Every room that says when to practise. */
const clocks = new Set<(when: string) => void>();
/** Every room where somebody may have to practise, also those of a single round. */
const students = new Set<(n: Extract<News, { k: "knows" }>) => void>();

/** After losing the connection or reloading, the host has this many ms to come back and still be the host. */
const HOST_GRACE = 8000;
/** Somebody who loses the connection during a match stays in it for this many seconds, so they can come back as if nothing happened. */
const AWAY = 15;
/** Every so many ms the server asks a browser if it is still there. After this many questions without an answer it closes the connection. */
export const PING = { every: 3000, missed: 4 };
/** Why a connection ended, for the window of the server. */
function reason(c: Client, code?: number): string {
  if (code === DOZED) return "was away for too long, so they left the lobby";
  if (code === CloseCode.MAY_TRY_RECONNECT) return "lost the connection: their browser went offline";
  if (code === CloseCode.ABNORMAL_CLOSURE) return `lost the connection: ${((c.ref as { pingCount?: number }).pingCount ?? 0) >= PING.missed ? `no answer for ${(PING.every * PING.missed) / 1000} seconds` : "it broke"}`;
  if (code === CloseCode.WITH_ERROR) return "was sent away: an error, or too many messages";
  if (code === CloseCode.CONSENTED || code === CloseCode.NORMAL_CLOSURE || code === CloseCode.GOING_AWAY || code === CloseCode.NO_STATUS_RECEIVED) return "left or reloaded the page";
  return `left with code ${code}`;
}
/** What people have to do many times is saved every so many seconds, because a round of Practice never ends. */
const SAVE_EVERY = 5;
/** Ending a match after less than this many seconds of playing is not worth mentioning. */
const JUST_BEGUN = 30;
/** Long enough for the next TV poll and a cut to the action. */
const ON_AIR_MS = 7000;
const nth = (n: number) => `${n}${["th", "st", "nd", "rd"][Math.floor(n / 10) % 10 === 1 ? 0 : n % 10] ?? "th"}`;

function readSaved<C>(store: Store<C>, file: string): C {
  try {
    if (existsSync(file)) return store.loadContent(JSON.parse(readFileSync(file, "utf8")));
  } catch (e) {
    console.warn(`Could not read ${file}, using the built-in content.`, e);
  }
  return store.defaultContent();
}

const nameOr = (n: unknown) => cleanName(n) || "Player";

const codeOf = (o?: JoinOptions): string => (typeof o?.uid === "string" ? o.uid.trim().slice(0, 40) : "");

export interface MatchSettings { mode?: string; level?: string; /** How people are divided, see core/shared/split.ts. */ split?: number; botCount?: number; /** The bot that has to go, when there are fewer. */ out?: string; botMode?: string; botLevel?: string; openAdmin?: boolean; restart?: boolean; start?: boolean; lobby?: boolean; /** When to practise. */ practice?: string; /** The game chooses the place. */ random?: boolean; /** Several matches after each other, see core/shared/plan.ts. */ plan?: Planned[]; /** Which of those everybody sees now. */ turn?: number }
interface JoinOptions extends Profile { uid?: string; /** Only looks, for a big screen. */ watch?: boolean; /** The colour of the page that somebody visits from. */ tint?: number; /** How people were divided in the game that everybody came from. */ split?: number }
/** What a player gets back when they return to the same match later than that. */
interface Remembered { match: number; wins: number; kos: number; falls: number; team: number; inGame: boolean; seat?: number }

/** `saveFile` is where edits made in the console go, as differences from the built-in library. */
export function createRoom<C, F>(game: string, def: GameDef<C, F>, saveFile: string, achievements: Achievements = {}, stats?: GameStats) {
  /** What you practise at a table of a game counts for the game itself too. */
  const lesson = tables[game] ?? game;
  return class GameRoom extends Room {
    // MAX_PLAYERS is checked in onAuth. The spare places let somebody back in before the server has noticed that they were gone.
    maxClients = MAX_PLAYERS * 2;
    autoDispose = false;
    // Playing takes 60 a second. After a bad moment on a phone, everything from the last 10 seconds or more can arrive at once.
    maxMessagesPerSecond = 1500;
    fx: F[] = [];
    private actionUntil = 0;
    watcher = new Watcher(achievements, def.store);
    tally = new Tally(stats, def.store);
    /** The last match that somebody won. */
    decided = -1;
    /** A match of a plan just ended, and the next one starts by itself. */
    goingOn = false;
    /** What people earned in this round and saw already. */
    shown: Earned[] = [];
    /** The front door did not confirm these yet. */
    popped = new Set<string>();
    /** Seconds since what people do many times was saved. */
    unsaved = 0;
    sim = def.create({ content: readSaved(def.store, saveFile), emit: (f) => { this.fx.push(f); this.watch(f as { k: string }); }, note: (f) => this.watch(f, false), tell: (id, type, data) => this.clients?.find((c) => this.idOf(c) === id)?.send(type, data), ask: (order) => ask.send(game, order), say: (to, id, what) => mouth.say(game, to, id, what), rounds });
    state = this.sim.state as any;
    hostId = "";
    /** The host who just left. */
    lastHost = { id: "", at: 0 };
    /** Seconds without anybody here. */
    empty = 0;
    /** Which player belongs to which connection. */
    ids = new Map<string, string>();
    /** People without a connection who are still in the match, with the seconds they have left. */
    away = new Map<string, number>();
    remembered = new Map<string, Remembered>();
    silent = new Map<string, number>();
    /** Session ids waiting for their socket to come back, still in the game with idle controls, and since when. */
    resuming = new Map<string, number>();
    /** Displays have no identity, seat or input. Only those that need more than the public state subscribe. */
    private screens = new Map<string, (() => void) | null>();
    /** By session: when somebody last touched their page, and since when it is out of sight, or 0. Only pages that tell this are in it. */
    awake = new Map<string, { seen: number; hidden: number }>();
    /** The phase and the second in which `lookAround` was here last. */
    looked = { phase: "", at: 0 };
    saveTimer?: NodeJS.Timeout;

    inputs = this.defineInput(def.input as any, {
      bufferMaxSize: 16,
      sanitize: def.sanitize as any,
    });

    onCreate() {
      this.state.joinUrl = process.env.JOIN_URL ?? "";
      this.announce();
      this.rehearse();
      if (!def.levelsAreRules && Object.keys(this.sim.content.levels as object).length > 1) this.state.random = process.env.SAME_PLACE ? "off" : "on";
      if (!def.evening) this.state.plan = "[]";
      if (stats) {
        this.tally.onRival = (by, id, what) => {
          if (!def.quiet) outbox.send({ k: "rival", room: this.roomId, game, mode: this.state.mode, by, id, what });
        };
        duels.set(this.roomId, (n) => {
          for (const c of this.clients) {
            const me = this.ids.get(c.sessionId);
            if (me === n.by || me === n.id) c.send("rival", n);
          }
        });
      }
      this.sim.onResult = (result) => {
        this.decided = this.sim.matchId;
        const plan = readPlan(this.state.plan);
        if (plan[this.state.planIndex]) { plan[this.state.planIndex].won = this.state.winner.replace(/^Draw$| wins? .*/, "").slice(0, 40) || "Nobody"; this.state.plan = JSON.stringify(plan); this.goingOn = true; }
        outbox.send({ k: "match", game, tuned: Object.keys(def.store.diffContent(this.sim.content)).length > 0, result, tally: this.tally.result(result, this.sim) });
        this.watcher.result(result, this.sim);
      };
      this.sim.onBell = (now) => {
        if (now === "start") { this.actionUntil = 0; this.tally.start(this.sim); this.shown = []; return this.progress(this.watcher.start(this.sim)); }
        const list = this.watcher.end();
        if (this.shown.length) this.broadcast("earned", this.shown);
        this.shown = [];
        this.progress(list);
      };
      // At once, but only on the screen of who earned it. The others see it when the round is over.
      if (!def.quiet) this.watcher.onEarned = (p) => {
        outbox.send({ k: "progress", game, list: [p] });
        this.shown.push(this.card(p));
        this.popped.add(`${p.player} ${p.id}`);
        this.clients.find((c) => this.idOf(c) === p.player)?.send("popup", p.title);
      };
      this.sim.setBots(def.bots);
      this.sim.toLobby();
      if (this.sim.restore) this.goOn();
      // Send the new state and input acknowledgements as soon as the simulation finishes.
      // After a stall Colyseus may run several steps together. Publish only the final state.
      const backgroundInterval = Math.max(1, Math.round(TICK_RATE / 10));
      let pending = false, coveredTicks = 0;
      const publish = () => {
        pending = false;
        this.broadcastPatch();
      };
      this.setFixedTimestep(({ dt }) => {
        this.step(dt);
        // Keep simulating the parent, but send it only ten times a second behind another game.
        // Publish the start and end of the round immediately.
        if (this.sim.playingRound?.()) {
          if (coveredTicks++ % backgroundInterval !== 0) return;
        } else coveredTicks = 0;
        if (!pending) { pending = true; queueMicrotask(publish); }
      }, TICK_RATE);
      // Disable the separate patch timer after the simulation has taken over the room clock.
      this.patchRate = null;

      // Without this, Colyseus closes the connection with the name of the message as the reason. A long name does not fit, and that ended the whole game.
      this.onMessage("*", (c) => c.leave(CloseCode.WITH_ERROR, "Unknown message"));
      // Start after the viewer has a listener for the first picture. No private requests or player messages.
      this.onMessage("screen", c => {
        if (this.screens.get(c.sessionId) === null && this.sim.publicView)
          this.screens.set(c.sessionId, this.sim.publicView(data => c.send("screen", data)));
      });
      // Also works when a TV or a returning player joins during the final celebration.
      if (stats?.matchTable) this.onMessage("matchTable", c => {
        if (this.state.phase === "results" && this.tally.table) c.send("matchTable", this.tally.table);
      });
      // Tells somebody which player they are.
      this.onMessage("hello", (c) => c.send("you", this.idOf(c)));
      // A display has a connection, but never a player. Only the current seat can change the game.
      const fromPlayer = <T>(name: string, handler: (c: Client, value: T) => void) => {
        this.onMessage(name, (c, value: T) => { if (this.ids.has(c.sessionId)) handler(c, value); });
      };
      fromPlayer("profile", (c, p: Profile) => {
        if (!p || typeof p !== "object") return;
        this.sim.setProfile(this.idOf(c), { ...p, name: p.name === undefined ? undefined : nameOr(p.name) });
        // Being ready says nothing about who somebody is.
        if (p.ready === undefined) this.report(this.idOf(c), p.color);
      });
      fromPlayer("enter", (c) => { if (!this.state.players.get(this.idOf(c))?.inGame) this.sim.enter(this.idOf(c)); });
      fromPlayer("claim", (c) => {
        if (!this.owns(c) || this.idOf(c) === this.hostId) return;
        const old = this.clients.find((o) => this.idOf(o) === this.hostId);
        this.setHost(this.idOf(c));
        old?.send("toast", `${this.state.players.get(this.idOf(c))?.name} is the host again`);
      });
      fromPlayer("order", (c, o) => { this.sim.order?.(this.idOf(c), o); });
      fromPlayer("awake", (c, here) => { const now = Date.now(), a = this.awake.get(c.sessionId); this.awake.set(c.sessionId, here === false ? { seen: a?.seen ?? now, hidden: a?.hidden || now } : { seen: now, hidden: 0 }); });
      // What people do while they wait: only for the eyes, so the rules never hear of it.
      const lately = new WeakMap<Client, { t: number; n: number }>();
      fromPlayer("lobby", (c, m: { x?: unknown; z?: unknown; now?: unknown; act?: unknown; go?: unknown }) => {
        const now = Date.now(), l = lately.get(c) ?? { t: now, n: 0 };
        if (now - l.t > 1000) { l.t = now; l.n = 0; }
        lately.set(c, l);
        if (!m || typeof m !== "object" || ++l.n > 12) return;
        const far = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? Math.max(-9, Math.min(9, v)) : undefined), word = (v: unknown) => (typeof v === "string" && /^[a-z-]{1,24}$/.test(v) ? v : undefined);
        // The TV shows a waiting screen here. Only players draw the lobby.
        const except = this.screens.size ? this.clients.filter(other => other === c || this.screens.has(other.sessionId)) : c;
        this.broadcast("lobby", [this.idOf(c), { x: far(m.x), z: far(m.z), now: m.now === true || undefined, act: word(m.act), go: this.idOf(c) === this.hostId ? word(m.go) : undefined }], { except });
      });
      // How a bad moment looked from the other side.
      const told = new Map<string, number>();
      fromPlayer("trouble", (c, m) => {
        const id = this.idOf(c), text = describe(m), now = Date.now();
        if (!text || now - (told.get(id) ?? 0) < 3000) return;
        if (told.size > 200) told.clear();
        told.set(id, now);
        this.log(id, text);
      });
      fromPlayer("leave", (c) => this.sim.leaveMatch(this.idOf(c)));
      fromPlayer("content", (c, op: ContentOp) => {
        if (!this.mayAdmin(c)) return;
        const error = def.store.applyOp(this.sim.content, op);
        if (error) return c.send("toast", error);
        this.sim.contentChanged();
        this.watcher.check(this.sim);
        this.tally.check(this.sim);
        const cosmetic = op.op === "set" && def.cosmetic.test(op.key);
        if (op.group === "levels" && op.id === this.state.level && !cosmetic) this.sim.setLevel(op.id);
        this.save();
      });
      fromPlayer("match", (c, m: MatchSettings) => {
        if (!this.mayAdmin(c) || !m || typeof m !== "object") return;
        const { matchId } = this.sim, { mode } = this.state, people = [...this.sim.state.players.values()].filter((p) => p.inGame && !p.bot).length;
        const busy = this.state.phase !== "lobby" && this.decided !== matchId && (this.sim.mode as { winBy: string }).winBy !== "none" && this.sim.played > JUST_BEGUN && people > 1 && isPlayerId(this.idOf(c));
        if (typeof m.openAdmin === "boolean" && this.idOf(c) === this.hostId) this.state.openAdmin = m.openAdmin;
        if (["still", "wander", "fight"].includes(m.botMode!)) this.state.botMode = m.botMode!;
        if (isWhen(m.practice) && this.state.rehearse) { writeWhen(this.whenFile, m.practice); this.state.rehearse = m.practice; }
        if (typeof m.botLevel === "string") this.sim.setBotLevel?.(m.botLevel);
        if (Number.isInteger(m.botCount)) { this.sim.unwanted = typeof m.out === "string" ? m.out : ""; this.sim.setBots(Math.max(0, Math.min(8, m.botCount!))); this.sim.unwanted = ""; }
        if (typeof m.split === "number") this.sim.setSplit(m.split, typeof m.mode === "string" ? m.mode : undefined);
        if (typeof m.level === "string") this.sim.setLevel(m.level);
        if (typeof m.mode === "string") this.sim.setMode(m.mode);
        if (this.state.random) { if (typeof m.random === "boolean") this.state.random = m.random ? "on" : "off"; else if (typeof m.level === "string") this.state.random = "off"; }
        this.arrange(m);
        if (m.lobby === true || m.restart === true || m.start === true) this.goingOn = false;
        if (m.lobby === true) this.sim.toLobby();
        else if (m.start === true && this.state.phase === "lobby") this.begin();
        if (m.lobby === true || m.start === true) { /* that was it */ }
        else if (m.restart === true && this.state.phase === "lobby" && !this.sim.suits) c.send("toast", `This can't be played with ${splitName(this.state.split)}`);
        else if (m.restart === true) this.sim.startMatch();
        if (busy && (this.sim.matchId !== matchId || this.state.phase === "lobby")) outbox.send({ k: "stopped", game, mode, player: this.idOf(c) });
      });
    }

    /** Keeps the plan in step with what is chosen. Changing the mode changes the match that everybody sees now. */
    arrange(m: MatchSettings) {
      const s = this.state; if (!s.plan) return;
      if (Array.isArray(m.plan)) { const plan = cleanPlan(m.plan, this.sim.content as never); s.plan = JSON.stringify(plan); s.planIndex = Math.min(s.planIndex, Math.max(0, plan.length - 1)); }
      const plan = readPlan(s.plan); if (!plan.length) return;
      if (s.phase === "lobby" && Number.isInteger(m.turn) && plan[m.turn!]) { s.planIndex = m.turn!; return this.show(plan[s.planIndex]); }
      if (Array.isArray(m.plan)) { if (s.phase === "lobby") this.show(plan[s.planIndex]); return; }
      const now = plan[s.planIndex]; now.mode = s.mode; now.split = s.split; now.level = s.random === "on" ? "" : s.level;
      if (s.phase === "lobby" && (m.mode || m.level || m.random || typeof m.split === "number")) delete now.won;
      s.plan = JSON.stringify(plan);
    }
    show(r: Planned) {
      this.sim.setSplit(r.split, r.mode); this.sim.setMode(r.mode);
      if (this.state.random) this.state.random = r.level ? "off" : "on"; if (r.level) this.sim.setLevel(r.level);
    }
    /** Starts the match that is chosen, or the next one of the plan. Only now the game chooses a place. */
    begin() {
      const s = this.state, plan = readPlan(s.plan);
      if (plan.length) {
        if (plan.every((r) => r.won)) { for (const r of plan) delete r.won; s.plan = JSON.stringify(plan); }
        s.planIndex = nextOf(plan); this.show(plan[s.planIndex]);
      }
      if (s.random === "on") {
        const all = this.sim.fitting, others = all.filter((l) => l !== s.level), from = others.length ? others : all;
        if (from.length) this.sim.setLevel(from[Math.floor(Math.random() * from.length)]);
      }
      if (!this.sim.suits) return this.broadcast("toast", `This can't be played with ${splitName(s.split)}`);
      this.sim.startMatch();
      if (plan.length) this.broadcast("toast", `Match ${s.planIndex + 1} of ${plan.length}`);
    }
    /** A match of the plan is over, and everybody would go back to the lobby: here comes the next one. */
    goOnWithPlan() {
      const plan = readPlan(this.state.plan); this.goingOn = false;
      if (!plan.length || !this.ids.size) return;
      if (plan.every((r) => r.won)) { this.state.planIndex = 0; this.show(plan[0]); } else this.begin();
    }

    /** Every game on this server practises at the same moments. */
    whenFile = join(dirname(saveFile), "practice.json");
    kindOf(id: string): string { const m = (this.sim.content as { modes: Record<string, unknown> }).modes[id]; return m ? def.practice?.kind(m, id) ?? "" : ""; }
    /** Tells the simulation who has to practise. A game that asks for rounds has none of its own, but there you can choose it too. */
    rehearse() {
      if (!def.practice && !this.sim.onRound) return;
      const when = () => { const w = readWhen(this.whenFile); if (this.state.rehearse !== w) this.state.rehearse = w; return w; };
      when();
      clocks.add(this.timing);
      if (!def.practice) return;
      students.add(this.student);
      const kind = () => this.kindOf(this.state.mode);
      this.sim.rehearsal = {
        when, kind, seconds: () => def.practice!.seconds(this.sim.content as C),
        knows: (id) => knows(lesson, id, kind()), learned: (id) => this.learned(id, kind()),
        here: (id) => { for (const [session, player] of this.ids) if (player === id) return !this.resuming.has(session); return false; },
      };
    }
    student = (n: Extract<News, { k: "knows" }>) => { if (n.game === lesson) { remember(n); this.sim.knew(n.player); } };
    timing = (when: string) => { this.state.rehearse = when; };
    learned(id: string, kind: string) {
      if (learn(lesson, id, kind) && isPlayerId(id)) outbox.send({ k: "learned", game: lesson, player: id, name: this.state.players.get(id)?.name ?? "", kind });
    }

    /** A hint for the projector, using the existing room list. No scores, event data or extra subscriptions. */
    private cue(mode: { winBy?: string; timeLimit?: number }): TVCue | undefined {
      const { phase, practice, timer } = this.state;
      if (!this.ids.size || (phase !== "playing" && phase !== "countdown")) return;
      if (def.quiet || practice === PRACTICE.on || mode.winBy === "none") return "quiet";
      if (phase !== "playing") return;
      const stage = this.sim.tvCue?.();
      if (stage) return stage;
      if (mode.timeLimit && timer >= mode.timeLimit - 15 && timer <= mode.timeLimit) return "finish";
      if (this.actionUntil > performance.now()) return "action";
    }

    announce() {
      if (this.sim.onRound) askers.set(game, (r) => this.sim.onRound!(r));
      ears.set(game, this.sim);
      live.set(game, () => {
        const mode = this.sim.mode;
        return { people: this.ids.size, phase: this.state.phase, mode: mode.name ?? "", tv: this.cue(mode), host: this.hostId, openAdmin: this.state.openAdmin, call: this.sim.call?.() };
      });
      modesOf.set(game, () => Object.fromEntries(Object.entries((this.sim.content as { modes: Record<string, { name?: string }> }).modes).map(([id, m]) => [id, m.name ?? id])));
      listeners.set(game, (n) => {
        if (n.k === "knows" || n.k === "when") return;
        if (n.k === "collection") {
          if (this.state.players.has(n.player)) this.sim.onAchievements?.(n.player, n.list);
          return;
        }
        if (n.k === "standing") return this.watcher.know(n.player, n.list);
        if (n.k === "ranked") {
          for (const { player, place, before } of n.list) this.clients.find((c) => this.idOf(c) === player)?.send("toast", before ? `You went up from ${nth(before)} to ${nth(place)} on the leaderboard` : `You are ${nth(place)} on the leaderboard now`);
          return;
        }
        // What somebody saw as a popup comes back too, and is on the card already.
        const list = n.list.filter((p) => !this.popped.delete(`${p.player} ${p.id}`));
        if (list.length) this.broadcast("earned", list.map((p) => this.card(p)));
      });
    }

    progress(list: Progress[]) { if (list.length) outbox.send({ k: "progress", game, list }); }
    card({ player, name, color, title, about }: Progress): Earned { return { player, name, color: this.state.players.get(player)?.color ?? color, title, about }; }
    /** Looks for achievements and stats. The first match starts before the simulation is ready, and nobody is there yet. */
    watch(f: { k: string }, visible = true) {
      if (!this.sim) return;
      // Private notes and temporary rounds do not advertise activity on a public channel.
      if (visible && !this.sim.single && this.state.phase === "playing" && def.tvEvents?.includes(f.k)) this.actionUntil = performance.now() + ON_AIR_MS;
      this.watcher.see(f, this.sim); this.tally.see(f, this.sim, visible);
    }

    /** The player behind a connection. Somebody who comes back gets the same id again. */
    idOf(c: Client): string { return this.ids.get(c.sessionId) ?? c.sessionId; }

    onAuth(c: Client, options: JoinOptions | undefined, context: AuthContext) {
      const here = new Set([...this.ids.values(), ...this.away.keys()]);
      if (options?.watch !== true && here.size >= MAX_PLAYERS && !here.has(codeOf(options) ? playerId(codeOf(options)) : c.sessionId)) throw new ServerError(4003, "This game is full");
      return { local: isThisPc(Array.isArray(context.ip) ? context.ip[0] : context.ip) };
    }

    onJoin(client: Client, options: JoinOptions = {}) {
      if (options.watch === true) { this.screens.set(client.sessionId, null); return; }
      const code = codeOf(options), id = code ? playerId(code) : client.sessionId;
      // The same person in a second tab, or back before the old connection was given up: the newest one counts.
      for (const [session, player] of this.ids) if (player === id) {
        this.ids.delete(session);
        this.silent.delete(session);
        this.awake.delete(session);
        this.resuming.delete(session);
        this.log(id, "opened the game again, so the older connection ends");
        this.clients.find((c) => c.sessionId === session)?.leave(REPLACED);
      }
      this.ids.set(client.sessionId, id);
      this.away.delete(id);

      let p = this.state.players.get(id);
      if (!p) {
        p = this.sim.addPlayer(id, nameOr(options.name));
        // On a visit people keep the colour of the page they come from. It is not the one they chose, so it is not remembered.
        this.sim.setProfile(id, { color: options.tint ?? options.color, skin: options.skin, cls: options.cls });
        this.bringTeams(id, options);
        const before = this.remembered.get(id);
        if (before?.match === this.sim.matchId) {
          Object.assign(p, { wins: before.wins, kos: before.kos, falls: before.falls, team: before.team });
          this.sim.balanceTeams();
          if (before.seat !== undefined) this.sim.keepSeat?.(id, before.seat);
          if (before.inGame && !p.inGame) this.sim.enter(id);
        }
      }
      if (this.state.rehearse && this.state.phase === "lobby") this.state.rehearse = readWhen(this.whenFile);
      p.owner = this.owns(client);
      if (id === this.lastHost.id && Date.now() - this.lastHost.at < HOST_GRACE) this.setHost(id);
      else this.pickHost();
      this.report(id, options.color);
    }

    /** Everybody came along from another game: they stay in the teams they had there, when this game can be played like that. */
    bringTeams(id: string, { split, team }: JoinOptions) {
      if (typeof split !== "number" || this.state.phase !== "lobby") return;
      if (this.ids.size === 1) this.sim.setSplit(split);
      if (this.state.split === split && Number.isInteger(team) && this.sim.canSplit(Math.max(2, team!))) this.sim.setProfile(id, { team });
    }

    onDrop(client: Client, code?: number) {
      // A broken socket or the browser's offline event. Closing a tab normally sends no status.
      if (code !== CloseCode.ABNORMAL_CLOSURE && code !== CloseCode.MAY_TRY_RECONNECT) return;
      if (!this.ids.has(client.sessionId)) return;
      this.resuming.set(client.sessionId, Date.now());
      this.log(this.idOf(client), reason(client, code));
      // Colyseus calls onLeave if the reservation expires. A normal departure never holds a seat.
      void this.allowReconnection(client, RESUME_SECONDS).catch(() => {});
    }

    onReconnect(client: Client) {
      // A newer tab may have claimed this player while the socket was down.
      const since = this.resuming.get(client.sessionId);
      if (since === undefined) return client.leave(REPLACED);
      this.resuming.delete(client.sessionId);
      // The host may have left while everybody else was offline.
      this.pickHost();
      this.log(this.idOf(client), `is back after ${((Date.now() - since) / 1000).toFixed(1)} seconds`);
    }

    onLeave(client: Client, code?: number) {
      this.screens.get(client.sessionId)?.();
      this.screens.delete(client.sessionId);
      const waited = this.resuming.delete(client.sessionId);
      const id = this.ids.get(client.sessionId);
      this.ids.delete(client.sessionId);
      this.silent.delete(client.sessionId);
      this.awake.delete(client.sessionId);
      // Replaced by a newer connection of the same person.
      if (!id) return;
      this.log(id, waited ? "did not come back in time" : reason(client, code));
      if (id === this.hostId && code !== DOZED) this.lastHost = { id, at: Date.now() };
      // Games with seats let the computer take over by themselves.
      if (this.state.phase !== "lobby" && this.state.players.get(id)?.inGame && !this.sim.keepSeat) this.away.set(id, AWAY);
      else this.drop(id);
      this.pickHost(id);
    }
    /** For whoever runs the server, to see why people lose their connection. */
    log(id: string, what: string) { console.log(`  ${new Date().toTimeString().slice(0, 8)} ${game}: ${this.state.players.get(id)?.name ?? "Somebody"} ${what}`); }
    /** Takes somebody out of the game, and remembers how they were doing. */
    drop(id: string) {
      const p = this.state.players.get(id);
      this.away.delete(id);
      if (!p) return;
      if (this.remembered.size > 200) this.remembered.clear();
      this.remembered.set(id, { match: this.sim.matchId, wins: p.wins, kos: p.kos, falls: p.falls, team: p.team, inGame: p.inGame, seat: this.sim.seatOf?.(id) });
      this.sim.removePlayer(id);
    }

    /** Lets the front door remember what somebody chose. A colour can be taken here, so keep the one they asked for. */
    report(id: string, color?: number) {
      const p = this.state.players.get(id);
      if (p && isPlayerId(id)) outbox.send({ k: "player", id, game, collection: !!this.sim.onAchievements && !this.sim.single, name: p.name, skin: p.skin, cls: p.cls, color: Number.isInteger(color) ? color! : p.color });
    }

    /** Somebody on the PC that runs the server. They can always take the host role back. */
    owns(c: Client): boolean { return !!(c.auth as { local?: boolean } | undefined)?.local; }

    /** The host keeps the role until they leave. Then it goes to somebody on the server's PC, or else to whoever has been here longest. */
    pickHost(leaving = "") {
      // A replacement socket goes to the back of the client list. The seats keep their original order.
      const here: Client[] = [];
      for (const [session, id] of this.ids) {
        if (id === leaving || !this.state.players.has(id)) continue;
        if (id === this.hostId) return; // Also keep the host's seat during a short drop.
        const client = this.clients.get(session);
        if (client) here.push(client);
      }
      const up = here.filter((c) => !this.isAway(c.sessionId, AFK.host)), from = up.length ? up : here, host = from.find((c) => this.owns(c)) ?? from[0];
      this.applyHost(host ? this.idOf(host) : "");
      if (leaving) host?.send("toast", "You are the host now");
    }
    isAway(session: string, after: { idle: number; hidden: number }): boolean {
      const a = this.awake.get(session), now = Date.now();
      return !!a && (now - a.seen > after.idle * 1000 || (a.hidden > 0 && now - a.hidden > after.hidden * 1000));
    }
    /** Once a second: nobody waits for a page that was left open. */
    lookAround() {
      const now = Date.now(), { phase } = this.state;
      if (phase === this.looked.phase && now - this.looked.at < 1000) return;
      // Watching the end of a match, or playing a round in another room, is not being away.
      if (phase !== this.looked.phase) for (const a of this.awake.values()) { a.seen = now; if (a.hidden) a.hidden = now; }
      this.looked = { phase, at: now };
      if (phase !== "lobby" && phase !== "results") return;
      const old = this.clients.find((c) => this.ids.get(c.sessionId) === this.hostId);
      if (old && this.isAway(old.sessionId, AFK.host)) {
        const here = [...this.ids.keys()].filter((s) => this.awake.has(s) && !this.resuming.has(s) && !this.isAway(s, AFK.host)).map((s) => this.clients.get(s)).filter((c) => !!c);
        const next = here.find((c) => this.owns(c)) ?? here[0], name = (c: Client) => this.state.players.get(this.idOf(c))?.name;
        if (next) {
          this.setHost(this.idOf(next));
          this.log(this.idOf(next), `is the host now, because ${name(old)} is away`);
          next.send("toast", `${name(old)} is away, so you are the host now`);
          old.send("toast", `You were away, so ${name(next)} is the host now`);
        }
      }
      if (phase === "lobby") for (const c of [...this.clients]) if (this.ids.has(c.sessionId) && !this.resuming.has(c.sessionId) && this.isAway(c.sessionId, AFK.lobby)) c.leave(DOZED);
    }
    /** Gives the role to somebody on purpose, so the previous host does not get it back by reconnecting. */
    setHost(id: string) {
      this.lastHost = { id: "", at: 0 };
      this.applyHost(id);
    }
    applyHost(id: string) {
      this.hostId = id;
      for (const [id, p] of this.sim.state.players) p.host = id === this.hostId;
    }

    onDispose() {
      for (const stop of this.screens.values()) stop?.();
      this.screens.clear();
      students.delete(this.student); clocks.delete(this.timing); duels.delete(this.roomId);
      this.progress(this.watcher.stop());
      if (this.saveTimer) { clearTimeout(this.saveTimer); this.writeSave(); }
    }

    mayAdmin(c: Client) {
      const ok = this.idOf(c) === this.hostId || this.state.openAdmin;
      if (!ok) c.send("toast", "Only the host can change this");
      return ok;
    }

    step(dt: number) {
      const rest = (id: string) => this.sim.apply(id, { ...def.idle, aim: this.state.players.get(id)?.aim ?? 0 }, dt);
      for (const { sessionId } of this.clients) {
        const frames = this.inputs.get(sessionId).drain(), id = this.ids.get(sessionId);
        if (!id) continue;
        for (const f of frames) this.sim.apply(id, f, dt);
        // A player in a hidden tab sends nothing, but must still be pushable.
        const quiet = frames.length ? 0 : (this.silent.get(sessionId) ?? 0) + 1;
        this.silent.set(sessionId, quiet);
        if (quiet > TICK_RATE / 4) rest(id);
      }
      for (const session of this.resuming.keys()) rest(this.ids.get(session)!);
      for (const [id, left] of this.away) {
        if (left <= dt || this.state.phase === "lobby") this.drop(id);
        else { this.away.set(id, left - dt); rest(id); }
      }
      this.lookAround();
      // Bots do not keep a match going on their own, so the next person starts in the lobby.
      this.empty = this.ids.size ? 0 : this.empty + dt;
      if (this.empty > 20 && !(this.sim.restore && (this.sim.stays?.() ?? true)) && this.state.phase !== "lobby") this.sim.toLobby();
      this.sim.tick(dt);
      if (this.goingOn && this.state.phase === "lobby") this.goOnWithPlan();
      const unsaved = this.sim.unsaved?.();
      if (unsaved) this.writeMatch(unsaved);
      this.unsaved += dt;
      if (this.state.phase === "lobby") this.progress(this.watcher.stop());
      else if (this.unsaved >= SAVE_EVERY && !def.quiet) { this.unsaved = 0; this.progress(this.watcher.soFar()); }
      if (this.fx.length) {
        this.broadcast("fx", this.fx);
        this.fx = [];
      }
    }

    /** The match itself, for games that go on for days. */
    matchFile = join(dirname(saveFile), game, "match.json");
    private canWriteMatch = true;
    goOn() {
      if (!existsSync(this.matchFile)) return;
      try {
        const saved = JSON.parse(readFileSync(this.matchFile, "utf8"));
        if (this.sim.restore!(saved) !== false) return;
        console.warn("Unknown match format", this.matchFile);
      } catch (e) { console.warn(`Could not go on with ${this.matchFile}`, e); }
      // A new lobby can write on its very first tick. Preserve the original bytes before allowing that.
      const copy = `${this.matchFile}.unreadable-${Date.now()}`;
      try {
        copyFileSync(this.matchFile, copy, constants.COPYFILE_EXCL);
        console.warn("Kept the original match at", copy);
      } catch (e) {
        this.canWriteMatch = false;
        console.warn(`Could not back up ${this.matchFile}. Match saving disabled for this room.`, e);
      }
    }
    writeMatch(match: object) {
      if (!this.canWriteMatch) return;
      // Written next to it first, so that a crash halfway cannot break the old one.
      try { mkdirSync(dirname(this.matchFile), { recursive: true }); writeFileSync(`${this.matchFile}.new`, JSON.stringify(match)); renameSync(`${this.matchFile}.new`, this.matchFile); }
      catch (e) { console.warn(`Could not save ${this.matchFile}`, e); }
    }

    save() {
      clearTimeout(this.saveTimer);
      this.saveTimer = setTimeout(() => { this.saveTimer = undefined; this.writeSave(); }, 500);
    }
    writeSave() {
      try { mkdirSync(dirname(saveFile), { recursive: true }); writeFileSync(saveFile, JSON.stringify(def.store.diffContent(this.sim.content), null, 2)); }
      catch (e) { console.warn(`Could not save ${saveFile}`, e); }
    }
  };
}
