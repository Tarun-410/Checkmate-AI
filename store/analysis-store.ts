// ============================================================
// Zustand Store — Global analysis state management
// ============================================================
import { create } from 'zustand';
import type { AnalysisResult, ChessMove, GameMistake, CoachingMessage } from '@/types';

interface AnalysisState {
  // PGN Input
  pgn: string;
  setPgn: (pgn: string) => void;

  // Analysis state
  isAnalyzing: boolean;
  analysisResult: AnalysisResult | null;
  analysisError: string | null;
  analysisProgress: { done: number; total: number } | null;
  startAnalysis: () => void;
  setAnalysisResult: (result: AnalysisResult) => void;
  setAnalysisError: (err: string | null) => void;

  // Board navigation — which move is currently displayed
  currentMoveIndex: number;
  setCurrentMoveIndex: (idx: number) => void;

  // Currently selected mistake for coaching context
  selectedMistake: GameMistake | null;
  setSelectedMistake: (m: GameMistake | null) => void;

  // Coaching chat messages
  coachMessages: CoachingMessage[];
  addCoachMessage: (msg: CoachingMessage) => void;
  setCoachMessages: (msgs: CoachingMessage[]) => void;
  clearCoachMessages: () => void;

  // Game Mode: 'review' (Upload PGN) or 'play' (Play vs Coach)
  gameMode: 'review' | 'play';
  setGameMode: (mode: 'review' | 'play') => void;

  // Live Play state
  liveGameStarted: boolean;
  setLiveGameStarted: (v: boolean) => void;
  liveCurrentFen: string;
  liveCoachFeedback: string | null;
  liveMoves: ChessMove[];
  liveIsAnalyzingMove: boolean;
  livePendingMove: { from: string; to: string } | null;
  liveGameId: number; // changes on restart so late engine replies are ignored

  setLiveCurrentFen: (fen: string) => void;
  setLiveCoachFeedback: (feedback: string | null) => void;
  resetLiveGame: () => void;

  // Reset everything
  reset: () => void;
}

const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

const freshLiveGame = {
  currentMoveIndex: -1,
  liveGameStarted: false,
  liveCurrentFen: START_FEN,
  liveCoachFeedback: null,
  liveMoves: [],
  liveIsAnalyzingMove: false,
  livePendingMove: null,
};

export const useAnalysisStore = create<AnalysisState>((set) => ({
  pgn: '',
  setPgn: (pgn) => set({ pgn }),

  isAnalyzing: false,
  analysisResult: null,
  analysisError: null,
  analysisProgress: null,
  startAnalysis: () =>
    set({
      isAnalyzing: true,
      analysisError: null,
      analysisProgress: null,
      analysisResult: null,
      selectedMistake: null,
      currentMoveIndex: -1,
      gameMode: 'review',
    }),
  setAnalysisResult: (analysisResult) =>
    set({ analysisResult, analysisError: null, isAnalyzing: false }),
  setAnalysisError: (analysisError) => set({ analysisError, isAnalyzing: false }),

  setCurrentMoveIndex: (currentMoveIndex) => set({ currentMoveIndex }),

  selectedMistake: null,
  setSelectedMistake: (selectedMistake) => set({ selectedMistake }),

  coachMessages: [],
  addCoachMessage: (msg) =>
    set((state) => ({ coachMessages: [...state.coachMessages, msg] })),
  setCoachMessages: (coachMessages) => set({ coachMessages }),
  clearCoachMessages: () => set({ coachMessages: [] }),

  // Game Mode
  gameMode: 'review',
  setGameMode: (gameMode) => set({ gameMode }),

  // Live play
  ...freshLiveGame,
  liveGameId: 0,
  setLiveGameStarted: (liveGameStarted) => set({ liveGameStarted }),
  setLiveCurrentFen: (liveCurrentFen) => set({ liveCurrentFen }),
  setLiveCoachFeedback: (liveCoachFeedback) => set({ liveCoachFeedback }),
  resetLiveGame: () => set((s) => ({ ...freshLiveGame, liveGameId: s.liveGameId + 1 })),

  reset: () =>
    set((s) => ({
      ...freshLiveGame,
      liveGameId: s.liveGameId + 1,
      pgn: '',
      isAnalyzing: false,
      analysisResult: null,
      analysisError: null,
      analysisProgress: null,
      selectedMistake: null,
      coachMessages: [],
      gameMode: 'review',
    })),
}));
