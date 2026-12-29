import { chest } from "../../../core/client/chest.ts";
import { el } from "../../../core/client/dom.ts";
import { whatIs, type LootAsk, type Opened, type Pile, type Prize } from "../../../core/shared/loot.ts";
import { nameOf } from "../crates.ts";
import { isPart, partOf } from "../parts.ts";
import { partName, type Pictures } from "./pictures.ts";
import { note, tune } from "./sounds.ts";
import "./rewards.css";

const label = (p: Prize) => p.kind === "stickers" ? "Stickers" : p.kind === "none" ? "Set complete" : isPart(p.what) ? partName(p.what) : nameOf(p).replace(/^./, c => c.toUpperCase());
const TYPE: Record<Prize["kind"], string> = { part: "Rare part", gold: "Gold paint", stickers: "Sticker pack", none: "Nothing missing", thing: "Decoration" };
/** The best comes first. */
const ORDER: Prize["kind"][] = ["part", "gold", "thing", "stickers", "none"];
/** So many stickers of a big heap are shown. */
const SEEN = 6;

/** With many bags at once all stickers lie on one heap. */
function heap(list: readonly Prize[]): Prize[] {
  const packs = list.filter((p) => p.kind === "stickers"), rest = list.filter((p) => p.kind !== "stickers" && p.kind !== "none"), some = packs.length || rest.length;
  return [...rest, ...(packs.length > 1 ? [{ kind: "stickers" as const, what: packs.map((p) => p.what).join() }] : packs), ...(some ? [] : list.slice(0, 1))].sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind));
}

/** Opens everything that waits for you at once. Only the server picks what is in it. Nothing here has a clock. */
export class OpenView {
  private root = document.getElementById("show")!;
  private pics: Pictures;
  private ask: (ask?: LootAsk) => Promise<Opened | null>;
  private done: (prizes: boolean) => void;
  private pile: Opened | null = null;
  private got: Prize[] = [];
  private busy = false;
  private where: string;
  /** `where` is the button to everything that you have. */
  constructor(pics: Pictures, ask: (ask?: LootAsk) => Promise<Opened | null>, done: (prizes: boolean) => void, where: string) {
    this.pics = pics; this.ask = ask; this.done = done; this.where = where;
    this.root.setAttribute("role", "dialog"); this.root.ariaLabel = "Your bags and loot boxes";
    addEventListener("keydown", (e) => {
      if (/^Digit[123]$/.test(e.code) && this.root.classList.contains("choosing")) this.root.querySelectorAll<HTMLButtonElement>(".pick")[Number(e.code[5]) - 1]?.click();
      else if (e.key === "Escape") this.done(false);
      else if (e.key === "Enter" && !(document.activeElement instanceof HTMLButtonElement)) this.root.querySelector<HTMLButtonElement>(".unseal, .next")?.click();
    });
  }

  /** Looks what there is, and shows it closed. */
  async start(): Promise<void> {
    this.pile = await this.ask();
    if (!this.pile) return this.lost();
    // A box that was open already only needs a choice.
    if (this.pile.offer.length && !this.pile.bags) return this.next();
    if (!this.pile.bags && !this.pile.boxes) return this.empty();
    this.closed(this.pile);
  }
  private stage(kind: string, tag: string, title: string, inside: Node[], foot: Node[], extra: Node[] = []): void {
    this.root.className = kind; this.root.hidden = false;
    this.root.replaceChildren(el("header", {}, el("span", { className: "ribbon" }, tag), el("h2", { ariaLive: "polite" }, title)),
      el("div", { className: "stage" }, el("div", { className: "contents" }, ...inside), ...extra), el("footer", {}, ...foot));
  }
  private later(p: Pile): string { return `Every match brings a bag. Win one for a loot box, or get one ${p.next > 1 ? `after ${p.next} more matches` : "after the next match"}.`; }
  private back(text = "Back"): HTMLElement { return el("button", { className: "skip", onclick: () => this.done(false) }, text); }
  private lost(): void { this.stage("opened", "Your ship", "The ship does not answer", [el("p", { className: "hint" }, "Your bags and loot boxes are safe. Try again in a moment.")], [this.back(), el("button", { className: "next", onclick: () => void this.start() }, "Try again")]); }
  private empty(): void { this.stage("opened", "Your ship", "Nothing to open yet", [el("div", { className: "quiet" }, chest()), el("p", { className: "hint" }, this.later(this.pile!))], [this.back(), this.mine()]); }
  private mine(): HTMLElement { return el("button", { className: "collection", onclick: () => this.done(true) }, this.where); }

  private closed(p: Pile): void {
    const all = p.bags + p.boxes, open = el("button", { className: "unseal", onclick: () => void this.open(open) },
      el("div", { className: "heap" }, ...(p.boxes ? [chest()] : []), ...(p.bags ? this.pics.loot("lootbag", ...(p.bags > 1 ? ["#ff8a5b", "#4cc9f0"] : ["#ff8a5b"])) : [])),
      el("span", {}, all > 1 ? `Open all ${all}` : p.boxes ? "Open it" : "Open the bag"));
    if (p.boxes && p.bags) open.classList.add("both");
    const burst = el("div", { className: "burst", ariaHidden: "true" }, ...Array.from({ length: 14 }, (_, i) => { const ray = el("i"); ray.style.setProperty("--i", String(i)); return ray; }));
    this.stage("awarded", "For you", whatIs(p).replace(/^./, (c) => c.toUpperCase()), [], [this.back("Later")], [open, burst]);
    open.focus({ preventScroll: true });
    tune([262, 330, 392], 0.07);
  }
  private async open(b: HTMLButtonElement): Promise<void> {
    if (this.busy) return;
    this.busy = true; b.disabled = true; b.classList.add("shakes"); note(135, 0.18, "triangle", 48);
    const [p] = await Promise.all([this.ask({ open: true }), new Promise((r) => setTimeout(r, 380))]);
    this.busy = false;
    if (!p) return this.lost();
    this.pile = p; this.got = [...p.got];
    this.root.classList.add("opened"); tune([392, 523, 659, 784, 1047], 0.073);
    setTimeout(() => this.next(), 460);
  }
  /** First a choice for every box that has one, then everything together. */
  private next(): void {
    const options = this.pile!.offer;
    if (!options.length) { if (this.got.length) this.all(); else this.empty(); return; }
    const left = this.pile!.boxes;
    this.stage("opened choosing", left > 1 ? `Loot box, ${left} to go` : "Loot box", "Pick a part!", [el("div", { className: "cards" }, ...options.filter(isPart).map((id, i) =>
      el("button", { className: "pick card", onclick: (e) => void this.pick(i, e.currentTarget as HTMLElement) }, el("small", {}, `Pick ${i + 1}`), el("div", { className: "art" }, this.pics.part(id, true)), el("strong", {}, partName(id)), el("p", {}, partOf(id).about)))),
      el("p", { className: "hint" }, "It is yours in gold. Take your time.")], [this.back("Later")]);
    tune([523, 659, 784, 1047], 0.07);
  }
  private async pick(n: number, card: HTMLElement): Promise<void> {
    if (this.busy) return;
    this.busy = true; card.classList.add("taken"); note(523, 0.2, "triangle", 1047);
    const [p] = await Promise.all([this.ask({ pick: n }), new Promise((r) => setTimeout(r, 420))]);
    this.busy = false;
    if (!p) return this.lost();
    this.pile = p; this.got.push(...p.got);
    this.next();
  }
  private all(): void {
    const list = heap(this.got), rare = list.some((p) => p.kind === "part"), none = list.every((p) => p.kind === "none");
    this.stage(`opened awarded${list.length > 3 ? " many" : ""}${list.length > 8 ? " heaps" : ""}`, none ? "Wow" : "All yours", none ? "You have it all!" : rare ? "A rare find!" : "Look what you got!",
      [el("div", { className: "cards" + (list.length === 1 ? " alone" : "") }, ...list.map((p) => this.card(p))), el("p", { className: "hint" }, this.later(this.pile!))], [el("button", { className: "next", onclick: () => this.done(false) }, "Done"), this.mine()]);
    this.root.querySelector<HTMLElement>(".next")!.focus({ preventScroll: true });
  }
  private card(p: Prize): HTMLElement {
    const numbers = p.kind === "stickers" ? p.what.split(",").map(Number) : [], art = numbers.length ? numbers.slice(0, SEEN).map((n) => this.pics.art(n)) : p.kind === "thing" ? [this.pics.thing(p.what)] : isPart(p.what) ? [this.pics.part(p.what, true)] : [];
    const text = numbers.length > 3 ? "All in your sticker book." : p.kind === "stickers" ? nameOf(p) : p.kind === "part" && isPart(p.what) ? partOf(p.what).about : p.kind === "thing" ? "It waits in your ship." : p.kind === "gold" ? "This part is gold from now on." : "Every sticker, thing and paint.";
    return el("div", { className: `card ${p.kind}${numbers.length > 3 ? " lots" : ""}` }, el("small", {}, TYPE[p.kind]), el("div", { className: "art" }, ...art), el("strong", {}, numbers.length > 3 ? `${numbers.length} stickers` : label(p)), el("p", {}, text));
  }
}
