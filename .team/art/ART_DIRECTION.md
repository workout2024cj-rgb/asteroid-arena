# Art direction: "The Hangar"

Christian: "I want better ui that looks like an indie game and less like ai."
Look at `both.png` first. `art.js` holds the drawing code, `mock.html` the layout, `node shot.js` renders both.

## The idea
Every screen is a PLACE or a THING in the game's world, not a panel floating on a background.

| Screen | What it is |
|---|---|
| Menu | Your hangar. Your ship is parked there in your own color and paint. Buttons are notes on a cork board |
| Shop | A counter run by Tera the toad (she; name from Christian). Goods stand on shelves with paper price tags. The toad says one short line about what you tap |
| Lobby | The same hangar at launch: ships parked in a row, one per player, name painted on the floor. Code on a big paper ticket |
| Paint shop | Your ship large on the hangar floor, paint cans to tap |
| How to Play | A worn paper manual, one page at a time |
| End screen | Paper scoreboard pinned to the board, winner's ship parked in front |
| HUD | Almost nothing: small solid pieces in the same palette, no boxes around text |

## Rules
1. **One palette**, the 17 colors in `PAL` (art.js). Player colors and ore colors stay as they are so everyone can be told apart.
2. **Never**: cyan neon outlines, glows, glassy panels, gradients, notched-corner boxes, rows of identical cards, letter-spaced capital headings, a border around everything.
3. Orange plate = the ONE main action on a screen. Paper = everything else you can tap. Green paper = yours/owned/ready. Red ink = can't afford or danger.
4. **Uneven on purpose**: notes differ in size and position. Keep text itself straight and on whole pixels (no CSS rotation, it blurs pixel type).
5. Type: Jersey 10 for all reading text, sentence case. The rock logo font only for the game name and huge moments (ELIMINATED).
6. Few words, plain and a bit dry. No exclamation marks everywhere, no "unleash", "epic". All in STRINGS, toad lines too, marked as placeholders for Christian to rewrite.
7. Things move a little: cat's tail, lamp flicker, toad blinks, rocks drift past the window. 2-4 frame steps, never smooth easing. Still when the player asks for reduced motion.
8. Buttons press down by 2-4 px. Touch targets at least 44 px, also when the paper looks smaller.
9. No em dashes or emoji in game text.

## Known flaws in the mockup, fix while building
- "How to play" wraps out of its note; the toad's speech bubble is too tall and narrow (put it wider, above the toad) and its tail is a square.
- The Buy button and its price must fit $2,800 and "Need $400 more".
- The logo must work with ANY name from STRINGS.gameName, one to three words.

## Technical
- Scenes are drawn once to a canvas per size and cached; only small moving bits redraw, at about 8 fps, and not while a match is running.
- Drawn in code, no image files. Budget: +25 KB raw.
- Every screen at 667x375, 844x390, 932x430 (notch), 1366x768, 1920x1080. Scenes extend at the edges, pixels scale by whole numbers.
