// Draws a score with VexFlow and exposes each playable moment so it can be coloured or revealed.
import { barLen, keyInfo, letterOf, octOf, nameOf, moments } from './music.js';
const VF = () => window.VexFlow ?? window.Vex.Flow;
const TYPE = { 192: ['w', 0], 144: ['h', 1], 96: ['h', 0], 72: ['q', 1], 48: ['q', 0], 36: ['8', 1], 24: ['8', 0], 18: ['16', 1], 12: ['16', 0], 6: ['32', 0] };
const ACC = { 2: '##', 1: '#', 0: 'n', '-1': 'b', '-2': 'bb' };
const NS = 'http://www.w3.org/2000/svg';
export const fontsReady = async () => { const V = VF(); try { await Promise.all(['Bravura', 'Academico'].map(f => document.fonts.load(`30px ${f}`))); } catch { /* draws with whatever is there */ } V.setFonts?.('Bravura', 'Academico'); };

export class Sheet {
  constructor(box, score, { scale = 1, names = false } = {}) { this.box = box; this.score = score; this.M = moments(score); this.scale = scale; this.names = names; this.state = new Map(); this.shown = Infinity; this.draw(); }
  draw() {
    const V = VF(), { score, box } = this, S = score.staves; box.textContent = '';
    const host = document.createElement('div'); host.className = 'sheet'; box.append(host);
    const W = Math.max(280, (box.clientWidth || 360) / this.scale), gap = 104, padTop = 34, sysH = (S.length > 1 ? gap + 128 : 122) + padTop;
    const mom = new Map(); this.M.forEach((m, i) => m.notes.forEach(n => mom.set(`${m.bar}.${n.hi}.${n.ei}`, i)));
    // build notes bar by bar
    const bars = score.bars.map((b, bi) => {
      const prev = score.bars[bi - 1], al = keyInfo(b.key).al; const voices = S.map(hi => {
        const clef = score.clefs[hi], acc = new Map(), notes = [], tups = new Map(), beams = new Map();
        b.hands[hi].forEach((e, ei) => {
          const base = e.tup ? e.dur * (e.tup.n / e.tup.m) : e.dur, [ty, dots] = e.full ? ['w', 0] : TYPE[Math.round(base)] || ['q', 0]; let n;
          if (e.rest) n = new V.StaveNote({ keys: [clef === 'treble' ? 'b/4' : 'd/3'], duration: ty + 'r', dots, clef, alignCenter: !!e.full });
          else {
            n = new V.StaveNote({ keys: e.notes.map(p => `${letterOf(p).toLowerCase()}/${octOf(p)}`), duration: ty, dots, clef, autoStem: true });
            e.notes.forEach((p, i) => { const l = ((p.s % 7) + 7) % 7, cur = acc.has(p.s) ? acc.get(p.s) : al[l]; if (cur !== p.a && !e.tie) n.addModifier(new V.Accidental(ACC[p.a]), i); if (!e.tie) acc.set(p.s, p.a); });
          }
          if (dots) V.Dot.buildAndAttach([n], { all: true });
          n._e = e; n._k = `${bi}.${hi}.${ei}`; notes.push(n);
          if (e.tup) (tups.get(e.tup.id) ?? tups.set(e.tup.id, []).get(e.tup.id)).push(n);
          if (e.beam != null && !e.rest && base < 48) (beams.get(e.beam) ?? beams.set(e.beam, []).get(e.beam)).push(n);
        });
        const bm = [...beams.values()].filter(a => a.length > 1).map(a => { const q = new V.Beam(a, true); q._n = a; return q; });
        const tp = [...tups.values()].map(a => { const q = new V.Tuplet(a, { numNotes: a[0]._e.tup.n, notesOccupied: a[0]._e.tup.m, bracketed: !bm.some(z => z._n.length === a.length && z._n[0] === a[0]), ratioed: false }); q._n = a; return q; });
        const v = new V.Voice({ numBeats: barLen(b.ts) / 12, beatValue: 16 }).setMode(V.Voice.Mode.SOFT).addTickables(notes); return { hi, notes, v, bm, tp };
      });
      const f = new V.Formatter(); voices.forEach(x => f.joinVoices([x.v])); const min = f.preCalculateMinTotalWidth(voices.map(x => x.v)); const count = Math.max(...voices.map(x => x.notes.length));
      const mk = { key: prev && prev.key !== b.key, ts: !prev || prev.ts !== b.ts }; const ex = (mk.ts ? 26 : 0) + (mk.key ? 60 : 0);
      return { b, bi, voices, f, mk, w: Math.max(74, min * 1.12 + count * 5 + 24) + ex };
    });
    // pack bars into lines
    const lines = []; const headW = b => 46 + Math.abs(keyInfo(b.b.key).fifths) * 9.5;
    for (const b of bars) { const L = lines.at(-1); if (L && L.w + b.w <= W - 30) { L.bars.push(b); L.w += b.w; } else lines.push({ bars: [b], w: b.w + headW(b) }); }
    const r = new V.Renderer(host, V.Renderer.Backends.SVG); r.resize(W * this.scale, lines.length * sysH * this.scale); const ctx = r.getContext(); ctx.scale(this.scale, this.scale); const svg = host.querySelector('svg'); this.svg = svg;
    this.cursor = document.createElementNS(NS, 'rect'); this.cursor.setAttribute('class', 'cursor'); svg.prepend(this.cursor);
    this.el = []; this.rev = []; this.lineY = []; this.momX = []; this.sysH = sysH; const ties = [];
    const group = (cls, rv, fn) => { const g = ctx.openGroup(cls); fn(); ctx.closeGroup(); if (rv != null) this.rev.push([g, rv]); return g; };
    const momentAt = (bi, t) => { let T = 0; for (let i = 0; i < bi; i++) T += barLen(score.bars[i].ts); const i = this.M.findIndex(m => m.t >= T + t); return i < 0 ? this.M.length - 1 : i; };
    lines.forEach((L, li) => {
      const y0 = li * sysH + padTop - 22; this.lineY.push(li * sysH); let x = 18; const slack = Math.min(li === lines.length - 1 && lines.length > 1 && L.w < W * .6 ? 1.15 : 9, (W - 30) / L.w);
      L.bars.forEach((b, k) => {
        const head = k === 0 ? headW(b) : 0, w = (b.w + head) * slack; const staves = S.map((hi, si) => {
          const st = new V.Stave(x, y0 + si * gap, w); if (!k) { st.addClef(score.clefs[hi]); st.addKeySignature(vk(b.b.key)); } else if (b.mk.key) st.addKeySignature(vk(b.b.key), vk(score.bars[b.bi - 1].key));
          if (b.mk.ts) st.addTimeSignature(b.b.ts); if (b.bi === bars.length - 1) st.setEndBarType(V.Barline.type.END); return st;
        });
        const nx = Math.max(...staves.map(s => s.getNoteStartX())); staves.forEach(s => { s.setNoteStartX(nx); s.setContext(ctx).draw(); });
        if (S.length > 1) { const con = t => new V.StaveConnector(staves[0], staves[1]).setType(t).setContext(ctx).draw(); if (!k) { con('brace'); con('singleLeft'); } con(b.bi === bars.length - 1 ? 'boldDoubleRight' : 'singleRight'); }
        b.f.format(b.voices.map(q => q.v), Math.max(30, x + w - nx - 16));
        b.voices.forEach((q, si) => {
          q.v.setStave(staves[si]); const bg = new Map(); q.bm.forEach(z => z._n.forEach(n => bg.set(n, momentAt(b.bi, z._n[0]._e.t))));
          q.notes.forEach(n => { const mi = mom.get(n._k), rv = bg.get(n) ?? mi ?? (n._e.tie ? Math.max(0, momentAt(b.bi, n._e.t) - 1) : momentAt(b.bi, n._e.full ? 0 : n._e.t)); n.setStave(staves[si]); const g = group('note', rv, () => n.setContext(ctx).draw()); n._rv = rv;
            if (!n._e.rest) { const heads = [...g.querySelectorAll('.vf-notehead')], xs = n.getAbsoluteX(), ys = n.getYs(); n._e.notes.forEach((p, ni) => { if (mi != null) { (this.el[mi] ??= []).push({ hi: q.hi, midi: this.M[mi].notes.find(z => z.hi === q.hi && `${b.bi}.${z.hi}.${z.ei}` === n._k && z.ni === ni).midi, el: heads[ni], g, p, x: xs, y: ys[ni], li }); } if (this.names) this.label(xs + 5, staves[si].getYForLine(4) + (n._e.notes.length > 1 ? 30 - ni * 11 : 30), nameOf(p), 'name'); }); if (mi != null) this.momX[mi] = Math.min(this.momX[mi] ?? 1e9, xs); } });
          q.bm.forEach(z => group('beam', z._n[0]._rv, () => z.setContext(ctx).draw())); q.tp.forEach(z => group('tup', Math.min(...z._n.map(n => n._rv)), () => z.setContext(ctx).draw()));
          q.notes.forEach(n => { if (n._e.tie) { const hands = bars[b.bi - 1]?.voices[si]; if (hands) ties.push([hands.notes.at(-1), n]); } });
        });
        x += w;
      });
    });
    for (const [a, z] of ties) { const same = a.getStave().getY() === z.getStave().getY(), mk = o => group('tie', z._rv, () => new V.StaveTie({ firstIndexes: [0], lastIndexes: [0], ...o }).setContext(ctx).draw()); if (same) mk({ firstNote: a, lastNote: z }); else { mk({ firstNote: a, lastNote: null }); mk({ firstNote: null, lastNote: z }); } }
    this.state.forEach((v, i) => this.paint(i, v)); this.reveal(this.shown); if (this.at != null) this.point(this.at);
  }
  label(x, y, s, cls) { const t = document.createElementNS(NS, 'text'); t.setAttribute('x', x); t.setAttribute('y', y); t.setAttribute('class', cls); t.textContent = s; this.svg.append(t); return t; }
  /** states: {ok:[midi], bad:[midi]} or null to clear */
  paint(i, st, names) {
    if (st) this.state.set(i, st); else this.state.delete(i); this.svg.querySelectorAll(`.hint[data-i="${i}"]`).forEach(e => e.remove());
    for (const n of this.el[i] || []) { const c = st?.ok?.includes(n.midi) ? 'ok' : st?.bad?.includes(n.midi) ? 'bad' : ''; n.el?.classList.toggle('ok', c === 'ok'); n.el?.classList.toggle('bad', c === 'bad');
      const all = (this.el[i] || []).filter(q => q.g === n.g), one = k => all.every(q => st?.[k]?.includes(q.midi)); n.g.classList.toggle('gok', !!st && one('ok')); n.g.classList.toggle('gbad', !!st && one('bad'));
      if (names && c === 'bad') this.label(n.x - 13, n.y + 4, nameOf(n.p), 'hint').dataset.i = i; }
  }
  reveal(upto) { this.shown = upto; for (const [g, r] of this.rev) g.classList.toggle('hid', r > upto); }
  point(i) {
    this.at = i; const e = this.el[i]; if (!e) { this.cursor.setAttribute('width', 0); return; } const y = this.lineY[e[0].li];
    this.cursor.setAttribute('x', this.momX[i] - 7); this.cursor.setAttribute('y', y + 8); this.cursor.setAttribute('width', 26); this.cursor.setAttribute('height', this.sysH - 16); this.cursor.setAttribute('rx', 8); this.scrollTo(i);
  }
  scrollTo(i) { const e = this.el[i]; if (!e || e[0].li === this.lastLi) return; this.lastLi = e[0].li; const top = this.lineY[e[0].li] * this.scale, h = this.sysH * this.scale, sc = this.box; sc.scrollTo({ top: Math.max(0, top - Math.max(0, (sc.clientHeight - h * (sc.clientHeight > h * 1.9 ? 2 : 1)) / 3)), behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); }
}
const vk = k => k; // VexFlow uses the same key names
