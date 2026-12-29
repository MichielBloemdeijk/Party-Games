import { el, setText } from "../../../core/client/dom.ts";
import type { Country } from "../country.ts";
import { deliveryPay, type Player, type TruckState } from "../schema.ts";
import type { Content } from "../spec.ts";
import { loadPicture, show } from "./pictures.ts";
import type { Pos, View } from "./view.ts";

/** How far away you still see what somebody carries, and how many of them at once. */
const FAR = 130, MOST = 3;
interface Tag { root: HTMLElement; pic: HTMLElement; pay: HTMLElement; far: HTMLElement; half: number; key: string }

/** Without a load of your own you see what everybody else carries, what it is worth, and where the nearest one is. Whoever robbed you has a red one. */
export class Prey {
  private tags: Tag[] = [];

  update(state: TruckState, content: Content, C: Country, self: Player | undefined, view: View, pos: Pos, me: string, on: boolean, choosing: boolean, robber: string, touch: boolean): void {
    const all: { id: string; p: Player; far: number }[] = [];
    if (on && self?.inGame && !self.trailer) {
      const s = pos(me, self);
      for (const [id, p] of state.players) {
        if (id === me || !p.inGame || !p.trailer) continue;
        const at = pos(id, p), far = Math.hypot(at.x - s.x, at.y - s.y), t = state.trailers.get(p.trailer);
        // In their own yard it is too late.
        if (!t || (id !== robber && (far > FAR || p.safe > 0.5 || C.ground(p.x, p.y).depot === t.to))) continue;
        all.push({ id, p, far: id === robber ? -1 : far });
      }
      all.sort((a, b) => a.far - b.far); all.length = Math.min(all.length, MOST);
    }
    const W = innerWidth, H = innerHeight, u = Math.max(0.8, Math.min(2, Math.min(W, H) / 720));
    let n = 0;
    all.forEach((a, i) => {
      const s = pos(me, self!), at = pos(a.id, a.p), hunted = a.id === robber, seen = view.screen(at.x, at.y, 7.6), t = state.trailers.get(a.p.trailer)!, K = content.loads[t.kind];
      const edge = 58 * u, top = W < H ? 330 * u : touch ? 180 : 190 * u, low = H - (touch ? 230 : 150 * u); let x = seen?.x ?? 0, y = seen?.y ?? 0, off = 0;
      if (!seen || x < edge * 0.4 || x > W - edge * 0.4 || y < 0 || y > H) {
        // Only the nearest one gets an arrow at the edge, and nobody does while you choose something in a yard.
        if (i || (choosing && !hunted)) return;
        const side = (at.y - s.y) * Math.cos(s.dir) - (at.x - s.x) * Math.sin(s.dir);
        off = seen ? (x < W / 2 ? -1 : 1) : side < 0 ? -1 : 1; y = Math.max(top, Math.min(low, seen ? y : H * 0.5));
      } else y = Math.max(y, top * 0.75);
      const l = (this.tags[n] ??= this.make()); n++;
      if (l.root.hidden) l.root.hidden = false;
      show(l.pic, loadPicture(K?.looks ?? "", t.left)); setText(l.pay, hunted ? "Get it back!" : `$${deliveryPay(t, state, content).pay}`); setText(l.far, off ? `${Math.round(Math.hypot(at.x - s.x, at.y - s.y) / 10) * 10} m` : "");
      l.root.classList.toggle("hunted", hunted); l.root.classList.toggle("rush", t.rush > 0 || a.p.trailer === state.gold); l.root.dataset.off = String(off);
      // Whole, whatever it says.
      const key = `${l.pay.textContent!.length}|${l.far.textContent!.length}`; if (key !== l.key) { l.key = key; l.half = l.root.offsetWidth / 2; }
      if (off) x = off < 0 ? l.half + 8 : W - l.half - 8;
      l.root.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%)`;
    });
    for (; n < this.tags.length; n++) if (!this.tags[n].root.hidden) this.tags[n].root.hidden = true;
  }
  private make(): Tag {
    const pic = el("i", { className: "pic" }), pay = el("b"), far = el("small"), root = el("div", { className: "tk-prey", hidden: true }, pic, pay, far);
    document.getElementById("plates")!.append(root);
    return { root, pic, pay, far, half: 60, key: "" };
  }
}
