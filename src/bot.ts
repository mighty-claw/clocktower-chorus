import { DT, press, release, step, type Sim } from './sim';

const LOOKAHEAD = 2.5;

function score(sim: Sim) {
  for (let t = 0; t < LOOKAHEAD - 1e-9; t += DT) step(sim, DT, []);
  let v = sim.gears * 10 - sim.strikes * 30 + (sim.cleared ? 1000 : 0);
  for (const l of sim.links) if (l.inBand) v += 1 + l.held;
  for (const c of sim.clocks) v += c.running ? Math.min(c.energy, 0.5) * 6 : -5;
  return v;
}

/** Greedy one-step lookahead: tap now only if that looks better over the next few seconds. */
export function shouldPulse(sim: Sim) {
  if (sim.over) return false;
  const tapped = structuredClone(sim);
  press(tapped); release(tapped);
  return score(tapped) > score(structuredClone(sim));
}
