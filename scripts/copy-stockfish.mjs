// Copies the single-threaded "lite" Stockfish build into public/ so the browser can load it.
import { copyFileSync, mkdirSync } from 'node:fs';

mkdirSync('public/stockfish', { recursive: true });
for (const file of ['stockfish-18-lite-single.js', 'stockfish-18-lite-single.wasm']) {
  copyFileSync(`node_modules/stockfish/bin/${file}`, `public/stockfish/${file}`);
}
