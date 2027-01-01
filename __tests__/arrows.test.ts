import { describe, expect, it } from 'vitest';
import type { Square } from 'chess.js';
import {
  buildArrowGeometry,
  gridToSquare,
  squareToCenter,
  squareToGrid,
} from '@/lib/chess/arrows';

describe('custom L-shaped knight and straight SVG arrows', () => {
  const knightTargetsFromE4: Array<{ to: Square; expectedCornerSquare: Square }> = [
    { to: 'f6', expectedCornerSquare: 'e6' }, // 2 up, 1 right
    { to: 'g5', expectedCornerSquare: 'g4' }, // 2 right, 1 up
    { to: 'g3', expectedCornerSquare: 'g4' }, // 2 right, 1 down
    { to: 'f2', expectedCornerSquare: 'e2' }, // 2 down, 1 right
    { to: 'd2', expectedCornerSquare: 'e2' }, // 2 down, 1 left
    { to: 'c3', expectedCornerSquare: 'c4' }, // 2 left, 1 down
    { to: 'c5', expectedCornerSquare: 'c4' }, // 2 left, 1 up
    { to: 'd6', expectedCornerSquare: 'e6' }, // 2 up, 1 left
  ];

  it.each(knightTargetsFromE4)(
    'draws all 8 knight moves from e4 -> $to with 2-square leg first (corner $expectedCornerSquare) then 90° turn',
    ({ to, expectedCornerSquare }) => {
      for (const orientation of ['white', 'black'] as const) {
        const geom = buildArrowGeometry('e4', to, orientation);
        expect(geom.isKnight).toBe(true);
        expect(geom.points).toHaveLength(3);

        const [start, corner, tip] = geom.points;
        const expectedCorner = squareToCenter(expectedCornerSquare, orientation);
        expect(corner).toEqual(expectedCorner);

        // Leg 1 is strictly horizontal or vertical of length ~200 (178 from offset start)
        const dx1 = corner.x - start.x;
        const dy1 = corner.y - start.y;
        const leg1AxisHorizontal = Math.abs(dy1) < 1e-6;
        const leg1AxisVertical = Math.abs(dx1) < 1e-6;
        expect(leg1AxisHorizontal || leg1AxisVertical).toBe(true);

        // Leg 2 is strictly perpendicular to Leg 1 (90-degree turn)
        const dx2 = tip.x - corner.x;
        const dy2 = tip.y - corner.y;
        const dot = dx1 * dx2 + dy1 * dy2;
        expect(Math.abs(dot)).toBeLessThan(1e-6);
        expect(Math.hypot(dx1, dy1)).toBeGreaterThan(Math.hypot(dx2, dy2));
      }
    }
  );

  it('draws straight horizontal, vertical, and diagonal arrows without a corner', () => {
    for (const [from, to] of [
      ['a1', 'h1'],
      ['e2', 'e4'],
      ['c1', 'h6'],
      ['a8', 'h1'],
    ] as Array<[Square, Square]>) {
      for (const orientation of ['white', 'black'] as const) {
        const geom = buildArrowGeometry(from, to, orientation);
        expect(geom.isKnight).toBe(false);
        expect(geom.points).toHaveLength(2);
      }
    }
  });

  it('maps board grid coordinates symmetrically when flipped', () => {
    expect(squareToGrid('a1', 'white')).toEqual({ col: 0, row: 7 });
    expect(squareToGrid('a1', 'black')).toEqual({ col: 7, row: 0 });
    expect(gridToSquare(0, 7, 'white')).toBe('a1');
    expect(gridToSquare(7, 0, 'black')).toBe('a1');
    expect(gridToSquare(8, 0, 'white')).toBeNull();
  });
});
