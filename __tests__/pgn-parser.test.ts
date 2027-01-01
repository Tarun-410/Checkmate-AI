import { describe, expect, it } from 'vitest';
import {
  parsePgn,
  validatePgn,
  getStartingFen,
  extractPgnMetadata,
  parsePgnElo,
  extractPgnRatings,
} from '@/lib/chess/pgn-parser';

describe('PGN parsing and metadata', () => {
  it('parses a standard PGN into sequential positions and capture flags', () => {
    const pgn = `[Event "Test"]
[White "Alice"]
[Black "Bob"]
[WhiteElo "1620"]
[BlackElo "1580"]

1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 4. Bxc6 dxc6 1/2-1/2`;

    const parsed = parsePgn(pgn);
    expect(parsed.isValid).toBe(true);
    expect(parsed.positions).toHaveLength(8);
    expect(parsed.positions[0].san).toBe('e4');
    expect(parsed.positions[0].color).toBe('w');
    expect(parsed.positions[0].moveNumber).toBe(1);
    expect(parsed.positions[6].san).toBe('Bxc6');
    expect(parsed.positions[6].isCapture).toBe(true);
    expect(parsed.positions[6].to).toBe('c6');
    expect(getStartingFen(pgn)).toBeNull();

    expect(extractPgnMetadata(pgn)).toMatchObject({
      White: 'Alice',
      Black: 'Bob',
      WhiteElo: '1620',
      BlackElo: '1580',
    });
    expect(extractPgnRatings(pgn)).toEqual({ whiteElo: 1620, blackElo: 1580 });
  });

  it('parses a PGN starting from a custom [FEN "..."] header', () => {
    const customFen = '4k3/8/8/8/8/8/4P3/4K2R w K - 10 25';
    const pgn = `[SetUp "1"]
[FEN "${customFen}"]

25. O-O Kd7 26. e4 1-0`;

    const parsed = parsePgn(pgn);
    expect(parsed.isValid).toBe(true);
    expect(getStartingFen(pgn)).toBe(customFen);
    expect(parsed.positions).toHaveLength(3);
    expect(parsed.positions[0].fenBefore).toBe(customFen);
    expect(parsed.positions[0].san).toBe('O-O');
    expect(parsed.positions[0].moveNumber).toBe(25);
    expect(parsed.positions[2].san).toBe('e4');
    expect(parsed.positions[2].moveNumber).toBe(26);
  });

  it('rejects invalid or empty PGNs cleanly', () => {
    expect(validatePgn('1. e4 zzz99').valid).toBe(false);
    expect(parsePgn('[Event "Empty"]').isValid).toBe(false);
    expect(parsePgn('').isValid).toBe(false);
  });

  it('parses valid Elos and ignores missing or placeholder Elo strings', () => {
    expect(parsePgnElo('2150')).toBe(2150);
    expect(parsePgnElo('?')).toBeNull();
    expect(parsePgnElo('-')).toBeNull();
    expect(parsePgnElo('9999')).toBeNull();
    expect(parsePgnElo(undefined)).toBeNull();
  });
});
