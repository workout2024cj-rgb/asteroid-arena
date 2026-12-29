# Asteroid Arena: team plan

Status: **approved.** First round running. Party Mode approved as the second round.
This file replaces the older team files (`.team/HOW_WE_WORK.md`, the owner list in `BACKLOG.md`). They stay as history.

## What I found

- **No split needed.** The game is already in 28 separate files under `src/`. `npm run build` turns them into the single `index.html` and `server.js` that Render needs.
- **It runs.** Checked today: it builds, 31 of 31 rule tests pass, and a real browser plays a match on phone size and PC size (60 fps on this machine, not a real phone).
- **First tasks 1, 2 and 3 are already in the game, and on `main`** (the branch I take to be live). Their tests pass:
  - Sniper: hold to charge about 1.3 s, let go to fire, full charge kills in one hit, a tap does nothing.
  - Bubble shield: $400 in the shop or found on the map, hold 1, blocks one whole hit, even a full sniper shot.
  - Boost: a full bar lasts about 1.6 s, refills when released, locks for a moment if you run it dry.
- **Not live yet:** Christian's own words from last round (GET RECKT and friends, Tera's flirty lines, his bot names) and the bigger PC display are finished in `src/` but were never copied to the files Render serves.
- **Found by reading, not yet confirmed in play:** in Teams mode a Blue win probably says "Red wins!".

## File layout

| Place | What it is |
|---|---|
| `src/shared/step.js` | Ship physics, one copy used by both the phone and the server |
| `src/server/` | The server: network, lobbies, match loop, weapons, bots, events |
| `src/client/` | The game in the browser: drawing, menus, controls, sound, words |
| `scripts/`, `tests/` | Build, bot matches, load test, automatic checks |
| `dist/` | The finished build. Only the Leader writes it, after a Judge PASS |
| `index.html`, `server.js` in the main folder | What Render serves from the live branch. Changed only with Christian's OK |
| `team/` | This plan, contracts, chat, dashboard. Never deployed |

## Who owns what (one owner per file)

| Agent | Files |
|---|---|
| **Leader** | `team/PLAN.md`, `team/tasks.json`, `team/dashboard/`, `team/say.js`, `team/status.js`, `scripts/build.js`, `package.json`, `CLAUDE.md`, `dist/`, the live files, all git and servers |
| **Judge** | Nothing in the game. Reads changes, plays, says PASS or FAIL with reasons |
| **UI** | `src/client/`: `cast-ui.js` (new: TV graphics), `index.html`, `styles.css`, `fonts.css`, `ui.js`, `render-hud.js`, `input.js`, `strings.js` |
| **Gameplay** | `src/client/qr.js` (new), `src/server/`: `stats.js` (new), `weapons.js`, `combat.js`, `config.js`, `bots.js`, `shop.js`, `director.js` (map events) |
| **Server** | `src/shared/step.js` (ship movement, must match on phone and server); `src/server/`: `net.js`, `lobby.js`, `main.js`, `world.js`, `util.js`, `assets.js`; `src/client/net.js` |
| **Art** (how things look standing still) | `src/client/`: `art.js` (menu, shop and lobby scenes), `render-world.js` (map, rocks, ships, pickups), `state.js` (ship sprites, icons) |
| **FX** (how things move and hit) | `src/client/`: `cast.js` (new: TV camera and replays), `fx.js` (explosions, beams, trails, shake), `main.js` (drawing order) |
| **Sound** (everything you hear) | `src/client/`: `audio.js` (when and how loud sounds play), `assets.js` (the sound effects); the 4 music files |
| **Tester** | `tests/`, `scripts/` except `build.js`, `team/BUGS.md` |

**Shared files, where people are most likely to collide**

| File | Owner | Others ask for |
|---|---|---|
| `src/client/strings.js` (every word in the game) | UI | New text |
| `src/server/config.js` (prices, damage, timings) | Gameplay | Changed numbers |
| `src/client/state.js` (shared data in the browser) | Art | New shared values |
| `src/client/net.js` and `src/server/net.js` (messages between phone and server) | Server | New messages |
| `src/client/fx.js` (many sounds are started from here) | FX | A sound at a new moment. Sound names it, FX adds the one line |
| `team/CONTRACTS.md` | Leader writes down what two owners agree | |

## Tasks

### First round

One agent, one task. Nobody gets a second task until the first has a Judge PASS and is as good as they can make it.

| # | Owner | Its one task | Done when |
|---|---|---|---|
| 1 | **Gameplay** | **Sniper charge**: check it against Christian's description and make it feel great | Judge has seen a tap, a half charge and a full charge in play. Damage grows with charge, a full charge kills a maxed ship, the target has a fair chance to react |
| 2 | **Server** | **Boost bar**: drains while held, refills when released, smooth on a bad connection | Judge has seen it drain, run dry, lock and refill, and the ship does not jump around at 120 ms lag |
| 3 | **FX** | **Bubble shield**: how it looks, takes a hit and pops | You can tell at a glance who has one. The pop on a full sniper shot is unmistakable. It holds 1, blocks one whole hit, and still runs smoothly on a phone |
| 4 | **UI** | **The three gauges on a phone**: sniper charge, boost, bubble icon | All readable at 844x390 and 667x375 without covering the fight or sitting under a thumb |
| 5 | **Art** | **Bubble shield pickup and shop item**: the pixel art | You recognise it on the map and in the shop without reading a word, and it fits the hangar look |
| 6 | **Sound** | **Sounds for the sniper, boost and bubble**: charge-up, shot, boost start and empty, shield up and pop | You can tell all of them apart with your eyes closed, they cut through a full fight and the music, nothing clips, and they fit the punchy arcade style. No paid sounds without Christian's OK |
| 7 | **Tester** | **Full phone playtest**, menu to rematch | `team/BUGS.md` lists the 10 biggest problems, each with steps and a picture |
| 8 | **Judge** | **Review** everything above | A clear PASS or FAIL with reasons on each |

Bubble shield rules (shop, pickups, blocking) already exist and pass their tests. If FX or Art find a rule problem, Gameplay fixes it after the sniper passes.
### Second round: Party Mode (approved by Christian)

A PC on the TV hosts the party, does not play, and shows the match like a live sports broadcast, with a leaderboard, for the people watching.
The full design is `.team/PARTY_MODE.md`. Its contract (sections 3 and 4) is binding. Its old names map to this team as below; where owners differ, this table wins.
Christian wants the focus here: hand in your first task and start your part right away, without waiting for the verdict. A FAIL is fixed between steps. One part per agent, polished until it passes. Items marked N in the design wait until every must-have has passed.

| # | Owner | Its one part | Design tasks |
|---|---|---|---|
| 8 | **Server** | The TV can host and watch without taking a ship slot; reconnects; what is sent to the TV | "netcode" 1-5. **Do this first, everyone needs it** |
| 9 | **FX** | The automatic camera, instant replays and Play of the match: new `src/client/cast.js`, plus `main.js` and `fxBank` in `fx.js` | "broadcast" 1-6, "fx" 1 |
| 10 | **UI** | Everything written on the TV: QR lobby, scorebug, leaderboard, name strips, end show; the phone side: new `src/client/cast-ui.js` | "ui" 1-6 |
| 11 | **Gameplay** | Match statistics and awards, QR code, room vote: new `src/server/stats.js`, `src/client/qr.js` | "gameplay" 1-3, no overtime |
| 12 | **Art** | Tera at the commentator desk, TV lobby hangar, podium; TV drawing sizes in `state.js` and `render-world.js` | "fx" 2, TV part of `resize()` |
| 13 | **Sound** | Broadcast sounds, what the TV hears, music on the TV and not on every phone | "fx" 3-4 |
| 14 | **Tester** | `tests/party.js`, `tests/tv-smoke.js`, load test with a TV: a whole party, three matches in a row | "judge" 1-2 |
| 15 | **Judge** | Scores the broadcast with section 9 of the design | "judge" 3 |

**Scratched for now** (Christian asked to drop what doesn't need work): overtime, browser speech for Tera, extra slow-motion smoothing, offering to watch when a lobby is full, bots tuned for watching. The room vote stays.

After that I **stop** and give Christian a short summary and how to try it.

### Waiting for Christian's OK, not started

| # | Task | Notes |
|---|---|---|
| 16 | The rest of the 10 problems from the playtest | The two worst confirmed ones ("Red wins!", one-tap Leave match on the death screen) are fixed now by UI, right after the gauges |
| 17 | Put the finished work live | Needs his OK to deploy |

## Rules

1. Edit only files you own. Need something elsewhere? Message the owner with exactly what you need.
2. Shared files have one owner, named above. Nobody else touches them.
3. When two agents' code must connect, agree names and data format in `team/CONTRACTS.md` before coding.
4. One task per agent, polished until it passes, before any new one. Don't start a task that depends on unfinished work.
5. Only the Leader runs git. Work stays on `team-work`. No push to `main` and no deploy without Christian's OK.
6. Only the Leader starts or stops servers. Others use the running ones. The automatic tests start and stop their own short-lived server; that is allowed for Judge and Tester.
7. Done means the Judge said PASS. FAIL goes back to the owner. After 3 FAILs the Leader decides or asks Christian.

**Chat:** post with `team/say.js` when you start, finish, get stuck, disagree or message a teammate. Short, plain English, only real work. Update `team/status.js` when your task, file or status changes.

## How a task moves

To do -> In progress -> With Judge -> Done. The owner messages the Judge, the Judge plays it and reads the change, then answers PASS or FAIL. On PASS the Leader commits it.

## Dashboard

As ordered: `team/dashboard/`, port 4000, 127.0.0.1 only, with group chat, pixel office and task board. Built and checked before anyone is spawned.
**Problem:** this session runs on a cloud computer, so `http://localhost:4000` opens there, not on Christian's. See the question in chat.

### PAUSED: Christian asked to finish Party Mode, upload it and pause all work
Party Mode version 1 is live (main 04c51ed, same build Judge passed). Nothing starts again until Christian says so. Then, in this order:

1. **TRIED AND REVERTED: Christian did not like it (code is in commit 74a9cd9). Ask what felt wrong before trying again.** Snappier aiming and shooting. Causes found by the Leader: your gun is only turned in the 20 Hz tick (`renderMe.aim = me.aim` in main.js), so draw it from the live stick or mouse every frame; and your own shots wait for the server and are drawn 100 to 250 ms in the past, so show muzzle flash, sound and shot at once and keep your own shots in the present. Hits stay decided by the server.
2. **Arcade sounds.** Christian picked version C. Sound makes the rest in that style (charge, full ping, fizzle, big save, the four TV sounds) and puts them in the game.
3. **Small Party Mode notes from Judge and FX:** "Live" sign stays on during replays; green "+points" often repeats the whole score early on; "Shout it out" should say the host presses 1, 2 or 3; supply drop countdown shows twice; radar covers some action; quiet players get little screen time; vote cards hide the replay caption.
4. **Party Mode version 2:** Tera's desk, story strips, Play of the match, big Rejoin button, TV sounds.
5. **Rest of the phone playtest list** (team/BUGS.md): shot while shopping, tutorial shopping with no money, no names in the shop. Holo Decoy never shows its owner's bubble. tests/gameplay-boost.js "full again" is outdated.
Not tested yet: a real phone scanning the code, a real TV, a full 15 minute party on Render, Gun Game on the TV.
