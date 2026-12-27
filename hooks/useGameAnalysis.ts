// ============================================================
// useGameAnalysis — PGN → Stockfish (browser) → AI explanations → save
// ============================================================
'use client';

import { useCallback } from 'react';
import { useAnalysisStore } from '@/store/analysis-store';
import { parsePgn, extractPgnMetadata } from '@/lib/chess/pgn-parser';
import { buildMove } from '@/lib/chess/analyze';
import { evaluatePosition } from '@/lib/chess/engine';
import { extractMistakes, calculateAccuracy } from '@/lib/chess/mistake-detector';
import type { AnalysisResult, ChessMove } from '@/types';

let latestRun = 0;

async function explain(
  mistakes: ReturnType<typeof extractMistakes>,
  playerRating?: number
): Promise<string[]> {
  if (mistakes.length === 0) return [];
  try {
    const response = await fetch('/api/analyze', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mistakes, playerRating }),
    });
    if (!response.ok) return [];
    return (await response.json()).explanations ?? [];
  } catch {
    return []; // the engine analysis is still worth showing
  }
}

export function useGameAnalysis() {
  const analyzeGame = useCallback(async (pgn: string, playerRating?: number) => {
    const run = ++latestRun;
    const store = useAnalysisStore.getState();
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
      const moves: ChessMove[] = [];
      let before = await evaluatePosition(positions[0].fenBefore);
      for (let i = 0; i < positions.length; i++) {
        const position = positions[i];
        const after = await evaluatePosition(position.fen);
        if (stale()) return;
        moves.push(buildMove(position.fenBefore, position.uci, before, after));
        before = after;
        useAnalysisStore.setState({ analysisProgress: { done: i + 1, total: positions.length } });
      }

      const found = extractMistakes(moves);
      const explanations = await explain(found, playerRating);
      if (stale()) return;

      const mistakes = found.map((m, i) => ({
        ...m,
        aiExplanation:
          explanations[i] ||
          `${m.moveSan} was ${m.mistakeType === 'inaccuracy' ? 'an inaccuracy' : `a ${m.mistakeType}`}.${
            m.bestMoveSan ? ` Stockfish preferred ${m.bestMoveSan}.` : ''
          }`,
      }));
      const count = (type: string) => mistakes.filter((m) => m.mistakeType === type).length;
      const result: AnalysisResult = {
        moves,
        mistakes,
        blunderCount: count('blunder'),
        mistakeCount: count('mistake'),
        inaccuracyCount: count('inaccuracy'),
        averageAccuracy: calculateAccuracy(moves),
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
