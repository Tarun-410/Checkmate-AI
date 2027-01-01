'use client';

import type { ComponentType } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  AlertTriangle,
  Brain,
  ListOrdered,
  Loader2,
  RotateCcw,
  Swords,
  Upload,
} from 'lucide-react';
import { ChessBoardComponent } from '@/components/analysis/ChessBoard';
import { EvaluationBar } from '@/components/analysis/EvaluationBar';
import { BoardControls } from '@/components/analysis/BoardControls';
import { MoveList } from '@/components/analysis/MoveList';
import { MistakeList } from '@/components/analysis/MistakeCard';
import { GameReviewPanel } from '@/components/analysis/GameReviewPanel';
import { PGNInput } from '@/components/analysis/PGNInput';
import { PlayTabPanel } from '@/components/analysis/PlayTabPanel';
import { CoachingChat } from '@/components/coaching/CoachingChat';
import { useAnalysisPageController } from '@/hooks/useAnalysisPageController';
import type { AnalysisTab } from '@/store/analysis-store';

export default function AnalysisPage() {
  const c = useAnalysisPageController();

  const tabs: {
    id: AnalysisTab;
    label: string;
    icon: ComponentType<{ className?: string }>;
    count?: number;
  }[] = [
    { id: 'input', label: 'Upload', icon: Upload },
    { id: 'play', label: 'Play', icon: Swords },
    {
      id: 'moves',
      label: 'Moves',
      icon: ListOrdered,
      count: c.gameMode === 'play' ? c.liveMoves.length : c.analysisResult?.moves.length,
    },
    {
      id: 'mistakes',
      label: 'Mistakes',
      icon: AlertTriangle,
      count:
        c.gameMode !== 'play' && c.analysisResult
          ? c.analysisResult.mistakes.length
          : undefined,
    },
    { id: 'coach', label: 'Coach', icon: Brain },
  ];

  return (
    <div className="min-h-screen bg-[#080810] pt-16">
      <div className="max-w-[1400px] mx-auto px-4 py-4">
        {/* Page header */}
        <div className="flex items-center justify-between mb-4">
          <div>
            <h1 className="text-xl sm:text-2xl font-black tracking-tight text-[#f1f5f9]">
              Game Analysis
            </h1>
            <p className="text-xs sm:text-sm text-[#475569] mt-0.5">
              {c.gameMode === 'play'
                ? `${c.liveMoves.length} moves played`
                : c.analysisResult
                ? `${c.analysisResult.moves.length} moves · ${c.analysisResult.averageAccuracy}% accuracy`
                : 'Upload a PGN or start a live game'}
            </p>
          </div>
          {((c.analysisResult && c.gameMode !== 'play') ||
            (c.gameMode === 'play' && (c.liveMoves.length > 0 || c.liveBotThinking))) && (
            <button
              onClick={c.handleNewGame}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs text-[#94a3b8] border border-[rgba(148,163,184,0.1)] rounded-lg hover:bg-[rgba(148,163,184,0.06)] transition-all"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              New Game
            </button>
          )}
        </div>

        {/* Main layout: sticky board + controls on desktop, sidebar + Game Review on right */}
        <div className="grid grid-cols-1 lg:grid-cols-[1fr_420px] xl:grid-cols-[1fr_480px] gap-6 items-start">
          {/* Left: Chessboard + Controls (sticky on desktop) */}
          <div className="flex flex-col gap-3 lg:col-start-1 lg:row-start-1 lg:row-span-2 lg:sticky lg:top-20 self-start">
            <div className="flex gap-3 items-stretch justify-center lg:justify-start">
              {c.analysisResult && c.gameMode !== 'play' && (
                <div className="flex-shrink-0 pt-[52px] pb-[52px] flex">
                  <EvaluationBar />
                </div>
              )}
              <div className="flex-1 min-w-0 flex justify-center lg:justify-start">
                <ChessBoardComponent
                  onLiveMove={c.playTurn}
                  showSuggestions={c.gameMode !== 'play'}
                />
              </div>
            </div>

            <BoardControls
              gameMode={c.gameMode}
              analysisResult={c.analysisResult}
              isAnalyzing={c.isAnalyzing}
              analysisProgress={c.analysisProgress}
              liveGameStarted={c.liveGameStarted}
              liveMoves={c.liveMoves}
              movesLength={c.moves.length}
              currentMoveIndex={c.currentMoveIndex}
              navLocked={c.navLocked}
              botCanMove={c.botCanMove}
              effectiveAutoPlaying={c.effectiveAutoPlaying}
              boardFlipped={c.boardFlipped}
              currentReviewMove={c.currentReviewMove}
              goToStart={c.goToStart}
              goToPrev={c.goToPrev}
              goToNext={c.goToNext}
              goToEnd={c.goToEnd}
              toggleAutoPlay={c.toggleAutoPlay}
              toggleBoardFlipped={c.toggleBoardFlipped}
            />
          </div>

          {/* Game Review summary panel when analysis is done */}
          {c.analysisResult && !c.isAnalyzing && c.gameMode !== 'play' && (
            <div className="lg:col-start-2 lg:row-start-2">
              <GameReviewPanel
                onSelectMove={c.goTo}
                onStartReview={() => {
                  c.goTo(0);
                  if (c.activeTab === 'input') c.setActiveTab('coach');
                }}
              />
            </div>
          )}

          {/* Right: Tabbed sidebar panel */}
          <div className="lg:col-start-2 lg:row-start-1 flex flex-col rounded-2xl border border-[rgba(148,163,184,0.08)] bg-[rgba(10,10,20,0.8)] backdrop-blur-xl overflow-hidden min-h-[540px] lg:min-h-0 lg:h-[calc(100vh-8.5rem)]">
            <div className="flex border-b border-[rgba(148,163,184,0.08)] bg-[rgba(8,8,16,0.6)] px-2 pt-2 gap-1 overflow-x-auto whitespace-nowrap scrollbar-none">
              {tabs.map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => c.handleTabChange(tab.id)}
                  className={`flex items-center gap-1.5 px-3 py-2 rounded-t-lg text-xs font-semibold transition-all relative ${
                    c.activeTab === tab.id
                      ? 'bg-[rgba(15,15,26,0.9)] text-[#f1f5f9] border border-b-0 border-[rgba(148,163,184,0.1)]'
                      : 'text-[#475569] hover:text-[#94a3b8]'
                  }`}
                >
                  <tab.icon className="w-3.5 h-3.5" />
                  {tab.label}
                  {tab.count !== undefined && tab.count > 0 && (
                    <span
                      className={`text-[10px] px-1.5 py-0.5 rounded-full font-bold ${
                        tab.id === 'mistakes' && tab.count > 0
                          ? 'bg-[rgba(239,68,68,0.2)] text-[#ef4444]'
                          : 'bg-[rgba(124,58,237,0.2)] text-[#a855f7]'
                      }`}
                    >
                      {tab.count}
                    </span>
                  )}
                </button>
              ))}
            </div>

            <div className="flex-1 overflow-hidden flex flex-col min-h-0">
              <AnimatePresence mode="wait">
                <motion.div
                  key={c.activeTab}
                  initial={{ opacity: 0, x: 10 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -10 }}
                  transition={{ duration: 0.2 }}
                  className={`flex-1 min-h-0 ${
                    c.activeTab === 'coach' || c.activeTab === 'play'
                      ? 'flex flex-col'
                      : 'overflow-y-auto'
                  }`}
                >
                  {c.activeTab === 'input' && (
                    <div className="p-5">
                      <PGNInput />
                      {c.analysisError && (
                        <p role="alert" className="mt-3 text-xs text-[#ef4444]">
                          {c.analysisError}
                        </p>
                      )}
                    </div>
                  )}

                  {c.activeTab === 'play' && (
                    <PlayTabPanel
                      liveGameStarted={c.liveGameStarted}
                      playOpponent={c.playOpponent}
                      setPlayOpponent={c.setPlayOpponent}
                      playColorChoice={c.playColorChoice}
                      setPlayColorChoice={c.setPlayColorChoice}
                      coachDifficulty={c.coachDifficulty}
                      setCoachDifficulty={c.setCoachDifficulty}
                      playerColor={c.playerColor}
                      turnColor={c.turnColor}
                      liveMoves={c.liveMoves}
                      liveBotThinking={c.liveBotThinking}
                      isBotTurn={c.isBotTurn}
                      isLiveGameOver={c.isLiveGameOver}
                      liveGameResult={c.liveGameResult}
                      isAnalyzing={c.isAnalyzing}
                      analysisDepthMode={c.analysisDepthMode}
                      setAnalysisDepthMode={c.setAnalysisDepthMode}
                      startGame={c.startGame}
                      playBotMove={c.playBotMove}
                      resignGame={c.resignGame}
                      agreeDraw={c.agreeDraw}
                      handleAnalyzeLiveGame={c.handleAnalyzeLiveGame}
                      handleReturnToModes={c.handleReturnToModes}
                    />
                  )}

                  {c.activeTab === 'moves' && (
                    <div className="p-5">
                      {c.gameMode === 'play' ? (
                        c.liveMoves.length > 0 ? (
                          <MoveList />
                        ) : (
                          <div className="text-center py-12 text-[#475569] text-sm">
                            <ListOrdered className="w-8 h-8 mx-auto mb-2 opacity-30" />
                            Start playing to see moves
                          </div>
                        )
                      ) : c.analysisResult ? (
                        <MoveList />
                      ) : (
                        <div className="text-center py-12 text-[#475569] text-sm">
                          <ListOrdered className="w-8 h-8 mx-auto mb-2 opacity-30" />
                          Analyze a game to see moves
                        </div>
                      )}
                    </div>
                  )}

                  {c.activeTab === 'mistakes' && (
                    <div className="p-5">
                      {c.isAnalyzing ? (
                        <div className="flex flex-col items-center justify-center py-12 gap-3">
                          <Loader2 className="w-8 h-8 text-[#7c3aed] animate-spin" />
                          <p className="text-sm text-[#94a3b8]">Generating AI explanations...</p>
                        </div>
                      ) : c.gameMode === 'play' ? (
                        <div className="text-center py-12 text-[#475569] text-sm">
                          <AlertTriangle className="w-8 h-8 mx-auto mb-2 opacity-30" />
                          Mistakes are hidden during play. Finish the game and click Analyze game to review.
                        </div>
                      ) : c.analysisResult ? (
                        <MistakeList />
                      ) : (
                        <div className="text-center py-12 text-[#475569] text-sm">
                          <AlertTriangle className="w-8 h-8 mx-auto mb-2 opacity-30" />
                          Analyze a game to see mistakes
                        </div>
                      )}
                    </div>
                  )}

                  {c.activeTab === 'coach' && (
                    <div className="flex-1 flex flex-col min-h-0 h-full">
                      {c.gameMode === 'play' ? (
                        <div className="flex-1 flex flex-col items-center justify-center text-center p-6 text-[#475569] text-sm">
                          <Brain className="w-8 h-8 mb-2 opacity-30" />
                          Coach chat is disabled during play. Finish the game and click Analyze game to review.
                        </div>
                      ) : (
                        <CoachingChat playerRating={c.coachRating} />
                      )}
                    </div>
                  )}
                </motion.div>
              </AnimatePresence>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
