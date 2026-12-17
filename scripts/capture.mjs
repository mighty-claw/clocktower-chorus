import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';

// Run against npm run dev: node scripts/capture.mjs [url] [outdir] [width] [height]
// Plays ?test&seed=42 with real Space presses chosen by the lookahead helper, and saves
// title, opening, governor, chord, mid-shift, result and restart screenshots.
const origin = process.argv[2] ?? process.env.CHORUS_URL ?? 'http://127.0.0.1:5173';
const outdir = path.resolve(process.argv[3] ?? 'docs/media');
const width = Number(process.argv[4] ?? 1050), height = Number(process.argv[5] ?? 1680);
const browser = await chromium.launch({ headless: true, channel: process.env.CHORUS_CHANNEL ?? 'chrome' });
try {
  await mkdir(outdir, { recursive: true });
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
  const failures = [];
  page.on('pageerror', e => failures.push(e.message));
  page.on('console', msg => { if (msg.type() === 'error') failures.push(msg.text()); });
  await page.goto(`${origin}/?test&seed=42`);
  await page.waitForFunction(() => window.chorus?.flow);
  const shot = async name => {
    const file = path.join(outdir, `${name}-${width}x${height}.png`);
    await page.screenshot({ path: file });
    console.log(file);
  };
  const state = () => page.evaluate(() => {
    const { flow } = window.chorus;
    return { phase: flow.phase, gears: flow.sim.gears, strikes: flow.sim.strikes, time: flow.sim.time,
      pulses: flow.sim.pulses, governor: flow.sim.governor, inBand: flow.sim.links.filter(l => l.inBand).length };
  });
  const until = (fn, arg) => page.waitForFunction(fn, arg, { timeout: 30_000, polling: 'raf' });
  await page.waitForTimeout(400);
  await shot('title');
  await page.keyboard.press('Space');
  await until(() => window.chorus.flow.phase === 'play');
  await page.waitForTimeout(700);
  await shot('opening');

  // Hold once to show the governor; the press itself is a real pulse.
  await page.keyboard.down('Space');
  await until(() => window.chorus.flow.sim.governor);
  await page.waitForTimeout(250);
  await shot('governor');
  await page.keyboard.up('Space');
  assert.equal((await state()).pulses, 1, 'holding fires exactly one pulse');

  let chordShot = false, midShot = false, lastGears = 0;
  while ((await state()).phase === 'play') {
    if (await page.evaluate(() => window.chorus.advise())) {
      await page.keyboard.down('Space');
      await page.waitForTimeout(40);
      await page.keyboard.up('Space');
    }
    await page.waitForTimeout(60);
    const s = await state();
    if (s.phase !== 'play') break;
    if (!chordShot && s.gears > lastGears) { await page.waitForTimeout(150); await shot('chord'); chordShot = true; }
    if (!midShot && s.gears >= 6 && s.inBand >= 2) { await shot('midshift'); midShot = true; }
    lastGears = s.gears;
  }
  const end = await state();
  console.log(`shift ended: ${JSON.stringify(end)}`);
  assert.ok(chordShot, 'at least one chord locked a gear');
  await page.waitForTimeout(1400);
  await shot('result');
  await page.keyboard.press('Space');
  await until(() => window.chorus.flow.phase === 'play');
  const fresh = await state();
  assert.deepEqual([fresh.gears, fresh.strikes, fresh.pulses], [0, 0, 0]);
  await page.waitForTimeout(500);
  await shot('restart');
  assert.deepEqual(failures, []);
  console.log(`capture ${width}x${height}: ok, result=${end.phase}, errors=0`);
} finally { await browser.close(); }
