// Browser-side Stockfish (Web Worker, UCI protocol).
import { Chess } from 'chess.js';

export const MATE_SCORE = 10000;
export const ANALYSIS_DEPTH = 14;

export interface Evaluation {
  score: number; // centipawns from White's perspective; mate is ±(MATE_SCORE - moves)
  bestMove: string | null; // UCI, null when the game is over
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

function search(fen: string, depth: number, skill: number): Promise<Evaluation> {
  return new Promise((resolve, reject) => {
    const engine = getWorker();
    const sign = fen.split(' ')[1] === 'w' ? 1 : -1; // UCI scores are for the side to move
    let score = 0;

    const fail = () => {
      clearTimeout(timer);
      engine.terminate();
      worker = null; // next call starts a fresh engine
      reject(new Error('The chess engine failed to respond. Please try again.'));
    };
    const timer = setTimeout(fail, 60_000);
    engine.onerror = fail;
    engine.onmessage = ({ data }: MessageEvent<string>) => {
      const match = /^info .*\bscore (cp|mate) (-?\d+)(?! (?:lower|upper)bound)\b/.exec(data);
      if (match) {
        const value = Number(match[2]);
        score =
          sign *
          (match[1] === 'cp' ? value : Math.sign(value) * (MATE_SCORE - Math.abs(value)));
      }
      if (data.startsWith('bestmove')) {
        clearTimeout(timer);
        const best = data.split(' ')[1];
        resolve({ score, bestMove: best === '(none)' ? null : best });
      }
    };

    engine.postMessage(`setoption name Skill Level value ${skill}`);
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

/** Full-strength evaluation. Cached, so a position never changes its score. */
export async function evaluatePosition(fen: string): Promise<Evaluation> {
  const chess = new Chess(fen);
  if (chess.isCheckmate()) {
    return { score: chess.turn() === 'w' ? -MATE_SCORE : MATE_SCORE, bestMove: null };
  }
  if (chess.isDraw()) return { score: 0, bestMove: null };

  const cached = cache.get(fen);
  if (cached) return cached;
  const result = await enqueue(() => search(fen, ANALYSIS_DEPTH, 20));
  cache.set(fen, result);
  return result;
}

/** A deliberately weakened move for the opponent bot. */
export function chooseBotMove(fen: string, skill: number, depth: number): Promise<Evaluation> {
  return enqueue(() => search(fen, depth, skill));
}
