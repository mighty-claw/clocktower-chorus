import { finaleFrame } from './finale';
import type { SimEvent } from './sim';

/** What the finale needs from the audio: start the music (returning a cut-off) and tick the tally. */
export interface FinaleOutput { start(): () => void; tally(n: number): void }
/** The slice of Flow the finale follows each frame. */
export interface FinaleState { finaleActive: boolean; finaleFor: number; sim: { gears: number } }

/**
 * Owns the finale's audio lifecycle so the DOM glue stays thin: a win starts the music, each frame ticks
 * the counting tally, and the music is cut exactly once when the finale is skipped, ends, or a loss or a
 * new shift arrives while it still sounds.
 */
export class FinaleLifecycle {
  private stop: (() => void) | null = null;
  private tallied = 0;
  constructor(private out: FinaleOutput) {}

  get playing() { return this.stop !== null; }

  event(e: SimEvent) {
    if (e.type === 'clear') {
      this.cut();
      this.stop = this.out.start();
      this.tallied = 0;
    } else if (e.type === 'over') this.cut();
  }

  /** Call once per frame after the flow has ticked (and after any press). */
  follow(state: FinaleState) {
    if (!state.finaleActive) { this.cut(); return; }
    if (!this.stop) return;
    const { tally } = finaleFrame(state.finaleFor, state.sim.gears);
    if (tally > this.tallied) this.out.tally(tally);
    this.tallied = Math.max(this.tallied, tally);
  }

  private cut() {
    const stop = this.stop;
    this.stop = null;
    stop?.();
  }
}
