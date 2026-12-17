import { describe, expect, it } from 'vitest';
import {
  createSim, step, press, release, linkError, inBand, travellingRight, DT,
  PULSE_KICK, PULSE_ENERGY, DRAIN, GRACE, GOVERNOR_DELAY, GOVERNOR_RATE, GOVERNOR_DRAIN,
  LOCK_TIME, GEARS_TO_WIN, MAX_STRIKES, SHIFT_SECONDS, type Sim, type SimEvent,
} from './sim';
import { shouldPulse } from './bot';

const run = (sim: Sim, seconds: number, events: SimEvent[] = []) => {
  for (let t = 0; t < seconds - 1e-9; t += DT) step(sim, DT, events);
  return events;
};
const wrap = (x: number) => ((x % 1) + 1) % 1;
/** Puts the sim in a calm, known state: no drift, full energy, every link far outside its band. */
const calm = (sim: Sim) => {
  for (const c of sim.clocks) { c.freq = 0.5; c.energy = 1; c.running = true; }
  sim.clocks.forEach((c, i) => { c.phase = i % 2 ? 0.35 : 0.1; });
  for (const l of sim.links) { l.held = 0; l.gears = 0; l.inBand = inBand(sim, l); }
  return sim;
};

describe('tower setup', () => {
  it('is deterministic per seed and differs between seeds', () => {
    expect(createSim(7)).toEqual(createSim(7));
    expect(createSim(7).clocks.map(c => c.freq)).not.toEqual(createSim(8).clocks.map(c => c.freq));
  });

  it('builds a running, consistent network of together/opposite links', () => {
    const sim = createSim(1);
    expect(sim.clocks.length).toBeGreaterThanOrEqual(5);
    expect(sim.links.length).toBeGreaterThanOrEqual(sim.clocks.length - 1);
    for (const c of sim.clocks) {
      expect(c.running).toBe(true);
      expect(c.energy).toBeGreaterThan(0.4);
      expect(c.freq).toBeGreaterThan(0.3);
    }
    // Consistent: giving every clock a target phase satisfies every link exactly.
    const target = new Map<number, number>([[0, 0]]);
    for (let pass = 0; pass < sim.links.length; pass++) {
      for (const l of sim.links) {
        const off = l.kind === 'together' ? 0 : 0.5;
        if (target.has(l.a) && !target.has(l.b)) target.set(l.b, wrap(target.get(l.a)! - off));
        if (target.has(l.b) && !target.has(l.a)) target.set(l.a, wrap(target.get(l.b)! + off));
      }
    }
    sim.clocks.forEach((c, i) => { c.phase = target.get(i)!; });
    for (const l of sim.links) expect(Math.abs(linkError(sim, l))).toBeLessThan(1e-9);
    expect(new Set(sim.links.map(l => l.kind))).toEqual(new Set(['together', 'opposite']));
    expect(sim.gears).toBe(0);
    expect(sim.strikes).toBe(0);
  });
});

describe('pendulums and the mainspring pulse', () => {
  it('each clock swings at its own natural tempo', () => {
    const sim = calm(createSim(3));
    sim.clocks[0]!.freq = 0.45; sim.clocks[1]!.freq = 0.6;
    const p0 = sim.clocks[0]!.phase, p1 = sim.clocks[1]!.phase;
    run(sim, 1);
    expect(wrap(sim.clocks[0]!.phase - p0)).toBeCloseTo(0.45, 2);
    expect(wrap(sim.clocks[1]!.phase - p1)).toBeCloseTo(0.6, 2);
  });

  it('a press pulses immediately: only right-travelling clocks leap ahead and regain energy', () => {
    const sim = calm(createSim(3));
    sim.clocks.forEach((c, i) => { c.phase = i % 2 ? 0.05 : 0.5; c.energy = 0.3; });
    expect(sim.clocks.map(travellingRight)).toEqual(sim.clocks.map((_, i) => i % 2 === 1));
    const events = press(sim);
    const pulse = events.find(e => e.type === 'pulse');
    expect(pulse).toBeDefined();
    sim.clocks.forEach((c, i) => {
      if (i % 2) {
        expect(c.phase).toBeCloseTo(0.05 + PULSE_KICK, 9);
        expect(c.energy).toBeCloseTo(0.3 + PULSE_ENERGY, 9);
      } else {
        expect(c.phase).toBe(0.5);
        expect(c.energy).toBe(0.3);
      }
    });
    expect(pulse!.type === 'pulse' && pulse!.caught).toEqual(sim.clocks.map((_, i) => i).filter(i => i % 2));
  });

  it('energy never exceeds full', () => {
    const sim = calm(createSim(3));
    sim.clocks[0]!.phase = 0; sim.clocks[0]!.energy = 0.9;
    press(sim);
    expect(sim.clocks[0]!.energy).toBe(1);
  });

  it('a short tap never engages the governor; holding past the delay slows every pendulum and drains faster', () => {
    const tap = calm(createSim(4));
    press(tap); run(tap, GOVERNOR_DELAY - 0.05);
    expect(tap.governor).toBe(false);
    release(tap);

    const sim = calm(createSim(4));
    press(sim);
    run(sim, GOVERNOR_DELAY + DT * 2);
    expect(sim.governor).toBe(true);
    const phase = sim.clocks[0]!.phase, energy = sim.clocks[0]!.energy;
    run(sim, 1);
    expect(wrap(sim.clocks[0]!.phase - phase)).toBeCloseTo(0.5 * GOVERNOR_RATE, 2);
    expect(energy - sim.clocks[0]!.energy).toBeCloseTo(DRAIN * GOVERNOR_DRAIN, 2);
    release(sim);
    expect(sim.governor).toBe(false);
    const p2 = sim.clocks[0]!.phase;
    run(sim, 1);
    expect(wrap(sim.clocks[0]!.phase - p2)).toBeCloseTo(0.5, 2);
  });

  it('a pulse while braking is not repeated: holding fires exactly one pulse', () => {
    const sim = calm(createSim(4));
    const events = [...press(sim), ...run(sim, 2), ...press(sim)];
    expect(events.filter(e => e.type === 'pulse')).toHaveLength(1);
    expect(sim.pulses).toBe(1);
  });
});

describe('stopped clocks', () => {
  it('a clock at zero energy stops, mutes its links and costs one strike, but keeps locked gears', () => {
    const sim = calm(createSim(5));
    const link = sim.links.find(l => l.a === 0 || l.b === 0)!;
    link.gears = 1; sim.gears = 1;
    sim.clocks[0]!.energy = 0.01;
    const events = run(sim, 0.5);
    expect(sim.clocks[0]!.running).toBe(false);
    expect(events.filter(e => e.type === 'stop')).toHaveLength(1);
    expect(sim.strikes).toBe(1);
    expect(link.gears).toBe(1);
    expect(sim.gears).toBe(1);
    const frozen = sim.clocks[0]!.phase;
    run(sim, 1);
    expect(sim.clocks[0]!.phase).toBe(frozen);
    expect(sim.strikes).toBe(1);
  });

  it('the next pulse restarts it swinging right with a two-second grace reserve', () => {
    const sim = calm(createSim(5));
    sim.clocks[0]!.energy = 0.01;
    run(sim, 0.2);
    const events = press(sim); release(sim);
    const pulse = events.find(e => e.type === 'pulse');
    expect(pulse!.type === 'pulse' && pulse!.restarted).toEqual([0]);
    const c = sim.clocks[0]!;
    expect(c.running).toBe(true);
    expect(c.phase).toBe(0);
    expect(travellingRight(c)).toBe(true);
    expect(c.energy).toBeCloseTo(GRACE * DRAIN, 9);
    run(sim, GRACE - 0.1);
    expect(c.running).toBe(true);
    run(sim, 0.2);
    expect(c.running).toBe(false);
    expect(sim.strikes).toBe(2);
  });

  it('the grace reserve lasts two seconds even if the restarting press is held as a brake', () => {
    const sim = calm(createSim(5));
    sim.clocks[0]!.energy = 0.01;
    run(sim, 0.2);
    press(sim);
    run(sim, GRACE - 0.1);
    expect(sim.governor).toBe(true);
    expect(sim.clocks[0]!.running).toBe(true);
    run(sim, 0.2);
    expect(sim.clocks[0]!.running).toBe(false);
  });
});

describe('links and gears', () => {
  const lockable = () => {
    const sim = calm(createSim(6));
    const link = sim.links[0]!;
    const target = link.kind === 'together' ? 0 : 0.5;
    sim.clocks[link.b]!.phase = wrap(sim.clocks[link.a]!.phase - target);
    link.inBand = inBand(sim, link);
    return { sim, link };
  };

  it('a link held inside its band sings a chord and locks a gear', () => {
    const { sim, link } = lockable();
    expect(link.inBand).toBe(true);
    run(sim, LOCK_TIME - 0.1);
    expect(sim.gears).toBe(0);
    const events = run(sim, 0.2);
    expect(events.some(e => e.type === 'chord')).toBe(true);
    expect(link.gears).toBe(1);
    expect(sim.gears).toBe(1);
  });

  it('a live link drifting out of its band releases a gear and costs a strike', () => {
    const { sim, link } = lockable();
    run(sim, LOCK_TIME + 0.1);
    expect(sim.gears).toBe(1);
    sim.clocks[link.a]!.freq = 0.56; // drift apart
    const events = run(sim, 4);
    expect(events.some(e => e.type === 'release')).toBe(true);
    expect(link.gears).toBe(0);
    expect(sim.gears).toBe(0);
    expect(sim.strikes).toBe(1);
  });

  it('drifting out without a locked gear only resets progress', () => {
    const { sim, link } = lockable();
    sim.clocks[link.a]!.freq = 0.6;
    run(sim, 3);
    expect(link.inBand).toBe(false);
    expect(link.held).toBe(0);
    expect(sim.strikes).toBe(0);
  });

  it('a muted link makes no progress', () => {
    const { sim, link } = lockable();
    sim.clocks[link.a]!.running = false;
    run(sim, LOCK_TIME + 1);
    expect(sim.gears).toBe(0);
  });

  it('a restarted clock re-arms its links instead of releasing gears immediately', () => {
    const { sim, link } = lockable();
    run(sim, LOCK_TIME + 0.1);
    sim.clocks[link.a]!.energy = 0.005;
    run(sim, 0.1);
    expect(sim.clocks[link.a]!.running).toBe(false);
    sim.clocks[link.b]!.phase = 0.37;
    press(sim); release(sim);
    run(sim, DT);
    expect(sim.gears).toBe(1);
    expect(sim.strikes).toBe(1); // only the stop
  });
});

describe('shift outcome', () => {
  it('twelve gears before midnight clears the shift', () => {
    const sim = calm(createSim(9));
    sim.gears = GEARS_TO_WIN - 1;
    const link = sim.links[0]!;
    sim.clocks[link.b]!.phase = wrap(sim.clocks[link.a]!.phase - (link.kind === 'together' ? 0 : 0.5));
    link.inBand = true;
    const events = run(sim, LOCK_TIME + 0.1);
    expect(sim.cleared).toBe(true);
    expect(sim.over).toBe(true);
    expect(events.some(e => e.type === 'clear')).toBe(true);
  });

  it('nothing happens after the shift ends, even when several clocks run dry together', () => {
    const sim = calm(createSim(9));
    sim.strikes = MAX_STRIKES - 2;
    for (const c of sim.clocks) c.energy = 0.001;
    const events = run(sim, 0.1);
    expect(events.map(e => e.type)).toEqual(['stop', 'strike', 'stop', 'strike', 'over']);
    expect(sim.strikes).toBe(MAX_STRIKES);
  });

  it('the governor does not slow the midnight hand', () => {
    const sim = calm(createSim(9));
    press(sim);
    run(sim, 2);
    expect(sim.governor).toBe(true);
    expect(sim.time).toBeCloseTo(2, 6);
  });

  it('midnight arriving first ends the shift', () => {
    const sim = calm(createSim(9));
    sim.time = SHIFT_SECONDS - 0.05;
    run(sim, 0.1);
    expect(sim.over).toBe(true);
    expect(sim.cleared).toBe(false);
  });

  it('three strikes end the shift early, and an idle player loses well before midnight', () => {
    const sim = createSim(10);
    const events = run(sim, SHIFT_SECONDS);
    expect(sim.over).toBe(true);
    expect(sim.strikes).toBe(MAX_STRIKES);
    expect(sim.time).toBeLessThan(SHIFT_SECONDS / 2);
    expect(events.filter(e => e.type === 'over')).toHaveLength(1);
  });

  it('the shift is winnable: a lookahead player clears it on most seeds', () => {
    let cleared = 0;
    const seeds = [1, 2, 3, 4, 5, 6, 42];
    for (const seed of seeds) {
      const sim = createSim(seed);
      while (!sim.over) {
        if (shouldPulse(sim)) { press(sim); release(sim); }
        run(sim, 0.1);
      }
      if (sim.cleared) cleared++;
    }
    expect(cleared).toBeGreaterThanOrEqual(5);
  });
});
