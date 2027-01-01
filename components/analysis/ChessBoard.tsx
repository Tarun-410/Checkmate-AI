'use client';

import {
  useState,
  useMemo,
  useCallback,
  useRef,
  useEffect,
  createContext,
  useContext,
  forwardRef,
  type MouseEvent as ReactMouseEvent,
} from 'react';
import { Chessboard } from 'react-chessboard';
import type {
  CustomSquareProps,
  CustomSquareRenderer,
  PromotionPieceOption,
} from 'react-chessboard/dist/chessboard/types';
import { Chess, type Color, type Square } from 'chess.js';
import { getEffectiveBoardOrientation, useAnalysisStore } from '@/store/analysis-store';
import type { MistakeType } from '@/types';
import { uciToMove } from '@/lib/chess/analyze';
import { extractPgnMetadata } from '@/lib/chess/pgn-parser';
import { computeMaterialSummary } from '@/lib/chess/material';
import {
  buildArrowGeometry,
  gridToSquare,
  type BoardArrow,
} from '@/lib/chess/arrows';
import { CapturedPiecesBar } from '@/components/analysis/CapturedPiecesBar';
import {
  CheckStatusBadge,
  MoveRatingBadge,
  RATING_META,
  type CheckBadgeKind,
} from '@/components/analysis/MoveRatingBadge';

// Custom board colors for dark chess theme
const BOARD_COLORS = {
  lightSquareStyle: { backgroundColor: '#b7c0d8' },
  darkSquareStyle: { backgroundColor: '#8796b0' },
};

const LAST_MOVE_HIGHLIGHT_STYLE = { backgroundColor: 'rgba(255, 255, 51, 0.5)' };
const USER_RIGHT_CLICK_HIGHLIGHT_STYLE = { backgroundColor: 'rgba(235, 97, 80, 0.72)' };
const CHECK_SQUARE_TINT_STYLE = { backgroundColor: 'rgba(239, 68, 68, 0.55)' };
const SUGGESTION_ARROW_COLOR = '#22c55e';
const USER_ARROW_COLOR = '#f59e0b';
const SELECTED_SQUARE_STYLE = { backgroundColor: 'rgba(250, 204, 21, 0.45)' };
const EMPTY_MOVE_HINT_STYLE = {
  backgroundImage:
    'radial-gradient(circle closest-side, rgba(15, 23, 42, 0.28) 26%, transparent 28%)',
  cursor: 'pointer',
};
const CAPTURE_MOVE_HINT_STYLE = {
  backgroundImage:
    'radial-gradient(circle closest-side, transparent 78%, rgba(15, 23, 42, 0.32) 80%, rgba(15, 23, 42, 0.32) 94%, transparent 96%)',
};

type SquareBadgeInfo =
  | { kind: 'check'; badge: CheckBadgeKind }
  | { kind: 'rating'; rating: MistakeType };

const SquareBadgeContext = createContext<Partial<Record<Square, SquareBadgeInfo>>>({});

const CustomSquare = forwardRef<HTMLDivElement, CustomSquareProps>(
  ({ children, square, style }, ref) => {
    const badges = useContext(SquareBadgeContext);
    const badge = badges[square];

    return (
      <div ref={ref} style={{ ...style, position: 'relative' }}>
        {children}
        {badge && (
          <div
            style={{
              position: 'absolute',
              top: '2px',
              right: '2px',
              zIndex: 20,
              pointerEvents: 'none',
            }}
          >
            {badge.kind === 'check' ? (
              <CheckStatusBadge kind={badge.badge} />
            ) : (
              <MoveRatingBadge rating={badge.rating} size="board" />
            )}
          </div>
        )}
      </div>
    );
  }
);
CustomSquare.displayName = 'CustomSquare';

function getPlayableChess(): Chess | null {
  const state = useAnalysisStore.getState();
  if (
    state.gameMode !== 'play' ||
    !state.liveGameStarted ||
    state.liveBotThinking ||
    state.liveGameResult ||
    state.currentMoveIndex !== state.liveMoves.length - 1
  ) {
    return null;
  }

  try {
    if (state.liveChess.isGameOver()) return null;
    const chess = new Chess(state.liveCurrentFen);
    if (chess.isGameOver()) return null;
    if (state.playOpponent === 'coach' && chess.turn() !== state.playerColor) return null;
    return chess;
  } catch {
    return null;
  }
}

interface ChessBoardComponentProps {
  onLiveMove?: (uci: string) => void;
  showSuggestions?: boolean;
}

export function ChessBoardComponent({ onLiveMove, showSuggestions = true }: ChessBoardComponentProps) {
  const {
    analysisResult,
    currentMoveIndex,
    gameMode,
    playOpponent,
    playerColor,
    boardFlipped,
    liveCurrentFen,
    liveMoves,
    liveChess,
    liveGameStarted,
    liveBotThinking,
    livePendingMove,
    liveGameResult,
    liveGameId,
    pgn,
  } = useAnalysisStore();

  const boardOrientation = getEffectiveBoardOrientation({
    gameMode,
    playOpponent,
    playerColor,
    analysisResult,
    boardFlipped,
  });

  // Keyed state resets selection/drag/promotion automatically on move, restart, navigation, or mode change
  const boardStateKey = `${gameMode}:${playOpponent}:${playerColor}:${liveGameStarted}:${liveBotThinking}:${liveGameResult?.pgnResult ?? ''}:${liveCurrentFen}:${currentMoveIndex}:${liveGameId}`;
  const annotationKey = `${boardStateKey}:${analysisResult?.pgn ?? ''}`;

  const [selectedState, setSelectedState] = useState<{ key: string; value: Square } | null>(null);
  const [draggedState, setDraggedState] = useState<{ key: string; value: Square } | null>(null);
  const [promotionState, setPromotionState] = useState<{
    key: string;
    value: { from: Square; to: Square };
  } | null>(null);
  const [userArrowsState, setUserArrowsState] = useState<{
    key: string;
    value: BoardArrow[];
  } | null>(null);
  const [userHighlightsState, setUserHighlightsState] = useState<{
    key: string;
    value: Square[];
  } | null>(null);
  const [rightDrag, setRightDrag] = useState<{ from: Square; hoverSquare: Square } | null>(null);
  const boardWrapperRef = useRef<HTMLDivElement>(null);

  const selectedSquare = selectedState?.key === boardStateKey ? selectedState.value : null;
  const draggedSquare = draggedState?.key === boardStateKey ? draggedState.value : null;
  const pendingPromotion = promotionState?.key === boardStateKey ? promotionState.value : null;
  const userArrows = useMemo(
    () => (userArrowsState?.key === annotationKey ? userArrowsState.value : []),
    [userArrowsState, annotationKey]
  );
  const userHighlights = useMemo(
    () => (userHighlightsState?.key === annotationKey ? userHighlightsState.value : []),
    [userHighlightsState, annotationKey]
  );

  const setSelectedSquare = useCallback(
    (value: Square | null) => setSelectedState(value ? { key: boardStateKey, value } : null),
    [boardStateKey]
  );
  const setDraggedSquare = useCallback(
    (value: Square | null) => setDraggedState(value ? { key: boardStateKey, value } : null),
    [boardStateKey]
  );
  const setPendingPromotion = useCallback(
    (value: { from: Square; to: Square } | null) =>
      setPromotionState(value ? { key: boardStateKey, value } : null),
    [boardStateKey]
  );

  // Derive board FEN
  const boardFen = useMemo(() => {
    if (gameMode === 'play') {
      return liveCurrentFen;
    }
    if (analysisResult && currentMoveIndex < 0) {
      return analysisResult.moves[0].fenBefore;
    }
    if (!analysisResult) {
      return 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
    }
    return analysisResult.moves[currentMoveIndex]?.fen ?? 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
  }, [gameMode, liveCurrentFen, analysisResult, currentMoveIndex]);

  // Derive check/checkmate status from the currently displayed FEN
  const checkStatus = useMemo(() => {
    try {
      const chess = new Chess(boardFen);
      if (!chess.inCheck()) {
        return { checkedKingSquare: null as Square | null, winningKingSquare: null as Square | null, isMate: false };
      }
      const checkedColor = chess.turn();
      const winningColor = checkedColor === 'w' ? 'b' : 'w';
      const checkedKingSquare = chess.findPiece({ type: 'k', color: checkedColor })[0] ?? null;
      const isMate = chess.isCheckmate();
      const winningKingSquare = isMate
        ? chess.findPiece({ type: 'k', color: winningColor })[0] ?? null
        : null;
      return { checkedKingSquare, winningKingSquare, isMate };
    } catch {
      return { checkedKingSquare: null as Square | null, winningKingSquare: null as Square | null, isMate: false };
    }
  }, [boardFen]);

  // Compute square highlights: last move + check + hints in play mode, rating + check in review mode, plus right-click highlights
  const squareStyles = useMemo(() => {
    const styles: Record<string, Record<string, string | number>> = {};

    if (gameMode === 'play') {
      const lastMove = livePendingMove
        ? livePendingMove
        : currentMoveIndex >= 0 && liveMoves[currentMoveIndex]
        ? uciToMove(liveMoves[currentMoveIndex].uci)
        : null;

      if (lastMove) {
        styles[lastMove.from] = { ...LAST_MOVE_HIGHLIGHT_STYLE };
        styles[lastMove.to] = { ...LAST_MOVE_HIGHLIGHT_STYLE };
      }

      if (checkStatus.checkedKingSquare) {
        styles[checkStatus.checkedKingSquare] = {
          ...styles[checkStatus.checkedKingSquare],
          ...CHECK_SQUARE_TINT_STYLE,
        };
      }

      const activeSquare = draggedSquare ?? selectedSquare;
      if (
        activeSquare &&
        liveGameStarted &&
        !liveBotThinking &&
        !liveGameResult &&
        currentMoveIndex === liveMoves.length - 1
      ) {
        try {
          const chess = new Chess(liveCurrentFen);
          if (!chess.isGameOver() && !(playOpponent === 'coach' && chess.turn() !== playerColor)) {
            const piece = chess.get(activeSquare);
            if (piece && piece.color === chess.turn()) {
              if (activeSquare === checkStatus.checkedKingSquare) {
                styles[activeSquare] = {
                  ...styles[activeSquare],
                  boxShadow: 'inset 0 0 0 3px rgba(250, 204, 21, 0.85)',
                };
              } else {
                styles[activeSquare] = SELECTED_SQUARE_STYLE;
              }

              for (const move of chess.moves({ square: activeSquare, verbose: true })) {
                const hasPiece = Boolean(chess.get(move.to));
                styles[move.to] = {
                  ...styles[move.to],
                  ...(hasPiece ? CAPTURE_MOVE_HINT_STYLE : EMPTY_MOVE_HINT_STYLE),
                };
              }
            }
          }
        } catch {
          // Ignore invalid live FEN
        }
      }
    } else {
      if (analysisResult && currentMoveIndex >= 0) {
        const currentMove = analysisResult.moves[currentMoveIndex];
        if (currentMove) {
          const { from, to } = uciToMove(currentMove.uci);
          const meta = RATING_META[currentMove.mistakeType];
          styles[from] = { backgroundColor: meta.squareTintFrom };
          styles[to] = { backgroundColor: meta.squareTintTo };
        }
      }

      if (checkStatus.checkedKingSquare) {
        styles[checkStatus.checkedKingSquare] = {
          ...styles[checkStatus.checkedKingSquare],
          ...CHECK_SQUARE_TINT_STYLE,
        };
      }
    }

    for (const sq of userHighlights) {
      styles[sq] = {
        ...styles[sq],
        ...USER_RIGHT_CLICK_HIGHLIGHT_STYLE,
      };
    }

    return styles;
  }, [
    gameMode,
    playOpponent,
    playerColor,
    draggedSquare,
    selectedSquare,
    liveGameStarted,
    liveBotThinking,
    liveGameResult,
    livePendingMove,
    currentMoveIndex,
    liveMoves,
    liveCurrentFen,
    analysisResult,
    checkStatus,
    userHighlights,
  ]);

  // Square overlay badges: review move rating + check/checkmate (check/checkmate takes priority)
  const squareBadges = useMemo(() => {
    const badges: Partial<Record<Square, SquareBadgeInfo>> = {};

    if (gameMode === 'review' && analysisResult && currentMoveIndex >= 0) {
      const currentMove = analysisResult.moves[currentMoveIndex];
      if (currentMove) {
        const { to } = uciToMove(currentMove.uci);
        badges[to as Square] = { kind: 'rating', rating: currentMove.mistakeType };
      }
    }

    if (checkStatus.checkedKingSquare) {
      badges[checkStatus.checkedKingSquare] = {
        kind: 'check',
        badge: checkStatus.isMate ? 'checkmate' : 'check',
      };
    }
    if (checkStatus.isMate && checkStatus.winningKingSquare) {
      badges[checkStatus.winningKingSquare] = {
        kind: 'check',
        badge: 'winner',
      };
    }

    return badges;
  }, [gameMode, analysisResult, currentMoveIndex, checkStatus]);

  // Best-move suggestion arrow (review mode) + user-drawn arrows + live right-drag preview
  const renderedArrows = useMemo(() => {
    const arrows: Array<{ arrow: BoardArrow; isPreview?: boolean }> = [];

    if (gameMode !== 'play' && showSuggestions && analysisResult) {
      const move = analysisResult.moves[currentMoveIndex];
      if (move?.bestMove && move.bestMove !== move.uci) {
        const { from, to } = uciToMove(move.bestMove);
        arrows.push({
          arrow: { from: from as Square, to: to as Square, color: SUGGESTION_ARROW_COLOR },
        });
      }
    }

    for (const arrow of userArrows) {
      arrows.push({ arrow });
    }

    if (rightDrag && rightDrag.from !== rightDrag.hoverSquare) {
      arrows.push({
        arrow: { from: rightDrag.from, to: rightDrag.hoverSquare, color: USER_ARROW_COLOR },
        isPreview: true,
      });
    }

    return arrows;
  }, [gameMode, analysisResult, currentMoveIndex, showSuggestions, userArrows, rightDrag]);

  const getSquareFromClientPoint = useCallback(
    (clientX: number, clientY: number): Square | null => {
      const rect = boardWrapperRef.current?.getBoundingClientRect();
      if (!rect || rect.width <= 0 || rect.height <= 0) return null;
      const relX = (clientX - rect.left) / rect.width;
      const relY = (clientY - rect.top) / rect.height;
      if (relX < 0 || relX >= 1 || relY < 0 || relY >= 1) return null;
      const col = Math.floor(relX * 8);
      const row = Math.floor(relY * 8);
      return gridToSquare(col, row, boardOrientation);
    },
    [boardOrientation]
  );

  const handleBoardMouseDownCapture = useCallback(
    (e: ReactMouseEvent<HTMLDivElement>) => {
      if (e.button === 0) {
        setUserArrowsState(null);
        setUserHighlightsState(null);
        setRightDrag(null);
        return;
      }
      if (e.button === 2) {
        const sq = getSquareFromClientPoint(e.clientX, e.clientY);
        if (sq) {
          setRightDrag({ from: sq, hoverSquare: sq });
        }
      }
    },
    [getSquareFromClientPoint]
  );

  useEffect(() => {
    if (!rightDrag) return;

    const handleMouseMove = (e: MouseEvent) => {
      const sq = getSquareFromClientPoint(e.clientX, e.clientY);
      if (sq) {
        setRightDrag((prev) =>
          prev && prev.hoverSquare !== sq ? { ...prev, hoverSquare: sq } : prev
        );
      }
    };

    const handleMouseUp = (e: MouseEvent) => {
      if (e.button !== 2) return;
      const endSquare = getSquareFromClientPoint(e.clientX, e.clientY);
      const startSquare = rightDrag.from;
      setRightDrag(null);
      if (!endSquare) return;

      if (endSquare === startSquare) {
        setUserHighlightsState((prev) => {
          const current = prev?.key === annotationKey ? prev.value : [];
          const exists = current.includes(endSquare);
          const next = exists ? current.filter((s) => s !== endSquare) : [...current, endSquare];
          return { key: annotationKey, value: next };
        });
      } else {
        setUserArrowsState((prev) => {
          const current = prev?.key === annotationKey ? prev.value : [];
          const exists = current.some((a) => a.from === startSquare && a.to === endSquare);
          const next = exists
            ? current.filter((a) => !(a.from === startSquare && a.to === endSquare))
            : [...current, { from: startSquare, to: endSquare, color: USER_ARROW_COLOR }];
          return { key: annotationKey, value: next };
        });
      }
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [rightDrag, getSquareFromClientPoint, annotationKey]);

  // Handle piece dragging validity
  const isDraggablePiece = useCallback(
    (args: { piece: string }) => {
      const chess = getPlayableChess();
      return Boolean(chess && args.piece.startsWith(chess.turn()));
    },
    []
  );

  const onPieceDragBegin = useCallback(
    (piece: string, sourceSquare: Square) => {
      const chess = getPlayableChess();
      if (!chess || !piece.startsWith(chess.turn())) return;
      setSelectedSquare(null);
      setDraggedSquare(sourceSquare);
    },
    [setSelectedSquare, setDraggedSquare]
  );

  const onPieceDragEnd = useCallback(() => {
    setDraggedSquare(null);
  }, [setDraggedSquare]);

  const onPromotionCheck = useCallback(
    (sourceSquare: Square, targetSquare: Square, piece: string) => {
      if (piece[1] !== 'P') return false;
      const chess = getPlayableChess();
      if (!chess || piece[0] !== chess.turn()) return false;

      const isPromo = chess
        .moves({ square: sourceSquare, verbose: true })
        .some((m) => m.to === targetSquare && m.isPromotion());

      if (isPromo) {
        setPendingPromotion({ from: sourceSquare, to: targetSquare });
        setDraggedSquare(null);
        setSelectedSquare(null);
      }
      return isPromo;
    },
    [setPendingPromotion, setDraggedSquare, setSelectedSquare]
  );

  const onPromotionPieceSelect = useCallback(
    (piece?: PromotionPieceOption) => {
      const promotion = pendingPromotion;
      setPendingPromotion(null);
      setSelectedSquare(null);
      setDraggedSquare(null);

      if (!piece || !promotion) {
        return false;
      }

      const chess = getPlayableChess();
      if (!chess) return false;

      try {
        const move = chess.move({
          from: promotion.from,
          to: promotion.to,
          promotion: piece[1].toLowerCase(),
        });
        onLiveMove?.(move.lan);
        return true;
      } catch {
        return false;
      }
    },
    [pendingPromotion, onLiveMove, setPendingPromotion, setSelectedSquare, setDraggedSquare]
  );

  const onSquareClick = useCallback(
    (square: Square) => {
      const chess = getPlayableChess();
      if (!chess) {
        setSelectedSquare(null);
        return;
      }

      if (selectedSquare) {
        if (square === selectedSquare) {
          setSelectedSquare(null);
          return;
        }

        const legalMoves = chess.moves({ square: selectedSquare, verbose: true });
        const matchingMoves = legalMoves.filter((m) => m.to === square);

        if (matchingMoves.length > 0) {
          if (matchingMoves[0].isPromotion()) {
            setPendingPromotion({ from: selectedSquare, to: square });
            setSelectedSquare(null);
            return;
          }

          setSelectedSquare(null);
          onLiveMove?.(matchingMoves[0].lan);
          return;
        }
      }

      const clickedPiece = chess.get(square);
      if (clickedPiece && clickedPiece.color === chess.turn()) {
        setSelectedSquare(square);
      } else {
        setSelectedSquare(null);
      }
    },
    [selectedSquare, onLiveMove, setPendingPromotion, setSelectedSquare]
  );

  // The board's built-in picker passes the chosen promotion piece (e.g. "wN")
  const onPieceDrop = useCallback(
    (sourceSquare: string, targetSquare: string, piece: string) => {
      setDraggedSquare(null);
      setSelectedSquare(null);
      const chess = getPlayableChess();
      if (!chess) {
        return false;
      }

      try {
        const move = chess.move({
          from: sourceSquare as Square,
          to: targetSquare as Square,
          promotion: piece[1].toLowerCase(),
        });
        onLiveMove?.(move.lan);
        return true;
      } catch {
        return false; // illegal move
      }
    },
    [onLiveMove, setDraggedSquare, setSelectedSquare]
  );

  // Derive verbose chess.js history for the reviewed PGN (supports custom starting FENs)
  const reviewHistory = useMemo(() => {
    const sourcePgn = analysisResult?.pgn;
    if (!sourcePgn) return [];
    try {
      const chess = new Chess();
      chess.loadPgn(sourcePgn.trim());
      return chess.history({ verbose: true });
    } catch {
      return [];
    }
  }, [analysisResult]);

  // Compute captured pieces up to the displayed position and board material advantage
  const material = useMemo(() => {
    const history =
      gameMode === 'play'
        ? currentMoveIndex >= 0 && liveMoves.length > 0
          ? liveChess.history({ verbose: true }).slice(0, currentMoveIndex + 1)
          : []
        : currentMoveIndex >= 0
        ? reviewHistory.slice(0, currentMoveIndex + 1)
        : [];
    return computeMaterialSummary(boardFen, history);
  }, [gameMode, currentMoveIndex, liveMoves.length, liveChess, reviewHistory, boardFen]);

  // Derive display names for White and Black bars
  const playerNames = useMemo(() => {
    if (gameMode === 'play') {
      if (playOpponent === 'coach') {
        return playerColor === 'b'
          ? { w: 'Coach', b: 'You' }
          : { w: 'You', b: 'Coach' };
      }
      return { w: 'White', b: 'Black' };
    }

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
  }, [gameMode, playOpponent, playerColor, analysisResult, pgn]);

  const topSide: Color = boardOrientation === 'white' ? 'b' : 'w';
  const bottomSide: Color = boardOrientation === 'white' ? 'w' : 'b';

  return (
    <div className="w-full max-w-[480px] lg:max-w-[min(480px,calc(100vh-18.5rem))] mx-auto flex flex-col gap-2">
      <CapturedPiecesBar
        side={topSide}
        playerName={playerNames[topSide]}
        captured={topSide === 'w' ? material.capturedByWhite : material.capturedByBlack}
        advantage={topSide === 'w' ? material.whiteAdvantage : material.blackAdvantage}
      />

      <div
        ref={boardWrapperRef}
        onMouseDownCapture={handleBoardMouseDownCapture}
        onContextMenu={(e) => e.preventDefault()}
        className="chess-board-wrapper w-full"
      >
        <SquareBadgeContext.Provider value={squareBadges}>
          <Chessboard
            id="checkmate-ai-board"
            position={boardFen}
            boardOrientation={boardOrientation}
            areArrowsAllowed={false}
            customSquare={CustomSquare as CustomSquareRenderer}
            customSquareStyles={squareStyles}
            customLightSquareStyle={BOARD_COLORS.lightSquareStyle}
            customDarkSquareStyle={BOARD_COLORS.darkSquareStyle}
            customBoardStyle={{
              borderRadius: '8px',
              boxShadow: '0 8px 32px rgba(0,0,0,0.5)',
            }}
            isDraggablePiece={isDraggablePiece}
            onPieceDragBegin={onPieceDragBegin}
            onPieceDragEnd={onPieceDragEnd}
            onPieceDrop={onPieceDrop}
            onSquareClick={onSquareClick}
            onPromotionCheck={onPromotionCheck}
            showPromotionDialog={Boolean(pendingPromotion)}
            promotionToSquare={pendingPromotion?.to ?? null}
            onPromotionPieceSelect={onPromotionPieceSelect}
            promotionDialogVariant={
              (boardOrientation === 'white' && pendingPromotion?.to[1] === '8') ||
              (boardOrientation === 'black' && pendingPromotion?.to[1] === '1')
                ? 'vertical'
                : 'modal'
            }
            animationDuration={200}
          />
        </SquareBadgeContext.Provider>

        {renderedArrows.length > 0 && (
          <svg
            viewBox="0 0 800 800"
            className="absolute inset-0 w-full h-full z-30"
            style={{ pointerEvents: 'none' }}
            aria-hidden="true"
            data-testid="board-arrows-svg"
          >
            {renderedArrows.map(({ arrow, isPreview }) => {
              const geom = buildArrowGeometry(arrow.from, arrow.to, boardOrientation);
              return (
                <g
                  key={`${isPreview ? 'preview' : arrow.color}-${arrow.from}-${arrow.to}`}
                  opacity={isPreview ? 0.55 : 0.84}
                >
                  <path
                    d={geom.shaftPath}
                    fill="none"
                    stroke={arrow.color}
                    strokeWidth={18}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  <polygon points={geom.arrowheadPoints} fill={arrow.color} />
                </g>
              );
            })}
          </svg>
        )}
      </div>

      <CapturedPiecesBar
        side={bottomSide}
        playerName={playerNames[bottomSide]}
        captured={bottomSide === 'w' ? material.capturedByWhite : material.capturedByBlack}
        advantage={bottomSide === 'w' ? material.whiteAdvantage : material.blackAdvantage}
      />
    </div>
  );
}
