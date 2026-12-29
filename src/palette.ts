import type { AgentActivity } from './types';

export const PALETTE = {
  // Floor & walls (cozy late-night warm walnut studio)
  wallTop: '#241e21',
  wallPlaster: '#3a3130',
  wallPlasterAlt: '#332b2a',
  wallTrim: '#54433c',
  baseboard: '#2b2220',
  floorA: '#4a3629',
  floorB: '#443225',
  floorC: '#3f2e22',
  floorSeam: '#2e2119',
  floorTileA: '#2c3035',
  floorTileB: '#282c31',
  floorAmberLine: '#c58f41',
  floorTealLine: '#4a8584',

  // Furniture
  woodDark: '#35221a',
  woodMid: '#5a3a27',
  woodLight: '#7b5338',
  woodEdge: '#9b6d4a',
  metalDark: '#23272e',
  metalMid: '#3a414c',
  metalLight: '#5a6574',
  glassEdge: '#5b8fa0',
  glassFill: 'rgba(110, 180, 200, 0.14)',

  // Rug & lounge
  rugBorder: '#7c3f34',
  rugMid: '#9a5440',
  rugInner: '#36585c',
  rugGold: '#d4a35d',
  sofaDark: '#334d54',
  sofaMid: '#466a73',
  sofaLight: '#5f8b96',

  // Plants
  potDark: '#6b3a29',
  potLight: '#965740',
  leafDark: '#264d36',
  leafMid: '#38764c',
  leafLight: '#5ca366',

  // Warm lights & accents
  amberCore: '#ffd98e',
  amberGlow: '#f2a64c',
  emerald: '#55d999',
  cyan: '#66d0ea',
  violet: '#b399ff',
  rose: '#f26a73',
  cream: '#f2e8d8',
  slate: '#8f98a6',
} as const;

export const ACTIVITY_COLORS: Record<AgentActivity, string> = {
  coding: PALETTE.emerald,
  reading: PALETTE.amberGlow,
  terminal: PALETTE.cyan,
  searching: '#7ae0f5',
  thinking: PALETTE.violet,
  subagent: '#cc99ff',
  error: PALETTE.rose,
  done: '#86e8b5',
  coffee: '#d99e57',
  idle: PALETTE.slate,
};

export const ACTIVITY_LABELS: Record<AgentActivity, string> = {
  coding: 'Coding',
  reading: 'Reading',
  terminal: 'Terminal',
  searching: 'Searching',
  thinking: 'Thinking',
  subagent: 'Subagent',
  error: 'Error',
  done: 'Done',
  coffee: 'Coffee',
  idle: 'Idle',
};

export interface CharacterLook {
  skin: string;
  skinShadow: string;
  hair: string;
  hairStyle: 0 | 1 | 2 | 3 | 4;
  shirt: string;
  shirtShadow: string;
  pants: string;
  accessory: 'none' | 'headphones' | 'glasses' | 'beanie';
}

const SKINS: Array<[string, string]> = [
  ['#f2cfb1', '#d1a482'],
  ['#e5b892', '#be8c67'],
  ['#d49c73', '#ad724e'],
  ['#f6dcc3', '#d6b292'],
];

const HAIRS = ['#2b2020', '#4a3222', '#1d222e', '#6d3d28', '#8e6238', '#3c2b3d'];

const SHIRTS: Array<[string, string]> = [
  ['#3f8278', '#2a5a53'], // teal
  ['#c4624c', '#8c4131'], // terracotta
  ['#516cb5', '#374a80'], // indigo
  ['#b8883b', '#825d22'], // ochre
  ['#7c569e', '#553870'], // plum
  ['#4e8d58', '#34633c'], // sage
  ['#477d9e', '#2f566e'], // slate blue
];

const PANTS = ['#262934', '#2e2b27', '#253138', '#352b30'];

function hashId(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function getCharacterLook(id: string, source: string): CharacterLook {
  const h = hashId(id);
  const skinPair = SKINS[h % SKINS.length] ?? SKINS[0]!;
  let shirtPair = SHIRTS[(h >>> 4) % SHIRTS.length] ?? SHIRTS[0]!;
  if (source === 'opencode') {
    shirtPair = ['#d4883a', '#965920'];
  } else if (source === 'subagent') {
    shirtPair = ['#7c569e', '#553870'];
  }
  const hairStyle = ((h >>> 8) % 5) as 0 | 1 | 2 | 3 | 4;
  const hair = HAIRS[(h >>> 11) % HAIRS.length] ?? HAIRS[0]!;
  const pants = PANTS[(h >>> 14) % PANTS.length] ?? PANTS[0]!;
  const accPick = (h >>> 17) % 4;
  const accessory: CharacterLook['accessory'] =
    source === 'opencode'
      ? 'headphones'
      : accPick === 0
        ? 'none'
        : accPick === 1
          ? 'headphones'
          : accPick === 2
            ? 'glasses'
            : 'beanie';

  return {
    skin: skinPair[0],
    skinShadow: skinPair[1],
    hair,
    hairStyle,
    shirt: shirtPair[0],
    shirtShadow: shirtPair[1],
    pants,
    accessory,
  };
}
