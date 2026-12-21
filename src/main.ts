import { Credits, Flow } from './flow';
import { View } from './render';
import { Sound } from './sound';
import type { SimEvent } from './sim';
import { shouldPulse } from './bot';
import { juiceFor } from './juice';
import { FinaleLifecycle } from './finaleLifecycle';

const params = new URLSearchParams(location.search);
const requestedSeed = Number(params.get('seed'));
const fixedSeed = Boolean(params.get('seed')) && Number.isFinite(requestedSeed);
const seed = fixedSeed ? requestedSeed >>> 0 : Date.now() >>> 0;

document.body.style.cssText = 'margin:0;background:#07061a;overflow:hidden;touch-action:none;user-select:none';
const canvas = document.querySelector<HTMLCanvasElement>('#game')!;
const helpButton = document.querySelector<HTMLButtonElement>('#help')!;
canvas.style.display = 'block';
helpButton.style.cssText = [
  'position:fixed', 'top:max(12px,env(safe-area-inset-top))', 'right:max(12px,env(safe-area-inset-right))',
  'width:52px', 'height:52px', 'z-index:2', 'border:3px solid #e2b45a', 'border-radius:50%',
  'background:rgba(11,10,28,.92)', 'color:#fff3d6', 'font:900 28px system-ui,sans-serif',
  'line-height:1', 'cursor:pointer', 'touch-action:manipulation', 'box-shadow:0 0 18px rgba(226,180,90,.35)',
].join(';');

const saveCredits = (balance: number) => localStorage.setItem('chorus-credits', String(balance));
const credits = new Credits(params.get('credits') === '1', Number(localStorage.getItem('chorus-credits')), saveCredits);
// A fixed seed replays the same tower on every restart (captures, tests); otherwise each shift is new.
const flow = new Flow(seed, credits, !fixedSeed);
const view = new View(canvas);
const sound = new Sound();
addEventListener('resize', () => view.resize());

const now = () => performance.now() / 1000;
const finale = new FinaleLifecycle({ start: () => sound.finale(), tally: n => sound.tally(n) });
const handle = (events: SimEvent[]) => {
  const t = now();
  for (const e of events) {
    finale.event(e);
    view.juice(flow.sim, juiceFor(e), t);
    if (e.type === 'pulse') {
      sound.pulse(e.caught.length, e.restarted.length);
      view.pulse(e.caught, e.restarted, t);
    } else if (e.type === 'chord') {
      sound.gearLock(e.link);
      view.linkPopup(flow.sim, e.link, 'CHORD!', '#ffe08a', t);
    } else if (e.type === 'release') {
      sound.release();
      view.linkPopup(flow.sim, e.link, 'SLIPPED!', '#ff7a59', t);
    } else if (e.type === 'stop') {
      sound.stop();
      view.clockPopup(flow.sim, e.clock, 'STOPPED!', '#ff7a59', t);
    } else if (e.type === 'strike') sound.strike(e.strikes);
    else if (e.type === 'over') sound.over();
  }
};
// Space and the pointer are separate holds; the button is up only when neither is held.
const held = { key: false, pointer: false };
const press = (source: keyof typeof held, repeat: boolean) => {
  held[source] = true;
  sound.unlock();
  handle(flow.down(repeat));
  // A skip takes effect now, not on the next frame.
  finale.follow(flow);
};
const release = (source: keyof typeof held) => {
  held[source] = false;
  if (!held.key && !held.pointer) handle(flow.up());
};
const toggleHelp = () => {
  const open = flow.toggleHelp();
  if (open) held.key = held.pointer = false;
  helpButton.blur();
};

addEventListener('keydown', e => {
  if (e.code === 'Space') {
    e.preventDefault();
    if (flow.helpOpen) { if (!e.repeat) toggleHelp(); }
    else press('key', e.repeat);
  } else if ((e.code === 'KeyH' || e.code === 'Slash') && !e.repeat && flow.phase === 'play') {
    e.preventDefault();
    toggleHelp();
  } else if (e.code === 'KeyC') {
    if (credits.down(e.repeat)) { sound.unlock(); sound.credit(); }
  } else if (e.code === 'KeyM' && !e.repeat) sound.muted = !sound.muted;
  else if (e.code === 'F11') {
    e.preventDefault();
    if (document.fullscreenElement) void document.exitFullscreen();
    else void document.documentElement.requestFullscreen();
  }
});
addEventListener('keyup', e => {
  if (e.code === 'Space') release('key');
  else if (e.code === 'KeyC') credits.up();
});
canvas.addEventListener('pointerdown', () => {
  if (flow.helpOpen) toggleHelp();
  else press('pointer', false);
});
helpButton.addEventListener('click', () => { sound.unlock(); toggleHelp(); });
addEventListener('pointerup', () => release('pointer'));
addEventListener('pointercancel', () => release('pointer'));
addEventListener('blur', () => { held.key = held.pointer = false; handle(flow.up()); credits.up(); });
// Frames stop while the page is hidden, so pause the audio clock too: the finale music stays in step with its visuals.
document.addEventListener('visibilitychange', () => sound.setHidden(document.hidden));

let last = 0;
const frame = (ms: number) => {
  const t = ms / 1000;
  const dt = last ? Math.min(0.1, t - last) : 0;
  last = t;
  handle(flow.tick(dt));
  finale.follow(flow);
  helpButton.hidden = flow.phase !== 'play';
  helpButton.textContent = flow.helpOpen ? '×' : '?';
  helpButton.setAttribute('aria-label', flow.helpOpen ? 'Resume game' : 'Pause and show how to play');
  helpButton.setAttribute('aria-pressed', String(flow.helpOpen));
  view.draw(flow, now());
  requestAnimationFrame(frame);
};
requestAnimationFrame(frame);

declare global { interface Window { chorus?: { flow: Flow; view: View; sound: Sound; advise: () => boolean } } }
if (params.has('test')) window.chorus = { flow, view, sound, advise: () => shouldPulse(flow.sim) };
