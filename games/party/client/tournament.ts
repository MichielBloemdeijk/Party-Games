import { COLORS, skinOf, TEAM_COLORS } from "../../../core/client/character.ts";
import { el, setText } from "../../../core/client/dom.ts";
import { sign } from "../../../core/client/game-signs.ts";
import { roundImage } from "../../../core/client/games.ts";
import { gameName } from "../../../core/client/long.ts";
import { menuSounds } from "../../../core/client/menu-sounds.ts";
import { face } from "../../../core/client/portraits.ts";
import { MAX_PLAYERS, TEAM_NAMES } from "../../../core/shared/config.ts";
import type { Order, PartyState, Seen } from "../schema.ts";
import type { Content } from "../spec.ts";
import { gameOf, type Entry } from "../playlist.ts";
import { chooseRound, offeredModes, roundOf, ticket } from "./round-picker.ts";
import { MAX_PRESETS, MAX_ROUNDS, MAX_TEAMS, NAME_LIMIT, PICKS, playable, problem, type Edit, type Setup, type Tournament } from "../tournament.ts";
import "./tournament.css";

const rounds = (n: number) => `${n} ${n === 1 ? "round" : "rounds"}`;
const format = (n: number) => n ? `${n} teams` : "Solo";
type ButtonProps = Partial<Pick<HTMLButtonElement, "ariaLabel" | "ariaPressed" | "className" | "disabled" | "hidden">>;
const button = (label: string, press: () => void, props: ButtonProps = {}) =>
  el("button", { type: "button", ...props, onclick: () => { menuSounds.press(); press(); } }, label);
const note = (text: string) => el("p", { className: "note2" }, text);
const big = (game: string) => roundOf(game)?.big;
/** What everybody votes for, in words. */
export const kinds = { some: "All games", none: "Short games", only: "Long games" } as const;
const picks = { three: ["Vote · 3 games", "Before every round, everybody votes for one of three games."], all: ["Vote · All games", "Before every round, everybody votes for any game. A game only comes back once all others were played."], host: ["Host picks", "The host makes a playlist now."] } as const;
type Page = "Games" | "Playlist" | "Teams" | "Presets";

/** A shared playlist in the lobby. Everybody can see the host's changes and move their own veto. */
export class TournamentEditor {
  /** The button for it in the menu: another way into Party. */
  readonly other = { label: "Tournament", sign: "crown" as const, act: () => { if (this.state.setup) this.show(); else this.edit({ op: "open" }); }, shown: () => this.state.phase === "lobby" && (this.self.host || !!this.state.setup) };
  readonly schedule = el("div", { className: "cup-schedule plate2" });
  private menuView?: Content;
  private readonly root = el("dialog", { className: "tourney", ariaLabel: "Tournament" });
  private readonly browser = el("section", { className: "browser" });
  private readonly order = el("section", { className: "playlist" });
  private readonly tabs = el("nav", { className: "pad-tabs" });
  private readonly footer = el("footer");
  private readonly ready = el("span");
  private readonly name = el("input", { placeholder: "Preset name", ariaLabel: "Preset name", maxLength: NAME_LIMIT });
  private readonly search = el("input", { type: "search", placeholder: "Find a game", ariaLabel: "Find a game" });
  private readonly short = matchMedia("(max-width: 820px)");
  private picker?: HTMLDialogElement;
  private editing?: number;
  private page: Page = "Games";
  private filter = "All";
  private draft!: Setup;
  private content!: Content;
  private key = "";
  private confirm?: { op: "replace" | "delete"; name: string };
  private get self() { return this.state.players.get(this.me)!; }
  constructor(private state: PartyState, private me: string, private send: (o: Order) => void, private bots: (n: number) => void, private setReady: (ready: boolean) => void) {
    this.root.append(el("header", {}, button("Back", () => this.close(), { className: "candy small", ariaLabel: "Back to Party" }), el("h1", {}, "Tournament"), this.ready), this.tabs, this.browser, this.order, this.footer);
    document.body.append(this.root);
    this.root.oncancel = (e) => { e.preventDefault(); this.close(); };
    this.root.onclose = () => document.querySelector<HTMLElement>("#menu .other button")?.focus({ preventScroll: true });
    // The lobby underneath must not move its focus, trigger emotes, or open the console.
    addEventListener("keydown", (e) => { if (this.root.open) e.stopImmediatePropagation(); }, true);
    this.short.onchange = () => { if (this.root.open) this.turn(!this.short.matches && this.page === "Playlist" ? "Teams" : this.page); };
  }
  private edit(e: Edit): void { this.send({ k: "tournament", ...e }); }
  private close(): void {
    if (this.self.host) this.edit({ op: "close" });
    else this.root.close();
  }
  private show(): void {
    this.search.value = this.name.value = ""; this.filter = "All";
    this.turn(this.self.host ? "Games" : this.short.matches ? "Playlist" : "Teams");
    this.root.showModal();
  }
  private turn(page: Page): void {
    this.page = page; this.confirm = undefined;
    this.render();
    this.browser.scrollTop = 0;
  }
  /** A tournament has a fixed playlist. Show it in the pause menu where the usual settings would be. */
  showSchedule(s: Seen | null): void {
    this.menuView = undefined;
    const t = s?.tournament;
    if (!t || !s) { this.schedule.replaceChildren(); return; }
    this.schedule.replaceChildren(el("h2", {}, `Tournament · ${format(t.teams)}`), ...(t.voting ? [] : [note("Return to the lobby to change the playlist.")]),
      ...(t.voting ? [note(`${rounds(t.voting.rounds)}. Everybody votes for each game.`)] : []), el("ol", {}, ...t.games.map((item, i) => {
        const { name, title, details } = ticket(item, this.content?.world.main.round);
        return el("li", { className: i + 1 === s.round ? "current" : "" }, [name, title !== name && title, details].filter(Boolean).join(" · "));
      })));
  }
  /** Let the ticket and its hint describe this series without changing the saved Party settings. */
  forMenu(content: Content, s: Seen | null): Content {
    if (!s?.tournament) return content;
    if (!this.menuView || content !== this.content) {
      const { mode, level } = this.state;
      const about = `Round ${s.round} of ${s.rounds}.${s.tournament.voting ? " Everybody votes for the next game." : " Open the playlist to see all the games."}`;
      this.menuView = {
        ...content,
        modes: { ...content.modes, [mode]: { ...content.modes[mode], name: "Tournament", about } },
        levels: { ...content.levels, [level]: { ...content.levels[level], name: format(s.tournament.teams) } },
      };
    }
    return this.menuView;
  }
  update(content: Content): void {
    this.content = content;
    if (this.picker?.open && (!this.state.setup || !this.self.host)) this.picker.close();
    if (!this.state.setup) {
      this.key = "";
      if (this.root.open) this.root.close();
      return;
    }
    const key = this.state.setup + JSON.stringify([...this.state.players].map(([id, p]) => [id, p.name, p.color, p.skin, p.host, p.ready]));
    if (key === this.key) return;
    const first = !this.key;
    this.key = key;
    const next = JSON.parse(this.state.setup) as Setup;
    if (this.picker?.open && (this.editing !== undefined && JSON.stringify(next.games[this.editing]) !== JSON.stringify(this.draft.games[this.editing])
      || JSON.stringify(next.excluded) !== JSON.stringify(this.draft.excluded))) this.picker.close();
    this.draft = next;
    if (first || (!this.root.open && this.self.host)) this.show();
    else if (this.root.open) this.render();
  }

  private render(): void {
    const d = this.draft, host = this.self.host, voting = d.voting.pick !== "host", live = voting ? d.voting.rounds : playable(d).length, issue = problem(d);
    const guests = [...this.state.players.values()].filter((p) => !p.bot && !p.host);
    setText(this.ready, guests.length ? `${guests.filter((p) => p.ready).length} of ${guests.length} ready` : "");
    const pages: Page[] = !host ? ["Teams"] : voting ? ["Games", "Teams"] : ["Games", "Teams", "Presets"];
    this.root.classList.toggle("voting", voting);
    if (this.short.matches && !voting) pages.splice(host ? 1 : 0, 0, "Playlist");
    if (!pages.includes(this.page)) this.page = pages[0];
    const current = document.activeElement as HTMLElement | null, label = current?.ariaLabel;
    const scroll = this.browser.scrollTop, top = this.order.scrollTop;
    this.tabs.replaceChildren(...pages.map((p) => button(p === "Playlist" ? `List (${live})` : p, () => this.turn(p), { ariaLabel: p, ariaPressed: String(p === this.page) })));
    this.browser.hidden = this.page === "Playlist";
    this.order.hidden = voting || (this.short.matches && !this.browser.hidden);
    if (!this.browser.hidden) this.browser.replaceChildren(...(this.page === "Games" ? [...this.picks(), ...(voting ? this.votes() : this.catalogue())] : this.page === "Teams" ? this.teams() : this.presets()));
    if (!this.order.hidden) this.playlist();
    const status = el("div", { role: "status" }, el("b", {}, `${rounds(live)} · ${format(d.teams)}`), note(voting && !host ? picks[d.voting.pick][1] : issue && !host ? "Waiting for the host" : issue || (live > 1 ? `Final ×${this.content.world.main.final}` : "")));
    this.footer.replaceChildren(status, host ? button("Start tournament", () => this.edit({ op: "start" }), { className: "candy gold", disabled: !!issue })
      : button(this.self.ready ? "Ready" : "I’m ready", () => this.setReady(!this.self.ready), { className: "candy " + (this.self.ready ? "on" : "gold"), ariaPressed: String(this.self.ready) }));
    this.browser.scrollTop = scroll; this.order.scrollTop = top;
    if (this.root.open && label) [...this.root.querySelectorAll<HTMLElement>("[aria-label]")].find((e) => e.ariaLabel === label)?.focus({ preventScroll: true });
  }

  private choose(item: Entry, index?: number): void {
    const game = gameOf(item);
    this.editing = index;
    this.picker = chooseRound(item, this.draft, index === undefined ? "Add round" : "Save changes", big(game) ?? this.content.world.main.round, (settings) => {
      if (index === undefined) this.edit({ op: "add", game, settings });
      else this.edit({ op: "configure", index, game, settings, previous: item });
    });
  }

  /** Who picks the games. */
  private picks(): HTMLElement[] {
    const { pick } = this.draft.voting;
    return [el("div", { className: "controls who-picks" }, ...(["three", "all", "host"] as const satisfies readonly (typeof PICKS)[number][]).map((p) =>
      button(picks[p][0], () => this.edit({ op: "voting", pick: p }), { ariaLabel: picks[p][0], ariaPressed: String(p === pick) }))), note(picks[pick][1])];
  }
  /** All there is to choose before a tournament with votes. */
  private votes(): HTMLElement[] {
    const { rounds: n, long } = this.draft.voting, step = (by: number) => this.edit({ op: "voting", rounds: n + by });
    return [
      el("h2", {}, "Rounds"),
      el("div", { className: "controls count" }, button("−", () => step(-1), { ariaLabel: "One round less", disabled: n <= 1 }), el("strong", {}, String(n)), button("+", () => step(1), { ariaLabel: "One round more", disabled: n >= MAX_ROUNDS })),
      el("div", { className: "controls" }, ...[4, 8, 12, 20].map((k) => button(String(k), () => this.edit({ op: "voting", rounds: k }), { ariaLabel: rounds(k), ariaPressed: String(k === n) }))),
      el("h2", {}, "Vote for"),
      el("div", { className: "controls" }, ...(["some", "none", "only"] as const).map((k) => button(kinds[k], () => this.edit({ op: "voting", long: k }), { ariaLabel: kinds[k], ariaPressed: String(k === long) }))),
      note("Every game starts with settings that suit it. After the vote you have a moment to change the mode, map or time."),
    ];
  }

  private catalogue(): HTMLElement[] {
    const d = this.draft, list = el("div", { className: "catalogue" });
    const filters = el("div", { className: "filters" }, this.search, ...["All", "Short", "Long"].map((kind) =>
      button(kind, () => { this.filter = kind; this.render(); }, { ariaLabel: kind, ariaPressed: String(this.filter === kind) })));
    const show = () => {
      const match = this.search.value.trim().toLowerCase();
      const games = d.available.filter((g) => (this.filter === "All" || !!big(g) === (this.filter === "Long")) &&
        [gameName(g), ...offeredModes(g, d).map(([, v]) => v.name)].some((s) => s.toLowerCase().includes(match)));
      list.replaceChildren(...games.map((g) => {
        const name = gameName(g), seconds = big(g), n = d.games.filter((item) => gameOf(item) === g).length;
        const menu = roundOf(g)?.tournament, variants = offeredModes(g, d).length;
        const b = button("", () => menu ? this.choose(g) : this.edit({ op: "add", game: g }), { ariaLabel: `Add ${name}`, disabled: d.games.length >= MAX_ROUNDS });
        const duration = seconds ? `Up to ${Math.ceil(seconds / 60)} min` : "Short";
        const subtitle = variants > 1 ? `${variants} modes` : menu?.maps ? "Pick a map" : duration;
        b.append(el("img", { alt: "", src: roundImage(g) }), el("b", {}, name), el("small", {}, subtitle), el("i", {}, menu ? "›" : "+"));
        if (n) b.append(el("strong", {}, `×${n}`));
        return b;
      }));
      if (!games.length) list.append(note(d.available.length ? "No games match this search." : "Start another game on this server to add it here."));
    };
    this.search.oninput = show; show();
    const help = d.games.length >= MAX_ROUNDS ? note(`The playlist is full at ${MAX_ROUNDS} rounds.`) : note("Choose a game. Each round can have different settings.");
    if (d.games.length < MAX_ROUNDS) help.classList.add("tap-hint");
    return [filters, help, list];
  }

  private playlist(): void {
    const d = this.draft, mine = d.vetoes[this.me], live = playable(d);
    const hint = mine ? el("div", { className: "row" }, note(`Your veto · ${gameName(mine)}`), ...(!d.games.some((item, i) => gameOf(item) === mine && !d.unavailable.includes(i)) ? [button("Undo", () => this.edit({ op: "veto", game: "" }))] : [])) :
      note("One veto each. A veto skips every copy of a game.");
    this.order.replaceChildren(el("h2", {}, "Playlist"), hint);
    if (!d.games.length) {
      this.order.append(el("div", { className: "empty" }, sign("flag"), el("b", {}, this.self.host ? "Pick the first game" : "The host is picking games")));
      if (this.self.host && this.short.matches) this.order.append(button("Add games", () => this.turn("Games"), { className: "candy" }));
    }
    let n = 0;
    for (const [i, item] of d.games.entries()) {
      const game = gameOf(item), { name, title, details } = ticket(item, this.content.world.main.round);
      const out = d.unavailable.includes(i), by = Object.keys(d.vetoes).filter((id) => d.vetoes[id] === game);
      const skipped = out || !!by.length, at = skipped ? "×" : String(++n);
      const status = out ? "Unavailable" : by.length ? `Vetoed by ${by.map((id) => id === this.me ? "you" : this.state.players.get(id)?.name).join(", ")}` : n === live.length && n > 1 ? "Final" : "";
      const gameTitle = el("div", { className: "round-name" }, el("b", {}, name));
      if (title !== name) gameTitle.append(el("span", {}, title));
      if (details) gameTitle.append(el("span", {}, details));
      if (status) gameTitle.append(el("small", {}, status));
      const row = el("div", { className: "round-row" + (skipped ? " skipped" : "") }, el("b", { className: "number" }, at), gameTitle);
      const controls = el("div", { className: "controls" });
      if (!out) controls.append(button(mine === game ? "Undo" : "Veto", () => this.edit({ op: "veto", game: mine === game ? "" : game }),
        { ariaLabel: `${mine === game ? "Undo veto for" : "Veto"} ${name}, row ${i + 1}`, ariaPressed: String(mine === game) }));
      if (this.self.host) {
        if (d.available.includes(game) && (roundOf(game)?.tournament || roundOf(game)?.laws.length)) {
          controls.prepend(button("Edit", () => this.choose(item, i), { ariaLabel: `Edit ${name}, row ${i + 1}`, className: "configure" }));
        }
        for (const by of [-1, 1] as const) controls.append(button(by < 0 ? "↑" : "↓", () => this.edit({ op: "move", index: i, by }),
          { ariaLabel: `Move ${name} ${by < 0 ? "up" : "down"}, row ${i + 1}`, disabled: !d.games[i + by] }));
        controls.append(button("×", () => this.edit({ op: "remove", index: i }), { ariaLabel: `Remove ${name}, row ${i + 1}`, className: "remove" }));
      }
      row.append(controls); this.order.append(row);
    }
  }

  private teams(): HTMLElement[] {
    const d = this.draft, host = this.self.host, players = [...this.state.players].sort(([, a], [, b]) => Number(a.bot) - Number(b.bot));
    const count = players.filter(([, p]) => p.bot).length;
    const out = [el("h2", {}, host ? "Choose teams" : format(d.teams))];
    if (host) out.push(el("div", { className: "controls" }, ...[0, ...Array.from({ length: MAX_TEAMS - 1 }, (_, i) => i + 2)].map((n) =>
      button(n ? String(n) : "Solo", () => this.edit({ op: "teams", count: n }), { ariaLabel: format(n), disabled: n > players.length, ariaPressed: String(n === d.teams) }))));
    out.push(note(d.teams ? "Your team scores the average of your points each round, rounded to the nearest point." : "Play solo. The player with the most points wins."));
    if (host) out.push(el("div", { className: "row" }, el("b", {}, `${count} ${count === 1 ? "bot" : "bots"}`),
      button("−", () => this.bots(count - 1), { ariaLabel: "Remove a bot", disabled: !count }),
      button("+", () => this.bots(count + 1), { ariaLabel: "Add a bot", disabled: count >= 8 || players.length >= MAX_PLAYERS }),
      ...(d.teams ? [button("Balance", () => this.edit({ op: "balance" }), { ariaLabel: "Balance teams" })] : [])));
    for (const [id, p] of players) {
      const team = d.sides[id], card = el("div", { className: "row player" }, face(COLORS[p.color], skinOf(this.content, p)), el("b", {}, p.name, el("small", {}, id === this.me ? "You" : p.bot ? "Bot" : p.host ? "Host" : p.ready ? "Ready" : "")));
      if (team) {
        card.style.setProperty("--team", TEAM_COLORS[team]);
        const select = el("select", { ariaLabel: `Team for ${p.name}`, disabled: !host },
          ...TEAM_NAMES.slice(1, d.teams + 1).map((name, i) => el("option", { value: String(i + 1), selected: i + 1 === team }, name)));
        select.onchange = () => this.edit({ op: "assign", player: id, team: Number(select.value) });
        card.append(select);
      }
      out.push(card);
    }
    return out;
  }

  private presets(): HTMLElement[] {
    const d = this.draft;
    const save = button("Save", () => {
      const name = this.name.value.trim();
      if (d.presets.some((p) => p.name.toLowerCase() === name.toLowerCase())) { this.confirm = { op: "replace", name }; this.render(); return; }
      this.edit({ op: "save", name }); this.name.value = ""; update();
    });
    const update = () => {
      const name = this.name.value.trim(), full = d.presets.length >= MAX_PRESETS;
      save.disabled = !d.games.length || !name || full && !d.presets.some((p) => p.name.toLowerCase() === name.toLowerCase());
    };
    this.name.oninput = update; update();
    const out = [el("h2", {}, "Saved on this server"), note("Keep the full playlist and team assignments. Everybody gets a new veto next time."),
      el("div", { className: "row" }, this.name, save)];
    if (d.presets.length >= MAX_PRESETS) out.push(note("Replace or delete a preset to make room."));
    if (!d.games.length) out.push(note("Add a game before saving."));
    for (const { name, rounds: n, teams } of d.presets) {
      const confirm = this.confirm?.name.toLowerCase() === name.toLowerCase() ? this.confirm.op : "";
      const row = el("div", { className: "row preset" }, el("b", {}, name, el("small", {}, `${rounds(n)} · ${format(teams)}`)));
      if (confirm) row.append(button(confirm === "delete" ? "Delete?" : "Replace?", () => {
        this.edit({ op: confirm, name }); this.confirm = undefined; this.name.value = ""; this.render();
      }, { className: "remove" }), button("Cancel", () => { this.confirm = undefined; this.render(); }));
      else row.append(button("Load", () => { this.edit({ op: "load", name }); this.turn(this.short.matches ? "Playlist" : "Teams"); }, { ariaLabel: `Load ${name}` }),
        button("Delete", () => { this.confirm = { op: "delete", name }; this.render(); }, { ariaLabel: `Delete ${name}` }));
      out.push(row);
    }
    return out;
  }
}

/** Team totals stay visible above the individual players on their pillars. */
export function teamScores(t: Tournament | undefined, me: string, paid: boolean): HTMLElement[] {
  if (!t?.teams) return [];
  return [el("div", { className: "team-scores" }, ...t.scores.map((s) => {
    const row = el("div", { className: t.sides[me] === s.team ? "mine" : "" },
      el("b", {}, TEAM_NAMES[s.team]), el("strong", {}, String(s.points)), ...(paid ? [el("span", {}, `+${s.gain}`)] : []));
    row.style.setProperty("--team", TEAM_COLORS[s.team]);
    return row;
  }))];
}

/** A big screen sees what is coming, without joining the lobby or taking a veto. */
let preview = "";
export function watchSetup(state: PartyState, top: HTMLElement, cards: HTMLElement, seconds: number): boolean {
  if (!state.setup) { preview = ""; return false; }
  const key = state.setup + seconds + [...state.players.values()].map((p) => p.name).join();
  if (preview === key && cards.querySelector(".cup-preview")) return true;
  preview = key;
  const d = JSON.parse(state.setup) as Setup, voting = d.voting.pick !== "host", games = voting ? [] : playable(d);
  top.replaceChildren(el("h1", {}, "Tournament"), el("p", {}, `${rounds(voting ? d.voting.rounds : games.length)} · ${format(d.teams)}`));
  const box = el("div", { className: "cup-preview" });
  if (games.length) {
    box.append(el("div", { className: "schedule" }, ...games.slice(0, 4).map((item, i) => {
      const { name, title, image, details } = ticket(item, seconds);
      return el("div", {}, el("img", { alt: "", src: image }), el("b", {}, `${i + 1}. ${name}`),
        ...(name !== title ? [el("span", {}, title)] : []), ...(details ? [el("small", {}, details)] : []));
    })));
    if (games.length > 4) box.append(note(`And ${rounds(games.length - 4)} after that`));
  } else box.append(note(voting ? picks[d.voting.pick][1] : "The host is picking games"));
  const vetoed = voting ? [] : [...new Set(Object.values(d.vetoes).filter((g) => d.games.some((item) => gameOf(item) === g)))];
  if (vetoed.length) box.append(note(`Vetoed · ${vetoed.map(gameName).join(", ")}`));
  if (d.teams) box.append(el("div", { className: "team-scores" }, ...TEAM_NAMES.slice(1, d.teams + 1).map((name, i) => {
    const people = [...state.players].filter(([id]) => d.sides[id] === i + 1).map(([, p]) => p.name);
    const line = el("div", {}, el("b", {}, name), people.join(", "));
    line.style.setProperty("--team", TEAM_COLORS[i + 1]); return line;
  })));
  cards.replaceChildren(box);
  return true;
}
