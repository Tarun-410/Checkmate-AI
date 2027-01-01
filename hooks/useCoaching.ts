// ============================================================
// useCoaching Hook — AI coaching chat with streaming support
// ============================================================
'use client';

import { useCallback, useState } from 'react';
import { useAnalysisStore } from '@/store/analysis-store';
import { readCoachStream } from '@/lib/sse';
import type { CoachingMessage } from '@/types';

const message = (role: CoachingMessage['role'], content: string): CoachingMessage => ({
  id: crypto.randomUUID(),
  role,
  content,
  timestamp: new Date(),
});

function setContent(id: string, content: string) {
  useAnalysisStore.setState((state) => ({
    coachMessages: state.coachMessages.map((m) => (m.id === id ? { ...m, content } : m)),
  }));
}

export function useCoaching() {
  const coachMessages = useAnalysisStore((s) => s.coachMessages);
  const [isStreaming, setIsStreaming] = useState(false);

  const sendMessage = useCallback(
    async (userText: string, playerRating?: number) => {
      if (!userText.trim() || isStreaming) return;

      const state = useAnalysisStore.getState();
      if (state.gameMode === 'play') return;

      const history = state.coachMessages.slice(-8);
      const result = state.analysisResult;
      const move = result?.moves?.[state.currentMoveIndex];
      const reply = message('assistant', '');
      state.addCoachMessage(message('user', userText));
      state.addCoachMessage(reply);
      setIsStreaming(true);

      try {
        const response = await fetch('/api/coach', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            message: userText,
            playerRating,
            currentFen: move?.fen,
            currentMoveContext: move
              ? `Player is looking at move ${move.moveNumber} (${move.color === 'w' ? 'White' : 'Black'}: ${move.san}), classified as ${move.mistakeType}.${move.bestMoveSan ? ` Stockfish preferred ${move.bestMoveSan}.` : ''}`
              : undefined,
            sessionHistory: history,
            gameContext: result
              ? {
                  blunderCount: result.blunderCount,
                  mistakeCount: result.mistakeCount,
                  missCount: result.missCount ?? 0,
                  inaccuracyCount: result.inaccuracyCount,
                  averageAccuracy: result.averageAccuracy,
                  gameType: result.gameType,
                  playerColor: result.playerColor,
                }
              : undefined,
          }),
        });
        await readCoachStream(response, (text) => setContent(reply.id, text));
      } catch (err) {
        setContent(
          reply.id,
          err instanceof Error ? err.message : "I couldn't reach the AI coach. Please try again."
        );
      } finally {
        setIsStreaming(false);
      }
    },
    [isStreaming]
  );

  return { sendMessage, isStreaming, coachMessages };
}
