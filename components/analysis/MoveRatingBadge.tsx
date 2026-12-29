'use client';

import type { ChessMove, MistakeType } from '@/types';

export interface RatingMeta {
  label: string;
  symbol: string;
  color: string;
  badgeBg: string;
  badgeBorder: string;
  squareTintTo: string;
  squareTintFrom: string;
  pillBg: string;
  pillBorder: string;
}

export const RATING_ORDER: MistakeType[] = [
  'brilliant',
  'great',
  'tricky',
  'book',
  'best',
  'excellent',
  'good',
  'inaccuracy',
  'mistake',
  'miss',
  'blunder',
];

export const RATING_META: Record<MistakeType, RatingMeta> = {
  brilliant: {
    label: 'Brilliant',
    symbol: '!!',
    color: '#22d3ee',
    badgeBg: '#0891b2',
    badgeBorder: '#cffafe',
    squareTintTo: 'rgba(6, 182, 212, 0.42)',
    squareTintFrom: 'rgba(6, 182, 212, 0.2)',
    pillBg: 'rgba(6, 182, 212, 0.14)',
    pillBorder: 'rgba(6, 182, 212, 0.35)',
  },
  great: {
    label: 'Great',
    symbol: '!',
    color: '#60a5fa',
    badgeBg: '#2563eb',
    badgeBorder: '#dbeafe',
    squareTintTo: 'rgba(59, 130, 246, 0.4)',
    squareTintFrom: 'rgba(59, 130, 246, 0.2)',
    pillBg: 'rgba(59, 130, 246, 0.14)',
    pillBorder: 'rgba(59, 130, 246, 0.35)',
  },
  tricky: {
    label: 'Tricky',
    symbol: '!?',
    color: '#c084fc',
    badgeBg: '#7e22ce',
    badgeBorder: '#f3e8ff',
    squareTintTo: 'rgba(168, 85, 247, 0.38)',
    squareTintFrom: 'rgba(168, 85, 247, 0.18)',
    pillBg: 'rgba(168, 85, 247, 0.14)',
    pillBorder: 'rgba(168, 85, 247, 0.35)',
  },
  book: {
    label: 'Book',
    symbol: '📖',
    color: '#d6b48a',
    badgeBg: '#9a7449',
    badgeBorder: '#f5e6d3',
    squareTintTo: 'rgba(210, 175, 130, 0.38)',
    squareTintFrom: 'rgba(210, 175, 130, 0.18)',
    pillBg: 'rgba(210, 175, 130, 0.14)',
    pillBorder: 'rgba(210, 175, 130, 0.35)',
  },
  best: {
    label: 'Best',
    symbol: '★',
    color: '#4ade80',
    badgeBg: '#16a34a',
    badgeBorder: '#dcfce7',
    squareTintTo: 'rgba(22, 163, 74, 0.38)',
    squareTintFrom: 'rgba(22, 163, 74, 0.18)',
    pillBg: 'rgba(22, 163, 74, 0.14)',
    pillBorder: 'rgba(22, 163, 74, 0.35)',
  },
  excellent: {
    label: 'Excellent',
    symbol: '👍',
    color: '#2dd4bf',
    badgeBg: '#0d9488',
    badgeBorder: '#ccfbf1',
    squareTintTo: 'rgba(13, 148, 136, 0.34)',
    squareTintFrom: 'rgba(13, 148, 136, 0.16)',
    pillBg: 'rgba(13, 148, 136, 0.14)',
    pillBorder: 'rgba(13, 148, 136, 0.35)',
  },
  good: {
    label: 'Good',
    symbol: '✓',
    color: '#a3e635',
    badgeBg: '#65a30d',
    badgeBorder: '#ecfccb',
    squareTintTo: 'rgba(101, 163, 13, 0.32)',
    squareTintFrom: 'rgba(101, 163, 13, 0.16)',
    pillBg: 'rgba(101, 163, 13, 0.14)',
    pillBorder: 'rgba(101, 163, 13, 0.35)',
  },
  inaccuracy: {
    label: 'Inaccuracy',
    symbol: '?!',
    color: '#facc15',
    badgeBg: '#ca8a04',
    badgeBorder: '#fef9c3',
    squareTintTo: 'rgba(234, 179, 8, 0.42)',
    squareTintFrom: 'rgba(234, 179, 8, 0.2)',
    pillBg: 'rgba(234, 179, 8, 0.14)',
    pillBorder: 'rgba(234, 179, 8, 0.35)',
  },
  mistake: {
    label: 'Mistake',
    symbol: '?',
    color: '#fb923c',
    badgeBg: '#ea580c',
    badgeBorder: '#ffedd5',
    squareTintTo: 'rgba(249, 115, 22, 0.42)',
    squareTintFrom: 'rgba(249, 115, 22, 0.2)',
    pillBg: 'rgba(249, 115, 22, 0.14)',
    pillBorder: 'rgba(249, 115, 22, 0.35)',
  },
  miss: {
    label: 'Miss',
    symbol: '×',
    color: '#ff6b4a',
    badgeBg: '#d94826',
    badgeBorder: '#ffe4dc',
    squareTintTo: 'rgba(234, 88, 50, 0.42)',
    squareTintFrom: 'rgba(234, 88, 50, 0.2)',
    pillBg: 'rgba(234, 88, 50, 0.14)',
    pillBorder: 'rgba(234, 88, 50, 0.35)',
  },
  blunder: {
    label: 'Blunder',
    symbol: '??',
    color: '#f87171',
    badgeBg: '#dc2626',
    badgeBorder: '#fee2e2',
    squareTintTo: 'rgba(239, 68, 68, 0.45)',
    squareTintFrom: 'rgba(239, 68, 68, 0.22)',
    pillBg: 'rgba(239, 68, 68, 0.14)',
    pillBorder: 'rgba(239, 68, 68, 0.35)',
  },
};

export function formatMoveRatingText(
  move: Pick<ChessMove, 'san' | 'mistakeType' | 'bestMoveSan'>
): string {
  const bestSuffix =
    move.bestMoveSan && move.bestMoveSan !== move.san ? ` Best was ${move.bestMoveSan}.` : '';

  switch (move.mistakeType) {
    case 'brilliant':
      return `${move.san} is brilliant.${bestSuffix}`;
    case 'great':
      return `${move.san} is a great move.`;
    case 'tricky':
      return `${move.san} is tricky.${bestSuffix}`;
    case 'book':
      return `${move.san} is a book move.`;
    case 'best':
      return `${move.san} is best.`;
    case 'excellent':
      return `${move.san} is excellent.${bestSuffix}`;
    case 'good':
      return `${move.san} is good.${bestSuffix}`;
    case 'inaccuracy':
      return `${move.san} is an inaccuracy.${bestSuffix}`;
    case 'mistake':
      return `${move.san} is a mistake.${bestSuffix}`;
    case 'miss':
      return `${move.san} is a miss.${bestSuffix}`;
    case 'blunder':
      return `${move.san} is a blunder.${bestSuffix}`;
  }
}

function RatingGlyph({ rating }: { rating: MistakeType }) {
  switch (rating) {
    case 'best':
      return (
        <svg viewBox="0 0 16 16" className="w-[62%] h-[62%]" fill="#ffffff" aria-hidden="true">
          <polygon points="8,1.5 9.9,5.6 14.4,6.2 11.1,9.3 11.9,13.8 8,11.6 4.1,13.8 4.9,9.3 1.6,6.2 6.1,5.6" />
        </svg>
      );
    case 'excellent':
      return (
        <svg viewBox="0 0 16 16" className="w-[62%] h-[62%]" fill="#ffffff" aria-hidden="true">
          <path d="M5.5 7.2 L8.1 2.8 C8.5 2.1 9.5 2.4 9.5 3.2 L9.2 6.1 H12.4 C13.2 6.1 13.7 6.9 13.4 7.6 L12.1 11.9 C11.9 12.5 11.3 13 10.6 13 H5.5 Z" />
          <rect x="2.4" y="7" width="2.2" height="6" rx="0.6" />
        </svg>
      );
    case 'good':
      return (
        <svg
          viewBox="0 0 16 16"
          className="w-[62%] h-[62%]"
          fill="none"
          stroke="#ffffff"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <polyline points="3.2,8.5 6.5,11.8 12.8,4.5" />
        </svg>
      );
    case 'book':
      return (
        <svg
          viewBox="0 0 16 16"
          className="w-[66%] h-[66%]"
          fill="none"
          stroke="#ffffff"
          strokeWidth="1.4"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M2.2 4.2 C4.5 3.5 6.5 3.9 8 4.9 L8 12.4 C6.5 11.4 4.5 11.1 2.2 11.6 Z" />
          <path d="M13.8 4.2 C11.5 3.5 9.5 3.9 8 4.9 L8 12.4 C9.5 11.4 11.5 11.1 13.8 11.6 Z" />
        </svg>
      );
    case 'miss':
      return (
        <svg
          viewBox="0 0 16 16"
          className="w-[56%] h-[56%]"
          stroke="#ffffff"
          strokeWidth="2.5"
          strokeLinecap="round"
          aria-hidden="true"
        >
          <line x1="3.5" y1="3.5" x2="12.5" y2="12.5" />
          <line x1="12.5" y1="3.5" x2="3.5" y2="12.5" />
        </svg>
      );
    case 'tricky':
      return <span className="text-[9px] font-black leading-none tracking-tighter text-white">!?</span>;
    case 'brilliant':
      return <span className="text-[9px] font-black leading-none tracking-tighter text-white">!!</span>;
    case 'great':
      return <span className="text-[11px] font-black leading-none text-white">!</span>;
    case 'inaccuracy':
      return <span className="text-[9px] font-black leading-none tracking-tighter text-white">?!</span>;
    case 'mistake':
      return <span className="text-[11px] font-black leading-none text-white">?</span>;
    case 'blunder':
      return <span className="text-[9px] font-black leading-none tracking-tighter text-white">??</span>;
  }
}

export function MoveRatingBadge({
  rating,
  size = 'board',
}: {
  rating: MistakeType;
  size?: 'board' | 'inline';
}) {
  const meta = RATING_META[rating];
  const dims = size === 'board' ? 'w-[18px] h-[18px]' : 'w-4 h-4';

  return (
    <span
      className={`${dims} rounded-full inline-flex items-center justify-center flex-shrink-0 select-none`}
      style={{
        backgroundColor: meta.badgeBg,
        border: `1.5px solid ${meta.badgeBorder}`,
        boxShadow: '0 2px 6px rgba(0, 0, 0, 0.5)',
      }}
      aria-label={meta.label}
      title={meta.label}
    >
      <RatingGlyph rating={rating} />
    </span>
  );
}

export type CheckBadgeKind = 'check' | 'checkmate' | 'winner';

export function CheckStatusBadge({ kind }: { kind: CheckBadgeKind }) {
  const style =
    kind === 'check'
      ? { backgroundColor: '#ef4444', border: '1.5px solid #fef2f2' }
      : kind === 'checkmate'
      ? { backgroundColor: '#7f1d1d', border: '1.5px solid #fecaca' }
      : { backgroundColor: '#d97706', border: '1.5px solid #fef3c7' };

  return (
    <span
      className="w-[18px] h-[18px] rounded-full inline-flex items-center justify-center flex-shrink-0 select-none"
      style={{
        ...style,
        boxShadow: '0 2px 6px rgba(0, 0, 0, 0.55)',
      }}
      aria-label={
        kind === 'check' ? 'Check' : kind === 'checkmate' ? 'Checkmate' : 'Winner'
      }
    >
      {kind === 'check' && (
        <svg
          viewBox="0 0 16 16"
          className="w-[62%] h-[62%]"
          stroke="#ffffff"
          strokeWidth="2.5"
          strokeLinecap="round"
          aria-hidden="true"
        >
          <line x1="8" y1="3" x2="8" y2="13" />
          <line x1="3" y1="8" x2="13" y2="8" />
        </svg>
      )}
      {kind === 'checkmate' && (
        <span className="text-[11px] font-black leading-none text-white">#</span>
      )}
      {kind === 'winner' && (
        <svg viewBox="0 0 16 16" className="w-[64%] h-[64%]" fill="#ffffff" aria-hidden="true">
          <path d="M2.2 11.5 L1.5 5.2 L5.1 8 L8 3.5 L10.9 8 L14.5 5.2 L13.8 11.5 Z" />
          <rect x="2.5" y="12.2" width="11" height="1.6" rx="0.6" />
        </svg>
      )}
    </span>
  );
}
