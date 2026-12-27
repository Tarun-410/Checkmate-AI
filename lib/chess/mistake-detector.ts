// ============================================================
// Mistake Detector — classify moves as blunders/inaccuracies/mistakes
// based on evaluation swing thresholds used by chess platforms
// ============================================================
import type { ChessMove, GameMistake, MistakeType } from '@/types';

// Evaluation thresholds (in centipawns)
// Based on Chess.com and Lichess classification standards
export const MISTAKE_THRESHOLDS = {
  BLUNDER: 200,      // > 2.0 pawn swing = blunder
  MISTAKE: 100,      // > 1.0 pawn swing = mistake
  INACCURACY: 50,    // > 0.5 pawn swing = inaccuracy
} as const;

/**
 * Classify a move. evalSwing is from the mover's perspective (negative = worse for them).
 */
export function classifyMove(evalSwing: number, isEngineChoice = false): MistakeType {
  if (isEngineChoice) return 'best';
  const loss = -evalSwing;
  if (loss >= MISTAKE_THRESHOLDS.BLUNDER) return 'blunder';
  if (loss >= MISTAKE_THRESHOLDS.MISTAKE) return 'mistake';
  if (loss >= MISTAKE_THRESHOLDS.INACCURACY) return 'inaccuracy';
  return 'good';
}

/**
 * Filter moves to only the significant mistakes (blunders, mistakes, inaccuracies)
 * Limit to most impactful ones to avoid overwhelming the user
 */
export function filterSignificantMistakes(moves: ChessMove[]): ChessMove[] {
  return moves.filter((m) =>
    m.mistakeType === 'blunder' ||
    m.mistakeType === 'mistake' ||
    m.mistakeType === 'inaccuracy'
  );
}

/** Winning chance (0-100) for White at a centipawn score (Lichess model). */
function winPercent(centipawns: number): number {
  const cp = Math.max(-1000, Math.min(1000, centipawns));
  return 100 / (1 + Math.exp(-0.00368208 * cp));
}

/** Accuracy 0-100, based on how much winning chance each move gave away. */
export function calculateAccuracy(moves: ChessMove[]): number {
  if (moves.length === 0) return 0;
  const total = moves.reduce((sum, move) => {
    const sign = move.color === 'w' ? 1 : -1;
    const drop = Math.max(
      0,
      sign * (winPercent(move.evalBefore) - winPercent(move.evalAfter))
    );
    const accuracy = 103.1668 * Math.exp(-0.04354 * drop) - 3.1669;
    return sum + Math.max(0, Math.min(100, accuracy));
  }, 0);
  return Math.round(total / moves.length);
}

/** Moves worth explaining, with the position they were played from. */
export function extractMistakes(moves: ChessMove[]): Omit<GameMistake, 'aiExplanation'>[] {
  return moves.flatMap((move, ply) =>
    ['blunder', 'mistake', 'inaccuracy'].includes(move.mistakeType)
      ? [{
          ply,
          moveNumber: move.moveNumber,
          moveSan: move.san,
          mistakeType: move.mistakeType,
          evalBefore: move.evalBefore,
          evalAfter: move.evalAfter,
          evalSwing: move.evalSwing,
          bestMoveSan: move.bestMoveSan,
          positionFen: move.fenBefore,
        }]
      : []
  );
}

/**
 * Get a human-readable label for a mistake type
 */
export function getMistakeLabel(type: MistakeType): string {
  switch (type) {
    case 'blunder': return '??';
    case 'mistake': return '?';
    case 'inaccuracy': return '?!';
    case 'good': return '!';
    case 'brilliant': return '!!';
    case 'best': return '';
    default: return '';
  }
}

/**
 * Format centipawn value to human-readable string
 * e.g. 150 → "+1.5", -300 → "-3.0", 0 → "0.0"
 */
export function formatEval(centipawns: number, isMate?: number): string {
  if (isMate !== undefined) {
    return isMate > 0 ? `M${isMate}` : `-M${Math.abs(isMate)}`;
  }
  if (Math.abs(centipawns) >= 9000) {
    const moves = 10000 - Math.abs(centipawns);
    return `${centipawns > 0 ? '' : '-'}${moves ? `M${moves}` : '#'}`;
  }
  const pawns = centipawns / 100;
  return pawns >= 0 ? `+${pawns.toFixed(1)}` : `${pawns.toFixed(1)}`;
}
