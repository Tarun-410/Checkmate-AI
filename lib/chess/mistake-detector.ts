// ============================================================
// Mistake Detector — 11-tier move classification by expected-points
// drop (0..1), Lichess-style weighted + harmonic accuracy, and rating estimate
// ============================================================
import type { ChessMove, GameMistake, MistakeType } from '@/types';

/**
 * Move Classification Priority Order & Expected-Points Drop Thresholds (0 to 1)
 *
 * Expected points for a side = win probability in [0, 1] from Stockfish eval.
 * Drop (`epLoss = max(0, epBefore - epAfter)`) measures how much expected score
 * the move lost compared to Stockfish's best move.
 *
 * Every analyzed move receives exactly ONE rating in this strict priority order:
 *
 * 1. BOOK (`book`): Position after the move exists in the local CC0
 *    lichess-org/chess-openings dataset (excludes terminal checkmate lines).
 * 2. MISS (`miss`): Opponent's immediately preceding move was a `mistake` or `blunder`,
 *    this move is not the engine's #1 choice, loses >= MISS_MIN_EP_LOSS (0.10) vs best,
 *    and leaves the mover at >= MISS_MIN_EP_AFTER (0.35) rather than collapsing into a lost game.
 * 3. BLUNDER (`blunder`): epLoss > BLUNDER_MAX_EP_LOSS (0.20).
 * 4. MISTAKE (`mistake`): INACCURACY_MAX_EP_LOSS (0.10) < epLoss <= MISTAKE_MAX_EP_LOSS (0.20).
 * 5. INACCURACY (`inaccuracy`): GOOD_MAX_EP_LOSS (0.05) < epLoss <= INACCURACY_MAX_EP_LOSS (0.10).
 * 6. BRILLIANT (`brilliant`): Sound non-pawn, non-king piece sacrifice
 *    (>= BRILLIANT_MIN_SACRIFICE_MATERIAL = 2 points offered to legal capture on target),
 *    with epLoss <= BRILLIANT_MAX_EP_LOSS (0.02), moverEvalAfter >= -50 cp, and
 *    moverEvalBefore < 700 cp.
 * 7. GREAT (`great`): Top engine choice (`isEngineChoice`) that is NOT a forced
 *    move (`legalMovesCount <= 1` or `inCheckBefore && legalMovesCount <= 2`) and NOT a
 *    simple recapture (`isSimpleRecapture`), where MultiPV 2 shows the second-best move
 *    loses >= GREAT_MIN_EP_GAP (0.20 expected points), with moverEvalAfter >= -100 cp
 *    and moverEvalBefore < 500 cp.
 * 8. BEST (`best`): Top engine choice (`isEngineChoice`) that is NOT strictly forced
 *    (`legalMovesCount > 1`), NOT an already-decided mop-up move
 *    (`|moverEvalBefore| < 700` cp unless checkmate), and NOT an obvious same-square
 *    recapture (`isSimpleRecapture` with `onlyMoveEpGap >= 0.08` or missing).
 * 9. TRICKY (`tricky`): Not top engine choice, small loss (TRICKY_MIN_EP_LOSS = 0.005 <=
 *    epLoss <= GOOD_MAX_EP_LOSS = 0.05), opponent has only one good reply (MultiPV 2 on `after`
 *    has gap >= TRICKY_MIN_OPPONENT_EP_GAP = 0.15), moverEvalAfter >= -250 cp, and
 *    moverEvalBefore < 700 cp.
 * 10. EXCELLENT (`excellent`): Not top engine choice with epLoss <= EXCELLENT_MAX_EP_LOSS (0.02),
 *     or top engine choice excluded from `best` as an obvious recapture / mop-up move.
 * 11. GOOD (`good`): EXCELLENT_MAX_EP_LOSS (0.02) < epLoss <= GOOD_MAX_EP_LOSS (0.05),
 *     or a strictly forced single legal move (`legalMovesCount <= 1`).
 */
export const MISTAKE_THRESHOLDS = {
  EXCELLENT_MAX_EP_LOSS: 0.02,
  GOOD_MAX_EP_LOSS: 0.05,
  INACCURACY_MAX_EP_LOSS: 0.10,
  MISTAKE_MAX_EP_LOSS: 0.20,
  MISS_MIN_EP_LOSS: 0.10,
  MISS_MIN_EP_AFTER: 0.35,
  TRICKY_MIN_EP_LOSS: 0.005,
  TRICKY_MIN_OPPONENT_EP_GAP: 0.15,
  TRICKY_MIN_EVAL_AFTER: -250,
  TRICKY_MAX_EVAL_BEFORE: 700,
  BRILLIANT_MAX_EP_LOSS: 0.02,
  BRILLIANT_MIN_EVAL_AFTER: -50,
  BRILLIANT_MAX_EVAL_BEFORE: 700,
  BRILLIANT_MIN_SACRIFICE_MATERIAL: 2,
  GREAT_MIN_EP_GAP: 0.20,
  GREAT_MIN_EVAL_AFTER: -100,
  GREAT_MAX_EVAL_BEFORE: 500,
  BEST_MAX_ABS_EVAL_BEFORE: 700,
  RECAPTURE_OBVIOUS_EP_GAP: 0.08,
} as const;

export const MIN_MOVES_PER_SIDE_FOR_RATING = 10;
export const DEFAULT_PLAYER_RATING = 1500;

export interface RatingContext {
  whiteElo?: number | null;
  blackElo?: number | null;
}

/**
 * Expected points in [0, 1] for White at a centipawn evaluation, scaled by player rating.
 * At the neutral 1500 default, `ratingScale = 1.0`, matching the standard 0.00368208 slope.
 * Higher-rated players convert smaller edges (steeper curve); lower-rated games flatten.
 */
export function expectedPointsWhite(
  centipawns: number,
  playerRating?: number | null
): number {
  if (centipawns >= 9000) return 1;
  if (centipawns <= -9000) return 0;
  const elo = Math.max(400, Math.min(2800, playerRating ?? DEFAULT_PLAYER_RATING));
  const ratingScale = 0.55 + 0.45 * ((elo - 400) / 1100);
  const k = 0.00368208 * ratingScale;
  const cp = Math.max(-1500, Math.min(1500, centipawns));
  return 1 / (1 + Math.exp(-k * cp));
}

export function expectedPointsFor(
  centipawns: number,
  color: 'w' | 'b',
  ratingsOrElo?: RatingContext | number | null
): number {
  const playerRating =
    typeof ratingsOrElo === 'number' || ratingsOrElo == null
      ? ratingsOrElo
      : color === 'w'
      ? ratingsOrElo.whiteElo
      : ratingsOrElo.blackElo;
  const whiteEp = expectedPointsWhite(centipawns, playerRating);
  return color === 'w' ? whiteEp : 1 - whiteEp;
}

export interface MoveClassificationInput {
  evalSwing: number;
  expectedPointsLoss?: number;
  expectedPointsAfter?: number;
  isEngineChoice?: boolean;
  moverEvalBefore?: number;
  moverEvalAfter?: number;
  onlyMoveEpGap?: number | null;
  opponentOnlyMoveEpGap?: number | null;
  isSoundPieceSacrifice?: boolean;
  isBook?: boolean;
  opponentJustErred?: boolean;
  legalMovesCount?: number;
  inCheckBefore?: boolean;
  isSimpleRecapture?: boolean;
  isCheckmate?: boolean;
}

/**
 * Classify a move strictly according to expected-points drop and documented priority order.
 * Accepts either a full MoveClassificationInput object or legacy (evalSwing, isEngineChoice).
 */
export function classifyMove(
  input: number | MoveClassificationInput,
  legacyIsEngineChoice = false
): MistakeType {
  const {
    evalSwing,
    expectedPointsLoss,
    expectedPointsAfter,
    isEngineChoice = false,
    moverEvalBefore = 0,
    moverEvalAfter = 0,
    onlyMoveEpGap = null,
    opponentOnlyMoveEpGap = null,
    isSoundPieceSacrifice = false,
    isBook = false,
    opponentJustErred = false,
    legalMovesCount,
    inCheckBefore = false,
    isSimpleRecapture = false,
    isCheckmate = false,
  } =
    typeof input === 'number'
      ? { evalSwing: input, isEngineChoice: legacyIsEngineChoice }
      : input;

  // Fallback for legacy callers passing centipawn swing without precomputed EP loss
  const epLoss =
    expectedPointsLoss !== undefined
      ? Math.max(0, expectedPointsLoss)
      : Math.max(0, 0.5 - expectedPointsWhite(evalSwing));
  const epAfter =
    expectedPointsAfter !== undefined
      ? expectedPointsAfter
      : expectedPointsWhite(moverEvalAfter);

  const isStrictlyForced = legalMovesCount !== undefined && legalMovesCount <= 1;
  const isForcedEscape =
    isStrictlyForced || (inCheckBefore && legalMovesCount !== undefined && legalMovesCount <= 2);

  // 1. Opening book
  if (isBook) return 'book';

  // 2. Miss (failed to capitalize on opponent's mistake/blunder without collapsing)
  if (
    opponentJustErred &&
    !isEngineChoice &&
    epLoss >= MISTAKE_THRESHOLDS.MISS_MIN_EP_LOSS &&
    epAfter >= MISTAKE_THRESHOLDS.MISS_MIN_EP_AFTER
  ) {
    return 'miss';
  }

  // 3-5. Blunder / Mistake / Inaccuracy (by expected-points drop)
  if (epLoss > MISTAKE_THRESHOLDS.MISTAKE_MAX_EP_LOSS) return 'blunder';
  if (epLoss > MISTAKE_THRESHOLDS.INACCURACY_MAX_EP_LOSS) return 'mistake';
  if (epLoss > MISTAKE_THRESHOLDS.GOOD_MAX_EP_LOSS) return 'inaccuracy';

  // 6. Brilliant
  if (
    isSoundPieceSacrifice &&
    (isEngineChoice || epLoss <= MISTAKE_THRESHOLDS.BRILLIANT_MAX_EP_LOSS) &&
    moverEvalAfter >= MISTAKE_THRESHOLDS.BRILLIANT_MIN_EVAL_AFTER &&
    moverEvalBefore < MISTAKE_THRESHOLDS.BRILLIANT_MAX_EVAL_BEFORE
  ) {
    return 'brilliant';
  }

  // 7. Great (critical only-move via MultiPV 2; never forced moves or simple recaptures)
  if (
    isEngineChoice &&
    !isForcedEscape &&
    !isSimpleRecapture &&
    onlyMoveEpGap !== null &&
    onlyMoveEpGap >= MISTAKE_THRESHOLDS.GREAT_MIN_EP_GAP &&
    moverEvalAfter >= MISTAKE_THRESHOLDS.GREAT_MIN_EVAL_AFTER &&
    moverEvalBefore < MISTAKE_THRESHOLDS.GREAT_MAX_EVAL_BEFORE
  ) {
    return 'great';
  }

  // 8. Best (top engine move excluding strictly forced moves, decided mop-ups, and obvious recaptures)
  const isObviousRecapture =
    isSimpleRecapture &&
    (onlyMoveEpGap === null || onlyMoveEpGap >= MISTAKE_THRESHOLDS.RECAPTURE_OBVIOUS_EP_GAP);
  if (
    isEngineChoice &&
    !isStrictlyForced &&
    !isObviousRecapture &&
    (Math.abs(moverEvalBefore) < MISTAKE_THRESHOLDS.BEST_MAX_ABS_EVAL_BEFORE || isCheckmate)
  ) {
    return 'best';
  }

  // 9. Tricky (small loss that leaves opponent with only one good reply via MultiPV 2)
  if (
    !isStrictlyForced &&
    epLoss >= MISTAKE_THRESHOLDS.TRICKY_MIN_EP_LOSS &&
    opponentOnlyMoveEpGap !== null &&
    opponentOnlyMoveEpGap >= MISTAKE_THRESHOLDS.TRICKY_MIN_OPPONENT_EP_GAP &&
    moverEvalAfter >= MISTAKE_THRESHOLDS.TRICKY_MIN_EVAL_AFTER &&
    moverEvalBefore < MISTAKE_THRESHOLDS.TRICKY_MAX_EVAL_BEFORE
  ) {
    return 'tricky';
  }

  // 10-11. Excellent (<= 0.02) / Good (<= 0.05 or strictly forced single legal move)
  if (isStrictlyForced) return 'good';
  if (epLoss <= MISTAKE_THRESHOLDS.EXCELLENT_MAX_EP_LOSS) return 'excellent';
  return 'good';
}

/**
 * Filter moves to only the significant mistakes (blunders, misses, mistakes, inaccuracies)
 * Limit to most impactful ones to avoid overwhelming the user
 */
export function filterSignificantMistakes(moves: ChessMove[]): ChessMove[] {
  return moves.filter(
    (m) =>
      m.mistakeType === 'blunder' ||
      m.mistakeType === 'miss' ||
      m.mistakeType === 'mistake' ||
      m.mistakeType === 'inaccuracy'
  );
}

function moveAccuracyScore(move: ChessMove, ratings?: RatingContext): number {
  const epLoss = Math.max(
    0,
    expectedPointsFor(move.evalBefore, move.color, ratings) -
      expectedPointsFor(move.evalAfter, move.color, ratings)
  );
  const winPercentDrop = epLoss * 100;
  const raw = 103.1668 * Math.exp(-0.04354 * winPercentDrop) - 3.1669;
  return Math.max(0, Math.min(100, raw));
}

function stdDev(values: number[]): number {
  if (values.length <= 1) return 0;
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  const variance = values.reduce((sum, v) => sum + (v - mean) ** 2, 0) / values.length;
  return Math.sqrt(variance);
}

function averageKnownRating(ratings?: RatingContext): number {
  const values = [ratings?.whiteElo, ratings?.blackElo].filter(
    (v): v is number => typeof v === 'number' && Number.isFinite(v)
  );
  if (values.length === 0) return DEFAULT_PLAYER_RATING;
  return values.reduce((a, b) => a + b, 0) / values.length;
}

/**
 * Lichess-style accuracy (0-100): averages a volatility-weighted mean and
 * a harmonic mean of per-move accuracies so blunders weigh heavily.
 */
export function calculateAccuracy(moves: ChessMove[], ratings?: RatingContext): number {
  if (moves.length === 0) return 0;

  const accuracies = moves.map((m) => moveAccuracyScore(m, ratings));
  const avgElo = averageKnownRating(ratings);
  const whiteWinPercents = moves.map((m) => expectedPointsWhite(m.evalBefore, avgElo) * 100);
  const windowSize = Math.max(2, Math.min(8, Math.ceil(moves.length / 6)));

  let weightedSum = 0;
  let weightTotal = 0;
  let harmonicReciprocalSum = 0;

  for (let i = 0; i < moves.length; i++) {
    const start = Math.max(0, i - Math.floor(windowSize / 2));
    const end = Math.min(moves.length, start + windowSize);
    const windowStd = stdDev(whiteWinPercents.slice(start, end));
    const weight = Math.max(0.5, Math.min(12, windowStd));

    weightedSum += accuracies[i] * weight;
    weightTotal += weight;
    harmonicReciprocalSum += 1 / Math.max(1, accuracies[i]);
  }

  const weightedMean = weightTotal > 0 ? weightedSum / weightTotal : 0;
  const harmonicMean = moves.length / harmonicReciprocalSum;
  return Math.round((weightedMean + harmonicMean) / 2);
}

/**
 * Estimated rating for a side based on Lichess-style accuracy and error density.
 * When PGN WhiteElo/BlackElo is provided, starts from that rating and adjusts by
 * performance vs expected accuracy at that Elo. Without a PGN rating, uses a
 * neutral performance curve (labeled as a rough estimate in the UI).
 * Returns null ("-") when either side has fewer than 10 moves.
 */
export function estimateSideRating(
  moves: ChessMove[],
  color: 'w' | 'b',
  ratings?: RatingContext
): number | null {
  const whiteMoves = moves.filter((m) => m.color === 'w');
  const blackMoves = moves.filter((m) => m.color === 'b');
  if (
    whiteMoves.length < MIN_MOVES_PER_SIDE_FOR_RATING ||
    blackMoves.length < MIN_MOVES_PER_SIDE_FOR_RATING
  ) {
    return null;
  }

  const sideMoves = color === 'w' ? whiteMoves : blackMoves;
  const n = sideMoves.length;
  const accuracy = calculateAccuracy(sideMoves, ratings);

  const blunders = sideMoves.filter((m) => m.mistakeType === 'blunder').length;
  const misses = sideMoves.filter((m) => m.mistakeType === 'miss').length;
  const mistakes = sideMoves.filter((m) => m.mistakeType === 'mistake').length;
  const inaccuracies = sideMoves.filter((m) => m.mistakeType === 'inaccuracy').length;

  const knownElo = color === 'w' ? ratings?.whiteElo : ratings?.blackElo;

  if (knownElo != null && Number.isFinite(knownElo)) {
    const clampedElo = Math.max(400, Math.min(2800, knownElo));
    const expectedAcc = Math.max(40, Math.min(96, 42 + ((clampedElo - 400) / 2400) * 53));
    const accDelta = (accuracy - expectedAcc) * 12;
    const errorDrag = Math.min(
      450,
      ((blunders + misses + 0.5 * mistakes) / n) * 1200 + (inaccuracies / n) * 150
    );
    const adjustment = Math.max(-600, Math.min(500, accDelta - errorDrag));
    const rounded = Math.round((knownElo + adjustment) / 50) * 50;
    return Math.max(300, Math.min(3000, rounded));
  }

  const baseRating = 150 + Math.pow(Math.max(0, accuracy) / 100, 2.1) * 2350;
  const errorDensity = (blunders + misses + 0.5 * mistakes) / n;
  const inaccuracyDensity = inaccuracies / n;
  const penalty = Math.min(900, errorDensity * 1800 + inaccuracyDensity * 250);

  const raw = baseRating - penalty;
  const rounded = Math.round(raw / 50) * 50;
  return Math.max(300, Math.min(3000, rounded));
}

/** Moves worth explaining, with the position they were played from. */
export function extractMistakes(moves: ChessMove[]): Omit<GameMistake, 'aiExplanation'>[] {
  return moves.flatMap((move, ply) =>
    ['blunder', 'miss', 'mistake', 'inaccuracy'].includes(move.mistakeType)
      ? [
          {
            ply,
            moveNumber: move.moveNumber,
            moveSan: move.san,
            mistakeType: move.mistakeType,
            evalBefore: move.evalBefore,
            evalAfter: move.evalAfter,
            evalSwing: move.evalSwing,
            bestMoveSan: move.bestMoveSan,
            positionFen: move.fenBefore,
          },
        ]
      : []
  );
}

/**
 * Get a human-readable symbol for a move rating
 */
export function getMistakeLabel(type: MistakeType): string {
  switch (type) {
    case 'blunder':
      return '??';
    case 'mistake':
      return '?';
    case 'inaccuracy':
      return '?!';
    case 'miss':
      return '×';
    case 'tricky':
      return '!?';
    case 'book':
      return '📖';
    case 'great':
      return '!';
    case 'brilliant':
      return '!!';
    case 'best':
      return '★';
    case 'excellent':
      return '👍';
    case 'good':
      return '✓';
    default:
      return '';
  }
}

/**
 * Format centipawn value to human-readable string
 * e.g. 150 → "+1.5", -300 → "-3.0", 0 → "0.0"
 */
export function formatEval(centipawns: number, isMate?: number): string {
  if (isMate !== undefined) {
    return isMate > 0 ? `M${isMate}` : `-M${Math.abs(isMate)}`;
  }
  if (Math.abs(centipawns) >= 9000) {
    const moves = 10000 - Math.abs(centipawns);
    return `${centipawns > 0 ? '' : '-'}${moves ? `M${moves}` : '#'}`;
  }
  const pawns = centipawns / 100;
  return pawns >= 0 ? `+${pawns.toFixed(1)}` : `${pawns.toFixed(1)}`;
}
