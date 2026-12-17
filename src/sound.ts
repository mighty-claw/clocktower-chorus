/** Minimal synthesized placeholders (the full sound pass and finale music are milestone 2). */
export class Sound {
  private ctx: AudioContext | null = null;
  muted = false;
  get unlocked() { return this.ctx?.state === 'running'; }

  unlock() {
    if (!this.ctx) {
      try { this.ctx = new AudioContext(); } catch { return; }
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
  }

  private tone(freq: number, to: number, seconds: number, type: OscillatorType, gain = 0.18, delay = 0) {
    const ctx = this.ctx;
    if (!ctx || this.muted || ctx.state !== 'running') return;
    const t = ctx.currentTime + delay;
    const osc = ctx.createOscillator(), amp = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    osc.frequency.exponentialRampToValueAtTime(to, t + seconds);
    amp.gain.setValueAtTime(gain, t);
    amp.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
    osc.connect(amp).connect(ctx.destination);
    osc.onended = () => { osc.disconnect(); amp.disconnect(); };
    osc.start(t); osc.stop(t + seconds + 0.02);
  }

  /** Ratchet click plus a low spring thump; brighter when more clocks catch it. */
  pulse(caught: number) {
    this.tone(1800, 900, 0.04, 'square', 0.05);
    this.tone(150, 80, 0.16, 'sine', 0.22);
    if (caught > 0) this.tone(660 + caught * 60, 660 + caught * 60, 0.1, 'triangle', 0.05, 0.03);
  }
  restart() { this.tone(220, 440, 0.2, 'triangle', 0.1); }
  /** A small major chord in a chime timbre. */
  chord(link: number) {
    const root = [523.25, 587.33, 659.25, 698.46, 783.99][link % 5]!;
    for (const [i, r] of [1, 1.26, 1.5].entries()) this.tone(root * r, root * r, 0.7, 'sine', 0.07, i * 0.04);
  }
  release() { this.tone(440, 233, 0.35, 'sawtooth', 0.07); }
  stop() { this.tone(110, 55, 0.5, 'square', 0.1); }
  over() { this.tone(392, 147, 0.9, 'sawtooth', 0.08); }
  clear() { [523, 659, 784, 1047].forEach((f, i) => this.tone(f, f, 0.4, 'triangle', 0.09, i * 0.12)); }
  credit() { this.tone(988, 1319, 0.12, 'square', 0.08); }
}
