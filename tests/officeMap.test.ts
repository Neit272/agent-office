import { describe, expect, it } from 'vitest';
import {
  DESK_SLOTS,
  findPath,
  isWalkable,
  LOUNGE_SPOTS,
  RESEARCH_SPOTS,
} from '../src/officeMap';

describe('officeMap BFS pathfinding', () => {
  it('keeps all desk seats, research spots, and lounge spots walkable', () => {
    for (const d of DESK_SLOTS) {
      expect(isWalkable(d.seatTx, d.seatTy)).toBe(true);
      expect(isWalkable(d.tx, d.ty)).toBe(false);
    }
    for (const s of [...RESEARCH_SPOTS, ...LOUNGE_SPOTS]) {
      expect(isWalkable(s.tx, s.ty)).toBe(true);
    }
  });

  it('finds valid walkable path from engineering desk to coffee lounge and back', () => {
    const desk = DESK_SLOTS[0]!;
    const coffee = LOUNGE_SPOTS[0]!;
    const path = findPath({ tx: desk.seatTx, ty: desk.seatTy }, { tx: coffee.tx, ty: coffee.ty });
    expect(path.length).toBeGreaterThan(0);
    expect(path[path.length - 1]).toEqual({ tx: coffee.tx, ty: coffee.ty });
    for (const step of path) {
      expect(isWalkable(step.tx, step.ty)).toBe(true);
    }
  });

  it('routes cleanly around glass partition into OpenCode worker bay', () => {
    const lounge = LOUNGE_SPOTS[2]!;
    const ocDesk = DESK_SLOTS.find((d) => d.zone === 'opencode')!;
    const path = findPath({ tx: lounge.tx, ty: lounge.ty }, { tx: ocDesk.seatTx, ty: ocDesk.seatTy });
    expect(path.length).toBeGreaterThan(0);
    for (const step of path) {
      expect(isWalkable(step.tx, step.ty)).toBe(true);
    }
  });

  it('returns empty path when goal is blocked or equals start', () => {
    expect(findPath({ tx: 3, ty: 5 }, { tx: 3, ty: 5 })).toEqual([]);
    expect(findPath({ tx: 3, ty: 5 }, { tx: 3, ty: 4 })).toEqual([]); // desk tile
    expect(findPath({ tx: 3, ty: 5 }, { tx: 0, ty: 0 })).toEqual([]); // wall tile
  });
});
