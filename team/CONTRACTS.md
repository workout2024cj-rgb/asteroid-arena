
## Bubble shield look (Art + FX) - agreed by both
- Shared: round glass bubble, light from the top left. Lit rim `#d8fff2`, rim `#86c9a4`, glass/shadow side `#2f6f73`, gloss `#fffaf0` (one bent streak top left, one loose dot), short counter-gleam bottom right. Pop shards use the same colors.
- On ships FX adds a 1-pixel `#191320` outline and a 4-step wobble. The name tag sits 4 game pixels higher while flag 128 is up (Art, drawShip).
- Only on the item: tiny pale ship inside, brass clamp `#efb144` / `#d9692f` underneath. One drawing for map and shop: `ART.bubbleItem(frame 0-3)`.
- Art draws the pickup itself in `drawPickups` (render-world.js) and no longer calls `drawBubble`. FX draws the bubble on ships, its hit, pop and pick-up burst in fx.js.
- Small icon: `ICONS.bubble` in state.js (Art). Use `iconSVG('bubble', px)` or `drawIcon('bubble', x, y, px, color)`. UI decides where.

## Sniper, boost and bubble sounds (Sound + FX + Server) - agreed by all three
- `SND.hold(name, shipId, volume, x, y, 0..1)`: call every frame while it lasts, it stops by itself. Used for `'charge'` (every charging sniper, also when full).
- `SND.shot(x1, y1, x2, y2, isMine, isFull, 0..1)`: the only call for a sniper shot.
- `SND.play('full')` when your charge reaches 10; `SND.play('aimed', 1, undefined, undefined, 0..1)` every frame someone aims at you.
- `SND.play('bubbleUp', 1)`; `SND.play('bubblePop', 1.4, x, y, big)`, big = 1 when it stopped a full sniper shot. Bursts: 0.06 s normal, 0.10 s big.
- The fizzle and all boost sounds start inside audio.js, from the charge ending and from the predicted `me` (`boostT`, `bl`, `en`). Nobody calls them.

## Party Mode sounds (Sound; FX and UI call them)
- `SND.play('tvSting')` replay in and out (stab lands 0.20 s after the call), `'tvLead'` new number one, `'tvTick'` clock 10..1, `'tvHorn'` match over.
- `SND.quiet(1|0)`: mutes everything except `tv...` sounds, for live messages pumped during a replay. `SND.tvShips(list)`: once per drawn frame on the TV.
- audio.js reads `cam`, `cast.shot.view`, `cast.shot.ids`, `cast.replay`, `cast.rate`, `tv`, `party.party`.

## TV scenes (Art -> UI)
All three: `const L = ART.show(host, kind, data)`. Boxes in L are `{x, y, w, h}` in screen px inside the host. Host needs `position` and a size. `L.onresize = l => ...` works as in the shop. Calling show again with new data redraws and gives new boxes.
- `'desk'`, `{}`: see-through background, drawn bottom centre at the biggest whole scale that fits 100 x 98 art px. A 300 x 300 host gives scale 3, 200 x 200 gives 2, so on a 768p screen use 200, not 213. `L.tera` = her head (put the speech bubble's tail there), `L.desk`.
- `ART.talk(ms, mood)`: mouth moves for ms, mood stays 1.5 s longer. mood: nothing (normal), `'bored'`, `'thrilled'`, `'unimpressed'`. The shop's `ART.talk()` is unchanged. Suggested: lead/final/hauldead-by-a-hair = thrilled, quiet = bored, unlucky/robbed = unimpressed.
- `'tvlobby'`, `{ships: [{color, paint}]}` up to 8: `L.ticket` = clean paper (QR + code + address), `L.strip` = plate for the settings, `L.spots[i]` = `{x, y, w}` name goes under ship i (same as the phone lobby), `L.floorY`. New ships roll in by themselves.
- `'podium'`, `{ships: [1st, 2nd, 3rd]}`: `L.p1 L.p2 L.p3` = paper on each block for name + points, `L.s1 L.s2 L.s3` = the ships. With two ships there is no p3/s3. The numbers 1 2 3 are painted already; confetti falls behind your text.
