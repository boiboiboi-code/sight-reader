class Tap extends AudioWorkletProcessor {
  constructor() { super(); this.b = new Float32Array(1024); this.n = 0; this.f = 0; }
  process(inp) {
    const c = inp[0]; if (!c || !c[0]) return true; if (!this.n) this.f = currentFrame; const a = c[0], k = c.length;
    for (let i = 0; i < a.length; i++) { let v = a[i]; for (let j = 1; j < k; j++) v += c[j][i]; this.b[this.n++] = v / k; }
    if (this.n >= 1024) { const o = this.b; this.port.postMessage({ f: this.f, d: o }, [o.buffer]); this.b = new Float32Array(1024); this.n = 0; }
    return true;
  }
}
registerProcessor('tap', Tap);
