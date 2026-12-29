'use client';

import { useMemo } from 'react';
import { getEffectiveBoardOrientation, useAnalysisStore } from '@/store/analysis-store';
import { formatEval } from '@/lib/chess/mistake-detector';

// Convert centipawn evaluation to White's bar height percentage (0-100)
function evalToBarHeight(centipawns: number): number {
  const clamped = Math.max(-800, Math.min(800, centipawns));
  return Math.round(50 + (clamped / 800) * 50);
}

export function EvaluationBar() {
  const {
    analysisResult,
    currentMoveIndex,
    gameMode,
    playOpponent,
    playerColor,
    boardFlipped,
  } = useAnalysisStore();

  const boardOrientation = getEffectiveBoardOrientation({
    gameMode,
    playOpponent,
    playerColor,
    analysisResult,
    boardFlipped,
  });

  const { evalDisplay, barHeight, evalSign } = useMemo(() => {
    const moves = gameMode === 'play' ? undefined : analysisResult?.moves;
    const score = moves?.[currentMoveIndex]?.evalAfter ?? 0;
    return {
      evalDisplay: formatEval(score),
      barHeight: evalToBarHeight(score),
      evalSign: score > 10 ? 'white' : score < -10 ? 'black' : 'equal',
    };
  }, [analysisResult, currentMoveIndex, gameMode]);

  const isFlipped = boardOrientation === 'black';

  return (
    <div className="flex flex-col items-center gap-2 w-7" data-testid="eval-bar" data-orientation={boardOrientation}>
      {/* Evaluation value */}
      <span
        className={`text-[10px] font-bold font-mono rotate-180 writing-mode-vertical ${
          evalSign === 'white'
            ? 'text-[#f8fafc]'
            : evalSign === 'black'
            ? 'text-[#94a3b8]'
            : 'text-[#94a3b8]'
        }`}
        style={{ writingMode: 'vertical-rl', fontSize: '10px' }}
      >
        {evalDisplay}
      </span>

      {/* The bar itself — White fills from bottom normally, from top when flipped */}
      <div className="relative flex-1 w-5 rounded-lg overflow-hidden bg-[#0f0f1a] border border-[rgba(148,163,184,0.1)] min-h-[300px]">
        <div
          className={`absolute left-0 right-0 bg-[#e2e8f0] transition-all duration-500 ease-out ${
            isFlipped ? 'top-0' : 'bottom-0'
          }`}
          style={{ height: `${barHeight}%` }}
        />
        <div
          className={`absolute left-0 right-0 bg-[#1e293b] transition-all duration-500 ease-out ${
            isFlipped ? 'bottom-0' : 'top-0'
          }`}
          style={{ height: `${100 - barHeight}%` }}
        />
        <div className="absolute top-1/2 left-0 right-0 h-px bg-[rgba(148,163,184,0.3)] z-10" />
      </div>

      {/* Color indicators matching orientation */}
      <div className="flex flex-col items-center gap-1">
        <div
          className={`w-3 h-3 rounded-sm border border-[rgba(148,163,184,0.2)] ${
            isFlipped ? 'bg-[#e2e8f0]' : 'bg-[#1e293b]'
          }`}
          title={isFlipped ? 'White (top)' : 'Black (top)'}
        />
        <div
          className={`w-3 h-3 rounded-sm border border-[rgba(148,163,184,0.2)] ${
            isFlipped ? 'bg-[#1e293b]' : 'bg-[#e2e8f0]'
          }`}
          title={isFlipped ? 'Black (bottom)' : 'White (bottom)'}
        />
      </div>
    </div>
  );
}
