import { Chess, type Move, type PieceSymbol } from 'chess.js';

export type CapturablePiece = Exclude<PieceSymbol, 'k'>;

export const CAPTURED_DISPLAY_ORDER: CapturablePiece[] = ['p', 'b', 'n', 'r', 'q'];

export const PIECE_POINT_VALUES: Record<CapturablePiece, number> = {
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
};

export type CapturedCounts = Record<CapturablePiece, number>;

export interface MaterialSummary {
  capturedByWhite: CapturedCounts;
  capturedByBlack: CapturedCounts;
  whiteAdvantage: number;
  blackAdvantage: number;
}

const emptyCounts = (): CapturedCounts => ({
  p: 0,
  b: 0,
  n: 0,
  r: 0,
  q: 0,
});

/**
 * Computes captured pieces from chess.js verbose history up to the displayed move,
 * and calculates material advantage from the pieces actually on the displayed FEN
 * so promotions, en passant, and custom starting FENs are handled accurately.
 */
export function computeMaterialSummary(
  boardFen: string,
  historyUpToPosition: Move[]
): MaterialSummary {
  const capturedByWhite = emptyCounts();
  const capturedByBlack = emptyCounts();

  for (const move of historyUpToPosition) {
    if (move.captured && move.captured !== 'k') {
      if (move.color === 'w') {
        capturedByWhite[move.captured] += 1;
      } else {
        capturedByBlack[move.captured] += 1;
      }
    }
  }

  let whitePoints = 0;
  let blackPoints = 0;

  try {
    const board = new Chess(boardFen).board();
    for (const row of board) {
      for (const square of row) {
        if (!square || square.type === 'k') continue;
        const value = PIECE_POINT_VALUES[square.type];
        if (square.color === 'w') {
          whitePoints += value;
        } else {
          blackPoints += value;
        }
      }
    }
  } catch {
    // Keep 0 difference on invalid FEN
  }

  const diff = whitePoints - blackPoints;
  return {
    capturedByWhite,
    capturedByBlack,
    whiteAdvantage: diff > 0 ? diff : 0,
    blackAdvantage: diff < 0 ? -diff : 0,
  };
}
