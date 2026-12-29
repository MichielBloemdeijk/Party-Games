/** The director can change shots or keep the same player in frame until they leave. */
export interface Runner { id: string; score: number; eligible: boolean }
export class Director {
  focus = "";
  lock = "";
  private since = 0;
  private cut = "";
  private until = 0;
  private visited = new Map<string, number>();

  /** Let the current shot breathe. Never cut to something that happened long ago. */
  action(id: string, now: number): void {
    if (this.lock || !id) return;
    this.cut = id; this.until = now + 1400;
  }
  pin(id: string): void { this.lock = id; this.cut = ""; this.focus = ""; }
  reset(): void { this.pin(""); this.visited.clear(); }
  /** Runners arrive in score order. In quiet stretches visit the top players and the rest of the field in turn. */
  pick(order: Runner[], now: number): string {
    for (const id of this.visited.keys()) if (!order.some(p => p.id === id)) this.visited.delete(id);
    if (this.lock && !order.some(p => p.id === this.lock)) this.pin("");
    if (this.lock) return this.show(this.lock, now);
    const available = order.some(p => p.eligible) ? order.filter(p => p.eligible) : order;
    const age = now - this.since;
    if (age >= 2100 && this.until >= now && available.some(p => p.id === this.cut)) {
      const id = this.cut; this.cut = "";
      return this.show(id, now);
    }
    if (age < 6800 && available.some(p => p.id === this.focus)) return this.focus;
    const leader = available[0];
    if (!leader) return this.show("", now);
    if (now - (this.visited.get(leader.id) ?? -Infinity) >= 16000) return this.show(leader.id, now);
    let next = leader;
    for (const p of available) if ((this.visited.get(p.id) ?? -Infinity) < (this.visited.get(next.id) ?? -Infinity)) next = p;
    return this.show(next.id, now);
  }
  private show(id: string, now: number): string {
    if (id !== this.focus) { this.focus = id; this.since = now; }
    if (id) this.visited.set(id, now);
    return id;
  }
}
