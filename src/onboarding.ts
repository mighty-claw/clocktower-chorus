export type GuideTone = 'cream' | 'blue' | 'orange' | 'brass' | 'danger';

export interface GuideLine {
  text: string;
  tone: GuideTone;
}

/** Shared copy keeps the title primer and the in-shift help screen equally complete. */
export const HOW_TO_PLAY: readonly GuideLine[] = [
  { text: 'SPACE / TAP — PULSE\nGLOWING ▶ RIGHT-SWING TARGETS', tone: 'cream' },
  { text: 'HOLD — SLOW THE TOWER (DRAINS FASTER)', tone: 'brass' },
  { text: 'BLUE LINK Ⅱ — SWING TOGETHER', tone: 'blue' },
  { text: 'ORANGE LINK × — SWING OPPOSITE', tone: 'orange' },
  { text: 'ALIGN A LINK FOR 4 SECONDS\nTO LOCK A GEAR', tone: 'cream' },
  { text: 'GOAL: 12 GEARS BEFORE MIDNIGHT', tone: 'brass' },
  { text: 'LOSE: 3 STRIKES END THE SHIFT', tone: 'danger' },
];
