# Phone playtest: the biggest problems, worst first

Played on the version from before today's changes, in a pretend phone (Chrome with real touch input) at 844x390, 667x375 and 844x390 with a notch. Not on a real iPhone.
Played: menu, How to Play, first-flight tutorial, practice, a lobby with three phones, Free-for-All, Teams and Gun Game, two full 5-minute matches against bots, results, rematch, all 12 weapons bought with real taps, dying, leaving, coming back, a locked phone, turning the phone.
"Confirmed" = I made it happen at least twice. To set up some moments quickly (a death, a Blue win, cash) I placed them with a test tool; the taps and the pictures are real.

**The game never crashed or showed an error.** Numbers 1 to 6 matter most; 7 to 10 are real but smaller.

## 1. Lock your phone or answer a text for 45 seconds and your game is gone
- **What happens:** you land on the main menu. The code is gone from the screen and nothing says what happened (at best "Reconnecting...", then blank). In a match, typing the code again puts you back in with 0 points and $0. The worst case is the host: tapping Host, then opening Messages to send friends the code, is exactly this.
- **Steps:** Host a game. Leave the browser for 45 s. Come back. Same in a match with points.
- **How often:** host in the lobby 2 of 2, player in a match 1 of 1 (tried once). Coming back after 12 s works perfectly. I faked "away" by cutting the connection; a real locked iPhone should act the same but is not tested.
- **Suspected, not seen:** from the code, a lobby nobody is connected to is deleted about 60 to 90 s after the host is dropped, so friends would then get "No lobby with that code."
- **Who:** Server (keep the seat and points longer, 2 to 5 minutes), UI (say what happened, keep the code filled in with one big Rejoin).
- **Why it matters:** this can kill the party before the first match.
- ![](bugs/01.png)

## 2. "Leave match" pops up under your left thumb when you die *(UI says fixed, on UI's copy; not rechecked by me)*
- **What happens:** the scoreboard opens on the left, over the movement stick. One tap on Leave match throws you out, no question asked, and your points are lost.
- **Steps:** play with both thumbs, die, put your left thumb back down where the stick was.
- **How often:** the board opens on every death. About 1 in 9 spots in the left-thumb area is Leave match, and another 1 in 10 is How to play. One tap left the match 2 of 2.
- **Who:** UI
- **Why it matters:** people grab the stick again right after dying. Losing a 14-minute match to that is a rage quit.
- ![](bugs/02.png)

## 3. Teams: Blue wins, the screen says "Red wins!" *(UI says fixed, on UI's copy; not rechecked by me)*
- **Steps:** Teams match, Blue ends with more points.
- **How often:** 2 of 2 matches, on both phones I checked. The points under it are right (Blue 5,000, Red 200).
- **Who:** UI
- **Why it matters:** the one line everybody looks at is wrong.
- ![](bugs/03.png)

## 4. You can be shot while shopping and not notice
- **What happens:** the shop covers the whole screen. Your ship is still out there and can be hit. I lost 42 of 115 health and nothing on the shop screen changed: no health bar, no warning. The shop also opens by itself whenever you touch your base with $150 or more, so flying through your base mid-fight blanks the fight for about half a second.
- **Steps:** (a) stand in your base with the shop open while someone shoots you. (b) with $150+, fly straight through your base.
- **How often:** (a) damage with no sign: 1 test, and the code has no protection while shopping. (b) 2 of 2 passes.
- **Not a free kill so far:** a Normal bot next to me for 25 s did not kill me.
- **Who:** UI (show health, flash red, close on a hit; only open by itself if you have stopped), Gameplay (decide if shopping should be safe)
- **Why it matters:** dying to something you were not allowed to see feels like cheating.
- ![](bugs/04.png)

## 5. The tutorial sends you shopping with $18
- **What happens:** the "mine" step is done after 8 ore, so it sends you home with about 11 ore. In the common grey rock that is worth about $20 and the cheapest thing costs $150. The last lesson is "Need $132 more". Even a completely full first load of grey rock pays about $120 to $138, still not enough.
- **Steps:** Practice, do exactly what each step says.
- **How often:** told to go home with 11 to 12 ore 2 of 2; the shop then said "Need $132 more" 2 of 2 (I set the load to 9 grey ore, $18, for that part). My full first load paid $131.
- **Who:** Gameplay (give enough cash for one upgrade in the first practice, or a cheaper first upgrade), UI (tutorial wording)
- **Why it matters:** the first shop visit should be the "ooh" moment. Now it is a locked door.
- ![](bugs/05.png)

## 6. The shop shelves have pictures and prices but no names
- **What happens:** 12 guns, 7 upgrades and 4 items are small pictures. To learn what something is you tap it and read the counter, one at a time, while the match runs.
- **Steps:** open Guns for the first time and try to find the sniper.
- **How often:** always.
- **Who:** UI (short names already exist, like SNIPE and ZAP on the swap button)
- **Why it matters:** a new player buys the first thing they recognise, or leaves.
- ![](bugs/06.png)

## 7. Nobody tells you how to boost and shoot at the same time
- **What happens:** Boost sits on the right, where the shooting thumb is, so using the button means you stop shooting. There is a good second way (tap the left side, then touch again and hold), but no screen mentions it. The tutorial never mentions boost at all.
- **Steps:** read the tutorial and all four How to Play pages.
- **How often:** always. Also: with a second gun and a decoy, about 1 in 3 spots in the lower right thumb area is a button, not the aiming stick.
- **Who:** UI
- **Why it matters:** boost is how you dodge missiles and escape. Your friends will think you can't do both.
- ![](bugs/07.png)

## 8. Gun Game talks about money that does not exist
- **What happens:** after a death: "REVENGE: get nolarp32 for +$250". The corner says "Catch-up +15%". Gun Game has no cash, no shop and no deliveries, so neither does anything.
- **Steps:** Gun Game, die once.
- **How often:** 3 of 3 matches.
- **Who:** UI (hide both in Gun Game)
- **Why it matters:** new players chase a reward that never comes.
- ![](bugs/08.png)

## 9. "How to play" during a match gives you the beginner tutorial, not the help
- **What happens:** the button on the scoreboard restarts "FLY: drag with your left thumb" over your match. The How to Play pages (weapons, warp, events) can only be read from the main menu.
- **Steps:** in a match, scoreboard, How to play.
- **How often:** 2 of 2.
- **Who:** UI
- **Why it matters:** the moment you want to know what a warp does is during the match.
- ![](bugs/09.png)

## 10. Small phones: the scoreboard covers who killed you
- **What happens:** at 667x375 the scoreboard hides the left edge of the red "DESTROYED BY" sign, and the sign touches the map.
- **Steps:** 667x375, die.
- **How often:** every death I looked at (4 of 4).
- **Who:** UI (check it together with number 2)
- **Why it matters:** it looks broken, and you want to know who got you.
- ![](bugs/10.png)

## Smaller finds
- 667x375, 8 ships in the lobby: long names run into each other ("Teralover43rockeater_8"). Also the last two on a phone with a notch.
- The tutorial strip covers the end of the contract line in the top left corner.
- A message can leak into the next match: "REVENGE" from Gun Game was still showing after I left and started a Free-for-All (seen once).
- White text in the top left is hard to read when a rock is behind it.
- An invite link fills in the code, but the big orange button still says "Host a game", not "Join" (Party Mode plan already covers this).
- Your ship is orange in the menu and blue in the match.

## Suspected, not confirmed
- Invite shows nothing if the phone refuses to copy the link. My test browser refused it, a real phone may not.
- Bots may be tough for beginners: my simple test pilot came last twice (Free-for-All 2,646 points against 8,325; Gun Game 1 kill, 10 deaths). It aims badly, so this needs a real person.

## Works well
Joining by code, wrong codes, joining a full bot lobby, joining a running match, the host leaving, rematch, a 12-second lock, reloading the page, turning the phone, all 12 weapons (the mine was dropped, I did not test its blast), and the layout next to a notch.
