import "./night.css";
import type { Night, NightPlayer } from "../shared/night.ts";
import { el } from "./dom.ts";
import { nth } from "./game-bits.ts";
import { GAMES, roundImage } from "./games.ts";
import { menuSounds } from "./menu-sounds.ts";
import { groupPhoto, outfit } from "./night-photo.ts";
import { Pane } from "./pane.ts";
import { face } from "./portraits.ts";
import { icon } from "./wardrobe.ts";

const CAMERA = '<path fill-rule="evenodd" d="M3 5h4l2-3h6l2 3h4q3 0 3 3v11q0 3-3 3H3q-3 0-3-3V8q0-3 3-3zm9 2a6 6 0 1 0 0 12 6 6 0 0 0 0-12zm0 2.5a3.5 3.5 0 1 1 0 7 3.5 3.5 0 0 1 0-7z"/>';
const title = "Night recap";
function game(key: string): string {
  const [id, mode] = key.split("/"), card = GAMES[id];
  return card?.rounds?.[mode]?.name ?? card?.name ?? id;
}
const many = (n: number, word: string, plural = word + "s") => `${n} ${n === 1 ? word : plural}`;
let pane: NightPane | undefined;
/** The window itself, for among the leaderboards. It is only made when somebody asks for it. */
export const nightPane = (): Pane => (pane ??= new NightPane());

/** On the first page and at the end of a long game. Only open a studio when someone asks for a picture. */
export function nightButton(): HTMLButtonElement {
  const props = {
    className: "night-button", ariaLabel: title, tip: { name: title, text: "See tonight’s highlights and save a group photo." },
    onclick: () => { menuSounds.press(); nightPane().toggle(true); },
  };
  return el("button", props, icon(CAMERA), el("span", {}, title));
}
/** The host has started another match while someone was reading. */
export function closeNight(): void { pane?.toggle(false); }

class NightPane extends Pane {
  private dialog = el("dialog", { className: "night-dialog", ariaLabel: title, oncancel: (e) => { e.preventDefault(); this.toggle(false); } });
  private asked = 0;
  constructor() {
    super("night");
    this.dialog.append(this.box); document.body.append(this.dialog);
    // Keep game shortcuts (including starting a new match) out of the picture.
    this.dialog.onkeydown = (e) => e.stopPropagation();
  }
  override toggle(on = this.box.hidden): void {
    if (on === !this.box.hidden) return;
    if (on) {
      this.fill(title, [], [el("p", { role: "status" }, "Gathering tonight’s results…")]);
      this.dialog.showModal();
      void this.refresh();
    } else {
      this.asked++;
      this.dialog.close();
      this.fill(title, [], []);
    }
    super.toggle(on);
    if (on) this.box.querySelector<HTMLButtonElement>(".close")?.focus({ preventScroll: true });
  }
  private async refresh(): Promise<void> {
    const asked = ++this.asked;
    let data: Night | undefined;
    try {
      const res = await fetch("/night", { method: "POST", signal: AbortSignal.timeout(6000) });
      if (res.ok) data = await res.json();
    } catch { /* Leave a way to try again. */ }
    if (asked !== this.asked) return;
    const sheet = this.box.querySelector<HTMLElement>(".sheet")!;
    if (!data?.people.length) {
      sheet.replaceChildren(el("div", { className: "night-empty", role: "status" }, icon(CAMERA),
        el("h2", {}, data ? "Who’s in the photo?" : "Lost the connection"),
        el("p", {}, data ? "Finish a game to see tonight’s highlights and take a group photo. Even a game against bots counts." : "We couldn’t get tonight’s results. Check your connection to the host."),
        el("button", { className: "candy", onclick: () => void this.refresh() }, data ? "Check again" : "Try again")));
      return;
    }
    const { games, people } = data;
    const total = games.reduce((sum, g) => sum + g.matches, 0);
    const stories = el("div", { className: "night-stories" },
      el("div", { className: "night-count" }, many(people.length, "player"), " · ", many(games.length, "game"), " · ", many(total, "result")), ...moments(data));
    sheet.replaceChildren(el("div", { className: "night-cover" }, souvenir(data), stories),
      el("h2", {}, "Everyone’s highlights"), el("div", { className: "night-crew" }, ...people.map(highlight)),
      el("h2", {}, "What we played"), el("div", { className: "night-games" }, ...games.map((g) => {
        const src = roundImage(g.game);
        return el("div", {}, ...(src ? [el("img", { alt: "", src })] : []), el("span", {}, game(g.game)), el("b", {}, `×${g.matches}`));
      })),
      el("p", { className: "night-note" }, "Tonight ends at 6 am on the host’s clock. Rounds and final standings count as separate results."));
    sheet.scrollTop = 0;
  }
}

function moments({ people, comeback: c, pact, betrayal: b }: Night): HTMLElement[] {
  const out: HTMLElement[] = [];
  const story = (title: string, who: string, what: string) => out.push(el("article", {},
    el("h3", {}, title), el("b", {}, who), el("span", {}, what)));
  if (c) story("Biggest comeback", people[c.player].name, `${nth(c.place)} in ${game(c.from)} → 1st in ${game(c.to)}`);
  if (pact) {
    const side = (ids: number[]) => ids.map((i) => people[i].name).join(" & ");
    story("Biggest betrayal", `${side(pact.by)} → ${side(pact.against)}`, `${game(pact.game)} · Broke ${many(pact.times, "pact")} and paid ${many(pact.cost, "star")}.`);
  } else if (b) story("Biggest betrayal", `${people[b.player].name} → ${people[b.victim].name}`, `Teammates in ${game(b.together)} → ${b.kind} ×${b.times} in ${game(b.game)}`);
  const wins = Math.max(...people.map((p) => p.wins));
  if (out.length < 2 && wins) {
    const winners = people.filter((p) => p.wins === wins);
    story(winners.length > 1 ? "Shared crown" : "Most wins", winners.map((p) => p.name).join(" & "), many(wins, "first place") + (winners.length > 1 ? " each" : ""));
  }
  if (out.length < 2) {
    const p = people.find((p) => p.stat);
    if (p?.stat) story("Caught on camera", p.name, oddity(p.stat));
  }
  if (!out.length) story("First outing", "The crew is here", "Keep playing to collect wins, comebacks and betrayals.");
  return out;
}

const oddity = (s: NonNullable<NightPlayer["stat"]>) => `${s.label} ${s.unit ? "· " : "×"}${s.value.toLocaleString("en", { maximumFractionDigits: 1 })}${s.unit} · ${game(s.game)}`;
function highlight(p: NightPlayer): HTMLElement {
  const { color, skin } = outfit(p), portrait = face(color, skin);
  const card = el("article", {}, portrait, el("div", {},
    el("b", {}, p.name), el("small", {}, `${many(p.matches, "match", "matches")} · ${many(p.wins, "win")}`)),
    el("span", {}, p.best ? `Best finish · ${nth(p.best.place)} in ${game(p.best.game)}` : "Had to leave before the finish"),
    ...(p.stat ? [el("strong", {}, oddity(p.stat))] : []));
  card.style.setProperty("--player", color);
  return card;
}

/** The download stays on the device. Taking another pose never uploads the old one. */
function souvenir({ people, date }: Night): HTMLElement {
  const day = new Date(`${date}T12:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }).toUpperCase();
  const frame = el("div", { className: "night-frame", role: "status" });
  let photo: HTMLCanvasElement | undefined;
  const save = el("button", { className: "candy small gold", onclick: () => {
    if (!photo) return;
    menuSounds.press();
    const a = el("a", { download: `game-night-${date}.png`, href: photo.toDataURL("image/png") });
    a.click();
  } }, "Save photo");
  const pose = el("button", { className: "candy small", onclick: () => { menuSounds.press(); void shoot(); } }, "New pose");
  async function shoot(): Promise<void> {
    save.disabled = pose.disabled = true;
    frame.replaceChildren("Say cheese!");
    try {
      photo = await groupPhoto(people, day);
      frame.replaceChildren(photo);
      save.disabled = false;
    } catch {
      frame.replaceChildren("Couldn’t take the photo. Try a new pose.");
    }
    pose.disabled = false;
  }
  void shoot();
  return el("div", { className: "night-shot" }, frame, el("div", { className: "night-tools" }, pose, save));
}
