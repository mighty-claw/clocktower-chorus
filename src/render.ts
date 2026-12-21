import { FINALE_SECONDS, finaleFrame } from './finale';
import { FINALE_SKIP_LOCK, OVER_LOCK, type Flow } from './flow';
import { kickOffset, puffs, PUFF_SECONDS, squash, type Juice, type Kick, type Puff } from './juice';
import { HOW_TO_PLAY } from './onboarding';
import {
  angle, GEARS_TO_WIN, inBand, linkError, live, LOCK_TIME, MAX_STRIKES, midnight, travellingRight,
  type Clock, type Link, type Sim,
} from './sim';

export const WORLD_W = 1050, WORLD_H = 1680;
const BRASS = '#e2b45a', BRASS_DARK = '#7a5520', CREAM = '#fff3d6', NIGHT = '#0b0a1c';
const TOGETHER = '#4fa8ff', OPPOSITE = '#ff9a3c', DANGER = '#ff5a48';
export const FACE_R = 66;
const ROD = 150, BOB_R = 20;
/** The result card; finale bursts stay off it so the stamp and tally read cleanly. */
export const RESULT_PANEL = { x: 70, y: 480, w: WORLD_W - 140, h: 720 } as const;
const FONT = '900 {px}px "Arial Black", "Helvetica Neue", system-ui, sans-serif';
const font = (px: number) => FONT.replace('{px}', String(Math.round(px)));

interface Popup { text: string; x: number; y: number; at: number; color: string }
interface Flash { clock: number; at: number; restarted: boolean }

/** Canvas 2D view of a fixed, always-visible tower in a 1050×1680 portrait world. */
export class View {
  private ctx: CanvasRenderingContext2D;
  private scale = 1;
  private ox = 0;
  private oy = 0;
  private popups: Popup[] = [];
  private flashes: Flash[] = [];
  private pulseAt = -10;
  private kicks: Kick[] = [];
  private puffs: Puff[] = [];
  private puffSeed = 0;
  private shownSim: Sim | null = null;
  private stars: Array<[number, number, number]> = [];

  constructor(private canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext('2d')!;
    let s = 12345;
    const r = () => ((s = (s * 1103515245 + 12345) >>> 0) / 4294967296);
    for (let i = 0; i < 90; i++) this.stars.push([r() * WORLD_W, r() * WORLD_H * 0.8, r()]);
    this.resize();
  }

  resize() {
    const dpr = Math.min(devicePixelRatio || 1, 2);
    const w = innerWidth, h = innerHeight;
    this.canvas.width = Math.round(w * dpr); this.canvas.height = Math.round(h * dpr);
    this.canvas.style.width = `${w}px`; this.canvas.style.height = `${h}px`;
    this.scale = Math.min(w / WORLD_W, h / WORLD_H) * dpr;
    this.ox = (this.canvas.width - WORLD_W * this.scale) / 2;
    this.oy = (this.canvas.height - WORLD_H * this.scale) / 2;
  }

  pulse(caught: number[], restarted: number[], now: number) {
    this.pulseAt = now;
    for (const clock of caught) this.flashes.push({ clock, at: now, restarted: false });
    for (const clock of restarted) this.flashes.push({ clock, at: now, restarted: true });
  }
  /** Camera kick, bob squash (via flashes) and steam puffs for one sim event. */
  juice(sim: Sim, j: Juice, now: number) {
    if (j.kick > 0) this.kicks.push({ at: now, strength: j.kick });
    for (const i of j.puffClocks) {
      const c = sim.clocks[i]!;
      this.puffs.push(...puffs(c.x * WORLD_W, c.y * WORLD_H - FACE_R, now, 4, ++this.puffSeed));
    }
    for (const i of j.puffLinks) {
      const [x, y] = this.linkMid(sim, sim.links[i]!);
      this.puffs.push(...puffs(x, y, now, 8, ++this.puffSeed));
    }
  }
  linkPopup(sim: Sim, link: number, text: string, color: string, now: number) {
    const l = sim.links[link]!;
    const [x, y] = this.linkMid(sim, l);
    this.popups.push({ text, x, y: y - 50, at: now, color });
  }
  clockPopup(sim: Sim, clock: number, text: string, color: string, now: number) {
    const c = sim.clocks[clock]!;
    this.popups.push({ text, x: c.x * WORLD_W, y: c.y * WORLD_H - FACE_R - 30, at: now, color });
  }

  private linkMid(sim: Sim, l: Link): [number, number] {
    const a = sim.clocks[l.a]!, b = sim.clocks[l.b]!;
    // The cross link bows outward so its badge does not sit on top of a clock.
    const bow = Math.abs(l.a - l.b) > 1 ? -0.17 : 0;
    return [((a.x + b.x) / 2 + bow) * WORLD_W, ((a.y + b.y) / 2) * WORLD_H];
  }

  draw(flow: Flow, now: number) {
    const { ctx, canvas } = this;
    const sim = flow.sim;
    if (sim !== this.shownSim) { this.shownSim = sim; this.popups = []; this.flashes = []; this.kicks = []; this.puffs = []; }
    this.flashes = this.flashes.filter(f => now - f.at < 0.35);
    this.kicks = this.kicks.filter(k => now - k.at < 1);
    this.puffs = this.puffs.filter(p => now - p.at < PUFF_SECONDS);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#07061a';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(this.scale, 0, 0, this.scale, this.ox, this.oy);
    ctx.save();
    ctx.beginPath(); ctx.rect(0, 0, WORLD_W, WORLD_H); ctx.clip();
    this.backdrop(now);
    this.tower();
    if (flow.phase === 'title') {
      this.title(flow, now);
    } else {
      // Kicks jolt the mechanism only; the HUD and overlays stay put so they remain readable.
      const kick = kickOffset(this.kicks, now);
      ctx.save();
      ctx.translate(kick.x, kick.y);
      for (const l of sim.links) this.linkLine(sim, l, now);
      sim.clocks.forEach((c, i) => this.clock(c, i, now));
      // Badges, gauges and gear tallies sit above the pendulums so a swing never hides them.
      for (const l of sim.links) this.linkReadout(sim, l, now);
      this.drawPuffs(now);
      ctx.restore();
      if (sim.governor) {
        ctx.fillStyle = 'rgba(70, 120, 255, 0.12)';
        ctx.fillRect(0, 0, WORLD_W, WORLD_H);
      }
      this.hud(sim, now);
      this.drawPopups(now);
      if (flow.phase === 'over' || flow.phase === 'clear') this.result(flow, now);
      else if (flow.helpOpen) this.help();
    }
    ctx.restore();
  }

  private backdrop(now: number) {
    const { ctx } = this;
    const sky = ctx.createLinearGradient(0, 0, 0, WORLD_H);
    sky.addColorStop(0, '#0b0a2a'); sky.addColorStop(0.7, '#1d1640'); sky.addColorStop(1, '#2c1d3a');
    ctx.fillStyle = sky; ctx.fillRect(0, 0, WORLD_W, WORLD_H);
    for (const [x, y, k] of this.stars) {
      ctx.globalAlpha = 0.35 + 0.35 * Math.sin(now * (0.6 + k) + k * 9);
      ctx.fillStyle = CREAM;
      ctx.fillRect(x, y, 2 + k * 2, 2 + k * 2);
    }
    ctx.globalAlpha = 1;
    // Village rooftops with lantern windows at the base of the tower.
    ctx.fillStyle = '#140f26';
    const roofs = [[0, 1540, 180], [150, 1580, 160], [790, 1560, 150], [900, 1520, 170]] as const;
    for (const [x, y, w] of roofs) {
      ctx.beginPath();
      ctx.moveTo(x, WORLD_H); ctx.lineTo(x, y); ctx.lineTo(x + w / 2, y - 70); ctx.lineTo(x + w, y); ctx.lineTo(x + w, WORLD_H);
      ctx.fill();
      ctx.fillStyle = `rgba(255, 190, 90, ${0.7 + 0.15 * Math.sin(now * 2 + x)})`;
      ctx.fillRect(x + w / 2 - 14, y + 30, 28, 34);
      ctx.fillStyle = '#140f26';
    }
  }

  private tower() {
    const { ctx } = this;
    const x0 = 120, x1 = WORLD_W - 120, top = 230;
    const wall = ctx.createLinearGradient(x0, 0, x1, 0);
    wall.addColorStop(0, '#2a2140'); wall.addColorStop(0.5, '#3a2d52'); wall.addColorStop(1, '#251c3a');
    ctx.fillStyle = wall;
    ctx.fillRect(x0, top, x1 - x0, WORLD_H - top);
    ctx.fillStyle = '#1c1530';
    ctx.beginPath(); ctx.moveTo(x0 - 30, top); ctx.lineTo(WORLD_W / 2, top - 120); ctx.lineTo(x1 + 30, top); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.04)'; ctx.lineWidth = 2;
    for (let y = top + 40; y < WORLD_H; y += 56) { ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(x1, y); ctx.stroke(); }
  }

  private linkLine(sim: Sim, l: Link, now: number) {
    const { ctx } = this;
    const a = sim.clocks[l.a]!, b = sim.clocks[l.b]!;
    const [mx, my] = this.linkMid(sim, l);
    const color = l.kind === 'together' ? TOGETHER : OPPOSITE;
    const on = live(sim, l), good = on && inBand(sim, l);
    ctx.save();
    ctx.lineCap = 'round';
    ctx.strokeStyle = !on ? 'rgba(120,110,140,0.35)' : good ? color : 'rgba(200,190,220,0.45)';
    ctx.lineWidth = good ? 12 : 7;
    if (good) { ctx.shadowColor = color; ctx.shadowBlur = 22 + 8 * Math.sin(now * 6); }
    ctx.beginPath();
    ctx.moveTo(a.x * WORLD_W, a.y * WORLD_H);
    ctx.quadraticCurveTo(2 * mx - (a.x + b.x) / 2 * WORLD_W, 2 * my - (a.y + b.y) / 2 * WORLD_H, b.x * WORLD_W, b.y * WORLD_H);
    ctx.stroke();
    ctx.restore();
  }

  private linkReadout(sim: Sim, l: Link, now: number) {
    const { ctx } = this;
    const [mx, my] = this.linkMid(sim, l);
    const color = l.kind === 'together' ? TOGETHER : OPPOSITE;
    const on = live(sim, l), good = on && inBand(sim, l);
    // Tolerance gauge: a brass band around the centre, a needle at the live phase error.
    const gw = 150, gx = mx - gw / 2, gy = my + 42;
    ctx.fillStyle = 'rgba(10,8,24,0.85)';
    roundRect(ctx, gx - 6, gy - 14, gw + 12, 28, 10); ctx.fill();
    const band = (l.tol / 0.5) * (gw / 2);
    ctx.fillStyle = good ? '#ffd47a' : BRASS_DARK;
    ctx.fillRect(mx - band, gy - 9, band * 2, 18);
    if (on) {
      const nx = mx + (linkError(sim, l) / 0.5) * (gw / 2);
      ctx.fillStyle = good ? CREAM : DANGER;
      ctx.fillRect(nx - 3, gy - 14, 6, 28);
    }

    // Badge: blue parallel bars = swing together; orange crossed bars = swing opposite.
    ctx.fillStyle = on ? color : '#4a4560';
    ctx.beginPath(); ctx.arc(mx, my, 30, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = NIGHT; ctx.lineWidth = 7; ctx.lineCap = 'round';
    ctx.beginPath();
    if (l.kind === 'together') {
      ctx.moveTo(mx - 9, my - 13); ctx.lineTo(mx - 9, my + 13);
      ctx.moveTo(mx + 9, my - 13); ctx.lineTo(mx + 9, my + 13);
    } else {
      ctx.moveTo(mx - 11, my - 13); ctx.lineTo(mx + 11, my + 13);
      ctx.moveTo(mx + 11, my - 13); ctx.lineTo(mx - 11, my + 13);
    }
    ctx.stroke();
    if (good) {
      ctx.strokeStyle = CREAM; ctx.lineWidth = 6;
      ctx.beginPath(); ctx.arc(mx, my, 38, -Math.PI / 2, -Math.PI / 2 + (l.held / LOCK_TIME) * Math.PI * 2); ctx.stroke();
    }
    if (l.gears > 0) {
      gear(ctx, mx + 56, my - 8, 17, now * 0.8, '#ffd47a');
      ctx.fillStyle = '#ffd47a'; ctx.font = font(26); ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      ctx.strokeStyle = NIGHT; ctx.lineWidth = 6;
      ctx.strokeText(`×${l.gears}`, mx + 78, my - 8); ctx.fillText(`×${l.gears}`, mx + 78, my - 8);
    }
  }

  private clock(c: Clock, i: number, now: number) {
    const { ctx } = this;
    const x = c.x * WORLD_W, y = c.y * WORLD_H;
    const flash = this.flashes.find(f => f.clock === i && now - f.at < 0.35);
    const k = flash ? 1 - (now - flash.at) / 0.35 : 0;
    const right = c.running && travellingRight(c);
    // Pendulum (behind the face).
    const th = c.running ? angle(c) : 0;
    const bx = x + Math.sin(th) * ROD, by = y + Math.cos(th) * ROD;
    ctx.strokeStyle = c.running ? BRASS : '#6a6278'; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(bx, by); ctx.stroke();
    ctx.fillStyle = c.running ? (right ? '#ffe9a8' : BRASS) : '#6a6278';
    if (right) { ctx.shadowColor = '#ffe9a8'; ctx.shadowBlur = 18; }
    // A caught bob squashes along its rod, then springs back.
    const sq = squash(k);
    ctx.beginPath(); ctx.ellipse(bx, by, BOB_R * (1 + 0.2 * k) * sq.sx, BOB_R * (1 + 0.2 * k) * sq.sy, -th, 0, Math.PI * 2); ctx.fill();
    ctx.shadowBlur = 0;
    if (right) {
      // A chevron on right-swinging bobs: these are the ones the next pulse will catch.
      ctx.fillStyle = NIGHT;
      ctx.beginPath(); ctx.moveTo(bx - 6, by - 9); ctx.lineTo(bx + 8, by); ctx.lineTo(bx - 6, by + 9); ctx.fill();
    }
    // Face.
    ctx.fillStyle = BRASS_DARK;
    ctx.beginPath(); ctx.arc(x, y, FACE_R + 8, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = c.running ? '#f6ead0' : '#8d8698';
    ctx.beginPath(); ctx.arc(x, y, FACE_R, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#3a2a18';
    for (let h = 0; h < 12; h++) {
      const a = (h / 12) * Math.PI * 2;
      ctx.fillRect(x + Math.sin(a) * (FACE_R - 12) - 2, y - Math.cos(a) * (FACE_R - 12) - 2, 4, 4);
    }
    // Energy ring around the face.
    ctx.lineWidth = 10; ctx.lineCap = 'butt';
    ctx.strokeStyle = 'rgba(0,0,0,0.5)';
    ctx.beginPath(); ctx.arc(x, y, FACE_R + 16, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = !c.running ? DANGER : c.energy < 0.25 ? (Math.sin(now * 14) > 0 ? DANGER : '#ffb0a0') : c.energy < 0.5 ? '#ffc65a' : '#7cf0a0';
    ctx.beginPath(); ctx.arc(x, y, FACE_R + 16, -Math.PI / 2, -Math.PI / 2 + Math.max(0.001, c.energy) * Math.PI * 2); ctx.stroke();
    // Hands turn with the swing so each clock visibly keeps its own tempo.
    const hand = c.phase * Math.PI * 2;
    ctx.strokeStyle = '#2a1d10'; ctx.lineWidth = 6; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.sin(hand) * 44, y - Math.cos(hand) * 44); ctx.stroke();
    ctx.fillStyle = '#2a1d10';
    ctx.beginPath(); ctx.arc(x, y, 7, 0, Math.PI * 2); ctx.fill();
    if (k > 0) {
      ctx.strokeStyle = flash!.restarted ? `rgba(124,240,160,${k})` : `rgba(255,233,168,${k})`;
      ctx.lineWidth = 8;
      ctx.beginPath(); ctx.arc(x, y, FACE_R + 26 + (1 - k) * 30, 0, Math.PI * 2); ctx.stroke();
    }
    if (!c.running) {
      ctx.fillStyle = DANGER; ctx.font = font(26); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('TAP!', x, y);
    }
  }

  private hud(sim: Sim, now: number) {
    const { ctx } = this;
    ctx.fillStyle = 'rgba(8,6,20,0.82)';
    ctx.fillRect(0, 0, WORLD_W, 150);
    // Midnight dial.
    const dx = 95, dy = 75, r = 56;
    ctx.fillStyle = '#f6ead0'; ctx.beginPath(); ctx.arc(dx, dy, r, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,90,72,0.35)';
    ctx.beginPath(); ctx.moveTo(dx, dy); ctx.arc(dx, dy, r, -Math.PI / 2, -Math.PI / 2 + midnight(sim) * Math.PI * 2); ctx.fill();
    const ha = -Math.PI / 2 + midnight(sim) * Math.PI * 2;
    ctx.strokeStyle = '#2a1d10'; ctx.lineWidth = 6; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(dx, dy); ctx.lineTo(dx + Math.cos(ha) * (r - 10), dy + Math.sin(ha) * (r - 10)); ctx.stroke();
    ctx.fillStyle = '#2a1d10'; ctx.font = font(18); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('12', dx, dy - r + 16);
    // Gears.
    ctx.textAlign = 'left';
    ctx.fillStyle = CREAM; ctx.font = font(30);
    ctx.fillText(`GEARS ${sim.gears}/${GEARS_TO_WIN}`, 180, 46);
    for (let g = 0; g < GEARS_TO_WIN; g++) {
      gear(ctx, 196 + g * 52, 108, 19, g < sim.gears ? now : 0, g < sim.gears ? '#ffd47a' : '#3c3456');
    }
    // Strikes as bells.
    ctx.textAlign = 'right';
    ctx.fillText('STRIKES', WORLD_W - 30, 46);
    for (let s = 0; s < MAX_STRIKES; s++) {
      ctx.fillStyle = s < sim.strikes ? DANGER : '#3c3456';
      const bx = WORLD_W - 60 - s * 56;
      ctx.beginPath(); ctx.arc(bx, 102, 20, Math.PI, 0); ctx.lineTo(bx + 24, 120); ctx.lineTo(bx - 24, 120); ctx.fill();
    }
    if (sim.governor) {
      ctx.fillStyle = 'rgba(140,180,255,0.95)'; ctx.font = font(40); ctx.textAlign = 'center';
      ctx.fillText('GOVERNOR', WORLD_W / 2, 200);
    } else if (sim.pulses === 0) {
      ctx.fillStyle = CREAM; ctx.font = font(32); ctx.textAlign = 'center';
      ctx.globalAlpha = 0.6 + 0.4 * Math.sin(now * 4);
      ctx.fillText('TAP TO PULSE', WORLD_W / 2, 200);
      ctx.globalAlpha = 1;
    }
    // Pulse ripple across the tower.
    const p = now - this.pulseAt;
    if (p < 0.3) {
      ctx.fillStyle = `rgba(255,233,168,${0.12 * (1 - p / 0.3)})`;
      ctx.fillRect(0, 0, WORLD_W, WORLD_H);
    }
  }

  private halos = new Map<string, HTMLCanvasElement>();
  /** A soft additive glow sprite in one colour, drawn once and reused. */
  private halo(color: string) {
    let c = this.halos.get(color);
    if (!c) {
      c = document.createElement('canvas');
      c.width = c.height = 64;
      const g = c.getContext('2d')!;
      const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      grad.addColorStop(0, color); grad.addColorStop(0.35, color + '99'); grad.addColorStop(1, color + '00');
      g.fillStyle = grad; g.fillRect(0, 0, 64, 64);
      this.halos.set(color, c);
    }
    return c;
  }

  private drawPuffs(now: number) {
    const { ctx } = this;
    for (const p of this.puffs) {
      const age = now - p.at, k = age / PUFF_SECONDS;
      ctx.fillStyle = `rgba(255,243,214,${0.45 * (1 - k)})`;
      ctx.beginPath(); ctx.arc(p.x + p.vx * age, p.y + p.vy * age, p.r * (1 + k), 0, Math.PI * 2); ctx.fill();
    }
  }

  private drawPopups(now: number) {
    const { ctx } = this;
    this.popups = this.popups.filter(p => now - p.at < 1.1);
    for (const p of this.popups) {
      const t = (now - p.at) / 1.1;
      ctx.globalAlpha = 1 - t * t;
      ctx.fillStyle = p.color; ctx.font = font(38); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.strokeStyle = NIGHT; ctx.lineWidth = 8;
      ctx.strokeText(p.text, p.x, p.y - t * 60); ctx.fillText(p.text, p.x, p.y - t * 60);
    }
    ctx.globalAlpha = 1;
  }

  private guide(y: number, gap: number, size: number, maxWidth: number) {
    const { ctx } = this;
    const colors = { cream: CREAM, blue: TOGETHER, orange: OPPOSITE, brass: '#ffd47a', danger: DANGER };
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.strokeStyle = NIGHT; ctx.lineWidth = 7;
    const lines = HOW_TO_PLAY.flatMap(line => line.text.split('\n').map(text => ({ text, tone: line.tone })));
    lines.forEach((line, i) => {
      ctx.font = font(size);
      const measured = ctx.measureText(line.text).width;
      if (measured > maxWidth) ctx.font = font(size * maxWidth / measured);
      ctx.fillStyle = colors[line.tone];
      ctx.strokeText(line.text, WORLD_W / 2, y + i * gap);
      ctx.fillText(line.text, WORLD_W / 2, y + i * gap);
    });
  }

  private title(flow: Flow, now: number) {
    const { ctx } = this;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = BRASS; ctx.strokeStyle = NIGHT; ctx.lineWidth = 12;
    for (const [text, y] of [['CLOCKTOWER', 300], ['CHORUS', 410]] as const) {
      ctx.font = font(102);
      ctx.strokeText(text, WORLD_W / 2, y); ctx.fillText(text, WORLD_W / 2, y);
    }
    gear(ctx, WORLD_W / 2, 565, 66, now * 0.6, BRASS);
    gear(ctx, WORLD_W / 2 + 88, 630, 36, -now * 1.08, BRASS_DARK);

    ctx.fillStyle = 'rgba(8,6,24,0.88)'; ctx.strokeStyle = BRASS_DARK; ctx.lineWidth = 5;
    roundRect(ctx, 70, 680, WORLD_W - 140, 680, 32); ctx.fill(); ctx.stroke();
    ctx.fillStyle = BRASS; ctx.font = font(36);
    ctx.fillText('HOW TO PLAY', WORLD_W / 2, 735);
    this.guide(800, 55, 38, 820);
    ctx.fillStyle = '#a9a0bd'; ctx.font = font(24);
    ctx.fillText('IN PLAY: H / ? OR ? BUTTON = HELP + PAUSE', WORLD_W / 2, 1315);

    ctx.globalAlpha = 0.55 + 0.45 * Math.sin(now * 4);
    ctx.fillStyle = '#ffd47a'; ctx.font = font(48);
    const prompt = flow.credits.canStart ? 'TAP OR SPACE TO START' : 'PRESS C TO INSERT CREDIT';
    ctx.fillText(prompt, WORLD_W / 2, 1460);
    ctx.globalAlpha = 1;
    if (flow.credits.enabled) {
      ctx.font = font(28); ctx.fillStyle = CREAM;
      ctx.fillText(`CREDITS ${flow.credits.balance}`, WORLD_W / 2, 1530);
    }
  }

  private help() {
    const { ctx } = this;
    ctx.fillStyle = 'rgba(6,4,18,0.78)';
    ctx.fillRect(0, 0, WORLD_W, WORLD_H);
    ctx.fillStyle = 'rgba(14,10,34,0.97)'; ctx.strokeStyle = BRASS; ctx.lineWidth = 6;
    roundRect(ctx, 55, 250, WORLD_W - 110, 1160, 36); ctx.fill(); ctx.stroke();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = BRASS; ctx.font = font(58);
    ctx.fillText('HOW TO PLAY', WORLD_W / 2, 360);
    this.guide(475, 75, 42, 820);
    ctx.fillStyle = '#ffd47a'; ctx.font = font(38);
    ctx.fillText('PAUSED — TAP OR SPACE TO RESUME', WORLD_W / 2, 1250);
    ctx.fillStyle = '#a9a0bd'; ctx.font = font(25);
    ctx.fillText('H / ? TO TOGGLE HELP', WORLD_W / 2, 1320);
  }

  private result(flow: Flow, now: number) {
    const { ctx } = this;
    const sim = flow.sim;
    ctx.fillStyle = 'rgba(6,4,18,0.72)';
    ctx.fillRect(0, 0, WORLD_W, WORLD_H);
    ctx.fillStyle = 'rgba(14,10,34,0.94)'; ctx.strokeStyle = BRASS; ctx.lineWidth = 6;
    roundRect(ctx, RESULT_PANEL.x, RESULT_PANEL.y, RESULT_PANEL.w, RESULT_PANEL.h, 36); ctx.fill(); ctx.stroke();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const clear = flow.phase === 'clear';
    if (clear) {
      // The win finale: gear fireworks from the tower base, a stamp slammed down and a counting tally.
      const fin = finaleFrame(flow.finaleActive ? flow.finaleFor : FINALE_SECONDS, sim.gears);
      // Cached radial halos, blended additively, make the gears glow (per-particle shadowBlur is far too slow).
      ctx.save();
      for (const f of fin.fireworks) {
        const x = f.x * WORLD_W, y = f.y * WORLD_H;
        ctx.globalAlpha = f.alpha;
        ctx.globalCompositeOperation = 'lighter';
        const h = f.r + f.glow;
        ctx.drawImage(this.halo(f.color), x - h, y - h, h * 2, h * 2);
        ctx.globalCompositeOperation = 'source-over';
        if (f.kind !== 'trail') gear(ctx, x, y, f.r, f.rot, f.color);
      }
      ctx.restore();
      if (fin.stamp) {
        ctx.save();
        ctx.translate(WORLD_W / 2, 655); ctx.rotate(-0.06); ctx.scale(fin.stamp.scale, fin.stamp.scale);
        ctx.globalAlpha = fin.stamp.alpha;
        ctx.strokeStyle = '#ffd47a'; ctx.lineWidth = 8;
        roundRect(ctx, -410, -125, 820, 250, 24); ctx.stroke();
        ctx.fillStyle = '#ffd47a'; ctx.strokeStyle = NIGHT; ctx.lineWidth = 12; ctx.font = font(96);
        ['RIGHT ON', 'TIME!'].forEach((t, i) => { ctx.strokeText(t, 0, -55 + i * 110); ctx.fillText(t, 0, -55 + i * 110); });
        ctx.restore();
      }
      ctx.fillStyle = CREAM; ctx.font = font(44);
      ctx.fillText(`GEARS ${fin.tally}/${GEARS_TO_WIN}`, WORLD_W / 2, 880);
    } else {
      const head = sim.strikes >= MAX_STRIKES ? ['THE TOWER', 'FELL SILENT'] : ['MIDNIGHT', 'STRUCK'];
      ctx.fillStyle = DANGER; ctx.strokeStyle = NIGHT; ctx.lineWidth = 12;
      ctx.font = font(96);
      head.forEach((t, i) => { ctx.strokeText(t, WORLD_W / 2, 600 + i * 110); ctx.fillText(t, WORLD_W / 2, 600 + i * 110); });
      ctx.fillStyle = CREAM; ctx.font = font(44);
      ctx.fillText(`GEARS ${sim.gears}/${GEARS_TO_WIN}`, WORLD_W / 2, 880);
    }
    ctx.fillStyle = CREAM; ctx.font = font(44);
    ctx.fillText(`TIME ${sim.time.toFixed(1)}s`, WORLD_W / 2, 950);
    if (flow.finaleActive) {
      if (flow.finaleFor >= FINALE_SKIP_LOCK) {
        ctx.fillStyle = '#a9a0bd'; ctx.font = font(32);
        ctx.fillText('TAP OR SPACE TO SKIP', WORLD_W / 2, 1120);
      }
    } else if (flow.resultFor > OVER_LOCK) {
      ctx.globalAlpha = 0.55 + 0.45 * Math.sin(now * 4);
      ctx.fillStyle = '#ffd47a'; ctx.font = font(48);
      const prompt = flow.credits.canStart ? 'TAP OR SPACE TO RESTART' : 'PRESS C TO INSERT CREDIT';
      ctx.fillText(prompt, WORLD_W / 2, 1120);
      ctx.globalAlpha = 1;
    }
  }
}

function gear(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, rot: number, color: string) {
  ctx.save();
  ctx.translate(x, y); ctx.rotate(rot);
  ctx.fillStyle = color;
  ctx.beginPath();
  const teeth = 8;
  for (let i = 0; i < teeth * 2; i++) {
    const a = (i / (teeth * 2)) * Math.PI * 2;
    const rr = i % 2 ? r * 0.78 : r;
    ctx.lineTo(Math.cos(a - 0.12) * rr, Math.sin(a - 0.12) * rr);
    ctx.lineTo(Math.cos(a + 0.12) * rr, Math.sin(a + 0.12) * rr);
  }
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.beginPath(); ctx.arc(0, 0, r * 0.3, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
