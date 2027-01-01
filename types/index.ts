// ============================================================
// Checkmate AI — Global TypeScript Type Definitions
// ============================================================

export type MistakeType =
  | 'brilliant'
  | 'great'
  | 'tricky'
  | 'book'
  | 'best'
  | 'excellent'
  | 'good'
  | 'inaccuracy'
  | 'mistake'
  | 'miss'
  | 'blunder';
export type PlayOpponent = 'friend' | 'coach';
export type PlayerColorChoice = 'white' | 'black' | 'random';
export type PlayerColor = 'w' | 'b';
export type AnalysisGameType = 'upload' | 'friend' | 'coach';
export type AnalysisDepthMode = 'fast' | 'deep';

export interface LiveMove {
  moveNumber: number;
  color: 'w' | 'b';
  san: string;
  uci: string;
  fenBefore: string;
  fen: string;
}

export interface LiveGameResult {
  outcome: 'white' | 'black' | 'draw';
  reason: string;
  pgnResult: '1-0' | '0-1' | '1/2-1/2';
  label: string;
}

export interface ChessMove {
  moveNumber: number;
  san: string; // Standard Algebraic Notation (e.g. "e4")
  fen: string; // FEN string after this move
  color: 'w' | 'b';
  uci: string; // The move played, in UCI notation
  fenBefore: string; // FEN string before this move
  evalBefore: number; // Centipawn evaluation before move
  evalAfter: number; // Centipawn evaluation after move
  evalSwing: number; // Change in evaluation (negative = bad for mover)
  mistakeType: MistakeType;
  bestMove?: string; // Best move in UCI notation
  bestMoveSan?: string; // Best move in SAN
  aiExplanation?: string; // AI Coach explanation for this move
}

export interface GameMistake {
  id?: string;
  gameId?: string;
  ply: number; // index into the game's moves
  moveNumber: number;
  moveSan: string;
  mistakeType: MistakeType;
  evalBefore: number;
  evalAfter: number;
  evalSwing: number;
  bestMoveSan?: string;
  aiExplanation: string;
  positionFen: string;
}

export interface AnalyzedGame {
  id?: string;
  userId?: string;
  pgn: string;
  title?: string;
  opponentName?: string;
  totalMoves: number;
  blunderCount: number;
  inaccuracyCount: number;
  mistakeCount: number;
  averageAccuracy: number;
  mistakes: GameMistake[];
  moves: ChessMove[];
  createdAt?: string;
}

export interface UserProfile {
  id: string;
  email: string;
  username?: string;
  chessRating?: number;
  preferredOpenings?: string[];
  createdAt: string;
  updatedAt?: string;
}

export interface CoachingMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: Date;
}

export interface CoachingSession {
  id?: string;
  userId: string;
  gameId?: string;
  messages: CoachingMessage[];
  createdAt?: string;
}

export interface StockfishAnalysis {
  fen: string;
  depth: number;
  score: number; // centipawns (from white's perspective)
  mate?: number; // moves to mate (null if no mate)
  bestMove: string; // UCI notation
  pv?: string[]; // principal variation (sequence of best moves)
}

export interface AnalysisRequest {
  pgn: string;
  playerColor?: 'w' | 'b';
  playerRating?: number;
}

export interface AnalysisResult {
  moves: ChessMove[];
  mistakes: GameMistake[];
  blunderCount: number;
  inaccuracyCount: number;
  mistakeCount: number;
  missCount?: number;
  averageAccuracy: number;
  whiteAccuracy?: number;
  blackAccuracy?: number;
  whiteElo?: number | null;
  blackElo?: number | null;
  whiteEstimatedRating?: number | null;
  blackEstimatedRating?: number | null;
  gameType?: AnalysisGameType;
  playerColor?: PlayerColor;
  analysisDepthMode?: AnalysisDepthMode;
  aiNotice?: {
    kind: 'auth_required' | 'rate_limited';
    message: string;
  };
  pgn?: string;
  gameId?: string;
}

export interface CoachRequest {
  message: string;
  playerRating?: number;
  currentFen?: string;
  currentMoveContext?: string;
  sessionHistory?: CoachingMessage[];
  gameContext?: {
    blunderCount: number;
    mistakeCount?: number;
    missCount?: number;
    inaccuracyCount: number;
    averageAccuracy: number;
    gameType?: AnalysisGameType;
    playerColor?: PlayerColor;
  };
}

export interface WeaknessStats {
  mostCommonMistake: MistakeType | null;
  blunderRate: number; // blunders per game
  averageAccuracy: number;
  bestOpeningPerformance: string | null;
  totalGamesAnalyzed: number;
  recentTrend: 'improving' | 'declining' | 'stable';
}

export interface DailyTip {
  id: string;
  title: string;
  content: string;
  category: 'tactics' | 'endgame' | 'opening' | 'strategy' | 'mindset';
}
