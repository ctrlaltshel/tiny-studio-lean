// Tiny Studio content: words, options and numbers. Pure data, no DOM.

export const BUDGET_DAYS = 20;

export const MILESTONES = [
  { n: 1, id: 'idea', title: 'Big idea', short: 'Idea', learn: 'A pitch is one sentence, and a game type sets limits.' },
  { n: 2, id: 'requirements', title: 'Requirements', short: 'Needs', learn: 'Requirements are not wishes: must and nice are different.' },
  { n: 3, id: 'engine', title: 'Pick an engine', short: 'Engine', learn: 'Tools fit needs, and every tool has limits.' },
  { n: 4, id: 'characters', title: 'Characters', short: 'Cast', learn: 'A character is a set of gameplay rules first, looks later.' },
  { n: 5, id: 'levels', title: 'Moves and levels', short: 'Levels', learn: 'A complete list is a spec, and difficulty should ramp.' },
  { n: 6, id: 'wireframe', title: 'UI wireframe', short: 'Screen', learn: 'Players need information at a glance on a small screen.' },
  { n: 7, id: 'board', title: 'Plan and build the greybox', short: 'Build', learn: 'Breaking work down, estimating, dependencies, scope.' },
  { n: 8, id: 'selftest', title: 'Self-playtest', short: 'Test', learn: 'Test the fun before the looks, while changes are cheap.' },
  { n: 9, id: 'art', title: 'Art and sound pass', short: 'Art', learn: 'Real art goes on things that won’t change.' },
  { n: 10, id: 'outside', title: 'Outside playtest', short: 'Testers', learn: 'Other people find what you can’t see.' },
  { n: 11, id: 'launch', title: 'Fix and launch', short: 'Launch', learn: 'Shipping means choosing what to fix now and what waits.' },
];

// Real studio terms, each with one plain line, shown the first time they appear (their home milestone).
export const TERMS = {
  milestone: { word: 'Milestone', home: 1, line: 'A milestone is a big step in a project. You finish one before starting the next.' },
  pitch: { word: 'Pitch', home: 1, line: 'A pitch is one sentence that tells someone what your game is.' },
  requirements: { word: 'Requirements', home: 2, line: 'Requirements are the things your game needs to have.' },
  scope: { word: 'Scope', home: 2, line: 'Scope is how big your project is: everything you plan to make.' },
  engine: { word: 'Engine', home: 3, line: 'An engine is a tool that already knows how to do some game jobs for you.' },
  wireframe: { word: 'Wireframe', home: 6, line: 'A wireframe is a plain sketch of a screen made of boxes, before any art.' },
  greybox: { word: 'Greybox', home: 7, line: 'A greybox is your game built with plain grey shapes, so you can test it fast.' },
  budget: { word: 'Budget', home: 7, line: 'A budget is how much you can spend. Here it is 20 days of work.' },
  dependency: { word: 'Dependency', home: 7, line: 'A dependency is a job that has to wait until another job is done.' },
  cutlist: { word: 'Cut list', home: 7, line: 'A cut list is the things you decide not to make in this version.' },
  playtest: { word: 'Playtest', home: 8, line: 'A playtest is playing a game to find what feels wrong, so you can fix it.' },
};

export const GAME_TYPES = {
  runner: { id: 'runner', name: 'Runner', line: 'Your hero runs to the right on their own. Jump and duck past things and grab treasure.' },
  collector: { id: 'collector', name: 'Collector', line: 'Seen from above on a grid. Walk around and grab every item before time runs out, while an enemy patrols.' },
};

export const AUDIENCES = ['Kids like me', 'My little brother or sister', 'My friends', 'Grown-ups who like quick games', 'Anyone who likes a challenge'];

export const FEATURES = [
  { id: 'jumping', name: 'Jumping', line: 'The hero can jump.' },
  { id: 'twoPlayers', name: '2 players', line: 'Two people play on one device.' },
  { id: 'tenLevels', name: '10 levels', line: 'Ten levels instead of three.' },
  { id: 'music', name: 'Music', line: 'A tune plays while you play.' },
  { id: 'saving', name: 'Saving', line: 'The game remembers your best score.' },
  { id: 'ducking', name: 'Ducking', line: 'The hero can duck down low.' },
  { id: 'powerups', name: 'Power-ups', line: 'A special pickup gives you a shield.' },
  { id: 'sfx', name: 'Sound effects', line: 'Sounds when you jump, collect and get hit.' },
];

// Moves per game type. The basic move is built into the template and is not a card.
export const MOVES = {
  runner: [
    { id: 'run', name: 'Run', line: 'Runs to the right by itself.', builtIn: true },
    { id: 'jump', name: 'Jump', line: 'Hop over things on the ground.', feature: 'jumping' },
    { id: 'duck', name: 'Duck', line: 'Get low under bars in the air.', feature: 'ducking' },
    { id: 'double', name: 'Double jump', line: 'Jump again while in the air.', needsMove: 'jump' },
  ],
  collector: [
    { id: 'walk', name: 'Walk', line: 'Step up, down, left or right.', builtIn: true },
    { id: 'jump', name: 'Hop', line: 'Jump over one wall.', feature: 'jumping' },
    { id: 'duck', name: 'Hide', line: 'Duck down so the enemy walks past you.', feature: 'ducking' },
    { id: 'dash', name: 'Dash', line: 'Zoom two squares at once.' },
  ],
};

export const SPEEDS = ['slow', 'medium', 'fast'];
export const SIZES_CHAR = ['small', 'medium', 'big'];

export const HERO_RULES = [
  { id: 'lives3', name: 'Has 3 lives' },
  { id: 'lives5', name: 'Has 5 lives' },
  { id: 'lives1', name: 'One hit and it’s over' },
];
export const ENEMY_RULES = {
  runner: [
    { id: 'still', name: 'Stays still' },
    { id: 'roll', name: 'Rolls toward you' },
    { id: 'bounce', name: 'Bounces up and down' },
  ],
  collector: [
    { id: 'still', name: 'Stands guard (still)' },
    { id: 'patrol', name: 'Patrols back and forth' },
    { id: 'chase', name: 'Chases you' },
  ],
};
export const ITEM_RULES = [
  { id: 'stay', name: 'Stays put' },
  { id: 'bob', name: 'Bobs up and down' },
  { id: 'life', name: 'Every 10 gives a life' },
];
export const ITEM_POINTS = [1, 5, 10];

export const DIFFICULTIES = ['easy', 'medium', 'hard'];
export const GOALS = {
  runner: [
    { id: 'flag', name: 'Reach the flag' },
    { id: 'flag3', name: 'Reach the flag with 3 or more treasures' },
  ],
  collector: [
    { id: 'all', name: 'Grab every item before time runs out' },
    { id: 'five', name: 'Grab 5 items before time runs out' },
  ],
};

// Level grids. Runner: 2 rows (0 = air, 1 = ground) x 16 columns. Collector: 8 x 8.
export const GRID = {
  runner: { rows: 2, cols: 16 },
  collector: { rows: 8, cols: 8 },
};
// Tile codes: '' empty, 'O' obstacle/enemy, 'B' low bar (air, needs duck), 'C' collectible, 'W' wall, 'P' power-up
export const TILES = {
  runner: [
    { id: 'O', name: 'Obstacle', rows: [1] },
    { id: 'B', name: 'Low bar', rows: [0], needsMove: 'duck' },
    { id: 'C', name: 'Treasure', rows: [0, 1] },
    { id: 'P', name: 'Power-up', rows: [0, 1], needsFeature: 'powerups' },
  ],
  collector: [
    { id: 'W', name: 'Wall' },
    { id: 'C', name: 'Item' },
    { id: 'O', name: 'Enemy start' },
    { id: 'P', name: 'Power-up', needsFeature: 'powerups' },
  ],
};

// Phone screen used by the wireframe and the game, in points.
export const SCREEN = { w: 360, h: 560 };
export const MIN_TAP = 60;

export const PLAYTEST_PICKS = [
  { id: 'tooHard', name: 'Too hard', fix: 'Slow the game down a little' },
  { id: 'tooEasy', name: 'Too easy', fix: 'Speed the game up a little' },
  { id: 'heroSlow', name: 'Hero feels slow', fix: 'Make the hero quicker' },
  { id: 'heroFast', name: 'Hero feels too fast', fix: 'Make the hero calmer' },
  { id: 'floaty', name: 'Jumps feel floaty', fix: 'Make gravity stronger', type: 'runner' },
  { id: 'enemyUnfair', name: 'Enemy feels unfair', fix: 'Make the enemy slower', type: 'collector' },
  { id: 'tooShort', name: 'Time runs out too fast', fix: 'Add more time', type: 'collector' },
  { id: 'hitUnfair', name: 'Getting hit feels unfair', fix: 'Make hit boxes a little smaller' },
  { id: 'other', name: 'Something else', fix: 'I’ll fix it my way' },
];

export const ART = {
  palettes: [
    { id: 'sunny', name: 'Sunny', colors: ['#ff8a3d', '#ffd23f', '#3bceac', '#0ead69', '#ee4266'] },
    { id: 'ocean', name: 'Ocean', colors: ['#3a86ff', '#4cc9f0', '#80ffdb', '#7209b7', '#f72585'] },
    { id: 'forest', name: 'Forest', colors: ['#2d6a4f', '#95d5b2', '#d4a373', '#e76f51', '#f4a261'] },
    { id: 'candy', name: 'Candy', colors: ['#ff70a6', '#ff9770', '#ffd670', '#e9ff70', '#70d6ff'] },
  ],
  bodies: [
    { id: 'round', name: 'Round' },
    { id: 'square', name: 'Square' },
    { id: 'tall', name: 'Tall' },
  ],
  eyes: [
    { id: 'dots', name: 'Dot eyes' },
    { id: 'big', name: 'Big eyes' },
    { id: 'sleepy', name: 'Sleepy eyes' },
  ],
  accessories: [
    { id: 'none', name: 'None' },
    { id: 'hat', name: 'Hat' },
    { id: 'crown', name: 'Crown' },
    { id: 'bow', name: 'Bow' },
    { id: 'horns', name: 'Horns' },
  ],
  itemShapes: [
    { id: 'star', name: 'Star' },
    { id: 'coin', name: 'Coin' },
    { id: 'gem', name: 'Gem' },
  ],
  backgrounds: [
    { id: 'sky', name: 'Sunny sky', top: '#8fd3ff', bottom: '#e6f7ff', ground: '#6abf69' },
    { id: 'night', name: 'Night', top: '#141e46', bottom: '#3d4b8c', ground: '#2b2d42' },
    { id: 'desert', name: 'Desert', top: '#ffb36b', bottom: '#ffe3b3', ground: '#d9a066' },
    { id: 'space', name: 'Space', top: '#0b0b1f', bottom: '#2c1b47', ground: '#5b5f97' },
  ],
};

// Each cue has three presets synthesised with Web Audio.
export const SOUND_CUES = {
  move: { name: 'Jump / move sound', presets: ['boing', 'zip', 'pop'] },
  collect: { name: 'Collect sound', presets: ['ding', 'chime', 'coin'] },
  hit: { name: 'Hit / win sound', presets: ['bonk', 'buzz', 'fanfare'] },
};

export const CUT_REASONS = [
  { id: 'notMust', name: 'Not a must-have' },
  { id: 'tooMuch', name: 'Costs too much' },
  { id: 'update', name: 'Save for an update' },
];

export const TESTERS = [
  { id: 'maya', name: 'Maya', age: 8, likes: 'loves going fast', face: '#ff8a3d' },
  { id: 'leo', name: 'Leo', age: 9, likes: 'checks every corner', face: '#3a86ff' },
  { id: 'ava', name: 'Ava', age: 7, likes: 'is new to games', face: '#0ead69' },
];
