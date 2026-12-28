import { tagged } from "./commands.ts";
import { el } from "../../../core/client/dom.ts";
import type { SkinDef } from "../../../core/shared/common.ts";
import type { Front, Seen } from "../schema.ts";
import { Podium, type Platform } from "./podium.ts";
import { place } from "../../../core/client/story.ts";
import { champions, comeback } from "./recap.ts";

type Award = "stars" | "battle";
type Page = Award | "prizes";

/** A miniature of the winner's line links straight to the full graph. */
function score(tab: Award, score: number, history: number[][], side: number, open: (tab: Page) => void, watch: boolean) {
  const label = (tab === "stars" ? "star" : "crown") + (Math.round(score * 10) === 10 ? "" : "s");
  const button = el("button", { className: tab, ariaLabel: tab === "stars" ? "Stars during the war" : "Crowns in the last battle", disabled: watch, onclick: () => open(tab) },
    el("b", {}, String(Math.round(score * 10) / 10)), label);
  if (history.length > 1) {
    const values = history.map((row) => row[side]), peak = Math.max(1, ...values);
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "0 0 64 24");
    svg.setAttribute("aria-hidden", "true");
    const line = document.createElementNS(svg.namespaceURI, "polyline");
    line.setAttribute("points", values.map((v, i) => `${i * 64 / (values.length - 1)},${22 - 20 * v / peak}`).join(" "));
    svg.append(line);
    button.append(svg);
  }
  return button;
}

export class Victory {
  readonly root = el("section", { id: "victory", hidden: true });
  private key = "";
  private timer = 0;
  podium?: Podium;

  constructor(private open: (page: Page) => void, private map: () => void, private again: () => void) {
    document.getElementById("hud")!.append(this.root);
  }

  show(): void { this.root.hidden = false; }
  private read(page: Page): void { clearTimeout(this.timer); this.open(page); }

  start(): void {
    this.show();
    this.timer = window.setTimeout(() => this.read("prizes"), 10000);
  }

  clear(): void {
    clearTimeout(this.timer);
    this.podium?.dispose();
    this.podium = undefined;
    this.root.hidden = true;
    this.root.replaceChildren();
    this.key = "";
  }

  update(seen: Seen, front: Front, battle: boolean, me: string, watch: boolean, host: boolean, face: (id: string) => string, skins: Record<string, SkinDef>): void {
    const { war, story } = seen, teams = champions(war, battle);
    const key = JSON.stringify([host, teams.map(({ side }) => war.sides[side].people.map((id) => [id, seen.people[id]]))]);
    if (this.key === key) return;
    this.key = key;
    this.podium?.dispose();
    const platforms: Platform[] = [];
    const name = (side: number) => war.sides[side].people.map((id) => id === me ? "You" : seen.people[id].name).join(" & ");
    const awards = teams.map(({ side, titles }) => {
      const ids = war.sides[side].people, slot = el("div", { className: "spot" });
      platforms.push({ slot, gold: titles[0] === "stars" || battle, people: ids.map((id) => ({
        color: face(id), skin: skins[seen.people[id].skin] ?? Object.values(skins)[0],
      })) });
      const names = name(side);
      const title = titles.length === 2 ? "Both titles" : titles[0] === "stars" ? "Most stars" : "Last battle";
      return el("div", { className: "champ" }, slot, el("div", { className: "honour" },
        el("strong", {}, title), el("b", { className: names.length > 14 ? "long" : "" }, names),
        el("div", { className: "totals" }, ...titles.map((tab) => score(tab, tab === "stars" ? war.sides[side].stars : front.crowns[side],
          (tab === "stars" ? story?.stars : story?.crowns) ?? [], side, (page) => this.read(page), watch)))));
    });
    const heading = battle ? (war.sides[war.standing].people.length > 1 ? "Battle champions" : "Battle champion") : teams.length === 1 ? "Double victory" : "Galaxy champions";
    const rise = story && comeback(war, story, battle);
    const lead = Math.round((front.crowns[war.standing] - Math.max(...front.crowns.filter((_, i) => i !== war.standing))) * 10) / 10;
    const news = front.tiebreak === "draw" ? `Crowns and fleets tied. ${name(war.standing)} won the draw.`
      : front.tiebreak === "ships" ? `Crowns tied. ${name(war.standing)} had the strongest fleet.`
      : front.tiebreak === "fraction" ? `${name(war.standing)} won by less than a tenth of a crown.`
      : rise ? `${name(rise.side)} went from ${place(rise.from)} to 1st in the last ${rise.during}.`
      : lead > 0 ? `${name(war.standing)} won the battle by ${lead} ${lead === 1 ? "crown" : "crowns"}.` : "";
    const map = () => { clearTimeout(this.timer); this.root.hidden = true; this.map(); };
    this.root.replaceChildren(el("header", {}, el("h1", {}, heading), ...(news ? [el("p", {}, news)] : [])), el("div", { className: "champions" }, ...awards),
      ...(watch ? [] : [el("footer", {}, tagged(el("button", { onclick: map }, "Map"), "C"),
        tagged(el("button", { className: "main", onclick: () => this.read("prizes") }, "Prizes and graphs"), "P"),
        ...(battle && host ? [tagged(el("button", { onclick: this.again }, "Another battle"), "Shift+N")] : []))]));
    this.podium = new Podium(platforms);
  }
}
