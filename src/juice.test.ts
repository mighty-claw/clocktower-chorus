import { describe, expect, it } from 'vitest';
import { juiceFor, kickOffset, KICK_SECONDS, MAX_KICK_PX, puffs, squash } from './juice';

describe('juice only fires on active events', () => {
  it('a pulse that catches nothing is quiet: no kick, squash or puffs', () => {
    expect(juiceFor({ type: 'pulse', caught: [], restarted: [] })).toEqual({ kick: 0, squash: [], puffClocks: [], puffLinks: [] });
  });

  it('a pulse squashes and puffs exactly the clocks it caught or restarted, with a kick that grows but is capped', () => {
    const one = juiceFor({ type: 'pulse', caught: [2], restarted: [] });
    const many = juiceFor({ type: 'pulse', caught: [0, 1, 2, 3], restarted: [4] });
    expect(one.squash).toEqual([2]);
    expect(one.puffClocks).toEqual([2]);
    expect(many.squash).toEqual([0, 1, 2, 3, 4]);
    expect(many.puffClocks).toEqual([0, 1, 2, 3, 4]);
    expect(one.kick).toBeGreaterThan(0);
    expect(many.kick).toBeGreaterThan(one.kick);
    expect(many.kick).toBeLessThanOrEqual(1);
  });

  it('a gear lock puffs its link and kicks; a strike kicks hardest', () => {
    const chord = juiceFor({ type: 'chord', link: 3 });
    const strike = juiceFor({ type: 'strike', strikes: 1 });
    expect(chord.puffLinks).toEqual([3]);
    expect(chord.kick).toBeGreaterThan(0);
    expect(strike.kick).toBeGreaterThan(chord.kick);
    expect(juiceFor({ type: 'stop', clock: 1 }).puffClocks).toEqual([1]);
  });

  it('end-of-shift events leave the camera to the result screen', () => {
    expect(juiceFor({ type: 'clear' }).kick).toBe(0);
    expect(juiceFor({ type: 'over' }).kick).toBe(0);
  });
});

describe('camera kick', () => {
  it('is still at rest and settles to exactly zero after a kick', () => {
    expect(kickOffset([], 5)).toEqual({ x: 0, y: 0 });
    const kicks = [{ at: 1, strength: 1 }];
    const hit = kickOffset(kicks, 1.02);
    expect(Math.hypot(hit.x, hit.y)).toBeGreaterThan(0);
    expect(kickOffset(kicks, 1 + KICK_SECONDS)).toEqual({ x: 0, y: 0 });
    expect(kickOffset(kicks, 0.5)).toEqual({ x: 0, y: 0 });
  });

  it('stays small enough to keep the tower readable even when kicks stack', () => {
    const kicks = Array.from({ length: 10 }, () => ({ at: 1, strength: 1 }));
    for (let t = 1; t < 1 + KICK_SECONDS; t += 0.005) {
      const o = kickOffset(kicks, t);
      expect(Math.hypot(o.x, o.y)).toBeLessThanOrEqual(MAX_KICK_PX + 1e-9);
    }
  });
});

describe('squash and puffs', () => {
  it('squash preserves volume and is identity at rest', () => {
    expect(squash(0)).toEqual({ sx: 1, sy: 1 });
    const s = squash(1);
    expect(s.sx).toBeGreaterThan(1);
    expect(s.sy).toBeLessThan(1);
    expect(s.sx * s.sy).toBeCloseTo(1, 5);
  });

  it('puffs are deterministic, spread around the source and drift upward', () => {
    const a = puffs(100, 200, 3, 6, 7), b = puffs(100, 200, 3, 6, 7);
    expect(a).toEqual(b);
    expect(a).toHaveLength(6);
    expect(a.every(p => p.at === 3 && p.vy < 0)).toBe(true);
    expect(new Set(a.map(p => Math.sign(p.vx))).size).toBe(2);
  });
});
