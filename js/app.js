import { generate, scaleExample, moments, METERS, barLen, nameOf, keyLabel } from './music.js';
import { LEVELS, UNITS, CONCEPTS, practiceCfg } from './levels.js';
import { TUNES, tuneScore } from './tunes.js';
import { Sheet, fontsReady } from './render.js';
import { FreeJudge, TimedJudge } from './judge.js';
import * as A from './audio.js';
import { S, save, reached, exportCode, importCode, reset } from './store.js';

const app = document.getElementById('app'), dlg = document.getElementById('dialog');
const h = (tag, props = {}, ...kids) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(props)) { if (k === 'class') e.className = v; else if (k === 'html') e.innerHTML = v; else if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (v === true) e.setAttribute(k, ''); else if (v !== false && v != null) e.setAttribute(k, v); } e.append(...kids.flat().filter(x => x != null && x !== false)); return e; };
let cleanup = null, wake = null;
function show(...kids) { cleanup?.(); cleanup = null; closeDlg(); app.replaceChildren(...kids.filter(Boolean)); }
const bar = (title, back, ...right) => h('div', { class: 'bar' }, back && h('button', { class: 'ico', onclick: back }, '‹ Back'), h('div', { class: 'ttl' }, title), ...right);
const page = (...kids) => h('div', { class: 'scroll' }, h('div', { class: 'col' }, ...kids));
const btn = (t, f, c = '') => h('button', { class: 'btn ' + c, onclick: f }, t);
function dialog(...kids) { dlg.replaceChildren(h('div', { role: 'dialog', 'aria-modal': 'true' }, ...kids.filter(Boolean))); dlg.hidden = false; dlg.querySelector('button')?.focus({ preventScroll: true }); }
function closeDlg() { dlg.hidden = true; dlg.replaceChildren(); }
const NN = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'], heardName = m => NN[m % 12];
async function keepAwake() { try { wake = await navigator.wakeLock?.request('screen'); } catch { /* not available */ } }

async function listen() { // from a tap
  keepAwake(); if (S.set.midi && await A.startMidi()) return true;
  try { await A.start(); return true; } catch (e) {
    console.warn(e); const no = e.name === 'NotAllowedError';
    dialog(h('h2', {}, no ? 'The microphone is off' : 'The microphone did not start'), h('p', {}, no ? 'The app needs to hear your piano. Tap Try again and choose Allow. If you are not asked, open iPhone Settings › Apps › Safari › Microphone and choose Ask or Allow, then reopen the app.' : 'Close other apps that use the microphone, such as a call or a recorder, then try again.'), btn('Try again', async () => { closeDlg(); if (await listen()) retry?.(); }), btn('Close', closeDlg, 'sec')); return false;
  }
}
let retry = null;

// ---------- Home and lists ----------
function home() {
  const r = Math.min(reached(), LEVELS.length - 1), L = LEVELS[r], stars = Object.values(S.lv).filter(v => v.star).length;
  show(h('div', { class: 'scroll' }, h('div', { class: 'col home' }, h('h1', {}, 'Sight Reader'),
    h('button', { class: 'mode', onclick: () => levels() }, h('b', {}, 'Normal'), h('div', {}, `Level ${r + 1}: ${L.n}`), h('div', { class: 'mut small' }, `${LEVELS.length} levels, ${stars} mastered`)),
    h('button', { class: 'mode', onclick: freeSetup }, h('b', {}, 'Freestyle'), h('div', {}, 'Play until your first wrong note'), h('div', { class: 'mut small' }, S.free.best ? `Best run: ${S.free.best} in a row` : 'It gets harder the longer you last')),
    h('div', { class: 'rows' }, h('button', { class: 'row', onclick: tunes }, h('div', { class: 'x' }, 'Pieces'), h('div', { class: 's' }, `${openTunes()} of ${TUNES.length} unlocked`)), h('button', { class: 'row', onclick: micTest }, h('div', { class: 'x' }, 'Check the microphone')), h('button', { class: 'row', onclick: settings }, h('div', { class: 'x' }, 'Settings'))))));
}
function levels() {
  const r = reached(), box = page(...UNITS.map((u, ui) => h('section', { class: 'unit' }, h('div', {}, h('h2', {}, u.t), h('span', { class: 'mut small' }, u.g)), h('div', { class: 'rows' }, LEVELS.filter(l => l.unit === ui).map(l => { const v = S.lv[l.id] || {}, lock = l.id > r;
    return h('button', { class: 'row' + (lock ? ' lock' : '') + (l.id === r ? ' here' : ''), onclick: () => level(l) }, h('div', { class: 'n' }, String(l.id + 1)), h('div', { class: 'x' }, l.n), h('div', { class: 's ' + (v.star ? 'star' : v.done ? 'done' : '') }, v.star ? '★ Mastered' : v.done ? '✓ Passed' : l.id === r ? 'Next' : lock ? 'Test in' : 'Skipped')); })))));
  show(bar('Levels', home), box); box.querySelector('.here')?.scrollIntoView({ block: 'center' });
}
function level(l) {
  const v = S.lv[l.id] || {}, lock = l.id > reached(), back = levels;
  show(bar(`Level ${l.id + 1}`, back), page(h('h2', {}, l.n), h('p', { class: 'mut' }, `${l.grade}, ${l.bars || 4} bars, ♩ = ${l.bpm}`),
    lock ? h('p', {}, 'You have not reached this level yet. Pass its mastery test and you start from here, with every earlier level open too.') : h('p', {}, l.i ? `New here: ${l.i.map(c => CONCEPTS[c].t).join(', ')}.` : 'Nothing new to learn here, just new music.'),
    l.i && !lock && btn(S.seen[l.id] ? 'Play the level' : 'Start', () => S.seen[l.id] ? play(l) : lesson(l, 0)), l.i && !lock && S.seen[l.id] && btn('Read the lesson again', () => lesson(l, 0), 'sec'),
    !l.i && !lock && btn('Play the level', () => play(l)), btn(lock ? 'Take the mastery test' : 'Mastery: play in time', () => timed(l), lock ? '' : 'sec'),
    lock && l.i && btn('Read the lesson', () => lesson(l, 0), 'sec'), v.best != null && h('p', { class: 'mut small' }, `Best mastery score: ${v.best}%. You need 90%.`)));
}
function lesson(l, i) {
  const id = l.i[i], c = CONCEPTS[id], cfg = practiceCfg(l, id), ex = h('div', { class: 'ex' });
  const next = () => i + 1 < l.i.length ? lesson(l, i + 1) : (S.seen[l.id] = 1, save(), level(l));
  show(bar(`Lesson ${i + 1} of ${l.i.length}`, () => level(l)), h('div', { class: 'scroll' }, h('div', { class: 'col lesson' }, h('div', { class: 'col', style: 'margin:0' }, h('h2', {}, c.t), h('p', { html: c.d })), h('div', { class: 'col', style: 'margin:0;width:100%' }, ex, btn('Practice it', () => play(l, { cfg, title: `Practice: ${c.t}`, back: () => lesson(l, i), next })), btn('Skip the practice', next, 'sec')))));
  new Sheet(ex, c.names ? scaleExample(id === 'clefch' ? { ...cfg, hand: 'L' } : cfg) : generate({ ...cfg, bars: Math.min(cfg.bars, 3) }, id.length * 31), { scale: .85, names: !!c.names });
}
const openTunes = () => { const r = reached(); let n = 0; UNITS.forEach((u, i) => { const last = LEVELS.filter(l => l.unit === i).at(-1).id; if (r > last) n++; }); return Math.min(n, TUNES.length); };
function tunes() {
  const o = openTunes(); show(bar('Pieces', home), page(h('p', { class: 'mut' }, 'Finish a unit to unlock its piece.'), h('div', { class: 'rows' }, TUNES.map((t, i) => h('button', { class: 'row' + (i >= o ? ' lock' : ''), disabled: i >= o, onclick: () => tune(t) }, h('div', { class: 'x' }, t.t, h('div', { class: 'small mut' }, t.by)), h('div', { class: 's' }, i >= o ? `Finish unit ${i + 1}` : 'Play'))))));
}
function tune(t) { play(null, { score: tuneScore(t), title: t.t, back: tunes, tune: t }); }

// ---------- Shared play screen ----------
function stage(title, back, extra) {
  const box = h('div', { class: 'score' }), msg = h('div', { class: 'msg', 'aria-live': 'polite' }), m = h('i'), foot = h('div', { class: 'foot' }, h('div', { class: 'meter', 'aria-hidden': 'true' }, m), msg);
  show(bar(title, back, ...(extra || [])), box, foot); let sheet = null, raf = 0; const ticks = [];
  const loop = () => { raf = requestAnimationFrame(loop); m.style.transform = `scaleX(${Math.min(1, Math.max(0, (Math.log10(A.level() + 1e-7) + 5) / 3.4))})`; ticks.forEach(f => f()); }; loop();
  let tw = 0, lastW = innerWidth; const rz = () => { clearTimeout(tw); tw = setTimeout(() => { if (sheet && innerWidth !== lastW) { lastW = innerWidth; sheet.lastLi = null; sheet.draw(); } }, 150); }; addEventListener('resize', rz);
  const off = () => { cancelAnimationFrame(raf); removeEventListener('resize', rz); A.setHandler(null); retry = null; }; cleanup = off;
  return { box, foot, ticks, say: (t, c = '') => { msg.textContent = t; msg.className = 'msg ' + c; }, draw: s => sheet = new Sheet(box, s, { scale: S.set.size }), get sheet() { return sheet; } };
}
async function play(l, o = {}) { // at your own pace
  const cfg = o.cfg || l, score = o.score || generate(cfg), again = () => play(l, o), back = o.back || (() => level(l));
  const st = stage(o.title || `Level ${l.id + 1}: ${l.n}`, back, [o.tune || o.cfg ? null : h('button', { class: 'ico', onclick: again }, 'New music')].filter(Boolean));
  const sh = st.draw(score), M = sh.M, col = S.set.colors; const at = i => { sh.point(i); sh.reveal(S.set.showAll ? 1e9 : i); }; at(0); st.say('Starting the microphone…');
  const J = new FreeJudge(M, e => {
    if (e.type === 'wrong') { sh.paint(e.i, { ok: e.good, bad: M[e.i].midis.filter(n => !e.good.includes(n)) }, S.set.hints); st.say(`I heard ${[...new Set(e.heard.map(heardName))].slice(0, 3).join(', ')}. Play the red note${M[e.i].midis.length > 1 ? 's and the rest of the chord again' : ''}.`, 'bad'); }
    else if (e.type === 'missing') { sh.paint(e.i, { ok: e.got, bad: e.missing }, S.set.hints); st.say('Part of the chord was missing. Play the whole chord again.', 'bad'); }
    else if (e.type === 'partial') { sh.paint(e.i, { ok: e.got }); st.say(''); }
    else if (e.type === 'unsure') st.say("I didn't catch that clearly. Play it again.");
    else { if (col) { sh.paint(e.i, { ok: M[e.i].midis }); st.say(''); } if (!e.done) at(e.i + 1); else { sh.reveal(1e9); finish(); } }
  }, { playThrough: !col });
  function finish() {
    A.setHandler(null); const pct = Math.round(100 * J.stats.clean / J.stats.total); if (l && !o.cfg && !o.tune) { S.lv[l.id] = { ...S.lv[l.id], done: true }; save(); }
    setTimeout(() => dialog(h('h2', {}, o.cfg ? 'Practice done' : o.tune ? o.tune.t : 'Level passed'), h('p', {}, `${J.stats.clean} of ${J.stats.total} right the first time (${pct}%).`),
      ...(o.cfg ? [btn('Continue', o.next), btn('Practice again', again, 'sec')] : o.tune ? [btn('Play again', again), btn('Back to pieces', tunes, 'sec')] : [l.id + 1 < LEVELS.length && btn('Next level', () => level(LEVELS[l.id + 1])), btn('Mastery: play in time', () => timed(l), 'sec'), btn('Play it again with new music', again, 'sec')]).filter(Boolean)), 500);
  }
  retry = () => { st.say('Play the highlighted note when you are ready.'); A.setHandler(e => J.hear(e)); }; st.ticks.push(() => J.tick(A.now() - .2)); if (await listen() && st.sheet === sh && app.contains(st.box)) retry?.();
}
// ---------- Mastery ----------
async function timed(l) {
  const score = generate(l), back = () => level(l), st = stage(`Mastery ${l.id + 1}: ${l.n}`, back), sh = st.draw(score), M = sh.M, spt = 60 / score.bpm / 48; sh.reveal(1e9);
  const beatsOf = ts => ts === '2/2' ? [96, 96] : METERS[ts], dots = h('div', { class: 'beats', 'aria-hidden': 'true' }); st.foot.append(dots); const setDots = n => dots.replaceChildren(...Array.from({ length: n }, () => h('i'))); setDots(beatsOf(score.ts).length);
  let T0 = null; const go = btn('Start', async () => { go.disabled = true; if (!await listen()) { go.disabled = false; return; } if (!app.contains(st.box)) return; go.remove(); begin(); }); st.foot.append(go); st.say(`♩ = ${score.bpm}. Look it over, then start.`);
  function begin() {
    const lead = beatsOf(score.ts), one = barLen(score.ts), cb = one < 110 ? 2 : 1, start = A.now() + .5; T0 = start + cb * one * spt; M.forEach(m => m.at = T0 + m.t * spt); st.say('Count-in…');
    const B = []; for (let c = 0; c < cb; c++) { let t = c * one; lead.forEach((b, i) => { B.push([start + t * spt, i, lead.length]); if (S.set.count) A.click(start + t * spt, i === 0); t += b; }); } let t = 0; for (const b of score.bars) { const q = beatsOf(b.ts); q.forEach((d, i) => { B.push([T0 + t * spt, i, q.length]); t += d; }); } const end = T0 + t * spt;
    const J = new TimedJudge(M, e => { if (S.set.colors && e.got.length) sh.paint(e.i, { ok: e.got }); }); A.setHandler(e => J.hear(e)); let bi = -1, seen = 0, scr = -1, said = false, over = false;
    st.ticks.push(() => { if (over) return; const n = A.now(); while (bi + 1 < B.length && B[bi + 1][0] <= n) { bi++; if (dots.children.length !== B[bi][2]) setDots(B[bi][2]); [...dots.children].forEach((d, i) => d.classList.toggle('on', i === B[bi][1])); } if (!said && n > T0 - .1) { said = true; st.say(''); }
      while (seen < M.length && n > M[seen].at + .5) { const x = J.M[seen]; if (S.set.colors && x.got.size < x.m.midis.length) sh.paint(seen, { ok: [...x.got], bad: x.m.midis.filter(k => !x.got.has(k)) }); seen++; }
      const k = M.findIndex(m => m.at > n + .5); if (k >= 0 && k !== scr) { scr = k; sh.scrollTo(k); } if (n > end + .6) { over = true; done(J); } });
  }
  function done(J) {
    A.setHandler(null); const r = J.result(), ok = r.pct >= 90, was = reached(), v = S.lv[l.id] || {}; S.lv[l.id] = { ...v, best: Math.max(v.best || 0, r.pct), star: v.star || ok, done: v.done || ok }; save(); J.M.forEach((x, i) => sh.paint(i, { ok: [...x.got], bad: x.m.midis.filter(k => !x.got.has(k)) }));
    dialog(h('h2', {}, ok ? 'Level mastered' : 'Not yet'), h('div', { class: 'stat' }, h('span', { class: 'big' }, `${r.pct}%`), h('span', { class: 'mut' }, 'need 90%')), h('p', {}, `${r.hit} of ${r.total} notes correct and on time${r.extra ? `, ${r.extra} extra` : ''}.` + (ok && l.id > was ? ' Every earlier level is now open.' : '')), ...(ok ? [l.id + 1 < LEVELS.length && btn('Next level', () => level(LEVELS[l.id + 1])), btn('Play again', () => timed(l), 'sec')] : [btn('Try again with new music', () => timed(l)), l.id <= was && btn('Play at my own pace', () => play(l), 'sec')]).filter(Boolean), btn('Look at the notes', closeDlg, 'sec'));
  }
}
// ---------- Freestyle ----------
function freeSetup() {
  const r = Math.min(reached(), LEVELS.length - 1); let start = r; const sel = h('select', { onchange: e => start = +e.target.value, 'aria-label': 'Starting level' }, LEVELS.slice(0, r + 1).map(l => h('option', { value: l.id, selected: l.id === r }, `Level ${l.id + 1}: ${l.n}`)));
  const sw = toggle('press');
  show(bar('Freestyle', home), page(h('p', {}, 'Random music at your level. Your first wrong note ends the run, and the music gets harder as you go.'), S.free.best && h('div', { class: 'stat' }, h('span', { class: 'big' }, String(S.free.best)), h('span', { class: 'mut' }, 'best run')), h('label', { class: 'col', style: 'gap:6px;margin:0;width:100%' }, 'Start from', sel),
    h('div', { class: 'rows' }, h('label', { class: 'row' }, h('div', { class: 'x' }, 'Time pressure', h('div', { class: 'small mut' }, 'A bar runs down for each note, faster as you go')), sw)), btn('Start', () => free(start))));
}
async function free(start) {
  const st = stage('Freestyle', freeSetup), count = h('span', { class: 'big', style: 'font-size:28px' }, '0'); st.foot.append(count); const tb = h('i'), tw = h('div', { class: 'timer', hidden: !S.set.press }, tb); app.insertBefore(tw, st.box);
  let n = 0, chunk = 0, J, sh, M, limit = 0, due = 0, over = false, soft = -1;
  const cfgFor = k => { const top = Math.min(LEVELS.length - 1, start + Math.floor(k * .75)), lo = Math.max(0, top - 3), c = LEVELS[k % 2 ? top : lo + Math.floor(Math.random() * (top - lo + 1))]; return { ...c, bars: c.mod || c.meters ? 4 : innerWidth > innerHeight ? 4 : 2 }; };
  const arm = () => { const m = J.cur; limit = Math.max(1.2, 7 * .975 ** n) + .5 * (m.midis.length - 1); due = A.now() + limit; };
  const load = () => { const c = cfgFor(chunk++); sh = st.draw(generate(c)); M = sh.M; sh.lastLi = null; J = new FreeJudge(M, ev); sh.point(0); sh.reveal(S.set.showAll ? 1e9 : 0); app.querySelector('.ttl').textContent = `Freestyle: ${c.n}`; };
  const end = (why, i, good = []) => { if (over) return; over = true; A.setHandler(null); sh.paint(i, { ok: good, bad: M[i].midis.filter(k => !good.includes(k)) }, true); st.say(why, 'bad'); const rec = n > (S.free.best || 0); if (rec) { S.free.best = n; save(); }
    setTimeout(() => { if (app.contains(st.box)) dialog(h('h2', {}, rec ? 'New best run' : 'Run over'), h('div', { class: 'stat' }, h('span', { class: 'big' }, String(n)), h('span', { class: 'mut' }, `in a row, best ${S.free.best || 0}`)), h('p', {}, why), btn('Go again', () => free(start)), why !== 'Out of time.' && btn('I played it right, keep going', () => { closeDlg(); over = false; sh.paint(i, null); J.got.clear(); J.pend = null; J.miss = false; arm(); due += 3; st.say('Sorry about that. Play the highlighted note.'); A.setHandler(x => J.hear(x)); }, 'sec'), btn('See the music', closeDlg, 'sec'), btn('Done', freeSetup, 'sec')); }, 900); };
  const ev = e => {
    if (e.type === 'wrong') end(`I heard ${[...new Set(e.heard.map(heardName))].slice(0, 3).join(', ')}. It was ${[...new Set(M[e.i].notes.map(q => q.name))].join(', ')}.`, e.i, e.good);
    else if (e.type === 'missing') { if (soft === n) end('Part of the chord was missing.', e.i, e.got); else { soft = n; due += 2.5; sh.paint(e.i, null); st.say("I didn't hear the whole chord. Play it again."); } }
    else if (e.type === 'unsure') { due += 1.5; st.say("I didn't catch that clearly. Play it again."); }
    else if (e.type === 'partial') { if (S.set.colors) sh.paint(e.i, { ok: e.got }); }
    else { n++; count.textContent = n; st.say(''); if (S.set.colors) sh.paint(e.i, { ok: M[e.i].midis }); if (e.done) { A.setHandler(null); const t = e; setTimeout(() => { if (!over && app.contains(st.box)) { load(); arm(); A.setHandler(x => J.hear(x)); } }, 350); due = A.now() + 99; } else { sh.point(e.i + 1); sh.reveal(S.set.showAll ? 1e9 : e.i + 1); arm(); } }
  };
  load(); st.say('Starting the microphone…');
  retry = () => { st.say('Play the highlighted note.'); arm(); due += 4; A.setHandler(e => J.hear(e)); st.ticks.push(() => { if (over) return; J.tick(A.now() - .2); if (S.set.press) { const f = (due - A.now()) / limit; tb.style.transform = `scaleX(${Math.max(0, Math.min(1, f))})`; tb.className = f < .25 ? 'low' : ''; if (f <= -.2 / limit && J.cur) end('Out of time.', J.i); } }); };
  if (await listen() && app.contains(st.box)) retry?.();
}
// ---------- Microphone check and settings ----------
async function micTest() {
  const keys = h('div', { class: 'keys' }, '–'), info = h('p', { class: 'mut small' }), m = h('i'); show(bar('Microphone check', home), page(h('p', {}, 'Stand the phone near the piano speakers or strings and play single notes, then a chord. The names you play should appear below.'), h('div', { class: 'rows' }, keys), h('div', { class: 'meter', style: 'width:100%' }, m), info, h('p', { class: 'mut small' }, 'On a digital piano, use its speakers, choose a plain piano sound and turn reverb off.')));
  let raf; const loop = () => { raf = requestAnimationFrame(loop); m.style.transform = `scaleX(${Math.min(1, Math.max(0, (Math.log10(A.level() + 1e-7) + 5) / 3.4))})`; }; loop(); cleanup = () => { cancelAnimationFrame(raf); A.setHandler(null); retry = null; };
  let held = new Set(), t0 = -9; retry = () => A.setHandler(e => { if (e.time - t0 > .8) { held = new Set(); t0 = e.time; } const a = []; for (let i = 21; i <= 108; i++) if (e.p[i] > .5) held.add(i); for (const i of [...held].sort((x, y) => x - y)) a.push(heardName(i) + (Math.floor(i / 12) - 1)); keys.replaceChildren(...(a.length ? a : ['?']).map(x => h('span', {}, x))); const q = A.info(); info.textContent = A.midiLive() && e.exact ? 'Input: MIDI cable' : `Input: microphone at ${Math.round(q.rate / 1000)} kHz, ${Math.round(q.ms)} ms to recognise a note`; });
  if (await listen()) retry?.();
}
const toggle = k => h('input', { type: 'checkbox', class: 'sw', role: 'switch', checked: S.set[k], onchange: e => { S.set[k] = e.target.checked; save(); } });
function settings() {
  const row = (k, t, d) => h('label', { class: 'row' }, h('div', { class: 'x' }, t, h('div', { class: 'small mut' }, d)), toggle(k));
  const sizes = [[.85, 'Small'], [1, 'Medium'], [1.2, 'Large']], seg = h('div', { class: 'seg', role: 'group', 'aria-label': 'Music size' }); const ds = () => seg.replaceChildren(...sizes.map(([v, t]) => h('button', { 'aria-pressed': String(S.set.size === v), onclick: () => { S.set.size = v; save(); ds(); } }, t))); ds();
  show(bar('Settings', home), page(h('div', { class: 'rows' }, row('colors', 'Green and red notes', 'Off lets you play straight through your mistakes'), row('showAll', 'Show all the notes', 'Off shows the next note after you play the last one. Mastery always shows everything'), row('hints', 'Name the red notes', 'Writes the letter beside a note you missed'), row('press', 'Freestyle time pressure', 'A countdown for every note'), row('count', 'Count-in clicks', 'One bar of clicks before a mastery test'), navigator.requestMIDIAccess && row('midi', 'Use a MIDI cable', 'Reads the keys directly instead of listening')),
    h('div', {}, h('p', { style: 'margin-bottom:8px' }, 'Music size'), seg),
    btn('Back up my progress', async () => { const c = exportCode(); try { await navigator.clipboard.writeText(c); dialog(h('h2', {}, 'Copied'), h('p', {}, 'Your backup code is on the clipboard. Paste it into a note to keep it.'), btn('Done', closeDlg)); } catch { dialog(h('h2', {}, 'Your backup code'), h('textarea', { rows: 5, readonly: true }, c), btn('Done', closeDlg)); } }, 'sec'),
    btn('Restore a backup', () => { const t = h('textarea', { rows: 5, 'aria-label': 'Backup code', placeholder: 'Paste your backup code' }), er = h('p', { class: 'msg bad' }); dialog(h('h2', {}, 'Restore a backup'), h('p', {}, 'This replaces the progress on this phone.'), t, er, btn('Restore', () => { try { importCode(t.value); settings(); } catch { er.textContent = 'That code is incomplete. Copy the whole code and paste it again.'; } }), btn('Cancel', closeDlg, 'sec')); }, 'sec'),
    btn('Erase my progress', () => dialog(h('h2', {}, 'Erase all progress?'), h('p', {}, 'Levels, mastery and your best run go back to zero. This cannot be undone.'), btn('Keep my progress', closeDlg), btn('Erase progress', () => { reset(); home(); }, 'danger')), 'danger')));
}
document.addEventListener('visibilitychange', () => { if (document.hidden) { A.stop(); } else if (retry) dialog(h('h2', {}, 'Paused'), h('p', {}, 'The microphone turned off while the app was in the background.'), btn('Go home', home)); });
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js');
await fontsReady(); home();
if (location.hostname === 'localhost') window.__t = { A, S, LEVELS, play, timed, free, level, lesson, generate, Sheet, tune, TUNES, moments };
