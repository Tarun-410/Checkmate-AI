// ============================================================
// POST /api/analyze
// Writes AI explanations for mistakes that Stockfish found in the browser
// ============================================================
import { NextRequest, NextResponse } from 'next/server';
import { generateMistakeExplanations, isAiConfigured } from '@/lib/ai/coaching-pipeline';

const MAX_MISTAKES = 40;

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const mistakes = body?.mistakes;
  const valid =
    Array.isArray(mistakes) &&
    mistakes.every(
      (m) =>
        typeof m?.moveSan === 'string' &&
        m.moveSan.length <= 12 &&
        typeof m.positionFen === 'string' &&
        m.positionFen.length <= 100 &&
        ['blunder', 'mistake', 'inaccuracy', 'miss'].includes(m.mistakeType) &&
        Number.isFinite(m.evalSwing) &&
        Number.isFinite(m.moveNumber)
    );
  if (!valid) {
    return NextResponse.json({ error: 'Invalid mistake list' }, { status: 400 });
  }
  if (!isAiConfigured) return NextResponse.json({ explanations: [] });

  // Explain the most costly moves first if a game has very many
  const chosen = mistakes
    .map((m, index) => ({ m, index }))
    .sort((a, b) => a.m.evalSwing - b.m.evalSwing)
    .slice(0, MAX_MISTAKES);
  const gameType =
    body?.gameType === 'friend' || body?.gameType === 'coach' || body?.gameType === 'upload'
      ? body.gameType
      : undefined;
  const playerColor = body?.playerColor === 'b' ? 'b' : 'w';
  const texts = await generateMistakeExplanations(
    chosen.map((c) => c.m),
    Number(body.playerRating) || undefined,
    gameType,
    playerColor
  );
  const explanations: string[] = mistakes.map(() => '');
  chosen.forEach((c, i) => (explanations[c.index] = texts[i] ?? ''));
  return NextResponse.json({ explanations });
}
