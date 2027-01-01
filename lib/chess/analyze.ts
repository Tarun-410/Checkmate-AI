// Turns engine evaluations into classified moves.
import { Chess, type Move, type PieceSymbol } from 'chess.js';
import { evaluatePosition, type Evaluation } from '@/lib/chess/engine';
import {
  classifyMove,
  expectedPointsFor,
  MISTAKE_THRESHOLDS,
} from '@/lib/chess/mistake-detector';
import { isBookPosition } from '@/lib/chess/opening-book';
import type { AnalysisDepthMode, ChessMove, MistakeType } from '@/types';

const PIECE_VALUES: Record<PieceSymbol, number> = {
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
  k: 100,
};

export function uciToMove(uci: string) {
  return { from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] };
}

function sanFor(fen: string, uci: string | null): string | undefined {
  if (!uci) return undefined;
  try {
    return new Chess(fen).move(uciToMove(uci)).san;
  } catch {
    return undefined;
  }
}

/**
 * Strictly detects a piece sacrifice on the destination square:
 * a non-pawn, non-king piece is placed on a square where the opponent can
 * legally capture it and immediately win >= 2 points of material.
 */
function isPieceSacrificeOnTarget(afterChess: Chess, played: Move, legalMovesBefore: number): boolean {
  if (legalMovesBefore <= 1) return false;
  if (played.piece === 'p' || played.piece === 'k' || played.isPromotion()) return false;

  const movedValue = PIECE_VALUES[played.piece];
  const capturedValue = played.captured ? PIECE_VALUES[played.captured] : 0;
  if (movedValue <= capturedValue) return false;

  const opponentCaptures = afterChess
    .moves({ verbose: true })
    .filter((m) => m.to === played.to && m.isCapture());
  if (opponentCaptures.length === 0) return false;

  const defenders = afterChess.attackers(played.to, played.color);
  if (defenders.length === 0) {
    return movedValue - capturedValue >= MISTAKE_THRESHOLDS.BRILLIANT_MIN_SACRIFICE_MATERIAL;
  }

  const lowestAttacker = Math.min(...opponentCaptures.map((m) => PIECE_VALUES[m.piece]));
  return (
    lowestAttacker < movedValue &&
    movedValue - lowestAttacker - capturedValue >= MISTAKE_THRESHOLDS.BRILLIANT_MIN_SACRIFICE_MATERIAL
  );
}

export interface BuildMoveContext {
  prevMistakeType?: MistakeType;
  prevMoveWasCapture?: boolean;
  prevMoveTo?: string;
  whiteElo?: number | null;
  blackElo?: number | null;
}

export function buildMove(
  fenBefore: string,
  uci: string,
  before: Evaluation,
  after: Evaluation,
  contextOrPrevMistake?: MistakeType | BuildMoveContext
): ChessMove {
  const ctx: BuildMoveContext =
    typeof contextOrPrevMistake === 'string' || contextOrPrevMistake === undefined
      ? { prevMistakeType: contextOrPrevMistake }
      : contextOrPrevMistake;

  const chess = new Chess(fenBefore);
  const inCheckBefore = chess.inCheck();
  const legalMovesCount = chess.moves().length;
  const moveNumber = chess.moveNumber();
  const played = chess.move(uciToMove(uci));
  const fenAfter = chess.fen();
  const isCheckmate = chess.isCheckmate();
  const sign = played.color === 'w' ? 1 : -1;
  // Cap decisive scores so that "mate in 3" vs "mate in 5" is not counted as a blunder.
  const cap = (score: number) => Math.max(-1000, Math.min(1000, score));
  const moverEvalBefore = cap(before.score) * sign;
  const moverEvalAfter = cap(after.score) * sign;
  const evalSwing = moverEvalAfter - moverEvalBefore;

  const ratings = { whiteElo: ctx.whiteElo, blackElo: ctx.blackElo };
  const epBefore = expectedPointsFor(before.score, played.color, ratings);
  const epAfter = expectedPointsFor(after.score, played.color, ratings);
  const expectedPointsLoss = Math.max(0, epBefore - epAfter);

  const onlyMoveEpGap =
    before.secondBestScore !== null && before.secondBestScore !== undefined
      ? epBefore - expectedPointsFor(before.secondBestScore, played.color, ratings)
      : null;

  // MultiPV 2 expected-points gap from the opponent's perspective after this move
  const oppColor = played.color === 'w' ? 'b' : 'w';
  const opponentOnlyMoveEpGap =
    after.secondBestScore !== null && after.secondBestScore !== undefined
      ? expectedPointsFor(after.score, oppColor, ratings) -
        expectedPointsFor(after.secondBestScore, oppColor, ratings)
      : null;

  const isSoundPieceSacrifice = isPieceSacrificeOnTarget(chess, played, legalMovesCount);
  const isSimpleRecapture = Boolean(
    ctx.prevMoveWasCapture &&
      ctx.prevMoveTo &&
      played.isCapture() &&
      played.to === ctx.prevMoveTo &&
      !isCheckmate &&
      !isSoundPieceSacrifice
  );
  const isBook = !isCheckmate && isBookPosition(fenAfter);
  const opponentJustErred =
    ctx.prevMistakeType === 'mistake' || ctx.prevMistakeType === 'blunder';

  return {
    moveNumber,
    color: played.color,
    san: played.san,
    uci: played.lan,
    fenBefore,
    fen: fenAfter,
    evalBefore: before.score,
    evalAfter: after.score,
    evalSwing,
    mistakeType: classifyMove({
      evalSwing,
      expectedPointsLoss,
      expectedPointsAfter: epAfter,
      isEngineChoice: played.lan === before.bestMove,
      moverEvalBefore,
      moverEvalAfter,
      onlyMoveEpGap,
      opponentOnlyMoveEpGap,
      isSoundPieceSacrifice,
      isBook,
      opponentJustErred,
      legalMovesCount,
      inCheckBefore,
      isSimpleRecapture,
      isCheckmate,
    }),
    bestMove: before.bestMove ?? undefined,
    bestMoveSan: sanFor(fenBefore, before.bestMove),
  };
}

export async function analyzeMove(
  fenBefore: string,
  uci: string,
  depthMode: AnalysisDepthMode = 'deep'
): Promise<ChessMove> {
  const chess = new Chess(fenBefore);
  chess.move(uciToMove(uci));
  const before = await evaluatePosition(fenBefore, depthMode);
  const after = await evaluatePosition(chess.fen(), depthMode);
  return buildMove(fenBefore, uci, before, after);
}
