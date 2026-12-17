# Clocktower Chorus: design notes

## Core loop (milestone 1)

- Five clocks stacked in a tall tower, always visible. Each pendulum has its own natural tempo (0.47–0.53 swings per second), so linked clocks slowly drift apart.
- One button. Press = one mainspring pulse, immediately. Pendulums travelling right catch the ratchet: they jump ahead 0.06 of a cycle and regain 0.4 energy. Left-travelling pendulums are bypassed. Each pulse is therefore a selective phase correction set by the live state of the whole tower.
- Holding 0.25 s past the pulse engages the governor: pendulums run at 40% speed, energy drains 1.75× faster. Braking always costs the pulse that started it.
- Energy drains 1/12 per second. At zero a clock stops (strike), its links are muted and re-arm from scratch; already locked gears stay. The next pulse restarts it at centre swinging right with two seconds of reserve.
- Links: together (target phase difference 0) or opposite (0.5), tolerance ±0.12 cycles. Four seconds in band locks a gear (chord). Leaving the band with gears releases one (strike).
- Win: 12 gears before midnight (120 s real time; the governor does not slow the midnight hand). Lose: three strikes or midnight.
- The link network is consistent: there is always an arrangement satisfying every link at once.

## Balance at milestone 1

The greedy lookahead bot (`src/bot.ts`) clears most seeds; tapping on a fixed rhythm almost never does, so reading the tower matters. A deliberate difficulty curve is milestone 4.

## Later milestones

2 juice, sound and an original finale (celesta, chime and bassoon fugue; gear-shaped fireworks from the tower base; RIGHT ON TIME! stamp; counting tally) · 3 attract mode, high scores, initials · 4 difficulty curve (three-clock clusters, leaking springs, the roaming cuckoo) and bot balance tests · 5 Windows release workflow and media · 6 playtest polish.
