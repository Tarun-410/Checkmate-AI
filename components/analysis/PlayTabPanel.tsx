'use client';

import {
  Flag,
  Handshake,
  ListOrdered,
  Loader2,
  Play,
  Sparkles,
  Swords,
  Users,
} from 'lucide-react';
import { MoveList } from '@/components/analysis/MoveList';
import { formatDisplayResult } from '@/hooks/useLivePlay';
import {
  COACH_DIFFICULTIES,
  type CoachDifficultyId,
} from '@/lib/chess/coach-difficulty';
import { ANALYSIS_DEPTHS } from '@/lib/chess/engine';
import type {
  AnalysisDepthMode,
  LiveGameResult,
  LiveMove,
  PlayOpponent,
  PlayerColor,
  PlayerColorChoice,
} from '@/types';

interface PlayTabPanelProps {
  liveGameStarted: boolean;
  playOpponent: PlayOpponent;
  setPlayOpponent: (opponent: PlayOpponent) => void;
  playColorChoice: PlayerColorChoice;
  setPlayColorChoice: (choice: PlayerColorChoice) => void;
  coachDifficulty: CoachDifficultyId;
  setCoachDifficulty: (difficulty: CoachDifficultyId) => void;
  playerColor: PlayerColor;
  turnColor: 'w' | 'b';
  liveMoves: LiveMove[];
  liveBotThinking: boolean;
  isBotTurn: boolean;
  isLiveGameOver: boolean;
  liveGameResult: LiveGameResult | null;
  isAnalyzing: boolean;
  analysisDepthMode: AnalysisDepthMode;
  setAnalysisDepthMode: (mode: AnalysisDepthMode) => void;
  startGame: () => void;
  playBotMove: () => void;
  resignGame: () => void;
  agreeDraw: () => void;
  handleAnalyzeLiveGame: () => void;
  handleReturnToModes: () => void;
}

export function PlayTabPanel({
  liveGameStarted,
  playOpponent,
  setPlayOpponent,
  playColorChoice,
  setPlayColorChoice,
  coachDifficulty,
  setCoachDifficulty,
  playerColor,
  turnColor,
  liveMoves,
  liveBotThinking,
  isBotTurn,
  isLiveGameOver,
  liveGameResult,
  isAnalyzing,
  analysisDepthMode,
  setAnalysisDepthMode,
  startGame,
  playBotMove,
  resignGame,
  agreeDraw,
  handleAnalyzeLiveGame,
  handleReturnToModes,
}: PlayTabPanelProps) {
  if (!liveGameStarted) {
    return (
      <div className="p-5 flex-1 flex flex-col min-h-0 h-full">
        <div className="flex-1 flex flex-col justify-center py-4 text-center">
          <div className="w-14 h-14 rounded-2xl bg-gradient-to-tr from-[rgba(124,58,237,0.15)] to-[rgba(6,182,212,0.15)] border border-[rgba(124,58,237,0.2)] flex items-center justify-center mx-auto mb-4">
            <Swords className="w-7 h-7 text-[#06b6d4]" />
          </div>
          <h3 className="text-base font-bold text-[#f1f5f9] mb-1.5">Play Chess</h3>
          <p className="text-xs text-[#94a3b8] leading-relaxed max-w-[300px] mx-auto mb-5">
            Choose how you want to play. Once your game finishes, run a full Stockfish and AI Coach review.
          </p>

          <div className="grid grid-cols-1 gap-2.5 max-w-[340px] mx-auto w-full mb-5 text-left">
            <button
              type="button"
              onClick={() => setPlayOpponent('friend')}
              className={`p-3.5 rounded-xl border transition-all flex items-start gap-3 ${
                playOpponent === 'friend'
                  ? 'bg-[rgba(124,58,237,0.12)] border-[rgba(124,58,237,0.45)]'
                  : 'bg-[rgba(15,15,26,0.4)] border-[rgba(148,163,184,0.08)] hover:border-[rgba(148,163,184,0.2)]'
              }`}
            >
              <Users className="w-5 h-5 text-[#a855f7] mt-0.5 flex-shrink-0" />
              <div>
                <div className="text-xs font-bold text-[#f1f5f9]">Play with a friend</div>
                <div className="text-[11px] text-[#94a3b8] mt-0.5">
                  Two players on one device. White and Black take turns.
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setPlayOpponent('coach')}
              className={`p-3.5 rounded-xl border transition-all flex items-start gap-3 ${
                playOpponent === 'coach'
                  ? 'bg-[rgba(6,182,212,0.12)] border-[rgba(6,182,212,0.45)]'
                  : 'bg-[rgba(15,15,26,0.4)] border-[rgba(148,163,184,0.08)] hover:border-[rgba(148,163,184,0.2)]'
              }`}
            >
              <Swords className="w-5 h-5 text-[#06b6d4] mt-0.5 flex-shrink-0" />
              <div>
                <div className="text-xs font-bold text-[#f1f5f9]">Play vs Coach</div>
                <div className="text-[11px] text-[#94a3b8] mt-0.5">
                  Play against the Stockfish bot as White or Black.
                </div>
              </div>
            </button>
          </div>

          {playOpponent === 'coach' && (
            <div className="bg-[rgba(15,15,26,0.4)] border border-[rgba(148,163,184,0.06)] rounded-xl p-4 max-w-[340px] mx-auto w-full mb-5 space-y-3.5 text-left">
              <div className="space-y-1.5">
                <span className="text-xs font-semibold text-[#94a3b8] block">Play as</span>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      { id: 'white', label: 'White' },
                      { id: 'black', label: 'Black' },
                      { id: 'random', label: 'Random' },
                    ] as const
                  ).map((option) => (
                    <button
                      key={option.id}
                      type="button"
                      onClick={() => setPlayColorChoice(option.id)}
                      className={`py-2 px-2.5 rounded-lg border text-xs font-semibold transition-all ${
                        playColorChoice === option.id
                          ? 'bg-[rgba(6,182,212,0.16)] border-[rgba(6,182,212,0.5)] text-[#f1f5f9]'
                          : 'bg-[rgba(8,8,16,0.8)] border-[rgba(148,163,184,0.12)] text-[#94a3b8] hover:border-[rgba(148,163,184,0.25)]'
                      }`}
                    >
                      {option.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-[#94a3b8] block">
                  Coach Difficulty
                </label>
                <select
                  value={coachDifficulty}
                  onChange={(e) => setCoachDifficulty(e.target.value as CoachDifficultyId)}
                  className="w-full px-3 py-2 rounded-lg bg-[rgba(8,8,16,0.8)] border border-[rgba(148,163,184,0.12)] text-xs font-medium text-[#f1f5f9] focus:outline-none focus:border-[rgba(124,58,237,0.45)] focus:ring-1 focus:ring-[rgba(124,58,237,0.2)]"
                >
                  {COACH_DIFFICULTIES.map((difficulty) => (
                    <option key={difficulty.id} value={difficulty.id}>
                      {difficulty.label} ({difficulty.rating} rating)
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}

          <button
            onClick={startGame}
            className="flex items-center justify-center gap-2 py-3 px-6 bg-gradient-to-r from-[#7c3aed] to-[#6d28d9] text-white font-semibold rounded-xl shadow-[0_4px_16px_rgba(124,58,237,0.3)] hover:shadow-[0_6px_24px_rgba(124,58,237,0.4)] hover:-translate-y-0.5 transition-all text-sm max-w-[240px] mx-auto w-full"
          >
            <Play className="w-4 h-4 fill-white" />
            Start Game
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="p-5 flex-1 flex flex-col min-h-0 h-full">
      <div className="flex-1 flex flex-col min-h-0 space-y-4">
        <div className="flex items-center justify-between p-3 rounded-xl bg-[rgba(8,8,16,0.6)] border border-[rgba(148,163,184,0.06)]">
          <div className="flex items-center gap-2">
            {liveGameResult ? (
              <span className="text-xs font-bold text-[#f1f5f9]">
                {formatDisplayResult(liveGameResult.pgnResult)} · {liveGameResult.label}
              </span>
            ) : playOpponent === 'coach' && liveBotThinking ? (
              <>
                <Loader2 className="w-4 h-4 text-[#06b6d4] animate-spin" />
                <span className="text-xs text-[#06b6d4] font-semibold">
                  Coach is thinking...
                </span>
              </>
            ) : playOpponent === 'coach' && isBotTurn && !isLiveGameOver ? (
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs text-[#06b6d4] font-semibold">
                  Coach&apos;s turn:
                </span>
                <button
                  onClick={playBotMove}
                  className="flex items-center gap-1.5 py-1 px-2.5 bg-gradient-to-r from-[#06b6d4] to-[#0891b2] hover:from-[#0891b2] hover:to-[#06b6d4] text-white font-bold rounded shadow transition-all text-[10px]"
                >
                  <Play className="w-2.5 h-2.5 fill-white" />
                  Retry bot move
                </button>
              </div>
            ) : (
              <>
                <div
                  className={`w-2.5 h-2.5 rounded-full border ${
                    turnColor === 'b'
                      ? 'bg-[#1e293b] border-[#94a3b8]'
                      : 'bg-[#f1f5f9] border-[#f1f5f9]'
                  }`}
                />
                <span className="text-xs text-[#f1f5f9] font-semibold">
                  {playOpponent === 'friend'
                    ? turnColor === 'b'
                      ? "Black's turn"
                      : "White's turn"
                    : playerColor === 'b'
                    ? 'Your turn (Black)'
                    : 'Your turn (White)'}
                </span>
              </>
            )}
          </div>
          <span className="text-[10px] font-mono text-[#475569] uppercase font-bold tracking-wider">
            {playOpponent === 'friend' ? '2P Local' : 'vs Coach'}
          </span>
        </div>

        <div className="flex-1 overflow-y-auto rounded-xl border border-[rgba(148,163,184,0.08)] bg-[rgba(8,8,16,0.5)] p-4 flex flex-col min-h-0">
          <div className="flex items-center justify-between mb-3 border-b border-[rgba(148,163,184,0.04)] pb-2">
            <div className="flex items-center gap-2">
              <ListOrdered className="w-4 h-4 text-[#a855f7]" />
              <span className="text-xs font-bold text-[#f1f5f9]">Moves</span>
            </div>
            <span className="text-[10px] font-mono text-[#475569]">
              {liveMoves.length} {liveMoves.length === 1 ? 'ply' : 'plies'}
            </span>
          </div>

          {liveMoves.length === 0 ? (
            <div className="flex-1 flex items-center justify-center text-center text-xs text-[#64748b] px-4">
              {playOpponent === 'coach' && playerColor === 'b'
                ? "Coach is making White's first move..."
                : 'Make the first move as White by clicking or dragging a piece.'}
            </div>
          ) : (
            <MoveList />
          )}
        </div>

        {liveGameResult ? (
          <div className="space-y-2.5 pt-2 border-t border-[rgba(148,163,184,0.06)]">
            <div className="p-3 rounded-xl bg-[rgba(124,58,237,0.1)] border border-[rgba(124,58,237,0.25)] flex items-center justify-between gap-2">
              <div>
                <div className="text-xs font-bold text-[#f1f5f9]">{liveGameResult.label}</div>
                <div className="text-[11px] text-[#94a3b8]">
                  Result: {formatDisplayResult(liveGameResult.pgnResult)}
                </div>
              </div>
              <span className="text-xs font-mono font-bold px-2 py-1 rounded bg-[rgba(8,8,16,0.6)] text-[#c084fc]">
                {formatDisplayResult(liveGameResult.pgnResult)}
              </span>
            </div>

            {liveMoves.length > 0 && (
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => setAnalysisDepthMode('fast')}
                  aria-pressed={analysisDepthMode === 'fast'}
                  className={`py-1.5 px-2.5 rounded-lg border text-[11px] font-semibold transition-all ${
                    analysisDepthMode === 'fast'
                      ? 'bg-[rgba(6,182,212,0.16)] border-[rgba(6,182,212,0.45)] text-[#22d3ee]'
                      : 'bg-[rgba(8,8,16,0.7)] border-[rgba(148,163,184,0.12)] text-[#94a3b8]'
                  }`}
                >
                  Fast (Depth {ANALYSIS_DEPTHS.fast})
                </button>
                <button
                  type="button"
                  onClick={() => setAnalysisDepthMode('deep')}
                  aria-pressed={analysisDepthMode === 'deep'}
                  className={`py-1.5 px-2.5 rounded-lg border text-[11px] font-semibold transition-all ${
                    analysisDepthMode === 'deep'
                      ? 'bg-[rgba(124,58,237,0.18)] border-[rgba(124,58,237,0.45)] text-[#c084fc]'
                      : 'bg-[rgba(8,8,16,0.7)] border-[rgba(148,163,184,0.12)] text-[#94a3b8]'
                  }`}
                >
                  Deep (Depth {ANALYSIS_DEPTHS.deep})
                </button>
              </div>
            )}

            <div className="flex items-center gap-2">
              {liveMoves.length > 0 && (
                <button
                  onClick={handleAnalyzeLiveGame}
                  disabled={isAnalyzing}
                  className="flex-1 flex items-center justify-center gap-2 py-2.5 px-4 bg-gradient-to-r from-[#7c3aed] to-[#6d28d9] text-white font-semibold rounded-xl shadow-[0_4px_16px_rgba(124,58,237,0.3)] hover:shadow-[0_6px_24px_rgba(124,58,237,0.4)] transition-all text-xs disabled:opacity-50"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  Analyze game
                </button>
              )}
              <button
                onClick={startGame}
                className="px-3.5 py-2.5 text-xs text-[#94a3b8] border border-[rgba(148,163,184,0.15)] rounded-xl hover:bg-[rgba(148,163,184,0.06)] transition-all font-semibold"
              >
                Play Again
              </button>
              <button
                onClick={handleReturnToModes}
                className="px-3 py-2.5 text-xs text-[#64748b] border border-[rgba(148,163,184,0.1)] rounded-xl hover:bg-[rgba(148,163,184,0.06)] transition-all font-semibold"
              >
                Modes
              </button>
            </div>
          </div>
        ) : (
          <div className="flex items-center justify-between gap-2 pt-2 border-t border-[rgba(148,163,184,0.04)] flex-wrap">
            <div className="flex items-center gap-2">
              <button
                onClick={resignGame}
                disabled={liveMoves.length === 0}
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs text-[#ef4444] border border-[rgba(239,68,68,0.2)] rounded-lg hover:bg-[rgba(239,68,68,0.08)] transition-all font-semibold disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <Flag className="w-3.5 h-3.5" />
                Resign
              </button>

              {playOpponent === 'friend' && (
                <button
                  onClick={agreeDraw}
                  disabled={liveMoves.length === 0}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-xs text-[#94a3b8] border border-[rgba(148,163,184,0.18)] rounded-lg hover:bg-[rgba(148,163,184,0.08)] transition-all font-semibold disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  <Handshake className="w-3.5 h-3.5" />
                  Agree draw
                </button>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={startGame}
                className="px-3 py-1.5 text-xs text-[#94a3b8] border border-[rgba(148,163,184,0.15)] rounded-lg hover:bg-[rgba(148,163,184,0.06)] transition-all font-semibold"
              >
                Restart
              </button>
              <button
                onClick={handleReturnToModes}
                className="px-3 py-1.5 text-xs text-[#64748b] border border-[rgba(148,163,184,0.1)] rounded-lg hover:bg-[rgba(148,163,184,0.06)] transition-all font-semibold"
              >
                Modes
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
