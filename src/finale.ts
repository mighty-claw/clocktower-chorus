/** The win finale: an original celesta subject, a bassoon answer, chimes, gear fireworks, a stamp and a tally. */
export type Voice = 'celesta' | 'chime' | 'bassoon';
export interface Note { voice: Voice; at: number; midi: number; dur: number }

export const FINALE_SECONDS = 6.5;
const E = 0.18; // eighth note (≈167 bpm)

/** Subject as (semitones from tonic, eighths). Original; bright leaps that turn back home. */
const SUBJECT: ReadonlyArray<readonly [number, number]> = [[0, 1], [7, 1], [4, 1], [9, 1], [7, 2], [11, 1], [12, 3]];
export const SUBJECT_NOTES = SUBJECT.length;

function line(voice: Voice, tonic: number, start: number): Note[] {
  let t = start;
  return SUBJECT.map(([step, len]) => {
    const n = { voice, at: +t.toFixed(3), midi: tonic + step, dur: len * E * 0.95 };
    t += len * E;
    return n;
  });
}

const SUBJECT_LEN = SUBJECT.reduce((s, [, l]) => s + l, 0) * E;
const START = 0.25;
const FINAL_AT = +(START + SUBJECT_LEN * 2 + 0.3).toFixed(3);

export const FINALE_MOTIF: readonly Note[] = [
  // Celesta states the subject in C, then the bassoon answers it two octaves down at the dominant while the celesta sparkles above.
  ...line('celesta', 84, START),
  ...line('bassoon', 43, START + SUBJECT_LEN),
  ...[76, 79, 84, 88, 91, 88, 84, 79].map((midi, i) => ({ voice: 'celesta' as const, at: +(START + SUBJECT_LEN + i * E * 1.5).toFixed(3), midi, dur: E })),
  // Chimes ring out the bar lines.
  ...[0, 1, 2, 3].map(i => ({ voice: 'chime' as const, at: +(START + i * SUBJECT_LEN / 2).toFixed(3), midi: i % 2 ? 79 : 84, dur: 1.2 })),
  // Everyone lands together on a bright C major chord, ending early enough that the synth's stop tail and
  // output latency still fall inside the finale (see sfx.test.ts).
  ...[[36, 'bassoon'], [48, 'bassoon'], [72, 'celesta'], [76, 'celesta'], [79, 'celesta'], [84, 'chime'], [88, 'chime']].map(
    ([midi, voice]) => ({ voice: voice as Voice, at: FINAL_AT, midi: midi as number, dur: FINALE_SECONDS - FINAL_AT - 0.12 })),
];

export interface Firework {
  kind: 'rocket' | 'spark' | 'trail';
  /** Which shell it belongs to. */
  shell: number;
  /** Centre in 0..1 of the tower world; r and glow (blur) are in world px. */
  x: number; y: number; r: number; rot: number; alpha: number; color: string; glow: number;
}
export interface FinaleFrame { tally: number; stamp: { scale: number; alpha: number } | null; fireworks: Firework[] }

const STAMP_AT = 0.9, STAMP_SLAM = 0.25, TALLY_FROM = 0.4, TALLY_TO = 2.8;
// Firework geometry is worked in world px of the 1050x1680 portrait tower, then normalised.
const W = 1050, H = 1680;
const BASE_Y = 1640, RISE = 0.7, BURST = 1.3, SPARKS = 10, BURST_R = 105, DROOP = 35;
const ROCKET_R = 16, SPARK_R = 28, ROCKET_TRAIL = 8, SPARK_TRAIL = 3;
/**
 * Burst centres: the open sky either side of the top clock and the floor below the result card, so no burst
 * covers a clock face, the card or the HUD. Rockets climb the tower's outer edges and curve in late.
 */
const SHELLS: ReadonlyArray<readonly [number, number]> = [
  [250, 290], [800, 280], [255, 1440], [150, 250], [900, 290], [420, 1420], [790, 265], [130, 1400], [265, 270],
];
const COLORS = ['#ffd47a', '#4fa8ff', '#ff9a3c', '#7cf0a0', '#fff3d6'];

function rocketAt(sx: number, sy: number, k: number) {
  const lx = sx < W / 2 ? 35 : W - 35;
  return { x: lx + (sx - lx) * k ** 4, y: BASE_Y + (sy - BASE_Y) * (1 - (1 - k) ** 2) };
}

function sparkAt(sx: number, sy: number, a: number, k: number) {
  const d = BURST_R * (1 - (1 - k) ** 2);
  // Sparks bloom to full size just after the burst opens (so it never starts as one blob), then shrink.
  return { x: sx + Math.cos(a) * d, y: sy + Math.sin(a) * d + DROOP * k * k, r: SPARK_R * (1 - 0.5 * k) * Math.min(1, 0.3 + 4.2 * k) };
}

/** Pure finale state at t seconds after the win; coordinates are 0..1 of the tower world. */
export function finaleFrame(t: number, gears: number): FinaleFrame {
  const tallyK = Math.max(0, Math.min(1, (t - TALLY_FROM) / (TALLY_TO - TALLY_FROM)));
  const tally = Math.floor(gears * (1 - (1 - tallyK) ** 2) + 1e-9);
  let stamp: FinaleFrame['stamp'] = null;
  if (t >= STAMP_AT) {
    const k = Math.min(1, (t - STAMP_AT) / STAMP_SLAM);
    // Drops from 2.4× with a little bounce, then rests exactly at 1.
    const scale = k >= 1 ? 1 : 1 + 1.4 * (1 - k) ** 2 - 0.12 * Math.sin(k * Math.PI);
    stamp = { scale, alpha: Math.min(1, k * 3) };
  }
  const fireworks: Firework[] = [];
  if (t < FINALE_SECONDS) {
    SHELLS.forEach(([sx, sy], shell) => {
      const age = t - (0.2 + shell * 0.5);
      if (age < 0) return;
      const color = COLORS[shell % COLORS.length]!;
      const push = (kind: Firework['kind'], x: number, y: number, r: number, rot: number, alpha: number, glow: number) =>
        fireworks.push({ kind, shell, x: x / W, y: y / H, r, rot, alpha: Math.max(0, Math.min(1, alpha)), color, glow });
      if (age < RISE) {
        const k = age / RISE;
        for (let j = ROCKET_TRAIL; j >= 1; j--) {
          const tk = k - j * 0.018;
          if (tk < 0) continue;
          const p = rocketAt(sx, sy, tk);
          const fade = 1 - j / (ROCKET_TRAIL + 1);
          push('trail', p.x, p.y, ROCKET_R * 0.6 * fade, 0, 0.8 * fade, 8);
        }
        const p = rocketAt(sx, sy, k);
        push('rocket', p.x, p.y, ROCKET_R, age * 8, 1, 24);
      } else if (age < RISE + BURST) {
        const k = (age - RISE) / BURST;
        for (let s = 0; s < SPARKS; s++) {
          const a = (s / SPARKS) * Math.PI * 2 + shell;
          for (let j = SPARK_TRAIL; j >= 1; j--) {
            const tk = k - j * 0.08;
            if (tk < 0) continue;
            const p = sparkAt(sx, sy, a, tk);
            push('trail', p.x, p.y, p.r * (0.5 - j * 0.1), 0, (1 - k) * (0.85 - j * 0.2), 10);
          }
          const p = sparkAt(sx, sy, a, k);
          push('spark', p.x, p.y, p.r, age * 5 + s, 1 - k * k, 40 * (1 - k) + 10);
        }
      }
    });
  }
  return { tally, stamp, fireworks };
}
