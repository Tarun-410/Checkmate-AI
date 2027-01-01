// ============================================================
// POST /api/analyze
// Writes AI explanations for mistakes that Stockfish found in the browser
// ============================================================
import { NextRequest, NextResponse } from 'next/server';
import { createServerClient } from '@/lib/supabase/server';
import { generateMistakeExplanations, isAiConfigured } from '@/lib/ai/coaching-pipeline';
import { enforceUserRateLimit } from '@/lib/rate-limit';
import { readJsonBodyWithLimit } from '@/lib/request-body';
import type { MistakeType } from '@/types';

const MAX_BODY_BYTES = 32 * 1024;
const MAX_INPUT_MISTAKES = 100;
const MAX_MISTAKES = 40;

interface AnalyzeMistakeInput {
  moveSan: string;
  positionFen: string;
  mistakeType: MistakeType;
  evalSwing: number;
  moveNumber: number;
  bestMoveSan?: string;
}

export async function POST(req: NextRequest) {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
    return NextResponse.json(
      { error: 'Please sign in to get AI explanations.' },
      { status: 401 }
    );
  }

  const supabase = await createServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json(
      { error: 'Please sign in to get AI explanations.' },
      { status: 401 }
    );
  }

  const parsedBody = await readJsonBodyWithLimit(req, MAX_BODY_BYTES);
  if (!parsedBody.ok) {
    return NextResponse.json({ error: parsedBody.error }, { status: parsedBody.status });
  }

  const body = parsedBody.data as Record<string, unknown>;
  const mistakes = body?.mistakes;
  const valid =
    Array.isArray(mistakes) &&
    mistakes.length <= MAX_INPUT_MISTAKES &&
    mistakes.every(
      (m): m is AnalyzeMistakeInput =>
        typeof m === 'object' &&
        m !== null &&
        typeof m.moveSan === 'string' &&
        m.moveSan.length > 0 &&
        m.moveSan.length <= 12 &&
        typeof m.positionFen === 'string' &&
        m.positionFen.length > 0 &&
        m.positionFen.length <= 100 &&
        (m.bestMoveSan === undefined ||
          (typeof m.bestMoveSan === 'string' && m.bestMoveSan.length <= 12)) &&
        ['blunder', 'mistake', 'inaccuracy', 'miss'].includes(m.mistakeType) &&
        Number.isFinite(m.evalSwing) &&
        Number.isFinite(m.moveNumber)
    );
  if (!valid) {
    return NextResponse.json({ error: 'Invalid mistake list' }, { status: 400 });
  }

  const rateLimit = await enforceUserRateLimit(supabase, user.id, '/api/analyze');
  if (!rateLimit.allowed) {
    return NextResponse.json(
      {
        error: 'Too many analysis requests. Please wait a moment before trying again.',
        retryAfterSeconds: rateLimit.retryAfterSeconds,
      },
      {
        status: 429,
        headers: { 'Retry-After': String(rateLimit.retryAfterSeconds) },
      }
    );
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
  const rawRating = Number(body?.playerRating);
  const playerRating =
    Number.isFinite(rawRating) && rawRating >= 100 && rawRating <= 3500 ? rawRating : undefined;

  const texts = await generateMistakeExplanations(
    chosen.map((c) => c.m),
    playerRating,
    gameType,
    playerColor
  );
  const explanations: string[] = mistakes.map(() => '');
  chosen.forEach((c, i) => (explanations[c.index] = texts[i] ?? ''));
  return NextResponse.json({ explanations });
}
