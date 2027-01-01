import { describe, expect, it } from 'vitest';
import { Chess } from 'chess.js';
import { detectGameResult } from '@/hooks/useLivePlay';

describe('game-over detection', () => {
  it('detects checkmate for White (1-0) and Black (0-1)', () => {
    const blackWins = new Chess();
    blackWins.move('f3');
    blackWins.move('e5');
    blackWins.move('g4');
    blackWins.move('Qh4');
    expect(detectGameResult(blackWins)).toEqual({
      outcome: 'black',
      reason: 'checkmate',
      pgnResult: '0-1',
      label: 'Black wins by checkmate',
    });

    const whiteWins = new Chess();
    whiteWins.move('e4');
    whiteWins.move('e5');
    whiteWins.move('Qh5');
    whiteWins.move('Nc6');
    whiteWins.move('Bc4');
    whiteWins.move('Nf6');
    whiteWins.move('Qxf7');
    expect(detectGameResult(whiteWins)).toEqual({
      outcome: 'white',
      reason: 'checkmate',
      pgnResult: '1-0',
      label: 'White wins by checkmate',
    });
  });

  it('detects stalemate', () => {
    const chess = new Chess('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1');
    expect(detectGameResult(chess)).toEqual({
      outcome: 'draw',
      reason: 'stalemate',
      pgnResult: '1/2-1/2',
      label: 'Draw by stalemate',
    });
  });

  it('detects threefold repetition from move history', () => {
    const chess = new Chess();
    const cycle = ['Nf3', 'Nf6', 'Ng1', 'Ng8', 'Nf3', 'Nf6', 'Ng1', 'Ng8'];
    for (const san of cycle) chess.move(san);
    expect(detectGameResult(chess)).toEqual({
      outcome: 'draw',
      reason: 'threefold repetition',
      pgnResult: '1/2-1/2',
      label: 'Draw by threefold repetition',
    });
  });

  it('detects insufficient material', () => {
    const chess = new Chess('8/8/8/4k3/8/8/4N3/4K3 w - - 0 1');
    expect(detectGameResult(chess)).toEqual({
      outcome: 'draw',
      reason: 'insufficient material',
      pgnResult: '1/2-1/2',
      label: 'Draw by insufficient material',
    });
  });

  it('detects draw by 50-move rule', () => {
    const chess = new Chess('8/8/8/4k3/8/4R3/8/4K3 w - - 100 70');
    expect(detectGameResult(chess)).toEqual({
      outcome: 'draw',
      reason: '50-move rule',
      pgnResult: '1/2-1/2',
      label: 'Draw by 50-move rule',
    });
  });

  it('returns null while game is still ongoing', () => {
    const chess = new Chess();
    chess.move('e4');
    expect(detectGameResult(chess)).toBeNull();
  });
});
