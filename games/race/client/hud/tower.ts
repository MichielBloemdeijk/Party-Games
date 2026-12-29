import { el, setText } from "../../../../core/client/dom.ts";
import { again, head, type Someone } from "../../../../core/client/game-bits.ts";
import type { RaceState } from "../../schema.ts";
import { clockOf, gapOf } from "./times.ts";

interface Row { row: HTMLElement; n: HTMLElement; gap: HTMLElement; key: string; place: number; at: string }

/** The leader and whoever is right around you, large enough to read while you drive. `full` is everybody. */
export class Tower {
  readonly root = el("div", { className: "race-tower" });
  private rows = new Map<string, Row>(); private high = "";

  /** `order` is who is where, the same as the large number shows. */
  update(s: RaceState, people: readonly Someone[], order: readonly string[], me: string, full: boolean): void {
    const small = !full;
    for (const [id, r] of this.rows) if (!s.players.get(id)?.inGame) { r.row.remove(); this.rows.delete(id); }
    const at0 = (id: string) => order.indexOf(id) + 1 || s.players.get(id)?.place || 0, mine = at0(me), count = people.length;
    // Your neighbours. At both ends of the race there are two on the same side.
    const from = small ? Math.max(1, Math.min(count - 2, mine - 1)) : 1, to = small ? from + 2 : count, lead = small && from > 1;
    for (const p of people) {
      const q = s.players.get(p.id)!, place = at0(p.id), key = p.name + p.color + JSON.stringify(p.skin); let r = this.rows.get(p.id);
      if (r?.key !== key) {
        r?.row.remove();
        const n = el("b"), gap = el("em"), row = el("div", { className: p.id === me ? "mine" : "" }, n, head(p), el("span", {}, p.name), gap);
        row.style.setProperty("--c", p.color); this.root.append(row); this.rows.set(p.id, (r = { row, n, gap, key, place: place, at: "" }));
      }
      if (r.place !== place) { if (place < r.place) again(r.row, "up"); r.place = place; }
      const shown = (place >= from && place <= to) || (lead && place === 1);
      r.row.classList.toggle("off", !shown); r.row.classList.toggle("done", q.time > 0); r.row.classList.toggle("fast", s.recordBy === p.id && s.record > 0);
      setText(r.n, String(place));
      setText(r.gap, place === 1 ? (q.time ? clockOf(q.time).slice(0, -1) : "") : gapOf(q.gap));
      const at = String(!small ? place - 1 : place === 1 && lead ? 0 : place - from + (lead ? 1 : 0)); if (at !== r.at) r.row.style.setProperty("--n", (r.at = at));
    }
    const rows = String(small ? Math.min(count, lead ? 4 : 3) : count); if (rows !== this.high) this.root.style.setProperty("--count", (this.high = rows));
  }
}
