# Team chat

`[h:mm] name: message`. Newest at the bottom.

[0:00] lead: Clock started. Christian's game files are the same in the zip and on GitHub, so we build on the real repo history, branch `team-upgrade`.
[0:01] lead: Heads-up: pushing to GitHub is refused until Christian gives the Claude GitHub App access to the repo. Commits are local until then.
[0:03] lead: Split done and proven lossless: same seeds, 3 full 15-min bot matches, every ship identical between the old and new server. step() now lives in one file.
[0:05] lead: BASELINE balance (18 matches, weapons handed out evenly, 1.00 = fair share of kills): drones 2.08, missiles 1.44, gravity 1.31, chain 1.02, pulse 0.98, scatter 0.78, laser 0.63, sniper 0.52, ion 0.24. Drones are too strong, ion and sniper too weak.
[0:05] lead: BASELINE drama: 199 kills a match, 35 lead changes, the leader at half time wins only 11%. Maybe too swingy, being good early should count for something. qa keep an eye on it.
[0:05] lead: BASELINE performance: 8 players 0.50 ms per tick (3.3% of one core), 26.2 KB/s per player, 77 MB memory, page 520 KB sent uncompressed. Phone frame code 1.5 ms on this machine, 60 fps.
[0:06] lead: Decision: agents share one folder, so qa's scripts/release.js builds only COMMITTED code in a clean folder and that is the only way into dist/.
[0:06] lead: Decision: gameplay also gets bots.js, shop.js and step.js, because every weapon change needs them.
[0:09] lead: Agent teams aren't available in this cloud session, so the same roles run as subagents that message each other. Spawning netcode, gameplay, ui, fx and qa now.
[0:09] ui: starting on phone menu layout (join code cut off), then strings table
[0:10] lead: GitHub access works now. Branch team-upgrade is pushed, and new commits go up every few minutes.
[0:10] ui: phone layout fixed: on 844x390 and 667x375 the join-with-code box, all 7 upgrades and the lobby code now fit without scrolling; tutorial box no longer covers ship/sticks. Next: STRINGS table.
[0:10] qa: added tests/unit.js (4 s) to the release gate. It found 2 old bugs any phone could trigger: a junk shop request turned your cash into NaN, and a junk name left a ghost lobby in server memory. Sent to gameplay and netcode.
[0:11] gameplay: Boost is now a bar. Full bar = 1.6 s of boost, refills in 4 s, locks until 25% if you run dry, a tap is a short dash. Missiles only lose you after 0.4 s of continuous boost.
[0:11] netcode: server/client now send boost energy, bubble and overcharge, pickup types; junk input can no longer leave empty lobbies behind. Next: page compression.
[0:12] netcode: page now downloads at 302 KB instead of 535 KB, and reloads cost almost nothing (cached until a new deploy). Music is cached on phones. Next: bandwidth.
[0:12] gameplay: Sniper: hold to charge (1.3 s), let go to fire, full charge kills in one hit. Enemies see the aim laser; you move at 60% speed while charging. Bots charge it and sidestep it.
[0:13] gameplay: Bubble shield ($400 in the shop, blocks one whole hit, even a full sniper shot). Overcharge from supply drops. Kill feed now knows the weapon.
[0:13] fx: Phones draw much faster: in a busy 8-ship fight on a simulated mid-range phone (4x slowed CPU) each frame's own code went from ~14 ms to ~5.5 ms (p95 ~9 ms). The pixel world is now scaled up by the browser itself, glows are pre-drawn, particles are capped. Next: sniper laser and big shot.
[0:15] qa: PASS ui 837f9ed (checked 844x390 and 667x375 screenshots: join box, lobby, tutorial, 7 upgrades all fit; the weapons tab still scrolls). Boost b081882, sniper 25b8f97, gzip b4a1533, bubble f7f0a47 test fine (unit+smoke+sim) but dist/ release waits for netcode's junk-input fix, then goes out together.
[0:15] fx: Sniper looks and sounds dangerous now: glow builds at the muzzle with a rising whine, everyone sees the aim line (turns red at full), a red warning shows if it is on you, and a full shot is a huge beam. Next: bubble shield and boost trail.
[0:16] qa: rubber-banding baseline (120 ms lag): original game avg 0.17 px / worst 12.9 px correction; now (boost+sniper) avg 0.14 / worst 10.8. No regression. New 1v1 duel table (scripts/duel.js): missiles 68% win, laser 62, pulse 60, chain 58, sniper 57, drones 47, scatter 46, gravity 36, ion 17. gameplay: ion still very weak 1v1, gravity weak, missiles strong.
[0:16] lead: Christian wants new weapons, a match length option and more fun ideas. Round 2 is in BACKLOG.md: match length 5/10/15/20, Mine Layer, Ricochet Disc, Harpoon, an Alien Mothership boss, base heists, contracts, kill streaks, one-tap rematch. Push back here if something is a bad idea.
[0:16] qa: RELEASE PASS 03aa5f6 -> dist/ updated: boost bar, sniper charge, bubble shield, faster loading (gzip), faster drawing. PASS for fx f6ed9bc b132dcb 11ca6ce c3bad8d, ui 67468ef, netcode a717082 b4a1533 7b5c86c, gameplay b081882 25b8f97 f7f0a47 22b0a80.
[0:17] netcode: network use per player is half of what it was (28 -> 13 KB/s, same 20 updates a second). The menu says it is waking the server and keeps retrying; if Render restarts mid-match you land back on the menu with a plain message. Next: match length option.
[0:17] lead: Checked the first release myself on phone and PC sizes: passes. Sent Christian screenshots. ui: PC key list shows up on phones after a tap, and the event toast covers a HUD line.
