// =====================================================================================
//  EVERY LINE OF TEXT A PLAYER CAN READ IS IN THIS FILE.
//
//  Christian, this is the one file to edit to put the game in your own words:
//   - Change only what is between the 'quotes'. Leave the names on the left alone.
//   - Keep the {curly} bits: the game swaps them for a name or a number.
//     Example: '{name} is back in the fight!'  shows as  'Nova is back in the fight!'
//   - To use an apostrophe inside a line, type \' like this: 'That\'s mine'
//   - <b>bold</b> and <br> (new line) work in the menu, tutorial and how-to-play lines.
//   - {game} anywhere means the game's name below, so a rename is one edit.
// =====================================================================================
const STRINGS = {
  gameName: 'Asteroid Arena',

  // ---- Main menu ----
  menu: {
    sub: 'Collect asteroids and bring them back to your base.',
    sub2: '(And kill your friends in the process lol)',
    namePlaceholder: 'Your name',
    defaultName: 'Pilot',
    create: 'Host a game',
    howTo: 'How to play',
    practice: 'Practice',
    practiceSub: 'vs bots',
    or: 'Got a code?',
    codePlaceholder: '000000',
    join: 'Join',
    badCode: 'Codes are 6 digits.',
    connecting: 'Connecting… (a sleeping server can take about a minute to wake up)',
    reconnecting: 'Reconnecting…',
    rejoining: 'Rejoining your match…',
    lostLobby: 'Lost connection to the lobby.',
    rejoinFail: 'Could not rejoin: the match moved on without you.',
    restarted: 'The server restarted, so that match ended.',
    iosTip: 'On iPhone, play full screen: tap <b>Share</b> {share} in Safari, choose <b>Add to Home Screen</b>, then open {game} from your home screen.',
    installTitle: 'Full screen on iPhone',
    install1: 'Tap the <b>Share</b> button in Safari (square with an arrow).',
    install2: 'Tap <b>Add to Home Screen</b>, then <b>Add</b>.',
    install3: 'Open <b>{game}</b> from your home screen. No tabs or bars.',
    installNote: 'iPhone Safari doesn\'t let websites go full screen by themselves, so this is the way to do it.',
    gotIt: 'Got it',
    rotate: 'Turn your phone sideways to play',
  },

  // ---- Error messages the server can send ----
  errors: {
    serverBusy: 'Server is busy, try again.',
    noLobby: 'No lobby with that code.',
    tvFull: 'Two TVs are already watching that one.', tvIdle: 'Nobody came for a while, so the TV switched off.',
    lobbyFull: 'That lobby is full (8 ships).',
  },

  // ---- Lobby ----
  lobby: {
    code: 'Lobby code',
    ships: '{n}/8 ships',
    ffa: 'Free-for-All',
    gun: 'Gun Game',
    gunNote: 'Kills give you the next weapon. First through all of them wins.',
    teams: 'Teams',
    switchTeam: 'Switch team',
    easy: 'Easy', normal: 'Normal', hard: 'Hard',
    botTag: '{level} bot',
    host: 'host',
    you: 'you',
    away: 'reconnecting…',
    addBot: 'Add bot',
    start: 'Start match',
    waiting: 'Waiting for the host to start…',
    invite: 'Invite',
    leave: 'Leave',
    copied: 'Invite link copied',
    shareText: 'Join my {game} lobby: {code}',
    twist: 'Match twist',
    twistNone: 'Twist: none',
    length: 'Match length',
    min: '{n} min',
  },

  // ---- Match twists (the host picks one in the lobby). Name, then what it does ----
  twists: {
    none: ['None', 'Normal rules'],
    random: ['Random', 'Surprise me'],
    turbo: ['Turbo', 'Boost refills twice as fast'],
    glass: ['Glass Cannons', 'All damage is 60% higher'],
    rich: ['Gold Rush', 'Ore is worth 50% more, more events'],
    heavy: ['Heavy Core', 'Gravity drags everyone to the middle'],
    storm: ['Storm Season', 'Meteor storms all match'],
  },

  // ---- Buttons and labels during a match ----
  hud: {
    boost: 'Boost',
    boostEmpty: 'Empty', boostLetGo: 'Let go', // it only refills once you let go
    boostKey: 'Space',
    decoy: 'Decoy',
    shop: 'Shop',
    emote: 'Emote',
    pts: '{n} Pts',
    goldenTag: 'Final {time}: 2x points',
    rushTag: 'Rush +50%',
    catchUpTag: 'Catch-up +{n}%',
    bountyOnYou: '${n} Bounty on you',
    underdogTag: 'Underdog +{n}% dmg',
    overchargeTag: 'Overcharge',
    cargo: 'Cargo {units}/{cap} · ${value}',
    cargoFull: 'Cargo full · ${value} · Head home',
    enginesOffline: 'Engines offline',
    hullCritical: 'Hull critical · Repair at base',
    turretLock: 'Turret locking on!',
    enemyBase: 'Enemy base',
    intruder: 'Intruder at your base!',
    youWanted: 'You are wanted',
    youOnFire: 'On fire',
    robbing: 'Robbing...',
    warp: 'Warp',
    warping: 'Warping home...',
    gunStep: '{n}/{total} · Next: {weapon}',
    gunLast: '{n}/{total} · Final kill!',
    tooFar: 'Too far',
    space: 'Space',          // who "killed" you when it was the map
    turret: 'Turret',
    release: 'Release!',
    charging: 'Charging',
    fire: 'Fire',
    pushFurther: 'push further to fire',
    move: 'Move', dragHere: 'drag here',
    aimFire: 'Aim + fire', pushEdge: 'push to edge to fire',
    // key list in the corner on computers
    keys: [['WASD', 'fly'], ['Mouse', 'aim'], ['Hold click', 'fire'], ['Hold space', 'boost'], ['Q / scroll', 'swap'],
      ['Right-click / E', 'mine'], ['R', 'decoy'], ['H', 'warp home'], ['T', 'emote'], ['B', 'shop'], ['Tab', 'scores']],
  },

  // ---- Words drawn inside the game world ----
  world: {
    home: 'HOME',
    incoming: 'INCOMING {s}s',
    doubleOre: '2X ORE',
    decoyTag: 'DECOY',
    blocked: 'Blocked',      // placeholder, reword freely: a bubble just stopped a full sniper shot
    revengeTag: 'REVENGE',
    reconnectingTag: '(reconnecting)',
    fdYou: 'YOU HAVE THE FINAL DELIVERY: ${value}. BANK IT!',
    fdOther: 'FINAL DELIVERY ${value}',
    locked: 'LOCKED',
    focus: 'FOCUS',
    derelict: 'DERELICT: SHOOT IT OPEN',
    flare: 'SOLAR FLARE IN {s}',
    core: 'CORE · RARE ORE',
    supply: 'SUPPLY DROP',
    supplyHold: 'HOLD THE ZONE',
    supplyContested: 'CONTESTED',
  },

  // ---- Big banner when YOU get a kill ----
  kill: {
    // One of these at random, never the same twice in a row. Add as many as you like (up to about 14 letters)
    titles: ['GET RECKT', 'SIT DOWN', 'COOKED', 'SKILL ISSUE', 'PACKED UP', 'GO HOME', 'TOO EASY', 'CRY ABOUT IT', 'DELETED',
      'BOZO DOWN', 'LIGHTS OUT', 'BODIED', 'RATIO', 'NEXT', 'GG EZ', 'HOLD THAT', 'STAY DOWN'],
    thirdParty: ['THIRD PARTY', 'KILL STEAL', 'YOINK', 'MINE, THANKS', 'STOLEN', 'FINDERS KEEPERS'], // somebody else did more of the damage
    leaderDown: 'LEADER DOWN',
    multi: [['DOUBLE KILL', 'TWO FOR ONE', 'BOTH OF YOU'], ['TRIPLE KILL', 'WHO ELSE'], ['QUAD KILL', 'SOMEBODY STOP ME'], ['RAMPAGE', 'EVERYBODY GETS ONE']], // 2, 3, 4, 5+ quick kills
    streak3: '{n} KILL STREAK',
    streak5: 'UNSTOPPABLE · {n} STREAK',
    streak8: 'GODLIKE · {n} STREAK',
    cash: '{name} · +${cash}',
    stolen: ' · +{n} pts',
  },

  // ---- When you die ----
  death: {
    title: 'DESTROYED',
    by: 'DESTROYED BY {name}',
    lost: 'Lost {n} pts · ',
    respawn: 'Respawning in {s}',
  },

  // ---- Pop-up alerts at the top of the screen ----
  toast: {
    underdog: 'UNDERDOG: +{n}% damage & extra hull until your next kill',
    revengeHunt: 'REVENGE: get {name} for +$250',
    decoyPickup: 'Holo Decoy +1',
    bubblePickup: 'Bubble Shield! It blocks one hit',
    overchargePickup: 'OVERCHARGE!',
    // sent by the server to everybody
    revenge: 'REVENGE! {name} got back at {victim} (+${cash})',
    backInFight: '{name} is back in the fight!',
    leaderDown: '{name} took down the leader {victim}!',
    fdStopped: '{name} stopped the final delivery! +${cash}',
    derelictBy: '{name} cracked the derelict open! Grab the crates!',
    derelict: 'The derelict broke apart! Grab the crates!',
    freighterDown: '{name} destroyed the freighter!',
    freighterDownAnon: 'Someone destroyed the freighter!',
    fdStart: 'FINAL DELIVERY: the richest cargo is marked. Stop it or bank it!',
    fdCarry: '{name} is carrying ${cash}: stop them!',
    freighterEscaped: 'The freighter escaped.',
    // streaks, mothership, base robbery, contracts
    onFire: '{name} is ON FIRE!',
    wanted: '{name} is WANTED: +${cash} bounty',
    wantedDown: '{name} claimed the bounty on {victim}!',
    bossDown: 'The mothership is down! {name} got the last shot',
    bossEscaped: 'The mothership got away.',
    supplyCracked: '{name} cracked the supply pod!',
    heistYou: '{name} robbed your base! -{n} pts',
    heistMe: 'Heist! You stole {n} pts',
    heist: '{name} robbed {victim}',
    roomPick: 'The room picked the next event',
    contractDone: 'Contract done! +${reward}',
    fdBanked: '{name} banked the final delivery! +{pts} pts',
  },

  // ---- Map events. First line: warning 10 seconds ahead ('' = no warning). Second: when it starts ----
  events: {
    ore2x: ['Double Ore Zone opens in 10s', 'Double Ore Zone is open!'],
    shower: ['Rare asteroid shower incoming', 'Rare asteroids have landed!'],
    giant: ['A giant Void Crystal is coming', 'Giant Void Crystal spotted!'],
    rush: ['', 'Resource Rush! Deliveries pay +50%'],
    freighter: ['Cargo freighter arriving in 10s', 'Freighter in range: blow it up!'],
    blackhole: ['Black hole forming in 10s', 'Black hole! Rich plasma on its edge'],
    golden: ['', 'FINAL {time}: deliveries score double!'],
    derelict: ['A derelict ship is drifting in: 10s', 'Derelict ship! Shoot it open for crates'],
    meteor: ['Meteor storm incoming in 10s', 'Meteor storm! Dodge the red markers, grab the ore'],
    supply: ['Supply drop inbound: 10s', 'Supply pod landed! Hold the zone alone to crack it'],
    boss: ['Something huge is coming: 10s', 'ALIEN MOTHERSHIP! Shoot it for cash'],
  },

  // ---- Shop ----
  shop: {
    upgrades: 'Upgrades', weapons: 'Guns', itemsTab: 'Odds & ends', close: 'Leave',
    // the big button on the counter
    buy: 'Buy ${n}', need: 'Need ${n} more', max: 'Maxed out', full: 'Full up', equip: 'Equip', equipped: 'Equipped', inHand: 'In hand',
    // the paper tags on the shelves
    yours: 'yours', hand: 'in hand', maxTag: 'max', fullTag: 'full',
    note: 'Yours to keep. You carry two; swap switches.',
    decoy: 'Holo Decoy  ×{n}/2',
    decoyDesc: 'Fake copy of your ship. Fools enemies and their missiles.',
    bubble: 'Bubble Shield  ×{n}/1',
    bubbleDesc: 'Blocks one hit, even a full sniper shot. Lost when you die.',
    insurance: 'Cargo Insurance  ×{n}/1',
    insuranceDesc: 'If you die, half your cargo\'s value still pays out as cash.',
    warp: 'Warp Home  ×{n}/1',
    warpDesc: 'Hold still 2 s, then jump to base with your cargo. A hit cancels it.',
    level: 'level {n}/5',
    stats: ['DMG', 'RANGE', 'SPEED'], // the little bars for each gun
  },
  // ---- What Tera says: sarcastic and a flirt. Swap any line for your own; a [list] is picked from at random ----
  toad: {
    name: 'Tera', // the shopkeeper's name: {name} below (and in the tutorial and How to Play) shows this
    meet: "Hey you. I'm {name}. Looking is free. Nothing else is.", // said once, on your first visit
    poor: ['Broke boy.', 'Broke boy. Cute, but broke.', 'Aww. Broke boy wants a present.', "I don't date broke boys."],
    sold: ['Mmm. Good taste. No refunds.', 'Money looks better on me anyway.', 'Keep spending. I might learn your name.'],
    upgrades: 'Come here. Let me make you faster.',
    items: 'For when you panic. And you will, sweetie.',
    guns: {
      pulse: 'The free one. Adorable.',
      scatter: "Get close. Closer. Don't be shy.",
      laser: 'Keep it on them. I like patience.',
      mines: 'Leave a little gift. They never call again.',
      missiles: 'They do the chasing. You just look pretty.',
      ricochet: 'Even your misses hit. You need that.',
      drones: 'Little friends, since you came alone.',
      chain: 'One touch and everybody feels it.',
      harpoon: 'Reel them in. It worked on me once.',
      gravity: 'Pulls everyone in. Like me.',
      sniper: 'Breathe in. Make them wait for it.',
      ion: 'Leaves them frozen. I have that effect too.',
    },
  },
  upgrades: { // name, what one level gives
    cargo: ['Cargo Hold', '+20% capacity'],
    mining: ['Mining Laser', '+15% speed, +10% range'],
    engines: ['Engines', '+8% speed, +12% accel'],
    shields: ['Shields', '+15% shields'],
    hull: ['Hull Plating', '+12% hull'],
    dmg: ['Weapon Damage', '+12% damage'],
    sys: ['Weapon Systems', '−10% cooldown'],
  },
  weapons: { // name, description (keep it short, it sits on a small card), short name on the swap button
    pulse: ['Pulse Cannon', 'Reliable all-rounder', 'PULSE'],
    laser: ['Heat Laser', 'Burns hotter the longer it holds', 'HEAT'],
    scatter: ['Scatter Gun', 'Shotgun blast up close', 'SCAT'],
    missiles: ['Swarm Missiles', 'Lock on to who you aim at', 'MSL'],
    ion: ['Ion Lance', 'Drains shields, stalls engines', 'ION'],
    sniper: ['Sniper Beam', 'Hold, then let go. Full charge kills', 'SNIPE'],
    drones: ['Combat Drones', 'Orbit you and auto-shoot', 'DRONE'],
    gravity: ['Gravity Well', 'Sucks ships in, then explodes', 'GRAV'],
    chain: ['Chain Lightning', 'Jumps between nearby enemies', 'ZAP'],
    mines: ['Mine Layer', 'Drop mines behind you. Run!', 'MINE'],
    ricochet: ['Ricochet Disc', 'Bounces off rocks, hits harder', 'DISC'],
    harpoon: ['Harpoon', 'Hook a ship and steal its cargo', 'HOOK'],
  },

  // ---- Contracts: small side missions that pay cash. {need} is the target number ----
  contracts: {
    title: 'CONTRACT',
    mine: 'Mine {need} ore',
    bank: 'Bank {need} points in one trip',
    kill: 'Destroy a ship',
    kill2: 'Kill with your 2nd weapon',
    rob: 'Rob an enemy base',
    hits: 'Land {need} hits in a row',
    boss: 'Damage the mothership',
  },

  // ---- Quick chat bubbles over your ship ----
  emotes: ['GG', 'lol', 'Mine!', 'Run!', 'Truce?', 'Come here'],

  // ---- Leaderboard ----
  board: {
    title: 'LEADERBOARD', code: 'CODE {code}', ms: ' · {n}MS', howTo: 'How to play', leave: 'Leave match',
    leaveYes: 'Yes, leave', leaveNo: 'Stay',
    blue: 'Blue {n}', red: 'Red {n}',
  },

  // ---- End of match ----
  end: {
    over: 'MATCH OVER', draw: 'It\'s a draw!', wins: '{name} wins!', bot: '(bot)',
    again: 'Play again', rematch: 'Rematch', ready: 'Ready! Waiting for the others…', toLobby: 'Back to lobby',
    wantRematch: '{n}/{total} want a rematch', waitHost: 'Waiting for the host…', leave: 'Leave',
    blue: 'Blue', red: 'Red',
    step: 'step {n}',
  },
  awards: { // award name, then the number line under it
    topMiner: ['Top Miner', '{n} ore mined'],
    pirate: ['Pirate', '{n} value stolen'],
    survivor: ['Survivor', '{n} deaths'],
    survivorOne: ['Survivor', '{n} death'],
  },

  // ---- Your pilot career (saved on this device only) ----
  career: {
    level: 'LVL {n}',
    xp: '{have}/{need} XP',
    xpGain: '+{n} XP',
    levelUp: 'LEVEL UP!',
    newBest: 'NEW BEST!',
    totals: 'Matches {matches} · Kills {kills} · Best {best}',
    // ranks: [level you need, title]
    ranks: [[1, 'Space Rookie'], [3, 'Rock Hauler'], [5, 'Ore Runner'], [8, 'Belt Raider'], [12, 'Void Hunter'], [16, 'Star Captain'], [20, 'Arena Legend'], [30, 'Asteroid God']],
    // where the XP came from
    xpMatch: 'Match', xpKills: 'Kills', xpPoints: 'Points', xpPlace: 'Placing',
  },

  // ---- Ship looks (unlocked by career level) ----
  looks: {
    button: 'Paint shop', title: 'Paint', paint: 'PAINT', trail: 'Boost trail', locked: 'LVL {n}', done: 'Done',
    paints: ['Stock', 'Stripes', 'Split', 'Chevron', 'Camo', 'Circuit', 'Gold', 'Void'],
    trails: ['Standard', 'Twin', 'Sparks', 'Bubbles', 'Ember', 'Rainbow'],
  },

  // ---- How to play screen ----
  how: {
    title: 'How to play', back: 'Back', prev: 'Previous', next: 'Next page',
    // 4 pages. Each box is: ['picture', 'HEADING', 'text on phones', 'text on computers (leave out if the same)'].
    // Don't change the first word of a box: it picks the picture.
    pages: [
      { name: 'Basics', boxes: [
        ['ship', 'FLY', 'Drag with your <b>left thumb</b>. Hold <b>BOOST</b> to dash.', '<b>WASD</b> to fly. Hold <b>Space</b> to dash.'],
        ['aim', 'SHOOT', 'Drag your <b>right thumb</b> to aim. Push to the edge to fire.', 'Aim with the <b>mouse</b>, hold left click to fire.'],
        ['ore', 'MINE', '<b>Tap a rock.</b> The best ore is in the middle.', '<b>Right-click a rock</b> or press <b>E</b>. The best ore is in the middle.'],
        ['home', 'BANK IT', 'Fly home (the <b>H</b> arrow) to turn ore into points and cash. Most points wins.'],
      ] },
      { name: 'Fighting', boxes: [
        ['skull', 'KILLS', 'A kill drops their cargo and <b>steals some of their points</b>.'],
        ['crown', 'BOUNTY', 'The leader has a price on their head. Take them down.'],
        ['bolt', 'DODGE', '<b>Boost</b> or hide behind a rock to shake missiles.'],
        ['swap', 'WEAPONS', 'You hold two. Tap <b>swap</b> to change.', 'You hold two. <b>Q</b> or scroll to swap.'],
      ] },
      { name: 'Shop', boxes: [
        ['cash', 'SHOP', 'Visit {name} at your base. She sells ship upgrades and 12 weapons.', 'Press <b>B</b> at your base. {name} is in: she sells upgrades and 12 weapons.'],
        ['bubble', 'BUBBLE · DECOY', 'A bubble blocks one hit. A decoy is a fake you.', 'A bubble blocks one hit. <b>R</b> drops a fake you.'],
        ['warp', 'WARP HOME', 'Hold still 2 s and you jump to base with your cargo.', 'Press <b>H</b>, hold still 2 s, jump to base with your cargo.'],
        ['shield', 'INSURANCE', 'Die with cargo and you still get paid for half of it.'],
      ] },
      { name: 'Events', boxes: [
        ['star', 'EVENTS', 'Gold marks on the map: supply drops, meteors, a Mothership. Go there for loot.'],
        ['bomb', 'DANGER', 'Cracked glowing rocks explode. Robbing an empty base steals points.'],
        ['double', 'FINALE', 'The last stretch <b>scores double</b>.'],
        ['gun', 'GUN GAME', 'No shop, no ore. Kills give you the next weapon.'],
      ] },
    ],
  },

  // ---- First match: learn by doing. One thing at a time, it moves on when you do it ----
  tutorial: {
    step: 'FIRST FLIGHT · {n}/{total}', skip: 'Skip', next: 'Next', good: 'Nice!',
    shopHint: '{name} here. Buy something, or press Leave.', ready: 'You are ready. Good hunting!',
    touch: [
      '<b>FLY:</b> drag with your <b>left thumb</b>.',
      '<b>SHOOT:</b> drag your <b>right thumb</b> all the way to the edge.',
      '<b>MINE:</b> fly near a rock and <b>tap it</b>.',
      '<b>BANK:</b> follow the <b>H</b> arrow home.',
      '<b>SHOP:</b> at your base, tap <b>SHOP</b>.',
    ],
    pc: [
      '<b>FLY:</b> use <kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd>.',
      '<b>SHOOT:</b> aim with the mouse and <b>hold left click</b>.',
      '<b>MINE:</b> <b>right-click a rock</b> (or press <kbd>E</kbd> near one).',
      '<b>BANK:</b> follow the <b>H</b> arrow home.',
      '<b>SHOP:</b> at your base, press <kbd>B</kbd>.',
    ],
  },

  // ---- Hangar TV: a PC on the big screen shows the match (Party Mode). All placeholders, reword freely.
  // {a} and {b} are pilots, {n} is a number. Lists of lines take turns.
  tv: {
    channel: 'Hangar TV', live: 'Live',
    menu: 'TV mode', menuSub: 'Put the match on the big screen',
    ask: 'What\'s on tonight?',
    party: 'Start a party', partySub: 'This screen hosts. Everybody plays on their phone.',
    watch: 'Show a running game', watchGo: 'Show it', back: 'Back',
    restarted: 'The server restarted. Same code, join again.',
    // the big ticket in the TV lobby
    scan: 'Scan to play', typeIt: 'or go to {host} and type', empty: 'Nobody here yet',
    min: 'Two ships minimum. Bots count.', start: 'Start', addBot: '+ Bot', dropBot: '- Bot', min1: 'min',
    // on the phones
    phoneWait: 'The TV starts the match', phoneSoon: 'Look up. Starting.', phoneRematch: 'The TV starts the next one', phoneMusic: 'The TV plays the music.',
    // before the match
    tonight: 'Tonight', wins: '{n} wins tonight', win1: '1 win tonight', rookie: 'No wins yet tonight', botCard: 'Not a real person', go: 'Go',
    // the scoreboard at the top
    ffa: 'Free-for-all', team: 'Teams', gun: 'Gun Game', double: 'Double points', replay: 'Replay', step: '{n}/{total}', code: 'Join {code}',
    best: 'Play of the match', cargo: '${n} on board', kd: '{k} kills, {d} deaths', docked: 'In the shop', down: 'Back in {n}',
    vote: 'What happens next?', voteSub: 'Shout it out', votePicked: 'The room picked',
    eventNames: { meteor: 'Meteor storm', blackhole: 'Black hole', shower: 'Rare asteroids', ore2x: 'Double ore', rush: 'Resource rush', giant: 'Giant crystal',
      freighter: 'Cargo freighter', derelict: 'Drifting wreck', supply: 'Supply drop', boss: 'Mothership', golden: 'Double points' },
    keys: [['1-8', 'follow a pilot'], ['0', 'whole map'], ['A', 'automatic'], ['R', 'replay'], ['H', 'graphics'], ['F', 'full screen'], ['Esc', 'menu'], ['K', 'close this']],
    paused: 'Party menu', resume: 'Back to the show', stop: 'End this match', leave: 'Leave the party', sure: 'Sure? Press again',
    // after the match
    over: 'Final whistle', winner: '{a} wins', winnerTeam: '{a} team wins', draw: 'Nobody wins. Impressive.', awardsHead: 'Awards', table: 'Final scores', oneWin: '1 win', nWins: '{n} wins',
    next: 'Next match in {n}', hold: 'On hold', nobody: 'Waiting for a pilot', change: 'Change rules', now: 'Start now', wait: 'Wait', unwait: 'Carry on',
    // headline, then the smaller line under it
    stories: {
      lead: ['{a} takes the lead', '{n} points clear'],
      robbing: ['{a} is in {b}\'s base', '{b} has no idea'],
      robbed: ['{a} robbed {b}', '{n} points gone'],
      haul: ['{a} is carrying ${n}', 'Long way home'],
      hauldead: ['{a} lost the lot', '{b} got there first'],
      bigbank: ['{a} banks {n} points', 'All in one trip'],
      snipe: ['{a} has {b} lined up', 'Somebody tell {b}'],
      leaderdown: ['{a} is down', '{b} got the leader'],
      rival: ['{a} got {b} again', 'That makes {n}'],
      revenge: ['{a} got even', '{b} had it coming'],
      streak: ['{a} is on fire', '{n} kills in a row'],
      wanted: ['{a} is wanted', '{n} kills. There is a bounty.'],
      comeback: ['{a} is climbing', 'Up to number {n}'],
      unlucky: ['{a} is having a day', '{n} deaths, no kills'],
      event: ['{e}', 'In {n} seconds'],
      boss: ['Mothership', 'It is bigger than it looks'],
      supply: ['Fight over the supply pod', 'One of them has to leave'],
      join: ['{a} is here', 'Late, but here'],
      gone: ['{a} dropped out', 'The ship is still there. For now.'],
      final: ['Double points', 'Until the whistle'],
      closing: ['One minute left', '{a} leads {b} by {n}'],
      quiet: ['Quiet out there', 'Too quiet'],
      picked: ['{e}', 'The room picked it'],
    },
    // what Tera says into her headset
    tera: {
      lead: ['New number one. I give it a minute.', '{a} on top. Suits you, honey.', '{a} leads. Everybody look jealous.'],
      robbed: ['{b}, honey, lock your door.', '{a} went through {b}\'s drawers. Bold.', 'That was {b}\'s money. Was.'],
      hauldead: ['{a} was so close to being rich. I would have called.', 'All that cargo. All over the floor.', '{b} just got a present from {a}.'],
      leaderdown: ['{b} took {a} off the top. I felt that.', 'Goodnight, {a}. {b} sends kisses.', 'The leader is down. I need a minute.'],
      rival: ['{a} and {b} should just get a room.', '{n} times now, {b}. It\'s personal.', 'Read the room, {b}.'],
      wanted: ['{a} is wanted. Not by me. Maybe by me.', 'Trouble looks good on {a}.', 'Somebody stop {a}. Slowly.'],
      comeback: ['Look who woke up. Hi, {a}.', '{a} is climbing. I like the view.', 'Number {n} now. Keep going, {a}.'],
      unlucky: ['{a} is just here for the respawns.', '{a}, sweetie. Dodge.', 'I\'d hug {a}, but they\'d explode.'],
      final: ['Everything counts double. Now it gets ugly.', 'Double points. Loosen your collar.', 'Last stretch. Impress me.'],
      quiet: ['Anyone want to do something?', 'I dressed up for this?', 'I\'ve seen rocks with more drive.'],
      intro: ['Pilots. Try to look dangerous.', 'Fresh meat. Lovely.', 'Buckle up. Or don\'t.'],
      over: ['That\'s it. Thumbs down, everybody.', 'Done already? Typical.', 'And breathe.'],
      podium: ['{a}, come see me after the show.', 'Well done, {a}. I had money on somebody else.', '{a} wins. I always knew. I didn\'t.'],
    },
    awards: {
      mvp: ['Pilot of the match', 'rated {n}'],
      hunter: ['Most Wanted', '{n} kills'],
      bigtrip: ['Biggest Payday', '{n} points in one trip'],
      topMiner: ['Rock Bottom', '{n} ore mined'],
      pirate: ['Sticky Fingers', '{n} worth of stolen cargo'],
      robber: ['Burglar', '{n} bases robbed'],
      longshot: ['Long Arm', 'hit from {n} away'],
      punchbag: ['Punching Bag', 'took {n} damage'],
      unlucky: ['Frequent Flyer', '{n} respawns'],
      boss: ['Front Runner', 'led for {n} seconds'],
      camera: ['Camera Hog', 'on screen {n} seconds'],
    },
  },

  // ---- "Reconnecting" box and sound menu ----
  misc: {
    reconnTitle: 'Reconnecting…',
    reconnSub: 'Your ship is waiting with shields up · {s}s',
    music: 'Music', effects: 'Effects', scanlines: 'Scanlines',
  },
};

// Fills the {curly} bits in a line. Unknown names are left as they are.
const lastPick = new Map();
function pick(list) { // a random line from a list, not the one shown last time; a single line stays itself
  if (!Array.isArray(list)) return list;
  const rest = list.length > 1 ? list.filter(x => x !== lastPick.get(list)) : list, x = rest[Math.random() * rest.length | 0];
  lastPick.set(list, x);
  return x;
}
function say(line, vals) {
  return String(line).replace(/\{(\w+)\}/g, (m, k) => k === 'game' ? STRINGS.gameName : vals && vals[k] !== undefined ? vals[k] : m);
}
// Text sent by the server: a key into one of the lists above (with its values), or an already written line.
function serverSay(group, x, vals) {
  return say(Object.prototype.hasOwnProperty.call(STRINGS[group], x) ? STRINGS[group][x] : x, vals);
}
