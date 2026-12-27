# Asteroid Arena — project briefing (every agent reads this)

Christian's multiplayer 2D top-down space mining + combat game, played with friends on phones (landscape, twin-stick) and PC (WASD + mouse). Up to 8 ships per lobby, joined with a 6-digit code. Matches last 15 minutes. Mine asteroids, haul cargo back to your base to bank points, buy upgrades and weapons with cash, and steal points by killing other players.

## Hosting (hard constraints)
- Hosted on **Render's free web service**: **0.1 CPU, 512 MB RAM**. It spins down after 15 min with no traffic (about a minute to wake) and can restart at any time. The disk is wiped on every restart.
- Christian deploys by uploading files to GitHub (often **from his phone**, via "Add file → Upload files"). Render auto-deploys from `npm start` → `node server.js`.
- **The final deploy must stay simple:** a single `index.html`, a single `server.js`, `package.json`, and the 4 music MP3s, all in the repo root. Only dependency: `ws`. No build step on Render, no extra folders he has to upload.

## Files
- `server.js` (~1,900 lines): Node HTTP + `ws` WebSocket server. Authoritative 20 Hz game loop, bots, lobbies. Serves `index.html`, the icons, the manifest, and `/music-*.mp3` (with range requests; it finds MP3s anywhere in the repo by name). `/music-check` shows which music files it found.
- `index.html` (~2,800 lines, 530 KB): the entire client — HTML, CSS, JS, base64-embedded pixel fonts and an embedded MP3 sound sprite. Canvas rendering.
- `music-menu.mp3`, `music-match.mp3`, `music-final.mp3`, `music-end.mp3`: ElevenLabs chiptune synthwave tracks (menu/lobby, match, final 3 minutes, end screen).

## Networking model (do not break)
- Client-side prediction: inputs carry sequence numbers, and the client reconciles and replays. The `step()` physics function **must stay identical** in `server.js` and `index.html`. It handles boost, ion-disable, map edge, walls and solid asteroids.
- Other ships are drawn 110 ms behind with snapshot interpolation; projectiles are interpolated by id.
- Compact JSON array snapshots: ship arrays `[id,x,y,vx,vy,angle,aim,flags,beamLen,mineT,hull%,shield%,cargo,weaponIdx,charge,droneBits,ownerId]`. Flags: 1 alive, 2 spawn-protected, 4 boost, 16 nebula, 32 disabled, 64 reconnecting. There's a private `me` object, a global `g` every 5 ticks, an `st` server clock, and an `fx` event list.
- Reconnect: a session token lives in localStorage. A dropped player's ship stays for 30 s with shields up, and the `resume` message rejoins it.
- Test env vars: `SIM_SPEED` (speed up the sim), `MATCH_SECONDS` (shorter matches), `PORT`.

## Current features (keep all of them working)
- **Weapons** (buy once, own forever, 2 equipped, swap button). Pulse (free), Scatter, Heat Laser (damage ramps while held on target), Missiles (lock onto the enemy closest to aim; boosting or asteroid line-of-sight breaks the lock), Drones (orbiting, shootable, 20 HP each, rebuild one per 5 s), Chain Lightning (narrow lock cone, blocked by asteroids, 3 jumps), Gravity Well (pull + debris ring + blast), Sniper, Ion (drains shields, disables).
- **Upgrades:** cargo, mining, engines, shields, hull, damage, weapon systems (5 levels).
- **Holo Decoy:** charges you buy or pick up, max 2.
- **Comebacks:** rank-based point stealing (the leader loses more), leader bounty that grows with the lead, catch-up income, revenge bonus (+$250 for killing your last killer), underdog boost (2+ deaths without a kill → +dmg and extra hull), and the final 3 minutes (double score, golden event).
- **Match Director:** ramping events — Double Ore Zone, rare asteroid shower, giant Void Crystal, Resource Rush, cargo freighter, black hole, derelict ship, meteor storm, Final Delivery.
- **Map:** central core holds the rare ore. There's a debris ring, walls and solid asteroids, and your base relocates each time you die (FFA). Turrets defend bases.
- **Modes:** FFA and teams. Bots in 3 difficulties. Practice vs bots. How to Play screen, phone tutorial and PC tutorial.
- **Look:** pixel art. The world is drawn on a low-res canvas and scaled up crisp. Navy + cyan + purple palette, fonts Silkscreen / Press Start 2P / Jersey 10, pixel icons (no emoji), and a heavy pixel gunship sprite tinted per player. CRT scanlines (toggle). Animated title with ships chasing each other.
- **Audio:** Kenney CC0 sound effects packed into one embedded MP3 sprite (`SFX_MAP` holds the offsets), an ElevenLabs chain-lightning crackle, stage-based music with crossfades, and Music + Effects volume sliders. iPhone fixes: `navigator.audioSession` playback plus a silent keep-alive.
- **iPhone:** Safari can't go true fullscreen, so the game supports Add to Home Screen (manifest + apple-touch-icon).

## Christian's open feedback (do these)
1. **Boost should be a bar that drains** while held and refills when released, instead of a cooldown.
2. **Sniper charge bar:** hold to charge, release to fire; damage scales with charge, and full charge is a one-shot kill. Enemies can see a thin aiming laser while you charge.
3. **Bubble shield item:** blocks one hit, even a full sniper shot. Found as a map pickup and sold in the shop; you can hold 1 at a time.
4. Keep checking balance: drones and chain lightning were both too strong before. Nothing should feel like a free kill.
5. Christian will rewrite the game's text lines (kill banners, event alerts) in his own voice, and the game name may change. Keep all player-facing strings in one easy-to-edit `STRINGS` table so he can swap them in one place.

## Rules for everyone
- Work in `src/` (split modules), and `npm run build` bundles them into `dist/index.html` + `dist/server.js`. **Never leave `dist/` broken.** After every completed task, `dist/` must start, load and play.
- **One owner per file.** If you need a change in another agent's file, message the owner.
- Post short updates in `TEAM_CHAT.md` (your name, the time, what you did, what's next). Keep it human-readable; Christian will read it.
- Phones come first: it must hit 60 fps on a mid-range phone, use thumb-sized touch targets, and read clearly on a 390 px-tall landscape screen.
- Don't add paid services, accounts, trackers or external CDNs. Everything must work offline once loaded.
