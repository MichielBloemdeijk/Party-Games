import { TEAM_NAMES } from "../shared/config.ts";
import { PRACTICE, type MatchState, type MatchPlayer } from "../shared/match.ts";
import { el, setText } from "./dom.ts";
import "./score-strip.css";

interface Entry { id: string; name: string; color: string; score: number; label: string; team: number }
const clock = (s: number) => Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");

/** Keep the top three visible. Anyone on the couch can pick a player or give the camera back to the director. */
export class ScoreStrip {
  private title = el("strong");
  private status = el("span", { className: "tv-clock" });
  private board = el("div", { className: "tv-board" });
  private caption = el("div", { className: "tv-caption" });
  private flash = el("div", { className: "tv-call", hidden: true });
  private slate = el("div", { className: "tv-wait" });
  private choices = el("div", { className: "tv-picks", hidden: true });
  private follow = el("button", { className: "tv-follow", type: "button", hidden: true, ariaExpanded: "false" });
  private root = el("div", { className: "tv-show" },
    this.slate, el("div", { className: "tv-program" },
      el("div", { className: "tv-line" }, el("b", {}, "Live"), this.title, this.status), this.caption),
    this.board, this.flash, this.follow, this.choices);
  private lead = "";
  private hide = 0;
  private showing = "";
  private roster = "";

  constructor(private game: { name: string; image: string }, private pin: (id: string) => void) {
    document.body.classList.add("on-air");
    document.body.append(this.root);
    this.slate.style.setProperty("--still", 'url("' + game.image + '")');
    this.wait("Joining…");
    this.follow.onclick = () => this.expand(!!this.choices.hidden);
    addEventListener("keydown", e => { if (e.key === "Escape" && !this.choices.hidden) { e.preventDefault(); this.expand(false); this.follow.focus(); } });
    document.addEventListener("pointerdown", e => { if (e.target !== this.follow && !this.choices.contains(e.target as Node)) this.expand(false); });
  }
  private expand(on: boolean) {
    this.choices.hidden = !on;
    this.follow.ariaExpanded = String(on);
  }
  wait(message: string, scores = false) {
    this.root.classList.toggle("standby", !scores);
    this.root.classList.add("holding"); this.follow.hidden = true;
    if (this.showing === message) return;
    this.showing = message; this.flash.hidden = true;
    this.slate.replaceChildren(el("strong", {}, this.game.name), el("span", {}, message));
    this.expand(false);
  }
  resetLead() { this.lead = ""; this.flash.hidden = true; }
  get busy(): boolean { return !this.choices.hidden || !this.flash.hidden || this.status.classList.contains("closing"); }
  reset() { this.resetLead(); this.expand(false); }
  private standings(list: Entry[], total?: (n: number) => number) {
    if (!list.some(e => e.team)) return list;
    const groups = new Map<number, Entry>();
    for (const e of list) {
      if (!e.team) continue;
      const row = groups.get(e.team) ?? { ...e, name: TEAM_NAMES[e.team] ?? "Team " + e.team, id: "team-" + e.team, score: 0 };
      row.score = total ? total(e.team) : row.score + e.score;
      row.label = String(Math.round(row.score));
      groups.set(e.team, row);
    }
    return [...groups.values()].sort((a, b) => b.score - a.score);
  }
  update(list: Entry[], focus: string, lock: string, state: MatchState<MatchPlayer>, mode: { name?: string; timeLimit: number } | undefined,
      wait?: string, caption?: string, social?: boolean, total?: (team: number) => number, track = true, remaining?: number) {
    const play = state.phase === "playing", end = state.phase === "results";
    const left = Math.max(0, Math.ceil(remaining ?? (play && mode?.timeLimit ? mode.timeLimit - state.timer : state.timer)));
    const status = play ? clock(left) : end ? "Results" : state.phase === "lobby" ? "Lobby" : state.practice === PRACTICE.on ? "Practice" : clock(left);
    setText(this.title, mode?.name || this.game.name);
    setText(this.status, status);
    this.status.classList.toggle("closing", play && (remaining !== undefined || !!mode?.timeLimit) && left <= 10);
    setText(this.caption, end && state.winner ? state.winner : caption || "");
    if (wait) this.wait(wait, play && list.length > 0);
    else {
      this.showing = ""; this.root.classList.remove("holding");
      this.follow.hidden = !track || list.length < 2;
      if (this.follow.hidden) this.expand(false);
      const watching = list.find(e => e.id === focus);
      this.follow.style.setProperty("--who", watching?.color ?? "#ffffff");
      setText(this.follow, (lock ? "Following  ·  " : "Auto  ·  ") + (watching?.name || "All"));
      this.follow.ariaLabel = "Choose camera, " + this.follow.textContent;
      const roster = JSON.stringify([lock, ...list.map(p => [p.id, p.name, p.color]).sort()]);
      if (roster !== this.roster) {
        this.roster = roster;
        const pick = (id: string, label: string, color = "#ffcc54") => {
          const b = el("button", { type: "button", ariaPressed: String(lock === id), onclick: () => { this.pin(id); this.expand(false); this.follow.focus(); } }, label);
          b.style.setProperty("--who", color); return b;
        };
        this.choices.replaceChildren(pick("", "Auto camera"), ...list.map(e => pick(e.id, e.name, e.color)));
      }
    }
    const rows = social || state.phase === "lobby" ? [] : this.standings(list, total).slice(0, list.some(e => e.team) ? 4 : 3);
    const first = rows[0], sole = first && play && first.score > (rows[1]?.score ?? -Infinity);
    if (!sole || wait) this.flash.hidden = true;
    if (sole) {
      if (this.lead && this.lead !== first.id && !wait) {
        // A second pass may happen before the call vanishes. Never announce the runner-up.
        if (this.flash.hidden) {
          this.flash.hidden = false;
          clearTimeout(this.hide); this.hide = window.setTimeout(() => { this.flash.hidden = true; }, 1800);
        }
        setText(this.flash, first.name + " takes the lead!");
      }
      this.lead = first.id;
    }
    while (this.board.childElementCount > rows.length) this.board.lastElementChild!.remove();
    rows.forEach((e, i) => {
      let row = this.board.children[i] as HTMLElement | undefined;
      if (!row) { row = el("div", {}, el("i"), el("span"), el("b")); this.board.append(row); }
      row.style.setProperty("--who", e.color);
      setText(row.children[0], String(rows.findIndex(p => p.score === e.score) + 1));
      setText(row.children[1], e.name); setText(row.children[2], e.label);
    });
  }
}
