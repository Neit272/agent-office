export const VIRTUAL_WIDTH = 480;
export const VIRTUAL_HEIGHT = 270;
export const TILE_SIZE = 16;
export const MAP_COLS = 30;
export const MAP_ROWS = 17;

export interface TilePos {
  tx: number;
  ty: number;
}

export interface DeskSlot {
  id: string;
  tx: number; // left tile of 2-tile-wide desk
  ty: number; // desk row
  seatTx: number; // standing/sitting tile below desk
  seatTy: number;
  zone: 'engineering' | 'opencode';
  hasLamp: boolean;
}

export interface AnchorSpot {
  id: string;
  tx: number;
  ty: number;
  facing: 'up' | 'down' | 'left' | 'right';
}

export const DESK_SLOTS: DeskSlot[] = [
  // Engineering Bay (2 rows x 3 columns)
  { id: 'eng-1', tx: 3, ty: 4, seatTx: 3, seatTy: 5, zone: 'engineering', hasLamp: true },
  { id: 'eng-2', tx: 8, ty: 4, seatTx: 8, seatTy: 5, zone: 'engineering', hasLamp: false },
  { id: 'eng-3', tx: 13, ty: 4, seatTx: 13, seatTy: 5, zone: 'engineering', hasLamp: true },
  { id: 'eng-4', tx: 3, ty: 8, seatTx: 3, seatTy: 9, zone: 'engineering', hasLamp: false },
  { id: 'eng-5', tx: 8, ty: 8, seatTx: 8, seatTy: 9, zone: 'engineering', hasLamp: true },
  { id: 'eng-6', tx: 13, ty: 8, seatTx: 13, seatTy: 9, zone: 'engineering', hasLamp: false },
  // OpenCode / External Worker Bay (bottom-right)
  { id: 'oc-1', tx: 21, ty: 12, seatTx: 21, seatTy: 13, zone: 'opencode', hasLamp: true },
  { id: 'oc-2', tx: 25, ty: 12, seatTx: 25, seatTy: 13, zone: 'opencode', hasLamp: false },
];

export const RESEARCH_SPOTS: AnchorSpot[] = [
  { id: 'books-1', tx: 21, ty: 5, facing: 'up' },
  { id: 'books-2', tx: 23, ty: 5, facing: 'up' },
  { id: 'server-1', tx: 26, ty: 6, facing: 'up' },
  { id: 'whiteboard-1', tx: 20, ty: 7, facing: 'up' },
];

export const LOUNGE_SPOTS: AnchorSpot[] = [
  { id: 'espresso-1', tx: 3, ty: 13, facing: 'up' },
  { id: 'espresso-2', tx: 5, ty: 13, facing: 'up' },
  { id: 'sofa-1', tx: 9, ty: 13, facing: 'down' },
  { id: 'sofa-2', tx: 11, ty: 13, facing: 'down' },
  { id: 'lounge-wait', tx: 6, ty: 15, facing: 'up' },
  { id: 'books-idle', tx: 22, ty: 6, facing: 'up' },
  { id: 'hall-1', tx: 16, ty: 6, facing: 'left' },
  { id: 'lounge-side', tx: 13, ty: 14, facing: 'left' },
];

export function buildBlockedGrid(): boolean[][] {
  const blocked: boolean[][] = Array.from({ length: MAP_ROWS }, () =>
    Array.from({ length: MAP_COLS }, () => false),
  );

  const block = (x: number, y: number, w = 1, h = 1) => {
    for (let dy = 0; dy < h; dy++) {
      for (let dx = 0; dx < w; dx++) {
        const rx = x + dx;
        const ry = y + dy;
        if (ry >= 0 && ry < MAP_ROWS && rx >= 0 && rx < MAP_COLS) {
          blocked[ry]![rx] = true;
        }
      }
    }
  };

  // Top studio wall & outer perimeter
  block(0, 0, MAP_COLS, 3);
  block(0, 0, 1, MAP_ROWS);
  block(MAP_COLS - 1, 0, 1, MAP_ROWS);
  block(0, MAP_ROWS - 1, MAP_COLS, 1);

  // Desks (2x1 each)
  for (const d of DESK_SLOTS) {
    block(d.tx, d.ty, 2, 1);
  }

  // Research & Server Alcove furniture
  block(20, 3, 5, 2); // Bookshelves
  block(26, 3, 3, 2); // Server racks

  // Coffee bar counter (bottom-left)
  block(2, 12, 5, 1);
  // Sofa (bottom-left rug)
  block(9, 12, 4, 1);
  // Coffee table
  block(10, 14, 2, 1);

  // Potted plants
  block(1, 3, 1, 1);
  block(17, 3, 1, 1);
  block(1, 11, 1, 1);
  block(14, 14, 1, 1);
  block(28, 14, 1, 1);

  // Glass partition between lounge & OpenCode bay (leave doorway at row 11..12 open? Put solid wall on rows 13..15)
  block(18, 11, 1, 1);
  block(18, 14, 1, 2);

  return blocked;
}

const BLOCKED_GRID = buildBlockedGrid();

export function isWalkable(tx: number, ty: number): boolean {
  if (tx < 0 || ty < 0 || tx >= MAP_COLS || ty >= MAP_ROWS) return false;
  return !BLOCKED_GRID[ty]![tx];
}

export function tileToWorldCenter(tx: number, ty: number): { x: number; y: number } {
  return {
    x: tx * TILE_SIZE + TILE_SIZE / 2,
    y: ty * TILE_SIZE + TILE_SIZE - 2,
  };
}

export function worldToTile(x: number, y: number): TilePos {
  return {
    tx: Math.max(0, Math.min(MAP_COLS - 1, Math.floor(x / TILE_SIZE))),
    ty: Math.max(0, Math.min(MAP_ROWS - 1, Math.floor(y / TILE_SIZE))),
  };
}

/**
 * 4-directional BFS pathfinder returning a sequence of walkable tiles
 * excluding the start tile and including the goal tile.
 */
export function findPath(start: TilePos, goal: TilePos): TilePos[] {
  if (start.tx === goal.tx && start.ty === goal.ty) return [];
  if (!isWalkable(goal.tx, goal.ty)) return [];

  const key = (p: TilePos) => `${p.tx},${p.ty}`;
  const queue: TilePos[] = [start];
  const visited = new Set<string>([key(start)]);
  const parent = new Map<string, TilePos>();
  const dirs: ReadonlyArray<[number, number]> = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];

  let found = false;
  while (queue.length > 0) {
    const cur = queue.shift()!;
    if (cur.tx === goal.tx && cur.ty === goal.ty) {
      found = true;
      break;
    }
    for (const [dx, dy] of dirs) {
      const nxt: TilePos = { tx: cur.tx + dx, ty: cur.ty + dy };
      const k = key(nxt);
      if (visited.has(k) || !isWalkable(nxt.tx, nxt.ty)) continue;
      visited.add(k);
      parent.set(k, cur);
      queue.push(nxt);
    }
  }

  if (!found) return [];

  const path: TilePos[] = [];
  let step: TilePos | undefined = goal;
  while (step && !(step.tx === start.tx && step.ty === start.ty)) {
    path.push(step);
    step = parent.get(key(step));
  }
  path.reverse();
  return path;
}
