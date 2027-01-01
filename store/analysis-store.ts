// ============================================================
// Zustand Store — Global analysis state management
// ============================================================
import { create } from 'zustand';
import { Chess } from 'chess.js';
import {
  DEFAULT_COACH_DIFFICULTY,
  type CoachDifficultyId,
} from '@/lib/chess/coach-difficulty';
import {
  clearSavedLiveGame,
  type RebuiltLiveGame,
} from '@/lib/chess/live-game-storage';
import type {
  AnalysisDepthMode,
  AnalysisResult,
  GameMistake,
  CoachingMessage,
  PlayOpponent,
  PlayerColorChoice,
  PlayerColor,
  LiveMove,
  LiveGameResult,
} from '@/types';

export type AnalysisTab = 'input' | 'moves' | 'mistakes' | 'coach' | 'play';

interface AnalysisState {
  // PGN Input
  pgn: string;
  setPgn: (pgn: string) => void;

  // Analysis state
  analysisDepthMode: AnalysisDepthMode;
  setAnalysisDepthMode: (mode: AnalysisDepthMode) => void;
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

  // Game Mode: 'review' (Upload PGN / Post-Game Review) or 'play' (Live Play)
  activeTab: AnalysisTab;
  setActiveTab: (tab: AnalysisTab) => void;
  gameMode: 'review' | 'play';
  setGameMode: (mode: 'review' | 'play') => void;
  boardFlipped: boolean;
  toggleBoardFlipped: () => void;
  setBoardFlipped: (flipped: boolean) => void;

  // Live Play state
  playOpponent: PlayOpponent;
  setPlayOpponent: (opponent: PlayOpponent) => void;
  playColorChoice: PlayerColorChoice;
  setPlayColorChoice: (choice: PlayerColorChoice) => void;
  coachDifficulty: CoachDifficultyId;
  setCoachDifficulty: (difficulty: CoachDifficultyId) => void;
  playerColor: PlayerColor;
  liveGameStarted: boolean;
  setLiveGameStarted: (v: boolean) => void;
  liveCurrentFen: string;
  liveMoves: LiveMove[];
  liveChess: Chess;
  liveBotThinking: boolean;
  livePendingMove: { from: string; to: string } | null;
  liveGameResult: LiveGameResult | null;
  liveGameId: number; // changes on restart so late engine replies are ignored

  setLiveCurrentFen: (fen: string) => void;
  resetLiveGame: (opponent?: PlayOpponent, colorChoice?: PlayerColorChoice) => void;
  restoreLiveGame: (rebuilt: RebuiltLiveGame, detectedResult?: LiveGameResult | null) => void;

  // Reset everything
  reset: () => void;
}

const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

function resolvePlayerColor(choice: PlayerColorChoice): PlayerColor {
  if (choice === 'white') return 'w';
  if (choice === 'black') return 'b';
  return Math.random() < 0.5 ? 'w' : 'b';
}

const createFreshLiveGame = () => ({
  currentMoveIndex: -1,
  liveGameStarted: false,
  liveCurrentFen: START_FEN,
  liveMoves: [] as LiveMove[],
  liveChess: new Chess(),
  liveBotThinking: false,
  livePendingMove: null as { from: string; to: string } | null,
  liveGameResult: null as LiveGameResult | null,
});

export const useAnalysisStore = create<AnalysisState>((set) => ({
  pgn: '',
  setPgn: (pgn) => set({ pgn }),

  analysisDepthMode: 'deep',
  setAnalysisDepthMode: (analysisDepthMode) => set({ analysisDepthMode }),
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
      coachMessages: [],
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
  activeTab: 'input',
  setActiveTab: (activeTab) => set({ activeTab }),
  gameMode: 'review',
  setGameMode: (gameMode) => set({ gameMode }),
  boardFlipped: false,
  toggleBoardFlipped: () => set((s) => ({ boardFlipped: !s.boardFlipped })),
  setBoardFlipped: (boardFlipped) => set({ boardFlipped }),

  // Live play
  playOpponent: 'coach',
  setPlayOpponent: (playOpponent) => set({ playOpponent }),
  playColorChoice: 'white',
  setPlayColorChoice: (playColorChoice) => set({ playColorChoice }),
  coachDifficulty: DEFAULT_COACH_DIFFICULTY,
  setCoachDifficulty: (coachDifficulty) => set({ coachDifficulty }),
  playerColor: 'w',
  ...createFreshLiveGame(),
  liveGameId: 0,
  setLiveGameStarted: (liveGameStarted) => set({ liveGameStarted }),
  setLiveCurrentFen: (liveCurrentFen) => set({ liveCurrentFen }),
  resetLiveGame: (opponent, colorChoice) => {
    clearSavedLiveGame();
    set((s) => {
      const nextOpponent = opponent ?? s.playOpponent;
      const nextChoice = colorChoice ?? s.playColorChoice;
      const nextColor = nextOpponent === 'coach' ? resolvePlayerColor(nextChoice) : 'w';
      return {
        ...createFreshLiveGame(),
        playOpponent: nextOpponent,
        playColorChoice: nextChoice,
        playerColor: nextColor,
        boardFlipped:
          nextOpponent === 'coach' && nextColor !== s.playerColor ? false : s.boardFlipped,
        liveGameId: s.liveGameId + 1,
      };
    });
  },

  restoreLiveGame: (rebuilt, detectedResult = null) =>
    set((s) => ({
      activeTab: 'play',
      gameMode: 'play',
      playOpponent: rebuilt.saved.playOpponent,
      playColorChoice: rebuilt.saved.playColorChoice,
      coachDifficulty: rebuilt.saved.difficulty,
      playerColor: rebuilt.saved.playerColor,
      liveGameStarted: true,
      liveChess: rebuilt.chess,
      liveMoves: rebuilt.moves,
      liveCurrentFen: rebuilt.currentFen,
      currentMoveIndex: rebuilt.moves.length - 1,
      liveBotThinking: false,
      livePendingMove: rebuilt.pendingMove,
      liveGameResult: rebuilt.saved.result ?? detectedResult ?? null,
      liveGameId: s.liveGameId + 1,
    })),

  reset: () => {
    clearSavedLiveGame();
    set((s) => ({
      ...createFreshLiveGame(),
      liveGameId: s.liveGameId + 1,
      pgn: '',
      isAnalyzing: false,
      analysisResult: null,
      analysisError: null,
      analysisProgress: null,
      selectedMistake: null,
      coachMessages: [],
      gameMode: 'review',
      boardFlipped: false,
    }));
  },
}));

export function getEffectiveBoardOrientation(state: {
  gameMode: 'review' | 'play';
  playOpponent: PlayOpponent;
  playerColor: PlayerColor;
  analysisResult: AnalysisResult | null;
  boardFlipped: boolean;
}): 'white' | 'black' {
  const baseOrientation: 'white' | 'black' =
    state.gameMode === 'play'
      ? state.playOpponent === 'coach' && state.playerColor === 'b'
        ? 'black'
        : 'white'
      : state.analysisResult?.gameType === 'coach' && state.analysisResult.playerColor === 'b'
      ? 'black'
      : 'white';

  if (!state.boardFlipped) return baseOrientation;
  return baseOrientation === 'white' ? 'black' : 'white';
}
