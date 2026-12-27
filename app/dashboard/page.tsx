'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Target, Crown, BookOpen, Swords, ChevronRight } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';

const TIPS = [
  {
    category: 'Tactics',
    tip: "Before capturing, ask: 'What can my opponent do next?' One check, one threat — that's all it takes to spot a blunder.",
    icon: Target,
    color: '#06b6d4',
  },
  {
    category: 'Endgame',
    tip: "Activate your king! In endgames, the king is a powerful piece. Centralize it aggressively — it's your secret weapon.",
    icon: Crown,
    color: '#f59e0b',
  },
  {
    category: 'Opening',
    tip: "Control the center with pawns (e4, d4) or pieces. Don't move the same piece twice in the opening without good reason.",
    icon: BookOpen,
    color: '#a855f7',
  },
];

interface Game {
  id: string;
  title: string | null;
  total_moves: number;
  blunder_count: number;
  mistake_count: number;
  inaccuracy_count: number;
  average_accuracy: number;
  created_at: string;
}

const card = 'rounded-xl border border-[rgba(148,163,184,0.08)] bg-[rgba(15,15,26,0.6)] p-4';

export default function DashboardPage() {
  const router = useRouter();
  const [games, setGames] = useState<Game[] | null>(null);
  const [error, setError] = useState('');
  const tip = TIPS[new Date().getDate() % TIPS.length];

  useEffect(() => {
    fetch('/api/games')
      .then(async (res) => {
        if (res.status === 401) return router.replace('/login');
        if (!res.ok) throw new Error();
        setGames((await res.json()).games);
      })
      .catch(() => setError('Could not load your games. Check your Supabase setup and reload.'));
  }, [router]);

  const signOut = async () => {
    await createClient().auth.signOut();
    router.replace('/login');
    router.refresh();
  };

  const average = (pick: (g: Game) => number) =>
    games?.length ? games.reduce((sum, g) => sum + Number(pick(g)), 0) / games.length : 0;
  const stats = [
    { label: 'Games analyzed', value: games?.length ?? 0 },
    { label: 'Average accuracy', value: `${average((g) => g.average_accuracy).toFixed(1)}%` },
    { label: 'Blunders per game', value: average((g) => g.blunder_count).toFixed(1) },
    { label: 'Mistakes per game', value: average((g) => g.mistake_count).toFixed(1) },
  ];

  return (
    <div className="min-h-screen bg-[#080810] pt-16">
      <div className="max-w-4xl mx-auto px-4 py-8 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-3xl font-black tracking-tight text-[#f1f5f9]">Your dashboard</h1>
          <div className="flex gap-3">
            <button onClick={signOut} className="px-4 py-2 text-sm text-[#94a3b8] hover:text-white">
              Sign out
            </button>
            <Link
              href="/analysis"
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#7c3aed] text-white text-sm font-semibold rounded-xl"
            >
              <Swords className="w-4 h-4" />
              Analyze a game
            </Link>
          </div>
        </div>

        {error && <p role="alert" className="text-sm text-[#ef4444]">{error}</p>}
        {!games && !error && <p className="text-sm text-[#94a3b8]">Loading your games...</p>}

        {games && (
          <>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              {stats.map((stat) => (
                <div key={stat.label} className={card}>
                  <div className="text-xl font-black text-[#f1f5f9]">{stat.value}</div>
                  <div className="text-xs text-[#64748b]">{stat.label}</div>
                </div>
              ))}
            </div>

            <div className="space-y-3">
              <h2 className="text-sm font-semibold text-[#f1f5f9]">Recent games</h2>
              {games.length === 0 && (
                <p className="text-sm text-[#94a3b8]">
                  No saved games yet. Analyze a game while signed in and it will show up here.
                </p>
              )}
              {games.map((game) => (
                <Link
                  key={game.id}
                  href={`/analysis?game=${game.id}`}
                  className={`${card} flex items-center gap-4 hover:border-[rgba(124,58,237,0.4)]`}
                >
                  <span className="w-12 font-black text-[#a855f7]">
                    {Math.round(Number(game.average_accuracy))}%
                  </span>
                  <span className="flex-1 min-w-0">
                    <span className="block text-sm font-semibold text-[#f1f5f9] truncate">
                      {game.title}
                    </span>
                    <span className="block text-xs text-[#64748b]">
                      {Math.ceil(game.total_moves / 2)} moves, {game.blunder_count} blunders,{' '}
                      {new Date(game.created_at).toLocaleDateString()}
                    </span>
                  </span>
                  <ChevronRight className="w-4 h-4 text-[#64748b]" />
                </Link>
              ))}
            </div>
          </>
        )}

        <div className={card}>
          <h2 className="text-sm font-semibold text-[#f1f5f9] mb-1">Daily tip: {tip.category}</h2>
          <p className="text-sm text-[#94a3b8] leading-relaxed">{tip.tip}</p>
        </div>
      </div>
    </div>
  );
}
