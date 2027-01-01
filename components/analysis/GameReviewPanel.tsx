'use client';

import Link from 'next/link';
import { useMemo, useState, type MouseEvent } from 'react';
import { Brain, ChevronDown, ChevronUp, Play } from 'lucide-react';
import { useAnalysisStore } from '@/store/analysis-store';
import { extractPgnMetadata, extractPgnRatings } from '@/lib/chess/pgn-parser';
import { calculateAccuracy, estimateSideRating } from '@/lib/chess/mistake-detector';
import {
  MoveRatingBadge,
  RATING_META,
  RATING_ORDER,
} from '@/components/analysis/MoveRatingBadge';
import type { AnalysisResult, ChessMove, MistakeType } from '@/types';

const COLLAPSIBLE_RATINGS = new Set<MistakeType>([
  'tricky',
  'book',
  'excellent',
  'good',
  'inaccuracy',
]);

const NOTABLE_GRAPH_RATINGS = new Set<MistakeType>([
  'brilliant',
  'great',
  'tricky',
  'inaccuracy',
  'mistake',
  'miss',
  'blunder',
]);

const MAX_GRAPH_CP = 1000; // ±10 pawns

function DefaultPawnAvatar({ color }: { color: 'w' | 'b' }) {
  const fill = color === 'w' ? '#f8fafc' : '#1e293b';
  const stroke = color === 'w' ? '#334155' : '#94a3b8';

  return (
    <div
      className={`w-9 h-9 rounded-lg flex items-center justify-center flex-shrink-0 border ${
        color === 'w'
          ? 'bg-[#232738] border-[rgba(248,250,252,0.2)]'
          : 'bg-[#0f111a] border-[rgba(148,163,184,0.2)]'
      }`}
      aria-hidden="true"
    >
      <svg viewBox="0 0 24 24" className="w-6 h-6">
        <g fill={fill} stroke={stroke} strokeWidth="1.4" strokeLinejoin="round">
          <circle cx="12" cy="7.2" r="3" />
          <path d="M9.5 11.4 C9.5 10.4 14.5 10.4 14.5 11.4 L13.8 14.8 L15.8 18.8 L8.2 18.8 L10.2 14.8 Z" />
          <rect x="6.8" y="18.8" width="10.4" height="2.4" rx="1" />
        </g>
      </svg>
    </div>
  );
}

function evalToGraphY(centipawns: number, height: number): number {
  const clamped = Math.max(-MAX_GRAPH_CP, Math.min(MAX_GRAPH_CP, centipawns));
  const whiteFraction = (clamped + MAX_GRAPH_CP) / (2 * MAX_GRAPH_CP); // 0 at -10, 1 at +10
  return height * (1 - whiteFraction);
}

function EvaluationChart({
  moves,
  currentMoveIndex,
  onSelectMove,
}: {
  moves: ChessMove[];
  currentMoveIndex: number;
  onSelectMove: (ply: number) => void;
}) {
  const width = 440;
  const height = 104;
  const totalPoints = moves.length + 1;

  const { areaPath, linePath, dots } = useMemo(() => {
    if (moves.length === 0) {
      return { areaPath: '', linePath: '', dots: [] };
    }

    const points: Array<{ x: number; y: number; ply: number }> = [
      { x: 0, y: evalToGraphY(moves[0].evalBefore, height), ply: -1 },
    ];

    for (let i = 0; i < moves.length; i++) {
      const x = ((i + 1) / moves.length) * width;
      const y = evalToGraphY(moves[i].evalAfter, height);
      points.push({ x, y, ply: i });
    }

    const line = points
      .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
      .join(' ');
    const area = `${line} L ${width} ${height} L 0 ${height} Z`;

    const notableDots = moves.flatMap((move, ply) => {
      if (!NOTABLE_GRAPH_RATINGS.has(move.mistakeType)) return [];
      const pt = points[ply + 1];
      return [
        {
          ply,
          x: pt.x,
          y: pt.y,
          color: RATING_META[move.mistakeType].color,
          title: `${move.moveNumber}${move.color === 'b' ? '...' : '.'} ${move.san} (${RATING_META[move.mistakeType].label})`,
        },
      ];
    });

    return { areaPath: area, linePath: line, dots: notableDots };
  }, [moves]);

  const activeX =
    moves.length > 0
      ? ((Math.max(-1, Math.min(moves.length - 1, currentMoveIndex)) + 1) / moves.length) * width
      : 0;

  const handleSvgClick = (e: MouseEvent<SVGSVGElement>) => {
    if (totalPoints <= 1) return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0) return;
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const pointIdx = Math.round(ratio * moves.length);
    onSelectMove(pointIdx - 1);
  };

  return (
    <div className="p-3.5 sm:p-4">
      <div className="flex items-center justify-between mb-2">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-[#94a3b8]">
          Evaluation
        </span>
        <span className="text-[10px] font-mono text-[#64748b]">±10.0</span>
      </div>
      <div className="rounded-lg overflow-hidden border border-[rgba(148,163,184,0.12)] bg-[#11131d]">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-24 sm:h-28 block cursor-pointer select-none"
          preserveAspectRatio="none"
          onClick={handleSvgClick}
          role="img"
          aria-label="Evaluation graph across the game"
        >
          {/* White advantage area from the bottom */}
          {areaPath && <path d={areaPath} fill="#e2e8f0" fillOpacity={0.92} />}
          {/* Center 0.0 line */}
          <line
            x1={0}
            y1={height / 2}
            x2={width}
            y2={height / 2}
            stroke="rgba(148, 163, 184, 0.45)"
            strokeWidth={1}
            strokeDasharray="3 3"
          />
          {/* Subtle eval curve border */}
          {linePath && (
            <path d={linePath} fill="none" stroke="#94a3b8" strokeWidth={1.25} />
          )}
          {/* Active move cursor */}
          {moves.length > 0 && (
            <line
              x1={activeX}
              y1={0}
              x2={activeX}
              y2={height}
              stroke="#a855f7"
              strokeWidth={1.6}
              strokeOpacity={0.85}
            />
          )}
          {/* Colored dots on notable moves */}
          {dots.map((dot) => (
            <circle
              key={dot.ply}
              cx={dot.x}
              cy={dot.y}
              r={currentMoveIndex === dot.ply ? 4.8 : 3.6}
              fill={dot.color}
              stroke="#0f111a"
              strokeWidth={1.3}
              className="cursor-pointer"
              onClick={(e) => {
                e.stopPropagation();
                onSelectMove(dot.ply);
              }}
            >
              <title>{dot.title}</title>
            </circle>
          ))}
        </svg>
      </div>
    </div>
  );
}

function buildCoachSummary(
  result: AnalysisResult,
  playerNames: { w: string; b: string },
  whiteAccuracy: number,
  blackAccuracy: number
): string {
  const moves = result.moves;
  if (moves.length === 0) return 'Step through the moves to review the game.';

  const lastMove = moves[moves.length - 1];
  const endedInMate = lastMove?.san.endsWith('#');

  if (result.gameType === 'coach') {
    const myColor = result.playerColor === 'b' ? 'b' : 'w';
    const myMoves = moves.filter((m) => m.color === myColor);
    const myAcc = myColor === 'w' ? whiteAccuracy : blackAccuracy;
    const myBlunders = myMoves.filter((m) => m.mistakeType === 'blunder').length;
    const myMisses = myMoves.filter((m) => m.mistakeType === 'miss').length;
    const myMistakes = myMoves.filter((m) => m.mistakeType === 'mistake').length;
    const myHighlights = myMoves.filter(
      (m) => m.mistakeType === 'brilliant' || m.mistakeType === 'great'
    ).length;

    const worstMyMove = myMoves
      .filter((m) => m.mistakeType === 'blunder' || m.mistakeType === 'mistake' || m.mistakeType === 'miss')
      .sort((a, b) => a.evalSwing - b.evalSwing)[0];

    if (myBlunders === 0 && myMisses === 0 && myMistakes === 0) {
      return `Clean game at ${myAcc}% accuracy with no mistakes or blunders.${
        myHighlights > 0 ? ` You found ${myHighlights} standout tactical move${myHighlights > 1 ? 's' : ''}.` : ''
      }`;
    }

    const parts: string[] = [];
    parts.push(`You finished at ${myAcc}% accuracy (${myBlunders} blunder${myBlunders === 1 ? '' : 's'}, ${myMistakes} mistake${myMistakes === 1 ? '' : 's'}${myMisses > 0 ? `, ${myMisses} miss${myMisses === 1 ? '' : 'es'}` : ''}).`);
    if (worstMyMove) {
      const ref = `${worstMyMove.moveNumber}${worstMyMove.color === 'b' ? '...' : '.'} ${worstMyMove.san}`;
      parts.push(
        `Key moment: ${ref}${
          worstMyMove.bestMoveSan && worstMyMove.bestMoveSan !== worstMyMove.san
            ? ` (best was ${worstMyMove.bestMoveSan})`
            : ''
        }.`
      );
    }
    return parts.join(' ');
  }

  const leader = whiteAccuracy >= blackAccuracy ? playerNames.w : playerNames.b;
  const leadAcc = Math.max(whiteAccuracy, blackAccuracy);
  const trailAcc = Math.min(whiteAccuracy, blackAccuracy);
  const worstMove = moves
    .filter((m) => m.mistakeType === 'blunder' || m.mistakeType === 'mistake' || m.mistakeType === 'miss')
    .sort((a, b) => a.evalSwing - b.evalSwing)[0];

  const leadText =
    Math.abs(whiteAccuracy - blackAccuracy) <= 2
      ? `Close game (${playerNames.w} ${whiteAccuracy}% vs ${playerNames.b} ${blackAccuracy}%).`
      : `${leader} led in accuracy (${leadAcc}% vs ${trailAcc}%).`;

  if (endedInMate && lastMove) {
    const winnerName = lastMove.color === 'w' ? playerNames.w : playerNames.b;
    return `${leadText} ${winnerName} delivered checkmate with ${lastMove.san}.`;
  }
  if (worstMove) {
    const sideName = worstMove.color === 'w' ? playerNames.w : playerNames.b;
    const ref = `${worstMove.moveNumber}${worstMove.color === 'b' ? '...' : '.'} ${worstMove.san}`;
    return `${leadText} Biggest swing came on ${sideName}'s ${ref}.`;
  }
  return leadText;
}

export function GameReviewPanel({
  onSelectMove,
  onStartReview,
}: {
  onSelectMove: (ply: number) => void;
  onStartReview?: () => void;
}) {
  const { analysisResult, currentMoveIndex, pgn } = useAnalysisStore();
  const [collapsed, setCollapsed] = useState(false);

  const playerNames = useMemo(() => {
    if (analysisResult?.gameType === 'coach') {
      return analysisResult.playerColor === 'b'
        ? { w: 'Coach', b: 'You' }
        : { w: 'You', b: 'Coach' };
    }
    if (analysisResult?.gameType === 'friend') {
      return { w: 'White', b: 'Black' };
    }

    const headers = extractPgnMetadata(analysisResult?.pgn ?? pgn);
    const clean = (value: string | undefined, fallback: string) =>
      value && value.trim() && value.trim() !== '?' ? value.trim() : fallback;
    return {
      w: clean(headers.White, 'White'),
      b: clean(headers.Black, 'Black'),
    };
  }, [analysisResult, pgn]);

  const ratings = useMemo(() => {
    const parsed = extractPgnRatings(analysisResult?.pgn ?? pgn);
    return {
      whiteElo: analysisResult?.whiteElo ?? parsed.whiteElo,
      blackElo: analysisResult?.blackElo ?? parsed.blackElo,
    };
  }, [analysisResult, pgn]);

  const stats = useMemo(() => {
    const moves = analysisResult?.moves ?? [];
    const whiteMoves = moves.filter((m) => m.color === 'w');
    const blackMoves = moves.filter((m) => m.color === 'b');

    const pliesByRating: Record<MistakeType, { w: number[]; b: number[] }> = {
      brilliant: { w: [], b: [] },
      great: { w: [], b: [] },
      tricky: { w: [], b: [] },
      book: { w: [], b: [] },
      best: { w: [], b: [] },
      excellent: { w: [], b: [] },
      good: { w: [], b: [] },
      inaccuracy: { w: [], b: [] },
      mistake: { w: [], b: [] },
      miss: { w: [], b: [] },
      blunder: { w: [], b: [] },
    };

    moves.forEach((move, ply) => {
      pliesByRating[move.mistakeType][move.color].push(ply);
    });

    const whiteAccuracy =
      analysisResult?.whiteAccuracy ??
      (whiteMoves.length > 0 ? calculateAccuracy(whiteMoves, ratings) : 0);
    const blackAccuracy =
      analysisResult?.blackAccuracy ??
      (blackMoves.length > 0 ? calculateAccuracy(blackMoves, ratings) : 0);

    const whiteEstimatedRating =
      analysisResult?.whiteEstimatedRating !== undefined
        ? analysisResult.whiteEstimatedRating
        : estimateSideRating(moves, 'w', ratings);
    const blackEstimatedRating =
      analysisResult?.blackEstimatedRating !== undefined
        ? analysisResult.blackEstimatedRating
        : estimateSideRating(moves, 'b', ratings);

    return {
      pliesByRating,
      whiteAccuracy,
      blackAccuracy,
      whiteEstimatedRating,
      blackEstimatedRating,
    };
  }, [analysisResult, ratings]);

  const coachSummary = useMemo(() => {
    if (!analysisResult) return '';
    return buildCoachSummary(
      analysisResult,
      playerNames,
      stats.whiteAccuracy,
      stats.blackAccuracy
    );
  }, [analysisResult, playerNames, stats.whiteAccuracy, stats.blackAccuracy]);

  if (!analysisResult) return null;

  const visibleRatings = collapsed
    ? RATING_ORDER.filter((type) => !COLLAPSIBLE_RATINGS.has(type))
    : RATING_ORDER;

  const stepThroughRating = (type: MistakeType, color: 'w' | 'b') => {
    const plies = stats.pliesByRating[type][color];
    if (plies.length === 0) return;
    const next = plies.find((ply) => ply > currentMoveIndex) ?? plies[0];
    onSelectMove(next);
  };

  return (
    <div
      className="w-full max-w-[480px] mx-auto rounded-2xl bg-[#161822] border border-[rgba(148,163,184,0.12)] shadow-[0_8px_32px_rgba(0,0,0,0.45)] overflow-hidden divide-y divide-[rgba(148,163,184,0.1)]"
      data-testid="game-review-panel"
    >
      {/* Header + Start Review button */}
      <div className="px-4 py-3 flex items-center justify-between gap-3 bg-[#13151e]">
        <div className="flex items-center gap-2">
          <h2 className="text-sm font-bold text-[#f1f5f9] tracking-tight">Game Review</h2>
          <span className="text-[11px] font-mono text-[#64748b]">
            {analysisResult.moves.length} plies ·{' '}
            {analysisResult.analysisDepthMode === 'fast' ? 'Fast' : 'Deep'}
          </span>
        </div>
        <button
          type="button"
          onClick={() => (onStartReview ? onStartReview() : onSelectMove(0))}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-gradient-to-r from-[#7c3aed] to-[#6d28d9] hover:from-[#8b5cf6] hover:to-[#7c3aed] text-white text-xs font-semibold shadow-sm transition-all flex-shrink-0"
        >
          <Play className="w-3 h-3 fill-white" />
          Start Review
        </button>
      </div>

      {/* Coach Message above the graph */}
      <div className="px-3.5 sm:px-4 py-3 bg-[#151722] space-y-2">
        <div className="flex items-start gap-2.5">
          <div className="w-6 h-6 rounded-md bg-[rgba(6,182,212,0.14)] border border-[rgba(6,182,212,0.28)] flex items-center justify-center flex-shrink-0 mt-0.5">
            <Brain className="w-3.5 h-3.5 text-[#22d3ee]" />
          </div>
          <p className="text-xs text-[#cbd5e1] leading-relaxed" data-testid="review-coach-summary">
            {coachSummary}
          </p>
        </div>
        {analysisResult.aiNotice && (
          <div
            role="status"
            className="px-3 py-2 rounded-lg border border-[rgba(6,182,212,0.25)] bg-[rgba(6,182,212,0.08)] flex items-center justify-between gap-2 text-[11px] text-[#cbd5e1]"
          >
            <span>{analysisResult.aiNotice.message}</span>
            {analysisResult.aiNotice.kind === 'auth_required' && (
              <Link
                href="/login"
                className="px-2 py-0.5 rounded bg-[#7c3aed] hover:bg-[#6d28d9] text-white font-semibold whitespace-nowrap transition-colors"
              >
                Sign in
              </Link>
            )}
          </div>
        )}
      </div>

      {/* 1. Evaluation Graph */}
      <EvaluationChart
        moves={analysisResult.moves}
        currentMoveIndex={currentMoveIndex}
        onSelectMove={onSelectMove}
      />

      {/* 2. White & Black Players + Boxed Accuracy */}
      <div className="grid grid-cols-2 divide-x divide-[rgba(148,163,184,0.1)]">
        {(
          [
            { color: 'w' as const, name: playerNames.w, accuracy: stats.whiteAccuracy },
            { color: 'b' as const, name: playerNames.b, accuracy: stats.blackAccuracy },
          ] as const
        ).map((side) => (
          <div key={side.color} className="p-3.5 sm:p-4 flex items-center justify-between gap-2 min-w-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <DefaultPawnAvatar color={side.color} />
              <div className="min-w-0">
                <div className="text-xs font-bold text-[#f1f5f9] truncate">
                  {side.name}
                </div>
                <div className="text-[10px] text-[#64748b] uppercase tracking-wide">
                  {side.color === 'w' ? 'White' : 'Black'}
                </div>
              </div>
            </div>
            <div className="px-2.5 py-1.5 rounded-lg bg-[#0d0f17] border border-[rgba(148,163,184,0.14)] text-center flex-shrink-0">
              <div
                className="text-sm sm:text-base font-mono font-black text-[#f1f5f9]"
                data-testid={`review-accuracy-${side.color}`}
              >
                {side.accuracy}%
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* 3. Move Ratings Breakdown Table */}
      <div className="p-3.5 sm:p-4">
        <div className="flex items-center justify-between mb-2">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[#94a3b8]">
            Move breakdown
          </span>
          <button
            type="button"
            onClick={() => setCollapsed((v) => !v)}
            className="flex items-center gap-1 text-[11px] font-medium text-[#94a3b8] hover:text-[#f1f5f9] transition-colors"
            aria-expanded={!collapsed}
          >
            <span>{collapsed ? 'Show all' : 'Collapse'}</span>
            {collapsed ? (
              <ChevronDown className="w-3.5 h-3.5" />
            ) : (
              <ChevronUp className="w-3.5 h-3.5" />
            )}
          </button>
        </div>

        <div className="divide-y divide-[rgba(148,163,184,0.06)]">
          {visibleRatings.map((type) => {
            const meta = RATING_META[type];
            const whiteCount = stats.pliesByRating[type].w.length;
            const blackCount = stats.pliesByRating[type].b.length;

            return (
              <div
                key={type}
                className="grid grid-cols-[1fr_52px_36px_52px] items-center py-1.5 text-xs"
              >
                <span className="text-[#cbd5e1] font-medium truncate pr-2">
                  {meta.label}
                </span>

                <button
                  type="button"
                  disabled={whiteCount === 0}
                  onClick={() => stepThroughRating(type, 'w')}
                  className={`text-center font-mono font-bold py-0.5 rounded transition-colors ${
                    whiteCount > 0
                      ? 'hover:bg-[rgba(255,255,255,0.06)] cursor-pointer'
                      : 'text-[#475569] cursor-default'
                  }`}
                  style={whiteCount > 0 ? { color: meta.color } : undefined}
                  title={
                    whiteCount > 0
                      ? `Step through White ${meta.label.toLowerCase()} moves`
                      : undefined
                  }
                  data-testid={`rating-count-w-${type}`}
                >
                  {whiteCount}
                </button>

                <div className="flex justify-center">
                  <MoveRatingBadge rating={type} size="inline" />
                </div>

                <button
                  type="button"
                  disabled={blackCount === 0}
                  onClick={() => stepThroughRating(type, 'b')}
                  className={`text-center font-mono font-bold py-0.5 rounded transition-colors ${
                    blackCount > 0
                      ? 'hover:bg-[rgba(255,255,255,0.06)] cursor-pointer'
                      : 'text-[#475569] cursor-default'
                  }`}
                  style={blackCount > 0 ? { color: meta.color } : undefined}
                  title={
                    blackCount > 0
                      ? `Step through Black ${meta.label.toLowerCase()} moves`
                      : undefined
                  }
                  data-testid={`rating-count-b-${type}`}
                >
                  {blackCount}
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* 4. Estimated Rating */}
      <div className="p-3.5 sm:p-4">
        <div className="flex items-center justify-between mb-2.5 gap-2">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[#94a3b8]">
            Estimated rating
          </span>
          <span className="text-[10px] text-[#64748b]">
            {ratings.whiteElo && ratings.blackElo
              ? 'Adjusted from PGN ratings'
              : ratings.whiteElo || ratings.blackElo
              ? 'Rough estimate (partial PGN rating)'
              : 'Rough estimate (no PGN rating)'}
          </span>
        </div>
        <div className="grid grid-cols-2 gap-3">
          {(
            [
              {
                color: 'w' as const,
                name: playerNames.w,
                elo: ratings.whiteElo,
                rating: stats.whiteEstimatedRating,
              },
              {
                color: 'b' as const,
                name: playerNames.b,
                elo: ratings.blackElo,
                rating: stats.blackEstimatedRating,
              },
            ] as const
          ).map((side) => (
            <div
              key={side.color}
              className="rounded-lg bg-[#0d0f17] border border-[rgba(148,163,184,0.14)] px-3 py-2 flex items-center justify-between gap-2"
            >
              <div className="min-w-0">
                <span className="text-[11px] text-[#94a3b8] truncate block">{side.name}</span>
                <span className="text-[10px] text-[#64748b] block">
                  {side.elo ? `PGN ${side.elo}` : 'Rough estimate'}
                </span>
              </div>
              <span
                className="text-sm font-mono font-black text-[#f1f5f9] flex-shrink-0"
                data-testid={`estimated-rating-${side.color}`}
              >
                {side.rating ?? '-'}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
