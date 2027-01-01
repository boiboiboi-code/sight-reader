// Music model and exercise generator. Times are in ticks: 48 ticks = one quarter note.
export const Q = 48;
const NAT = [0, 2, 4, 5, 7, 9, 11], LET = 'CDEFGAB';
const SHARP_ORDER = [3, 0, 4, 1, 5, 2, 6];
export function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
// A pitch is {s: diatonic step counted from C0, a: alteration}
export const midiOf = p => NAT[((p.s % 7) + 7) % 7] + 12 * (Math.floor(p.s / 7) + 1) + p.a;
export const letterOf = p => LET[((p.s % 7) + 7) % 7];
export const octOf = p => Math.floor(p.s / 7);
export const nameOf = p => letterOf(p) + ({ '-2': '𝄫', '-1': '♭', 0: '', 1: '♯', 2: '𝄪' })[p.a];
export const parse = n => { const m = /^([A-G])(##|#|bb|b|)(\d)$/.exec(n); return { s: LET.indexOf(m[1]) + 7 * +m[3], a: { '##': 2, '#': 1, '': 0, b: -1, bb: -2 }[m[2]] }; };
// Keys: 'C','G','Am','F#m' ...
const MAJ = { Cb: -7, Gb: -6, Db: -5, Ab: -4, Eb: -3, Bb: -2, F: -1, C: 0, G: 1, D: 2, A: 3, E: 4, B: 5, 'F#': 6, 'C#': 7 };
const MIN = { Ab: -7, Eb: -6, Bb: -5, F: -4, C: -3, G: -2, D: -1, A: 0, E: 1, B: 2, 'F#': 3, 'C#': 4, 'G#': 5, 'D#': 6, 'A#': 7 };
export function keyInfo(k) {
  const minor = k.endsWith('m'), t = minor ? k.slice(0, -1) : k, f = (minor ? MIN : MAJ)[t], al = Array(7).fill(0);
  for (let i = 0; i < Math.abs(f); i++) al[f > 0 ? SHARP_ORDER[i] : SHARP_ORDER[6 - i]] = Math.sign(f);
  return { name: k, minor, fifths: f, al, tonic: LET.indexOf(t[0]) };
}
export const keyLabel = k => k.replace('#', '♯').replace(/b(?=m|$)/, '♭').replace(/m$/, '') + (k.endsWith('m') ? ' minor' : ' major');

// ---- Rhythm cells: [length in ticks, [durations; negative = rest], tuplet [n, inSpaceOf]] ----
export const CELLS = {
  w: [192, [192]], 'h.': [144, [144]], h: [96, [96]], q: [48, [48]], qr: [48, [-48]], hr: [96, [-96]],
  8: [48, [24, 24]], 'q.8': [96, [72, 24]], '8q.': [96, [24, 72]], r8: [48, [-24, 24]], '8r': [48, [24, -24]],
  16: [48, [12, 12, 12, 12]], 816: [48, [24, 12, 12]], 168: [48, [12, 12, 24]], '8.16': [48, [36, 12]], '168.': [48, [12, 36]], s16: [48, [12, 24, 12]], r16: [48, [-12, 12, 12, 12]],
  syn: [96, [24, 48, 24]], t8: [48, [16, 16, 16], [3, 2]], tq8: [48, [32, 16], [3, 2]], t16: [48, [8, 8, 8, 8, 8, 8], [6, 4]], 32: [48, [6, 6, 6, 6, 6, 6, 6, 6]], '8.32': [48, [36, 6, 6]], '832': [48, [24, 6, 6, 6, 6]],
  'c.': [72, [72]], 'ch.': [144, [144]], c8: [72, [24, 24, 24]], cq8: [72, [48, 24]], c8q: [72, [24, 48]], c16: [72, [12, 12, 12, 12, 12, 12]], 'c8.': [72, [36, 12, 24]], c816: [72, [24, 24, 12, 12]], cr: [72, [-24, 24, 24]], 'cr.': [72, [-72]],
};
export const METERS = {
  '4/4': [48, 48, 48, 48], '3/4': [48, 48, 48], '2/4': [48, 48], '2/2': [48, 48, 48, 48], '5/4': [48, 48, 48, 48, 48],
  '3/8': [72], '6/8': [72, 72], '9/8': [72, 72, 72], '12/8': [72, 72, 72, 72], '5/8': [72, 48], '7/8': [48, 48, 72],
};
export const barLen = ts => METERS[ts].reduce((a, b) => a + b);

function rhythm(R, ts, cells, opt = {}) {
  const beats = METERS[ts], total = barLen(ts), out = []; let t = 0;
  const half = ts === '4/4' || ts === '2/2' ? 96 : 0;
  while (t < total) {
    let b = 0, acc = 0; while (acc < t) acc += beats[b++];
    const unit = beats[b], left = total - t;
    let ok = cells.filter(c => {
      const [len] = CELLS[c]; if (len > left) return false;
      if (c[0] === 'c') return unit === 72 && (len === 72 || beats[b + 1] === 72);
      if (unit === 72) return false;
      let a = 0, j = b; while (a < len && j < beats.length) { if (beats[j] !== 48) return false; a += 48; j++; }
      if (half && len === 96 && t % 96) return false;
      if (half && len === 144 && t) return false;
      if (half && len === 192 && t) return false;
      return true;
    });
    if (opt.last && left <= 192) { // calm final bar: one long note to close on
      const long = { 192: 'w', 144: unit === 72 ? 'ch.' : 'h.', 96: 'h', 72: 'c.', 48: 'q' }[left];
      if (long && (t > 0 || opt.allLong)) { out.push({ t, c: long }); break; }
    }
    if (!out.length) { const nr = ok.filter(c => CELLS[c][1][0] > 0); if (nr.length) ok = nr; }
    if (!ok.length) ok = [unit === 72 ? 'c.' : 'q'];
    const c = ok[Math.floor(R() * ok.length)];
    out.push({ t, c }); t += CELLS[c][0];
  }
  const ev = [];
  for (const { t: t0, c } of out) {
    const [, ds, tup] = CELLS[c]; let u = t0; const beam = ds.filter(d => d > 0 && d < 48).length > 1 && c !== 'q.8' && c !== 'syn' && c !== '8q.' ? t0 : null;
    for (const d of ds) { ev.push({ t: u, dur: Math.abs(d), rest: d < 0, beam: d > 0 && (d < 48) ? beam : null, tup: tup ? { id: t0, n: tup[0], m: tup[1] } : null, head: u === t0 }); u += Math.abs(d); }
  }
  return ev;
}
const PROG_M = [[0, 3, 4, 0], [0, 5, 3, 4, 0], [0, 4, 5, 3, 0, 4, 0], [0, 1, 4, 0], [0, 2, 5, 1, 4, 0], [0, 3, 1, 4, 0]];
const PROG_m = [[0, 3, 4, 0], [0, 5, 3, 4, 0], [0, 3, 6, 2, 5, 1, 4, 0], [0, 5, 2, 4, 0], [0, 1, 4, 0]];
function harmony(R, bars, key, c) {
  if (c.harm === 'I') return Array(bars).fill(0);
  if (c.harm === 'I-V') return Array.from({ length: bars }, (_, i) => i === bars - 1 || i % 2 === 0 ? 0 : 4);
  const p = (key.minor ? PROG_m : PROG_M); const out = [];
  while (out.length < bars) out.push(...p[Math.floor(R() * p.length)].slice(out.length ? 1 : 0));
  out.length = bars; out[bars - 1] = 0; if (bars > 2) out[bars - 2] = 4; return out;
}
const mod = (a, n) => ((a % n) + n) % n;

class Hand {
  constructor(R, key, lo, hi, c) { Object.assign(this, { R, key, lo, hi, c }); this.prev = null; this.dir = R() < .5 ? 1 : -1; }
  pitch(s, chord) { // spell scale step s; raise the 7th over the dominant in minor keys
    const l = mod(s, 7), a = this.key.al[l]; const deg = mod(s - this.key.tonic, 7);
    return { s, a: this.key.minor && deg === 6 && (chord === 4 || chord === 6.5) && !this.c.natural ? a + 1 : a };
  }
  tones(chord, seventh) { const r = this.key.tonic + chord; return (seventh ? [0, 2, 4, 6] : [0, 2, 4]).map(x => mod(r + x, 7)); }
  near(target, set, lo = this.lo, hi = this.hi) { let b = null, bd = 99; for (let s = lo; s <= hi; s++) if (set.includes(mod(s, 7))) { const d = Math.abs(s - target) + this.R() * .01; if (d < bd) { bd = d; b = s; } } return b ?? lo; }
  mel(chord, strong, final) {
    const { R, c } = this, leap = c.leap || 1;
    if (this.prev == null) { const set = this.tones(0); return this.prev = this.near(this.lo + Math.floor(R() * Math.min(5, this.hi - this.lo + 1)), set); }
    if (final) return this.prev = this.near(this.prev, [this.key.tonic]);
    let s; const r = R();
    if (leap > 1 && strong && r < .6) {
      const cand = []; for (let x = this.lo; x <= this.hi; x++) { const d = Math.abs(x - this.prev); if (d && d <= leap && this.tones(chord).includes(mod(x, 7))) cand.push(x); }
      s = cand.length ? cand[Math.floor(R() * cand.length)] : this.prev + this.dir; this.dir = Math.sign(s - this.prev) || this.dir;
    } else if (r > .93 && !c.norep) s = this.prev;
    else if (leap > 1 && r < .15) s = this.prev + this.dir * 2;
    else { if (R() < .22) this.dir *= -1; s = this.prev + this.dir; }
    if (s > this.hi || s < this.lo) { this.dir *= -1; s = this.prev + this.dir; }
    s = Math.max(this.lo, Math.min(this.hi, s)); return this.prev = s;
  }
  chordAt(chord, n, center, inv, seventh) { // close-position chord of n notes, lowest near center
    const set = this.tones(chord, seventh || n > 3 && this.c.sev); let low = inv ? this.near(center, set) : this.near(center, [set[0]]);
    const out = [low]; let s = low; while (out.length < n && s < low + 7) { s++; if (set.includes(mod(s, 7))) out.push(s); }
    return out;
  }
}
// Accompaniment and texture patterns. Each returns events for one bar.
function pattern(h, style, ts, chord, bar, last, cells) {
  const { R, c } = h, beats = METERS[ts], total = barLen(ts), P = s => h.pitch(s, chord), ev = [];
  const push = (t, dur, steps, x = {}) => ev.push({ t, dur, notes: steps.filter(s => s != null).map(P), rest: !steps.length, beam: null, tup: null, ...x });
  const mid = Math.round((h.lo + h.hi) / 2), set = h.tones(chord, c.sev);
  const longs = () => { const o = []; if (total === 240) o.push([0, 144], [144, 96]); else if (ts === '5/8') o.push([0, 72], [72, 48]); else if (ts === '7/8') o.push([0, 96], [96, 72]); else if (total === 216) o.push([0, 144], [144, 72]); else if (total === 288) o.push([0, 144], [144, 144]); else o.push([0, total]); return o; };
  const split = () => { const o = []; let t = 0; if (beats.every(b => b === 48) && beats.length % 2 === 0) { for (; t < total; t += 96) o.push([t, 96]); } else return longs(); return o; };
  if (last && !['tune', 'inv'].includes(style)) {
    const n = { thirds: 2, sixths: 2, oct: 2, octmel: 2, block: 3, block4: 4, chordmel: 3, chordmel4: 4, hymn: 2, root: 1, rooth: 1, fifth: 2 }[style] ?? (c.final || 1);
    for (const [t, d] of longs()) { const r = h.near(style.startsWith('oct') ? h.lo + 2 : (h.prev ?? mid), [h.key.tonic], h.lo, h.hi - (n > 1 ? 4 : 0)); push(t, d, style.startsWith('oct') || style === 'stride' ? [r, r + 7] : style === 'sixths' ? [r - 5, r] : style === 'thirds' ? [r, r + 2] : style === 'fifth' ? [r, r + 4] : h.chordAt(0, n, r, false)); }
    return ev;
  }
  const melodic = (dbl) => {
    for (const e of rhythm(R, ts, cells)) {
      if (e.rest) { ev.push({ ...e, notes: [] }); continue; }
      const strong = e.head || e.t % 48 === 0, s = h.mel(chord, strong, false); ev.push({ ...e, notes: dbl(s, strong).map(P) });
    }
  };
  const arp = (unit, seq) => { let t = 0, i = 0; for (const b of beats) { const u = typeof unit === 'number' ? unit : 24, n = b / u; for (let k = 0; k < n; k++) push(t + k * u, u, [seq[i++ % seq.length]], { beam: t, tup: u === 16 ? { id: t, n: 3, m: 2 } : u === 8 ? { id: t, n: 6, m: 4 } : null }); t += b; } };
  switch (style) {
    case 'tune': case 'inv': {
      const rh = rhythm(R, ts, cells, { last: last && !c.plain, allLong: true });
      rh.forEach((e, i) => { const fin = last && i === rh.length - 1; if (e.rest) { ev.push({ ...e, notes: [] }); return; } const s = h.mel(chord, e.head, fin); ev.push({ ...e, notes: [P(s)] }); });
      if (c.chrom) for (let i = 1; i < ev.length; i++) { // chromatic approach notes, by half step into the next note
        const a = ev[i - 1], b = ev[i]; if (!a.notes.length || !b.notes.length || a.head || R() > c.chrom) continue;
        const up = R() < .6, n = b.notes[0], q = up ? { s: n.s - 1, a: 0 } : { s: n.s + 1, a: 0 }; const want = midiOf(n) + (up ? -1 : 1); q.a = want - midiOf(q);
        if (Math.abs(q.a) <= 1) a.notes = [q];
      }
      break;
    }
    case 'root': for (const [t, d] of longs()) push(t, d, [h.near(mid - 1, [set[0]])]); break;
    case 'rooth': split().forEach(([t, d], i) => push(t, d, [h.near(mid - 1 + (i % 2 ? 3 : 0), [set[i % 2 ? 2 : 0]])])); break;
    case 'fifth': for (const [t, d] of split()) { const r = h.near(h.lo + 2, [set[0]], h.lo, h.hi - 4); push(t, d, [r, r + 4]); } break;
    case 'intv': for (const [t, d] of split()) { const r = h.near(mid - 1, set, h.lo, h.hi - 4), o = [2, 4][Math.floor(R() * 2)]; const top = h.near(r + o, set); push(t, d, top > r ? [r, top] : [r, r + 2]); } break;
    case 'block': for (const [t, d] of (c.fast ? beats.map((b, i) => [beats.slice(0, i).reduce((a, x) => a + x, 0), b]) : split())) push(t, d, h.chordAt(chord, 3, Math.min(h.hi - 4, mid - 2 + Math.round(R() * 2)), c.inv)); break;
    case 'block4': for (const [t, d] of split()) push(t, d, h.chordAt(chord, 4, Math.min(h.hi - 6, mid - 3), c.inv, c.sev)); break;
    case 'alberti': case 'alb16': { const k = h.chordAt(chord, 3, Math.min(h.hi - 4, mid - 2), true); arp(style === 'alb16' ? 12 : 24, beats[0] === 72 ? [k[0], k[1], k[2]] : [k[0], k[2], k[1], k[2]]); break; }
    case 'broken': case 'brok16': case 'trip': { const k = h.chordAt(chord, 3, Math.min(h.hi - 7, h.lo + 3), false); const q = [...k, k[0] + 7]; arp(style === 'brok16' ? 12 : style === 'trip' ? 16 : 24, style === 'trip' || beats[0] === 72 ? (c.wide ? [q[0], q[2], q[3]] : [q[0], q[1], q[2]]) : c.wide ? [q[0], q[2], q[3], q[2]] : [q[0], q[1], q[2], q[1]]); break; }
    case 'wide': case 'wide16': case 'wideT': { const r = h.near(h.lo + 1, [set[0]], h.lo, h.hi - 9); const q = [r, r + 4, r + 7, r + 9, r + 7, r + 4].map(s => Math.min(s, h.hi)); arp(style === 'wide16' ? 12 : style === 'wideT' ? 16 : 24, beats[0] === 72 || style === 'wideT' ? q : [r, r + 4, r + 7, r + 9]); break; }
    case 'waltz': case 'stride': { let t = 0; beats.forEach((b, i) => { const bass = style === 'waltz' ? i === 0 : i % 2 === 0; if (bass) { const r = h.near(h.lo + 2, [set[i % 4 === 2 ? 2 : 0]], h.lo, h.lo + 7); push(t, b, style === 'stride' && c.octb ? [r, r + 7] : [r]); } else push(t, b, h.chordAt(chord, c.dense || (style === 'waltz' ? 2 : 3), h.hi - 5, true)); t += b; }); break; }
    case 'oct': split().forEach(([t, d], i) => { const r = h.near(h.lo + 2 + (i % 2 ? 2 : 0), [set[i % 2 ? 2 : 0]], h.lo, h.hi - 7); push(t, d, [r, r + 7]); }); break;
    case 'octmel': { const H = h.hi; h.hi -= 7; if (h.prev > h.hi) h.prev = h.hi; melodic(s => [s, s + 7]); h.hi = H; break; }
    case 'octch': { const H = h.hi; h.hi -= 7; if (h.prev > h.hi) h.prev = h.hi; melodic((s, st) => st ? [s, h.near(s + 3, set, s + 2, s + 5), s + 7] : [s, s + 7]); h.hi = H; break; }
    case 'thirds': { const H = h.hi; h.hi -= 2; if (h.prev > h.hi) h.prev = h.hi; melodic(s => [s, s + 2]); h.hi = H; break; }
    case 'sixths': { const H = h.hi; h.hi -= 5; if (h.prev > h.hi) h.prev = h.hi; melodic(s => [s, s + 5]); h.hi = H; break; }
    case 'chordmel': case 'chordmel4': case 'dbl': { const n = style === 'dbl' ? 2 : style === 'chordmel' ? 3 : 4, L = h.lo; h.lo += n === 4 ? 7 : 4; if (h.prev != null && h.prev < h.lo) h.prev = h.lo; melodic((s, st) => { if (!st) return [s]; const o = [s]; if (n === 4) o.unshift(s - 7); for (let x = s - 1; x > s - 7 && o.length < n; x--) if (set.includes(mod(x, 7))) o.push(x); return o.sort((a, b) => a - b); }); h.lo = L; break; }
    case 'hymn': { const L = h.lo; h.lo += 3; if (h.prev != null && h.prev < h.lo) h.prev = h.lo; melodic(s => { const b = h.near(s - 3, set, Math.max(L, s - 5), s - 2); return [b, s]; }); h.lo = L; break; }
  }
  return ev;
}
const pick = (R, a) => Array.isArray(a) ? a[Math.floor(R() * a.length)] : a;
const fullRest = ts => ({ t: 0, dur: barLen(ts), rest: true, full: true, notes: [], beam: null, tup: null });

/** Generate an exercise from a level config. */
export function generate(c, seed = (Math.random() * 2 ** 32) >>> 0) {
  let best = null;
  for (let k = 0; k < 24; k++) { const s = once(c, seed + k * 7919); const bad = collisions(s); if (!best || bad < best.bad) best = { bad, s }; if (!bad) break; }
  return best.s;
}
function collisions(s) { // hands must not share a key or cross
  let n = 0; for (const b of s.bars) for (const r of b.hands[0]) for (const l of b.hands[1]) if (r.notes.length && l.notes.length && r.t < l.t + l.dur && l.t < r.t + r.dur && Math.max(...l.notes.map(midiOf)) >= Math.min(...r.notes.map(midiOf))) n++;
  for (const b of s.bars) for (const h of b.hands) for (const e of h) { const m = e.notes.map(midiOf); if (new Set(m).size < m.length || m.length > 1 && Math.max(...m) - Math.min(...m) > 16 || m.some(x => x < 21 || x > 108)) n += 5; } return n;
}
function once(c, seed) {
  const R = rng(seed), bars = c.bars || 4; let keyN = pick(R, c.k || ['C']), key = keyInfo(keyN); const ts0 = pick(R, c.ts || ['4/4']);
  const harm = harmony(R, bars, key, c), rng2 = r => r.map(n => parse(n).s), rr = rng2(c.rr || ['C4', 'G4']), lr = rng2(c.lr || ['C3', 'G3']);
  const rs = pick(R, c.rh || 'tune'), ls = pick(R, c.lh || 'tune');
  let H = [new Hand(R, key, rr[0], rr[1], c), new Hand(R, key, lr[0], lr[1], { ...c, chrom: c.lchrom || 0 })];
  const score = { bars: [], clefs: c.clefs || ['treble', 'bass'], staves: c.hand === 'R' ? [0] : c.hand === 'L' ? [1] : [0, 1], bpm: c.bpm || 60, key: keyN, ts: ts0 };
  const two = c.meters, flip = R() < .5 ? 0 : 1, swap = c.swap && R() < .5;
  for (let b = 0; b < bars; b++) {
    if (c.mod && b === Math.floor(bars / 2)) { const nk = pick(R, c.mod.filter(x => x !== keyN)); keyN = nk; key = keyInfo(nk); H.forEach(h => h.key = key); harm[b] = 0; }
    const ts = two ? two[b % two.length] : ts0, last = b === bars - 1, hands = [[], []];
    const active = c.hand === 'R' ? [1, 0] : c.hand === 'L' ? [0, 1] : c.hand === 'alt' ? ((b + flip) % 2 ? [0, 1] : [1, 0]) : [1, 1];
    [0, 1].forEach(i => { const st = swap ? [ls, rs][i] : [rs, ls][i]; hands[i] = active[i] ? pattern(H[i], st, ts, harm[b], b, last, (i && c.rl) || c.r || ['q']) : [fullRest(ts)]; });
    if (c.par && c.hand === 'both') hands[1] = hands[0].map(e => ({ ...e, notes: e.notes.map(p => ({ s: p.s - 7 * (c.par === true ? 1 : c.par), a: p.a })) }));
    score.bars.push({ ts, key: keyN, hands });
  }
  if (c.acc) for (const b of score.bars) for (const h of b.hands) for (const e of h) for (const p of e.notes) { // sprinkle written accidentals
    const o = c.acc[Math.floor(R() * c.acc.length)]; if (e.notes.length === 1 && e.dur <= 48 && R() < .3 && p.a === 0) { const l = mod(p.s, 7); if (o === 1 ? ![2, 6].includes(l) : ![0, 3].includes(l)) p.a = o; } }
  if (c.tie) for (let i = 1; i < score.bars.length; i++) for (const hi of [0, 1]) { const a = score.bars[i - 1].hands[hi].at(-1), z = score.bars[i].hands[hi][0]; if (a?.notes.length === 1 && z?.notes.length === 1 && R() < c.tie) { z.notes = a.notes.map(p => ({ ...p })); z.tie = true; } }
  for (const b of score.bars) for (const h of b.hands) for (const e of h) e.notes.sort((x, y) => x.s - y.s);
  return score;
}
/** Every white key from the bottom to the top of a level's range, for the first lessons. */
export function scaleExample(c) {
  const i = c.hand === 'L' ? 1 : 0, [lo, hi] = (i ? c.lr || ['C3', 'G3'] : c.rr || ['C4', 'G4']).map(n => parse(n).s), ss = []; for (let s = lo; s <= hi; s++) ss.push(s); const bars = [];
  while (ss.length) { const q = ss.splice(0, 4), h = q.map((s, k) => ({ t: k * 48, dur: 48, rest: false, notes: [{ s, a: 0 }], beam: null, tup: null })); while (h.length < 4) h.push({ t: h.length * 48, dur: 48, rest: true, notes: [], beam: null, tup: null }); bars.push({ ts: '4/4', key: 'C', hands: i ? [[], h] : [h, []] }); }
  return { bars, clefs: c.clefs || ['treble', 'bass'], staves: [i], bpm: 60, key: 'C', ts: '4/4' };
}
/** Collapse a score into the moments that need to be played, in order. */
export function moments(score) {
  const out = []; let T = 0;
  score.bars.forEach((b, bi) => {
    const at = new Map();
    b.hands.forEach((h, hi) => h.forEach((e, ei) => { if (!e.notes.length || e.tie) return; if (!at.has(e.t)) at.set(e.t, { t: T + e.t, bar: bi, notes: [] }); e.notes.forEach((p, ni) => at.get(e.t).notes.push({ midi: midiOf(p), name: nameOf(p), hi, ei, ni })); }));
    out.push(...[...at.keys()].sort((a, c) => a - c).map(k => at.get(k))); T += barLen(b.ts);
  });
  return out.map(m => ({ ...m, midis: [...new Set(m.notes.map(n => n.midi))] }));
}
export const totalTicks = s => s.bars.reduce((a, b) => a + barLen(b.ts), 0);
