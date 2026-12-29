import { explain } from "../../../core/client/tooltip.ts";
import { hintsNow, padOn } from "../../../core/client/pad.ts";
import { $, el } from "../../../core/client/dom.ts";
import type { HelpPart } from "../../../core/client/help.ts";
import { gameIcon, gameName } from "../../../core/client/long.ts";
import { FINALE, UNITS, UNIT_IDS, sizeOf, type Unit } from "../../../core/shared/finale.ts";
import { place } from "../../../core/client/story.ts";
import { LAWS, type Law } from "../../../core/shared/laws.ts";
import { WHY } from "../../../core/shared/ship.ts";
import type { CampaignOrder, Front, Mine, Seen } from "../campaign-sim.ts";
import type { Campaign, Stars } from "../campaign.ts";
import type { World } from "../rules.ts";
import { GOALS, IDEAS, KINDS, TWISTS, type CampaignSettings, type Goal, type Idea, type Kind, type Twist } from "../spec.ts";

export const KIND = { energy: "⚡", minerals: "💎", science: "🧪" } as const satisfies Record<Kind, string>;
const UNIT = { dart: "Darts", tank: "Tanks", bomber: "Bombers" } as const satisfies Record<Unit, string>;
/** How long a round takes, for a guess of how long everything takes. */
const MINUTES = 3;
const dot = (color: string) => { const i = el("i", { className: "dot" }); i.style.background = color; return i; };
const tap = () => (padOn() ? "Pick" : "Tap");
const list = (names: string[]) => (names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`);
const time = (s: number) => `${Math.floor(Math.max(0, s) / 60)}:${String(Math.floor(Math.max(0, s) % 60)).padStart(2, "0")}`;
const hours = (min: number) => (min < 55 ? `${Math.max(5, Math.round(min / 5) * 5)} minutes` : `${Math.round(min / 30) / 2} hours`);
export const stars = (n: number) => String(Math.round(n * 10) / 10);

/** Somebody holds every place, and that ends the act before the clock does. */
export const gripOf = (f: Front | null) => (f?.grip && f.phase === "map" && f.pause <= 0 && f.grip.left + 0.15 < f.left ? f.grip : null);
/** Without any place your ships hit harder. */
const brave = (f: Front | null, seat: number) => !!f && seat >= 0 && f.phase === "map" && !f.nodes.some((v) => !v.home && !v.gone && v.owner === seat);

export type PanelId = "" | "stars" | "ideas" | "deals" | "length" | "law" | "twist" | "goal";
export interface Now {
  seen: Seen; front: Front | null; mine: Mine; rules: Campaign; set: CampaignSettings; world: World; seat: number; clock: number; colors: string[]; watch: boolean;
  /** What you can spend now, and what comes in every round. */
  purse: Record<Kind, number>; yields: Record<Kind, number>; planning: boolean;
  selected: number; /** The Capital you tapped during a break. */ house: number; share: number;
}
export interface Does { send(o: CampaignOrder): void; share(n: number): void; sector(k: number): void; /** To your ship, or to the planet of this person, on top of the map. */ board(at?: string): void; /** Shows whose Capital this is, or nothing with -1. */ house(seat: number): void; story(): void }
/** What the bar on top says. */
export interface Head { title: string; sub: string; small: string; hurry: boolean }

/** Everything that a campaign adds on top of the map. Each part is only built again when something it shows has changed. */
export class CampaignHud {
  panel: PanelId = "";
  private keys: Record<string, string> = {};
  private does: Does;
  private deal = { to: -1, give: ["energy", 5] as [Kind, number], want: ["minerals", 5] as [Kind, number] };
  private wish = 0;
  private card: Law | "" = "";
  private title = "";
  private shownFor = "";
  /** The chapter whose news somebody has read. */
  private read = "";

  constructor(does: Does) { this.does = does; }
  private part(id: string, key: unknown, build: () => (Node | string)[]): void {
    const k = JSON.stringify(key), box = $(id);
    if (this.keys[id] === k) return;
    this.keys[id] = k;
    const kids = build(), top = box.scrollTop;
    box.replaceChildren(...kids); box.hidden = !kids.length; box.scrollTop = top;
  }
  open(p: PanelId): void { this.panel = this.panel === p ? "" : p; if (p === "length") this.wish = 0; }
  hide(): void { this.panel = ""; for (const id of ["tasks", "card", "tools", "panel"]) this.part(id, "", () => []); }

  head(n: Now): Head {
    const { seen, front, seat } = n, { camp: s, stage } = seen, name = (i: number) => (i === seat ? "You" : seen.people[i]?.name ?? "?"), verb = (i: number, one: string, more: string) => `${name(i)} ${i === seat ? more : one}`;
    const small = front || stage === "over" || (stage === "chapter" && s.phase === "finale") ? "" : stage === "chapter" || stage === "twist" ? `Next: chapter ${s.chapter} of ${s.chapters}` : `Chapter ${s.chapter} of ${s.chapters}, round ${s.turn} of ${n.set.rounds}${n.rules.big ? `  ·  Big game: ${gameName(n.rules.big)}` : ""}`, act = front?.act ?? 0, doomed = front ? front.nodes.filter((v) => v.doomed && !v.gone).length : 0;
    const [title, sub, hurry = false] = ((): [string, string, boolean?] => {
      switch (stage) {
        case "plan": return ["", n.rules.plays ? "After this comes a game" : "Fleets fight right after this"];
        case "bell": return [`Everybody plays ${gameName(seen.trip?.game ?? "")}`, front ? `Act ${act} is over` : n.rules.big ? "Some chapters end with a big one" : `because most empires fight in ${s.sectors[s.host]?.name ?? "the galaxy"}`];
        case "play": return [gameName(seen.trip?.game ?? ""), n.watch || seat < 0 ? "Everybody is playing now" : "Loading the game…"];
        case "result": return [seen.last?.dice ? "Luck decided" : `${gameName(seen.last?.game ?? "")} is over`, "Now all fleets fight"];
        case "chapter": return [s.phase === "finale" ? "The last chapter is over" : `Chapter ${s.chapter - 1} is over`, s.phase === "finale" ? "Now one last battle" : "A good moment for a break"];
        case "twist": return s.chooser === seat ? ["You pick a new rule", "because you are in last place"] : [`${name(s.chooser)} picks a new rule`, "Whoever is last may choose"];
        case "wait": return ["The campaign waits", `${seen.are} ${seen.are === 1 ? "person is" : "people are"} here, and it takes ${seen.need}`];
        case "over": return ["The campaign is over", s.emperor === s.standing ? `${verb(s.emperor, "wins", "win")} everything` : "Two winners"];
        case "finale": {
          const grip = gripOf(front), last = front?.act === front?.acts, you = grip?.side === seat && !n.watch;
          if (grip) return [`${verb(grip.side, "holds", "hold")} everything  ·  ${Math.max(1, Math.ceil(grip.left))}`, you ? (last ? "Hold on, then you win the battle" : "Hold on, then the act ends") : `${n.watch || seat < 0 ? "Can anybody take" : "Take"} one place back, or ${last ? `${name(grip.side)} wins` : "the act ends"}`, true];
          return front && front.pause <= 0 ? [`Act ${act} of ${front.acts}  ·  ${time(n.clock)}`, doomed ? `The black hole will eat ${doomed} red ${doomed === 1 ? "place" : "places"}` : "The last act. Crowns count the most now", n.clock <= 10] : [`Act ${act} of ${front?.acts ?? s.acts}`, "Get ready"];
        }
      }
    })();
    return { title, sub, small, hurry };
  }

  update(n: Now): void {
    const { seen, front, seat, rules: c, set: R, watch } = n, { camp: s, stage } = seen, me = seat >= 0 && !watch, E = s.empires[seat], plan = stage === "plan" && me;
    const name = (i: number) => (i === seat ? "You" : seen.people[i]?.name ?? "?"), who = (i: number) => el("span", { className: "who" }, dot(n.colors[i] ?? "#8892aa"), name(i));
    const b = (label: string | Node | (string | Node)[], onclick: () => void, className = "", disabled = false) => el("button", { className, disabled, onclick: (e: Event) => { (e.currentTarget as HTMLElement).blur(); onclick(); } }, ...(Array.isArray(label) ? label : [label]));
    const go = b(["Go on ", el("small", {}, `${seen.go.filter((i) => seen.here.includes(i)).length} of ${seen.are}`)], () => this.does.send({ k: "go" }), `wide main${seen.go.includes(seat) ? " on" : ""}`);
    const law = (l: Seen["camp"]["sectors"][number]["laws"][number]) => el("div", { className: "law" }, el("b", {}, l.title || LAWS[l.law][0]), ` ${LAWS[l.law][1]}`, ...(l.by !== "" ? [el("small", {}, `by ${+l.by === seat ? "you" : name(+l.by)}`)] : []));
    const twistText = (t: Twist) => (t === "gold" && s.gold >= 0 ? `${s.sectors[s.gold].name} is worth ${stars(R.starGold * c.worth())} extra stars this chapter.` : t === "boom" && s.boom ? `${KIND[s.boom]} comes in double this chapter.` : TWISTS[t][1]), goalText = (g: Goal) => GOALS[g][1].replace(/\{(\w+)\}/g, (_, k: string) => String(R[k as keyof CampaignSettings]));

    // ---- things to do, only when there are any
    const writer = me && s.writer === seat && s.cards.length > 0 && !["wait", "play", "bell", "over", "finale"].includes(stage) && !front, chooser = stage === "twist" && s.chooser === seat && me, goal = plan && c.has("goals") && s.turn === 1 && !n.mine.goal;
    const offers = plan ? seen.offers.filter((o) => o.to === seat || o.from === seat) : [], what = (w: [Kind, number] | null) => (w ? `${w[1]}${KIND[w[0]]}` : "nothing");
    const must: PanelId = chooser ? "twist" : writer ? "law" : goal ? "goal" : "", mustKey = must + (must === "law" ? `${s.chapter}.${s.writes}.${s.cards.join()}` : s.chapter);
    // The first time these come up by themselves.
    if (must && mustKey !== this.shownFor) { this.shownFor = mustKey; this.panel = must; this.card = ""; this.title = ""; }
    if ((this.panel === "law" && !writer) || (this.panel === "twist" && !chooser) || (this.panel === "goal" && !goal) || ((this.panel === "ideas" || this.panel === "deals") && !plan) || (this.panel === "length" && (!me || !!front)) || (this.panel === "stars" && (!!front || stage === "over"))) this.panel = "";
    this.part("tasks", [must, s.writes, offers, seat, watch], () => watch ? [] : [
      ...(must ? [b(must === "law" ? `✍️ Write a law for ${s.sectors[s.writes].name}` : must === "twist" ? "Pick the new rule" : "🤫 Pick a secret goal", () => this.open(must), "task todo")] : []),
      ...offers.map((o) => {
        const to = o.to === seat, text = o.pact ? (to ? `${name(o.from)} wants a pact with you` : `You asked ${name(o.to)} for a pact`) : to ? `${name(o.from)} gives you ${what(o.give)} for ${what(o.want)}` : `You offer ${name(o.to)} ${what(o.give)} for ${what(o.want)}`;
        return el("div", { className: "task" }, el("span", {}, text), ...(to ? [b("Yes", () => this.does.send({ k: "answer", id: o.id, yes: true }), "yes")] : []), b(to ? "No" : "Take back", () => this.does.send({ k: "answer", id: o.id, yes: false })));
      }),
    ]);

    // ---- the row of buttons above the bar
    const deals = c.open("deals") || c.has("pacts"), price = me ? c.ideaCost(seat, c.owned(n.world.board, seat).length) : 0, learn = me && c.open("science") && E.ideas.length < R.maxIdeas && n.purse.science >= price;
    this.part("tools", [plan, me, stage, !!front, deals, learn, c.open("science"), watch], () => !me || front || stage === "over" || stage === "play" ? [] : [
      b("★ Stars", () => this.open("stars")), ...(plan && c.open("science") ? [b("Ideas", () => this.open("ideas"), learn ? "hot" : "")] : []), ...(plan && deals ? [b(c.open("deals") ? "Deals" : "Pacts", () => this.open("deals"))] : []), b("Length", () => this.open("length")),
    ]);

    // ---- the card: what is happening now
    const order = s.empires.map((_, i) => i).sort((x, y) => s.empires[y].stars - s.empires[x].stars || x - y), sector = s.sectors[s.host], news = `${s.chapter}`;
    const v = front?.nodes[n.selected], gift = s.phase === "finale" ? null : seen.ship?.gifts[seat];
    this.part("card", [hintsNow(), stage, seat, watch, this.read, n.share, n.selected, n.house, seen.homes, front ? [front.act, front.pause > 0, front.winner, v && calm(v, seat), me && brave(front, seat)] : 0, seen.last, seen.go, seen.are, seen.here, seen.need, seen.waited, seen.trip, seen.got, seen.ship, !!seen.story, s.chapter, s.turn === 1, s.twists, s.host, s.writer, s.offer, s.emperor, s.standing, s.chapters], () => {
      const owner = me ? seen.people[n.house] : undefined, tour = me && seen.homes ? [el("p", { className: "note" }, `${tap()} a name, or a Capital on the map, to visit the planet of that person.`)] : [];
      if (owner) return [el("h2", {}, n.house === seat ? "Your Capital" : `The Capital of ${owner.name}`), el("p", {}, owner.bot ? "A bot lives here, and it never lets anybody in." : `${n.house === seat ? "You have" : `${owner.name} has`} a planet in the ship. Laws, sectors and prizes from every campaign stand there.`),
        ...(owner.bot ? [] : [b(n.house === seat ? "Go to your planet" : `Visit ${owner.name}`, () => this.does.board(owner.id), "wide main")]), b("Back", () => this.does.house(-1), "wide")];
      switch (stage) {
        case "plan": {
          if (!me || this.read === news || s.turn > 1) return [];
          const got: Node[] = [];
          if (s.chapter === 1) got.push(el("h2", {}, "Welcome to the galaxy"), el("p", {}, "Take systems, and hold them. After every chapter you get stars for your systems, and more for a sector where you have over half."), el("p", {}, `Yellow and blue stars give ${KIND.energy} for fleets. Red ones give ${KIND.minerals} for everything you build.`), el("p", {}, `${often(R.every)} there is a game. The best third fights one stronger. Nobody can take your Capital.`));
          else {
            got.push(el("h2", {}, `Chapter ${s.chapter}`));
            if (s.chapter === R.scienceFrom) got.push(el("p", {}, el("b", {}, "New: science. "), `Purple nebulas and your Capital give ${KIND.science}. Buy ideas with it.`));
            if (s.chapter === R.dealsFrom) got.push(el("p", {}, el("b", {}, "New: deals. "), "Trade with anybody, or at the market."));
            if (s.chapter === R.wondersFrom) got.push(el("p", {}, el("b", {}, "New: wonders. "), "They give stars in every chapter, to whoever has that system."));
            if (R.aid && c.helped(seat)) got.push(el("p", {}, el("b", {}, "Help for you. "), `As long as you are in the lower half you get ${R.aid} ${KIND.minerals}${c.open("science") && R.aid > 1 ? ` and ${Math.floor(R.aid / 2)} ${KIND.science}` : ""} more every round.`));
            const t = s.twists.at(-1); if (t) got.push(el("div", { className: "law" }, el("b", {}, TWISTS[t][0]), ` ${twistText(t)}`));
            got.push(el("p", { className: "note" }, `Everything is now worth ${stars(c.worth())} times as many stars as in the first chapter.`));
          }
          return [...got, b("Got it", () => { this.read = news; this.keys.card = ""; }, "wide main")];
        }
        case "bell": case "play": {
          const r = seen.trip; if (!r) return [];
          return [el("h2", {}, gameIcon(r.game), gameName(r.game)), ...(sector && !front && !c.big ? sector.laws.map(law) : []), el("p", {}, front ? "The best third gets crowns and new ships." : "The best third fights one stronger this round, attacking and defending. If two fleets are equally strong, whoever finished higher wins."), ...(front || !sector ? [] : [el("p", { className: "note" }, "Whoever comes last writes a law for that sector.")])];
        }
        case "result": {
          const l = seen.last; if (!l) return [];
          return [el("div", { className: "places" }, ...l.places.slice(0, 20).map((x) => el("div", { className: x.seat === seat ? "me" : "" }, el("b", {}, place(x.place)), who(x.seat), ...(l.strong.includes(x.seat) ? [explain(el("em", {}, "▲+1"), { name: "Fights one stronger" })] : [])))),
            el("p", {}, me && l.strong.includes(seat) ? el("b", { className: "good" }, "All your fleets and systems are one stronger this round.") : "▲ These empires fight one stronger this round."),
            ...(s.writer >= 0 && s.writer !== seat ? [el("p", { className: "note" }, `${name(s.writer)} came last and may write a law for ${s.sectors[s.writes].name}.`)] : []), ...(me ? [go] : [])];
        }
        case "chapter": return [...order.map((i, at) => el(tour.length && !seen.people[i].bot ? "button" : "div", { className: `row${i === seat ? " me" : ""}`, onclick: () => { if (tour.length && !seen.people[i].bot) this.does.house(i); } }, el("b", {}, place(at + 1)), dot(n.colors[i]), el("span", {}, name(i)), el("em", {}, seen.got ? `+${stars(seen.got[i].total)}` : ""), el("b", {}, `${stars(s.empires[i].stars)}★`))),
          ...tour, ...(me && seen.got ? [el("p", { className: "note" }, `You got: ${parts(seen.got[seat])}.`)] : []), el("p", { className: "note" }, s.phase === "finale" ? `${name(s.emperor)} ${s.emperor === seat ? "have" : "has"} the most stars and will rule the galaxy. The other winner is whoever wins the battle that starts now.` : "Later chapters are worth more, so nothing is decided yet. Everything is saved."), 
          ...(gift ? [el("p", { className: "news" }, `🛸 ${gift.by === seen.people[seat]?.id ? "Your ship" : "A ship"} brought ${gift.n} ${KIND[gift.kind]}, because ${WHY[gift.kind]}.`)] : []),
          ...(!me ? [] : seen.ship ? [el("div", { className: "foot" }, b(["Go to your ship ", el("small", {}, "Bags and crates for everybody")], () => this.does.board(), "wide main ship"), go)] : [go])];
        case "twist": return chooser ? [] : [el("p", { className: "note" }, "It counts for everybody. One of these:"), ...s.offer.map((t) => el("div", { className: "law" }, el("b", {}, TWISTS[t][0]), ` ${TWISTS[t][1]}`))];
        case "wait": { const miss = seen.people.flatMap((p, i) => (p.bot || seen.here.includes(i) ? [] : [p.name])); return [el("p", {}, `Still needed: ${Math.max(0, seen.need - seen.are)} of ${list(miss)}.`), el("p", { className: "note" }, `Whoever is missing opens this page, or ${padOn() ? "picks" : "taps"} the yellow strip in another game. ${seen.waited < 20 && !s.small ? `After ${20 - seen.waited} more minutes half of the people is enough. ` : ""}Everything is saved, so you can also close this and go on tomorrow.`), ...tour]; }
        case "over": { const won = (i: number, text: string) => el("div", { className: "won" }, dot(n.colors[i]), el("b", {}, name(i)), el("span", {}, text)); return [...(s.emperor === s.standing ? [won(s.emperor, "won everything")] : [won(s.emperor, "ruled the galaxy, with the most stars"), won(s.standing, front?.swept ? "won the last battle, holding every place" : "won the last battle")]), ...(seen.story && !watch ? [b("Prizes and graphs", () => this.does.story(), "wide main")] : [])]; }
        case "finale": {
          if (!front || watch) return [];
          if (front.pause > 0) return [...(front.act === 1 ? [el("p", {}, el("b", {}, "The galaxy comes alive. "), "Your places build ships by themselves. Everybody starts with two of them, and a large fleet brings more ships."), el("p", {}, padOn() ? "Pick one of yours and then a neighbour to send ships there." : "Tap one of yours and then a neighbour, or drag, to send ships there."), el("p", {}, `Every place gives crowns 👑 all the time, more in every act. The most crowns wins, or hold every place for ${FINALE.grip} seconds.`)] : [el("p", {}, `Places now give ${front.act} times as many crowns.`)]), ...(me ? [go] : [])];
          const hot = me && brave(front, seat) ? [el("p", { className: "note" }, `No places left, so your ships hit ${FINALE.brave} times as hard. Every place you take steals crowns.`)] : [];
          if (!v || v.gone || !me) return hot;
          const own = v.owner === seat, army = v.armies[seat];
          return [...hot, el("h2", {}, v.home ? (own ? "Your Capital" : `The Capital of ${name(v.owner)}`) : v.owner < 0 ? "Nobody's" : own ? "Yours" : `Of ${name(v.owner)}`), ...(v.doomed ? [el("p", { className: "bad" }, "The black hole will eat this. Get your ships out in time.")] : []), ...(v.building === "fort" ? [el("p", {}, "A fortress makes defenders stronger here.")] : v.building === "yard" ? [el("p", {}, "Mining worlds build ships faster here.")] : []),
            ...(army && sizeOf(army) >= 1 ? [el("p", {}, UNIT_IDS.filter((u) => army[u] >= 0.5).map((u) => `${Math.round(army[u])} ${UNIT[u].toLowerCase()}`).join(", ")), el("div", { className: "pick" }, ...[0.5, 1].map((x) => b(x === 1 ? "Send all" : "Send half", () => this.does.share(x), n.share === x ? "on" : "")))] : []),
            ...(own ? [el("h3", {}, "Builds"), el("div", { className: "pick" }, ...UNIT_IDS.map((u) => b([UNIT[u], el("small", {}, `beat ${UNIT[UNITS[u].beats].toLowerCase()}`)], () => this.does.send({ k: "make", at: n.selected, unit: u }), v.make === u ? "on" : "")))] : [])];
        }
      }
    });

    // ---- windows
    const w = this.panel, shut = (label = "Close") => b(label, () => { this.panel = ""; }, "wide"), wishes = s.empires.map((e, i) => [i, e.wish] as const).filter(([, x]) => x > 0);
    if (!this.wish) this.wish = E?.wish || s.chapters;
    if (this.deal.to === seat || !s.empires[this.deal.to]) this.deal.to = s.empires.findIndex((_, k) => k !== seat);
    this.part("panel", [w, w === "stars" ? [seen.now, s.sectors, s.twists, n.mine] : "", w === "ideas" || w === "deals" ? [n.purse, E?.ideas, this.deal, s.pacts, seen.offers.length] : "", w === "law" ? [s.cards, this.card] : "", w === "length" ? [this.wish, wishes, s.chapters, s.chapter, s.turn] : ""], () => {
      switch (w) {
        case "stars": {
          const now = seen.now[seat];
          return [el("h2", {}, "Stars"), ...(me ? [el("p", {}, `If the chapter ended now you would get ${stars(now.total)}★: ${parts(now)}.`)] : []), ...(n.mine.goal ? [el("p", {}, el("b", {}, `🤫 ${GOALS[n.mine.goal][0]}: `), goalText(n.mine.goal), n.mine.reached ? " ✓" : "")] : []),
            ...s.twists.map((t) => el("div", { className: "law" }, el("b", {}, TWISTS[t][0]), ` ${twistText(t)}`)), el("h3", {}, "Sectors: more than half gives stars, all of it gives double"),
            ...s.sectors.map((x, k) => { const { by, all } = c.shares({ owner: n.world.start as number[] }, k), r = c.ruler({ owner: n.world.start as number[] }, k); return el("div", { className: "sector", tabIndex: 0, onclick: () => { this.panel = ""; this.does.sector(k); } }, gameIcon(x.game), el("div", {}, el("b", {}, x.name, ...(s.gold === k ? [" ✨"] : [])), el("small", {}, `${gameName(x.game)}${x.laws.length ? `, with ${list(x.laws.map((l) => l.title || LAWS[l.law][0]))}` : ""}`)), ...(r >= 0 ? [dot(n.colors[r])] : []), el("em", {}, me ? `${by[seat]}/${all}` : r >= 0 ? name(r) : "")); }), shut()];
        }
        case "law": {
          const input = el("input", { maxLength: 28, placeholder: "The name of your law", value: this.title, ariaLabel: "The name of your law", autocomplete: "off" }); input.oninput = () => { this.title = input.value; };
          return [el("h2", {}, "You write the law"), el("p", {}, `You came last. From now on this counts for every game about ${s.sectors[s.writes].name}.`), ...s.cards.map((l) => b([el("b", {}, LAWS[l][0]), el("span", {}, LAWS[l][1])], () => { this.card = l; }, `line${this.card === l ? " on" : ""}`)), input,
            b("Sign the law", () => { if (this.card) this.does.send({ k: "law", law: this.card, title: this.title }); }, "wide main", !this.card), shut("Later this round")];
        }
        case "twist": return [el("h2", {}, "Pick the new rule"), el("p", {}, `It counts for everybody. After ${R.maxTwists} rules the oldest one goes.`), ...s.offer.map((t) => b([el("b", {}, TWISTS[t][0]), el("span", {}, TWISTS[t][1])], () => this.does.send({ k: "twist", twist: t }), "line"))];
        case "goal": return [el("h2", {}, "Your secret goal"), el("p", {}, `Reach it in this chapter for ${stars(R.starGoal * c.worth())} extra stars. Nobody else sees it.`), ...(Object.keys(GOALS) as Goal[]).map((g) => b([el("b", {}, GOALS[g][0]), el("span", {}, goalText(g))], () => this.does.send({ k: "goal", goal: g }), "line")), shut("Later this round")];
        case "ideas": { const full = E.ideas.length >= R.maxIdeas; return [el("h2", {}, "Ideas"), el("p", {}, full ? "You have all ideas you can have." : `An idea is yours for the whole campaign. The next one costs ${price}${KIND.science}, and you have ${n.purse.science}${KIND.science}.`), ...(Object.keys(IDEAS) as Idea[]).map((x) => { const has = E.ideas.includes(x); return b([el("b", {}, has ? `✓ ${IDEAS[x][0]}` : IDEAS[x][0]), el("span", {}, IDEAS[x][1])], () => this.does.send({ k: "learn", idea: x }), `line${has ? " on" : ""}`, has || full || n.purse.science < price); }), shut()]; }
        case "deals": {
          const d = this.deal, set = (x: Partial<typeof d>) => { Object.assign(d, x); }, kinds = KINDS.filter((k) => k !== "science" || c.open("science")), amount = (key: "give" | "want") => el("div", { className: "amount" }, ...kinds.map((k) => b(KIND[k], () => set({ [key]: [k, d[key][1]] }), d[key][0] === k ? "on" : "")), b("−", () => set({ [key]: [d[key][0], Math.max(key === "want" ? 0 : 1, d[key][1] - (d[key][1] > 10 ? 5 : 1))] })), el("b", {}, String(d[key][1])), b("+", () => set({ [key]: [d[key][0], Math.min(80, d[key][1] + (d[key][1] >= 10 ? 5 : 1))] })));
          const gift = d.want[1] < 1, open = c.open("deals"), mine = s.pacts.find((x) => x.split("-").some((q) => +q === seat)), friend = mine ? +mine.split("-").find((q) => +q !== seat)! : -1, busy = !!mine || s.pacts.some((x) => x.split("-").some((q) => +q === d.to)), m = R.market;
          return [el("h2", {}, open ? "Deals" : "Pacts"), el("div", { className: "chips" }, ...s.empires.map((_, k) => k).filter((k) => k !== seat).map((k) => b([dot(n.colors[k]), name(k)], () => set({ to: k }), d.to === k ? "on" : ""))),
            ...(open ? [el("div", { className: "two" }, el("div", {}, el("h3", {}, "You give"), amount("give")), el("div", {}, el("h3", {}, "You get"), amount("want"))), b(gift ? `Give it to ${name(d.to)} as a present` : `Offer this to ${name(d.to)}`, () => { this.does.send({ k: "offer", to: d.to, give: d.give, want: gift ? null : d.want }); this.panel = ""; }, "wide main", n.purse[d.give[0]] < d.give[1])] : []),
            ...(c.has("pacts") ? [friend >= 0 ? b([el("b", {}, `Break the pact with ${name(friend)}`), el("span", {}, `This costs you ${stars(R.traitor * c.worth())} stars, and ${name(friend)} gets them.`)], () => this.does.send({ k: "break", with: friend }), "line") : b([el("b", {}, `🤝 Ask ${name(d.to)} for a pact`), el("span", {}, "You can't attack each other this chapter, and may fly through each other's space. One pact per empire.")], () => { this.does.send({ k: "offer", to: d.to, pact: true }); this.panel = ""; }, "line", busy)] : []),
            ...(open ? [el("h3", {}, `Or the market, ${m} for 1`), el("div", { className: "chips" }, ...kinds.flatMap((from) => kinds.filter((to) => to !== from).map((to) => b(`${m * 5}${KIND[from]} → 5${KIND[to]}`, () => this.does.send({ k: "trade", from, to, n: 5 }), "", n.purse[from] < m * 5))))] : []), el("p", { className: "note" }, "After a deal you can't undo what you planned before it."), shut()];
        }
        case "length": {
          const x = this.wish, step = (q: number) => b(q < 0 ? "−" : "+", () => { this.wish = Math.min(40, Math.max(c.earliestEnd, x + q)); });
          return [el("h2", {}, "How long is this campaign?"), el("p", {}, `Now it has ${s.chapters} ${s.chapters === 1 ? "chapter" : "chapters"}. It changes when more than half of the ${seen.are} people here want the same number.`), el("div", { className: "amount big" }, step(-1), el("b", {}, `${x} ${x === 1 ? "chapter" : "chapters"}`), step(1)),
            el("p", { className: "note" }, `That is about ${hours(((x - s.chapter + 1) * R.rounds - s.turn + 1) * MINUTES + s.acts * 5)} from now, with the finale. It is saved all the time, so it can take days.`), ...wishes.map(([k, q]) => el("div", { className: "row" }, dot(n.colors[k]), el("span", {}, name(k)), el("b", {}, `${q}`))), b(E.wish === x ? "You voted for this" : `Vote for ${x}`, () => this.does.send({ k: "length", chapters: x }), "wide main", E.wish === x || (x === s.chapters && !E.wish)), shut()];
        }
      }
      return [];
    });
  }
}
const often = (every: number) => (every === 1 ? "Every round" : every === 2 ? "Every second round" : `Every ${place(every)} round`);
const parts = (x: Stars) => ([["land", "systems"], ["sectors", "sectors"], ["wonders", "wonders"], ["goal", "your goal"]] as const).filter(([k]) => x[k] > 0).map(([k, text]) => `${stars(x[k])} for ${text}`).join(", ") || "nothing yet";
/** Without the small changes during a fight, because a button that is built again under your finger does not work. */
const calm = (v: Front["nodes"][number], seat: number) => ({ ...v, armies: v.armies[seat] ? UNIT_IDS.map((u) => Math.round(v.armies[seat][u])) : 0 });

/** How a campaign differs from the other modes. The rest of the explanation is the same. */
export const CAMPAIGN_HELP: HelpPart[] = [
  ["The campaign", [
    "One long game about the whole galaxy. It is saved all the time, so you can stop and go on tomorrow.",
    "<b>Two winners:</b> whoever has the most stars after the last chapter, and whoever wins the last battle.",
    "Stars come after every chapter: for your systems, for every sector where you have more than half (double for all of it), for wonders and for secret goals. Later chapters are worth more.",
    "<b>Every second round there is a game.</b> The sector where most empires fight decides which one. The best third fights one stronger that round. If two fleets are equally strong, whoever finished higher wins.",
    "Whoever comes last writes a law. It counts for every later game about that sector.",
    "Every second chapter ends with one big game that takes a few minutes. It has no laws.",
    "Nobody can take your Capital or the systems next to it, so nobody is ever out.",
    "At the end there are prizes for everybody, and graphs of the whole campaign.",
  ]],
  ["Your ship", [
    "After a chapter you can visit your ship and open your crates. Tap a name or a Capital to visit the planet of that person. The clock on top says when the campaign goes on.",
    "A ship with the right parts brings a little of something after every chapter, never more than two.",
  ]],
  ["The last battle", [
    "Everybody starts with two places next to their Capital, so whoever is behind can still win this. A large fleet, a fort and a mining world still help.",
    "Places give crowns all the time, more in every act. After every act the black hole eats the red places, and everybody plays a game for crowns and ships.",
    `Whoever holds every place for ${FINALE.grip} seconds ends the act, and wins in the last one. Without any place your ships hit ${FINALE.brave} times as hard, and every place you take steals a tenth of the crowns of its owner.`,
  ]],
  ["Resources", [
    "⚡ from yellow and blue stars pays for fleets and their upkeep. 💎 from red dwarfs pays for everything you build. 🧪 from nebulas pays for ideas, from the second chapter.",
    "A mining world on a star gives more of what that star gives. Only systems with a lane to your Capital count.",
  ]],
  ["When you leave", ["The computer plays for you after ten seconds, and you get your empire back when you return. The campaign needs two thirds of the people. After 20 minutes half can resume and keep playing. The next pause needs two thirds again."]],
];
