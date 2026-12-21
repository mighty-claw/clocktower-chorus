import { describe, expect, it } from 'vitest';
import { Credits, Flow, FINALE_SKIP_LOCK, OVER_LOCK } from './flow';
import { FINALE_SECONDS } from './finale';
import { GEARS_TO_WIN, LOCK_TIME, SHIFT_SECONDS } from './sim';

const tick = (flow: Flow, seconds: number) => {
  const events = [];
  for (let t = 0; t < seconds - 1e-9; t += 0.05) events.push(...flow.tick(0.05));
  return events;
};

describe('Flow', () => {
  it('starts on the title; Space starts a shift', () => {
    const flow = new Flow(1);
    expect(flow.phase).toBe('title');
    tick(flow, 2);
    expect(flow.sim.time).toBe(0);
    expect(flow.down()).toEqual([]);
    flow.up();
    expect(flow.phase).toBe('play');
  });

  it('in play each press fires one pulse; auto-repeat is ignored', () => {
    const flow = new Flow(1);
    flow.down(); flow.up();
    const events = flow.down();
    expect(events.filter(e => e.type === 'pulse')).toHaveLength(1);
    expect(flow.down(true)).toEqual([]);
    flow.up();
    expect(flow.sim.held).toBe(false);
  });

  it('opens help only during play, pauses the shift, and blocks pulses until resumed', () => {
    const flow = new Flow(1);
    expect(flow.toggleHelp()).toBe(false);
    flow.down(); flow.up();
    tick(flow, 0.5);
    const time = flow.sim.time;

    expect(flow.toggleHelp()).toBe(true);
    tick(flow, 1);
    expect(flow.sim.time).toBe(time);
    flow.down(); flow.up();
    expect(flow.sim.pulses).toBe(0);

    expect(flow.toggleHelp()).toBe(false);
    expect(flow.down().filter(e => e.type === 'pulse')).toHaveLength(1);
  });

  it('game over ignores presses briefly, then a press starts a fresh shift', () => {
    const flow = new Flow(2);
    flow.down(); flow.up();
    for (let t = 0; t < SHIFT_SECONDS + 1 && flow.phase === 'play'; t += 0.05) flow.tick(0.05);
    expect(flow.phase).toBe('over');
    flow.down(); flow.up();
    expect(flow.phase).toBe('over');
    tick(flow, OVER_LOCK + 0.1);
    flow.down(); flow.up();
    expect(flow.phase).toBe('play');
    expect([flow.sim.gears, flow.sim.strikes, flow.sim.time]).toEqual([0, 0, 0]);
  });

  it('reaching twelve gears shows the cleared result', () => {
    const flow = new Flow(3);
    flow.down(); flow.up();
    const sim = flow.sim;
    sim.gears = GEARS_TO_WIN - 1;
    const link = sim.links[0]!;
    for (const c of sim.clocks) { c.freq = 0.5; c.energy = 1; }
    sim.clocks[link.b]!.phase = (sim.clocks[link.a]!.phase - (link.kind === 'together' ? 0 : 0.5) + 1) % 1;
    link.inBand = true;
    tick(flow, LOCK_TIME + 0.2);
    expect(flow.phase).toBe('clear');
  });

  const clearShift = (seed = 3) => {
    const flow = new Flow(seed);
    flow.down(); flow.up();
    const sim = flow.sim;
    sim.gears = GEARS_TO_WIN - 1;
    const link = sim.links[0]!;
    for (const c of sim.clocks) { c.freq = 0.5; c.energy = 1; }
    sim.clocks[link.b]!.phase = (sim.clocks[link.a]!.phase - (link.kind === 'together' ? 0 : 0.5) + 1) % 1;
    link.inBand = true;
    for (let t = 0; t < LOCK_TIME + 1 && flow.phase === 'play'; t += 0.01) flow.tick(0.01);
    expect(flow.phase).toBe('clear');
    return flow;
  };

  it('a cleared shift plays the finale, then the result locks briefly before a restart', () => {
    const flow = clearShift();
    expect(flow.finaleActive).toBe(true);
    tick(flow, FINALE_SECONDS - 0.2);
    expect(flow.finaleActive).toBe(true);
    expect(flow.resultFor).toBe(0);
    tick(flow, 0.3);
    expect(flow.finaleActive).toBe(false);
    flow.down(); flow.up();
    expect(flow.phase).toBe('clear');
    tick(flow, OVER_LOCK + 0.1);
    flow.down(); flow.up();
    expect(flow.phase).toBe('play');
  });

  it('a fresh press skips the finale without restarting; frantic win taps do not skip it', () => {
    const flow = clearShift();
    flow.down(); flow.up();
    expect(flow.finaleActive).toBe(true);
    tick(flow, FINALE_SKIP_LOCK + 0.05);
    flow.down(); flow.up();
    expect(flow.finaleActive).toBe(false);
    expect(flow.phase).toBe('clear');
    flow.down(); flow.up();
    expect(flow.phase).toBe('clear');
    tick(flow, OVER_LOCK + 0.1);
    flow.down(); flow.up();
    expect(flow.phase).toBe('play');
    expect(flow.finaleActive).toBe(false);
  });

  it('a lost shift has no finale', () => {
    const flow = new Flow(2);
    flow.down(); flow.up();
    for (let t = 0; t < SHIFT_SECONDS + 1 && flow.phase === 'play'; t += 0.05) flow.tick(0.05);
    expect(flow.phase).toBe('over');
    expect(flow.finaleActive).toBe(false);
  });

  it('a button held from the result screen into a new shift does not pulse until pressed again', () => {
    const flow = new Flow(2);
    flow.down(); flow.up();
    for (let t = 0; t < SHIFT_SECONDS + 1 && flow.phase === 'play'; t += 0.05) flow.tick(0.05);
    tick(flow, OVER_LOCK + 0.1);
    flow.down();
    expect(flow.phase).toBe('play');
    tick(flow, 1);
    expect(flow.sim.pulses).toBe(0);
    expect(flow.sim.governor).toBe(false);
    flow.up();
    expect(flow.down().filter(e => e.type === 'pulse')).toHaveLength(1);
  });

  it('spending a credit reports the new balance so it can be saved', () => {
    const saved: number[] = [];
    const credits = new Credits(true, 1, b => saved.push(b));
    expect(credits.spend()).toBe(true);
    expect(saved).toEqual([0]);
    credits.down();
    expect(saved).toEqual([0, 1]);
  });

  it('credit mode needs a credit per start; C taps add credits', () => {
    const credits = new Credits(true);
    const flow = new Flow(4, credits);
    flow.down(); flow.up();
    expect(flow.phase).toBe('title');
    expect(credits.down()).toBe(true);
    expect(credits.down()).toBe(false); // still held
    credits.up();
    flow.down(); flow.up();
    expect(flow.phase).toBe('play');
    expect(credits.balance).toBe(0);
  });
});
