import { Rng } from './rng';

/** Fixed simulation step (seconds). */
export const DT = 1 / 120;
/** How far (in swing cycles) a caught pendulum leaps ahead on a pulse. */
export const PULSE_KICK = 0.06;
/** Energy a caught clock regains from one pulse (meters run 0..1). */
export const PULSE_ENERGY = 0.4;
/** Energy every running clock loses per second. */
export const DRAIN = 1 / 12;
/** Seconds of reserve a stopped clock gets when a pulse restarts it. */
export const GRACE = 2;
/** Holding past this long after the pulse engages the governor. */
export const GOVERNOR_DELAY = 0.25;
/** Pendulum speed while the governor is engaged. */
export const GOVERNOR_RATE = 0.4;
/** Energy drain multiplier while the governor is engaged. */
export const GOVERNOR_DRAIN = 1.75;
/** Seconds a link must hold its relationship to lock a gear. */
export const LOCK_TIME = 4;
export const GEARS_TO_WIN = 12;
export const MAX_STRIKES = 3;
/** Real seconds until the midnight hand arrives. */
export const SHIFT_SECONDS = 120;
/** Pendulum swing amplitude in radians (for drawing). */
export const SWING = 0.5;

export interface Clock {
  /** Natural tempo: full swing cycles per second. */
  freq: number;
  /** Swing phase in cycles, 0..1. Angle = SWING * sin(2π·phase). */
  phase: number;
  energy: number;
  running: boolean;
  /** Seconds left of a restart's grace reserve; it drains at the normal rate even under the governor. */
  grace: number;
  /** Layout position, 0..1 of the tower's width and height. */
  x: number;
  y: number;
}

export type LinkKind = 'together' | 'opposite';

export interface Link {
  a: number;
  b: number;
  kind: LinkKind;
  /** Allowed phase error in cycles. */
  tol: number;
  /** Seconds held inside the band toward the next gear. */
  held: number;
  /** Gears this link has locked and still holds. */
  gears: number;
  inBand: boolean;
}

export interface Sim {
  time: number;
  clocks: Clock[];
  links: Link[];
  gears: number;
  strikes: number;
  held: boolean;
  heldFor: number;
  governor: boolean;
  over: boolean;
  cleared: boolean;
  pulses: number;
}

export type SimEvent =
  | { type: 'pulse'; caught: number[]; restarted: number[] }
  | { type: 'chord'; link: number }
  | { type: 'release'; link: number }
  | { type: 'stop'; clock: number }
  | { type: 'strike'; strikes: number }
  | { type: 'clear' }
  | { type: 'over' };

const wrap = (x: number) => ((x % 1) + 1) % 1;
const wrapSigned = (x: number) => wrap(x + 0.5) - 0.5;

/** Shift 1 tower: five clocks zig-zagging down, a chain of links plus one cross link. */
const LAYOUT: ReadonlyArray<readonly [number, number]> = [[0.5, 0.2], [0.27, 0.36], [0.73, 0.5], [0.3, 0.65], [0.7, 0.8]];
const LINKS: ReadonlyArray<readonly [number, number, LinkKind]> = [
  [0, 1, 'together'], [1, 2, 'opposite'], [2, 3, 'together'], [3, 4, 'opposite'], [1, 3, 'opposite'],
];

export function createSim(seed: number): Sim {
  const rng = new Rng(seed);
  const clocks: Clock[] = LAYOUT.map(([x, y]) => ({
    freq: 0.5 + rng.range(-0.03, 0.03),
    phase: rng.next(),
    energy: rng.range(0.7, 0.95),
    running: true,
    grace: 0,
    x, y,
  }));
  const sim: Sim = {
    time: 0, clocks, gears: 0, strikes: 0, held: false, heldFor: 0, governor: false, over: false, cleared: false, pulses: 0,
    links: LINKS.map(([a, b, kind]) => ({ a, b, kind, tol: 0.12, held: 0, gears: 0, inBand: false })),
  };
  for (const l of sim.links) l.inBand = inBand(sim, l);
  return sim;
}

/** Phase error of a link from its target relationship, in cycles (-0.5..0.5). */
export function linkError(sim: Sim, link: Link) {
  const target = link.kind === 'together' ? 0 : 0.5;
  return wrapSigned(sim.clocks[link.a]!.phase - sim.clocks[link.b]!.phase - target);
}

export const inBand = (sim: Sim, link: Link) => Math.abs(linkError(sim, link)) <= link.tol;
export const live = (sim: Sim, link: Link) => sim.clocks[link.a]!.running && sim.clocks[link.b]!.running;
/** A pendulum travelling right (angle increasing) catches the mainspring's ratchet. */
export const travellingRight = (c: Clock) => Math.cos(2 * Math.PI * c.phase) > 0;
export const angle = (c: Clock) => SWING * Math.sin(2 * Math.PI * c.phase);

/** Button down: fires one mainspring pulse immediately. Holding on afterwards engages the governor. */
export function press(sim: Sim): SimEvent[] {
  if (sim.over || sim.held) return [];
  sim.held = true;
  sim.heldFor = 0;
  sim.pulses++;
  const caught: number[] = [], restarted: number[] = [];
  sim.clocks.forEach((c, i) => {
    if (!c.running) {
      c.running = true;
      c.phase = 0;
      c.energy = GRACE * DRAIN;
      c.grace = GRACE;
      restarted.push(i);
    } else if (travellingRight(c)) {
      c.phase = wrap(c.phase + PULSE_KICK);
      c.energy = Math.min(1, c.energy + PULSE_ENERGY);
      c.grace = 0;
      caught.push(i);
    }
  });
  return [{ type: 'pulse', caught, restarted }];
}

export function release(sim: Sim) {
  sim.held = false;
  sim.governor = false;
}

function strike(sim: Sim, events: SimEvent[]) {
  if (sim.over) return;
  sim.strikes++;
  events.push({ type: 'strike', strikes: sim.strikes });
  if (sim.strikes >= MAX_STRIKES) finish(sim, false, events);
}

function finish(sim: Sim, cleared: boolean, events: SimEvent[]) {
  sim.over = true;
  sim.cleared = cleared;
  sim.held = false;
  sim.governor = false;
  events.push(cleared ? { type: 'clear' } : { type: 'over' });
}

export function step(sim: Sim, dt: number, events: SimEvent[]) {
  if (sim.over) return;
  sim.time += dt;
  if (sim.held) {
    sim.heldFor += dt;
    sim.governor = sim.heldFor >= GOVERNOR_DELAY;
  }
  const rate = sim.governor ? GOVERNOR_RATE : 1;
  const drain = DRAIN * (sim.governor ? GOVERNOR_DRAIN : 1) * dt;
  sim.clocks.forEach((c, i) => {
    if (!c.running || sim.over) return;
    c.phase = wrap(c.phase + c.freq * rate * dt);
    c.energy = Math.max(0, c.energy - (c.grace > 0 ? DRAIN * dt : drain));
    c.grace = Math.max(0, c.grace - dt);
    if (c.energy === 0) {
      c.running = false;
      events.push({ type: 'stop', clock: i });
      strike(sim, events);
    }
  });
  sim.links.forEach((l, i) => {
    if (sim.over) return;
    if (!live(sim, l)) {
      // Muted: no progress and no release; it re-arms from scratch when both clocks swing again.
      l.inBand = false;
      l.held = 0;
      return;
    }
    const now = inBand(sim, l);
    if (now) {
      l.held += dt;
      if (l.held >= LOCK_TIME) {
        l.held -= LOCK_TIME;
        l.gears++;
        sim.gears++;
        events.push({ type: 'chord', link: i });
      }
    } else {
      l.held = 0;
      if (l.inBand && l.gears > 0) {
        l.gears--;
        sim.gears--;
        events.push({ type: 'release', link: i });
        strike(sim, events);
      }
    }
    l.inBand = now;
  });
  if (sim.over) return;
  if (sim.gears >= GEARS_TO_WIN) finish(sim, true, events);
  else if (sim.time >= SHIFT_SECONDS) finish(sim, false, events);
}

/** Fraction of the shift elapsed, for the midnight hand. */
export const midnight = (sim: Sim) => Math.min(1, sim.time / SHIFT_SECONDS);
