// Decides whether what was heard matches the sheet music. Pure logic, no DOM.
export const TH = { hit: .3, wrong: .85, chordHit: .22, octave: .04 };
const near = (m, set, ds) => set.some(e => ds.includes(Math.abs(m - e)));
/** Notes confidently heard that are not in `want`. Octave and overtone look-alikes need near certainty. */
export function wrongNotes(p, want, exact, ringing = []) {
  const sure = want.length && want.every(n => p[n] >= .6), out = []; for (let m = 21; m <= 108; m++) if (!want.includes(m)) {
    // everything asked for was heard: an extra octave, overtone or ringing note is far more likely an echo than a mistake
    if (sure && !exact && (ringing.includes(m) || near(m, want, [12, 19, 24, 28, 31, 36, 41]))) continue;
    const th = exact ? .5 : sure || ringing.includes(m) ? .97 : near(m, want, [12, 19, 24, 28, 31, 36]) ? .97 : want.length > 3 ? .93 : TH.wrong; if (p[m] >= th) out.push(m); } return out;
}
/** Notes of `want` that were struck. An upper octave hides inside the lower one's overtones, so it needs less proof. */
export function hits(p, want, exact) {
  const th = exact ? .5 : want.length > 1 ? TH.chordHit : TH.hit;
  return want.filter(n => p[n] >= (!exact && want.some(k => [12, 19, 24].includes(n - k) && p[k] >= .5) ? TH.octave : th));
}
/** Play at your own pace: one moment at a time. */
export class FreeJudge {
  constructor(moments, cb, opt = {}) { this.M = moments; this.cb = cb; this.opt = opt; this.i = 0; this.got = new Set(); this.red = false; this.lastAdv = -9; this.first = -9; this.stats = { total: 0, clean: 0 }; this.miss = false; this.pend = null; }
  get cur() { return this.M[this.i]; }
  hear({ time, p, exact }) {
    const m = this.cur; if (!m) return; const want = m.midis, prev = this.M[this.i - 1]?.midis || [];
    const fresh = hits(p, want, exact);
    const ring = this.M.slice(Math.max(0, this.i - 4), this.i).flatMap(x => x.midis); let wrong = wrongNotes(p, want, exact, ring); // notes still ringing need stronger proof
    if (time - this.lastAdv < .4) wrong = wrong.filter(n => !prev.includes(n)); // late fingers of the chord just played
    if (time < this.lastAdv) return;
    if (this.opt.playThrough) { // never stop: any key moves on
      if (!fresh.length && !wrong.length) return;
      if (time - this.lastAdv < .09 && !fresh.length) return;
      this.tally(wrong.length || fresh.length < want.length); return this.advance(time, false);
    }
    if (wrong.length) { this.miss = true; this.red = true; this.got.clear(); this.pend = null; this.cb({ type: 'wrong', i: this.i, heard: wrong, good: fresh }); return; }
    if (!fresh.length) { let top = 21; for (let n = 22; n <= 108; n++) if (p[n] > p[top]) top = n; if (time - this.lastAdv > .4 && !ring.includes(top)) this.cb({ type: 'unsure', i: this.i }); return; }
    if (time - this.first > 1.2) this.got.clear();
    if (!this.got.size) this.first = time;
    fresh.forEach(n => this.got.add(n));
    if (want.every(n => this.got.has(n))) { this.tally(this.miss); this.advance(time, true); }
    else { this.pend = time; this.cb({ type: 'partial', i: this.i, got: [...this.got] }); }
  }
  /** Call regularly with the current input time so that incomplete chords time out. */
  tick(now) {
    if (this.pend == null || now - this.pend < .9) return; const m = this.cur, got = [...this.got]; this.pend = null; this.got.clear(); this.miss = true; this.red = true;
    this.cb({ type: 'missing', i: this.i, got, missing: m.midis.filter(n => !got.includes(n)) });
  }
  tally(bad) { this.stats.total++; if (!bad) this.stats.clean++; }
  advance(time, ok) { const i = this.i++; this.lastAdv = time; this.got.clear(); this.pend = null; this.red = false; const miss = this.miss; this.miss = false; this.cb({ type: 'ok', i, ok, miss, done: this.i >= this.M.length }); }
}
/** Play in time. Each moment has .at (seconds). Strikes are matched to the moments around them. */
export class TimedJudge {
  constructor(moments, cb) {
    this.cb = cb; this.M = moments.map((m, i) => ({ m, i, at: m.at, got: new Set(), off: [] })); this.extra = 0; this.devs = [];
    this.M.forEach((x, i) => { const g = Math.min(i ? x.at - this.M[i - 1].at : 9, i < this.M.length - 1 ? this.M[i + 1].at - x.at : 9); x.tol = Math.max(.09, Math.min(.2, g * .6)); });
  }
  hear({ time, p, exact }) {
    const bias = this.bias(), t = time - bias, near = this.M.filter(x => Math.abs(x.at - t) <= x.tol + .02).sort((a, b) => Math.abs(a.at - t) - Math.abs(b.at - t)); let any = false;
    for (const x of near) for (const n of hits(p, x.m.midis, exact)) if (!x.got.has(n)) { x.got.add(n); any = true; this.devs.push(time - x.at); }
    const all = this.M.filter(x => Math.abs(x.at - t) < .5).flatMap(x => x.m.midis);
    const ring = this.M.filter(x => x.at < t && x.at > t - 3).flatMap(x => x.m.midis), w = wrongNotes(p, all, exact, ring); if (w.length && time > this.M[0].at - .3) { this.extra += 1; if (near[0]) near[0].bad = true; }
    if (near[0]) this.cb?.({ type: 'hit', i: near[0].i, got: [...near[0].got], wrong: w });
  }
  /** Typical lateness of this player plus device delay, limited so that it cannot hide real lateness. */
  bias() { if (this.devs.length < 4) return 0; const s = this.devs.slice(-24).sort((a, b) => a - b); return Math.max(-.06, Math.min(.12, s[s.length >> 1])); }
  result() { const tot = this.M.reduce((a, x) => a + x.m.midis.length, 0), hit = this.M.reduce((a, x) => a + x.got.size, 0); return { total: tot, hit, extra: this.extra, pct: tot ? Math.max(0, Math.min(100, Math.round(100 * hit / (tot + this.extra)))) : 0 }; }
}
