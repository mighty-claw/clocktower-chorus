import { describe, expect, it } from 'vitest';
import { FINALE_MOTIF, FINALE_SECONDS, finaleFrame, SUBJECT_NOTES } from './finale';
import { FACE_R, RESULT_PANEL, WORLD_H, WORLD_W } from './render';
import { createSim } from './sim';

describe('finale motif', () => {
  it('uses celesta, chime and bassoon, all inside the finale', () => {
    expect(new Set(FINALE_MOTIF.map(n => n.voice))).toEqual(new Set(['celesta', 'chime', 'bassoon']));
    for (const n of FINALE_MOTIF) {
      expect(n.at).toBeGreaterThanOrEqual(0);
      expect(n.at + n.dur).toBeLessThanOrEqual(FINALE_SECONDS);
    }
  });

  it('keeps each voice in its register', () => {
    const by = (v: string) => FINALE_MOTIF.filter(n => n.voice === v).map(n => n.midi);
    expect(Math.min(...by('celesta'))).toBeGreaterThanOrEqual(72);
    expect(Math.max(...by('bassoon'))).toBeLessThan(60);
  });

  it('the bassoon answers the celesta subject in imitation, fugue-style', () => {
    const intervals = (ms: number[]) => ms.slice(1).map((m, i) => m - ms[i]!);
    const subject = FINALE_MOTIF.filter(n => n.voice === 'celesta').slice(0, SUBJECT_NOTES).map(n => n.midi);
    const answer = FINALE_MOTIF.filter(n => n.voice === 'bassoon').slice(0, SUBJECT_NOTES).map(n => n.midi);
    expect(intervals(answer)).toEqual(intervals(subject));
  });

  it('ends jubilantly on a major tonic chord', () => {
    const lastAt = Math.max(...FINALE_MOTIF.map(n => n.at));
    const pcs = new Set(FINALE_MOTIF.filter(n => n.at === lastAt).map(n => n.midi % 12));
    expect(pcs.has(0)).toBe(true);
    expect([...pcs].every(pc => [0, 4, 7].includes(pc))).toBe(true);
    expect(pcs.size).toBeGreaterThanOrEqual(2);
  });
});

describe('finale frame', () => {
  it('counts the gear tally up monotonically to the final total', () => {
    let last = 0;
    for (let t = 0; t <= FINALE_SECONDS; t += 0.05) {
      const { tally } = finaleFrame(t, 12);
      expect(tally).toBeGreaterThanOrEqual(last);
      expect(Number.isInteger(tally)).toBe(true);
      last = tally;
    }
    expect(finaleFrame(0, 12).tally).toBe(0);
    expect(last).toBe(12);
  });

  it('slams the RIGHT ON TIME! stamp down to rest size', () => {
    expect(finaleFrame(0, 12).stamp).toBeNull();
    const landed = finaleFrame(FINALE_SECONDS, 12).stamp!;
    expect(landed.scale).toBe(1);
    const scales = Array.from({ length: 60 }, (_, i) => finaleFrame(i * 0.05, 12).stamp?.scale).filter(s => s !== undefined);
    expect(Math.max(...scales)).toBeGreaterThan(1.5);
  });

  it('launches glowing gear rockets with trails from the tower base that rise, burst and are gone at the end', () => {
    const at = (t: number) => finaleFrame(t, 12).fireworks;
    const first = at(0.21).filter(f => f.kind === 'rocket');
    expect(first.length).toBeGreaterThan(0);
    for (const f of first) expect(f.y * WORLD_H).toBeGreaterThan(WORLD_H * 0.9);
    const early = at(0.7);
    expect(early.some(f => f.kind === 'rocket')).toBe(true);
    expect(early.some(f => f.kind === 'trail')).toBe(true);
    for (const f of early) {
      expect(f.alpha).toBeGreaterThanOrEqual(0);
      expect(f.alpha).toBeLessThanOrEqual(1);
    }
    const mid = at(2.5);
    expect(mid.some(f => f.kind === 'spark')).toBe(true);
    expect(mid.length).toBeGreaterThan(early.length);
    expect(at(FINALE_SECONDS)).toEqual([]);
  });

  const frames = Array.from({ length: Math.ceil(FINALE_SECONDS * 60) }, (_, i) => finaleFrame(i / 60, 12).fireworks);
  const all = frames.flat();

  it('reads big at 1050x1680: large glowing gears, wide bursts and spark trails', () => {
    const sparks = all.filter(f => f.kind === 'spark');
    expect(Math.max(...sparks.map(f => f.r))).toBeGreaterThanOrEqual(24);
    expect(Math.max(...all.filter(f => f.kind === 'rocket').map(f => f.r))).toBeGreaterThanOrEqual(14);
    for (const f of all.filter(f => f.kind !== 'trail')) expect(f.glow).toBeGreaterThan(0);
    // Each burst opens at least 180 world px across.
    let widest = 0;
    for (const frame of frames) {
      for (const shell of new Set(frame.filter(f => f.kind === 'spark').map(f => f.shell))) {
        const xs = frame.filter(f => f.kind === 'spark' && f.shell === shell).map(f => f.x * WORLD_W);
        widest = Math.max(widest, Math.max(...xs) - Math.min(...xs));
      }
    }
    expect(widest).toBeGreaterThanOrEqual(180);
    // Bursting sparks leave trails too, not only the rockets.
    expect(frames.some(fr => fr.some(f => f.kind === 'spark') && fr.some(f => f.kind === 'trail' && f.y < 0.3))).toBe(true);
  });

  it('never draws over a clock face, the result panel, or off the world', () => {
    const clocks = createSim(1).clocks.map(c => ({ x: c.x * WORLD_W, y: c.y * WORLD_H }));
    const clear = FACE_R + 26; // face plus its energy gauge and catch ring
    for (const f of all) {
      const x = f.x * WORLD_W, y = f.y * WORLD_H;
      // The glow halo (drawn out to r + glow) must stay off the faces too, not just the gear itself.
      for (const c of clocks) expect(Math.hypot(x - c.x, y - c.y)).toBeGreaterThanOrEqual(clear + f.r + f.glow);
      expect(x - f.r).toBeGreaterThanOrEqual(0);
      expect(x + f.r).toBeLessThanOrEqual(WORLD_W);
      expect(y + f.r).toBeLessThanOrEqual(WORLD_H);
      if (f.kind === 'spark') {
        const p = RESULT_PANEL;
        const overlaps = x + f.r > p.x && x - f.r < p.x + p.w && y + f.r > p.y && y - f.r < p.y + p.h;
        expect(overlaps).toBe(false);
        expect(y - f.r).toBeGreaterThanOrEqual(150); // below the HUD bar
      }
    }
  });
});
