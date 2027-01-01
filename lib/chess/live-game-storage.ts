// Safe localStorage persistence for an active or finished live chess game.
import { Chess } from 'chess.js';
import {
  COACH_DIFFICULTIES,
  type CoachDifficultyId,
} from '@/lib/chess/coach-difficulty';
import type {
  LiveGameResult,
  LiveMove,
  PlayOpponent,
  PlayerColor,
  PlayerColorChoice,
} from '@/types';

export const LIVE_GAME_STORAGE_KEY = 'checkmate-ai:live-game:v1';

export interface SavedLiveGame {
  version: 1;
  pgn: string;
  playOpponent: PlayOpponent;
  playerColor: PlayerColor;
  playColorChoice: PlayerColorChoice;
  difficulty: CoachDifficultyId;
  result: LiveGameResult | null;
}

export interface RebuiltLiveGame {
  saved: SavedLiveGame;
  chess: Chess;
  moves: LiveMove[];
  currentFen: string;
  pendingMove: { from: string; to: string } | null;
}

const VALID_DIFFICULTIES = new Set<string>(COACH_DIFFICULTIES.map((d) => d.id));
const VALID_OUTCOMES = new Set<string>(['white', 'black', 'draw']);
const VALID_PGN_RESULTS = new Set<string>(['1-0', '0-1', '1/2-1/2']);

function isValidResult(value: unknown): value is LiveGameResult {
  if (typeof value !== 'object' || value === null) return false;
  const r = value as Record<string, unknown>;
  return (
    typeof r.outcome === 'string' &&
    VALID_OUTCOMES.has(r.outcome) &&
    typeof r.reason === 'string' &&
    typeof r.pgnResult === 'string' &&
    VALID_PGN_RESULTS.has(r.pgnResult) &&
    typeof r.label === 'string'
  );
}

export function saveLiveGameToStorage(game: Omit<SavedLiveGame, 'version'>): void {
  if (typeof window === 'undefined') return;
  try {
    const payload: SavedLiveGame = { version: 1, ...game };
    window.localStorage.setItem(LIVE_GAME_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage quota or private-mode errors
  }
}

export function clearSavedLiveGame(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(LIVE_GAME_STORAGE_KEY);
  } catch {
    // Ignore storage access errors
  }
}

export function parseAndRebuildLiveGame(raw: string | null): RebuiltLiveGame | null {
  if (!raw) return null;

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }

  if (typeof parsed !== 'object' || parsed === null) return null;
  const data = parsed as Record<string, unknown>;

  if (data.version !== 1) return null;
  if (data.playOpponent !== 'friend' && data.playOpponent !== 'coach') return null;
  if (data.playerColor !== 'w' && data.playerColor !== 'b') return null;
  if (
    data.playColorChoice !== 'white' &&
    data.playColorChoice !== 'black' &&
    data.playColorChoice !== 'random'
  ) {
    return null;
  }
  if (typeof data.difficulty !== 'string' || !VALID_DIFFICULTIES.has(data.difficulty)) {
    return null;
  }
  if (typeof data.pgn !== 'string') return null;
  if (data.result !== null && data.result !== undefined && !isValidResult(data.result)) {
    return null;
  }

  const chess = new Chess();
  const trimmedPgn = data.pgn.trim();
  if (trimmedPgn.length > 0) {
    try {
      chess.loadPgn(trimmedPgn);
    } catch {
      return null;
    }
  }

  const history = chess.history({ verbose: true });
  const moves: LiveMove[] = history.map((m) => ({
    moveNumber: Number(m.before.split(' ')[5]),
    color: m.color,
    san: m.san,
    uci: m.lan,
    fenBefore: m.before,
    fen: m.after,
  }));

  if (moves.length === 0 && !data.result) {
    return null;
  }

  const last = history[history.length - 1];
  const pendingMove = last ? { from: last.from, to: last.to } : null;

  return {
    saved: {
      version: 1,
      pgn: data.pgn,
      playOpponent: data.playOpponent,
      playerColor: data.playerColor,
      playColorChoice: data.playColorChoice,
      difficulty: data.difficulty as CoachDifficultyId,
      result: data.result ?? null,
    },
    chess,
    moves,
    currentFen: chess.fen(),
    pendingMove,
  };
}

export function loadSavedLiveGame(): RebuiltLiveGame | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(LIVE_GAME_STORAGE_KEY);
    if (!raw) return null;
    const rebuilt = parseAndRebuildLiveGame(raw);
    if (!rebuilt) {
      clearSavedLiveGame();
      return null;
    }
    return rebuilt;
  } catch {
    return null;
  }
}
