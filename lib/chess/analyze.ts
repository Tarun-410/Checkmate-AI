// Turns engine evaluations into classified moves.
import { Chess } from 'chess.js';
import { evaluatePosition, type Evaluation } from '@/lib/chess/engine';
import { classifyMove } from '@/lib/chess/mistake-detector';
import type { ChessMove } from '@/types';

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

export function buildMove(
  fenBefore: string,
  uci: string,
  before: Evaluation,
  after: Evaluation
): ChessMove {
  const chess = new Chess(fenBefore);
  const moveNumber = chess.moveNumber();
  const played = chess.move(uciToMove(uci));
  const sign = played.color === 'w' ? 1 : -1;
  // Cap decisive scores so that "mate in 3" vs "mate in 5" is not counted as a blunder.
  const cap = (score: number) => Math.max(-1000, Math.min(1000, score));
  const evalSwing = sign * (cap(after.score) - cap(before.score));

  return {
    moveNumber,
    color: played.color,
    san: played.san,
    uci: played.lan,
    fenBefore,
    fen: chess.fen(),
    evalBefore: before.score,
    evalAfter: after.score,
    evalSwing,
    mistakeType: classifyMove(evalSwing, played.lan === before.bestMove),
    bestMove: before.bestMove ?? undefined,
    bestMoveSan: sanFor(fenBefore, before.bestMove),
  };
}

export async function analyzeMove(fenBefore: string, uci: string): Promise<ChessMove> {
  const chess = new Chess(fenBefore);
  chess.move(uciToMove(uci));
  const before = await evaluatePosition(fenBefore);
  const after = await evaluatePosition(chess.fen());
  return buildMove(fenBefore, uci, before, after);
}
