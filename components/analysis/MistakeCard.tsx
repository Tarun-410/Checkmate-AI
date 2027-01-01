'use client';

import Link from 'next/link';
import { motion, AnimatePresence } from 'framer-motion';
import { useAnalysisStore } from '@/store/analysis-store';
import type { GameMistake, MistakeType } from '@/types';
import { AlertTriangle, AlertCircle, Info, TrendingDown, ArrowRight, ChevronDown, ChevronUp } from 'lucide-react';
import { useState } from 'react';

const MISTAKE_CONFIG: Record<MistakeType, {
  label: string;
  symbol: string;
  icon: React.ComponentType<{ className?: string }> | null;
  color: string;
  bgColor: string;
  borderColor: string;
}> = {
  blunder: {
    label: 'Blunder',
    symbol: '??',
    icon: AlertCircle,
    color: '#ef4444',
    bgColor: 'rgba(239,68,68,0.08)',
    borderColor: 'rgba(239,68,68,0.2)',
  },
  mistake: {
    label: 'Mistake',
    symbol: '?',
    icon: AlertTriangle,
    color: '#f97316',
    bgColor: 'rgba(249,115,22,0.08)',
    borderColor: 'rgba(249,115,22,0.2)',
  },
  inaccuracy: {
    label: 'Inaccuracy',
    symbol: '?!',
    icon: Info,
    color: '#eab308',
    bgColor: 'rgba(234,179,8,0.08)',
    borderColor: 'rgba(234,179,8,0.2)',
  },
  good: { label: 'Good', symbol: '✓', icon: TrendingDown, color: '#a3e635', bgColor: '', borderColor: '' },
  excellent: { label: 'Excellent', symbol: '👍', icon: TrendingDown, color: '#2dd4bf', bgColor: '', borderColor: '' },
  tricky: { label: 'Tricky', symbol: '!?', icon: TrendingDown, color: '#c084fc', bgColor: '', borderColor: '' },
  book: { label: 'Book', symbol: '📖', icon: null, color: '#d6b48a', bgColor: '', borderColor: '' },
  great: { label: 'Great', symbol: '!', icon: TrendingDown, color: '#60a5fa', bgColor: '', borderColor: '' },
  brilliant: { label: 'Brilliant', symbol: '!!', icon: TrendingDown, color: '#22d3ee', bgColor: '', borderColor: '' },
  best: { label: 'Best', symbol: '★', icon: null, color: '#4ade80', bgColor: '', borderColor: '' },
  miss: {
    label: 'Miss',
    symbol: '×',
    icon: AlertTriangle,
    color: '#ff6b4a',
    bgColor: 'rgba(234,88,50,0.08)',
    borderColor: 'rgba(234,88,50,0.2)',
  },
};

interface MistakeCardProps {
  mistake: GameMistake;
  gameType?: 'upload' | 'friend' | 'coach';
  playerColor?: 'w' | 'b';
  isSelected?: boolean;
  onClick?: () => void;
}

export function MistakeCard({
  mistake,
  gameType,
  playerColor = 'w',
  isSelected,
  onClick,
}: MistakeCardProps) {
  const [expanded, setExpanded] = useState(false);
  const config = MISTAKE_CONFIG[mistake.mistakeType];
  if (!config || !config.bgColor) return null;

  const evalSwingPawns = Math.abs(mistake.evalSwing / 100).toFixed(1);
  const side = mistake.positionFen.split(' ')[1] === 'w' ? 'White' : 'Black';
  const mySide = playerColor === 'b' ? 'Black' : 'White';
  const sideLabel =
    gameType === 'coach'
      ? side === mySide
        ? `You (${side})`
        : `Bot (${side})`
      : side;

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      onClick={onClick}
      className={`rounded-xl border p-4 cursor-pointer transition-all duration-200 ${
        isSelected ? 'ring-1 ring-[rgba(124,58,237,0.4)]' : ''
      }`}
      style={{
        backgroundColor: config.bgColor,
        borderColor: isSelected ? 'rgba(124,58,237,0.4)' : config.borderColor,
      }}
    >
      {/* Header row */}
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3 flex-1 min-w-0">
          {/* Icon */}
          <div
            className="w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0"
            style={{ backgroundColor: `${config.color}20` }}
          >
            <span className="text-xs font-black" style={{ color: config.color }}>
              {config.symbol}
            </span>
          </div>

          {/* Move info */}
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-sm font-bold text-[#f1f5f9]">
                Move {mistake.moveNumber}{side === 'Black' ? '...' : '.'}
              </span>
              <code className="text-sm font-mono font-semibold" style={{ color: config.color }}>
                {mistake.moveSan}
              </code>
              <span
                className="text-[10px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wide"
                style={{
                  color: config.color,
                  backgroundColor: config.bgColor,
                  border: `1px solid ${config.borderColor}`,
                }}
              >
                {sideLabel} · {config.label}
              </span>
            </div>
            {/* Eval swing */}
            <div className="flex items-center gap-2 mt-0.5 text-xs text-[#64748b]">
              <span title="Evaluation from White's side">{formatEval(mistake.evalBefore)}</span>
              <ArrowRight className="w-3 h-3" />
              <span title="Evaluation from White's side" style={{ color: config.color }}>
                {formatEval(mistake.evalAfter)}
              </span>
              <span className="ml-1 font-semibold" style={{ color: config.color }}>
                ({side} lost {evalSwingPawns})
              </span>
              {mistake.bestMoveSan && (
                <>
                  <span className="mx-1">·</span>
                  <span>Best: <code className="text-[#22c55e] font-mono">{mistake.bestMoveSan}</code></span>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Expand toggle */}
        <button
          onClick={(e) => { e.stopPropagation(); setExpanded(!expanded); }}
          className="text-[#475569] hover:text-[#94a3b8] transition-colors flex-shrink-0"
        >
          {expanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </button>
      </div>

      {/* AI Explanation — collapsible */}
      <AnimatePresence>
        {expanded && mistake.aiExplanation && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.2 }}
            className="overflow-hidden"
          >
            <div className="mt-3 pt-3 border-t" style={{ borderColor: config.borderColor }}>
              <p className="text-sm text-[#94a3b8] leading-relaxed">{mistake.aiExplanation}</p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Collapsed AI explanation preview */}
      {!expanded && mistake.aiExplanation && (
        <p className="mt-2 text-xs text-[#475569] leading-relaxed line-clamp-2">
          {mistake.aiExplanation}
        </p>
      )}
    </motion.div>
  );
}

import { formatEval } from '@/lib/chess/mistake-detector';
import { useMemo } from 'react';

// ============================================================
// MistakeList — shows all mistakes (review mode only)
// ============================================================
export function MistakeList() {
  const {
    analysisResult,
    selectedMistake,
    setSelectedMistake,
    setCurrentMoveIndex,
    gameMode,
  } = useAnalysisStore();

  const mistakes = useMemo<GameMistake[]>(() => {
    if (gameMode === 'play') return [];
    return analysisResult?.mistakes ?? [];
  }, [gameMode, analysisResult]);

  const blunderCount = useMemo(
    () => mistakes.filter((m) => m.mistakeType === 'blunder').length,
    [mistakes]
  );

  const mistakeCount = useMemo(
    () => mistakes.filter((m) => m.mistakeType === 'mistake').length,
    [mistakes]
  );

  const missCount = useMemo(
    () => mistakes.filter((m) => m.mistakeType === 'miss').length,
    [mistakes]
  );

  const inaccuracyCount = useMemo(
    () => mistakes.filter((m) => m.mistakeType === 'inaccuracy').length,
    [mistakes]
  );

  const isFriendGame = analysisResult?.gameType === 'friend';
  const averageAccuracy =
    analysisResult?.gameType === 'coach'
      ? (analysisResult.playerColor === 'b'
          ? analysisResult.blackAccuracy
          : analysisResult.whiteAccuracy) ??
        analysisResult.averageAccuracy
      : analysisResult?.averageAccuracy ?? 0;

  if (gameMode === 'play' || !analysisResult) return null;

  if (mistakes.length === 0) {
    return (
      <div className="text-center py-8">
        <div className="w-12 h-12 rounded-full bg-[rgba(34,197,94,0.1)] border border-[rgba(34,197,94,0.2)] flex items-center justify-center mx-auto mb-3">
          <span className="text-[#22c55e] text-xl">✓</span>
        </div>
        <p className="text-[#22c55e] font-semibold">Excellent game!</p>
        <p className="text-sm text-[#475569] mt-1">No significant mistakes detected.</p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {analysisResult.aiNotice && (
        <div
          role="status"
          data-testid="ai-auth-notice"
          className="px-3.5 py-2.5 rounded-xl border border-[rgba(6,182,212,0.28)] bg-[rgba(6,182,212,0.08)] flex items-center justify-between gap-3 text-xs text-[#cbd5e1]"
        >
          <span>{analysisResult.aiNotice.message}</span>
          {analysisResult.aiNotice.kind === 'auth_required' && (
            <Link
              href="/login"
              className="px-2.5 py-1 rounded-lg bg-[#7c3aed] hover:bg-[#6d28d9] text-white font-semibold whitespace-nowrap transition-colors"
            >
              Sign in
            </Link>
          )}
        </div>
      )}

      {/* Summary row */}
      <div className="grid grid-cols-5 gap-1.5 p-3 rounded-xl bg-[rgba(8,8,16,0.6)] border border-[rgba(148,163,184,0.08)]">
        <div className="text-center">
          <div className="text-base font-black text-[#ef4444]">{blunderCount}</div>
          <div className="text-[9px] text-[#475569] uppercase tracking-wide font-medium">Blunders</div>
        </div>
        <div className="text-center">
          <div className="text-base font-black text-[#ff6b4a]">{missCount}</div>
          <div className="text-[9px] text-[#475569] uppercase tracking-wide font-medium">Misses</div>
        </div>
        <div className="text-center">
          <div className="text-base font-black text-[#f97316]">{mistakeCount}</div>
          <div className="text-[9px] text-[#475569] uppercase tracking-wide font-medium">Mistakes</div>
        </div>
        <div className="text-center">
          <div className="text-base font-black text-[#eab308]">{inaccuracyCount}</div>
          <div className="text-[9px] text-[#475569] uppercase tracking-wide font-medium">Inacc.</div>
        </div>
        {isFriendGame ? (
          <div className="text-center">
            <div className="text-[11px] font-black text-[#a855f7] leading-tight mt-0.5">
              W {analysisResult.whiteAccuracy ?? 0}% · B {analysisResult.blackAccuracy ?? 0}%
            </div>
            <div className="text-[9px] text-[#475569] uppercase tracking-wide font-medium mt-0.5">Accuracy</div>
          </div>
        ) : (
          <div className="text-center">
            <div className="text-base font-black text-[#a855f7]">{averageAccuracy}%</div>
            <div className="text-[9px] text-[#475569] uppercase tracking-wide font-medium">Accuracy</div>
          </div>
        )}
      </div>

      {/* Mistake cards */}
      <div className="space-y-2 max-h-[400px] overflow-y-auto pr-1">
        {mistakes.map((mistake) => (
          <MistakeCard
            key={mistake.ply}
            mistake={mistake}
            gameType={analysisResult.gameType}
            playerColor={analysisResult.playerColor}
            isSelected={selectedMistake?.ply === mistake.ply}
            onClick={() => {
              setSelectedMistake(mistake);
              setCurrentMoveIndex(mistake.ply);
            }}
          />
        ))}
      </div>
    </div>
  );
}
