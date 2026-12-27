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
