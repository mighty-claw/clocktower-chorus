import { describe, expect, it } from 'vitest';
import { Flow, FINALE_SKIP_LOCK, OVER_LOCK } from './flow';
import { FINALE_SECONDS } from './finale';
import { FinaleLifecycle, type FinaleOutput } from './finaleLifecycle';
import { GEARS_TO_WIN, LOCK_TIME, SHIFT_SECONDS } from './sim';

/** Records what the main glue would have asked the audio to do. */
const fakeAudio = () => {
  const log: string[] = [];
  let started = 0;
  const out: FinaleOutput = {
    start: () => { const id = ++started; log.push(`start${id}`); return () => log.push(`stop${id}`); },
    tally: n => log.push(`tally${n}`),
  };
  return { out, log, tallies: () => log.filter(l => l.startsWith('tally')).map(l => Number(l.slice(5))) };
};

/** Mirrors main.ts: button edges and frames feed Flow, and every event plus each frame feeds the lifecycle. */
const rig = (seed = 3) => {
  const flow = new Flow(seed);
  const audio = fakeAudio();
  const life = new FinaleLifecycle(audio.out);
  const tap = () => { flow.down().forEach(e => life.event(e)); flow.up(); life.follow(flow); };
  const frame = (dt: number) => { flow.tick(dt).forEach(e => life.event(e)); life.follow(flow); };
  const run = (seconds: number, dt = 1 / 60) => { for (let t = 0; t < seconds - 1e-9; t += dt) frame(dt); };
  return { flow, life, audio, tap, frame, run };
};

/** Starts a shift and rigs it so the last gear locks within LOCK_TIME. */
const win = (r: ReturnType<typeof rig>) => {
  r.tap();
  const sim = r.flow.sim;
  sim.gears = GEARS_TO_WIN - 1;
  const link = sim.links[0]!;
  for (const c of sim.clocks) { c.freq = 0.5; c.energy = 1; }
  sim.clocks[link.b]!.phase = (sim.clocks[link.a]!.phase - (link.kind === 'together' ? 0 : 0.5) + 1) % 1;
  link.inBand = true;
  for (let t = 0; t < LOCK_TIME + 1 && r.flow.phase === 'play'; t += 0.01) r.frame(0.01);
  expect(r.flow.phase).toBe('clear');
};

describe('finale lifecycle', () => {
  it('starts the music exactly once on a win and is playing while the finale runs', () => {
    const r = rig();
    win(r);
    expect(r.audio.log.filter(l => l.startsWith('start'))).toEqual(['start1']);
    expect(r.life.playing).toBe(true);
    r.run(1);
    expect(r.audio.log.filter(l => l.startsWith('st'))).toEqual(['start1']);
  });

  it('a skip stops the music on the same frame and stops it only once', () => {
    const r = rig();
    win(r);
    r.run(FINALE_SKIP_LOCK + 0.1);
    r.tap();
    expect(r.flow.finaleActive).toBe(false);
    expect(r.life.playing).toBe(false);
    expect(r.audio.log.at(-1)).toBe('stop1');
    r.run(2);
    expect(r.audio.log.filter(l => l === 'stop1')).toHaveLength(1);
  });

  it('a press inside the skip lock neither skips nor stops the music', () => {
    const r = rig();
    win(r);
    r.tap();
    expect(r.flow.finaleActive).toBe(true);
    expect(r.life.playing).toBe(true);
  });

  it('a natural end releases the music once and the tally ticks up to the gear total, never repeating', () => {
    const r = rig();
    win(r);
    r.run(FINALE_SECONDS + 0.5);
    expect(r.flow.finaleActive).toBe(false);
    expect(r.life.playing).toBe(false);
    expect(r.audio.log.filter(l => l.startsWith('stop'))).toEqual(['stop1']);
    const t = r.audio.tallies();
    expect(t.at(-1)).toBe(r.flow.sim.gears);
    for (let i = 1; i < t.length; i++) expect(t[i]!).toBeGreaterThan(t[i - 1]!);
  });

  it('a new shift after a win starts clean: no stale music, and the next win replays with a fresh tally', () => {
    const r = rig();
    win(r);
    r.run(FINALE_SKIP_LOCK + 0.1);
    r.tap();
    r.run(OVER_LOCK + 0.1);
    r.tap();
    expect(r.flow.phase).toBe('play');
    expect(r.life.playing).toBe(false);
    const before = r.audio.tallies().length;
    win(r);
    expect(r.audio.log.filter(l => l.startsWith('start'))).toEqual(['start1', 'start2']);
    r.run(FINALE_SECONDS + 0.5);
    const second = r.audio.tallies().slice(before);
    expect(second[0]).toBe(1);
    expect(second.at(-1)).toBe(r.flow.sim.gears);
    expect(r.audio.log.filter(l => l.startsWith('stop'))).toEqual(['stop1', 'stop2']);
  });

  it('a loss never starts the finale or ticks the tally', () => {
    const r = rig(2);
    r.tap();
    r.run(SHIFT_SECONDS + 1, 0.05);
    expect(r.flow.phase).toBe('over');
    expect(r.audio.log).toEqual([]);
    expect(r.life.playing).toBe(false);
  });

  it('a loss event cuts any music still sounding', () => {
    const audio = fakeAudio();
    const life = new FinaleLifecycle(audio.out);
    life.event({ type: 'clear' });
    life.event({ type: 'over' });
    expect(audio.log).toEqual(['start1', 'stop1']);
    expect(life.playing).toBe(false);
  });
});
