import Link from 'next/link';
import { BoardPreview } from '@/components/home/BoardPreview';

export default function HomePage() {
  return (
    <div className="min-h-[calc(100vh-4rem)] md:min-h-screen bg-[#262522] flex items-center justify-center px-5 py-10 sm:px-8 lg:px-12">
      <div className="max-w-5xl w-full grid grid-cols-1 lg:grid-cols-2 gap-10 lg:gap-14 items-center">
        <div className="flex flex-col gap-5 text-left">
          <h1 className="text-3xl sm:text-4xl lg:text-[42px] font-semibold tracking-tight text-[#ffffff] leading-tight">
            Play chess and understand every move.
          </h1>
          <p className="text-base text-[#b4b2ad] leading-relaxed max-w-md">
            Play a game against the coach or a friend, or analyze any PGN to spot mistakes and find stronger moves.
          </p>
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <Link
              href="/analysis?mode=play"
              className="inline-flex items-center justify-center px-6 py-3 rounded-md bg-[#527a33] hover:bg-[#5e8b3b] text-[#ffffff] text-sm font-semibold transition-colors"
            >
              Play
            </Link>
            <Link
              href="/analysis?mode=analyze"
              className="inline-flex items-center justify-center px-6 py-3 rounded-md bg-[#32312e] hover:bg-[#3d3b37] border border-[#4a4843] text-[#ffffff] text-sm font-medium transition-colors"
            >
              Analyze
            </Link>
          </div>
        </div>

        <BoardPreview />
      </div>
    </div>
  );
}
