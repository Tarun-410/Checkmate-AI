'use client';

import { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import { Chess } from 'chess.js';
import { useAnalysisStore, type AnalysisTab } from '@/store/analysis-store';
import { useLivePlay, cancelPendingBotMove, detectGameResult } from '@/hooks/useLivePlay';
import { useGameAnalysis } from '@/hooks/useGameAnalysis';
import { getCoachDifficultyById } from '@/lib/chess/coach-difficulty';
import { loadSavedLiveGame } from '@/lib/chess/live-game-storage';

export const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

export function useAnalysisPageController() {
  const {
    isAnalyzing,
    analysisResult,
    currentMoveIndex,
    setCurrentMoveIndex,
    reset,
    gameMode,
    setGameMode,
    activeTab,
    setActiveTab,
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

  // Restore saved live game after reload (unless opening a saved game or analyze mode)
  useEffect(() => {
    if (restoredLiveRef.current) return;
    restoredLiveRef.current = true;
    const params = new URLSearchParams(window.location.search);
    if (params.has('game')) return;

    const modeParam = params.get('mode');
    if (modeParam === 'analyze') {
      setGameMode('review');
      setActiveTab('input');
      return;
    }

    const rebuilt = loadSavedLiveGame();
    if (rebuilt) {
      const detected = rebuilt.saved.result ?? detectGameResult(rebuilt.chess);
      restoreLiveGame(rebuilt, detected);

      const botSide = rebuilt.saved.playerColor === 'w' ? 'b' : 'w';
      if (
        rebuilt.saved.playOpponent === 'coach' &&
        !detected &&
        !rebuilt.chess.isGameOver() &&
        rebuilt.chess.turn() === botSide
      ) {
        playBotMove();
      }
      return;
    }

    if (modeParam === 'play') {
      setGameMode('play');
      setActiveTab('play');
    }
  }, [restoreLiveGame, playBotMove, setGameMode, setActiveTab]);

  const moves = useMemo(
    () => (gameMode === 'play' ? liveMoves : analysisResult?.moves ?? []),
    [gameMode, liveMoves, analysisResult]
  );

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

  const effectiveAutoPlaying =
    isAutoPlaying &&
    gameMode === 'review' &&
    Boolean(analysisResult) &&
    !isAnalyzing &&
    currentMoveIndex < (analysisResult?.moves.length ?? 0) - 1;

  // Autoplay interval in review mode
  useEffect(() => {
    if (!effectiveAutoPlaying || !analysisResult) return;
    const nextIndex = currentMoveIndex + 1;
    const timer = setTimeout(() => {
      setCurrentMoveIndex(nextIndex);
      if (nextIndex >= analysisResult.moves.length - 1) {
        setIsAutoPlaying(false);
      }
    }, 1500);
    return () => clearTimeout(timer);
  }, [effectiveAutoPlaying, analysisResult, currentMoveIndex, setCurrentMoveIndex]);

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

  const goTo = useCallback(
    (index: number) => {
      setIsAutoPlaying(false);
      setCurrentMoveIndex(index);
      if (gameMode === 'play') {
        setLiveCurrentFen(index < 0 ? START_FEN : liveMoves[index].fen);
      }
    },
    [gameMode, liveMoves, setCurrentMoveIndex, setLiveCurrentFen]
  );

  const goToPrev = useCallback(
    () => currentMoveIndex >= 0 && goTo(currentMoveIndex - 1),
    [currentMoveIndex, goTo]
  );

  const goToNext = useCallback(() => {
    setIsAutoPlaying(false);
    if (botCanMove) playBotMove();
    else if (currentMoveIndex < moves.length - 1) goTo(currentMoveIndex + 1);
  }, [botCanMove, playBotMove, currentMoveIndex, moves.length, goTo]);

  const goToStart = useCallback(() => goTo(-1), [goTo]);
  const goToEnd = useCallback(
    () => moves.length > 0 && goTo(moves.length - 1),
    [moves.length, goTo]
  );

  const toggleAutoPlay = useCallback(() => {
    if (gameMode !== 'review' || !analysisResult || isAnalyzing) return;
    if (effectiveAutoPlaying) {
      setIsAutoPlaying(false);
      return;
    }
    if (currentMoveIndex >= analysisResult.moves.length - 1) {
      setCurrentMoveIndex(-1);
    }
    setIsAutoPlaying(true);
  }, [gameMode, analysisResult, isAnalyzing, effectiveAutoPlaying, currentMoveIndex, setCurrentMoveIndex]);

  const startGame = useCallback(() => {
    cancelPendingBotMove();
    setIsAutoPlaying(false);
    resetLiveGame(playOpponent, playColorChoice);
    setLiveGameStarted(true);
    setGameMode('play');
    const nextState = useAnalysisStore.getState();
    if (nextState.playOpponent === 'coach' && nextState.playerColor === 'b') {
      playBotMove();
    }
  }, [playOpponent, playColorChoice, resetLiveGame, setLiveGameStarted, setGameMode, playBotMove]);

  const handleReturnToModes = useCallback(() => {
    cancelPendingBotMove();
    setIsAutoPlaying(false);
    resetLiveGame();
  }, [resetLiveGame]);

  const handleAnalyzeLiveGame = useCallback(async () => {
    if (liveMoves.length === 0) return;
    cancelPendingBotMove();
    const gamePgn = getGamePgn();
    setIsAutoPlaying(false);
    setPgn(gamePgn);
    setActiveTab('coach');
    await analyzeGame(
      gamePgn,
      playOpponent === 'coach' ? coachRating : undefined,
      playOpponent,
      playOpponent === 'coach' ? playerColor : 'w',
      analysisDepthMode
    );
  }, [
    liveMoves.length,
    getGamePgn,
    setPgn,
    setActiveTab,
    analyzeGame,
    playOpponent,
    coachRating,
    playerColor,
    analysisDepthMode,
  ]);

  const handleTabChange = useCallback(
    (tabId: AnalysisTab) => {
      setActiveTab(tabId);
      // Only Upload and Play switch modes; Moves, Mistakes and Coach follow the current one
      if (tabId === 'play' && gameMode !== 'play') {
        setIsAutoPlaying(false);
        setGameMode('play');
        setCurrentMoveIndex(liveMoves.length - 1);
        setLiveCurrentFen(liveMoves[liveMoves.length - 1]?.fen ?? START_FEN);
      } else if (tabId === 'input' && gameMode !== 'review') {
        setIsAutoPlaying(false);
        setGameMode('review');
        setCurrentMoveIndex(-1);
      }
    },
    [gameMode, liveMoves, setActiveTab, setGameMode, setCurrentMoveIndex, setLiveCurrentFen]
  );

  const handleNewGame = useCallback(() => {
    setIsAutoPlaying(false);
    if (gameMode === 'play') {
      startGame();
    } else {
      cancelPendingBotMove();
      reset();
    }
  }, [gameMode, startGame, reset]);

  const currentReviewMove =
    gameMode === 'review' && analysisResult && currentMoveIndex >= 0
      ? analysisResult.moves[currentMoveIndex]
      : null;

  return {
    isAnalyzing,
    analysisResult,
    currentMoveIndex,
    gameMode,
    activeTab,
    setActiveTab,
    boardFlipped,
    toggleBoardFlipped,
    playOpponent,
    setPlayOpponent,
    playColorChoice,
    setPlayColorChoice,
    coachDifficulty,
    setCoachDifficulty,
    playerColor,
    liveMoves,
    liveBotThinking,
    liveGameResult,
    liveGameStarted,
    analysisDepthMode,
    setAnalysisDepthMode,
    analysisProgress,
    analysisError,
    coachRating,
    moves,
    turnColor,
    isLiveGameOver,
    isBotTurn,
    botCanMove,
    navLocked,
    effectiveAutoPlaying,
    currentReviewMove,
    playTurn,
    playBotMove,
    resignGame,
    agreeDraw,
    goTo,
    goToPrev,
    goToNext,
    goToStart,
    goToEnd,
    toggleAutoPlay,
    startGame,
    handleReturnToModes,
    handleAnalyzeLiveGame,
    handleTabChange,
    handleNewGame,
  };
}
