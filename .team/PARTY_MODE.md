# Party Mode: spec for this round

Working title on screen: **Hangar TV**. A PC plugged into the TV hosts the party, does not play, and broadcasts the match.
This file overrides BACKLOG.md for this round: owners (5), contract (3, 4), tasks (6). If something here is wrong or missing, message `director`; don't invent a second format.

## 1. What we are making

**The one idea: the TV knows things the players don't.** The room sees the thief in Sam's base, the sniper lining up on Alex, the pilot limping home with $900 on board, a few seconds before the player does. That is what makes people shout at a TV. When two features compete, build the one that shows danger *before* it lands.

Five moments we build for, in this order: (1) somebody about to be shot, robbed or caught, (2) a big haul racing home, (3) the lead changing, (4) the kill, then its replay, (5) the last 30 seconds.

The look: a scrappy TV station run out of the hangar. Steel plate, hazard stripe, paper strips, tape. **Tera the toad is the commentator**, headset on, at a crate desk in the corner. She pops up when there is something to say, then leaves. Not neon, not glass, no fake ESPN gradients.

### The party, step by step
1. **PC, menu.** A new note on the cork board: "TV mode". Shown when the shorter window side is >= 500 px (so never on phones). `/?tv=1` opens it directly. It asks one thing: **Start a party** (big plate) or **Show a running game** (6-digit code). That click also unlocks sound; go fullscreen and keep the screen awake.
2. **TV lobby.** Left third: paper ticket with a QR code (at least 300 px at 1080p), the code in digits at least 120 px high, and the plain address (`location.host`). Right: ships roll into the hangar as people join, name on the floor. Bottom strip: mode, length, twist, bots, **Start**. Mouse or keyboard (Tab/arrows + Enter, visible focus).
3. **Phones.** The QR opens `origin/?code=123456`: the code is filled in and **Join is the big button**. In the lobby they see "The TV starts the match" instead of "Waiting for the host". Everything else is the lobby they know.
4. **Start -> intro (max 12 s, Enter skips).** Runs on the TV while phones are still in the lobby, so nobody misses play: title, each pilot 0.9 s (ship, name, tonight's wins), then 3-2-1, then the TV sends `start`. Phones show "Look up. Starting."
5. **Broadcast.** Whole-map opening shot, then the automatic director. The TV airs **1.4 s behind** the phones on purpose (see 2.1).
6. **Final whistle.** 3 s freeze on the last shot with horn -> **Play of the match** replay (about 6 s) -> podium with three ships (8 s) -> awards one at a time (10 s) -> table + "Tonight" standings + "Next match in 25".
7. **Rematch by itself.** At 0 the TV starts the next match with the same settings, no intro, just 3-2-1 (the last 3 s of the countdown). Enter = now, Space = hold, "Change rules" = back to the TV lobby. Phones voting Rematch works too, but not in the first 25 s after the whistle.

### Decisions for the awkward cases
| Case | What happens |
|---|---|
| Ship slots | The TV is a **viewer**, never in `l.players`. 8 ships + TV works. A 9th human replaces a bot as today, else `lobbyFull` |
| Minimum | Start needs 2 ships, bots count. TV button disabled with "Two ships minimum. Bots count." Bots only is allowed (demo while people arrive) |
| TV refresh / short dropout | Resumes with its token for **5 min**, same code, still host. Host rights pass to a connected human only after the TV is gone **10 s**, and come back when it returns |
| TV presses Leave | Host passes to a human at once, match goes on as a normal match, `party` = 0 |
| Server restart | Phones see today's message. The TV reconnects and **re-creates the party with the same code** (`want`), same settings, and shows "The server restarted. Same code, join again." The phone menu keeps the code filled in |
| Late joiner | Code stays small in the scorebug while there is room. Joining mid match works as today; TV shows a lower third |
| All humans gone mid match | If humans had been in it: after 60 s the match ends (`endMatch`). A bots-only demo plays out its length, no auto rematch |
| TV alone | Lobby or end screen with no human for **20 min** -> server sends `{t:'closed',k:'tvIdle'}`, deletes the lobby; TV returns to the menu |
| TV joins a running lobby by code | Viewer without controls. Max **2 viewers** per lobby, then error `tvFull` |
| Players peek at the TV | Allowed, it is a party. The 1.4 s delay blunts it. Shown: health, weapon, cargo and its value, streaks, mines (phones already draw them). **Never sent: cash, contracts, items, inputs.** Decoys are drawn exactly like real ships with no label (the TV falls for them too), and the camera never picks one. The TV radar hides ships in a nebula, same rule as phones |
| No TV | Nothing changes: no new fields, no new messages, same phone screens |

## 2. The broadcast

### 2.1 Air delay (broadcast)
Server messages wait 1400 ms in `castIn()` before they are played. Everything downstream (interpolation, effects, sounds) then works as on a phone. Because the director has already *read* the waiting messages, it can cut to a kill before it airs. This is also why no picture-in-picture is needed: a replay is dropped in time when something bigger is coming.
Release by server clock, not arrival (`st*1000 + offset + 1400`), so jitter disappears. In a match, `lobby` and `world` messages queue in order with the snapshots; the first `world` applies at once. After a hidden tab (queue > 3 s behind) apply everything at once with effects and sounds muted.

### 2.2 Camera director (broadcast)
`view` = world units visible top to bottom; `scale = H / view`. A shot = `{kind, ids, x, y, view}`.
The leaderboard covers the left, so subjects are framed in the **clean box**: x 24-98 %, y 11-82 % of the screen.

| kind | Framing | view |
|---|---|---|
| `map` | Whole arena, max 5 s | 4300 |
| `follow` | One ship, 250 units lead in its flight direction | 850 |
| `duel` | Both ships in the clean box + 25 % margin; widen up to the limit, then favour the one with less health | 620-1500 |
| `base` | Base + thief (heist) or base + hauler closing in | 900 |
| `event` | Event centre, radius + 20 % | 900-1700 |

Every 250 ms score candidates using the newest **received** snapshot, not the aired one:

| Candidate | Score |
|---|---|
| Kill in the waiting messages | 100, framed on killer + victim |
| Final delivery carrier (last 30 s) | 80 |
| Sniper charge >= 5/10 with a beam | 55 + 3 x charge(0-10), shooter + ship nearest the beam |
| Duel: two enemies within 550 and either lost hull or shield in the last 2 s | 40 + 0.3 x (100 - lower hull %) + 15 if the leader is in it + 15 if one has the other as revenge target |
| Heist in progress | 50 + 0.4 x percent |
| Haul: cargo value >= 6 % of the leader's score and >= 150, ship outside its base | 30 + up to 30 by value, + 20 with an enemy within 600 |
| Supply pod being cracked | 45 + 0.3 x progress, + 20 contested |
| Mothership | 40, + 15 with 2 ships within 700, + 30 under 15 % hull |
| Hazard or event starting with a ship inside (6 s) | 32 |
| Wanted ship / on fire / leader | 30 / 20 / 18 |
| Any live human ship | 10 + up to 15 when not on screen for 45 s (everybody gets on TV) |
| Whole map | 12, + 20 when nothing scored above 25 for 8 s and the last one was 60 s ago |

- **Hold**: at least 3.5 s; 1.5 s if the new shot scores >= 85. Stay up to 12 s (duel 20 s), then the current shot loses 3 points per second. Switch only when new > current x 1.25 + 8. After a death stay 1.8 s on the wreck.
- **Pan or cut**: target within 900 units and view within 40 % -> pan (critically damped, about 0.7 s, max 1500 units/s). Otherwise a hard cut in one frame. Never a fast pan across the map. Zoom changes max 35 % per second. Screen shake capped at 4 px.
- **Host keys** (all in one small help strip on `K`): `1-8` follow that leaderboard row, `0` whole map, `A` auto (also returns by itself after 20 s), `R` replay the last big moment, `H` graphics on/off, `F` fullscreen, `Esc` party menu (resume, end match, leave). While a room vote is open, `1-3` vote instead.

### 2.3 Instant replay (broadcast; effects by fx)
Record each aired snapshot (references, no copies): last 10 s. Replay = 2.0 s before the moment to 0.7 s after, speed 0.6, dropping to 0.3 from 0.6 s before the hit; total <= 6 s. Full frame, orange REPLAY plate, killer and weapon as lower third.
- **Triggers**: leader killed, a wanted or on-fire pilot killed, revenge, full-charge sniper, two kills by one pilot in 5 s, final delivery stopped, mothership destroyed, any kill in the final phase.
- **Rules**: start 1.2 s after the moment, at least 25 s apart, only if no live candidate >= 60; abort at once when a live candidate reaches 85; none in the last 20 s (that is what Play of the match is for). The scorebug and leaderboard stay live during a replay.
- **Play of the match**: keep the best clip of the match (trigger weight + points moved + final-phase bonus of 50 %).

### 2.4 Graphics (ui draws, broadcast feeds)
Sizes at 1080p, scale with height (`--u: calc(100vh / 1080)`), whole pixels. **Nothing below 28 px at 1080p (20 px at 768p).** Jersey 10, sentence case. `ART.PAL` colors + player colors.
- **Scorebug**, top centre, about 560x84: bolted steel plate, hazard stripe on the left end. Clock 64 px, below it one word: mode, or "Double points" in the final phase, "Overtime", "Replay". Teams mode: team scores left and right of the clock. Join code at the right end while there is room.
- **Leaderboard**, left, 400 px wide, always on: up to 8 paper strips, 62 px high: rank, color chip, name, points, and one state icon (crown, flame, wanted, skull, dropped). Strips **slide** to their new place over 0.4 s, with an up or down arrow for 5 s. Points gained in the last 60 s in small green ink (this is our momentum; no separate graph). The pilot on camera has the orange tab. Gun Game: step n/12 instead of points.
- **Lower third**, bottom left of the clean box: taped paper label, one line of 48 px + one of 32 px. 4 s. One at a time, queue of 2, dropped when older than 6 s.
- **Pilot card**, bottom centre, shown while `follow` lasts > 2 s: name, ship, weapon icon, shield and hull bars, cargo bar with value, kills/deaths. The label for "who am I looking at".
- **Tera**, bottom right, about 300 px: desk + speech bubble (max 2 lines, 36 px). Big stories only, 4 s, at most every 12 s. Never with a lower third saying the same thing.
- **Kill feed**, top right, 4 rows, 36 px: killer, weapon icon, victim.
- **Radar**, right side under the kill feed, 230 px, with the camera's frame drawn on it. Hidden during `map` shots.
- **Room vote**: three paper cards across the lower middle with big 1 2 3 and a draining bar.
At most 4 blocks besides scorebug and leaderboard at any time. Radar and pilot card give way first.

### 2.5 Stories (broadcast detects, ui words)
Broadcast calls `castUiStory({key, a, b, n, pri, tera})`. `a`,`b` = player ids, `n` = number, `pri` 1-3, `tera` 1 = Tera says it, else lower third. Texts: `STRINGS.tv.stories[key] = [headline, second line]`, `STRINGS.tv.tera[key] = [lines...]`, with `{a} {b} {n}`.

| key | When | pri | tera | cooldown |
|---|---|---|---|---|
| `lead` | New number 1, held 1.5 s, not in the first 60 s (n = gap) | 3 | 1 | 15 s |
| `robbing` | Heist passes 25 % (a thief, b owner) | 3 | 0 | 20 s |
| `robbed` | fx `ht` (n points) | 3 | 1 | 0 |
| `haul` | Haul candidate appears, value >= 10 % of leader's score (n value) | 2 | 0 | 25 s per ship |
| `hauldead` | That ship dies before banking (a hauler, b killer) | 3 | 1 | 0 |
| `bigbank` | fx `d` >= 12 % of the leader's score (n) | 2 | 0 | 15 s |
| `snipe` | Sniper charge >= 7 on somebody (a shooter, b target) | 2 | 0 | 20 s |
| `leaderdown` | fx `kb` with leader = 1 (a = the fallen leader, b = killer) | 3 | 1 | 0 |
| `rival` | a killed b for the 3rd, 5th, 7th time this match (n) | 2 | 1 | 0 |
| `revenge` | `m` revenge | 2 | 0 | 0 |
| `streak` | 3 kills (n) | 2 | 0 | 0 |
| `wanted` | 5 kills | 3 | 1 | 0 |
| `comeback` | Climbed 3+ places in 120 s (n = new place) | 2 | 1 | 60 s |
| `unlucky` | 4 deaths without a kill (n) | 1 | 1 | 90 s |
| `event` | Map event warning (n = seconds; name from `STRINGS.events`) | 1 | 0 | 0 |
| `boss` `supply` | Mothership arrives / pod contested | 2 | 0 | 0 |
| `join` `gone` | Pilot joined / dropped | 1 | 0 | 0 |
| `final` | Final phase starts | 3 | 1 | - |
| `closing` | 60 s left (a first, b second, n gap) | 3 | 0 | - |
| `overtime` | `g.ot` turns 1 | 3 | 1 | - |
| `quiet` | Nothing said for 40 s | 1 | 1 | 40 s |

**Speech** (browser `speechSynthesis`): nice-to-have, off by default, a tick box in the volume panel on the TV only. Only voices with `localService`, only Tera's lines, never two at once. If it sounds bad, drop it.

## 3. Wire contract (netcode builds the server side, everyone relies on it)

Rules: fields below exist **only when a TV is involved**. Unknown or missing = 0. The TV gets an id from the same counter as players, so `hostId === myId` works, but it is never in `players`.

### Client to server
| Message | Who | Meaning |
|---|---|---|
| `{t:'create', tv:1, want:'123456'}` | TV | New party lobby; TV is host. `want` optional: use that code if it is 6 digits and free |
| `{t:'join', code, tv:1}` | TV | Join as viewer, any state |
| `{t:'resume', code, tok}` | TV | As for players; look in players, then viewers |
| `mode len twist addbot kick start again leave p` | TV host | Exactly as today. `start` with < 2 ships in a party lobby is ignored |
| `{t:'re', now:1}` | TV host | Start the rematch now. Needs 2 ships and 1 connected human |
| `{t:'soon', on:0\|1}` | TV host, lobby/ended | Phones show "Look up. Starting." Cleared by start, by `again`, and after 20 s |
| `{t:'stop'}` | party TV, playing | End match now (normal `endMatch`, no overtime) |
| `{t:'vote', i:0..2}` | party TV | Room vote choice |
All player-only messages (`i m em dc buy wh sw eq team`) from a viewer are ignored without error.

### Server to client
- **welcome** (viewer): `{t:'welcome', id, code, tok, tv:1, resumed?:1}`
- **lobby**, extra fields when `l.party` or any viewer: `party` (id of the TV that owns it, 0 = none), `tv` (connected viewers), `soon` 0/1. Sent to viewers too. `len` never includes overtime.
- **world**: same message to viewers.
- **closed**: `{t:'closed', k:'tvIdle'}`. **error** keys: `tvFull`, plus existing ones.
- **Viewer snapshot, 10 per second** (every 2nd `sendSnapshots` call): same keys as a player's `s`:
  - `a` 0; `sh` all ships and decoys, coarse rows; `st`, `mt`, `g` as today; no `me`, ever.
  - `ad`, `fx`: everything since the viewer's last snapshot, in order.
  - `pj mn lt pk`: **whole map, not cut to view**; `can` in `lt` is always 1. `bs fr pj mn lt pk` only when changed, `full:1` after a `world`, as for players.
  - `v`: with every `g` (4 per second), one row per ship:
    `[id, cargoValue, heistPct, docked, respawnS, revengeOnId, underdog 0-2, slot0, slot1, upgradeTotal, dealt, bestTrip, bestStreak]` (whole numbers; slots are weapon indexes, -1 empty)
  - Backed-up socket: same `lagging` rule as phones.
- **g**, only in party lobbies: `ot` 1 during overtime; `vt` = `[secondsLeft, typeIdx, typeIdx, typeIdx]` while a vote is open (Gun Game: 2 types), else absent. Added to the shared `g`; phones ignore `vt`.
- **fx**, new, to everybody in party lobbies: `['rv', typeIdx, byRoom 0|1]` vote result; `['m','roomPick']` when the room chose; `['m','overtime',{s}]`.
- **results**, extra field `tv`, only with `l.party`:
  `{ mvp:[id,n], awards:[[key,id,n],...], stats:[[id,dealt,mined,stolen,bestTrip,bestStreak,heists,snipe,leadS],...], leads, ot }`
  `n` of mvp = its rating. `snipe` = longest sniper hit in units, `leadS` = seconds in first place, `leads` = lead changes.
  Award keys (up to 5, prefer 5 different pilots, then the best): `hunter` most kills, `bigtrip` best single delivery, `topMiner`, `pirate` stolen value, `robber` heists, `longshot`, `punchbag` damage taken, `unlucky` most deaths, `boss` led longest. The TV adds `camera` (most screen time) itself.

### Server rules netcode must not miss
- `resume()` gives host away when `l.players.get(l.hostId)` is missing: a TV host is always missing there. Same in `dropped()`, `removePlayer()`. Use one helper `hostHere(l)`.
- `create` cleans up lobbies with `!players.size` when full: must also check viewers. So must the 60 s empty-lobby timer.
- `removePlayer()` wipes the lobby when no human is left: with a viewer keep players (bots) and follow the table in section 1.
- `handle()` uses `p.` in many cases; `p` is undefined for a viewer.
- `rematchIfReady()`: in party lobbies false for 25 s after the end; the 1 s timer re-checks. Viewers don't count as humans.
- `broadcastLobby`, `startMatch` (`sendWorld`), SIGTERM must reach viewers.

## 4. Client interfaces

### 4.1 Shared state: **main pastes this into `src/client/state.js` before the builders start** **directly above `let W = 0, H = 0, DPR = 1`** (`resize()` runs while the file loads and reads `tv`, so lower down it would crash); fx owns it afterwards
```js
// ---------- TV mode (party) ----------
let tv = 0;            // 1 = this screen is a TV: it watches, it has no ship (info and me stay null)
let party = null;      // { party, tv, soon } from the lobby message, null when no TV is involved
const cast = {         // written by cast.js, read by cast-ui.js / fx.js / audio.js / render-hud.js
  on: 0,               // 1 while the broadcast runs
  replay: 0,           // 1 while a replay is on screen
  rate: 1,             // speed of what is on screen (replay < 1)
  auto: 1,             // 0 = the host steers the camera
  shot: { kind: 'map', ids: [], x: 0, y: 0, view: 4300, at: 0 },
  board: [],           // rows, best first: { id, rank, move, score, gain, kills, deaths, flags, dead, away }  move = +2 up two, -1 down one, 0
  stats: new Map(),    // id -> { cv, heist, dock, rs, rv, ud, slots: [a, b], upg, dealt, trip, streak }
  vote: null,          // { left, types: [typeIdx, ...], picked: -1 }
  seen: new Map(),     // id -> seconds on camera
};
function tvMode(on) { tv = on ? 1 : 0; document.body.classList.toggle('tv', !!tv); resize(); }
```
`resize()` with `tv`: `PIX = max(2, round(H / 360))` (3 at 1080p, 2 at 768p). `syncHudScale()` with `tv` (ui): `HZ = H / 450`, so name tags in the world reach 28 px at 1080p; broadcast scales the small hull bars under them by `HZ` too.

**`scripts/build.js` (main):** client order `strings, state, art, assets, audio, net, fx, input, ui, qr, cast-ui, render-world, render-hud, cast, main`; server: `stats.js` after `shop.js`, before `main.js`. Add `qr`, `cast-ui`, `cast`, `stats` through `optional()` so the build works before they exist.
All client files share one scope: **every new top-level name in `cast.js` starts with `cast`, in `cast-ui.js` with `castUi` or `tv`, in `qr.js` with `qr`.** In `stats.js`: `stats`. Call into files that may not exist yet as `typeof f === 'function' && f()`. Use `function` declarations for everything others call.

### 4.2 Who calls what
| Function | In | Called by | Does |
|---|---|---|---|
| `tvCreate()`, `tvJoin(code)` | net.js | ui | Send create/join as TV. Remembers the wish so a restart re-creates the party |
| `airMsg(m)` | net.js | cast.js, net.js | Applies one server message now (today's `onMsg` body) |
| `castIn(m)` | cast.js | net.js | For `tv && phase === 'playing'` and `t` in `s`, `world`, `lobby`: queue it. Everything else goes straight to `airMsg` |
| `castStart()` / `castStop()` | cast.js | ui (`enterGame`, `showMenu`, `showLobby`) | Reset queue, buffers, camera; set `cast.on` |
| `castFrame(dt)` | cast.js | main.js `frame()` when `tv` and (`cast.on` or a clip plays) | Pump queue, choose camera, draw world, 5x/s `castUiTick()` |
| `drawWorld(list, ip, dt, fxDt)` | main.js | main.js, cast.js | The existing world drawing, pulled out of `frame()`. Phone picture must stay identical |
| `castKey(k)` -> true if used | cast.js | input.js | Camera keys and votes. input.js skips all ship keys and sticks when `tv` |
| `castPlayBest()` -> seconds or 0 | cast.js | cast-ui.js | Plays the Play of the match on the canvas in phase `ended`; world is kept until `resetGame()` |
| `castUiStart()` / `castUiStop()` | cast-ui.js | cast.js | Build / hide the overlay `#tvAir` |
| `castUiTick()` | cast-ui.js | cast.js, 5x/s | Redraw scorebug, board, card, vote from `cast`, `global`, `players` |
| `castUiStory(s)` | cast-ui.js | cast.js | See 2.5 |
| `castUiKill(k, v, w)` | cast-ui.js | cast.js | Kill feed row (weapon index, -1 world, -2 turret) |
| `castUiReplay(on, r)` | cast-ui.js | cast.js | REPLAY plate; `r = {k, v, w, best}` |
| `tvLobby()`, `tvIntro(short)`, `tvEnd(results)` | cast-ui.js | ui.js `renderLobby` / start button / `showEnd` when `tv` | The TV's own screens in `#tvLobby`, `#tvEnd` |
| `drawTvRadar(list, x, y, r)` | render-hud.js | cast.js | Radar with camera frame |
| `qrMatrix(text)` -> array of rows of 0/1 | qr.js | cast-ui.js | No quiet zone; ui adds 4 modules, dark on paper |
| `fxBank(k)` | fx.js | cast.js | 0 live, 1 replay. Swaps every effect list (particles, rings, arcs, floaters, shots, dmgNums, trails, tethers, emotes, mines, warps...). Entering 1 starts empty; returning to 0 clears short-lived ones |
| `SND.quiet(on)`, `SND.play('tvHorn' \| 'tvSting' \| 'tvLead' \| 'tvTick')` | audio.js | cast.js, cast-ui.js | quiet: no effects from `play()`; new sounds made with Web Audio, no files |
| `ART.show(host, 'desk' \| 'tvlobby' \| 'podium', data)` | art.js | cast-ui.js | `desk` {}: Tera with headset, moves with `ART.talk(ms)`. `tvlobby` {ships:[{color,paint}]}: anchors `ticket` box, `strip` box, `spots`. `podium` {ships:[1st,2nd,3rd]}: anchors `p1 p2 p3` boxes |

**Replay order inside `castFrame`**: pump live messages (with `SND.quiet(1)` while replaying) -> `fxBank(1)`, swap `snaps, loot, pickups, bases, meteors, global, srvClock` for the recorded ones, feed recorded fx to `onFx` as their time passes, `drawWorld` -> put everything back, `fxBank(0)`. `interpPair()` uses the replay clock when `cast.replay`. Recorded entry: `{t, st, snap, loot, pickups, bases, meteors, global, fx}`.
On a TV `onFx` shows no toasts, banners or "my" effects, but does kill marks; `netcode` leaves `info` and `me` null and returns early from the own-ship half of `onSnapshot`. `interpTime()` on a TV: fixed 160 ms (snapshots are 100 ms apart).
"Tonight" standings: cast-ui keeps `{name: {w, m, k}}` in localStorage `aa_night`, forgotten after 12 h without a match. Bots not counted.

## 5. File owners this round
| Agent | Files |
|---|---|
| **netcode** | src/server/{net,lobby,main,world,util,assets}.js, src/client/net.js |
| **gameplay** | src/server/{director,stats(new),combat,weapons,config,bots,shop}.js, src/shared/step.js, src/client/qr.js (new) |
| **broadcast** | src/client/{cast(new),main,render-world}.js |
| **ui** | src/client/{cast-ui(new),ui,strings,render-hud,input}.js, index.html, styles.css, fonts.css |
| **fx** | src/client/{fx,audio,art,assets,state}.js |
| **judge** | tests/, scripts/ except build.js, dist/ (through release.js) |
| **main** | scripts/build.js, package.json, root files, merging |
| **director** | this file, .team/art, priorities, final say |

Changes from the suggestion: `director.js` (events) goes to gameplay with the room vote; the QR code goes to gameplay because it is pure logic.

**Budget**: index.html now 690,247 bytes; ceiling **800,000** (raised by the Leader from 752,000 to fit real sound recordings). Guide: cast 20 KB, cast-ui + css + html 20, strings 6, art/audio/fx 9, qr 4. **Server**: one TV may cost no more CPU and at most 25 % more bytes than one player.

## 6. Tasks (M = must, N = nice). Order matters; commit after each

**netcode**
1. M Viewers: create, join, resume, leave, drop, `lobby` fields, `sendWorld`. *A raw socket can create with `tv:1`, 8 humans join, `players` has 8; all control messages work from the TV and none from phones.*
2. M Viewer snapshots. *10/s, no `me`, shots outside any player's view arrive, no fx lost or doubled over 60 s compared with a player's; bytes and CPU within budget.*
3. M net.js: `tvCreate/tvJoin/airMsg`, routing to `castIn`, 5 min resume, `closed`, re-create with `want` after `bye` or `resumeFail`. *Kill and restart the server: TV back in its lobby with the same code within 10 s of the server being up, without a click.*
4. M Lifetime rules of section 1 (60 s, 20 min, host after 10 s), `soon`, `stop`, `re`. *Timers testable by env `TV_IDLE_S`, `TV_GONE_S`.*
5. M Call `statsStart(l)` in startMatch, `statsTick(l)` before the end check in tickMatch, `statsEnd(l)` -> `results.tv`; `overtimeStart(l)` returning true cancels `endMatch` once; `overtimeClear(l)` in endMatch, startMatch and the empty-lobby reset; `voteState(l)` into `g.vt`; `voteCast(l, i)`.
6. N Hostile input to every new message; soak with TV refreshing every 5 s.

**gameplay**
1. M `qrMatrix(text)`: byte mode, level M, smallest version that fits up to version 6, best mask by penalty. *Judge decodes it back for 20 random codes on 3 hosts.*
2. M `stats.js`: read numbers from `l.fx` where possible (`k kb d ht sn`), remember the index so quiet ticks don't count twice; damage dealt/taken from `damage()`; MVP rating = `100*score/top + 8*kills + 10*heists + 5*bestStreak - 3*deaths`. No work without `l.party`. *Unit test per number.*
3. M **Room vote** (section 7). 4. M **Overtime** (section 7). *Both with tests; sims unchanged without a party.*
5. N Bots worth watching: on a TV-only demo at least one kill per 40 s with 8 Normal bots. Measure first; if it is already so, leave them alone. No balance changes this round.

**broadcast**
1. M `drawWorld` refactor. *Smoke test screenshots on phone and PC look as before.*
2. M Queue, delay, whole-map and follow shots. *Aired state is 1.4 s (+-0.1) behind, smooth with 100 ms jitter.*
3. M Director with the full table and rules. *Log every cut in `window.__castLog` when the URL has `castlog`: `[t, kind, ids, score, 'cut'|'pan']`. No shot under 1.5 s; median 4-9 s; every human on camera at least 5 % in a 5-minute match; the victim is on screen in at least 80 % of kills when they air.*
4. M Stories, board rows, stats, kill feed calls. 5. M Replay + Play of the match. *Live state after a replay equals live state without one.*
6. M Host keys. 7. N Slow motion along curves (use vx, vy between snapshots).

**ui**
1. M Strings `STRINGS.tv` (section 8) first, then the menu note, `?tv=1`, party / code choice, fullscreen, wake lock, cursor hidden after 3 s.
2. M TV lobby with QR, controls, focus by keyboard. *QR scans from 3 m equivalent: modules >= 8 px at 1080p.*
3. M Phone side: code in the link makes Join the main button; "The TV starts the match"; `soon`; no `aa_len`/`aa_twist` prefs sent by phones in party lobbies; code stays filled in after a restart.
4. M On-air graphics (2.4). *All readable at 1366x768 and 1920x1080, 12-letter names, 8 ships, teams, Gun Game; nothing overlaps.*
5. M Intro, end show, tonight table, auto rematch, party menu. 6. M Radar, vote cards.
7. M Bug that is live now: `showEnd()` compares the winner with `'Blue'`, the server sends `'Blue Team'`, so a blue win says "Red wins!". Decide by `r.teams`.
8. N "Lobby full" on a big screen offers to watch instead.

**fx**
1. M Check main's block in state.js, `resize()` for TV; `fxBank`; `onFx` on a TV. *Replay in the middle of a fight leaves no stray effects.*
2. M `desk`, `tvlobby`, `podium` scenes. 3. M Sounds: horn (final whistle, overtime), sting (replay in and out), lead change, countdown tick. TV hearing range follows `cast.shot.view`; nothing clips with 8 ships fighting.
4. M Music in the room: phones in a party lobby start with music off (effects stay) unless the player moves the music slider during that party; the TV plays the music. Their saved setting is not changed.
5. N Speech option (2.5).

**judge**
1. M Tests as listed: `tests/party.js` (protocol, limits, all cases of section 1), `tests/tv-smoke.js` (real browser: TV 1920x1080 and 1366x768 + 2 phones, party -> match -> replay -> end -> automatic rematch, screenshots, zero console errors), `load.js --tv 1`.
2. M Regression without a TV: existing tests pass; a recorded phone session has no new fields. 3. M Score every delivery (section 9), look at the pictures. 4. M `dist/` only from passing commits.

**First hour, so nobody waits**: until netcode 1-2 land, broadcast tests by treating a normal player's snapshots as viewer ones locally (drop `me`, set `tv`), and ui and fx draw their screens from hand-made `cast`, `players` and `results` objects. Netcode 1-3 are the critical path; please land them first.

## 7. Game ideas

### Approved for this round (party lobbies only, so normal play is untouched)
**A. Room vote.** The spectators play too. Twice per match (36 % and 62 % of the length) the TV shows three map events for 15 s: "Shout it out." The host presses 1, 2 or 3; the last press counts. Then that event arrives with its normal 10 s warning. No press = random pick.
- Types: `meteor blackhole shower ore2x rush giant`, three different ones, none that is on the map now, no `meteor` with the Storm twist. Gun Game: `meteor` and `blackhole`. Never `freighter`, `derelict` or `boss` (they share one slot, `l.freighter`).
- No normal director event from vote start until 40 s x (`dur`/900) after it. Skip a vote that would start with less than `fin` + 30 s left. Placement by `eventSpot` as always, so nobody can be targeted.
- Config: `ROOM_VOTE = { at: [0.36, 0.62], open: 15 }`. Functions in director.js: `voteTick(l)` (called from updateEvents), `voteState(l)`, `voteCast(l, i)`.

**B. Overtime.** Time runs out and first and second are within 5 % of the leader's score (or 100 points; Teams: the two teams): 45 more seconds, double points still on. Once. Then the highest score wins. Not in Gun Game, not after `stop`, not if the leader has 0 points.
- `OVERTIME = { s: 45, gap: 0.05, min: 100 }`. `overtimeStart(l)`: `l.dur += s; l.ot = s`. `overtimeClear(l)`: `l.dur -= l.ot; l.ot = 0` (otherwise the next match is 45 s longer). Sends `m overtime`.
- Expect it in 10-25 % of matches; report the number from sims, tune `gap` only.

### Pitches for Christian (don't build)
1. **Keep the Crown**: a mode with one crown on the map. Carrying it earns points every second, but you can't boost and everyone sees you. One moving target, perfect for a TV.
2. **Draft night**: Teams mode where two captains pick pilots in turn on the TV before the match.
3. **You are the Mothership**: one player flies the boss against everyone else, roles rotate each round.
4. **Dares**: before a match the TV gives each phone a secret dare ("Rob Sam", "Win a fight with only mines"). The TV reveals who managed it at the end.
5. **Party cup**: 5 short matches with cup points, a different twist each time, and a trophy screen.

## 8. Words
All in `STRINGS.tv`, placeholders for Christian, plain and dry, no emoji, no em dashes. Starter set (ui extends in the same voice, 3+ Tera lines per key):
- Menu: `TV mode` / `Put the match on the big screen`. `Start a party`, `Show a running game`. Channel name: `Hangar TV`.
- Lobby: `Scan it or type the code at {host}`, `Nobody here yet`, `Two ships minimum. Bots count.`
- Phones: `The TV starts the match`, `Look up. Starting.`, toast `roomPick`: `The room picked the next event`, `overtime`: `OVERTIME: {s} more seconds`.
- Stories: lead `['{a} takes the lead', '{n} points clear']`; robbing `['{a} is in {b}\'s base', '{b} has no idea']`; haul `['{a} is carrying ${n}', 'Long way home']`; snipe `['{a} has {b} lined up', 'Somebody tell {b}']`; closing `['One minute left', '{a} leads {b} by {n}']`; rival `['{a} got {b} again', 'That makes {n}']`.
- Tera: lead `New number one. I give it a minute.`; robbed `{b}, honey, lock your door.`; hauldead `{a} was so close to being rich. I would have called.`; leaderdown `{b} took {a} off the top. I felt that.`; unlucky `{a} is just here for the respawns.`; wanted `{a} is wanted. Not by me. Maybe by me.`; final `Everything counts double. Now it gets ugly.`; overtime `Nobody goes home yet.`; quiet `Anyone want to do something?`
- Awards `[title, line]`: hunter `Most Wanted / {n} kills`; bigtrip `Biggest Payday / {n} points in one trip`; robber `Burglar / {n} bases robbed`; longshot `Long Arm / hit from {n} away`; punchbag `Punching Bag / took {n} damage`; unlucky `Frequent Flyer / {n} respawns`; boss `Front Runner / led for {n} seconds`; camera `Camera Hog / on screen {n} seconds`; mvp `Pilot of the match`.

## 9. Judge's rubric
Score 1-10 from screenshots, logs and real play, with one sentence of evidence each. "PASS" from a script alone is not evidence for A, B or C.

| | What | 5 means | 8 means |
|---|---|---|---|
| A | **Feels like sports TV** | A spectator camera with a score list | A stranger asks what channel this is |
| B | **Camera and stories** | Follows ships, often late | You see the hit coming, know who and why |
| C | **Readable from 3 m** (picture at 25 % size, at 1080p and 768p) | Clock and names | Everything needed; nothing overlaps |
| D | **Party flow** | Works with someone at the PC | Three matches in a row with nobody touching it; every case in section 1 holds |
| E | **Looks like our game** | Clean, generic | Belongs in the hangar, not made by a template |
| F | **Phones unharmed** | Tests pass | No difference without a TV; joining by QR is one tap |
| G | **Server and page cost** | Within 1.5x of budget | Within budget |

**Pass**: every line >= 7, D, F and G >= 8, average >= 8, zero console errors in a full party of three matches. Automatic fail: a TV takes a ship slot, a lobby gets stuck, phones change without a TV, `dist/` doesn't start.
A failed line goes back to its owner with the picture and the one change that would help most. After two rounds on the same line, ask director.

**If time runs short, cut in this order**: all N items, `rival`/`comeback`/`unlucky` stories, pilot card, tonight table. Never cut: QR and code, camera director, leaderboard, replay, auto rematch, resume.
