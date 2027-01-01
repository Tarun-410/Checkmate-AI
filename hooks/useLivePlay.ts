// ============================================================
// useLivePlay — instant moves, repetition/draw detection and bot reply
// ============================================================
'use client';

import { useCallback } from 'react';
import type { Chess } from 'chess.js';
import { useAnalysisStore } from '@/store/analysis-store';
import { uciToMove } from '@/lib/chess/analyze';
import { chooseBotMove } from '@/lib/chess/engine';
import { getCoachDifficultyById, type CoachDifficultyId } from '@/lib/chess/coach-difficulty';
import { saveLiveGameToStorage } from '@/lib/chess/live-game-storage';
import type { LiveGameResult, LiveMove } from '@/types';

export function formatDisplayResult(pgnResult: LiveGameResult['pgnResult']): string {
  return pgnResult === '1/2-1/2' ? '½-½' : pgnResult;
}

export function detectGameResult(chess: Chess): LiveGameResult | null {
  if (!chess.isGameOver()) return null;

  if (chess.isCheckmate()) {
    const winner = chess.turn() === 'w' ? 'black' : 'white';
    return {
      outcome: winner,
      reason: 'checkmate',
      pgnResult: winner === 'white' ? '1-0' : '0-1',
      label: `${winner === 'white' ? 'White' : 'Black'} wins by checkmate`,
    };
  }
  if (chess.isStalemate()) {
    return {
      outcome: 'draw',
      reason: 'stalemate',
      pgnResult: '1/2-1/2',
      label: 'Draw by stalemate',
    };
  }
  if (chess.isThreefoldRepetition()) {
    return {
      outcome: 'draw',
      reason: 'threefold repetition',
      pgnResult: '1/2-1/2',
      label: 'Draw by threefold repetition',
    };
  }
  if (chess.isInsufficientMaterial()) {
    return {
      outcome: 'draw',
      reason: 'insufficient material',
      pgnResult: '1/2-1/2',
      label: 'Draw by insufficient material',
    };
  }
  if (chess.isDrawByFiftyMoves()) {
    return {
      outcome: 'draw',
      reason: '50-move rule',
      pgnResult: '1/2-1/2',
      label: 'Draw by 50-move rule',
    };
  }
  return {
    outcome: 'draw',
    reason: 'draw',
    pgnResult: '1/2-1/2',
    label: 'Draw',
  };
}

let pendingBotWait: {
  timer: ReturnType<typeof setTimeout>;
  resolve: () => void;
  gameId: number;
} | null = null;

export function cancelPendingBotMove() {
  if (pendingBotWait) {
    clearTimeout(pendingBotWait.timer);
    pendingBotWait.resolve();
    pendingBotWait = null;
  }
}

function waitForBotDelay(ms: number, gameId: number): Promise<void> {
  cancelPendingBotMove();
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      if (pendingBotWait?.timer === timer) {
        pendingBotWait = null;
      }
      resolve();
    }, ms);
    pendingBotWait = { timer, resolve, gameId };
  });
}

function persistCurrentLiveGame() {
  const state = useAnalysisStore.getState();
  if (!state.liveGameStarted) return;
  saveLiveGameToStorage({
    pgn: state.liveChess.pgn(),
    playOpponent: state.playOpponent,
    playerColor: state.playerColor,
    playColorChoice: state.playColorChoice,
    difficulty: state.coachDifficulty,
    result: state.liveGameResult,
  });
}

export function useLivePlay(_difficulty?: CoachDifficultyId) {
  /** Applies a move instantly to the single game history without evaluation or AI calls. */
  const applyMove = useCallback((uci: string): boolean => {
    const state = useAnalysisStore.getState();
    if (!state.liveGameStarted || state.liveGameResult) return false;

    const chess = state.liveChess;
    try {
      const played = chess.move(uciToMove(uci));
      const move: LiveMove = {
        moveNumber: Number(played.before.split(' ')[5]),
        color: played.color,
        san: played.san,
        uci: played.lan,
        fenBefore: played.before,
        fen: played.after,
      };
      const result = detectGameResult(chess);
      if (result) {
        cancelPendingBotMove();
        chess.setHeader('Result', result.pgnResult);
      }

      const moves = [...state.liveMoves, move];
      useAnalysisStore.setState({
        liveMoves: moves,
        liveCurrentFen: played.after,
        currentMoveIndex: moves.length - 1,
        livePendingMove: null,
        liveGameResult: result,
      });
      persistCurrentLiveGame();
      return true;
    } catch {
      return false;
    }
  }, []);

  const playBotMove = useCallback(async () => {
    const state = useAnalysisStore.getState();
    const {
      liveChess,
      liveCurrentFen,
      liveGameId,
      liveBotThinking,
      liveGameResult,
      playOpponent,
      playerColor,
      coachDifficulty,
    } = state;
    const { skill, depth } = getCoachDifficultyById(coachDifficulty);
    const botColor = playerColor === 'w' ? 'b' : 'w';
    if (
      !state.liveGameStarted ||
      playOpponent !== 'coach' ||
      liveBotThinking ||
      liveGameResult ||
      liveChess.turn() !== botColor ||
      liveChess.isGameOver()
    ) {
      return;
    }

    // Random 1 to 2.5 seconds total delay including Stockfish search time
    const targetDelayMs = 1000 + Math.random() * 1500;
    const startedAt = Date.now();
    useAnalysisStore.setState({ liveBotThinking: true });
    try {
      const { bestMove } = await chooseBotMove(liveCurrentFen, skill, depth);
      if (useAnalysisStore.getState().liveGameId !== liveGameId) return;

      const remainingMs = Math.max(0, targetDelayMs - (Date.now() - startedAt));
      if (remainingMs > 0) {
        await waitForBotDelay(remainingMs, liveGameId);
      }
      if (useAnalysisStore.getState().liveGameId !== liveGameId) return;

      if (bestMove) applyMove(bestMove);
    } catch (err) {
      console.error('Bot move failed:', err);
    } finally {
      if (useAnalysisStore.getState().liveGameId === liveGameId) {
        useAnalysisStore.setState({ liveBotThinking: false });
      }
    }
  }, [applyMove]);

  /** Applies the player's move and triggers the bot reply only in Play vs Coach mode. */
  const playTurn = useCallback(
    async (uci: string) => {
      const state = useAnalysisStore.getState();
      if (state.liveBotThinking || state.liveGameResult) return;

      const applied = applyMove(uci);
      if (!applied) return;

      if (useAnalysisStore.getState().playOpponent === 'coach') {
        await playBotMove();
      }
    },
    [applyMove, playBotMove]
  );

  const resignGame = useCallback(() => {
    const state = useAnalysisStore.getState();
    if (!state.liveGameStarted || state.liveGameResult || state.liveMoves.length === 0) return;

    cancelPendingBotMove();
    const chess = state.liveChess;
    let result: LiveGameResult;
    if (state.playOpponent === 'coach') {
      const winner = state.playerColor === 'w' ? 'black' : 'white';
      result = {
        outcome: winner,
        reason: 'resignation',
        pgnResult: winner === 'white' ? '1-0' : '0-1',
        label: `${winner === 'white' ? 'White' : 'Black'} wins by resignation`,
      };
    } else {
      const loser = chess.turn() === 'w' ? 'White' : 'Black';
      const winner = chess.turn() === 'w' ? 'Black' : 'White';
      result = {
        outcome: chess.turn() === 'w' ? 'black' : 'white',
        reason: 'resignation',
        pgnResult: chess.turn() === 'w' ? '0-1' : '1-0',
        label: `${loser} resigned · ${winner} wins`,
      };
    }

    chess.setHeader('Result', result.pgnResult);
    useAnalysisStore.setState((s) => ({
      liveGameResult: result,
      liveBotThinking: false,
      liveGameId: s.liveGameId + 1,
    }));
    persistCurrentLiveGame();
  }, []);

  const agreeDraw = useCallback(() => {
    const state = useAnalysisStore.getState();
    if (
      !state.liveGameStarted ||
      state.playOpponent !== 'friend' ||
      state.liveGameResult ||
      state.liveMoves.length === 0
    ) {
      return;
    }

    cancelPendingBotMove();
    const result: LiveGameResult = {
      outcome: 'draw',
      reason: 'agreement',
      pgnResult: '1/2-1/2',
      label: 'Draw by agreement',
    };
    state.liveChess.setHeader('Result', result.pgnResult);
    useAnalysisStore.setState((s) => ({
      liveGameResult: result,
      liveBotThinking: false,
      liveGameId: s.liveGameId + 1,
    }));
    persistCurrentLiveGame();
  }, []);

  const getGamePgn = useCallback(() => {
    const state = useAnalysisStore.getState();
    const chess = state.liveChess;
    const { rating } = getCoachDifficultyById(state.coachDifficulty);
    if (state.playOpponent === 'friend') {
      chess.setHeader('White', 'White');
      chess.setHeader('Black', 'Black');
    } else if (state.playerColor === 'b') {
      chess.setHeader('White', `Coach Bot (${rating})`);
      chess.setHeader('Black', 'You');
    } else {
      chess.setHeader('White', 'You');
      chess.setHeader('Black', `Coach Bot (${rating})`);
    }
    chess.setHeader('Result', state.liveGameResult?.pgnResult ?? '*');
    return chess.pgn();
  }, []);

  return { playTurn, playBotMove, resignGame, agreeDraw, getGamePgn };
}
