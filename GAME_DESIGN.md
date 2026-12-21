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

## Juice and sound (milestone 2)

- Effects follow events only; an idle tower is still. A pulse that catches nothing gets just its click and thump, with no kick, squash or puffs.
- Pulse: ratchet click, spring thump, one rising catch note per caught clock, and a wind-up when it restarts a stopped clock. Caught bobs squash along their rods and puff steam.
- Gear lock: metal clank, latch click, then a chime chord keyed to the link, with steam puffs at the badge. Strike: an inharmonic tower bell tolled once per strike so far, over a low thud.
- Camera kicks (gear lock, strike, catching pulses) move only the tower, never the HUD, and are capped at 14 world px.
- Win finale (6.5 s, skippable with a fresh press after 0.5 s): an original celesta subject, answered by the bassoon at the dominant, with chimes on the bar lines and a C major landing. Glowing gear rockets trail up the tower's outer edges from its base and burst into wide gear rings in the open sky beside the top clock and on the floor below the result card, never over a clock face or the card; RIGHT ON TIME! is stamped down and the gear tally counts up. Every finale voice, including its synth tail, ends inside the 6.5 s; the audio clock pauses while the page is hidden. The result's restart lock starts when the finale ends.

## Later milestones

3 attract mode, high scores, initials · 4 difficulty curve (three-clock clusters, leaking springs, the roaming cuckoo) and bot balance tests · 5 Windows release workflow and media · 6 playtest polish.
