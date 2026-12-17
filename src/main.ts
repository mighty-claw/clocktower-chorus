import { Credits, Flow } from './flow';
import { View } from './render';
import { Sound } from './sound';
import type { SimEvent } from './sim';
import { shouldPulse } from './bot';

const params = new URLSearchParams(location.search);
const requestedSeed = Number(params.get('seed'));
const fixedSeed = params.has('seed') && Number.isFinite(requestedSeed);
const seed = fixedSeed ? requestedSeed >>> 0 : Date.now() >>> 0;

document.body.style.cssText = 'margin:0;background:#07061a;overflow:hidden;touch-action:none;user-select:none';
const canvas = document.querySelector<HTMLCanvasElement>('#game')!;
canvas.style.display = 'block';

const credits = new Credits(params.get('credits') === '1', Number(localStorage.getItem('chorus-credits')));
// A fixed seed replays the same tower on every restart (captures, tests); otherwise each shift is new.
const flow = new Flow(seed, credits, !fixedSeed);
const view = new View(canvas);
const sound = new Sound();
addEventListener('resize', () => view.resize());

const now = () => performance.now() / 1000;
const handle = (events: SimEvent[]) => {
  const t = now();
  for (const e of events) {
    if (e.type === 'pulse') {
      sound.pulse(e.caught.length);
      if (e.restarted.length) sound.restart();
      view.pulse(e.caught, e.restarted, t);
    } else if (e.type === 'chord') {
      sound.chord(e.link);
      view.linkPopup(flow.sim, e.link, 'CHORD!', '#ffe08a', t);
    } else if (e.type === 'release') {
      sound.release();
      view.linkPopup(flow.sim, e.link, 'SLIPPED!', '#ff7a59', t);
    } else if (e.type === 'stop') {
      sound.stop();
      view.clockPopup(flow.sim, e.clock, 'STOPPED!', '#ff7a59', t);
    } else if (e.type === 'clear') sound.clear();
    else if (e.type === 'over') sound.over();
  }
};
const press = (repeat: boolean) => { sound.unlock(); handle(flow.down(repeat)); };
const release = () => handle(flow.up());

addEventListener('keydown', e => {
  if (e.code === 'Space') { e.preventDefault(); press(e.repeat); }
  else if (e.code === 'KeyC') {
    if (credits.down(e.repeat)) { localStorage.setItem('chorus-credits', String(credits.balance)); sound.unlock(); sound.credit(); }
  } else if (e.code === 'KeyM' && !e.repeat) sound.muted = !sound.muted;
  else if (e.code === 'F11') {
    e.preventDefault();
    if (document.fullscreenElement) void document.exitFullscreen();
    else void document.documentElement.requestFullscreen();
  }
});
addEventListener('keyup', e => {
  if (e.code === 'Space') release();
  else if (e.code === 'KeyC') credits.up();
});
canvas.addEventListener('pointerdown', () => press(false));
addEventListener('pointerup', release);
addEventListener('pointercancel', release);
addEventListener('blur', () => { release(); credits.up(); });

let last = 0;
const frame = (ms: number) => {
  const t = ms / 1000;
  const dt = last ? Math.min(0.1, t - last) : 0;
  last = t;
  handle(flow.tick(dt));
  view.draw(flow, now());
  requestAnimationFrame(frame);
};
requestAnimationFrame(frame);

declare global { interface Window { chorus?: { flow: Flow; view: View; sound: Sound; advise: () => boolean } } }
if (params.has('test')) window.chorus = { flow, view, sound, advise: () => shouldPulse(flow.sim) };
