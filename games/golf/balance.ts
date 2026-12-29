// Answers the questions about the balance of golf with simulated matches, on every course: npx tsx games/golf/balance.ts [matches] [threads=4] [ask=1,6] [tricks=hasty,full] [level=garden] [bots=easy] [modes.rush.lastCall=15 ...]
// `matches` is for each line of a table. How people play is an assumption, see PEOPLE in arena.ts.
import type { Fighter, Job, Outcome } from "../../core/arena/arena.ts";
import { Pool } from "../../core/arena/pool.ts";
import { longRun } from "../../core/arena/progress.ts";
import { grid } from "../../core/arena/report.ts";
import { rngFrom } from "../../core/shared/random.ts";
import { TRICKS } from "./arena.ts";
import { POWERS } from "./powers.ts";
import { defaultContent, store } from "./library.ts";

const words = process.argv.slice(2), opt = (name: string) => words.find((w) => w.startsWith(`${name}=`))?.slice(name.length + 1);
const each = Number(words.find((w) => /^\d+$/.test(w)) ?? 150), SIZES = [2, 4, 8, 12], tricks = opt("tricks")?.split(",") ?? Object.keys(TRICKS), ask = opt("ask") ?? "12345678", asks = (list: string) => [...list].some((q) => ask.includes(q)), content = defaultContent(), courses = opt("level")?.split(",") ?? Object.keys(content.levels);
for (const w of words) {
  const [, group, id, key, value] = /^([^.=]+)\.([^.=]+)\.([^.=]+)=(.+)$/.exec(w) ?? [];
  if (!group) continue;
  const wrong = store.applyOp(content, { op: "set", group: group as "modes", id, key, value: JSON.parse(value) });
  if (wrong) throw new Error(`${w}: ${wrong}`);
}

const jobs: Job[] = [], about: string[] = [], rng = rngFrom(3);
const person = (skill = "normal"): Fighter => ({ plays: "person", skill });
/** The same players in another order every time, because who came first in the lobby wins some ties. */
const add = (what: string, count: number, who: () => Fighter[], luck = false) => {
  for (let n = 0; n < count; n++) {
    const all = who(), turn = n % all.length, fighters = [...all.slice(turn), ...all.slice(0, turn)];
    if (luck) fighters[0] = { ...fighters[0], tee: "luck" };
    if (opt("bots")) fighters[0] = { ...fighters[0], bots: opt("bots")! };
    jobs.push({ fighters, level: courses[n % courses.length], mode: "rush", seed: n + 1 }); about.push(what);
  }
};
const fill = (n: number, make: () => Fighter): Fighter[] => Array.from({ length: n }, make);
for (const n of SIZES) {
  if (asks("34578")) add(`equal ${n}`, each * 4, () => fill(n, () => person()));
  if (asks("347")) add(`luck ${n}`, each * 4, () => fill(n, () => person()), true);
  if (asks("1578")) add(`skill ${n}`, each * 2, () => [person("good"), person("weak"), ...fill(n - 2, () => person())]);
  if (asks("27")) for (const t of tricks) add(`${t} ${n}`, each, () => [...fill(Math.max(1, n / 4), () => ({ plays: t, skill: "normal" })), ...fill(n - Math.max(1, n / 4), () => person())]);
  if (asks("6")) for (const s of ["weak", "normal", "good"]) add(`${s} against bots ${n}`, each, () => [person(s), ...fill(n - 1, () => ({ plays: "bot", skill: rng().toFixed(2) }))]);
}

const pool = new Pool("golf", Number(opt("threads") ?? 4));
// In turns, so that the results on the way cover everything.
const outcomes = await longRun<Job, Outcome>("golf", jobs, { settings: content, play: (list, tell) => pool.run(content, list, tell) });
pool.close();

type One = Outcome["stats"][number];
interface Match { job: Job; out: Outcome }
const of = (what: string): Match[] => jobs.flatMap((job, i) => (about[i] === what ? [{ job, out: outcomes[i] }] : []));
const mean = (list: number[]) => list.reduce((a, b) => a + b, 0) / list.length;
/** An average with how far off it can be, 19 times out of 20. */
const sure = (list: number[], times = 1, digits = 2) => { const m = mean(list); return `${(m * times).toFixed(digits)} ±${(1.96 * times * Math.sqrt(mean(list.map((v) => (v - m) ** 2)) / list.length)).toFixed(digits)}`; };
const part = (list: number[]) => sure(list, 100, 0), show = (title: string, rows: string[][]) => console.log(`\n${title}\n\n${grid(rows)}`);
/** How often these players won per match, and 1 is as often as everybody. */
const wins = (what: string, fits: (f: Fighter) => boolean, n: number, level?: string) => { const list = of(what).filter((m) => !level || m.job.level === level).map(({ job, out }) => mean(job.fighters.flatMap((f, i) => (fits(f) ? [+(out.place[i] === 1)] : [])))); return sure(list, n); };
const HOLES = [1, 2, 3], heads = ["", ...SIZES.map((n) => `${n} players`)], line = (name: string, cell: (n: number) => string) => [name, ...SIZES.map(cell)];
/** Every player on every hole. */
const holes = (what: string, which = HOLES, level?: string) => of(what).filter((m) => !level || m.job.level === level).flatMap(({ out }) => out.stats.flatMap((s) => which.map((h) => ({ s, h, v: (k: string) => s[`${k}${h}`] }))));

console.log(`\n${jobs.length} matches on ${courses.length} courses. After each number: how far off it can be, 19 times out of 20`);
if (asks("1")) show("1. HOW OFTEN THEY WIN, where 1 is a fair share. One good and one weak person, and the others are normal", [heads,
  ...["good", "normal", "weak"].map((k) => line(k, (n) => (n === 2 && k === "normal" ? "-" : wins(`skill ${n}`, (f) => f.skill === k, n))))]);
if (asks("2")) show("2. ONE IDEA ONLY, against normal people. How often they win, where 1 is a fair share", [heads, ...tricks.map((t) => line(t, (n) => wins(`${t} ${n}`, (f) => f.plays === t, n)))]);

/** The first ones at the tee against the last ones: which part of the points on this hole they got, where 1 is a fair share. */
const front = (what: string, h: number, n: number, ahead: boolean) => sure(of(what).map(({ out }) => { const total = mean(out.stats.map((s) => s[`got${h}`])) || 1; return mean(out.stats.filter((s) => (ahead ? s[`start${h}`] <= n / 2 : s[`start${h}`] > n / 2)).map((s) => s[`got${h}`] / total).concat(out.stats.some((s) => (ahead ? s[`start${h}`] <= n / 2 : s[`start${h}`] > n / 2)) ? [] : [1])); }));
/** How much more points somebody at the front gets than somebody at the back, when luck decides who stands where. */
const wonFrom = (what: string, ahead: boolean, n: number) => sure(of(what).map(({ out }) => { const list = out.stats.flatMap((s, i) => (ahead === s.start1 <= n / 2 ? [+(out.place[i] === 1)] : [])); return list.length ? mean(list) : 1 / n; }), n);
if (asks("3")) show("3. THE TEE, with equal people and places by luck. Points on the hole, where 1 is a fair share", [heads,
  ...HOLES.flatMap((h) => [line(`hole ${h}, front half`, (n) => front(`luck ${n}`, h, n, true)), line(`hole ${h}, back half`, (n) => front(`luck ${n}`, h, n, false))]),
  line("wins the match from the front half of hole 1", (n) => wonFrom(`equal ${n}`, true, n)), line("and from the back half", (n) => wonFrom(`equal ${n}`, false, n))]);

/** Whether somebody won who had this place after so many holes. Shared places count as a part. */
const from = (what: string, after: number, rank: (points: number[]) => number[]) => of(what).map(({ out }) => { const who = rank(out.stats.map((s) => s[`before${after + 1}`])); return who.reduce((v, i) => v + +(out.place[i] === 1), 0) / who.length; });
const top = (l: number[]) => l.flatMap((v, i) => (v === Math.max(...l) ? [i] : [])), low = (l: number[]) => l.flatMap((v, i) => (v === Math.min(...l) ? [i] : []));
if (asks("4")) show("4. IS IT STILL OPEN? How many percent of the matches they win, with equal people", [heads,
  ...["equal", "luck"].flatMap((w) => [line(`${w === "luck" ? "tee by luck: " : ""}whoever leads before the last hole`, (n) => part(from(`${w} ${n}`, 2, top))), line(`${w === "luck" ? "tee by luck: " : ""}whoever is last before the last hole`, (n) => part(from(`${w} ${n}`, 2, low)))]),
  line("whoever leads after one hole", (n) => part(from(`equal ${n}`, 1, top))), line("whoever is last after one hole", (n) => part(from(`equal ${n}`, 1, low))),
  line("somebody from the lower half before the last hole", (n) => part(of(`equal ${n}`).map(({ out }) => { const w = out.place.indexOf(1), b = out.stats.map((s) => s.before3); return +(b.filter((v) => v > b[w]).length >= n / 2); }))),
  line("the winner of the last hole wins the match", (n) => part(of(`equal ${n}`).map(({ out }) => +(out.stats[out.place.indexOf(1)]?.came3 === 1)))),
  line("more points behind than the last hole gives", (n) => part(of(`equal ${n}`).flatMap(({ out }) => { const b = out.stats.map((s) => s.before3), m = Math.max(...b); return b.map((v) => +(m - v > 24)); })))]);

const at = (list: number[], k: number) => [...list].sort((a, b) => a - b)[Math.floor(list.length * k)];
const times = (n: number, level?: string) => holes(`equal ${n}`, HOLES, level), first = (n: number, level?: string) => times(n, level).filter((x) => x.v("came") === 1).map((x) => x.v("at"));
if (asks("5")) show("5. TIME, with normal people", [heads,
  line("a hole, seconds", (n) => sure(times(n).map((x) => x.v("long")), 1, 1)), ...[[0.1, "one in ten holes"], [0.5, "half of the holes"], [0.9, "nine in ten holes"]].map(([k, text]) => line(`the first one is in, ${text} sooner`, (n) => at(first(n), k as number).toFixed(1))), line("a match, seconds", (n) => sure(of(`equal ${n}`).map((m) => m.out.seconds), 1, 1)), line("the longest of ten matches", (n) => at(of(`equal ${n}`).map((m) => m.out.seconds), 0.9).toFixed(0)),
  line("finished and watching, percent of a hole", (n) => part(times(n).map((x) => x.v("watched") / x.v("long")))), line("watching, seconds a hole", (n) => sure(times(n).map((x) => x.v("watched")), 1, 1)), line("not in, percent", (n) => part(times(n).map((x) => +!x.v("came")))),
  line("not in, with a weak person", (n) => part(of(`skill ${n}`).flatMap(({ job, out }) => out.stats.flatMap((s, i) => (job.fighters[i].skill === "weak" ? HOLES.map((h) => +!s[`came${h}`]) : []))))),
  line("shots a hole", (n) => sure(times(n).map((x) => x.v("shots")), 1, 1)), line("in the water, times a match", (n) => sure(of(`equal ${n}`).flatMap((m) => m.out.stats.map((s: One) => s.falls1 + s.falls2 + s.falls3)), 1, 1))]);

if (asks("6")) show("6. ONE PERSON AGAINST BOTS. How often the person wins, where 1 is a fair share", [heads, ...["weak", "normal", "good"].map((k) => line(k, (n) => wins(`${k} against bots ${n}`, (f) => f.plays === "person", n))),
  ...["weak", "normal", "good"].map((k) => line(`${k}: better than this part of the bots, percent`, (n) => part(of(`${k} against bots ${n}`).map(({ job, out }) => (n - out.place[job.fighters.findIndex((f) => f.plays === "person")]) / (n - 1))))),
  ...["weak", "normal", "good"].map((k) => line(`${k}: not in, percent of the holes`, (n) => part(of(`${k} against bots ${n}`).flatMap(({ job, out }) => HOLES.map((h) => +!out.stats[job.fighters.findIndex((f) => f.plays === "person")][`came${h}`]))))),
  ...[[0.1, "one in ten holes"], [0.5, "half of the holes"]].map(([k, text]) => line(`the first one is in, ${text} sooner`, (n) => at(of(`normal against bots ${n}`).flatMap(({ out }) => HOLES.flatMap((h) => out.stats.filter((s) => s[`came${h}`] === 1).map((s) => s[`at${h}`]))), k as number).toFixed(1))),
  line("a match, seconds", (n) => sure(of(`normal against bots ${n}`).map((m) => m.out.seconds), 1, 0)),
  line("shots a hole, person", (n) => sure(of(`normal against bots ${n}`).flatMap(({ job, out }) => out.stats.flatMap((s, i) => (job.fighters[i].plays === "person" ? HOLES.map((h) => s[`shots${h}`]) : []))), 1, 1)),
  line("shots a hole, bots", (n) => sure(of(`normal against bots ${n}`).flatMap(({ job, out }) => out.stats.flatMap((s, i) => (job.fighters[i].plays === "bot" ? HOLES.map((h) => s[`shots${h}`]) : []))), 1, 1)),
  ...[[0, 0.33], [0.33, 0.67], [0.67, 1.01]].map(([a, b], i) => line(`${["the worst", "the middle", "the best"][i]} bots, against a normal person`, (n) => { const l = of(`normal against bots ${n}`).flatMap(({ job, out }) => job.fighters.flatMap((f, k) => (f.plays === "bot" && +f.skill >= a && +f.skill < b ? [+(out.place[k] === 1)] : []))); return l.length ? sure(l, n) : "-"; }))]);

/** What the front half gets on the first hole of this course, next to everybody. */
const ahead = (l: string) => { const all = holes("luck 8", [1], l), usual = mean(all.map((x) => x.v("got"))); return sure(all.filter((x) => x.v("start") <= 4).map((x) => x.v("got") / usual)); };
if (asks("7")) show("7. EVERY COURSE, with 8 people", [["", "a hole", "first in", "not in %", "front of tee 1", "good wins", "weak wins", "hasty wins", "full wins"], ...courses.map((l) => [l, `${mean(times(8, l).map((x) => x.v("long"))).toFixed(0)}s`, `${at(first(8, l), 0.5).toFixed(0)}s`, part(times(8, l).map((x) => +!x.v("came"))),
  ahead(l), wins("skill 8", (f) => f.skill === "good", 8, l), wins("skill 8", (f) => f.skill === "weak", 8, l), wins("hasty 8", (f) => f.plays === "hasty", 8, l), wins("full 8", (f) => f.plays === "full", 8, l)])]);

/** Of everybody in these matches, how often per player and match. */
const often = (what: string, key: string, fits: (s: One, all: One[]) => boolean = () => true) => sure(of(what).flatMap(({ out }) => out.stats.filter((s) => fits(s, out.stats)).map((s) => s[key] ?? 0)));
const total = (s: One, word: string) => POWERS.reduce((n, p) => n + (s[`${word} ${p}`] ?? 0), 0);
if (asks("8")) show("8. POWER-UPS, with normal people. How often per player in a match", [heads,
  ...["pick", "use"].map((w) => line(`all, ${w}`, (n) => sure(of(`equal ${n}`).flatMap(({ out }) => out.stats.map((s) => total(s, w)))))),
  ...["pick", "use"].flatMap((w) => POWERS.map((p) => line(`${w} ${p}`, (n) => often(`equal ${n}`, `${w} ${p}`)))),
  line("hit by somebody", (n) => sure(of(`equal ${n}`).flatMap(({ out }) => out.stats.map((s) => total(s, "hit"))))),
  ...POWERS.map((p) => line(`wins with a used ${p}, where 1 is a fair share`, (n) => { const l = of(`equal ${n}`).flatMap(({ out }) => out.stats.flatMap((s, i) => (s[`use ${p}`] ? [+(out.place[i] === 1) * n] : []))); return l.length ? sure(l) : "-"; }))]);
