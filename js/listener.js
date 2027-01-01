// Hears which piano keys were struck. Pure JS: used by the app and by the offline tests.
// 1. A spectral-flux detector finds the moment a key is struck.
// 2. A small neural network compares the sound just before and just after it, and gives
//    a probability that each of the 88 keys was struck at that moment.
import W from './model.js';
const NB = 309, H = [-36, 0, 36, 57, 72, 84, 93, 101, 108], C1 = 24, C2 = 48;

class FFT {
  constructor(n) {
    this.n = n; this.rev = new Uint32Array(n); this.c = new Float32Array(n / 2); this.s = new Float32Array(n / 2); this.re = new Float32Array(n); this.im = new Float32Array(n);
    const b = Math.log2(n); for (let i = 0; i < n; i++) { let r = 0; for (let j = 0; j < b; j++) if (i >> j & 1) r |= 1 << (b - 1 - j); this.rev[i] = r; }
    for (let i = 0; i < n / 2; i++) { this.c[i] = Math.cos(2 * Math.PI * i / n); this.s[i] = -Math.sin(2 * Math.PI * i / n); }
    this.w = Float32Array.from({ length: n }, (_, i) => .5 - .5 * Math.cos(2 * Math.PI * i / n)); this.mag = new Float32Array(n / 2 + 1);
  }
  run(get) {
    const { n, re, im, rev, c, s, w, mag } = this;
    for (let i = 0; i < n; i++) { re[rev[i]] = get(i) * w[i]; im[i] = 0; }
    for (let z = 2; z <= n; z <<= 1) { const h = z >> 1, q = n / z; for (let i = 0; i < n; i += z) for (let j = 0, k = 0; j < h; j++, k += q) { const a = i + j, b = a + h, x = re[b] * c[k] - im[b] * s[k], y = re[b] * s[k] + im[b] * c[k]; re[b] = re[a] - x; im[b] = im[a] - y; re[a] += x; im[a] += y; } }
    for (let i = 0; i <= n / 2; i++) mag[i] = Math.hypot(re[i], im[i]) / n; return mag;
  }
}
function bank(n, sr) { // triangular filters, 3 per semitone, stored sparsely
  const df = sr / n, out = [];
  for (let b = 0; b < NB; b++) { const c = 27.5 * 2 ** ((b - 1) / 36), w = Math.max(c * (2 ** (1 / 36) - 1), df), lo = Math.max(0, Math.ceil((c - w) / df)), hi = Math.min(n / 2, Math.floor((c + w) / df)), v = []; let t = 0; for (let i = lo; i <= hi; i++) { const r = Math.max(0, 1 - Math.abs(i * df - c) / w); v.push(r); t += r; } out.push([lo, Float32Array.from(v, x => t ? x / t : 0)]); }
  return out;
}
const apply = (B, m, o) => { for (let b = 0; b < NB; b++) { const [lo, v] = B[b]; let t = 0; for (let i = 0; i < v.length; i++) t += v[i] * m[lo + i]; o[b] = t; } return o; };

const P = {}; for (const k in W) { const [, s, d] = W[k], bin = atob(d), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); P[k] = Float32Array.from(new Int16Array(u.buffer), x => x * s); }
function conv(x, N, ci, w, bias, K, co, dil = 1, act = true) {
  const y = new Float32Array(N * co), h = (K - 1) / 2;
  for (let n = 0; n < N; n++) {
    const o = n * co; for (let j = 0; j < co; j++) y[o + j] = bias[j];
    for (let k = 0; k < K; k++) { const m = n + (k - h) * dil; if (m < 0 || m >= N) continue; for (let i = 0; i < ci; i++) { const v = x[m * ci + i]; if (v === 0) continue; const q = (k * ci + i) * co; for (let j = 0; j < co; j++) y[o + j] += v * w[q + j]; } }
    if (act) for (let j = 0; j < co; j++) if (y[o + j] < 0) y[o + j] = 0;
  } return y;
}
export function infer(a, b, c) { // log spectra before, after (long), after (short)
  let x = new Float32Array(NB * 4); for (let i = 0; i < NB; i++) { x[4 * i] = a[i]; x[4 * i + 1] = b[i]; x[4 * i + 2] = c[i]; x[4 * i + 3] = Math.max(0, b[i] - a[i]); }
  x = conv(x, NB, 4, P.a, P.ab, 7, C1); x = conv(x, NB, C1, P.b, P.bb, 5, C1);
  const ci = H.length * C1, S = new Float32Array(88 * ci);
  for (let k = 0; k < 88; k++) H.forEach((h, j) => { const m = 1 + 3 * k + h; if (m >= 0 && m < NB) S.set(x.subarray(m * C1, (m + 1) * C1), k * ci + j * C1); });
  const y = conv(S, 88, ci, P.h, P.hb, 1, C2), add = z => { for (let i = 0; i < y.length; i++) y[i] += z[i]; };
  add(conv(y, 88, C2, P.c, P.cb, 13, C2)); add(conv(y, 88, C2, P.d, P.db, 3, C2, 12)); add(conv(y, 88, C2, P.e, P.eb, 1, C2));
  const o = conv(y, 88, C2, P.o, P.ob, 1, 1, 1, false); return o.map((v, i) => 1 / (1 + Math.exp(-v - P.p[i])));
}

export class Listener {
  /** onNotes({time, p}) where time is in seconds of input audio and p[midi] is the strike probability */
  constructor(sampleRate, onNotes) {
    this.sr = sampleRate; this.cb = onNotes; const N = 2 ** Math.round(Math.log2(.1707 * sampleRate));
    this.N1 = N; this.N2 = N / 2; this.N3 = N / 4; this.f1 = new FFT(N); this.f2 = new FFT(N / 2); this.f3 = new FFT(N / 4);
    this.b1 = bank(N, sampleRate); this.b2 = bank(N / 2, sampleRate); this.b3 = bank(N / 4, sampleRate);
    this.size = 2 ** Math.ceil(Math.log2(sampleRate * 2)); this.buf = new Float32Array(this.size); this.w = 0; this.hop = Math.round(sampleRate / 100); this.next = this.N3;
    this.prev = []; this.flux = []; this.queue = []; this.lastOn = -1e9; this.level = 0; this.floor = 1e-4; this.ms = 0;
  }
  at(i) { return this.buf[i & (this.size - 1)]; }
  push(x) {
    const m = this.size - 1; for (let i = 0; i < x.length; i++) this.buf[(this.w + i) & m] = x[i]; this.w += x.length;
    while (this.next <= this.w) { this.frame(this.next); this.next += this.hop; }
    while (this.queue.length && this.queue[0] + this.N1 <= this.w) this.analyse(this.queue.shift());
  }
  frame(end) {
    const s0 = end - this.N3, mag = this.f3.run(i => this.at(s0 + i)), v = apply(this.b3, mag, new Float32Array(NB)); let e = 0;
    for (let i = 0; i < NB; i++) { e = Math.max(e, v[i]); }
    this.level = Math.max(e, this.level * .9); this.floor = e < this.floor ? this.floor * .9 + e * .1 : this.floor * 1.002; // slow noise-floor tracker
    const ref = Math.max(this.floor * .5, 2e-6), L = v.map(z => Math.log1p(z / ref)); let fl = 0; const p = this.prev[0];
    if (p) for (let i = 1; i < NB - 1; i++) { const d = L[i] - Math.max(p[i - 1], p[i], p[i + 1]); if (d > 0) fl += d; }
    this.prev.push(L); if (this.prev.length > 3) this.prev.shift();
    const F = this.flux; F.push({ f: fl / NB, e, end }); if (F.length > 60) F.shift();
    const n = F.length; if (n < 12) return; const c = n - 3, z = F[c]; // decide two frames late so the peak is known
    for (let i = Math.max(0, c - 3); i < n; i++) if (F[i].f > z.f) return;
    const past = F.slice(Math.max(0, c - 40), c - 2).map(q => q.f).sort((a, b) => a - b), med = past[past.length >> 1] || 0;
    if (z.f < Listener.K0 + Listener.K1 * med || z.e < this.floor * 2.5 || z.e < 3e-6) return;
    const t = Math.round(z.end - this.N3 * Listener.SNAP); if (t - this.lastOn < this.sr * .055) return; this.lastOn = t; this.queue.push(t);
  }
  analyse(t) {
    const t0 = globalThis.performance?.now() || 0, { N1, N2 } = this;
    const a = apply(this.b1, this.f1.run(i => this.at(t - N1 + i)), new Float32Array(NB)), b = apply(this.b1, this.f1.run(i => this.at(t + i)), new Float32Array(NB)), c = apply(this.b2, this.f2.run(i => this.at(t + i)), new Float32Array(NB));
    let mx = 1e-9; for (let i = 0; i < NB; i++) mx = Math.max(mx, b[i], c[i]);
    for (const z of [a, b, c]) for (let i = 0; i < NB; i++) z[i] = Math.max(0, 1 + Math.log10(Math.max(z[i] / mx, 1e-4)) / 4);
    const q = infer(a, b, c), p = new Float32Array(128); let best = 0; for (let i = 0; i < 88; i++) { p[21 + i] = q[i]; best = Math.max(best, q[i]); }
    this.ms = (globalThis.performance?.now() || 0) - t0;
    if (best > .35) this.cb({ time: t / this.sr, p });
  }
}
Listener.K0 = .06; Listener.K1 = 2; Listener.SNAP = .5;
