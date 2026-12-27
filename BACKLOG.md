# Backlog

Owner in brackets. A task is done only after qa posts PASS.

## File owners (one owner per file; message the owner if you need a change)
- **gameplay**: src/shared/step.js, src/server/{weapons,combat,config,bots,shop}.js
- **netcode**: src/server/{net,lobby,world,main,director,util,assets}.js, src/client/net.js (sockets, snapshots, prediction)
- **ui**: src/client/{index.html,styles.css,fonts.css,ui.js,render-hud.js,input.js,strings.js}
- **fx**: src/client/{render-world,fx,audio,assets,main,state}.js
- **qa**: tests/, scripts/{sim,load,release,lossless}.js, scripts/lib/, dist/ (only through scripts/release.js)
- **lead**: scripts/build.js, BACKLOG.md, package.json

## Agreed message formats (so server and client can be built at the same time)
### A. Boost bar
- `step()` state: `s.en` 0..1 (boost energy, starts full) and `s.bl` (1 = ran empty, locked until en >= 0.25). `inp.b` = 1 while HELD.
- `s.boostT` stays as "boosting right now" (> 0) because missiles, flags and drawing read it. `boostCd` goes away.
- About 1.6 s of full boost; refill about 4 s after a short pause. Ion-disabled ships can't boost.
- `me` gets `en` (3 decimals) and `bl`; `bc` is removed, `bt` stays.
### B. Sniper charge
- Fire input held (aim length >= 0.7) charges; `p.charge` 0..1 over about 1.3 s; letting go fires. Below 0.15 = fizzle, no shot.
- IMPORTANT: on release a phone sends ax=ay=0, so aim snaps to the ship's nose. The server must fire along the last aim from while the stick was held.
- Damage grows with charge. Full charge (>= 0.99) destroys any ship in one hit, unless a bubble shield is up. Long cooldown after.
- While charging `beamLen` in the ship array = distance to the first thing the ray hits; ship weaponIdx 5 with charge > 0 and beamLen > 0 means "draw the thin aim laser". Everyone sees it.
- fx: `['sn', x1, y1, x2, y2, ownerId, power]` with power 0..10 (10 = full).
### C. Bubble shield
- `p.bub` 0/1, hold max 1. Always on once you have it (no button). Blocks one hit completely, even a full sniper shot, then pops.
- After it pops the ship ignores damage for 0.35 s, so one shotgun blast or missile salvo counts as one hit. Black hole and map damage ignore it.
- Ship flag **128** = bubble up. `me.bb` = 0/1.
- fx: `['bp', x, y, victimId, attackerId]` when it pops.
- Shop: `{t:'buy', b:1}`, price BUBBLE.price in config (start at $400). Lost on death.
- Map pickup: `pk` entries become `[id, x, y, kind]`, kind 0 = decoy, 1 = bubble, 2 = overcharge (see D). fx `['pk', playerId, kind]`.
### D. Supply drop (new event, type 'supply', added to the END of EVENT_TYPES on both sides)
- A pod is announced 10 s ahead and lands at a spot between bases. Hold the zone alone for 4 s to crack it open (contested = paused).
- Reward: cash + bubble + **Overcharge** (12 s: fire rate x1.4 and boost doesn't drain). Ship flag **256** = overcharged. Progress in g: `sp: [x, y, r, progress 0..100, holderId]`.
### E. Kill feed with weapons
- fx `['k', killerId, victimId, weaponIdx]`, weaponIdx -1 = world, -2 = turret.
### F. Emotes
- Client `{t:'em', e:0..5}`, max 1 per 2 s. Server fx `['em', playerId, e]`. Client shows a pixel speech bubble over the ship. Texts live in STRINGS.
### G. Match twist (lobby option, host picks: off / random / one of the list)
- Client `{t:'twist', k}`, lobby message gets `tw`, `world` message gets `tw`. Keys: 'none','random','turbo' (boost refills 2x), 'glass' (all damage x1.6), 'rich' (ore value x1.5, more events), 'heavy' (gravity pulls toward the core), 'storm' (meteor storms all match).

### H. Match length (Christian asked for this)
- Host picks 5, 10, 15 or 20 minutes in the lobby. Client `{t:'len', m:5|10|15|20}`; lobby message gets `len`; the client remembers the last choice. Everyone in the lobby sees it.
- Server keeps `l.dur` (seconds) per lobby. EVERYTHING that uses MATCH_SECONDS during a match reads `l.dur` instead; the env var stays as the test override/default. `world.dur` already tells the client.
- Director times and event gaps scale with `l.dur / 900`. Final phase = `min(180, 20% of the match)` and is sent as `g.fin`; texts must not say "3 minutes" when it is 60 s.
- Short matches must still reach the fun part: 5 min starts with $800 and 1.8x cash income, 10 min $300 and 1.3x (cash only, not points). Tune with sims.
### I. Three new weapons (Christian asked), added to the END of WEAPON_IDS and the client list, same order
- 9 `mines` **Mine Layer** ($1,500): fire drops a mine behind you, max 4 out. Arms after 1 s, blinks and beeps, triggers when an enemy is close, short fuse so a fast pilot can escape. Can be shot. Great for guarding a base or being chased. Projectile kind 'n'.
- 10 `ricochet` **Ricochet Disc** ($1,900): a spinning disc that bounces off asteroids and walls up to 4 times and hits harder after each bounce. Trick shots around cover. Projectile kind 'r'.
- 11 `harpoon` **Harpoon** ($2,300): hooks a ship, reels it toward you and siphons its cargo into your hold while attached (max 2.5 s). Boosting for a moment, or a rock in between, snaps the line. Low damage, big piracy. Bubble blocks it. Projectile kind 'k'; attached line in the ship fx `['hk', ownerId, targetId]` each time it attaches and `['hx', ownerId, why]` when it ends (why 0 = time, 1 = snapped).
- Append new kinds to the END of PROJ_KINDS on both sides.
### J. Boss: Alien Mothership (event type 'boss', after 'supply' in EVENT_TYPES)
- Once per match at about 55% of the time, drifts through the middle, telegraphed attacks (aimed volleys and a slow ring of shots with gaps). Everyone gets cash and points for their share of the damage; the finishing blow gets a bubble + overcharge. Reuses the freighter slot (`fr` kind 2). It must be worth teaming up for and tempting to backstab.
### K. Base heist
- Stay inside an enemy base for 4 s (the turret starts at 3 s) with the owner not home: steal 4% of their points and $150. Loud alarm for the owner. Same base can't be robbed again for 60 s, and nobody can rob the last-place player. fx `['ht', thiefId, ownerId, points]`.
### L. Contracts (small personal missions)
- One at a time, new one 8 s after finishing: "Mine 60 ore", "Destroy a ship with your second weapon", "Bank 500 in one trip", "Rob a base", "Hit 5 shots in a row"... Pays $150-400. `me.ct` = [key, have, need, reward] only when it changes; fx `['cd', playerId, key, reward]`.
### M. Streaks
- 3 kills without dying = ON FIRE (flame trail for all to see), 5 = WANTED (marked on everyone's map, bounty +$400). Never a power boost for the player who is already winning. Ship flag **512** = on fire, **1024** = wanted.
### N. Rematch
- End screen: everyone can tap "Rematch"; `{t:'re'}`, lobby/end message gets `re: [ids]`. When all humans tapped, or the host presses Play again, the next match starts in the same lobby.

## Tasks
### netcode
1. gzip/brotli page + ETag + cache headers (compress once at startup, not per request); music cached, range requests keep working
2. Bandwidth: under 14 KB/s per player (now 26) without worse feel
3. Friendly wake-up: menu shows "Waking up the server..." with retries and backoff; clean message + reconnect after a Render restart (SIGTERM tells clients)
4. Hot loop cleanup: fewer allocations, spatial grid only if a profile says it helps
5. Server side of E (with gameplay), F, G and D (director.js)
6. Reconnect edge cases, bad/hostile input checks, idle lobbies cleaned up, no growth over a match
### gameplay
1. A. Boost bar (step.js, applyStats, bots) - with ui and netcode
2. B. Sniper charge - with fx and ui
3. C. Bubble shield - with fx and ui
4. Balance pass 1: drones get 2.1x their fair share of kills, ion 0.24x, sniper 0.5x. Aim for 0.6-1.4 each. No free kills.
5. Overcharge effect + D rewards, twist effects
6. Bots: use the boost bar, charge the sniper, buy bubbles, dodge the aim laser, feel less robotic
### ui
1. Phone menu: "join with a code" is cut off below the screen on 844x390; everything important must fit without scrolling
2. strings.js: one STRINGS table with every player-facing line
3. HUD: boost bar (on/around the boost button on phones), hold-to-boost input, sniper charge bar near the crosshair/right stick, bubble icon
4. Shop on phones: all 7 upgrades visible without scrolling, bubble shield + decoy in an Items section
5. Emote button + wheel, kill feed with weapon icons, end screen polish
6. Pilot career (localStorage only): XP, level, personal bests, shown on menu and end screen - the "one more match" hook
### fx
1. Profile with CPU throttling, cap particles, cache sprites/glows, cull off-screen
2. Sniper charge glow + aim laser + big full-charge shot
3. Bubble shield on ships + pop, boost trail while energy drains
4. Nicer pixel explosions, hit-stop, flashes, shake tuning
5. Overlapping name tags / "REVENGE" marker / health bars readable
6. Supply drop pod, overcharge aura, emote bubbles
### qa
1. Gate every task with scripts/release.js, look at the screenshots, post PASS/FAIL
2. Unit-style tests in tests/ for step(), sniper release aim, bubble, reconnect; duel table (time to kill per weapon pair)
3. Balance table per release in TEAM_CHAT.md
4. Prediction check: client-side replay matches the server (no rubber-banding) with fake 120 ms lag

## Round 2: Christian's request at 0:16 (after your current task, before the older low-priority items)
Order: H match length, I weapons, M streaks, J boss, K heist, L contracts, N rematch.
- **netcode**: H server side (l.dur everywhere, lobby), J event/movement, N, plus fields for I-M. New projectiles must not raise bandwidth much.
- **gameplay**: I weapons one at a time (mines, ricochet, harpoon), each with bots, a test and a sim; H economy; J attacks and rewards; K; L; M. Balance all 12 weapons together.
- **ui**: H + twist pickers in the lobby; 12 weapons in the shop on a phone; icons and texts; L contract line, K alarm, M wanted marker, N button; How to Play stays short.
- **fx**: visuals and sounds for I (mine blink, disc spin and sparks, harpoon line), J mothership, K alarm, M flames. Reuse sounds.
- **qa**: matches of 5, 10, 15 and 20 minutes all start, ramp up, reach the final phase and end; new weapons in the sim, duel and smoke tests; veto anything unfair.

## Round 3 (lead, 0:30). Formats first, then who does what
### O. New mode: Gun Game (`mode: 'gun'`, third button next to Free-for-All and Teams)
- Everyone starts with the same weapon. Every kill moves you to the next weapon in a fixed order (12 steps, easy weapons first, Pulse last as the final kill). First player to get a kill with every weapon wins at once; otherwise the highest step at time-up wins.
- No shop, no banking, no cargo loss: spawn with a level-2 ship, respawn 2 s, bases only as spawn points without turrets, smaller play area feel (spawn nearer the middle). Dying to the player in last place sends you back one step.
- Score = steps, so leaderboard, end screen and `lb` keep working. `me.gs` = [step, total, nextWeaponIdx]. Default length 10 min. Supply drops, bubbles, mines on the map stay; heists and contracts off. Bots play it.
### P. More items (the Items tab is half empty)
- **Cargo Insurance** $250, hold 1: when you die you keep half your cargo's value as cash. `{t:'buy', i:1}`, `me.ins`.
- **Warp Home** $350, hold 1, button only shown when owned and away from base: stand by for 2 s (visible to everyone, being hit cancels it), then you jump to your base with your cargo. `{t:'wh'}`, `me.wh`, `me.wt` = time left, fx `['wp', playerId, x, y, stage]`.
### Q. Volatile asteroids
- About 6 on the map, glowing cracks. Shots damage them; they blow up (radius ~170, hurts everyone, chains to other volatile rocks and mines) and leave a few ore chunks. Can't be mined. Kill credit goes to whoever set it off. They come back elsewhere after 40 s. New asteroid type at the END of the type lists.
### R. Ship looks you unlock with career levels
- Trail and paint patterns (stripes, camo, circuit, gold, void...) unlocked by level, picked on the menu. Client sends `sk: [paint, trail]` (small ints, server clamps) with create/join, everyone sees them. Looks only, no advantage. No accounts: level stays on the device.

### Who
- **gameplay**: finish balancing all 12, then O rules, P, Q damage. **netcode**: O lobby/world/end parts, P/Q/R wire, Q in world.js. **ui**: polish list below, O and R menus, P. **fx**: Q, R, P warp effect, boss polish. **qa**: gate, plus a "feel" review: play each length and mode with bots and report what is confusing, unfair or boring.
### Polish seen in lead's screenshots (ui)
- "YOU ARE WANTED" is big and permanent: show it big for 2 s, then a small icon near the health bar. Same rule for every status text.
- Heist: show a progress bar for the robbery, and a clear "ROBBING..." state.
- Never more than 2 centre-screen texts at the same time; queue the rest.
- Stick hint labels ("DRAG HERE", "PUSH TO EDGE") disappear for good once the player has used the stick.
- Items tab: use the free space for the two new items; weapon cards could show small stat bars (damage, range, speed).

## Round 4 (lead, 0:37): features are closed, now make it excellent
No new mechanics from here on unless Christian asks. Fix, simplify, tune, test.
- **ui**: How to Play as 4 short pages with pictures/icons (Basics, Fighting, Shop and items, Events and modes), nothing cut off on a phone; the first-match tutorial teaches only fly, shoot, mine, bank, shop, one thing at a time and by doing it; Gun Game shows no cash, bounty or home texts; check every screen at 667x375, 844x390, 932x430 with iPhone safe areas (notch left and right), 1366x768 and 1920x1080; long player names; Teams mode screens.
- **fx**: ON FIRE flames must trail behind the ship and never hide it; hit marks must not draw over the kill banner; own ship always readable in a big fight; measure loudness of every sound (decode the sprite, apply the pitch and volume used in play) so nothing is painfully loud, clips when stacked, or is inaudible; page weight; frame time on a quiet machine with qa.
- **gameplay**: hit the targets from the feel review; Gun Game length (target 6-10 min with 4-8 ships) and weapon order; Teams balance; bots in Easy must be beatable by a beginner, Hard a challenge; tidy config.js so Christian can tune it.
- **netcode**: bad-network feel (150-250 ms, 5% loss bursts, wifi to mobile switch), joining mid-match in every mode, host leaving in lobby/match/end screen, tab in background on phones, soak test.
- **qa**: hunt bugs like a mean player, full regression per release, every combination of mode x length x twist, real browser with 2-3 clients in one lobby.
