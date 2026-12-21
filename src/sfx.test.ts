import { describe, expect, it } from 'vitest';
import { FINALE_MOTIF, FINALE_SECONDS } from './finale';
import { finaleTones, gearLockTones, pulseTones, STOP_TAIL, strikeTones, toneSchedule, tonesEnd, voiceTones, type Tone } from './sfx';

const sane = (tones: Tone[]) => tones.every(t => t.dur > 0 && t.gain > 0 && t.gain <= 0.25 && Number.isFinite(t.freq) && t.freq > 0 && (t.delay ?? 0) >= 0);
const pitched = (tones: Tone[]) => tones.filter(t => t.layer === 'catch');

describe('layered pulse', () => {
  it('always has a ratchet click and spring thump; each caught clock adds a rising catch note', () => {
    const miss = pulseTones(0, 0), hit = pulseTones(3, 0);
    expect(miss.map(t => t.layer)).toEqual(expect.arrayContaining(['click', 'thump']));
    expect(pitched(miss)).toHaveLength(0);
    const notes = pitched(hit);
    expect(notes).toHaveLength(3);
    for (let i = 1; i < notes.length; i++) expect(notes[i]!.freq).toBeGreaterThan(notes[i - 1]!.freq);
    expect(sane(miss) && sane(hit)).toBe(true);
  });

  it('a restart adds a wind-up layer', () => {
    expect(pulseTones(0, 1).some(t => t.layer === 'windup')).toBe(true);
    expect(pulseTones(1, 0).some(t => t.layer === 'windup')).toBe(false);
  });
});

describe('gear lock', () => {
  it('layers a metal clank, a latch and a three-note chime chord keyed to the link', () => {
    const tones = gearLockTones(0);
    expect(tones.some(t => t.layer === 'clank' && t.type === 'noise')).toBe(true);
    expect(tones.some(t => t.layer === 'latch')).toBe(true);
    const chord = tones.filter(t => t.layer === 'chime');
    expect(chord.length).toBeGreaterThanOrEqual(3);
    expect(gearLockTones(1).filter(t => t.layer === 'chime')[0]!.freq).not.toBe(chord[0]!.freq);
    expect(sane(tones)).toBe(true);
  });
});

describe('strike', () => {
  it('tolls an inharmonic bell once per strike over a low thud', () => {
    const one = strikeTones(1), three = strikeTones(3);
    const bells = (ts: Tone[]) => ts.filter(t => t.layer === 'bell');
    expect(bells(three).length).toBe(bells(one).length * 3);
    expect(one.some(t => t.layer === 'thud')).toBe(true);
    const ratios = bells(one).map(t => t.freq / bells(one)[0]!.freq);
    expect(ratios.some(r => Math.abs(r - Math.round(r)) > 0.15)).toBe(true);
    expect(sane(one) && sane(three)).toBe(true);
  });
});

describe('finale voices', () => {
  it('celesta, chime and bassoon each synthesize distinct, sane timbres', () => {
    const c = voiceTones({ voice: 'celesta', at: 0, midi: 84, dur: 0.3 });
    const h = voiceTones({ voice: 'chime', at: 0, midi: 79, dur: 1 });
    const b = voiceTones({ voice: 'bassoon', at: 0, midi: 43, dur: 0.4 });
    expect(sane(c) && sane(h) && sane(b)).toBe(true);
    expect(b.some(t => t.type === 'sawtooth' && t.filter !== undefined)).toBe(true);
    expect(c[0]!.freq).toBeCloseTo(1046.5, 0);
    expect(h.length).toBeGreaterThanOrEqual(3);
  });
});

describe('finale audio length', () => {
  // Headroom for the audio device's output latency, so the last voice is silent before the visuals hand over.
  const OUTPUT_LATENCY_GUARD = 0.05;

  it('no scheduled finale voice, including envelope and source-stop tail, outlasts the finale', () => {
    const tones = finaleTones();
    expect(tones.length).toBeGreaterThanOrEqual(FINALE_MOTIF.length * 2);
    for (const tone of tones) {
      const s = toneSchedule(tone);
      expect(Math.max(s.stop, s.decayEnd) + OUTPUT_LATENCY_GUARD).toBeLessThanOrEqual(FINALE_SECONDS);
    }
    // The music still fills the finale rather than passing by stopping early.
    expect(tonesEnd(tones)).toBeGreaterThan(FINALE_SECONDS - 0.5);
  });

  it('the schedule includes the stop tail and any minimum voice length, not just the note lengths', () => {
    const short = voiceTones({ voice: 'celesta', at: 1, midi: 84, dur: 0.1 });
    expect(tonesEnd(short)).toBeCloseTo(1 + 0.35 + STOP_TAIL, 6);
    expect(toneSchedule({ layer: 'x', freq: 100, dur: 0.001, type: 'sine', gain: 0.1, attack: 0.04 }).decayEnd).toBeCloseTo(0.05, 6);
  });
});
