import { describe, expect, it } from 'vitest';
import { Chess } from 'chess.js';
import { computeMaterialSummary } from '@/lib/chess/material';

describe('captured pieces and material advantage', () => {
  it('tracks en passant captures and resets when stepping back', () => {
    const chess = new Chess();
    for (const san of ['e4', 'a6', 'e5', 'd5', 'exd6']) {
      chess.move(san);
    }
    const history = chess.history({ verbose: true });

    const atEnPassant = computeMaterialSummary(chess.fen(), history);
    expect(atEnPassant.capturedByWhite).toEqual({ p: 1, b: 0, n: 0, r: 0, q: 0 });
    expect(atEnPassant.capturedByBlack).toEqual({ p: 0, b: 0, n: 0, r: 0, q: 0 });
    expect(atEnPassant.whiteAdvantage).toBe(1);
    expect(atEnPassant.blackAdvantage).toBe(0);

    // Stepping back before exd6
    const beforeEnPassant = computeMaterialSummary(history[3].after, history.slice(0, 4));
    expect(beforeEnPassant.capturedByWhite.p).toBe(0);
    expect(beforeEnPassant.whiteAdvantage).toBe(0);
  });

  it('calculates material advantage accurately across promotions and capturing promoted pieces', () => {
    // White promotes pawn on a7->a8=Q, then Black rook captures that promoted queen on a8
    const startFen = '7r/P5k1/8/8/8/8/8/4K3 w - - 0 1';
    const chess = new Chess(startFen);
    chess.move('a8=Q');
    const afterPromoHistory = chess.history({ verbose: true });
    const afterPromo = computeMaterialSummary(chess.fen(), afterPromoHistory);

    // White has Q (9) vs Black R (5) -> +4, with 0 captures so far
    expect(afterPromo.whiteAdvantage).toBe(4);
    expect(afterPromo.blackAdvantage).toBe(0);
    expect(afterPromo.capturedByWhite).toEqual({ p: 0, b: 0, n: 0, r: 0, q: 0 });

    chess.move('Rxa8');
    const afterCaptureHistory = chess.history({ verbose: true });
    const afterCapture = computeMaterialSummary(chess.fen(), afterCaptureHistory);

    // Black captured the promoted Queen ('q') and leads by 5 points (rook vs bare king)
    expect(afterCapture.capturedByBlack).toEqual({ p: 0, b: 0, n: 0, r: 0, q: 1 });
    expect(afterCapture.blackAdvantage).toBe(5);
    expect(afterCapture.whiteAdvantage).toBe(0);
  });

  it('does not treat pieces absent from a custom starting FEN as captures', () => {
    // Endgame FEN missing queens/bishops/knights from start
    const customFen = '4k3/8/8/8/8/8/4P3/4K2R w K - 0 30';
    const chess = new Chess(customFen);
    chess.move('O-O');
    const summary = computeMaterialSummary(chess.fen(), chess.history({ verbose: true }));
    expect(summary.capturedByWhite).toEqual({ p: 0, b: 0, n: 0, r: 0, q: 0 });
    expect(summary.capturedByBlack).toEqual({ p: 0, b: 0, n: 0, r: 0, q: 0 });
    expect(summary.whiteAdvantage).toBe(6);
  });
});
