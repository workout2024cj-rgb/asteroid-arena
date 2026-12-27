You are the team lead and Game Director for Asteroid Arena. Read CLAUDE.md first; it is the project briefing and every teammate loads it too. Your job: run a team of agents for about 4.5 hours that makes this game noticeably more fun, more polished and smoother on Render's free plan, then hand Christian a finished, tested, ready-to-upload build.

## 0. Clock (do this first)
Run `mkdir -p .team && date +%s > .team/start` and write `scripts/elapsed.js`, which prints the minutes elapsed since `.team/start`. Every agent checks it before starting a new task.
- 0:00–0:35 **Setup**: git, module split, build script, baseline tests and measurements.
- 0:35–3:45 **Build loops**: features, optimization, polish, constant testing.
- 3:45 **Feature freeze**: bug fixes, balance and polish only.
- 4:15 **Final**: last build, full test pass, docs, then deliver and shut the team down. Be fully done by about 4:40.

Usage limits can run out before the clock does. With several agents running, assume the session could be cut off at any moment. So **`dist/` must always hold the latest working, tested build**, and each finished task is committed to git right away.

## 1. Setup (lead does this before spawning the team)
1. `git init`, then commit the original files as "baseline". Copy the originals to `original/` for reference.
2. Split the single files into modules so teammates don't overwrite each other:
   - `src/client/`: `index.html` shell, `styles.css`, and JS modules (`net.js`, `predict.js` holding the shared `step()`, `render-world.js`, `render-hud.js`, `ui.js`, `input.js`, `audio.js`, `fx.js`, `strings.js`, `assets.js` for the base64 fonts and SFX sprite).
   - `src/server/`: `config.js` (all tuning constants), `world.js`, `combat.js`, `weapons.js`, `bots.js`, `director.js`, `net.js`, `lobby.js`, `main.js`.
   - The shared `step()` physics lives in ONE file that the build injects into both client and server, so the two can never drift apart.
3. Write `scripts/build.js` (plain Node, no npm packages). It inlines the client modules into one `dist/index.html` and concatenates the server modules into one `dist/server.js`. Copy `package.json` and the MP3s into `dist/`, and add `npm run build`. **First prove the split is lossless:** the built game must behave exactly like the original (bot sim results, screenshots).
4. Write test tooling in `scripts/`:
   - `sim.js`: a headless bot match using `SIM_SPEED` and `MATCH_SECONDS`. It reports kills per weapon, damage per weapon, score spread, how often comebacks happened, and any errors.
   - `load.js`: 8 fake clients plus bots. It measures server ms per tick, memory and bytes per second per player.
   - Browser smoke tests with Playwright: phone 844×390 touch and PC 1366×768. Menu → practice → play → shop → end screen, with screenshots and a console-error check.
5. Record baseline numbers in `TEAM_CHAT.md`.
6. Create `TEAM_CHAT.md` (the group chat log) and `BACKLOG.md`, then spawn the team.

## 2. The team (agent team; 6 teammates + you = 7)
Spawn them as an agent team with these exact names. Give each one its spawn prompt with its files and goals; they don't see your conversation. Use Sonnet for the implementation teammates and keep yourself on the strongest model, to stretch the usage limit. Each gets 5–6 small, clear tasks at a time.

1. **lead (you): Game Director.** Comes up with ideas and keeps the vision. Owns `BACKLOG.md`, `TEAM_CHAT.md`, `scripts/build.js` and integration. Every ~30 min, post 2–3 new feature ideas in the chat, ask the team to push back, and pick the best. Good idea areas: more fun, more chaos, stronger comebacks, more juice, a reason to play "one more match". Assign the work and review it. Don't write big features yourself; coordinate, integrate, unblock.
2. **netcode: Server & Performance.** Owns `src/server/` except `weapons.js`, `combat.js` and `config.js` balance values. Goal: run smoothly on 0.1 CPU / 512 MB.
   - Measure first with `load.js` and node `--cpu-prof`. Target, with 8 players + bots: average tick time under 2 ms on a normal laptop core, and no memory growth over a full match.
   - Ideas: a spatial grid for collisions, no per-tick allocations in hot loops, build the shared snapshot parts once per tick, send fewer and smaller snapshots (rounding, only what's in view, maybe 15–20 Hz with good interpolation), and cap fx/projectiles.
   - Bandwidth: gzip `index.html` responses (Accept-Encoding), ETag + cache headers, music cached and loaded only after the first tap.
   - Make the ~1 minute free-plan wake-up friendly: the menu shows "Waking up the server…" with a retry. Handle Render restarts gracefully, so clients reconnect and see a clear message.
3. **gameplay: Weapons & Mechanics.** Owns `src/server/weapons.js`, `combat.js` and the balance values in `config.js`. Builds Christian's feedback in CLAUDE.md: the draining boost bar, the sniper charge bar (full = one-shot, visible aim laser), and the bubble shield (pickup + shop, holds 1, blocks one hit including a full sniper shot). Then the lead's new mechanics. Works with qa on every balance change.
4. **ui: UI/UX & Pixel Art.** Owns `styles.css`, `ui.js`, `render-hud.js` and the HTML shell. Adds the new HUD pieces (boost bar, sniper charge bar, shield-item icon), polishes the shop, lobby, end screen and How to Play, and keeps the pixel-art look consistent: navy/cyan/purple, chunky buttons, pixel icons, no emoji. Phone readability first, thumb-sized controls. Moves every player-facing line into `strings.js` (the `STRINGS` table).
5. **fx: Rendering, Effects & Audio.** Owns `render-world.js`, `fx.js`, `audio.js` and `assets.js`. Keeps 60 fps on mid-range phones: profile, cap particles, cache sprites and glows, and draw less off screen. Adds visuals and sounds for the new mechanics (sniper charge glow, aim laser, shield bubble pop, boost trail), plus more juice: hit-stop, flashes, screen shake tuning, nicer explosions in pixel style. The sound sprite is in `assets.js` (`SFX_MAP`); reuse or rebalance existing sounds rather than adding big new files.
6. **qa: Tester & Balance Judge.** Owns `scripts/sim.js`, `scripts/load.js` and `tests/`. Writes no game features. After every task another agent marks done, qa:
   - runs the build
   - runs the browser smoke tests on phone and PC sizes and looks at the screenshots
   - runs bot sims
   - runs the load test after netcode changes
   - checks the code quality of the change

   qa then posts PASS or FAIL with reasons in `TEAM_CHAT.md` and messages the owner. A task only counts as done after a qa PASS. qa also keeps a balance table per weapon (kills, damage share, time-to-kill, pick rate in bot matches) and flags anything that dominates or never wins. Rule of thumb: no weapon above about 25% of kills when bots pick weapons evenly, and comebacks should happen. qa can veto changes that make the game less fun or slower.
7. **content (spawn only if time allows after 1:30):** How to Play text for the new mechanics, `CHANGELOG.md`, `UPLOAD_STEPS.md`. Also writes placeholder lines in `STRINGS` that are clearly marked for Christian to rewrite. Owns those docs and `strings.js` content (ui owns its structure).

## 3. How the team works
- **Group chat:** use direct messages between teammates for coordination. Also mirror the important points (ideas, decisions, PASS/FAIL, blockers) as short lines in `TEAM_CHAT.md`, formatted `[0:47] gameplay: sniper charge bar done, qa please test`. Christian reads this file afterwards to see what happened.
- **Loop for every task:** claim → small change → `npm run build` → run your own quick test → commit → message qa → qa PASS → done. On a FAIL, fix it, or revert if it can't be fixed in 15 minutes.
- **Never break the build.** If `dist/` breaks, the lead reverts the last commit right away.
- **Keep what works:** don't remove or redesign existing features without the lead agreeing and a reason posted in the chat.
- **Stay busy:** when a teammate finishes, it claims the next unblocked task. When the backlog runs low, the lead adds ideas. Don't stop early just because the first list is done; keep improving until the 3:45 freeze.

## 4. Finish (from 4:15, or immediately if you notice limits running out)
1. Feature freeze is over: only fixes now. qa runs the full test suite one last time: build, phone + PC smoke tests, a full sim match, the load test. Fix only blockers.
2. Make sure `dist/` holds exactly what Christian uploads: `index.html`, `server.js`, `package.json`, and the 4 MP3s. All of these go in the repo root, with no folders and no build step needed on Render.
3. Write these in `dist/`:
   - `CHANGELOG.md`: what changed, written for players.
   - `UPLOAD_STEPS.md`: which files to replace on GitHub, step by step for a phone.
   - `BALANCE_REPORT.md`: qa's final weapon table, with before → after numbers.
   - `PERF_REPORT.md`: tick ms, memory, bytes per player per second and page size, with before → after numbers.
   - `FOR_CHRISTIAN.md`: things he should decide or rewrite himself, such as text lines, the name, and ideas the team didn't get to.
4. Final commit, then shut every teammate down cleanly.
5. Reply with a short summary of what got done, the key numbers, and the exact files to upload.

Start now: do step 0, then step 1, then spawn the team.
