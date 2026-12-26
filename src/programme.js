// What crosses your way, and when. Every aircraft, ship or visitor of a map has a place in the flight: as you pass that share
// of the way it is sent, one at a time, so that each of them is seen at least once however you fly. Away from the route, or
// circling over one place, they come by the clock instead. After the last one the map's own chance takes over.
export class Programme {
  // items: { id, at (share of the way), run() -> true when it is on its way, gap (seconds of quiet before it) }
  constructor(items, { busy = () => false, slow = 80 } = {}) { this.items = items; this.busy = busy; this.slow = slow; this.reset(); }
  reset() { this.left = this.items.map((q, i) => ({ ...q, i, tries: 0 })); this.since = 0; this.retry = 0; this.seen = []; }
  // for a flight that is saved and taken up again: which are still to come
  get rest() { return this.left.map((q) => q.i); }
  set rest(L) { this.left = this.left.filter((q) => L.includes(q.i)); }
  get done() { return !this.left.length; }
  // called in by the player: seen, so it need not come again
  saw(id) { const i = this.left.findIndex((q) => q.id === id); if (i >= 0) { this.seen.push(id); this.left.splice(i, 1); this.since = 0; } }
  update(dt, u) {
    if (!this.left.length) return; if (this.busy()) { this.since = Math.min(this.since, 4); return; }
    this.since += dt; this.retry -= dt; const q = this.left[0]; if (this.retry > 0 || this.since < (q.gap ?? 14)) return;
    if (u < q.at && this.since < this.slow) return;
    if (q.run()) { this.seen.push(q.id); this.left.shift(); this.since = 0; return; }
    this.retry = 1.5; if (++q.tries > 10 && this.left.length > 1) { q.tries = 0; this.left.push(this.left.shift()); }      // no room for it here (a narrow valley): the next one first
  }
}
