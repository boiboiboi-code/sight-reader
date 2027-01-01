// Microphone and MIDI input. Everything is reported on one clock: now() in seconds.
import { Listener } from './listener.js';
let ctx = null, stream = null, node = null, src = null, lis = null, handler = null, midiOn = false, base = null, fed = 0;
export const now = () => ctx && ctx.state === 'running' ? ctx.currentTime : performance.now() / 1000;
export const level = () => lis ? lis.level : 0;
export const setHandler = f => { handler = f; };
export const micLive = () => !!stream && stream.getAudioTracks().some(t => t.readyState === 'live') && ctx?.state === 'running';
export const midiLive = () => midiOn;
export const sampleRate = () => ctx?.sampleRate;
export const info = () => ({ ms: lis?.ms, rate: ctx?.sampleRate, state: ctx?.state });
/** Must be called from a tap. */
export async function start() {
  if (!ctx) { ctx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' }); }
  const resume = ctx.resume(); // keep it inside the tap
  if (!stream || !stream.getAudioTracks().some(t => t.readyState === 'live')) {
    if (!navigator.mediaDevices?.getUserMedia) throw Object.assign(new Error('no mic'), { name: 'NotSupportedError' });
    stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
    src?.disconnect(); src = null;
  }
  await resume.catch(() => {}); if (ctx.state !== 'running') await ctx.resume();
  if (!node) { await ctx.audioWorklet.addModule('js/worklet.js'); node = new AudioWorkletNode(ctx, 'tap', { numberOfOutputs: 1 }); const mute = ctx.createGain(); mute.gain.value = 0; node.connect(mute).connect(ctx.destination); node.port.onmessage = e => feed(e.data); }
  if (!src) { src = ctx.createMediaStreamSource(stream); src.connect(node); }
}
function feed({ f, d }) {
  if (!lis || (base != null && Math.abs(f - base - fed) > 2048)) { base = f; fed = 0; const b0 = f / ctx.sampleRate; lis = new Listener(ctx.sampleRate, e => handler?.({ time: e.time + b0, p: e.p })); }
  fed += d.length; lis.push(d);
}
export function stop() { stream?.getTracks().forEach(t => t.stop()); stream = null; src?.disconnect(); src = null; lis = null; base = null; ctx?.suspend(); }
export async function startMidi() {
  if (!navigator.requestMIDIAccess) return false;
  try {
    const a = await navigator.requestMIDIAccess(); const hook = () => { midiOn = false; for (const i of a.inputs.values()) { midiOn = true; i.onmidimessage = m => { const [s, n, v] = m.data; if ((s & 0xf0) === 0x90 && v) { const p = new Float32Array(128); p[n] = 1; handler?.({ time: now(), p, exact: true }); } }; } };
    hook(); a.onstatechange = hook; return midiOn;
  } catch { return false; }
}
export function click(at, strong) {
  if (!ctx) return; const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.value = strong ? 1760 : 1320; g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(.35, at + .002); g.gain.exponentialRampToValueAtTime(.001, at + .05); o.connect(g).connect(ctx.destination); o.start(at); o.stop(at + .06);
}
