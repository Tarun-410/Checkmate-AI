// Local CC0 opening book generated from https://github.com/lichess-org/chess-openings
import openingsEpds from '@/lib/chess/openings-epds.json';

const OPENING_EPD_SET = new Set<string>(openingsEpds);

/**
 * Returns true if the position (normalized to piece placement, active color,
 * castling availability, and en passant square) appears in lichess-org/chess-openings.
 */
export function isBookPosition(fen: string): boolean {
  const epd = fen.trim().split(/\s+/).slice(0, 4).join(' ');
  return OPENING_EPD_SET.has(epd);
}
