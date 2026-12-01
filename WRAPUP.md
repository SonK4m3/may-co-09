# WRAPUP — MÁY CỜ 09, V6

Deadline: 02:52 on 2026-12-02, 60 minutes from the call. Finished with about 40 minutes to spare.

## Works
The one path: **a player opens the paper, picks a champion in LUẬT, plays a turn, sees the passive line on the tape and the board answer, finishes the match, and the profile records it.**

Run command: `node server.mjs`, open `http://127.0.0.1:4320` (or the port in `PORT`). Offline only: `node serve.mjs`.

Evidence:
- Clean detached checkout at `986cbac` (`git worktree add --detach`), no dependencies to install: `node --test` reads 129 tests, 129 pass, 0 fail.
- The same clean checkout served the path: champion MẮT THẦN picked on the sheet, a `.strip--champion` line on the tape, the match played to its end, `mayco09.profile` reads `matches: 1`, no page errors.
- Screenshots: `.100x/shots/wrapup-path.png` (real folder), `.100x/shots/wrapup-persist.png` (a reload keeps champion, theme and mode).
- Settings persistence was broken and is fixed in `986cbac`: the browser now reads and saves `mayco09.settings` through the raw store. Before the fix, choices survived only until reload.

What also works, checked by running: both boards (3x3 and 10x10), the twenty powers in two families, six champions with their passives, the profile panel, and the two-tab room with champion picks before the host starts the match.

## Cut
Nothing was cut. The visible surface has no dead button or empty screen left; the only repair made in this window was the settings write/read above, because a paper that forgets your champion and theme reads as broken.

## Known problems
- The 10x10 board has small keys on a phone (measured 406 weak tap targets, 0 broken) — a hundred cells cannot be 44 px each on one screen.
- The online room needs `node server.mjs`; on Render free the service sleeps after about 15 minutes and loses rooms in RAM.
- The V6 review was a solo self-review: no other model looked at it.
- The champion balance was measured on random players (25 seeded matches per ordered pairing), not on strong players.

## Left to do, in order
1. Re-run `100x finish` (or `100x-judge`) on a normal run with a second-model judge before calling V6 externally reviewed.
2. If the 10x10 gets real use, enlarge the keys with a horizontal board scroller or a smaller 10x10 cell face.
3. Next features, in the owner's order: save a match in progress, a per-day results board, 2–4 player rooms.

## Time
Deadline 02:52, finished at 02:10, about 40 minutes spare (more than the 10 percent the skill asks for).
