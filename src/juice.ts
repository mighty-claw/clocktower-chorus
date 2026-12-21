import type { SimEvent } from './sim';

/** Visual response to one sim event. Idle frames get none: juice only ever follows an event. */
export interface Juice {
  /** Camera kick strength 0..1. */
  kick: number;
  /** Clocks whose bobs squash. */
  squash: number[];
  /** Clocks and link badges that throw off steam puffs. */
  puffClocks: number[];
  puffLinks: number[];
}

/** How long a camera kick rings, and how far it may ever move the tower (world px). */
export const KICK_SECONDS = 0.28;
export const MAX_KICK_PX = 14;

const none = (): Juice => ({ kick: 0, squash: [], puffClocks: [], puffLinks: [] });

export function juiceFor(e: SimEvent): Juice {
  const j = none();
  if (e.type === 'pulse') {
    const hit = [...e.caught, ...e.restarted];
    if (!hit.length) return j;
    j.kick = Math.min(1, 0.25 + 0.12 * hit.length);
    j.squash = hit;
    j.puffClocks = hit;
  } else if (e.type === 'chord') {
    j.kick = 0.6;
    j.puffLinks = [e.link];
  } else if (e.type === 'stop') {
    j.puffClocks = [e.clock];
  } else if (e.type === 'strike') {
    j.kick = 1;
  }
  return j;
}

export interface Kick { at: number; strength: number }

/** Summed, decaying downward jolt of recent kicks, clamped so the tower stays readable. */
export function kickOffset(kicks: readonly Kick[], now: number): { x: number; y: number } {
  let x = 0, y = 0;
  for (const k of kicks) {
    const age = now - k.at;
    if (age < 0 || age >= KICK_SECONDS) continue;
    const env = k.strength * (1 - age / KICK_SECONDS) ** 2;
    y += env * MAX_KICK_PX * Math.cos(age * Math.PI * 2 * 11);
    x += env * MAX_KICK_PX * 0.35 * Math.sin(age * Math.PI * 2 * 7);
  }
  const m = Math.hypot(x, y);
  if (m > MAX_KICK_PX) { x *= MAX_KICK_PX / m; y *= MAX_KICK_PX / m; }
  return { x: x || 0, y: y || 0 };
}

/** Volume-preserving squash for a bob hit with intensity k (0..1). */
export function squash(k: number): { sx: number; sy: number } {
  if (k <= 0) return { sx: 1, sy: 1 };
  const sx = 1 + 0.4 * Math.min(1, k);
  return { sx, sy: 1 / sx };
}

export interface Puff { x: number; y: number; at: number; vx: number; vy: number; r: number }
export const PUFF_SECONDS = 0.6;

/** A small deterministic burst of steam puffs drifting up and out from (x, y). */
export function puffs(x: number, y: number, at: number, count: number, seed: number): Puff[] {
  return Array.from({ length: count }, (_, i) => {
    const jitter = ((Math.sin(seed * 12.9898 + i * 78.233) * 43758.5453) % 1 + 1) % 1;
    const side = i % 2 ? 1 : -1;
    return { x, y, at, vx: side * (40 + 70 * jitter), vy: -(60 + 50 * jitter), r: 10 + 8 * jitter };
  });
}
