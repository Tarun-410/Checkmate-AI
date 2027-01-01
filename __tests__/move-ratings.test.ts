import { describe, expect, it } from 'vitest';
import { Chess } from 'chess.js';
import {
  classifyMove,
  extractMistakes,
  filterSignificantMistakes,
  expectedPointsFor,
} from '@/lib/chess/mistake-detector';
import { buildMove } from '@/lib/chess/analyze';
import type { ChessMove } from '@/types';

describe('move classification (all 11 ratings)', () => {
  it('classifies book moves first even when evaluation changes slightly', () => {
    expect(
      classifyMove({
        evalSwing: -20,
        expectedPointsLoss: 0.03,
        isBook: true,
        isEngineChoice: false,
      })
    ).toBe('book');
  });

  it('classifies miss before blunder when opponent just erred and position stays playable', () => {
    const rating = classifyMove({
      evalSwing: -280,
      expectedPointsLoss: 0.25,
      expectedPointsAfter: 0.48,
      isEngineChoice: false,
      opponentJustErred: true,
    });
    expect(rating).toBe('miss');
  });

  it('falls back to blunder instead of miss when expectedPointsAfter collapses below 0.35 or opponent did not err', () => {
    expect(
      classifyMove({
        evalSwing: -320,
        expectedPointsLoss: 0.28,
        expectedPointsAfter: 0.22,
        isEngineChoice: false,
        opponentJustErred: true,
      })
    ).toBe('blunder');

    expect(
      classifyMove({
        evalSwing: -280,
        expectedPointsLoss: 0.25,
        expectedPointsAfter: 0.48,
        isEngineChoice: false,
        opponentJustErred: false,
      })
    ).toBe('blunder');
  });

  it('classifies mistake, inaccuracy, excellent, and good by expected-points loss', () => {
    expect(
      classifyMove({ evalSwing: -130, expectedPointsLoss: 0.14, isEngineChoice: false })
    ).toBe('mistake');

    expect(
      classifyMove({ evalSwing: -70, expectedPointsLoss: 0.07, isEngineChoice: false })
    ).toBe('inaccuracy');

    expect(
      classifyMove({ evalSwing: -10, expectedPointsLoss: 0.01, isEngineChoice: false })
    ).toBe('excellent');

    expect(
      classifyMove({ evalSwing: -35, expectedPointsLoss: 0.035, isEngineChoice: false })
    ).toBe('good');
  });

  it('classifies brilliant for a sound piece sacrifice via buildMove', () => {
    // Undefended Bxf7+ sacrifice: Bishop (3) captures Pawn (1), King can take on f7 (net sacrifice = 2)
    const chess = new Chess('r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/8/PPPP1PPP/RNBQK1NR w KQkq - 2 3');
    const fenBefore = chess.fen();
    const played = chess.move('Bxf7+');
    const move = buildMove(
      fenBefore,
      played.lan,
      { score: 180, bestMove: played.lan, secondBestScore: 20 },
      { score: 180, bestMove: null }
    );
    expect(move.mistakeType).toBe('brilliant');
  });

  it('classifies great for a non-forced, non-recapture unique engine move and excludes forced or simple recaptures', () => {
    // Genuine great move
    expect(
      classifyMove({
        evalSwing: 0,
        expectedPointsLoss: 0,
        isEngineChoice: true,
        moverEvalBefore: 40,
        moverEvalAfter: 40,
        onlyMoveEpGap: 0.25,
        legalMovesCount: 20,
        inCheckBefore: false,
        isSimpleRecapture: false,
      })
    ).toBe('great');

    // Simple recapture must NOT be great (drops to excellent when gap >= 0.08)
    expect(
      classifyMove({
        evalSwing: 0,
        expectedPointsLoss: 0,
        isEngineChoice: true,
        moverEvalBefore: 0,
        moverEvalAfter: 0,
        onlyMoveEpGap: 0.35,
        legalMovesCount: 20,
        inCheckBefore: false,
        isSimpleRecapture: true,
      })
    ).toBe('excellent');

    // Forced escape (check with <= 2 legal moves) must NOT be great
    expect(
      classifyMove({
        evalSwing: 0,
        expectedPointsLoss: 0,
        isEngineChoice: true,
        moverEvalBefore: 0,
        moverEvalAfter: 0,
        onlyMoveEpGap: 0.35,
        legalMovesCount: 2,
        inCheckBefore: true,
        isSimpleRecapture: false,
      })
    ).toBe('best');

    // Single legal move (strictly forced) must be good, never best or great
    expect(
      classifyMove({
        evalSwing: 0,
        expectedPointsLoss: 0,
        isEngineChoice: true,
        moverEvalBefore: 0,
        moverEvalAfter: 0,
        onlyMoveEpGap: 0.4,
        legalMovesCount: 1,
        inCheckBefore: true,
        isSimpleRecapture: false,
      })
    ).toBe('good');
  });

  it('classifies best and tricky moves accurately', () => {
    expect(
      classifyMove({
        evalSwing: 0,
        expectedPointsLoss: 0,
        isEngineChoice: true,
        moverEvalBefore: 30,
        moverEvalAfter: 30,
        onlyMoveEpGap: 0.05,
        legalMovesCount: 25,
      })
    ).toBe('best');

    expect(
      classifyMove({
        evalSwing: -15,
        expectedPointsLoss: 0.012,
        isEngineChoice: false,
        moverEvalBefore: 20,
        moverEvalAfter: 5,
        opponentOnlyMoveEpGap: 0.22,
        legalMovesCount: 20,
      })
    ).toBe('tricky');
  });

  it('extracts and filters misses alongside blunders, mistakes, and inaccuracies', () => {
    const baseMove = (san: string, mistakeType: ChessMove['mistakeType']): ChessMove => ({
      moveNumber: 1,
      san,
      fen: 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1',
      color: 'w',
      uci: 'e2e4',
      fenBefore: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
      evalBefore: 20,
      evalAfter: -100,
      evalSwing: -120,
      mistakeType,
      bestMoveSan: 'd4',
    });

    const moves: ChessMove[] = [
      baseMove('e4', 'book'),
      baseMove('Qh5', 'inaccuracy'),
      baseMove('Qf3', 'mistake'),
      baseMove('Qxf7', 'blunder'),
      baseMove('Nce7', 'miss'),
      baseMove('Nf3', 'best'),
    ];

    expect(filterSignificantMistakes(moves).map((m) => m.mistakeType)).toEqual([
      'inaccuracy',
      'mistake',
      'blunder',
      'miss',
    ]);
    expect(extractMistakes(moves).map((m) => m.mistakeType)).toEqual([
      'inaccuracy',
      'mistake',
      'blunder',
      'miss',
    ]);
  });

  it('adjusts win probabilities using player Elo and defaults neutrally at 1500', () => {
    expect(expectedPointsFor(200, 'w', 1500)).toBeCloseTo(expectedPointsFor(200, 'w', null), 6);
    expect(expectedPointsFor(200, 'w', 2400)).toBeGreaterThan(expectedPointsFor(200, 'w', 800));
  });
});
