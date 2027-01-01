import type { Square } from 'chess.js';

export type BoardOrientation = 'white' | 'black';

export interface BoardArrow {
  from: Square;
  to: Square;
  color: string;
}

export interface Point {
  x: number;
  y: number;
}

export interface ArrowGeometry {
  isKnight: boolean;
  shaftPath: string;
  arrowheadPoints: string;
  points: Point[]; // [start, ...(corner?), tip]
}

const ARROW_HEAD_LENGTH = 34;
const ARROW_HEAD_HALF_WIDTH = 22;
const TAIL_OFFSET = 22;
const TIP_INSET = 10;

export function squareToGrid(
  square: Square,
  orientation: BoardOrientation
): { col: number; row: number } {
  const fileIdx = square.charCodeAt(0) - 97; // 'a' = 0 .. 'h' = 7
  const rankIdx = Number(square[1]) - 1; // '1' = 0 .. '8' = 7
  if (orientation === 'black') {
    return { col: 7 - fileIdx, row: rankIdx };
  }
  return { col: fileIdx, row: 7 - rankIdx };
}

export function gridToSquare(
  col: number,
  row: number,
  orientation: BoardOrientation
): Square | null {
  if (col < 0 || col > 7 || row < 0 || row > 7) return null;
  const fileIdx = orientation === 'black' ? 7 - col : col;
  const rankIdx = orientation === 'black' ? row : 7 - row;
  return `${String.fromCharCode(97 + fileIdx)}${rankIdx + 1}` as Square;
}

export function squareToCenter(
  square: Square,
  orientation: BoardOrientation
): Point {
  const { col, row } = squareToGrid(square, orientation);
  return { x: col * 100 + 50, y: row * 100 + 50 };
}

export function isKnightDelta(dx: number, dy: number): boolean {
  const ax = Math.abs(dx);
  const ay = Math.abs(dy);
  return (ax === 2 && ay === 1) || (ax === 1 && ay === 2);
}

/**
 * Builds SVG geometry in an 800x800 board viewBox (100 units per square).
 * Knight arrows follow an L-shape: 2-square leg first, 90-degree corner, then 1-square leg.
 */
export function buildArrowGeometry(
  from: Square,
  to: Square,
  orientation: BoardOrientation
): ArrowGeometry {
  const fromGrid = squareToGrid(from, orientation);
  const toGrid = squareToGrid(to, orientation);
  const dxGrid = toGrid.col - fromGrid.col;
  const dyGrid = toGrid.row - fromGrid.row;

  const p1 = squareToCenter(from, orientation);
  const p2 = squareToCenter(to, orientation);

  if (isKnightDelta(dxGrid, dyGrid)) {
    // 2-square leg first: if |dx| === 2, move along X to (toGrid.col, fromGrid.row);
    // otherwise |dy| === 2, so move along Y to (fromGrid.col, toGrid.row).
    const corner: Point =
      Math.abs(dxGrid) === 2
        ? { x: p2.x, y: p1.y }
        : { x: p1.x, y: p2.y };

    const leg1Dx = corner.x - p1.x;
    const leg1Dy = corner.y - p1.y;
    const leg1Len = Math.hypot(leg1Dx, leg1Dy) || 1;
    const u1x = leg1Dx / leg1Len;
    const u1y = leg1Dy / leg1Len;
    const start: Point = {
      x: p1.x + u1x * TAIL_OFFSET,
      y: p1.y + u1y * TAIL_OFFSET,
    };

    const leg2Dx = p2.x - corner.x;
    const leg2Dy = p2.y - corner.y;
    const leg2Len = Math.hypot(leg2Dx, leg2Dy) || 1;
    const u2x = leg2Dx / leg2Len;
    const u2y = leg2Dy / leg2Len;
    const tip: Point = {
      x: p2.x - u2x * TIP_INSET,
      y: p2.y - u2y * TIP_INSET,
    };
    const shaftEnd: Point = {
      x: tip.x - u2x * (ARROW_HEAD_LENGTH * 0.72),
      y: tip.y - u2y * (ARROW_HEAD_LENGTH * 0.72),
    };

    const baseCenterX = tip.x - u2x * ARROW_HEAD_LENGTH;
    const baseCenterY = tip.y - u2y * ARROW_HEAD_LENGTH;
    const leftX = baseCenterX - u2y * ARROW_HEAD_HALF_WIDTH;
    const leftY = baseCenterY + u2x * ARROW_HEAD_HALF_WIDTH;
    const rightX = baseCenterX + u2y * ARROW_HEAD_HALF_WIDTH;
    const rightY = baseCenterY - u2x * ARROW_HEAD_HALF_WIDTH;

    return {
      isKnight: true,
      shaftPath: `M ${start.x.toFixed(1)} ${start.y.toFixed(1)} L ${corner.x.toFixed(
        1
      )} ${corner.y.toFixed(1)} L ${shaftEnd.x.toFixed(1)} ${shaftEnd.y.toFixed(1)}`,
      arrowheadPoints: `${tip.x.toFixed(1)},${tip.y.toFixed(1)} ${leftX.toFixed(
        1
      )},${leftY.toFixed(1)} ${rightX.toFixed(1)},${rightY.toFixed(1)}`,
      points: [start, corner, tip],
    };
  }

  const dx = p2.x - p1.x;
  const dy = p2.y - p1.y;
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;

  const start: Point = {
    x: p1.x + ux * TAIL_OFFSET,
    y: p1.y + uy * TAIL_OFFSET,
  };
  const tip: Point = {
    x: p2.x - ux * TIP_INSET,
    y: p2.y - uy * TIP_INSET,
  };
  const shaftEnd: Point = {
    x: tip.x - ux * (ARROW_HEAD_LENGTH * 0.72),
    y: tip.y - uy * (ARROW_HEAD_LENGTH * 0.72),
  };

  const baseCenterX = tip.x - ux * ARROW_HEAD_LENGTH;
  const baseCenterY = tip.y - uy * ARROW_HEAD_LENGTH;
  const leftX = baseCenterX - uy * ARROW_HEAD_HALF_WIDTH;
  const leftY = baseCenterY + ux * ARROW_HEAD_HALF_WIDTH;
  const rightX = baseCenterX + uy * ARROW_HEAD_HALF_WIDTH;
  const rightY = baseCenterY - ux * ARROW_HEAD_HALF_WIDTH;

  return {
    isKnight: false,
    shaftPath: `M ${start.x.toFixed(1)} ${start.y.toFixed(1)} L ${shaftEnd.x.toFixed(
      1
    )} ${shaftEnd.y.toFixed(1)}`,
    arrowheadPoints: `${tip.x.toFixed(1)},${tip.y.toFixed(1)} ${leftX.toFixed(
      1
    )},${leftY.toFixed(1)} ${rightX.toFixed(1)},${rightY.toFixed(1)}`,
    points: [start, tip],
  };
}
