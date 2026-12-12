// Lantern Deep — tuning, palettes and the five depths.
// One clear job: every number the game balances on lives here.

export const VIEW = { width: 1280, height: 480 };
export const CELL = 24;                 // maze cell size in the play viewport
export const PLAY = { x: 292, y: 12, w: 696, h: 456 };   // maze viewport rect
export const LEFT = { x: 12, y: 12, w: 268, h: 456 };    // run ledger panel
export const RIGHT = { x: 1000, y: 12, w: 268, h: 456 }; // map + tools panel

export const RULES = {
  hearts: 3,
  shardsNeeded: 3,
  chalkMarks: 14,
  compassCharges: 3,
  sentryPenaltySec: 10,
  thornPenaltySec: 5,
  moveMs: 118,          // one cell step
  sprintMoveMs: 74,
  staminaMax: 100,
  staminaDrain: 34,     // per second sprinting
  staminaRegen: 22,
};

// Each depth: bigger maze, tighter lantern, more sentries and thorns.
// parTimeSec / parSteps are scaled from the solver's shortest route at runtime.
export const DEPTHS = [
  {
    name: 'Depth I — Mosslight Hollow',
    cols: 27, rows: 19, braid: 0.10, sentries: 1, thorns: 5, lantern: 5.6,
    seed: 1201,
    palette: {
      bg: '#0a120c', floor: '#16241a', floorAlt: '#1a2b1f', wall: '#2e4a33', wallTop: '#48684c',
      explored: '#223827', accent: '#9fe870', glow: '#d8ffb0', ink: '#e9f5df', dim: '#8fae8b',
      panel: '#0e1a11', panelEdge: '#33513a', danger: '#ff7a5c', gold: '#ffd76a',
    },
  },
  {
    name: 'Depth II — Ember Warrens',
    cols: 31, rows: 21, braid: 0.12, sentries: 2, thorns: 9, lantern: 5.0,
    seed: 2407,
    palette: {
      bg: '#140b08', floor: '#271610', floorAlt: '#2e1a12', wall: '#54301e', wallTop: '#7d4a2a',
      explored: '#342111', accent: '#ffb35c', glow: '#ffe3ae', ink: '#fbeedd', dim: '#c09a7d',
      panel: '#1d110a', panelEdge: '#5d3a24', danger: '#ff5c47', gold: '#ffd76a',
    },
  },
  {
    name: 'Depth III — Frostbound Galleries',
    cols: 35, rows: 23, braid: 0.14, sentries: 3, thorns: 13, lantern: 4.5,
    seed: 3911,
    palette: {
      bg: '#08101a', floor: '#12202f', floorAlt: '#162838', wall: '#2a4a63', wallTop: '#48779c',
      explored: '#1d3449', accent: '#7fd4ff', glow: '#d9f4ff', ink: '#e8f6ff', dim: '#8fb4cc',
      panel: '#0c1826', panelEdge: '#2f546f', danger: '#ff7a5c', gold: '#ffe28a',
    },
  },
  {
    name: 'Depth IV — Violet Catacombs',
    cols: 39, rows: 25, braid: 0.16, sentries: 4, thorns: 18, lantern: 4.0,
    seed: 5273,
    palette: {
      bg: '#100a1c', floor: '#1e1433', floorAlt: '#251a3f', wall: '#41306b', wallTop: '#644da3',
      explored: '#2d224b', accent: '#c49aff', glow: '#ecd9ff', ink: '#f3ecff', dim: '#a68fc9',
      panel: '#170f2b', panelEdge: '#4a3778', danger: '#ff6b8a', gold: '#ffd76a',
    },
  },
  {
    name: 'Depth V — The Gilded Dark',
    cols: 43, rows: 27, braid: 0.18, sentries: 5, thorns: 24, lantern: 3.6,
    seed: 7919,
    palette: {
      bg: '#141007', floor: '#2a2010', floorAlt: '#332712', wall: '#5d4718', wallTop: '#8f6f27',
      explored: '#392d16', accent: '#ffd76a', glow: '#fff3c4', ink: '#fdf6df', dim: '#c9ae72',
      panel: '#201809', panelEdge: '#6b5320', danger: '#ff7a5c', gold: '#ffe28a',
    },
  },
];

export const HOW_TO = [
  ['W A S D / arrows', 'walk the maze'],
  ['Shift', 'sprint (drains stamina)'],
  ['Space', 'compass pulse — pings shards + exit'],
  ['C or click a cell', 'chalk a mark (wrong turns cost time)'],
  ['M', 'mute the deep'],
  ['Esc / P', 'pause'],
];

export const STORY =
  'Five depths below the hill, the Moon Gate waits sealed. ' +
  'Carry your lantern down, gather three moon shards on every depth ' +
  'to unseal the gate, and slip past the sentries who walk the dark. ' +
  'Your map fills in as you explore — every wrong turn is written on it, ' +
  'and the run is timed and counted, step by step.';
