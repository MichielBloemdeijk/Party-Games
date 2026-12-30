/** Finds settings by what people mean, also with a typo or with another word for it. Without a page, so tests can use it. */
export interface Findable { /** What is above the control. */ label: string; /** What it belongs to, such as "Weapons". */ place: string; help: string; /** Other words, such as the names of the weapons, or what a list has to choose from. */ more?: string }

/** Words that people use for the same thing. A word can be in several rows. */
const SAME = [
  "speed fast faster slow slower quick quickly velocity pace accel acceleration hurry",
  "run running sprint walk walking move moves movement",
  "damage hurt hurts harm power powerful strong strength weak attack dps lethal deadly",
  "health life lives hp heart hearts hitpoints heal heals healing regen regenerate",
  "knock knockback push pushes pushed shove bump ram kick throw thrown fling flies recoil",
  "weight heavy heavier light mass",
  "time timer seconds duration long longer length minutes clock limit lasts short shorter delay wait",
  "cooldown wait recharge reload rest delay pause between again every cooldowns reloads",
  "size big bigger large small smaller tiny huge giant radius wide width scale",
  "height high higher highest tall taller jump jumps leap",
  "fall falls gravity drop drops",
  "bots bot ai computer computers cpu npc",
  "difficulty difficult hard harder easy easier skill smart dumb aim reaction accuracy error",
  "camera view zoom fov screen",
  "sound volume loud audio noise music mute quiet",
  "shake shaking wobble rumble bob",
  "particles effects sparks dust",
  "ammo bullet bullets magazine clip shots shot pellets projectile projectiles paintballs",
  "firerate shoot shoots shooting fire fires gun guns weapon weapons",
  "blast explosion explosions explode explodes bomb bombs boom rocket rockets grenade nuke",
  "spread accuracy accurate inaccurate",
  "win wins winner winning victory target goal finish",
  "points point score scores worth knockouts kills kos",
  "round rounds match game games turns chapters",
  "map level arena size layout rings",
  "holes hole gap gaps cracks",
  "obstacle obstacles crate crates cover blocks wall walls barrier barriers bunker bunkers",
  "shield shields protect protection protects armour armor defence defense guard invincible safe",
  "team teams teammates teammate friend friends friendly ally allies",
  "respawn respawns revive comeback spawn back return",
  "ghost ghosts dead haunt haunted",
  "slippery ice grip friction slide slides slip drift traction",
  "money cost costs price pay pays coins cash gold income loot reward",
  "energy fuel battery boost turbo",
  "range reach distance far close near",
  "vision sight see sees fog hidden dark",
  "random luck chance odds often frequency probability rate seed",
  "number amount count many most maximum max",
  "color colour colors colours tint paint",
  "look looks theme style skin skins appearance cosmetic hat face cape",
  "practice training tutorial warmup rehearse",
  "start begin beginning countdown intro",
  "end ending finale last final sudden",
  "admin host permission permissions edit change",
  "turn turning turns steer steering rotate rotation",
  "gear items item equipment powerups powerup",
  "storm storms weather wind",
  "crumble crumbles crumbling collapse shrink shrinks shrinking edge",
].map((row) => row.split(" "));
/** Words that say nothing about which setting it is. */
const EMPTY = new Set("a an the of to for in on at is are be it its i we you my your and or how what when where which that this with do does can want make makes set setting settings change more less much too very".split(" "));

const split = (text: string): string[] => text.replace(/([a-z])([A-Z])/g, "$1 $2").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").match(/[a-z0-9]+/g) ?? [];
/** What people call the settings that nearly every game has. */
const ALSO: Record<string, string> = {
  "time limit": "match game round duration", "wins needed": "rounds match best of", "ko target": "match kills points score to win", "win by": "goal how to win",
};
/** "Bombs" and "bomb", "walking" and "walk". */
const stem = (w: string) => (w.length > 5 ? w.replace(/(ings?|ed|es|s)$/, "") : w.length > 3 ? w.replace(/s$/, "") : w);

/** Are these the same but for a typo or two? Two swapped letters are one typo. */
export function close(a: string, b: string): boolean {
  const most = a.length >= 8 ? 2 : a.length >= 4 ? 1 : 0;
  if (!most || Math.abs(a.length - b.length) > most) return false;
  let older: number[] = [], old = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const now = [i];
    for (let j = 1; j <= b.length; j++) {
      now[j] = Math.min(old[j] + 1, now[j - 1] + 1, old[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) now[j] = Math.min(now[j], older[j - 2] + 1);
    }
    older = old; old = now;
  }
  return old[b.length] <= most;
}

interface Wanted { word: string; stem: string; /** Other words for it. */ same: Set<string>; /** Nobody knows this word, so it may be a typo. */ guess: boolean }
function wanted(word: string, known: Set<string>): Wanted {
  const s = stem(word), rows = SAME.filter((row) => row.some((w) => w === word || stem(w) === s)), guess = !rows.length && !known.has(s);
  return { word, stem: s, same: new Set((guess ? SAME.filter((row) => row.some((w) => close(word, w))) : rows).flat().map(stem)), guess };
}

/** From 0 for something else to 1 for the very same word. */
function like(w: Wanted, text: string): number {
  if (text === w.word) return 1;
  const s = stem(text);
  if (s === w.stem) return 0.95;
  if (text.startsWith(w.word)) return 0.85;
  if (w.word.length > 3 && text.includes(w.word)) return 0.6;
  // "Killstreak" and "streaks", "helicopter" and "heli".
  if (s.length > 3 && w.word.length > s.length + 2 && w.word.includes(s)) return 0.4;
  if (w.guess && close(w.word, text)) return 0.6;
  return w.same.has(s) ? (w.guess ? 0.35 : 0.5) : 0;
}

/** Below this part of the best result, it is only noise. */
const NOISE = 0.3;

const wantedWords = (query: string, known: Set<string>): Wanted[] => { const typed = split(query), useful = typed.filter((w) => !EMPTY.has(w)); return (useful.length ? useful : typed).map((w) => wanted(w, known)); };
const stems = (texts: string[]) => new Set(texts.flatMap(split).map(stem));

/** Which of these names somebody typed, also in between other words such as "blaster damage". */
export function called(query: string, names: Record<string, string>): string | undefined {
  const words = wantedWords(query, stems(Object.values(names))), sure = (w: Wanted, name: string) => { const best = Math.max(0, ...split(name).map((t) => like(w, t))); return best >= 0.85 ? best : 0; };
  const [best] = Object.entries(names).map(([id, name]) => [id, words.reduce((n, w) => n + sure(w, name), 0) - split(name).length / 100] as const).sort((a, b) => b[1] - a[1]);
  return best && best[1] > 0.5 ? best[0] : undefined;
}

/** A function that says how well something fits what somebody typed. 0 is not at all. `known` has every word that is anywhere in the settings. */
function matcher(query: string, known: Set<string>): (f: Findable) => number {
  const words = wantedWords(query, known), phrase = split(query).join(" ");
  return (f) => {
    const label = split(f.label), parts: [string[], number][] = [[label, 3], [split(f.place), 1.8], [split(f.help), 1], [split(`${f.more ?? ""} ${ALSO[f.label.toLowerCase()] ?? ""}`), 1]];
    let sum = 0, hits = 0;
    for (const w of words) {
      let best = 0;
      for (const [texts, weight] of parts) for (const t of texts) best = Math.max(best, like(w, t) * weight);
      if (best) hits++;
      sum += best;
    }
    if (!hits) return 0;
    if (` ${label.join(" ")}`.includes(` ${phrase}`)) sum += 2;
    // "Fire rate" is a better answer to "rate" than "How often the rate of fire changes".
    sum += 0.5 / label.length;
    // Every word that is nowhere to be found makes it much less likely.
    return sum * (hits / words.length) ** 3;
  };
}

/** What fits, the best first. */
export function find<T extends Findable>(query: string, all: readonly T[]): { item: T; score: number }[] {
  const score = matcher(query, stems(all.flatMap((f) => [f.label, f.place, f.help, f.more ?? ""]))), found = all.map((item) => ({ item, score: score(item) })).filter((r) => r.score > 0).sort((a, b) => b.score - a.score);
  return found.filter((r) => r.score >= found[0].score * NOISE);
}
