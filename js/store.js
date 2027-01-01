// Progress and settings, kept only on this phone.
const KEY = 'sight-reader-v1';
const DEF = { set: { colors: true, showAll: false, hints: true, size: 1, count: true, midi: false, press: true }, lv: {}, free: {}, seen: {} };
let d; try { d = JSON.parse(localStorage.getItem(KEY)) || {}; } catch { d = {}; }
export const S = { set: { ...DEF.set, ...d.set }, lv: d.lv || {}, free: d.free || {}, seen: d.seen || {} };
export function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { /* private mode */ } }
/** First level not yet passed. Everything up to it is open. */
export const reached = () => Math.max(-1, ...Object.entries(S.lv).filter(([, v]) => v.done || v.star).map(([k]) => +k)) + 1;
export const exportCode = () => btoa(JSON.stringify(S));
export function importCode(c) { const o = JSON.parse(atob(c.trim())); if (!o || typeof o.lv !== 'object' || typeof o.set !== 'object') throw new Error('bad'); Object.assign(S, { set: { ...DEF.set, ...o.set }, lv: o.lv, free: o.free || {}, seen: o.seen || {} }); save(); }
export function reset() { S.lv = {}; S.free = {}; S.seen = {}; save(); }
