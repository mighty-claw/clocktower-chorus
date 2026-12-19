import { createSim, press, release, step, DT, type Sim, type SimEvent } from './sim';

export type Phase = 'title' | 'play' | 'over' | 'clear';
/** The result screen ignores presses this long, so a held or frantic button does not skip it. */
export const OVER_LOCK = 1.2;

export class Credits {
  private held = false;
  balance: number;
  constructor(readonly enabled: boolean, saved = 0, private onChange: (balance: number) => void = () => {}) {
    this.balance = Number.isSafeInteger(saved) && saved > 0 ? saved : 0;
  }
  down(repeat = false) {
    if (repeat || this.held) return false;
    this.held = true;
    if (!this.enabled) return false;
    this.balance++;
    this.onChange(this.balance);
    return true;
  }
  up() { this.held = false; }
  get canStart() { return !this.enabled || this.balance > 0; }
  spend() {
    if (!this.canStart) return false;
    if (this.enabled) { this.balance--; this.onChange(this.balance); }
    return true;
  }
}

/** Title → shift → result (cleared or not) → fresh shift. No DOM; the app feeds it button edges and time. */
export class Flow {
  phase: Phase = 'title';
  helpOpen = false;
  sim: Sim;
  run = 0;
  /** Seconds since the result appeared. */
  resultFor = 0;
  private accumulator = 0;
  private button = false;

  constructor(readonly seed: number, readonly credits = new Credits(false), private reseed = true) {
    this.sim = createSim(seed);
  }

  /** Button pressed; `repeat` presses (key auto-repeat) are ignored. Returns sim events it caused. */
  down(repeat = false): SimEvent[] {
    if (repeat || this.button || this.helpOpen) return [];
    this.button = true;
    if (this.phase === 'play') return press(this.sim);
    if ((this.phase === 'over' || this.phase === 'clear') && this.resultFor < OVER_LOCK) return [];
    if (!this.credits.spend()) return [];
    this.start();
    return [];
  }

  up(): SimEvent[] {
    this.button = false;
    if (this.phase === 'play') release(this.sim);
    return [];
  }

  /** Toggles the in-shift help overlay. Opening it also releases a held governor brake. */
  toggleHelp() {
    if (this.phase !== 'play') return false;
    this.helpOpen = !this.helpOpen;
    if (this.helpOpen) {
      this.button = false;
      release(this.sim);
    }
    return this.helpOpen;
  }

  /** A fresh shift: new tempos, full strikes, no gears, midnight hand reset. */
  start() {
    this.run++;
    this.sim = createSim(this.reseed ? (this.seed + this.run * 7919) >>> 0 : this.seed);
    this.phase = 'play';
    this.helpOpen = false;
    this.accumulator = 0;
    this.resultFor = 0;
  }

  tick(seconds: number): SimEvent[] {
    const events: SimEvent[] = [];
    if (this.phase === 'title') return events;
    if (this.phase !== 'play') { this.resultFor += seconds; return events; }
    if (this.helpOpen) return events;
    this.accumulator = Math.min(this.accumulator + seconds, 0.25);
    while (this.accumulator >= DT && this.phase === 'play') {
      this.accumulator -= DT;
      step(this.sim, DT, events);
      if (this.sim.over) {
        this.phase = this.sim.cleared ? 'clear' : 'over';
        this.helpOpen = false;
        this.resultFor = 0;
      }
    }
    return events;
  }
}
