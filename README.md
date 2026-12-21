# Clocktower Chorus

Keep a clocktower's clockwork choir in harmony. Every tap sends one shared winding pulse through the tower, and only the pendulums swinging right at that instant catch it. Canvas 2D drawing and synthesized sound; no external assets.

## Play

- **Tap Space** (or touch) to fire a mainspring pulse. Every clock whose pendulum is **swinging right** (its bob glows and shows a ▶) leaps a little ahead in its swing and refills its energy ring. Clocks swinging left are skipped.
- **Keep holding** for a quarter second after a tap to engage the **governor**: the whole mechanism slows while you hold, but every energy ring drains faster. A hold never fires a second pulse.
- Clocks are joined by links. A **blue parallel-bars** badge means *swing together*; an **orange crossed-bars** badge means *swing opposite*. The gauge under each badge shows the live phase error (needle) against the brass tolerance band.
- A link that stays inside its band for four seconds sings a chord and locks a gear. A live link that drifts out of its band releases one of its gears and costs a strike.
- A clock whose energy runs out stops (one strike) and mutes its links; gears it already helped lock stay locked. The next pulse restarts it swinging right with a two-second reserve, so give it another pulse soon.
- Lock **12 gears** before the midnight hand comes round. Three strikes end the shift.
- Winning plays a short finale; tap or press Space to skip it.
- **C** adds a credit in credit mode (`?credits=1` in the browser, `--credits` on desktop; free play is the default). Each start costs one credit.
- **M** mutes. **F11** toggles fullscreen.
- Desktop only: `--fullscreen` starts fullscreen, **Escape** quits, and **holding C for two seconds** quits (in credit mode the press that starts the hold still adds a credit).

## Develop

Node 22 or newer and npm:

```sh
npm install
npm run dev              # Vite dev server
npm test                 # simulation and flow unit tests (vitest)
npm run typecheck
npm run build            # dist/index.html: one self-contained offline file
npm run electron:start   # desktop window
npm run electron:smoke   # build, launch Electron, real Space start/pulse/governor
npm run test:privacy
npm run test:notices
```

`?test&seed=42` replays the same tower on every run and exposes `window.chorus` for scripted captures. `node scripts/capture.mjs <dev-server-url> <outdir> [width] [height]` plays a shift in installed Chrome with real Space presses chosen by the lookahead helper and saves title, opening, governor, chord, mid-shift, result and restart screenshots.

The simulation (`src/sim.ts`) is pure and deterministic: pendulum phases, the selective pulse, governor, energy, links, gears and strikes. `src/flow.ts` handles title, shift, result and restart; `src/bot.ts` is a greedy lookahead player used by tests and captures; `src/render.ts` draws; `src/main.ts` wires input.

Every push to `main` deploys the web build to GitHub Pages.

Third-party notices ship in `third-party-notices/`.
