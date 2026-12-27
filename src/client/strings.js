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
    create: 'Create lobby',
    howTo: 'How to play',
    practice: 'Practice vs bots',
    or: 'OR JOIN WITH A CODE',
    codePlaceholder: '6-digit code',
    join: 'Join',
    badCode: 'Codes are 6 digits.',
    connecting: 'Connecting… (a sleeping server can take about a minute to wake up)',
    reconnecting: 'Reconnecting…',
    rejoining: 'Rejoining your match…',
    lostLobby: 'Lost connection to the lobby.',
    rejoinFail: 'Could not rejoin: the match moved on without you.',
    restarted: 'The server restarted, so that match ended.',
    iosTip: 'On iPhone, play full screen: tap <b>Share</b> {share} in Safari, choose <b>Add to Home Screen</b>, then open {game} from your home screen.',
    installTitle: 'FULL SCREEN ON IPHONE',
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
    lobbyFull: 'That lobby is full (8 ships).',
  },

  // ---- Lobby ----
  lobby: {
    code: 'LOBBY CODE',
    ships: '{n}/8 ships',
    ffa: 'Free-for-All',
    gun: 'Gun Game',
    gunNote: 'Every kill gives you the next weapon. First through all of them wins.',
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
    twist: 'MATCH TWIST',
    length: 'MATCH LENGTH',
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
    boost: 'BOOST',
    boostEmpty: 'EMPTY',
    decoy: 'DECOY',
    shop: 'SHOP',
    emote: 'EMOTE',
    pts: '{n} PTS',
    goldenTag: 'FINAL {time}: 2X POINTS',
    rushTag: 'RUSH +50%',
    catchUpTag: 'CATCH-UP +{n}%',
    bountyOnYou: '${n} BOUNTY ON YOU',
    underdogTag: 'UNDERDOG +{n}% DMG',
    overchargeTag: 'OVERCHARGE',
    cargo: 'CARGO {units}/{cap} · ${value}',
    cargoFull: 'CARGO FULL · ${value} · HEAD HOME',
    enginesOffline: 'ENGINES OFFLINE',
    hullCritical: 'HULL CRITICAL · REPAIR AT BASE',
    turretLock: 'TURRET LOCKING ON!',
    enemyBase: 'ENEMY BASE',
    intruder: 'INTRUDER AT YOUR BASE!',
    youWanted: 'YOU ARE WANTED',
    youOnFire: 'ON FIRE',
    robbing: 'ROBBING...',
    warp: 'WARP',
    warping: 'WARPING HOME...',
    gunStep: '{n}/{total} · NEXT: {weapon}',
    gunLast: '{n}/{total} · FINAL KILL!',
    tooFar: 'Too far',
    space: 'Space',          // who "killed" you when it was the map
    turret: 'Turret',
    release: 'RELEASE!',
    charging: 'CHARGING',
    fire: 'FIRE',
    pushFurther: 'push further to fire',
    move: 'MOVE', dragHere: 'drag here',
    aimFire: 'AIM + FIRE', pushEdge: 'push to edge to fire',
    // key list in the corner on computers
    keys: [['WASD', 'fly'], ['MOUSE', 'aim'], ['HOLD CLICK', 'fire'], ['HOLD SPACE', 'boost'], ['Q / SCROLL', 'swap'],
      ['RIGHT-CLICK / E', 'mine'], ['R', 'decoy'], ['H', 'warp home'], ['T', 'emote'], ['B', 'shop'], ['TAB', 'scores']],
  },

  // ---- Words drawn inside the game world ----
  world: {
    home: 'HOME',
    incoming: 'INCOMING {s}s',
    doubleOre: '2X ORE',
    decoyTag: 'DECOY',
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
    eliminated: 'ELIMINATED',
    leaderDown: 'LEADER DOWN',
    multi: ['DOUBLE KILL', 'TRIPLE KILL', 'QUAD KILL', 'RAMPAGE'],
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
    upgrades: 'Upgrades', weapons: 'Weapons', itemsTab: 'Items', close: 'Close',
    buy: 'Buy ${n}', max: 'MAX', full: 'FULL', equip: 'Equip', equipped: 'EQUIPPED', inHand: 'IN HAND',
    note: 'Weapons you buy are yours to keep. Two are equipped; the swap button switches between them. Equipping replaces the one in your hands.',
    decoy: 'Holo Decoy  ×{n}/2',
    decoyDesc: 'Fake copy of your ship. Fools enemies and their missiles.',
    bubble: 'Bubble Shield  ×{n}/1',
    bubbleDesc: 'Blocks one hit, even a full sniper shot. Lost when you die.',
    insurance: 'Cargo Insurance  ×{n}/1',
    insuranceDesc: 'If you die, half your cargo\'s value still pays out as cash.',
    warp: 'Warp Home  ×{n}/1',
    warpDesc: 'Hold still 2 s, then jump to base with your cargo. A hit cancels it.',
    stats: ['DMG', 'RANGE', 'SPEED'], // the little bars on each weapon card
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
    button: 'Ship looks', title: 'SHIP LOOKS', paint: 'PAINT', trail: 'BOOST TRAIL', locked: 'LVL {n}', done: 'Done',
    paints: ['Stock', 'Stripes', 'Split', 'Chevron', 'Camo', 'Circuit', 'Gold', 'Void'],
    trails: ['Standard', 'Twin', 'Sparks', 'Bubbles', 'Ember', 'Rainbow'],
  },

  // ---- How to play screen ----
  how: {
    title: 'HOW TO PLAY',
    goalH: 'GOAL',
    goal: 'Bank the most points before the timer runs out. Points come from <b>delivering ore</b> to your base, and from <b>stealing</b> them in kills.',
    controlsH: 'CONTROLS',
    touch: '<b>Left thumb</b>: drag to fly. <b>Right thumb</b>: drag to aim, <b>push to the edge to fire</b>. <b>Hold BOOST</b> to dash, <b>&#8646;</b> swaps weapons. <b>Tap an asteroid</b> to mine it.',
    pc1: '<kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> fly &middot; <b>mouse</b> aims &middot; <b>hold left click</b> to fire',
    pc2: '<b>Hold</b> <kbd>Space</kbd> to boost &middot; <kbd>Q</kbd> or <b>scroll</b> swap weapons',
    pc3: '<b>Right-click an asteroid</b> or <kbd>E</kbd> to mine &middot; <kbd>B</kbd> shop at base',
    pc4: '<kbd>R</kbd> holo decoy &middot; <kbd>H</kbd> warp home &middot; <kbd>T</kbd> emotes &middot; <kbd>Tab</kbd> scores &middot; <kbd>F</kbd> full screen &middot; <kbd>Esc</kbd> close menus',
    miningH: 'MINING',
    mining: 'Common ore is near the edge. <b>Rare ore is only in the core</b>, inside the debris ring. Everyone wants it, so expect a fight.',
    bankH: 'BANKING &amp; SHOP',
    bank: 'Follow the <b>H</b> arrow home. Cargo turns into points and cash. Spend cash in the <b>SHOP</b> at base. Weapons you buy are yours to keep; equip any two.',
    combatH: 'COMBAT',
    combat: 'A kill drops their cargo (yours for 5s) and <b>steals some of their points</b>: the leader (&#9819;) loses the most, last place the least. Killing the leader pays a <b>big bounty</b>.',
    items: '<b>Missiles</b> lose their lock if you <b>boost</b> or duck behind an asteroid. A <b>Holo Decoy</b> fools enemies and missiles. A <b>Bubble Shield</b> blocks one hit. The <b>Sniper</b> charges while you hold fire: watch for its aiming laser.',
    comebackH: 'COMEBACKS',
    comeback: 'Players who are behind earn <b>up to +50%</b> per delivery. The <b>final stretch scores double</b>, and huge rare-ore drops land in the core. In the <b>last 30 seconds</b>, whoever carries the richest cargo is revealed to everyone: bank it for a big bonus, or hunt it down.',
    back: 'Back',
  },

  // ---- First-time tutorial (3 short steps) ----
  tutorial: {
    step: 'HOW TO PLAY · {n}/{total}', skip: 'Skip', next: 'Next', done: 'Got it',
    touch: [
      'Fly: put your <b>left thumb</b> anywhere on the left side of the screen and drag.',
      'Shoot: put your <b>right thumb</b> on the right side and drag to aim. <b>Push all the way to the edge to fire</b>: the circle turns red.',
      'Mine: <b>tap an asteroid</b> to lock your mining laser on. When cargo is full, follow the <b>H</b> arrow home to bank it and open the <b>SHOP</b>.',
    ],
    pc: [
      'Fly with <kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> (or the arrow keys). Hold <kbd>Space</kbd> to boost.',
      'Aim with the <b>mouse</b> and <b>hold left click to fire</b>. Press <kbd>Q</kbd> or <b>scroll</b> to swap weapons.',
      '<b>Right-click an asteroid</b> (or press <kbd>E</kbd> near one) to mine. When cargo is full, follow the <b>H</b> arrow home, then press <kbd>B</kbd> for the shop. <kbd>Tab</kbd> shows scores.',
    ],
  },

  // ---- "Reconnecting" box and sound menu ----
  misc: {
    reconnTitle: 'RECONNECTING…',
    reconnSub: 'Your ship is waiting with shields up · {s}s',
    music: 'Music', effects: 'Effects', scanlines: 'Scanlines',
  },
};

// Fills the {curly} bits in a line. Unknown names are left as they are.
function say(line, vals) {
  return String(line).replace(/\{(\w+)\}/g, (m, k) => k === 'game' ? STRINGS.gameName : vals && vals[k] !== undefined ? vals[k] : m);
}
// Text sent by the server: a key into one of the lists above (with its values), or an already written line.
function serverSay(group, x, vals) {
  return say(Object.prototype.hasOwnProperty.call(STRINGS[group], x) ? STRINGS[group][x] : x, vals);
}
