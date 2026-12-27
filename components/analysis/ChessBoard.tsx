'use client';

import { useState, useMemo, useCallback, useEffect } from 'react';
import { Chessboard } from 'react-chessboard';
import type { PromotionPieceOption } from 'react-chessboard/dist/chessboard/types';
import { Chess } from 'chess.js';
import { useAnalysisStore } from '@/store/analysis-store';
import type { Square } from 'chess.js';
import { uciToMove } from '@/lib/chess/analyze';

// Custom board colors for dark chess theme
const BOARD_COLORS = {
  lightSquareStyle: { backgroundColor: '#b7c0d8' },
  darkSquareStyle: { backgroundColor: '#8796b0' },
};

// Mistake type → highlight color mapping
const MISTAKE_HIGHLIGHT_COLORS: Record<string, string> = {
  blunder: 'rgba(239, 68, 68, 0.45)',
  mistake: 'rgba(249, 115, 22, 0.4)',
  inaccuracy: 'rgba(234, 179, 8, 0.4)',
  good: 'rgba(34, 197, 94, 0.35)',
  brilliant: 'rgba(6, 182, 212, 0.4)',
};

const LAST_MOVE_HIGHLIGHT_STYLE = { backgroundColor: 'rgba(255, 255, 51, 0.5)' };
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

function getPlayableChess(): Chess | null {
  const state = useAnalysisStore.getState();
  if (
    state.gameMode !== 'play' ||
    !state.liveGameStarted ||
    state.liveIsAnalyzingMove ||
    state.currentMoveIndex !== state.liveMoves.length - 1
  ) {
    return null;
  }

  try {
    const chess = new Chess(state.liveCurrentFen);
    if (chess.isGameOver() || chess.turn() !== 'w') return null;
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
    liveCurrentFen,
    liveMoves,
    liveGameStarted,
    liveIsAnalyzingMove,
    livePendingMove,
    liveGameId,
  } = useAnalysisStore();

  const [selectedSquare, setSelectedSquare] = useState<Square | null>(null);
  const [draggedSquare, setDraggedSquare] = useState<Square | null>(null);
  const [pendingPromotion, setPendingPromotion] = useState<{ from: Square; to: Square } | null>(
    null
  );

  // Clear selection/promotion state on move, restart, navigation, or mode change
  useEffect(() => {
    setSelectedSquare(null);
    setDraggedSquare(null);
    setPendingPromotion(null);
  }, [gameMode, liveGameStarted, liveCurrentFen, currentMoveIndex, liveGameId]);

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

  // Compute square highlights: last move + legal move hints in play mode, mistake/last move in review mode
  const squareStyles = useMemo(() => {
    if (gameMode === 'play') {
      const styles: Record<string, Record<string, string | number>> = {};

      const lastMove = livePendingMove
        ? livePendingMove
        : currentMoveIndex >= 0 && liveMoves[currentMoveIndex]
        ? uciToMove(liveMoves[currentMoveIndex].uci)
        : null;

      if (lastMove) {
        styles[lastMove.from] = { ...LAST_MOVE_HIGHLIGHT_STYLE };
        styles[lastMove.to] = { ...LAST_MOVE_HIGHLIGHT_STYLE };
      }

      const activeSquare = draggedSquare ?? selectedSquare;
      if (
        !activeSquare ||
        !liveGameStarted ||
        liveIsAnalyzingMove ||
        currentMoveIndex !== liveMoves.length - 1
      ) {
        return styles;
      }

      try {
        const chess = new Chess(liveCurrentFen);
        if (chess.isGameOver() || chess.turn() !== 'w') return styles;
        const piece = chess.get(activeSquare);
        if (!piece || piece.color !== 'w') return styles;

        styles[activeSquare] = SELECTED_SQUARE_STYLE;

        for (const move of chess.moves({ square: activeSquare, verbose: true })) {
          const hasPiece = Boolean(chess.get(move.to));
          styles[move.to] = {
            ...styles[move.to],
            ...(hasPiece ? CAPTURE_MOVE_HINT_STYLE : EMPTY_MOVE_HINT_STYLE),
          };
        }
        return styles;
      } catch {
        return styles;
      }
    }

    if (!analysisResult || currentMoveIndex < 0) return {};

    const currentMove = analysisResult.moves[currentMoveIndex];
    if (!currentMove) return {};

    const { from, to } = uciToMove(currentMove.uci);
    const mistakeType = currentMove.mistakeType;
    const mistakeColor =
      mistakeType !== 'best' && mistakeType !== 'good'
        ? MISTAKE_HIGHLIGHT_COLORS[mistakeType]
        : undefined;

    if (mistakeColor) {
      return {
        [to]: { backgroundColor: mistakeColor },
        [from]: { backgroundColor: mistakeColor.replace(/0\.\d+\)/, '0.2)') },
      };
    }

    return {
      [from]: LAST_MOVE_HIGHLIGHT_STYLE,
      [to]: LAST_MOVE_HIGHLIGHT_STYLE,
    };
  }, [
    gameMode,
    draggedSquare,
    selectedSquare,
    liveGameStarted,
    liveIsAnalyzingMove,
    livePendingMove,
    currentMoveIndex,
    liveMoves,
    liveCurrentFen,
    analysisResult,
  ]);

  // Arrow showing what Stockfish would have played instead
  const boardArrows = useMemo(() => {
    const moves = gameMode === 'play' ? liveMoves : analysisResult?.moves;
    const move = moves?.[currentMoveIndex];
    if (!showSuggestions || !move?.bestMove || move.mistakeType === 'best') return [];
    const { from, to } = uciToMove(move.bestMove);
    return [[from as Square, to as Square]];
  }, [gameMode, liveMoves, analysisResult, currentMoveIndex, showSuggestions]);

  // Handle piece dragging validity
  const isDraggablePiece = useCallback(
    (args: { piece: string }) => {
      const chess = getPlayableChess();
      return Boolean(chess && args.piece.startsWith('w'));
    },
    []
  );

  const onPieceDragBegin = useCallback((piece: string, sourceSquare: Square) => {
    const chess = getPlayableChess();
    if (!chess || !piece.startsWith('w')) return;
    setSelectedSquare(null);
    setDraggedSquare(sourceSquare);
  }, []);

  const onPieceDragEnd = useCallback(() => {
    setDraggedSquare(null);
  }, []);

  const onPromotionCheck = useCallback(
    (sourceSquare: Square, targetSquare: Square, piece: string) => {
      if (piece !== 'wP') return false;
      const chess = getPlayableChess();
      if (!chess) return false;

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
    []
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
    [pendingPromotion, onLiveMove]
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
      if (clickedPiece && clickedPiece.color === 'w') {
        setSelectedSquare(square);
      } else {
        setSelectedSquare(null);
      }
    },
    [selectedSquare, onLiveMove]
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
    [onLiveMove]
  );

  return (
    <div className="chess-board-wrapper w-full max-w-[480px] mx-auto">
      <Chessboard
        id="checkmate-ai-board"
        position={boardFen}
        boardOrientation="white"
        areArrowsAllowed={false}
        customSquareStyles={squareStyles}
        customArrows={boardArrows}
        customArrowColor="#22c55e"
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
        promotionDialogVariant="vertical"
        animationDuration={200}
      />
    </div>
  );
}
