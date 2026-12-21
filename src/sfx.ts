import { FINALE_MOTIF, type Note } from './finale';

/** One synthesized partial. `noise` plays a filtered noise burst at `freq` (band centre). */
export interface Tone {
  layer: string;
  freq: number;
  /** Pitch glide target (exponential). */
  to?: number;
  dur: number;
  type: OscillatorType | 'noise';
  gain: number;
  delay?: number;
  attack?: number;
  /** Low-pass cutoff in Hz. */
  filter?: number;
}

/** Default attack, and how long a source keeps running after its envelope has decayed. */
export const ATTACK = 0.004;
export const STOP_TAIL = 0.03;

/** The exact schedule Sound.play uses for a tone, relative to when it is played: envelope peak, decay end and source stop. */
export function toneSchedule(tone: Tone) {
  const start = tone.delay ?? 0;
  const attack = tone.attack ?? ATTACK;
  return { start, peak: start + attack, decayEnd: start + Math.max(tone.dur, attack + 0.01), stop: start + tone.dur + STOP_TAIL };
}

/** When the last of these tones stops sounding (source stop or envelope end, whichever is later). */
export const tonesEnd = (tones: readonly Tone[]) => Math.max(0, ...tones.map(t => { const s = toneSchedule(t); return Math.max(s.stop, s.decayEnd); }));

export const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

/** Ratchet click + spring thump, plus a rising catch note for each caught clock and a wind-up for restarts. */
export function pulseTones(caught: number, restarted: number): Tone[] {
  const tones: Tone[] = [
    { layer: 'click', freq: 3200, dur: 0.035, type: 'noise', gain: 0.12 },
    { layer: 'click', freq: 1800, to: 900, dur: 0.04, type: 'square', gain: 0.04 },
    { layer: 'thump', freq: 150, to: 70, dur: 0.18, type: 'sine', gain: 0.22 },
  ];
  for (let i = 0; i < caught; i++) {
    tones.push({ layer: 'catch', freq: hz(76 + [0, 4, 7, 12, 16][i % 5]!), dur: 0.14, type: 'triangle', gain: 0.06, delay: 0.025 + i * 0.022 });
  }
  if (restarted > 0) tones.push({ layer: 'windup', freq: 220, to: 440, dur: 0.22, type: 'triangle', gain: 0.1, delay: 0.02 });
  return tones;
}

/** A gear meshing home: metal clank, a latch click, then a chime chord keyed to the link. */
export function gearLockTones(link: number): Tone[] {
  const root = hz([72, 74, 76, 77, 79][link % 5]!);
  return [
    { layer: 'clank', freq: 1400, dur: 0.09, type: 'noise', gain: 0.14 },
    { layer: 'clank', freq: 95, to: 60, dur: 0.14, type: 'square', gain: 0.07, filter: 600 },
    { layer: 'latch', freq: 2600, to: 2000, dur: 0.03, type: 'square', gain: 0.04, delay: 0.07 },
    ...[1, 1.26, 1.5, 2].map((r, i) => ({ layer: 'chime', freq: root * r, dur: 0.8, type: 'sine' as const, gain: 0.06, delay: 0.09 + i * 0.035 })),
  ];
}

const BELL = [1, 2.76, 5.4] as const;

/** A tower bell: inharmonic partials tolled once per strike so far, over a low thud. */
export function strikeTones(strikes: number): Tone[] {
  const tones: Tone[] = [{ layer: 'thud', freq: 90, to: 45, dur: 0.3, type: 'sine', gain: 0.2 }];
  for (let s = 0; s < strikes; s++) {
    BELL.forEach((r, i) => tones.push({ layer: 'bell', freq: 196 * r, dur: 1.1 / (1 + i * 0.6), type: 'sine', gain: 0.09 / (1 + i), delay: 0.05 + s * 0.38 }));
  }
  return tones;
}

/** Finale voices: celesta (sine + bright 4th partial), chime (inharmonic bell), bassoon (filtered, breathy saw). */
export function voiceTones(n: Note): Tone[] {
  const f = hz(n.midi), delay = n.at;
  if (n.voice === 'celesta') {
    return [
      { layer: 'celesta', freq: f, dur: Math.max(n.dur, 0.35), type: 'sine', gain: 0.07, delay },
      { layer: 'celesta', freq: f * 4, dur: 0.12, type: 'sine', gain: 0.02, delay },
    ];
  }
  if (n.voice === 'chime') return BELL.map((r, i) => ({ layer: 'chime', freq: f * r, dur: n.dur / (1 + i * 0.5), type: 'sine' as const, gain: 0.045 / (1 + i), delay }));
  return [
    { layer: 'bassoon', freq: f, dur: n.dur, type: 'sawtooth', gain: 0.09, delay, attack: 0.04, filter: f * 5 },
    { layer: 'bassoon', freq: f * 2, dur: n.dur, type: 'square', gain: 0.02, delay, attack: 0.04, filter: f * 4 },
  ];
}

/** Every tone the finale schedules, exactly as Sound.finale plays them. */
export const finaleTones = (): Tone[] => FINALE_MOTIF.flatMap(voiceTones);
