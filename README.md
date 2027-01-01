# 👑 Checkmate AI

Checkmate AI is a chess analysis, live play, and AI coaching web application powered by browser-side **Stockfish 18** evaluations and LLM coaching explanations.

---

## 🚀 Features

* **🔍 PGN Game Analysis & Review**
  * Paste or drop a PGN (including custom starting `[FEN "..."]` games) and analyze in **Fast** (depth `8`) or **Deep** (depth `14`) mode with Stockfish `MultiPV 2` in your browser.
  * **11 Move Ratings & Badges**: `Brilliant`, `Great`, `Tricky`, `Book` (local CC0 Lichess openings data), `Best`, `Excellent`, `Good`, `Inaccuracy`, `Mistake`, `Miss`, and `Blunder`, plus check/checkmate king badges and Stockfish suggestion arrows.
  * **Calibrated Accuracy & Rating Estimates**: Uses expected-points drop, Lichess-style volatility-weighted + harmonic mean accuracy, `WhiteElo` / `BlackElo` PGN headers when present (or a neutral default labeled as a rough estimate when unrated).
  * **Game Review Panel**: Interactive evaluation graph, per-player accuracy, collapsible move-rating breakdown counts, coach summary, and estimated ratings, plus navigation (`Start`, `Previous`, `Next`, `End`, `Autoplay`, and `Flip board` via button or `F`).
  * **Captured Pieces & Material Bar**: Displays captured pieces (including en passant and promoted pieces) and net material advantage (`+N`) synced with board orientation.
* **♟️ Live Play Modes**
  * **Play with a friend**: Local two-player mode on one device with click-to-move, drag-and-drop, pawn promotion picker, draw by agreement, resignation, and automatic threefold repetition / stalemate / insufficient material / 50-move rule detection.
  * **Play vs Coach**: Play as White, Black, or Random against difficulty-scaled Stockfish (`Beginner` 400 to `Grandmaster` 2200).
  * **Refresh Persistence**: Active/finished live games are saved in `localStorage` and restored across page reloads; **Restart** and **New Game** clear the saved game.
* **🤖 AI Explanations & Coach Chat (Sign-In Required)**
  * Signed-in users get AI explanations for `blunder`, `miss`, `mistake`, and `inaccuracy` moves via `/api/analyze` and interactive streaming Q&A via `/api/coach` (protected with Supabase auth, per-user Postgres rate limits, and server input/size limits).
  * Signed-out users still receive full local Stockfish analysis and engine-based fallback move summaries.
* **📊 Dashboard & Saved Games**
  * Supabase email/password authentication (`/login`, `/signup`) and a protected `/dashboard` showing total analyzed games, average accuracy, blunders/mistakes per game, daily chess tips, and recent saved games that reopen in `/analysis`.

---

## 🛠️ Tech Stack

* **Framework**: [Next.js](https://nextjs.org/) 16 (App Router)
* **Language**: [TypeScript](https://www.typescriptlang.org/)
* **Styling**: [Tailwind CSS](https://tailwindcss.com/)
* **State Management**: [Zustand](https://github.com/pmndrs/zustand)
* **Chess Logic & UI**: [chess.js](https://github.com/jhlywa/chess.js), [react-chessboard](https://github.com/Clariity/react-chessboard), [Stockfish 18](https://github.com/nmrugg/stockfish.js)
* **Database & Auth**: [Supabase](https://supabase.com/) (`@supabase/supabase-js`, `@supabase/ssr`)
* **AI**: Groq or OpenAI chat completions via the `openai` SDK
* **Testing**: [Vitest](https://vitest.dev/)

---

## ⚙️ Setup

### Prerequisites

* Node.js `20.9+`
* npm
* A Supabase project (for authentication, saved games, and per-user AI rate limiting)

### Installation

1. **Clone and install dependencies:**
   ```bash
   git clone https://github.com/Tarun-410/Checkmate-AI.git
   cd Checkmate-AI
   npm install
   ```
   `npm install` runs the `postinstall` script (`scripts/copy-stockfish.mjs`) to copy Stockfish 18 WASM assets into `public/stockfish/`.

2. **Configure Supabase database schema:**
   Run [supabase/schema.sql](supabase/schema.sql) in your Supabase SQL Editor. This creates `user_profiles`, `analyzed_games`, `game_mistakes`, `coaching_sessions`, `ai_rate_limits`, Row Level Security policies, and the `consume_ai_rate_limit` RPC function.

3. **Configure Environment Variables:**
   Create `.env.local` in the project root (never commit it):
   ```env
   # Required for auth, saved games, and per-user rate limits
   NEXT_PUBLIC_SUPABASE_URL=
   NEXT_PUBLIC_SUPABASE_ANON_KEY=

   # AI provider (configure Groq or OpenAI)
   CHATBOT_PROVIDER=groq
   GROQ_API_KEY=
   GROQ_MODEL=openai/gpt-oss-120b
   OPENAI_API_KEY=
   OPENAI_MODEL=gpt-4o-mini
   ```

4. **Run scripts:**
   ```bash
   npm run dev    # Start development server at http://localhost:3000
   npm test       # Run Vitest unit tests
   npm run lint   # Run ESLint
   npm run build  # Build production bundle
   npm start      # Start production server
   ```

---

## 📄 Engine & License

In-browser move evaluation uses [Stockfish 18 (`stockfish.js` lite, single-threaded)](https://github.com/nmrugg/stockfish.js), based on [Stockfish](https://github.com/official-stockfish/Stockfish). Stockfish is licensed under the **GNU General Public License v3.0 (GPL-3.0)**; review the GPL-3.0 terms before redistributing this project.

## 👤 Author

**Tarun Patil** — [GitHub](https://github.com/Tarun-410) · tarunckpatil2007@outlook.com
