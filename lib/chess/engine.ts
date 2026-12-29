// Browser-side Stockfish (Web Worker, UCI protocol).
import { Chess } from 'chess.js';

export const MATE_SCORE = 10000;
export const ANALYSIS_DEPTH = 14;

export interface Evaluation {
  score: number; // centipawns from White's perspective; mate is ±(MATE_SCORE - moves)
  bestMove: string | null; // UCI, null when the game is over
  secondBestScore?: number | null; // White's-perspective centipawns for MultiPV 2
  secondBestMove?: string | null; // UCI of second-best move
}

let worker: Worker | null = null;
let queue: Promise<unknown> = Promise.resolve();
const cache = new Map<string, Evaluation>();

function getWorker(): Worker {
  if (!worker) {
    worker = new Worker('/stockfish/stockfish-18-lite-single.js');
    worker.postMessage('uci');
  }
  return worker;
}

function search(fen: string, depth: number, skill: number, multiPv = 1): Promise<Evaluation> {
  return new Promise((resolve, reject) => {
    const engine = getWorker();
    const sign = fen.split(' ')[1] === 'w' ? 1 : -1; // UCI scores are for the side to move
    const pvLines = new Map<number, { score: number; move: string | null }>();

    const fail = () => {
      clearTimeout(timer);
      engine.terminate();
      worker = null; // next call starts a fresh engine
      reject(new Error('The chess engine failed to respond. Please try again.'));
    };
    const timer = setTimeout(fail, 60_000);
    engine.onerror = fail;
    engine.onmessage = ({ data }: MessageEvent<string>) => {
      if (data.startsWith('info ') && !data.includes('lowerbound') && !data.includes('upperbound')) {
        const scoreMatch = /\bscore (cp|mate) (-?\d+)\b/.exec(data);
        if (scoreMatch) {
          const pvIdxMatch = /\bmultipv (\d+)\b/.exec(data);
          const pvIdx = pvIdxMatch ? Number(pvIdxMatch[1]) : 1;
          const value = Number(scoreMatch[2]);
          const lineScore =
            sign *
            (scoreMatch[1] === 'cp'
              ? value
              : Math.sign(value) * (MATE_SCORE - Math.abs(value)));
          const pvMovesMatch = /\bpv ([a-h][1-8][a-h][1-8][qrbn]?)/.exec(data);
          pvLines.set(pvIdx, {
            score: lineScore,
            move: pvMovesMatch ? pvMovesMatch[1] : null,
          });
        }
      }
      if (data.startsWith('bestmove')) {
        clearTimeout(timer);
        const best = data.split(' ')[1];
        const pv1 = pvLines.get(1);
        const pv2 = pvLines.get(2);
        resolve({
          score: pv1?.score ?? 0,
          bestMove: best === '(none)' ? null : best,
          secondBestScore: pv2 ? pv2.score : null,
          secondBestMove: pv2?.move ?? null,
        });
      }
    };

    engine.postMessage(`setoption name Skill Level value ${skill}`);
    engine.postMessage(`setoption name MultiPV value ${multiPv}`);
    engine.postMessage(`position fen ${fen}`);
    engine.postMessage(`go depth ${depth}`);
  });
}

/** One engine, one search at a time. */
function enqueue<T>(task: () => Promise<T>): Promise<T> {
  const result = queue.then(task);
  queue = result.catch(() => undefined);
  return result;
}

/** Full-strength MultiPV 2 evaluation. Cached, so a position never changes its score. */
export async function evaluatePosition(fen: string): Promise<Evaluation> {
  const chess = new Chess(fen);
  if (chess.isCheckmate()) {
    return {
      score: chess.turn() === 'w' ? -MATE_SCORE : MATE_SCORE,
      bestMove: null,
      secondBestScore: null,
      secondBestMove: null,
    };
  }
  if (chess.isDraw()) {
    return {
      score: 0,
      bestMove: null,
      secondBestScore: null,
      secondBestMove: null,
    };
  }

  const cached = cache.get(fen);
  if (cached) return cached;
  const result = await enqueue(() => search(fen, ANALYSIS_DEPTH, 20, 2));
  cache.set(fen, result);
  return result;
}

/** A deliberately weakened move for the opponent bot. */
export function chooseBotMove(fen: string, skill: number, depth: number): Promise<Evaluation> {
  return enqueue(() => search(fen, depth, skill, 1));
}
