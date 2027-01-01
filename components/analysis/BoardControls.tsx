'use client';

import {
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Pause,
  Play,
  SkipBack,
  SkipForward,
} from 'lucide-react';
import { formatEval } from '@/lib/chess/mistake-detector';
import {
  MoveRatingBadge,
  RATING_META,
  formatMoveRatingText,
} from '@/components/analysis/MoveRatingBadge';
import type { AnalysisResult, ChessMove, LiveMove } from '@/types';

interface BoardControlsProps {
  gameMode: 'review' | 'play';
  analysisResult: AnalysisResult | null;
  isAnalyzing: boolean;
  analysisProgress: { done: number; total: number } | null;
  liveGameStarted: boolean;
  liveMoves: LiveMove[];
  movesLength: number;
  currentMoveIndex: number;
  navLocked: boolean;
  botCanMove: boolean;
  effectiveAutoPlaying: boolean;
  boardFlipped: boolean;
  currentReviewMove: ChessMove | null;
  goToStart: () => void;
  goToPrev: () => void;
  goToNext: () => void;
  goToEnd: () => void;
  toggleAutoPlay: () => void;
  toggleBoardFlipped: () => void;
}

export function BoardControls({
  gameMode,
  analysisResult,
  isAnalyzing,
  analysisProgress,
  liveGameStarted,
  liveMoves,
  movesLength,
  currentMoveIndex,
  navLocked,
  botCanMove,
  effectiveAutoPlaying,
  boardFlipped,
  currentReviewMove,
  goToStart,
  goToPrev,
  goToNext,
  goToEnd,
  toggleAutoPlay,
  toggleBoardFlipped,
}: BoardControlsProps) {
  const showNavControls =
    (analysisResult && gameMode !== 'play') || (gameMode === 'play' && liveGameStarted);

  const positionLabel =
    currentMoveIndex < 0
      ? 'Start'
      : gameMode === 'play'
      ? `${liveMoves[currentMoveIndex]?.moveNumber}${
          liveMoves[currentMoveIndex]?.color === 'b' ? '...' : '.'
        }${liveMoves[currentMoveIndex]?.san ?? ''}`
      : `${analysisResult?.moves[currentMoveIndex]?.moveNumber}${
          analysisResult?.moves[currentMoveIndex]?.color === 'b' ? '...' : '.'
        }${analysisResult?.moves[currentMoveIndex]?.san ?? ''}`;

  return (
    <>
      <div className="flex items-center justify-center gap-2 flex-wrap">
        {showNavControls && (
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

            <div className="px-4 py-2 rounded-lg bg-[rgba(15,15,26,0.8)] border border-[rgba(148,163,184,0.08)] text-xs font-mono text-[#94a3b8] min-w-[88px] text-center">
              {positionLabel}
            </div>

            <button
              type="button"
              onClick={goToNext}
              className="p-2.5 rounded-lg bg-[rgba(15,15,26,0.8)] border border-[rgba(148,163,184,0.08)] text-[#94a3b8] hover:text-white hover:border-[rgba(148,163,184,0.2)] transition-all disabled:opacity-40"
              disabled={navLocked || (!botCanMove && currentMoveIndex >= movesLength - 1)}
              title="Next move"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={goToEnd}
              className="p-2.5 rounded-lg bg-[rgba(15,15,26,0.8)] border border-[rgba(148,163,184,0.08)] text-[#94a3b8] hover:text-white hover:border-[rgba(148,163,184,0.2)] transition-all disabled:opacity-40"
              disabled={navLocked || currentMoveIndex >= movesLength - 1}
              title="Go to end"
            >
              <SkipForward className="w-4 h-4" />
            </button>

            {gameMode === 'review' && analysisResult && !isAnalyzing && (
              <button
                type="button"
                onClick={toggleAutoPlay}
                className={`flex items-center gap-1.5 px-3 py-2.5 rounded-lg border text-xs font-semibold transition-all ${
                  effectiveAutoPlaying
                    ? 'bg-[rgba(124,58,237,0.2)] border-[rgba(124,58,237,0.45)] text-[#c084fc]'
                    : 'bg-[rgba(15,15,26,0.8)] border-[rgba(148,163,184,0.08)] text-[#94a3b8] hover:text-white hover:border-[rgba(148,163,184,0.2)]'
                }`}
                title={effectiveAutoPlaying ? 'Pause autoplay' : 'Autoplay moves'}
              >
                {effectiveAutoPlaying ? (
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

      {isAnalyzing && (
        <div className="flex items-center justify-center gap-3 p-4 rounded-xl bg-[rgba(124,58,237,0.08)] border border-[rgba(124,58,237,0.2)] analyzing-pulse">
          <Loader2 className="w-5 h-5 text-[#7c3aed] animate-spin" />
          <div>
            <p className="text-sm font-semibold text-[#a855f7]">Analyzing your game...</p>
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
    </>
  );
}
