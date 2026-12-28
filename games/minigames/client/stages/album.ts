import { el } from "../../../../core/client/dom.ts";
import { ALONE, CLIMB, HIDE, JUMP, MIDDLE } from "../../rules/photo.ts";
import { face } from "./show.ts";

// The photo album at the end of Group Photo, and what it says below the pictures.

export interface Print { pic: HTMLCanvasElement; wish: number; /** How many people high. */ tall: number; /** Who jumped too late. */ late: string; /** Who did not hide. */ caught: string; people: number }
/** What happened in a picture. The lists are names. */
export interface About { wish: number; n: number; top: string; inside: string[]; air: string[]; floor: string[]; low: string[]; tall: number }

/** A line that fits what happened, and that was not used before. */
export function caption(a: About, said: Set<string>): string {
  const { top, inside, air, floor, low } = a, many = inside.length, lines: string[] = [], one = inside[0];
  if (!many) lines.push(...(a.wish === HIDE ? ["We were never here", "Lovely wall"] : ["Where is everybody?", "A very nice wall", "Hello? Anybody?"]));
  else if (a.wish === CLIMB) {
    if (a.tall > 2 && top) lines.push(`${top} can see the sea from here`, `Nobody sneeze, says ${top}`);
    if (low.length) lines.push(`${low[0]} carries this family`, `${low[0]} needs a new back`, `Poor ${low[0]}`);
    if (air.length) lines.push(`${air[0]} almost made it`, `Bye, ${air[0]}`);
    if (top) lines.push(`Up there: ${top}`, `${top} is not scared at all`);
    lines.push("We are not climbers");
  } else if (a.wish === JUMP) {
    if (!air.length) lines.push("Nobody jumped. Nobody.", "We said jump");
    else if (floor.length) lines.push(`${floor[0]} was tying a shoe`, `${floor[0]} heard it too late`, `Three, two, one... ${floor[0]}?`);
    else lines.push("Look, no feet!", "Even the floor was surprised");
    if (top) lines.push(`${top} lives up there now`);
  } else if (a.wish === ALONE) {
    if (many === 1) lines.push(`${one}, by ${one}`, `Just ${one}. Finally.`);
    else lines.push(`Just me, and ${many - 1} other${many > 2 ? "s" : ""}`, `${one} was here first`, "This was my picture");
  } else if (a.wish === MIDDLE) lines.push(`${top || one} and some other people`, `${top || one} planned this all week`, `It is all about ${top || one}`);
  else if (many === 1) lines.push(`${one} is bad at hiding`, `Found you, ${one}`);
  else lines.push(`${one} is bad at hiding`, `We see you. All ${many} of you.`, `Found you, ${one}`);
  lines.push("Granny will love this", "One for the wall", "We look normal", "Friends, still", "Take that back", "Smile, they said", "Best day ever");
  // The same joke about somebody else is still the same joke.
  const joke = (l: string) => [...new Set([...inside, top])].filter(Boolean).sort((x, y) => y.length - x.length).reduce((t, name) => t.split(name).join("@"), l), line = lines.find((l) => !said.has(joke(l))) ?? lines[0]; said.add(joke(line)); return line;
}

const PAPER = "radial-gradient(ellipse at 50% 40%, #fff7e6, #f3e2c2)";

/** A book over the whole screen. Two pictures at a time, with stamps on the ones that earned that. The pages turn by themselves. */
export class Album {
  private box = el("div"); private book = el("div"); private pages: HTMLElement[] = []; private open = 0; private t = 0; private each: number; private up = innerHeight > innerWidth;
  constructor(shots: Print[], shy: { name: string; color: string } | null, seconds: number, private sound: (what: "zip" | "plop" | "whoom" | "ding") => void) {
    const up = this.up, tower = Math.max(...shots.map((s) => s.tall)), best = tower > 0 ? shots.findIndex((s) => s.tall === tower) : -1, late = shots.findIndex((s) => s.late), caught = shots.findIndex((s) => s.caught), busy = shots.findIndex((s, i) => i !== best && i !== late && i !== caught && s.people === Math.max(...shots.map((q) => q.people)));
    this.box.style.cssText = "position:fixed;inset:0;z-index:7;overflow:hidden;pointer-events:none;background:radial-gradient(ellipse at 50% 42%, #a9683d, #5a2d1f 62%, #2c1420)";
    // The table is made of planks.
    const wood = el("div"); wood.style.cssText = "position:absolute;inset:0;opacity:.5;background:repeating-linear-gradient(90deg, #0000 0 calc(16vmax - 3px), #2a120c 0 16vmax), repeating-linear-gradient(1.2deg, #0000 0 9px, #3a190f30 9px 11px)"; this.box.append(wood);
    const w = up ? Math.min(innerWidth * 0.94, innerHeight * 0.52) : Math.min(innerWidth * 0.9, innerHeight * 1.62), h = up ? Math.min(innerHeight * 0.88, w * 1.85) : Math.min(innerHeight * 0.88, w * 0.62);
    this.book.style.cssText = `position:absolute;left:50%;top:50%;width:${w}px;height:${h}px;translate:-50% -50%;perspective:${Math.max(w, h) * 1.8}px`;
    const cover = el("div"); cover.style.cssText = "position:absolute;inset:-1.6vmin;border-radius:2.4vmin;background:linear-gradient(#e0485e, #b32c48);box-shadow:0 4vmin 9vmin #14060cc0, inset 0 .5vmin 0 #ff8a96, inset 0 -.7vmin 0 #7c1a33"; this.book.append(cover); this.box.append(this.book);
    const list: { pic: HTMLElement; stamp: string; color: string }[] = shots.map((s, i) => ({ pic: s.pic, stamp: i === best ? "Best tower" : i === late ? "Worst timing" : i === caught ? "Found you" : i === busy ? "Full house" : "", color: i === best ? "#2f9e4f" : i === busy ? "#2f6fd0" : "#d8324a" }));
    if (shy && list.length % 2) list.push({ pic: missing(shy), stamp: "Never there", color: "#d8324a" }); else if (list.length % 2) list.push({ pic: el("div"), stamp: "", color: "" });
    list.forEach((q, i) => this.pages.push(this.page(q, i, up ? w : w / 2, up ? h / 2 : h)));
    // The first two pages are there, the others wait behind them.
    this.pages.forEach((p, i) => { p.style.visibility = i < 2 ? "visible" : "hidden"; this.book.append(p); });
    const ring = el("div"); ring.style.cssText = up ? "position:absolute;left:0;right:0;top:calc(50% - 2vmin);height:4vmin;background:linear-gradient(#0000, #4a240f66 50%, #0000)" : "position:absolute;top:0;bottom:0;left:calc(50% - 3vmin);width:6vmin;background:linear-gradient(90deg, #0000, #4a240f66 50%, #0000)"; this.book.append(ring);
    this.each = seconds / Math.max(1, this.pages.length / 2); document.body.append(this.box);
    this.box.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 220 }); this.book.animate([{ transform: "translateY(110vh) rotate(9deg)" }, { transform: "none" }], { duration: 520, easing: "cubic-bezier(.2, .9, .3, 1.08)" }); this.sound("whoom"); this.stamps(0, 700);
  }
  private page(q: { pic: HTMLElement; stamp: string; color: string }, i: number, w: number, h: number): HTMLElement {
    const p = el("div"), first = i % 2 === 0, up = this.up, turn = ((i * 53) % 7) - 3; p.style.cssText = `position:absolute;${up ? `left:0;right:0;height:50%;${first ? "top:0" : "bottom:0"}` : `top:0;bottom:0;width:50%;${first ? "left:0" : "right:0"}`};display:grid;place-items:center;background:${PAPER};border-radius:${up ? (first ? "1vmin 1vmin 0 0" : "0 0 1vmin 1vmin") : first ? "1vmin 0 0 1vmin" : "0 1vmin 1vmin 0"};transform-origin:${up ? (first ? "50% 100%" : "50% 0") : first ? "100% 50%" : "0 50%"}`;
    const c = q.pic as HTMLCanvasElement, ratio = (c.height || 1) / (c.width || 1), wide = Math.min(w * 0.88, (h * 0.86) / ratio), b = el("div"); b.style.cssText = `position:relative;width:${wide}px;rotate:${turn}deg`; q.pic.style.cssText = "display:block;width:100%;border-radius:5px;box-shadow:0 .8vmin 2.4vmin #4a240f80";
    for (const s of [0, 1]) { const tape = el("div"); tape.style.cssText = `position:absolute;top:-1.4vmin;${s ? "right" : "left"}:-2.4vmin;width:11vmin;height:3.2vmin;rotate:${s ? 40 : -40}deg;background:#ffe9a0c0;box-shadow:0 1px 3px #0003;z-index:1`; if (c.width) b.append(tape); }
    b.prepend(q.pic);
    if (q.stamp) { const t = el("b", { className: "stamp" }, q.stamp), size = Math.min(wide * 0.092, 48); t.style.cssText = `position:absolute;z-index:2;${i % 2 ? "right" : "left"}:${-size * 0.35}px;bottom:${size * 1.15}px;rotate:${i % 2 ? 8 : -8}deg;white-space:nowrap;font:900 ${size}px/1 var(--title);text-transform:uppercase;padding:.22em .4em .26em;color:#fff;background:${q.color};border:.09em solid #fff;border-radius:.2em;box-shadow:0 0 0 .1em ${q.color}, 0 .2em .5em #0006;visibility:hidden`; b.append(t); }
    p.append(b); return p;
  }
  /** The stamps of the pages that are open come down one after the other. */
  private stamps(n: number, wait: number): void {
    for (const [i, p] of [this.pages[n], this.pages[n + 1]].entries()) { const t = p?.querySelector<HTMLElement>(".stamp"); if (!t) continue; const delay = wait + i * 330; t.style.visibility = "visible"; t.animate([{ transform: "scale(3.4)", opacity: 0 }, { transform: "scale(.92)", opacity: 1, offset: 0.7 }, { transform: "none", opacity: 1 }], { duration: 230, delay, fill: "backwards", easing: "ease-in" }); this.late.push(window.setTimeout(() => { this.sound("plop"); t.parentElement!.animate([{ transform: "scale(.97)" }, { transform: "none" }], 140); }, delay + 160)); }
  }
  private late: number[] = [];
  update(dt: number): void {
    this.t += dt; const n = Math.min(this.pages.length / 2 - 1, Math.floor(this.t / this.each)) * 2; if (n <= this.open) return;
    // One leaf goes over: the right page of the old pair, with the left page of the new pair on its back.
    const old = this.pages[this.open], right = this.pages[this.open + 1], back = this.pages[n], under = this.pages[n + 1], ax = this.up ? "rotateX" : "rotateY", a = this.up ? 90 : -90, half = 210; this.open = n; this.sound("zip");
    for (const p of this.pages) p.style.zIndex = "0"; right.style.zIndex = back.style.zIndex = "2"; under.style.visibility = "visible"; 
    right.animate([{ transform: `${ax}(0deg)`, filter: "brightness(1)" }, { transform: `${ax}(${a}deg)`, filter: "brightness(.6)" }], { duration: half, easing: "ease-in", fill: "forwards" }).onfinish = () => {
      right.style.visibility = "hidden"; back.style.visibility = "visible";
      back.animate([{ transform: `${ax}(${-a}deg)`, filter: "brightness(.6)" }, { transform: `${ax}(0deg)`, filter: "brightness(1)" }], { duration: half + 60, easing: "ease-out" }).onfinish = () => { old.style.visibility = "hidden"; };
    };
    this.stamps(n, half * 2 + 250);
  }
  dispose(): void { for (const t of this.late) clearTimeout(t); this.box.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 250, fill: "forwards" }).onfinish = () => this.box.remove(); }
}

/** A note instead of a photo, for who was in almost none of them. */
function missing(who: { name: string; color: string }): HTMLCanvasElement {
  const c = document.createElement("canvas"); c.width = 640; c.height = 660; const g = c.getContext("2d")!; g.fillStyle = "#fffaf0"; g.fillRect(0, 0, 640, 660); g.fillStyle = "#e7dcc6"; g.fillRect(26, 26, 588, 530);
  g.textAlign = "center"; g.textBaseline = "middle"; g.fillStyle = "#3a2a4c"; g.font = "900 92px system-ui, sans-serif"; g.fillText("MISSING", 320, 96, 560); face(g, 320, 292, 118, who.color, "smile");
  g.fillStyle = "#3a2a4c"; g.font = '800 46px "Segoe Print", "Bradley Hand", "Comic Sans MS", system-ui, sans-serif'; g.fillText(`Have you seen ${who.name}?`, 320, 608, 580); return c;
}
