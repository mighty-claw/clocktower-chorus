import { finaleTones, gearLockTones, pulseTones, strikeTones, toneSchedule, type Tone } from './sfx';

/** Synthesized sound: layered event effects plus the finale music. No audio assets. */
export class Sound {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private finaleBus: GainNode | null = null;
  private mute = false;
  private hidden = false;
  get unlocked() { return this.ctx?.state === 'running'; }
  get muted() { return this.mute; }
  set muted(value: boolean) {
    this.mute = value;
    // Muting also silences anything already scheduled, such as the finale.
    if (this.master && this.ctx) this.master.gain.setValueAtTime(value ? 0 : 1, this.ctx.currentTime);
  }

  unlock() {
    if (!this.ctx) {
      try { this.ctx = new AudioContext(); } catch { return; }
      this.master = this.ctx.createGain();
      this.master.gain.value = this.mute ? 0 : 1;
      this.master.connect(this.ctx.destination);
      const len = Math.round(this.ctx.sampleRate * 0.2);
      this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = this.noise.getChannelData(0);
      let s = 9;
      for (let i = 0; i < len; i++) data[i] = ((s = (s * 1103515245 + 12345) >>> 0) / 2147483648) - 1;
    }
    if (this.ctx.state === 'suspended' && !this.hidden) void this.ctx.resume();
  }

  /** Suspends the audio clock while the page is hidden (frames stop too) and resumes it on return. */
  setHidden(hidden: boolean) {
    this.hidden = hidden;
    if (!this.ctx) return;
    if (hidden && this.ctx.state === 'running') void this.ctx.suspend();
    else if (!hidden && this.ctx.state === 'suspended') void this.ctx.resume();
  }

  private ready() {
    const ctx = this.ctx;
    return ctx && this.master && !this.mute && ctx.state === 'running' ? ctx : null;
  }

  private play(tones: Tone[], out: AudioNode | null = this.master) {
    const ctx = this.ready();
    if (!ctx || !out) return;
    const now = ctx.currentTime;
    for (const tone of tones) {
      const at = toneSchedule(tone);
      const t = now + at.start;
      const amp = ctx.createGain();
      let src: AudioScheduledSourceNode, head: AudioNode;
      if (tone.type === 'noise') {
        const n = ctx.createBufferSource();
        n.buffer = this.noise;
        const band = ctx.createBiquadFilter();
        band.type = 'bandpass'; band.frequency.value = tone.freq; band.Q.value = 1.2;
        n.connect(band);
        src = n; head = band;
      } else {
        const osc = ctx.createOscillator();
        osc.type = tone.type;
        osc.frequency.setValueAtTime(tone.freq, t);
        if (tone.to) osc.frequency.exponentialRampToValueAtTime(tone.to, t + tone.dur);
        src = osc; head = osc;
      }
      if (tone.filter) {
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass'; lp.frequency.value = tone.filter;
        head.connect(lp); head = lp;
      }
      amp.gain.setValueAtTime(0.0001, t);
      amp.gain.exponentialRampToValueAtTime(tone.gain, now + at.peak);
      amp.gain.exponentialRampToValueAtTime(0.0001, now + at.decayEnd);
      head.connect(amp).connect(out);
      src.onended = () => { src.disconnect(); amp.disconnect(); };
      src.start(t); src.stop(now + at.stop);
    }
  }

  private tone(freq: number, to: number, dur: number, type: OscillatorType, gain: number, delay = 0) {
    this.play([{ layer: 'fx', freq, to, dur, type, gain, delay }]);
  }

  /** Ratchet click and spring thump, a rising catch note per caught clock, a wind-up for restarts. */
  pulse(caught: number, restarted: number) { this.play(pulseTones(caught, restarted)); }
  /** Clank, latch and chime chord as a link locks a gear. */
  gearLock(link: number) { this.play(gearLockTones(link)); }
  /** A tower bell tolled once per strike so far. */
  strike(strikes: number) { this.play(strikeTones(strikes)); }
  release() { this.tone(440, 233, 0.35, 'sawtooth', 0.06); }
  stop() { this.tone(110, 55, 0.45, 'square', 0.08); }
  over() { this.tone(392, 147, 0.9, 'sawtooth', 0.08); }
  credit() { this.tone(988, 1319, 0.12, 'square', 0.08); }
  /** One tick of the finale's counting tally; climbs with the count. */
  tally(n: number) { this.tone(1200 + n * 40, 1200 + n * 40, 0.05, 'triangle', 0.04); }

  /** Starts the finale music on its own bus; call the returned function to cut it short when skipped. */
  finale(): () => void {
    this.stopFinale();
    const ctx = this.ready();
    if (!ctx || !this.master) return () => {};
    const bus = ctx.createGain();
    bus.connect(this.master);
    this.finaleBus = bus;
    this.play(finaleTones(), bus);
    return () => this.stopFinale(bus);
  }

  private stopFinale(bus = this.finaleBus) {
    if (!bus || !this.ctx) return;
    const t = this.ctx.currentTime;
    bus.gain.setValueAtTime(bus.gain.value, t);
    bus.gain.linearRampToValueAtTime(0, t + 0.08);
    setTimeout(() => bus.disconnect(), 150);
    if (this.finaleBus === bus) this.finaleBus = null;
  }
}
