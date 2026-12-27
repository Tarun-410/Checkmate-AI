'use client';

import { useMemo } from 'react';
import { useAnalysisStore } from '@/store/analysis-store';
import { formatEval } from '@/lib/chess/mistake-detector';

// Convert centipawn evaluation to bar height percentage (0-100)
// From Black's perspective (bar fills from bottom = white advantage)
function evalToBarHeight(centipawns: number): number {
  // Clamp at ±800 centipawns (8 pawns is decisive)
  const clamped = Math.max(-800, Math.min(800, centipawns));
  // Map -800..+800 to 0..100 (50 = equal)
  return Math.round(50 + (clamped / 800) * 50);
}

export function EvaluationBar() {
  const { analysisResult, currentMoveIndex, gameMode, liveMoves } = useAnalysisStore();

  const { evalDisplay, barHeight, evalSign } = useMemo(() => {
    const moves = gameMode === 'play' ? liveMoves : analysisResult?.moves;
    const score = moves?.[currentMoveIndex]?.evalAfter ?? 0;
    return {
      evalDisplay: formatEval(score),
      barHeight: evalToBarHeight(score),
      evalSign: score > 10 ? 'white' : score < -10 ? 'black' : 'equal',
    };
  }, [analysisResult, currentMoveIndex, gameMode, liveMoves]);

  return (
    <div className="flex flex-col items-center gap-2 w-7">
      {/* Evaluation value */}
      <span
        className={`text-[10px] font-bold font-mono rotate-180 writing-mode-vertical ${
          evalSign === 'black'
            ? 'text-[#f1f5f9]'
            : evalSign === 'white'
            ? 'text-[#1a1a2e]'
            : 'text-[#94a3b8]'
        }`}
        style={{ writingMode: 'vertical-rl', fontSize: '10px' }}
      >
        {evalDisplay}
      </span>

      {/* The bar itself */}
      <div className="relative flex-1 w-5 rounded-lg overflow-hidden bg-[#0f0f1a] border border-[rgba(148,163,184,0.1)] min-h-[300px]">
        {/* White portion (fills from bottom) */}
        <div
          className="absolute bottom-0 left-0 right-0 bg-[#e2e8f0] transition-all duration-500 ease-out"
          style={{ height: `${barHeight}%` }}
        />
        {/* Black portion (fills from top) */}
        <div
          className="absolute top-0 left-0 right-0 bg-[#1e293b] transition-all duration-500 ease-out"
          style={{ height: `${100 - barHeight}%` }}
        />
        {/* Center line */}
        <div className="absolute top-1/2 left-0 right-0 h-px bg-[rgba(148,163,184,0.3)] z-10" />
      </div>

      {/* Color indicators */}
      <div className="flex flex-col items-center gap-1">
        <div className="w-3 h-3 rounded-sm bg-[#1e293b] border border-[rgba(148,163,184,0.2)]" title="Black" />
        <div className="w-3 h-3 rounded-sm bg-[#e2e8f0] border border-[rgba(148,163,184,0.2)]" title="White" />
      </div>
    </div>
  );
}
