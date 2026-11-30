[![make.fun · best-survival-game-20261130-2200](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![rank](https://make.fun/badge/best-survival-game-20261130-2200/ALENSALIM/best-survival-game-20261130/rank.svg)](https://make.fun/bounty/best-survival-game-20261130-2200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![reward](https://make.fun/badge/best-survival-game-20261130-2200/ALENSALIM/best-survival-game-20261130/reward.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)

An entry for the [make.fun "Make the best survival game" bounty](https://make.fun/bounty/best-survival-game-20261130-2200) — $100 in USDC shared by the top 50.

# Hearthlight Hollow

A complete original 2D survival game for the make.fun bounty
`best-survival-game-20261130-2200`. It runs in a desktop browser from static
files with no network request, played with keyboard and mouse.

**The game:** Wren, a young wayfinder in a moss-green cloak with a brass
lantern, is stranded in Mossfen Hollow — a misty valley at the edge of a dying
forest. Gather wood, stone, berries and fibre by day, build a campfire and a
lean-to shelter before dark, eat to stay fed, and survive the cold nights when
the Gloomhounds come out of the treeline. A full day lasts 120 seconds
(75 s day, 45 s night). Health, hunger and cold are all real: starving drains
health, freezing at night away from fire drains health, and a wolf bite deals
15 damage. Build a campfire (5 wood + 3 stone) to light the night, cook
mushrooms and keep the wolves at bay; sleep in the lean-to to heal and skip to
dawn.

**Controls:** A/D or ←/→ walk, Shift run, Space/W jump, E gather or chop
(or click a tree, bush, boulder or log), Q eat the selected food, 1–6 choose a
hotbar slot, B build menu (1–4 pick campfire, lean-to, torch, stone hatchet),
F swing torch/hatchet, T plant a torch, E under the lean-to at night to sleep,
P pause, M mute, R restart, Enter to start.

**Tech:** plain canvas JavaScript (no library) over a seeded procedural valley
— rolling mossy hills, a still pond, pines and birches, berry bushes, boulders
and fallen logs, parallax pine ridges fading into mist, a full day/night cycle
with sun/moon dial, warm firelight pools in the dark, and WebAudio-synthesised
sound (chop, clink, pluck, crackle, growl, chime, drone).

**Play it:** serve `game/` with `node serve.ts` and open http://localhost:8080,
or open `game/index.html` from any static server.

**Screenshots:** deterministic renders from the running game —
`?shot=start|gather|build|night&seed=1` — listed in `shots.json`.
