import type { LawEvent } from "../shared/lawbook.ts";
import { el } from "./dom.ts";
import { levelOf } from "./levels.ts";
import { wah } from "./law-sounds.ts";
import type { Seen } from "./laws.ts";

// Tattletale: your own device tells the room what you did wrong, out loud. Every device only talks about its own player.

const FELL = [
  "{n} is out. Nobody is surprised.", "That was {n}. On purpose, probably.", "Everybody, look at {n}. Actually, don't. It's sad.", "{n} just lost to the floor.", "I would like a different player. This one is broken. It says {n} on it.",
  "{n} had a plan. This was not it.", "Please be nice to {n} today.", "{n} pressed all the right buttons, in the wrong order.", "We will now have a moment of silence for {n}.", "{n} asked me not to tell you, but it happened again.",
];
const AGAIN = ["{n} is out. That makes {k} times.", "Number {k} for {n}. I am keeping a list.", "{k} times now. {n}, are you holding me the right way up?", "{n} again. {k}. I had to get a bigger notebook."];
const NOTHING = ["{n} has no points at all. I checked twice.", "Quick update: {n} is still at zero.", "{n} is playing for the exercise."];
const LAST = ["{n} came last. It was not close.", "Last place goes to {n}. Please clap slowly.", "{n} did win something: last place."];
const FIRST = ["{n} won. We think it was luck.", "{n} came first. I will never hear the end of it."];
const EVENTS: Partial<Record<LawEvent["k"], string[]>> = {
  caught: ["{n} can't even stand still.", "{n} heard the music stop. {n} kept walking."],
  sneeze: ["That was {n}. Wash your hands.", "{n} did not cover their mouth."],
  judged: ["{n} laughed. I heard it too.", "It was {n}. It is always {n}."],
};

export class Tattletale {
  private readonly me: string;
  private falls = -1; private zero = false; private ended = false; private name = "";
  private quietUntil = 0;
  private recent: string[] = [];
  private bubble: HTMLElement | null = null;
  constructor(me: string) { this.me = me; }

  update(state: Seen): void {
    const p = state.players.get(this.me), now = state.phase === "playing";
    if (!p) return;
    this.name = p.name;
    if (state.phase === "countdown") { this.falls = p.falls; this.zero = this.ended = false; return; }
    const points = (x: typeof p) => x.score ?? x.kos;
    if (now && this.falls >= 0 && p.falls > this.falls) this.tell(p.falls > 2 && Math.random() < 0.6 ? AGAIN : FELL, p.falls);
    this.falls = p.falls;
    if (now && !this.zero && state.timer > 24) { this.zero = true; if (points(p) <= 0 && [...state.players].some(([, q]) => points(q) >= 1)) this.tell(NOTHING); }
    if (state.phase === "results" && !this.ended) {
      this.ended = true;
      const all = [...state.players].map(([, q]) => q).filter((q) => q.inGame), better = all.filter((q) => (p.place ? q.place! < p.place : q.kos > p.kos)).length, worse = all.filter((q) => (p.place ? q.place! > p.place : q.kos < p.kos)).length;
      if (all.length > 1 && !worse && better) this.tell(LAST, 0, true); else if (all.length > 1 && !better && worse) this.tell(FIRST, 0, true);
    }
  }
  happen(e: LawEvent): void { if ("id" in e && e.id === this.me && EVENTS[e.k]) this.tell(EVENTS[e.k]!); }

  private tell(from: string[], k = 0, now = false): void {
    const t = performance.now();
    if (t < this.quietUntil && !now) return;
    const fresh = from.filter((l) => !this.recent.includes(l)), list = fresh.length ? fresh : from, line = list[Math.floor(Math.random() * list.length)];
    this.recent = [...this.recent, line].slice(-6);
    const text = line.replaceAll("{n}", this.name).replaceAll("{k}", String(k));
    this.quietUntil = t + 2500 + text.length * 55;
    this.bubble?.remove();
    const b = this.bubble = el("div", { id: "law-tale" }, text);
    document.body.append(b); setTimeout(() => b.remove(), 4200);
    this.speak(text);
  }
  /** Some phones have no voice, and some browsers only give one after a tap. */
  private speak(text: string): void {
    // The voice of the device does not go through the faders.
    if (!levelOf("effects")) return;
    const s = window.speechSynthesis as SpeechSynthesis | undefined, voices = s?.getVoices().filter((x) => x.lang.startsWith("en")) ?? [];
    if (!s || (!voices.length && s.getVoices().length)) return wah();
    s.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = "en-GB"; u.rate = 1.02; u.pitch = 0.9; u.volume = levelOf("effects");
    const local = voices.find((x) => x.localService); if (local) { u.voice = local; u.lang = local.lang; }
    u.onerror = (e) => { if (e.error !== "canceled" && e.error !== "interrupted") wah(); };
    s.speak(u);
  }
}
