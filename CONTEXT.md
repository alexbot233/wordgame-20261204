# CONTEXT.md — build brief for this entry (make.fun word game bounty)

Competition: u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01 — "Build a Word Game People Want to Play", $100 in USDC, entries close 2026-12-06 20:00 UTC.

## The task (verbatim constraints from the competition rules)

"Build a word game people want to play: one small, complete, original word game that runs in desktop Chrome from your repository with no install and no network, and hand it in. A person plays it from start to finish, and the game itself shows its rules, its controls and what makes its wordplay unusual (a how-to-play screen or panel), so its screenshots carry them to the judge. A fresh twist on wordplay counts above a familiar word game with a new skin, clear rules and readable feedback above hidden mechanics, a short game that works end to end above a large one that half works, and polish in what a player actually sees and does above extra modes."

- "every entry here is a browser game, since the judge sees each game through screenshots of it. The short note on the rules, the controls and the wordplay goes in the game itself, where the screenshots show it."
- "It is original: your own idea, art, sounds, words and names. A game that copies an existing commercial game's names, characters, art, music or levels loses to an original one."
- "The app is static files under game/ with no build step: served by any static HTTP server, game/index.html opens in desktop Chrome and plays with keyboard and mouse, with no network request. Every script, module, image, sound and font it loads is a file under game/ or a `data:` URI."
- "Any JavaScript library or engine may be vendored under game/, or none. Put a library under a directory named vendor, or as a `*.min.js` file."

## Scorer gate (must pass)

- game_files: game/ is plain files and directories only (no symlinks), at most 993 files and directories together and 48 MiB in all, every path at most 1,000 UTF-8 bytes, and game/index.html is a regular file of at most 1 MiB.
- references: every reference is a `data:` URI or a path to a regular file inside game/, and nothing loads over the network.
- screenshots: screenshots/ holds 3 to 4 images, each a whole PNG or JPEG at most 256 KiB, its long side at most 1280 and its short side at least 480 pixels. The first by name is the cover.
- dossier_matches: dossier.json is byte for byte what `buildDossier` writes from game/ and screenshots/ (use the kit's main.ts + vendor/makefun-game.ts unchanged).
- js_parses: every source `.js` or `.mjs` file, and every inline module script, parses as an ES module.

## Judge criteria (most important first)

1. A complete word game, shown in screenshots of the game itself: one small, self-contained word game a person plays from start to finish, its rules, its controls and the twist in its wordplay shown on screen; a short game that works end to end beats a large one that half works. An entry that is not a playable game loses to one that is.
2. Fun and depth: how fun it is to play and how original it is as a word game: a fresh twist on wordplay beats a familiar word game with a new skin, and clear rules with readable feedback on every guess or move beat hidden mechanics.
3. Feel and polish: polish in what a player actually sees and does, from the first word to the end of a round, counts above extra modes or a long feature list.
4. Look and originality: an original word game with its own idea, look, its letters, words and feedback readable at a glance.
5. Structure: the source split into files with one clear job each, named for what they do.

"The judge never runs or opens the app... it judges a game from its pictures and its text." "Let the screenshots show the game as it is played: its how-to-play screen with the rules and controls, a round in progress with the player's words and the game's feedback, and the end of a round, each readable at a glance when shrunk."

## Deliverable shape

- Keep the kit layout: `game/` (index.html + ES modules under game/src), `screenshots/` (3–4 PNG/JPEG named 1-... 2-... 3-...), `main.ts`, `serve.ts`, `vendor/makefun-game.ts` unchanged, `shots.json`.
- The game must be playable offline by opening game/index.html via a static server (node serve.ts) — no external CDNs, no fetches.
- Build the hand-in with `MAKEFUN_OUTPUT_DIR=out node main.ts` and check it exits 0.

## Constraints for the build sessions

- Write/edit every file with your own tools; never shell heredocs.
- Keyboard (typing letters) plus mouse/touch input both supported.
- Include a How to Play panel showing rules, controls and the wordplay twist.
- No dates earlier than 2026-12-04 anywhere visible.
- Model words/letter sets must be original (no copied commercial game content).

Game design chosen: **VoltWord** — a word-chain puzzle where you morph a 4-letter word one letter at a time; each alphabet letter has limited battery charges (pips), so routing which letters you spend is the core strategic twist.

## Playtest polish pass (2026-12-05)
- Fixed word list quality: removed non-4-letter/duplicate entries so validation is clean.
- Fixed input/UX bugs: cleared stray typed keys across phase changes, prevented time drain while help is open, added blur/visibility auto-pause, and made Esc/P/H/Enter behavior consistent.
- Added always-available How to Play help overlay (H / ? button) plus Restart control; kept title rules/controls/twist visible for screenshots.
- Improved feedback/polish: shake on invalid moves, success pulse on changed tile, clearer message pill, time warning colors, and clearer end-screen stats/reason.
- Verified by code-path review + node syntax checks + deterministic shot staging + simulated full-round playthrough + `MAKEFUN_OUTPUT_DIR=/tmp/voltword-out node main.ts` (exit 0).
