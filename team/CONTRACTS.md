
## Bubble shield look (Art + FX) - agreed by both
- Shared: round glass bubble, light from the top left. Lit rim `#d8fff2`, rim `#86c9a4`, glass/shadow side `#2f6f73`, gloss `#fffaf0` (one bent streak top left, one loose dot), short counter-gleam bottom right. Pop shards use the same colors.
- On ships FX adds a 1-pixel `#191320` outline and a 4-step wobble. The name tag sits 4 game pixels higher while flag 128 is up (Art, drawShip).
- Only on the item: tiny pale ship inside, brass clamp `#efb144` / `#d9692f` underneath. One drawing for map and shop: `ART.bubbleItem(frame 0-3)`.
- Art draws the pickup itself in `drawPickups` (render-world.js) and no longer calls `drawBubble`. FX draws the bubble on ships, its hit, pop and pick-up burst in fx.js.
- Small icon: `ICONS.bubble` in state.js (Art). Use `iconSVG('bubble', px)` or `drawIcon('bubble', x, y, px, color)`. UI decides where.
