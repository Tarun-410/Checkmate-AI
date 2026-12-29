// ============================================================
// PGN Parser — utilities for parsing chess PGN strings
// Uses chess.js for robust parsing
// ============================================================
import { Chess } from 'chess.js';

export interface ParsedPosition {
  fenBefore: string;
  fen: string;
  uci: string;
  san: string;
  color: 'w' | 'b';
  moveNumber: number;
  to: string;
  isCapture: boolean;
}

export interface PlayerRatings {
  whiteElo: number | null;
  blackElo: number | null;
}

export interface PgnParseResult {
  positions: ParsedPosition[];
  pgn: string;
  isValid: boolean;
  error?: string;
}

/**
 * Parse a PGN string and extract all positions (FEN after each move)
 * Returns array of {fen, san, color, moveNumber} for each half-move
 */
export function parsePgn(pgn: string): PgnParseResult {
  const chess = new Chess();

  try {
    // Try to load the PGN
    chess.loadPgn(pgn.trim());
  } catch {
    return {
      positions: [],
      pgn,
      isValid: false,
      error: 'Invalid PGN format. Please check your game notation.',
    };
  }

  const history = chess.history({ verbose: true });
  if (history.length === 0) {
    return { positions: [], pgn, isValid: false, error: 'No moves found in PGN.' };
  }

  // chess.js records the position around each move, including custom [FEN] starts
  const positions: ParsedPosition[] = history.map((move) => ({
    fenBefore: move.before,
    fen: move.after,
    uci: move.lan,
    san: move.san,
    color: move.color,
    moveNumber: Number(move.before.split(' ')[5]),
    to: move.to,
    isCapture: move.isCapture(),
  }));

  return {
    positions,
    pgn,
    isValid: true,
  };
}

/**
 * Validate if a string is a valid PGN
 */
export function validatePgn(pgn: string): { valid: boolean; error?: string } {
  const result = parsePgn(pgn);
  return { valid: result.isValid, error: result.error };
}

/**
 * Get the starting FEN for a game from PGN headers
 * Returns null if using the standard starting position
 */
export function getStartingFen(pgn: string): string | null {
  const fenMatch = pgn.match(/\[FEN "([^"]+)"\]/);
  return fenMatch ? fenMatch[1] : null;
}

/**
 * Extract metadata from PGN headers
 */
export function extractPgnMetadata(pgn: string): Record<string, string> {
  const metadata: Record<string, string> = {};
  const headerRegex = /\[(\w+)\s+"([^"]+)"\]/g;
  let match;
  while ((match = headerRegex.exec(pgn)) !== null) {
    metadata[match[1]] = match[2];
  }
  return metadata;
}

export function parsePgnElo(value?: string): number | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (!/^\d{3,4}$/.test(trimmed)) return null;
  const elo = Number(trimmed);
  if (!Number.isFinite(elo) || elo < 100 || elo > 3500) return null;
  return elo;
}

export function extractPgnRatings(pgn: string): PlayerRatings {
  const metadata = extractPgnMetadata(pgn);
  return {
    whiteElo: parsePgnElo(metadata.WhiteElo),
    blackElo: parsePgnElo(metadata.BlackElo),
  };
}
