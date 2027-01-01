// ============================================================
// useGameAnalysis — PGN → Stockfish (browser) → AI explanations → save
// ============================================================
'use client';

import { useCallback } from 'react';
import { useAnalysisStore } from '@/store/analysis-store';
import { parsePgn, extractPgnMetadata, extractPgnRatings } from '@/lib/chess/pgn-parser';
import { buildMove } from '@/lib/chess/analyze';
import { evaluatePosition } from '@/lib/chess/engine';
import {
  extractMistakes,
  calculateAccuracy,
  estimateSideRating,
} from '@/lib/chess/mistake-detector';
import type {
  AnalysisDepthMode,
  AnalysisGameType,
  AnalysisResult,
  ChessMove,
  PlayerColor,
} from '@/types';

let latestRun = 0;

async function explain(
  mistakes: ReturnType<typeof extractMistakes>,
  playerRating?: number,
  gameType?: AnalysisGameType,
  playerColor?: PlayerColor
): Promise<{
  explanations: string[];
  aiNotice?: AnalysisResult['aiNotice'];
}> {
  if (mistakes.length === 0) return { explanations: [] };
  try {
    const response = await fetch('/api/analyze', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mistakes, playerRating, gameType, playerColor }),
    });
    if (response.status === 401) {
      return {
        explanations: [],
        aiNotice: {
          kind: 'auth_required',
          message:
            'Stockfish engine analysis is ready. Sign in to unlock AI Coach explanations for these moves.',
        },
      };
    }
    if (response.status === 429) {
      return {
        explanations: [],
        aiNotice: {
          kind: 'rate_limited',
          message:
            'Stockfish engine analysis is ready. AI explanation rate limit reached — please wait a moment before requesting more AI explanations.',
        },
      };
    }
    if (!response.ok) return { explanations: [] };
    return { explanations: (await response.json()).explanations ?? [] };
  } catch {
    return { explanations: [] }; // the engine analysis is still worth showing
  }
}

export function useGameAnalysis() {
  const analyzeGame = useCallback(
    async (
      pgn: string,
      playerRating?: number,
      gameType: AnalysisGameType = 'upload',
      playerColor: PlayerColor = 'w',
      depthMode?: AnalysisDepthMode
    ) => {
    const run = ++latestRun;
    const store = useAnalysisStore.getState();
    const resolvedDepthMode = depthMode ?? store.analysisDepthMode;
    // A newer run, or "New Game", makes this one obsolete
    const stale = () => run !== latestRun || !useAnalysisStore.getState().isAnalyzing;

    const parsed = parsePgn(pgn);
    if (!parsed.isValid) {
      store.setAnalysisError(parsed.error ?? 'Invalid PGN');
      return;
    }
    store.startAnalysis();

    try {
      const { positions } = parsed;
      const ratings = extractPgnRatings(pgn);
      const moves: ChessMove[] = [];
      let before = await evaluatePosition(positions[0].fenBefore, resolvedDepthMode);
      for (let i = 0; i < positions.length; i++) {
        const position = positions[i];
        const prevPos = i > 0 ? positions[i - 1] : undefined;
        const after = await evaluatePosition(position.fen, resolvedDepthMode);
        if (stale()) return;
        moves.push(
          buildMove(position.fenBefore, position.uci, before, after, {
            prevMistakeType: moves[i - 1]?.mistakeType,
            prevMoveWasCapture: prevPos?.isCapture,
            prevMoveTo: prevPos?.to,
            whiteElo: ratings.whiteElo,
            blackElo: ratings.blackElo,
          })
        );
        before = after;
        useAnalysisStore.setState({ analysisProgress: { done: i + 1, total: positions.length } });
      }

      const found = extractMistakes(moves);
      const { explanations, aiNotice } = await explain(
        found,
        playerRating,
        gameType,
        playerColor
      );
      if (stale()) return;

      const mySide = playerColor === 'b' ? 'Black' : 'White';
      const mistakes = found.map((m, i) => {
        const side = m.positionFen.split(' ')[1] === 'w' ? 'White' : 'Black';
        const actor =
          gameType === 'coach'
            ? side === mySide
              ? 'Your move'
              : `${side} (bot)`
            : side;
        return {
          ...m,
          aiExplanation:
            explanations[i] ||
            `${actor} ${m.moveSan} was ${m.mistakeType === 'inaccuracy' ? 'an inaccuracy' : `a ${m.mistakeType}`}.${
              m.bestMoveSan ? ` Stockfish preferred ${m.bestMoveSan}.` : ''
            }`,
        };
      });
      const count = (type: string) => mistakes.filter((m) => m.mistakeType === type).length;
      const whiteMoves = moves.filter((m) => m.color === 'w');
      const blackMoves = moves.filter((m) => m.color === 'b');
      const result: AnalysisResult = {
        moves,
        mistakes,
        blunderCount: count('blunder'),
        mistakeCount: count('mistake'),
        missCount: count('miss'),
        inaccuracyCount: count('inaccuracy'),
        averageAccuracy: calculateAccuracy(moves, ratings),
        whiteAccuracy:
          whiteMoves.length > 0 ? calculateAccuracy(whiteMoves, ratings) : undefined,
        blackAccuracy:
          blackMoves.length > 0 ? calculateAccuracy(blackMoves, ratings) : undefined,
        whiteElo: ratings.whiteElo,
        blackElo: ratings.blackElo,
        whiteEstimatedRating: estimateSideRating(moves, 'w', ratings),
        blackEstimatedRating: estimateSideRating(moves, 'b', ratings),
        gameType,
        playerColor: gameType === 'coach' ? playerColor : undefined,
        analysisDepthMode: resolvedDepthMode,
        aiNotice,
        pgn,
      };
      store.setAnalysisResult(result);

      // Save for signed-in users; signed-out users get a 401, which is fine
      const headers = extractPgnMetadata(pgn);
      fetch('/api/games', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          pgn,
          title: headers.White && headers.Black ? `${headers.White} vs ${headers.Black}` : undefined,
          analysis: result,
        }),
      }).catch((err) => console.error('Could not save game:', err));
    } catch (err) {
      if (!stale()) {
        store.setAnalysisError(err instanceof Error ? err.message : 'Analysis failed');
      }
    }
  }, []);

  return { analyzeGame };
}
