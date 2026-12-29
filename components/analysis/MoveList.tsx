'use client';

import { useRef, useEffect, forwardRef } from 'react';
import { useAnalysisStore } from '@/store/analysis-store';
import type { MistakeType } from '@/types';
import {
  MoveRatingBadge,
  RATING_META,
  formatMoveRatingText,
} from '@/components/analysis/MoveRatingBadge';

export function MoveList() {
  const {
    analysisResult,
    currentMoveIndex,
    setCurrentMoveIndex,
    setSelectedMistake,
    gameMode,
    liveMoves,
  } = useAnalysisStore();
  const activeRef = useRef<HTMLDivElement>(null);
  const listContainerRef = useRef<HTMLDivElement>(null);

  // Scroll only the move list's own container (never scroll the page)
  useEffect(() => {
    const container = listContainerRef.current;
    const active = activeRef.current;
    if (!container || !active) return;
    const containerRect = container.getBoundingClientRect();
    const activeRect = active.getBoundingClientRect();
    if (activeRect.top < containerRect.top) {
      container.scrollTop -= containerRect.top - activeRect.top;
    } else if (activeRect.bottom > containerRect.bottom) {
      container.scrollTop += activeRect.bottom - containerRect.bottom;
    }
  }, [currentMoveIndex]);

  const isPlayMode = gameMode === 'play';
  const moves = isPlayMode ? liveMoves : analysisResult?.moves ?? [];
  const activeReviewMove =
    !isPlayMode && analysisResult && currentMoveIndex >= 0
      ? analysisResult.moves[currentMoveIndex]
      : null;

  if (moves.length === 0) {
    return (
      <div className="flex items-center justify-center h-32 text-sm text-[#475569]">
        No moves to display
      </div>
    );
  }

  // Group moves into pairs (white + black per row)
  const movePairs: Array<{ moveNum: number; white?: number; black?: number }> = [];
  for (let i = 0; i < moves.length; i++) {
    const move = moves[i];
    if (move.color === 'w') {
      movePairs.push({ moveNum: move.moveNumber, white: i });
    } else {
      const lastPair = movePairs[movePairs.length - 1];
      if (lastPair && lastPair.moveNum === move.moveNumber) {
        lastPair.black = i;
      } else {
        movePairs.push({ moveNum: move.moveNumber, black: i });
      }
    }
  }

  const handleMoveClick = (index: number) => {
    if (isPlayMode && useAnalysisStore.getState().liveBotThinking) return;
    setCurrentMoveIndex(index);
    if (isPlayMode) {
      const move = liveMoves[index];
      if (move) {
        useAnalysisStore.setState({ liveCurrentFen: move.fen });
      }
      return;
    }
    // If this move has a mistake, highlight it
    const mistake = analysisResult?.mistakes.find((m) => m.ply === index);
    if (mistake) {
      setSelectedMistake(mistake);
    } else {
      setSelectedMistake(null);
    }
  };

  return (
    <div className="space-y-2.5">
      {activeReviewMove && (
        <div
          className="flex items-center gap-2 px-3 py-2 rounded-lg border text-xs"
          style={{
            backgroundColor: RATING_META[activeReviewMove.mistakeType].pillBg,
            borderColor: RATING_META[activeReviewMove.mistakeType].pillBorder,
          }}
        >
          <MoveRatingBadge rating={activeReviewMove.mistakeType} size="inline" />
          <span className="text-[#f1f5f9] font-medium">
            {formatMoveRatingText(activeReviewMove)}
          </span>
        </div>
      )}

      <div ref={listContainerRef} className="overflow-y-auto max-h-[320px] pr-1">
        <div className="space-y-0.5">
          {movePairs.map(({ moveNum, white, black }) => (
            <div
              key={moveNum}
              className="flex items-center gap-1 rounded-lg px-1 py-0.5 hover:bg-[rgba(148,163,184,0.04)] transition-colors"
            >
              {/* Move number */}
              <span className="text-[12px] text-[#475569] w-7 flex-shrink-0 font-mono font-medium">
                {moveNum}.
              </span>

              {/* White move */}
              {white !== undefined ? (
                <MoveChip
                  index={white}
                  move={moves[white]}
                  isPlayMode={isPlayMode}
                  isActive={currentMoveIndex === white}
                  onClick={() => handleMoveClick(white)}
                  ref={currentMoveIndex === white ? activeRef : undefined}
                />
              ) : (
                <div className="w-20" />
              )}

              {/* Black move */}
              {black !== undefined ? (
                <MoveChip
                  index={black}
                  move={moves[black]}
                  isPlayMode={isPlayMode}
                  isActive={currentMoveIndex === black}
                  onClick={() => handleMoveClick(black)}
                  ref={currentMoveIndex === black ? activeRef : undefined}
                />
              ) : (
                <div className="w-20" />
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

interface MoveChipProps {
  index: number;
  move: {
    mistakeType?: MistakeType;
    bestMoveSan?: string;
    san: string;
    moveNumber: number;
    color: 'w' | 'b';
  };
  isPlayMode: boolean;
  isActive: boolean;
  onClick: () => void;
}

const MoveChip = forwardRef<HTMLDivElement, Omit<MoveChipProps, 'ref'>>(
  ({ move, isPlayMode, isActive, onClick }, ref) => {
    const type = !isPlayMode ? move.mistakeType : undefined;
    const meta = type ? RATING_META[type] : undefined;

    return (
      <div
        ref={ref}
        onClick={onClick}
        className={`move-item flex-1 max-w-[120px] cursor-pointer select-none relative gap-1.5 ${
          isActive ? 'active' : ''
        }`}
        style={meta ? { color: meta.color } : undefined}
        title={
          type
            ? formatMoveRatingText({
                san: move.san,
                mistakeType: type,
                bestMoveSan: move.bestMoveSan,
              })
            : move.san
        }
      >
        <span className="font-mono text-[13px]">{move.san}</span>
        {type && <MoveRatingBadge rating={type} size="inline" />}
      </div>
    );
  }
);
MoveChip.displayName = 'MoveChip';
