// ============================================================
// useLivePlay — moves, analysis and commentary for Play vs Coach
// ============================================================
'use client';

import { useCallback } from 'react';
import { Chess } from 'chess.js';
import { useAnalysisStore } from '@/store/analysis-store';
import { analyzeMove, uciToMove } from '@/lib/chess/analyze';
import { chooseBotMove } from '@/lib/chess/engine';
import { formatEval } from '@/lib/chess/mistake-detector';
import { readCoachStream } from '@/lib/sse';
import { getCoachDifficultyById, type CoachDifficultyId } from '@/lib/chess/coach-difficulty';
import type { ChessMove } from '@/types';

async function commentary(move: ChessMove, rating: number, onText: (text: string) => void) {
  const who = move.color === 'w' ? 'the player' : 'the computer opponent';
  const fine = move.mistakeType === 'best' || move.mistakeType === 'good';
  try {
    const response = await fetch('/api/coach', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: fine
          ? `In 1-2 short, simple sentences, explain the idea behind ${move.san}, played by ${who}.`
          : `In 1-2 short, simple sentences, explain why ${move.san}, played by ${who}, is ${move.mistakeType} and what it allows.`,
        playerRating: rating,
        currentFen: move.fenBefore,
        currentMoveContext: `The FEN is the position before ${move.san}. Classification: ${move.mistakeType}. Stockfish preferred ${move.bestMoveSan}. Evaluation after the move: ${formatEval(move.evalAfter)}.`,
      }),
    });
    return await readCoachStream(response, onText);
  } catch (err) {
    console.error('Commentary error:', err);
    const text = `${move.san}: ${move.mistakeType}.${fine ? '' : ` Stockfish preferred ${move.bestMoveSan}.`}`;
    onText(text);
    return text;
  }
}

export function useLivePlay(difficulty: CoachDifficultyId) {
  const { rating, skill, depth } = getCoachDifficultyById(difficulty);

  /** Plays a move for whichever side is to move, then analyses and comments on it. */
  const playMove = useCallback(
    async (uci: string) => {
      const state = useAnalysisStore.getState();
      const { liveGameId, liveCurrentFen: fenBefore } = state;
      const current = () => useAnalysisStore.getState().liveGameId === liveGameId;

      const chess = new Chess(fenBefore);
      const played = chess.move(uciToMove(uci));
      useAnalysisStore.setState({
        liveCurrentFen: chess.fen(),
        liveIsAnalyzingMove: true,
        liveCoachFeedback: '',
        livePendingMove: { from: played.from, to: played.to },
      });

      try {
        const move = await analyzeMove(fenBefore, uci);
        if (!current()) return;
        const moves = [...useAnalysisStore.getState().liveMoves, move];
        const index = moves.length - 1;
        useAnalysisStore.setState({
          liveMoves: moves,
          currentMoveIndex: index,
          livePendingMove: null,
        });

        const feedback = await commentary(move, rating, (text) => {
          if (current()) useAnalysisStore.setState({ liveCoachFeedback: text });
        });
        if (!current()) return;
        useAnalysisStore.setState((s) => ({
          liveMoves: s.liveMoves.map((m, i) =>
            i === index ? { ...m, aiExplanation: feedback } : m
          ),
        }));
      } catch (err) {
        console.error('Move analysis failed:', err);
        if (current()) {
          useAnalysisStore.setState({
            liveCurrentFen: fenBefore,
            liveCoachFeedback: 'The engine could not analyze that move. Please try it again.',
            livePendingMove: null,
          });
        }
      } finally {
        if (current()) useAnalysisStore.setState({ liveIsAnalyzingMove: false });
      }
    },
    [rating]
  );

  const playBotMove = useCallback(async () => {
    const { liveCurrentFen, liveGameId, liveIsAnalyzingMove } = useAnalysisStore.getState();
    const position = new Chess(liveCurrentFen);
    // The bot is Black; never let it move for the player
    if (liveIsAnalyzingMove || position.turn() !== 'b' || position.isGameOver()) return;
    useAnalysisStore.setState({ liveIsAnalyzingMove: true });

    try {
      const { bestMove } = await chooseBotMove(liveCurrentFen, skill, depth);
      if (useAnalysisStore.getState().liveGameId !== liveGameId) return;
      if (bestMove) await playMove(bestMove);
    } catch (err) {
      console.error('Bot move failed:', err);
      useAnalysisStore.setState({ liveIsAnalyzingMove: false });
    }
  }, [skill, depth, playMove]);

  /** The player's move, followed by the bot's reply. */
  const playTurn = useCallback(
    async (uci: string) => {
      await playMove(uci);
      await playBotMove();
    },
    [playMove, playBotMove]
  );

  return { playTurn, playBotMove };
}
