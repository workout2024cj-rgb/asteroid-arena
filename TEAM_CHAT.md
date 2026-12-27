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
