'use client';

import { useState, useMemo, ComponentType, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ChessBoardComponent } from '@/components/analysis/ChessBoard';
import { EvaluationBar } from '@/components/analysis/EvaluationBar';
import { MoveList } from '@/components/analysis/MoveList';
import { MistakeList } from '@/components/analysis/MistakeCard';
import { GameReviewPanel } from '@/components/analysis/GameReviewPanel';
import { PGNInput } from '@/components/analysis/PGNInput';
import { CoachingChat } from '@/components/coaching/CoachingChat';
import { useAnalysisStore } from '@/store/analysis-store';
import { Chess } from 'chess.js';
import {
  useLivePlay,
  cancelPendingBotMove,
  detectGameResult,
  formatDisplayResult,
} from '@/hooks/useLivePlay';
import { useGameAnalysis } from '@/hooks/useGameAnalysis';
import { formatEval } from '@/lib/chess/mistake-detector';
import {
  COACH_DIFFICULTIES,
  getCoachDifficultyById,
} from '@/lib/chess/coach-difficulty';
import { ANALYSIS_DEPTHS } from '@/lib/chess/engine';
import { loadSavedLiveGame } from '@/lib/chess/live-game-storage';
import {
  MoveRatingBadge,
  RATING_META,
  formatMoveRatingText,
} from '@/components/analysis/MoveRatingBadge';
import {
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  SkipBack,
  SkipForward,
  Brain,
  ListOrdered,
  AlertTriangle,
  Upload,
  Loader2,
  Play,
  Pause,
  Swords,
  Users,
  Flag,
  Handshake,
  Sparkles,
  ArrowUpDown,
} from 'lucide-react';

type ActiveTab = 'input' | 'moves' | 'mistakes' | 'coach' | 'play';

const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

export default function AnalysisPage() {
  const {
    isAnalyzing,
    analysisResult,
    currentMoveIndex,
    setCurrentMoveIndex,
    reset,
    gameMode,
    setGameMode,
    boardFlipped,
    toggleBoardFlipped,
    playOpponent,
    setPlayOpponent,
    playColorChoice,
    setPlayColorChoice,
    coachDifficulty,
    setCoachDifficulty,
    playerColor,
    liveCurrentFen,
    setLiveCurrentFen,
    liveMoves,
    liveBotThinking,
    liveGameResult,
    resetLiveGame,
    restoreLiveGame,
    liveGameStarted,
    setLiveGameStarted,
    analysisDepthMode,
    setAnalysisDepthMode,
    analysisProgress,
    analysisError,
    setPgn,
  } = useAnalysisStore();

  const [activeTab, setActiveTab] = useState<ActiveTab>('input');
  const [isAutoPlaying, setIsAutoPlaying] = useState(false);
  const restoredLiveRef = useRef(false);

  const coachRating = getCoachDifficultyById(coachDifficulty).rating;
  const { playTurn, playBotMove, resignGame, agreeDraw, getGamePgn } =
    useLivePlay(coachDifficulty);
  const { analyzeGame } = useGameAnalysis();

  // Opened from the dashboard: load that saved game into the PGN box
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get('game');
    if (!id) return;
    fetch(`/api/games?id=${encodeURIComponent(id)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => data?.game && setPgn(data.game.pgn))
      .catch(() => undefined);
  }, [setPgn]);

  // Restore saved live game after reload (unless opening a saved game from Dashboard)
  useEffect(() => {
    if (restoredLiveRef.current) return;
    restoredLiveRef.current = true;
    if (new URLSearchParams(window.location.search).has('game')) return;

    const rebuilt = loadSavedLiveGame();
    if (!rebuilt) return;

    const detected = rebuilt.saved.result ?? detectGameResult(rebuilt.chess);
    restoreLiveGame(rebuilt, detected);
    setActiveTab('play');

    const botSide = rebuilt.saved.playerColor === 'w' ? 'b' : 'w';
    if (
      rebuilt.saved.playOpponent === 'coach' &&
      !detected &&
      !rebuilt.chess.isGameOver() &&
      rebuilt.chess.turn() === botSide
    ) {
      playBotMove();
    }
  }, [restoreLiveGame, playBotMove]);

  // Dynamic moves helper based on gameMode
  const moves = useMemo(() => {
    return gameMode === 'play' ? liveMoves : analysisResult?.moves ?? [];
  }, [gameMode, liveMoves, analysisResult]);

  // Cancel any pending bot delay timer on unmount
  useEffect(() => () => cancelPendingBotMove(), []);

  // Keyboard shortcut: F flips the board (ignored while typing)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key.toLowerCase() !== 'f') return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      e.preventDefault();
      toggleBoardFlipped();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [toggleBoardFlipped]);

  // Derive active game turn & natural game-over status
  const { turnColor, isLiveGameOver } = useMemo(() => {
    if (gameMode !== 'play') return { turnColor: 'w' as const, isLiveGameOver: false };
    if (liveGameResult) return { turnColor: 'w' as const, isLiveGameOver: true };
    try {
      const chess = new Chess(liveCurrentFen);
      return {
        turnColor: chess.turn(),
        isLiveGameOver: chess.isGameOver(),
      };
    } catch {
      return { turnColor: 'w' as const, isLiveGameOver: false };
    }
  }, [gameMode, liveCurrentFen, liveGameResult]);

  const botColor = playerColor === 'w' ? 'b' : 'w';
  const isBotTurn = playOpponent === 'coach' && turnColor === botColor;
  const botCanMove =
    gameMode === 'play' &&
    playOpponent === 'coach' &&
    !liveGameResult &&
    !liveBotThinking &&
    currentMoveIndex === liveMoves.length - 1 &&
    isBotTurn &&
    !isLiveGameOver;
  const navLocked = gameMode === 'play' && liveBotThinking;

  // Autoplay interval in review mode
  useEffect(() => {
    if (!isAutoPlaying || gameMode !== 'review' || !analysisResult || isAnalyzing) {
      return;
    }
    if (currentMoveIndex >= analysisResult.moves.length - 1) {
      setIsAutoPlaying(false);
      return;
    }
    const timer = setTimeout(() => {
      setCurrentMoveIndex(currentMoveIndex + 1);
    }, 1500);
    return () => clearTimeout(timer);
  }, [isAutoPlaying, gameMode, analysisResult, isAnalyzing, currentMoveIndex, setCurrentMoveIndex]);

  // Stop autoplay if leaving review mode or clearing analysis
  useEffect(() => {
    if (gameMode !== 'review' || !analysisResult || isAnalyzing) {
      setIsAutoPlaying(false);
    }
  }, [gameMode, analysisResult, isAnalyzing]);

  // Feed pre-computed mistake/miss explanations into Coach chat on step/autoplay without extra AI calls
  useEffect(() => {
    if (gameMode !== 'review' || !analysisResult || currentMoveIndex < 0) return;
    const move = analysisResult.moves[currentMoveIndex];
    if (!move) return;

    const mistake = analysisResult.mistakes.find((m) => m.ply === currentMoveIndex);
    if (!mistake && move.mistakeType !== 'miss') return;

    const msgId = `review-mistake-${currentMoveIndex}`;
    const state = useAnalysisStore.getState();
    if (state.coachMessages.some((m) => m.id === msgId)) return;

    const side = move.color === 'w' ? 'White' : 'Black';
    const mySide = analysisResult.playerColor === 'b' ? 'Black' : 'White';
    const moveLabel = `Move ${move.moveNumber}${side === 'Black' ? '...' : '.'} \`${move.san}\``;
    const actor =
      analysisResult.gameType === 'coach'
        ? side === mySide
          ? 'Your move'
          : 'Bot move'
        : side;

    if (mistake) {
      const bestLine =
        mistake.bestMoveSan && !mistake.aiExplanation.includes(mistake.bestMoveSan)
          ? `\n\nStockfish preferred \`${mistake.bestMoveSan}\`.`
          : '';
      state.addCoachMessage({
        id: msgId,
        role: 'assistant',
        content: `**${moveLabel}** (${actor} · **${mistake.mistakeType}**)\n\n${mistake.aiExplanation}${bestLine}`,
        timestamp: new Date(),
      });
      return;
    }

    const missText = `${move.san} missed an opportunity after the opponent's error.${
      move.bestMoveSan ? ` Stockfish preferred \`${move.bestMoveSan}\`.` : ''
    }`;
    state.addCoachMessage({
      id: msgId,
      role: 'assistant',
      content: `**${moveLabel}** (${actor} · **miss**)\n\n${missText}`,
      timestamp: new Date(),
    });
  }, [gameMode, analysisResult, currentMoveIndex]);

  // Navigate board moves. Index -1 is the starting position.
  const goTo = (index: number) => {
    setIsAutoPlaying(false);
    setCurrentMoveIndex(index);
    if (gameMode === 'play') {
      setLiveCurrentFen(index < 0 ? START_FEN : liveMoves[index].fen);
    }
  };
  const goToPrev = () => currentMoveIndex >= 0 && goTo(currentMoveIndex - 1);
  const goToNext = () => {
    setIsAutoPlaying(false);
    if (botCanMove) playBotMove();
    else if (currentMoveIndex < moves.length - 1) goTo(currentMoveIndex + 1);
  };
  const goToStart = () => goTo(-1);
  const goToEnd = () => moves.length > 0 && goTo(moves.length - 1);

  const toggleAutoPlay = () => {
    if (gameMode !== 'review' || !analysisResult || isAnalyzing) return;
    if (isAutoPlaying) {
      setIsAutoPlaying(false);
      return;
    }
    if (currentMoveIndex >= analysisResult.moves.length - 1) {
      setCurrentMoveIndex(-1);
    }
    setIsAutoPlaying(true);
  };

  const startGame = () => {
    cancelPendingBotMove();
    setIsAutoPlaying(false);
    resetLiveGame(playOpponent, playColorChoice);
    setLiveGameStarted(true);
    setGameMode('play');
    const nextState = useAnalysisStore.getState();
    if (nextState.playOpponent === 'coach' && nextState.playerColor === 'b') {
      playBotMove();
    }
  };

  const handleReturnToModes = () => {
    cancelPendingBotMove();
    setIsAutoPlaying(false);
    resetLiveGame();
  };

  const handleAnalyzeLiveGame = async () => {
    if (liveMoves.length === 0) return;
    cancelPendingBotMove();
    const pgn = getGamePgn();
    setIsAutoPlaying(false);
    setPgn(pgn);
    setActiveTab('coach');
    await analyzeGame(
      pgn,
      playOpponent === 'coach' ? coachRating : undefined,
      playOpponent,
      playOpponent === 'coach' ? playerColor : 'w',
      analysisDepthMode
    );
  };

  const goToLatestLive = () => {
    setCurrentMoveIndex(liveMoves.length - 1);
    setLiveCurrentFen(liveMoves[liveMoves.length - 1]?.fen ?? START_FEN);
  };

  const handleTabChange = (tabId: ActiveTab) => {
    setActiveTab(tabId);
    // Only Upload and Play switch modes; Moves, Mistakes and Coach follow the current one
    if (tabId === 'play' && gameMode !== 'play') {
      setIsAutoPlaying(false);
      setGameMode('play');
      goToLatestLive();
    } else if (tabId === 'input' && gameMode !== 'review') {
      setIsAutoPlaying(false);
      setGameMode('review');
      setCurrentMoveIndex(-1);
    }
  };

  const currentReviewMove =
    gameMode === 'review' && analysisResult && currentMoveIndex >= 0
      ? analysisResult.moves[currentMoveIndex]
      : null;

  const tabs: {
    id: ActiveTab;
    label: string;
    icon: ComponentType<{ className?: string }>;
    count?: number;
  }[] = [
    { id: 'input', label: 'Upload', icon: Upload },
    { id: 'play', label: 'Play', icon: Swords },
    {
      id: 'moves',
      label: 'Moves',
      icon: ListOrdered,
      count: gameMode === 'play' ? liveMoves.length : analysisResult?.moves.length,
    },
    {
      id: 'mistakes',
      label: 'Mistakes',
      icon: AlertTriangle,
      count:
        gameMode !== 'play' && analysisResult
          ? analysisResult.mistakes.length
          : undefined,
    },
    { id: 'coach', label: 'Coach', icon: Brain },
  ];

  return (
    <div className="min-h-screen bg-[#080810] pt-16">
      <div className="max-w-[1400px] mx-auto px-4 py-4">
        {/* Page header */}
        <div className="flex items-center justify-between mb-4">
          <div>
            <h1 className="text-xl sm:text-2xl font-black tracking-tight text-[#f1f5f9]">
              Game Analysis
            </h1>
            <p className="text-xs sm:text-sm text-[#475569] mt-0.5">
              {gameMode === 'play'
                ? `${liveMoves.length} moves played`
                : analysisResult
                ? `${analysisResult.moves.length} moves · ${analysisResult.averageAccuracy}% accuracy`
                : 'Upload a PGN or start a live game'}
            </p>
          </div>
          {((analysisResult && gameMode !== 'play') ||
            (gameMode === 'play' && (liveMoves.length > 0 || liveBotThinking))) && (
            <button
              onClick={() => {
                setIsAutoPlaying(false);
                if (gameMode === 'play') {
                  startGame();
                } else {
                  cancelPendingBotMove();
                  reset();
                }
              }}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs text-[#94a3b8] border border-[rgba(148,163,184,0.1)] rounded-lg hover:bg-[rgba(148,163,184,0.06)] transition-all"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              New Game
            </button>
          )}
        </div>

        {/* Main layout: sticky board + controls on desktop, sidebar + Game Review on right */}
        <div className="grid grid-cols-1 lg:grid-cols-[1fr_420px] xl:grid-cols-[1fr_480px] gap-6 items-start">
          {/* ================================================
              Left: Chessboard + Controls (sticky on desktop)
              ================================================ */}
          <div className="flex flex-col gap-3 lg:col-start-1 lg:row-start-1 lg:row-span-2 lg:sticky lg:top-20 self-start">
            {/* Board with eval bar (hidden during live play) */}
            <div className="flex gap-3 items-stretch justify-center lg:justify-start">
              {analysisResult && gameMode !== 'play' && (
                <div className="flex-shrink-0 pt-[52px] pb-[52px] flex">
                  <EvaluationBar />
                </div>
              )}
              <div className="flex-1 min-w-0 flex justify-center lg:justify-start">
                <ChessBoardComponent
                  onLiveMove={playTurn}
                  showSuggestions={gameMode !== 'play'}
                />
              </div>
            </div>

            {/* Board navigation & orientation controls */}
            <div className="flex items-center justify-center gap-2 flex-wrap">
              {((analysisResult && gameMode !== 'play') ||
                (gameMode === 'play' && liveGameStarted)) && (
                <>
                  <button
                    type="button"
                    onClick={goToStart}
                    className="p-2.5 rounded-lg bg-[rgba(15,15,26,0.8)] border border-[rgba(148,163,184,0.08)] text-[#94a3b8] hover:text-white hover:border-[rgba(148,163,184,0.2)] transition-all disabled:opacity-40"
                    disabled={navLocked || currentMoveIndex < 0}
                    title="Go to start"
                  >
                    <SkipBack className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={goToPrev}
                    className="p-2.5 rounded-lg bg-[rgba(15,15,26,0.8)] border border-[rgba(148,163,184,0.08)] text-[#94a3b8] hover:text-white hover:border-[rgba(148,163,184,0.2)] transition-all disabled:opacity-40"
                    disabled={navLocked || currentMoveIndex < 0}
                    title="Previous move"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>

                  {/* Position indicator */}
                  <div className="px-4 py-2 rounded-lg bg-[rgba(15,15,26,0.8)] border border-[rgba(148,163,184,0.08)] text-xs font-mono text-[#94a3b8] min-w-[88px] text-center">
                    {currentMoveIndex < 0
                      ? 'Start'
                      : gameMode === 'play'
                      ? `${liveMoves[currentMoveIndex]?.moveNumber}${
                          liveMoves[currentMoveIndex]?.color === 'b' ? '...' : '.'
                        }${liveMoves[currentMoveIndex]?.san ?? ''}`
                      : `${analysisResult?.moves[currentMoveIndex]?.moveNumber}${
                          analysisResult?.moves[currentMoveIndex]?.color === 'b' ? '...' : '.'
                        }${analysisResult?.moves[currentMoveIndex]?.san ?? ''}`}
                  </div>

                  <button
                    type="button"
                    onClick={goToNext}
                    className="p-2.5 rounded-lg bg-[rgba(15,15,26,0.8)] border border-[rgba(148,163,184,0.08)] text-[#94a3b8] hover:text-white hover:border-[rgba(148,163,184,0.2)] transition-all disabled:opacity-40"
                    disabled={navLocked || (!botCanMove && currentMoveIndex >= moves.length - 1)}
                    title="Next move"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={goToEnd}
                    className="p-2.5 rounded-lg bg-[rgba(15,15,26,0.8)] border border-[rgba(148,163,184,0.08)] text-[#94a3b8] hover:text-white hover:border-[rgba(148,163,184,0.2)] transition-all disabled:opacity-40"
                    disabled={navLocked || currentMoveIndex >= moves.length - 1}
                    title="Go to end"
                  >
                    <SkipForward className="w-4 h-4" />
                  </button>

                  {gameMode === 'review' && analysisResult && !isAnalyzing && (
                    <button
                      type="button"
                      onClick={toggleAutoPlay}
                      className={`flex items-center gap-1.5 px-3 py-2.5 rounded-lg border text-xs font-semibold transition-all ${
                        isAutoPlaying
                          ? 'bg-[rgba(124,58,237,0.2)] border-[rgba(124,58,237,0.45)] text-[#c084fc]'
                          : 'bg-[rgba(15,15,26,0.8)] border-[rgba(148,163,184,0.08)] text-[#94a3b8] hover:text-white hover:border-[rgba(148,163,184,0.2)]'
                      }`}
                      title={isAutoPlaying ? 'Pause autoplay' : 'Autoplay moves'}
                    >
                      {isAutoPlaying ? (
                        <>
                          <Pause className="w-3.5 h-3.5" />
                          Pause
                        </>
                      ) : (
                        <>
                          <Play className="w-3.5 h-3.5" />
                          Autoplay
                        </>
                      )}
                    </button>
                  )}
                </>
              )}

              <button
                type="button"
                onClick={toggleBoardFlipped}
                aria-pressed={boardFlipped}
                title="Flip board (F)"
                className={`flex items-center gap-1.5 px-3 py-2.5 rounded-lg border text-xs font-semibold transition-all ${
                  boardFlipped
                    ? 'bg-[rgba(6,182,212,0.16)] border-[rgba(6,182,212,0.4)] text-[#22d3ee]'
                    : 'bg-[rgba(15,15,26,0.8)] border-[rgba(148,163,184,0.08)] text-[#94a3b8] hover:text-white hover:border-[rgba(148,163,184,0.2)]'
                }`}
              >
                <ArrowUpDown className="w-3.5 h-3.5" />
                Flip board
              </button>
            </div>

            {/* Move rating bar in review mode */}
            {gameMode === 'review' && analysisResult && !isAnalyzing && (
              <div className="flex items-center justify-between gap-3 px-4 py-2.5 rounded-xl bg-[rgba(15,15,26,0.7)] border border-[rgba(148,163,184,0.08)] max-w-[480px] mx-auto w-full">
                {currentReviewMove ? (
                  <>
                    <div className="flex items-center gap-2 flex-wrap min-w-0">
                      <MoveRatingBadge rating={currentReviewMove.mistakeType} size="inline" />
                      <span
                        className="text-xs font-semibold"
                        style={{ color: RATING_META[currentReviewMove.mistakeType].color }}
                      >
                        {formatMoveRatingText(currentReviewMove)}
                      </span>
                      <span className="text-[11px] text-[#64748b]">
                        ({currentReviewMove.color === 'w' ? 'White' : 'Black'})
                      </span>
                    </div>
                    <div className="flex items-center gap-2 text-xs font-mono text-[#94a3b8] flex-shrink-0">
                      <span>{formatEval(currentReviewMove.evalAfter)}</span>
                    </div>
                  </>
                ) : (
                  <span className="text-xs text-[#64748b]">
                    Starting position — step forward or press Autoplay to review moves.
                  </span>
                )}
              </div>
            )}

            {/* Analyzing state (post-game or PGN upload) */}
            {isAnalyzing && (
              <div className="flex items-center justify-center gap-3 p-4 rounded-xl bg-[rgba(124,58,237,0.08)] border border-[rgba(124,58,237,0.2)] analyzing-pulse">
                <Loader2 className="w-5 h-5 text-[#7c3aed] animate-spin" />
                <div>
                  <p className="text-sm font-semibold text-[#a855f7]">
                    Analyzing your game...
                  </p>
                  <p className="text-xs text-[#475569]">
                    {!analysisProgress
                      ? 'Starting Stockfish...'
                      : analysisProgress.done < analysisProgress.total
                      ? `Stockfish: move ${analysisProgress.done} of ${analysisProgress.total}`
                      : 'Writing explanations...'}
                  </p>
                </div>
              </div>
            )}
          </div>

          {/* Game Review summary panel when analysis is done */}
          {analysisResult && !isAnalyzing && gameMode !== 'play' && (
            <div className="lg:col-start-2 lg:row-start-2">
              <GameReviewPanel
                onSelectMove={goTo}
                onStartReview={() => {
                  goTo(0);
                  if (activeTab === 'input') setActiveTab('coach');
                }}
              />
            </div>
          )}

          {/* ================================================
              Right: Tabbed sidebar panel
              ================================================ */}
          <div className="lg:col-start-2 lg:row-start-1 flex flex-col rounded-2xl border border-[rgba(148,163,184,0.08)] bg-[rgba(10,10,20,0.8)] backdrop-blur-xl overflow-hidden min-h-[540px] lg:min-h-0 lg:h-[calc(100vh-8.5rem)]">
            {/* Tab navigation */}
            <div className="flex border-b border-[rgba(148,163,184,0.08)] bg-[rgba(8,8,16,0.6)] px-2 pt-2 gap-1 overflow-x-auto whitespace-nowrap scrollbar-none">
              {tabs.map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => handleTabChange(tab.id)}
                  className={`flex items-center gap-1.5 px-3 py-2 rounded-t-lg text-xs font-semibold transition-all relative ${
                    activeTab === tab.id
                      ? 'bg-[rgba(15,15,26,0.9)] text-[#f1f5f9] border border-b-0 border-[rgba(148,163,184,0.1)]'
                      : 'text-[#475569] hover:text-[#94a3b8]'
                  }`}
                >
                  <tab.icon className="w-3.5 h-3.5" />
                  {tab.label}
                  {tab.count !== undefined && tab.count > 0 && (
                    <span
                      className={`text-[10px] px-1.5 py-0.5 rounded-full font-bold ${
                        tab.id === 'mistakes' && tab.count > 0
                          ? 'bg-[rgba(239,68,68,0.2)] text-[#ef4444]'
                          : 'bg-[rgba(124,58,237,0.2)] text-[#a855f7]'
                      }`}
                    >
                      {tab.count}
                    </span>
                  )}
                </button>
              ))}
            </div>

            {/* Tab content */}
            <div className="flex-1 overflow-hidden flex flex-col min-h-0">
              <AnimatePresence mode="wait">
                <motion.div
                  key={activeTab}
                  initial={{ opacity: 0, x: 10 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -10 }}
                  transition={{ duration: 0.2 }}
                  className={`flex-1 min-h-0 ${
                    activeTab === 'coach' || activeTab === 'play'
                      ? 'flex flex-col'
                      : 'overflow-y-auto'
                  }`}
                >
                  {activeTab === 'input' && (
                    <div className="p-5">
                      <PGNInput />
                      {analysisError && (
                        <p role="alert" className="mt-3 text-xs text-[#ef4444]">
                          {analysisError}
                        </p>
                      )}
                    </div>
                  )}

                  {activeTab === 'play' && (
                    <div className="p-5 flex-1 flex flex-col min-h-0 h-full">
                      {!liveGameStarted ? (
                        /* Game mode start screen */
                        <div className="flex-1 flex flex-col justify-center py-4 text-center">
                          <div className="w-14 h-14 rounded-2xl bg-gradient-to-tr from-[rgba(124,58,237,0.15)] to-[rgba(6,182,212,0.15)] border border-[rgba(124,58,237,0.2)] flex items-center justify-center mx-auto mb-4">
                            <Swords className="w-7 h-7 text-[#06b6d4]" />
                          </div>
                          <h3 className="text-base font-bold text-[#f1f5f9] mb-1.5">
                            Play Chess
                          </h3>
                          <p className="text-xs text-[#94a3b8] leading-relaxed max-w-[300px] mx-auto mb-5">
                            Choose how you want to play. Once your game finishes, run a full Stockfish and AI Coach review.
                          </p>

                          {/* Mode choices */}
                          <div className="grid grid-cols-1 gap-2.5 max-w-[340px] mx-auto w-full mb-5 text-left">
                            <button
                              type="button"
                              onClick={() => setPlayOpponent('friend')}
                              className={`p-3.5 rounded-xl border transition-all flex items-start gap-3 ${
                                playOpponent === 'friend'
                                  ? 'bg-[rgba(124,58,237,0.12)] border-[rgba(124,58,237,0.45)]'
                                  : 'bg-[rgba(15,15,26,0.4)] border-[rgba(148,163,184,0.08)] hover:border-[rgba(148,163,184,0.2)]'
                              }`}
                            >
                              <Users className="w-5 h-5 text-[#a855f7] mt-0.5 flex-shrink-0" />
                              <div>
                                <div className="text-xs font-bold text-[#f1f5f9]">
                                  Play with a friend
                                </div>
                                <div className="text-[11px] text-[#94a3b8] mt-0.5">
                                  Two players on one device. White and Black take turns.
                                </div>
                              </div>
                            </button>

                            <button
                              type="button"
                              onClick={() => setPlayOpponent('coach')}
                              className={`p-3.5 rounded-xl border transition-all flex items-start gap-3 ${
                                playOpponent === 'coach'
                                  ? 'bg-[rgba(6,182,212,0.12)] border-[rgba(6,182,212,0.45)]'
                                  : 'bg-[rgba(15,15,26,0.4)] border-[rgba(148,163,184,0.08)] hover:border-[rgba(148,163,184,0.2)]'
                              }`}
                            >
                              <Swords className="w-5 h-5 text-[#06b6d4] mt-0.5 flex-shrink-0" />
                              <div>
                                <div className="text-xs font-bold text-[#f1f5f9]">
                                  Play vs Coach
                                </div>
                                <div className="text-[11px] text-[#94a3b8] mt-0.5">
                                  Play against the Stockfish bot as White or Black.
                                </div>
                              </div>
                            </button>
                          </div>

                          {/* Color & Difficulty selectors for vs Coach only */}
                          {playOpponent === 'coach' && (
                            <div className="bg-[rgba(15,15,26,0.4)] border border-[rgba(148,163,184,0.06)] rounded-xl p-4 max-w-[340px] mx-auto w-full mb-5 space-y-3.5 text-left">
                              <div className="space-y-1.5">
                                <span className="text-xs font-semibold text-[#94a3b8] block">
                                  Play as
                                </span>
                                <div className="grid grid-cols-3 gap-1.5">
                                  {(
                                    [
                                      { id: 'white', label: 'White' },
                                      { id: 'black', label: 'Black' },
                                      { id: 'random', label: 'Random' },
                                    ] as const
                                  ).map((option) => (
                                    <button
                                      key={option.id}
                                      type="button"
                                      onClick={() => setPlayColorChoice(option.id)}
                                      className={`py-2 px-2.5 rounded-lg border text-xs font-semibold transition-all ${
                                        playColorChoice === option.id
                                          ? 'bg-[rgba(6,182,212,0.16)] border-[rgba(6,182,212,0.5)] text-[#f1f5f9]'
                                          : 'bg-[rgba(8,8,16,0.8)] border-[rgba(148,163,184,0.12)] text-[#94a3b8] hover:border-[rgba(148,163,184,0.25)]'
                                      }`}
                                    >
                                      {option.label}
                                    </button>
                                  ))}
                                </div>
                              </div>

                              <div className="space-y-1.5">
                                <label className="text-xs font-semibold text-[#94a3b8] block">
                                  Coach Difficulty
                                </label>
                                <select
                                  value={coachDifficulty}
                                  onChange={(e) =>
                                    setCoachDifficulty(e.target.value as typeof coachDifficulty)
                                  }
                                  className="w-full px-3 py-2 rounded-lg bg-[rgba(8,8,16,0.8)] border border-[rgba(148,163,184,0.12)] text-xs font-medium text-[#f1f5f9] focus:outline-none focus:border-[rgba(124,58,237,0.45)] focus:ring-1 focus:ring-[rgba(124,58,237,0.2)]"
                                >
                                  {COACH_DIFFICULTIES.map((difficulty) => (
                                    <option key={difficulty.id} value={difficulty.id}>
                                      {difficulty.label} ({difficulty.rating} rating)
                                    </option>
                                  ))}
                                </select>
                              </div>
                            </div>
                          )}

                          <button
                            onClick={startGame}
                            className="flex items-center justify-center gap-2 py-3 px-6 bg-gradient-to-r from-[#7c3aed] to-[#6d28d9] text-white font-semibold rounded-xl shadow-[0_4px_16px_rgba(124,58,237,0.3)] hover:shadow-[0_6px_24px_rgba(124,58,237,0.4)] hover:-translate-y-0.5 transition-all text-sm max-w-[240px] mx-auto w-full"
                          >
                            <Play className="w-4 h-4 fill-white" />
                            Start Game
                          </button>
                        </div>
                      ) : (
                        /* Active or finished play panel */
                        <div className="flex-1 flex flex-col min-h-0 space-y-4">
                          {/* Turn / Result Indicator */}
                          <div className="flex items-center justify-between p-3 rounded-xl bg-[rgba(8,8,16,0.6)] border border-[rgba(148,163,184,0.06)]">
                            <div className="flex items-center gap-2">
                              {liveGameResult ? (
                                <span className="text-xs font-bold text-[#f1f5f9]">
                                  {formatDisplayResult(liveGameResult.pgnResult)} · {liveGameResult.label}
                                </span>
                              ) : playOpponent === 'coach' && liveBotThinking ? (
                                <>
                                  <Loader2 className="w-4 h-4 text-[#06b6d4] animate-spin" />
                                  <span className="text-xs text-[#06b6d4] font-semibold">
                                    Coach is thinking...
                                  </span>
                                </>
                              ) : playOpponent === 'coach' && isBotTurn && !isLiveGameOver ? (
                                <div className="flex items-center gap-2 flex-wrap">
                                  <span className="text-xs text-[#06b6d4] font-semibold">
                                    Coach&apos;s turn:
                                  </span>
                                  <button
                                    onClick={playBotMove}
                                    className="flex items-center gap-1.5 py-1 px-2.5 bg-gradient-to-r from-[#06b6d4] to-[#0891b2] hover:from-[#0891b2] hover:to-[#06b6d4] text-white font-bold rounded shadow transition-all text-[10px]"
                                  >
                                    <Play className="w-2.5 h-2.5 fill-white" />
                                    Retry bot move
                                  </button>
                                </div>
                              ) : (
                                <>
                                  <div
                                    className={`w-2.5 h-2.5 rounded-full border ${
                                      turnColor === 'b'
                                        ? 'bg-[#1e293b] border-[#94a3b8]'
                                        : 'bg-[#f1f5f9] border-[#f1f5f9]'
                                    }`}
                                  />
                                  <span className="text-xs text-[#f1f5f9] font-semibold">
                                    {playOpponent === 'friend'
                                      ? turnColor === 'b'
                                        ? "Black's turn"
                                        : "White's turn"
                                      : playerColor === 'b'
                                      ? 'Your turn (Black)'
                                      : 'Your turn (White)'}
                                  </span>
                                </>
                              )}
                            </div>
                            <span className="text-[10px] font-mono text-[#475569] uppercase font-bold tracking-wider">
                              {playOpponent === 'friend' ? '2P Local' : 'vs Coach'}
                            </span>
                          </div>

                          {/* Plain Move List (no commentary, labels, or evaluations) */}
                          <div className="flex-1 overflow-y-auto rounded-xl border border-[rgba(148,163,184,0.08)] bg-[rgba(8,8,16,0.5)] p-4 flex flex-col min-h-0">
                            <div className="flex items-center justify-between mb-3 border-b border-[rgba(148,163,184,0.04)] pb-2">
                              <div className="flex items-center gap-2">
                                <ListOrdered className="w-4 h-4 text-[#a855f7]" />
                                <span className="text-xs font-bold text-[#f1f5f9]">Moves</span>
                              </div>
                              <span className="text-[10px] font-mono text-[#475569]">
                                {liveMoves.length} {liveMoves.length === 1 ? 'ply' : 'plies'}
                              </span>
                            </div>

                            {liveMoves.length === 0 ? (
                              <div className="flex-1 flex items-center justify-center text-center text-xs text-[#64748b] px-4">
                                {playOpponent === 'coach' && playerColor === 'b'
                                  ? "Coach is making White's first move..."
                                  : 'Make the first move as White by clicking or dragging a piece.'}
                              </div>
                            ) : (
                              <MoveList />
                            )}
                          </div>

                          {/* Game Result + Analyze Game OR In-Game Controls */}
                          {liveGameResult ? (
                            <div className="space-y-2.5 pt-2 border-t border-[rgba(148,163,184,0.06)]">
                              <div className="p-3 rounded-xl bg-[rgba(124,58,237,0.1)] border border-[rgba(124,58,237,0.25)] flex items-center justify-between gap-2">
                                <div>
                                  <div className="text-xs font-bold text-[#f1f5f9]">
                                    {liveGameResult.label}
                                  </div>
                                  <div className="text-[11px] text-[#94a3b8]">
                                    Result: {formatDisplayResult(liveGameResult.pgnResult)}
                                  </div>
                                </div>
                                <span className="text-xs font-mono font-bold px-2 py-1 rounded bg-[rgba(8,8,16,0.6)] text-[#c084fc]">
                                  {formatDisplayResult(liveGameResult.pgnResult)}
                                </span>
                              </div>

                              {liveMoves.length > 0 && (
                                <div className="grid grid-cols-2 gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => setAnalysisDepthMode('fast')}
                                    aria-pressed={analysisDepthMode === 'fast'}
                                    className={`py-1.5 px-2.5 rounded-lg border text-[11px] font-semibold transition-all ${
                                      analysisDepthMode === 'fast'
                                        ? 'bg-[rgba(6,182,212,0.16)] border-[rgba(6,182,212,0.45)] text-[#22d3ee]'
                                        : 'bg-[rgba(8,8,16,0.7)] border-[rgba(148,163,184,0.12)] text-[#94a3b8]'
                                    }`}
                                  >
                                    Fast (Depth {ANALYSIS_DEPTHS.fast})
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setAnalysisDepthMode('deep')}
                                    aria-pressed={analysisDepthMode === 'deep'}
                                    className={`py-1.5 px-2.5 rounded-lg border text-[11px] font-semibold transition-all ${
                                      analysisDepthMode === 'deep'
                                        ? 'bg-[rgba(124,58,237,0.18)] border-[rgba(124,58,237,0.45)] text-[#c084fc]'
                                        : 'bg-[rgba(8,8,16,0.7)] border-[rgba(148,163,184,0.12)] text-[#94a3b8]'
                                    }`}
                                  >
                                    Deep (Depth {ANALYSIS_DEPTHS.deep})
                                  </button>
                                </div>
                              )}

                              <div className="flex items-center gap-2">
                                {liveMoves.length > 0 && (
                                  <button
                                    onClick={handleAnalyzeLiveGame}
                                    disabled={isAnalyzing}
                                    className="flex-1 flex items-center justify-center gap-2 py-2.5 px-4 bg-gradient-to-r from-[#7c3aed] to-[#6d28d9] text-white font-semibold rounded-xl shadow-[0_4px_16px_rgba(124,58,237,0.3)] hover:shadow-[0_6px_24px_rgba(124,58,237,0.4)] transition-all text-xs disabled:opacity-50"
                                  >
                                    <Sparkles className="w-3.5 h-3.5" />
                                    Analyze game
                                  </button>
                                )}
                                <button
                                  onClick={startGame}
                                  className="px-3.5 py-2.5 text-xs text-[#94a3b8] border border-[rgba(148,163,184,0.15)] rounded-xl hover:bg-[rgba(148,163,184,0.06)] transition-all font-semibold"
                                >
                                  Play Again
                                </button>
                                <button
                                  onClick={handleReturnToModes}
                                  className="px-3 py-2.5 text-xs text-[#64748b] border border-[rgba(148,163,184,0.1)] rounded-xl hover:bg-[rgba(148,163,184,0.06)] transition-all font-semibold"
                                >
                                  Modes
                                </button>
                              </div>
                            </div>
                          ) : (
                            <div className="flex items-center justify-between gap-2 pt-2 border-t border-[rgba(148,163,184,0.04)] flex-wrap">
                              <div className="flex items-center gap-2">
                                <button
                                  onClick={resignGame}
                                  disabled={liveMoves.length === 0}
                                  className="flex items-center gap-1.5 px-3 py-1.5 text-xs text-[#ef4444] border border-[rgba(239,68,68,0.2)] rounded-lg hover:bg-[rgba(239,68,68,0.08)] transition-all font-semibold disabled:opacity-40 disabled:cursor-not-allowed"
                                >
                                  <Flag className="w-3.5 h-3.5" />
                                  Resign
                                </button>

                                {playOpponent === 'friend' && (
                                  <button
                                    onClick={agreeDraw}
                                    disabled={liveMoves.length === 0}
                                    className="flex items-center gap-1.5 px-3 py-1.5 text-xs text-[#94a3b8] border border-[rgba(148,163,184,0.18)] rounded-lg hover:bg-[rgba(148,163,184,0.08)] transition-all font-semibold disabled:opacity-40 disabled:cursor-not-allowed"
                                  >
                                    <Handshake className="w-3.5 h-3.5" />
                                    Agree draw
                                  </button>
                                )}
                              </div>

                              <div className="flex items-center gap-2">
                                <button
                                  onClick={startGame}
                                  className="px-3 py-1.5 text-xs text-[#94a3b8] border border-[rgba(148,163,184,0.15)] rounded-lg hover:bg-[rgba(148,163,184,0.06)] transition-all font-semibold"
                                >
                                  Restart
                                </button>
                                <button
                                  onClick={handleReturnToModes}
                                  className="px-3 py-1.5 text-xs text-[#64748b] border border-[rgba(148,163,184,0.1)] rounded-lg hover:bg-[rgba(148,163,184,0.06)] transition-all font-semibold"
                                >
                                  Modes
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  {activeTab === 'moves' && (
                    <div className="p-5">
                      {gameMode === 'play' ? (
                        liveMoves.length > 0 ? (
                          <MoveList />
                        ) : (
                          <div className="text-center py-12 text-[#475569] text-sm">
                            <ListOrdered className="w-8 h-8 mx-auto mb-2 opacity-30" />
                            Start playing to see moves
                          </div>
                        )
                      ) : analysisResult ? (
                        <MoveList />
                      ) : (
                        <div className="text-center py-12 text-[#475569] text-sm">
                          <ListOrdered className="w-8 h-8 mx-auto mb-2 opacity-30" />
                          Analyze a game to see moves
                        </div>
                      )}
                    </div>
                  )}

                  {activeTab === 'mistakes' && (
                    <div className="p-5">
                      {isAnalyzing ? (
                        <div className="flex flex-col items-center justify-center py-12 gap-3">
                          <Loader2 className="w-8 h-8 text-[#7c3aed] animate-spin" />
                          <p className="text-sm text-[#94a3b8]">Generating AI explanations...</p>
                        </div>
                      ) : gameMode === 'play' ? (
                        <div className="text-center py-12 text-[#475569] text-sm">
                          <AlertTriangle className="w-8 h-8 mx-auto mb-2 opacity-30" />
                          Mistakes are hidden during play. Finish the game and click Analyze game to review.
                        </div>
                      ) : analysisResult ? (
                        <MistakeList />
                      ) : (
                        <div className="text-center py-12 text-[#475569] text-sm">
                          <AlertTriangle className="w-8 h-8 mx-auto mb-2 opacity-30" />
                          Analyze a game to see mistakes
                        </div>
                      )}
                    </div>
                  )}

                  {activeTab === 'coach' && (
                    <div className="flex-1 flex flex-col min-h-0 h-full">
                      {gameMode === 'play' ? (
                        <div className="flex-1 flex flex-col items-center justify-center text-center p-6 text-[#475569] text-sm">
                          <Brain className="w-8 h-8 mb-2 opacity-30" />
                          Coach chat is disabled during play. Finish the game and click Analyze game to review.
                        </div>
                      ) : (
                        <CoachingChat playerRating={coachRating} />
                      )}
                    </div>
                  )}
                </motion.div>
              </AnimatePresence>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
