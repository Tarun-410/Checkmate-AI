'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Home,
  Swords,
  ChartBar,
  LayoutDashboard,
  LogIn,
  Crown,
} from 'lucide-react';
import { useAnalysisStore } from '@/store/analysis-store';

const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

type NavKey = 'home' | 'play' | 'analyze' | 'dashboard' | 'signin';

interface NavItem {
  key: NavKey;
  href: string;
  label: string;
  icon: typeof Home;
}

const NAV_ITEMS: NavItem[] = [
  { key: 'home', href: '/', label: 'Home', icon: Home },
  { key: 'play', href: '/analysis?mode=play', label: 'Play', icon: Swords },
  { key: 'analyze', href: '/analysis?mode=analyze', label: 'Analyze', icon: ChartBar },
  { key: 'dashboard', href: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { key: 'signin', href: '/login', label: 'Sign in', icon: LogIn },
];

export function Navbar() {
  const pathname = usePathname();
  const gameMode = useAnalysisStore((s) => s.gameMode);
  const activeTab = useAnalysisStore((s) => s.activeTab);

  let activeKey: NavKey = 'home';
  if (pathname === '/analysis') {
    activeKey = gameMode === 'play' || activeTab === 'play' ? 'play' : 'analyze';
  } else if (pathname.startsWith('/dashboard')) {
    activeKey = 'dashboard';
  } else if (pathname === '/login' || pathname === '/signup') {
    activeKey = 'signin';
  } else if (pathname === '/') {
    activeKey = 'home';
  }

  const handleNavClick = (key: NavKey) => {
    const store = useAnalysisStore.getState();
    if (key === 'play') {
      store.setGameMode('play');
      store.setActiveTab('play');
      if (store.liveMoves.length > 0) {
        store.setCurrentMoveIndex(store.liveMoves.length - 1);
        store.setLiveCurrentFen(store.liveMoves[store.liveMoves.length - 1].fen);
      } else {
        store.setLiveCurrentFen(START_FEN);
      }
    } else if (key === 'analyze') {
      store.setGameMode('review');
      store.setActiveTab(store.analysisResult ? 'moves' : 'input');
    }
  };

  return (
    <>
      {/* Desktop Left Sidebar */}
      <aside
        aria-label="Sidebar"
        className="hidden md:flex md:flex-col md:fixed md:inset-y-0 md:left-0 md:w-56 bg-[#32312e] border-r border-[#45433f] z-40"
      >
        <div className="px-4 py-5 border-b border-[#45433f]">
          <Link
            href="/"
            className="flex items-center gap-2.5 text-[#ffffff] font-semibold text-base tracking-tight rounded-md py-1"
          >
            <Crown className="w-5 h-5 text-[#ebecd0] flex-shrink-0" aria-hidden="true" />
            <span>Checkmate AI</span>
          </Link>
        </div>

        <nav aria-label="Primary navigation" className="flex-1 px-3 py-4 flex flex-col gap-1">
          {NAV_ITEMS.map(({ key, href, label, icon: Icon }) => {
            const isActive = activeKey === key;
            return (
              <Link
                key={key}
                href={href}
                onClick={() => handleNavClick(key)}
                aria-current={isActive ? 'page' : undefined}
                className={`flex items-center gap-3 px-3 py-2.5 rounded-md text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-[#527a33] text-[#ffffff]'
                    : 'text-[#b4b2ad] hover:text-[#ffffff] hover:bg-[#3d3b37]'
                }`}
              >
                <Icon className="w-4 h-4 flex-shrink-0" aria-hidden="true" />
                <span>{label}</span>
              </Link>
            );
          })}
        </nav>
      </aside>

      {/* Mobile Bottom Bar */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 inset-x-0 h-16 bg-[#32312e] border-t border-[#45433f] z-40"
      >
        <div className="grid grid-cols-5 h-full">
          {NAV_ITEMS.map(({ key, href, label, icon: Icon }) => {
            const isActive = activeKey === key;
            return (
              <Link
                key={key}
                href={href}
                onClick={() => handleNavClick(key)}
                aria-current={isActive ? 'page' : undefined}
                className={`flex flex-col items-center justify-center gap-1 px-1 text-[11px] font-medium transition-colors ${
                  isActive
                    ? 'bg-[#527a33] text-[#ffffff]'
                    : 'text-[#b4b2ad] hover:text-[#ffffff]'
                }`}
              >
                <Icon className="w-4 h-4 flex-shrink-0" aria-hidden="true" />
                <span className="truncate max-w-full">{label}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </>
  );
}
