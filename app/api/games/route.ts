// ============================================================
// GET /api/games — fetch user's analyzed games
// POST /api/games — save a new analyzed game
// ============================================================
import { NextRequest, NextResponse } from 'next/server';
import { createServerClient } from '@/lib/supabase/server';

export async function GET(req: NextRequest) {
  try {
    const supabase = await createServerClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const id = req.nextUrl.searchParams.get('id');
    if (id) {
      const { data: game } = await supabase
        .from('analyzed_games')
        .select('id, pgn')
        .eq('id', id)
        .eq('user_id', user.id)
        .maybeSingle();
      return game
        ? NextResponse.json({ game })
        : NextResponse.json({ error: 'Game not found' }, { status: 404 });
    }

    const { data: games, error } = await supabase
      .from('analyzed_games')
      .select(`
        id, title, opponent_name, total_moves,
        blunder_count, inaccuracy_count, mistake_count,
        average_accuracy, created_at
      `)
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })
      .limit(20);

    if (error) throw error;

    return NextResponse.json({ games: games ?? [] });
  } catch (err) {
    console.error('Games fetch error:', err);
    return NextResponse.json(
      { error: 'Failed to fetch games' },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const supabase = await createServerClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await req.json().catch(() => null);
    const { pgn, title, opponentName, analysis } = body ?? {};
    if (
      typeof pgn !== 'string' ||
      !pgn.trim() ||
      pgn.length > 100_000 ||
      !Array.isArray(analysis?.moves) ||
      !Array.isArray(analysis?.mistakes)
    ) {
      return NextResponse.json({ error: 'Invalid game data' }, { status: 400 });
    }

    // Save the analyzed game
    const { data: game, error: gameError } = await supabase
      .from('analyzed_games')
      .insert({
        user_id: user.id,
        pgn,
        title: title ?? `Game ${new Date().toLocaleDateString()}`,
        opponent_name: opponentName,
        total_moves: analysis.moves.length,
        blunder_count: analysis.blunderCount ?? 0,
        inaccuracy_count: analysis.inaccuracyCount ?? 0,
        mistake_count: analysis.mistakeCount ?? 0,
        average_accuracy: analysis.averageAccuracy ?? 0,
      })
      .select()
      .single();

    if (gameError) throw gameError;

    // Save individual mistakes
    if (analysis.mistakes && analysis.mistakes.length > 0) {
      const mistakesData = (analysis.mistakes ?? []).map((m: Record<string, unknown>) => ({
        game_id: game.id,
        move_number: m.moveNumber,
        move_san: m.moveSan,
        mistake_type: m.mistakeType,
        eval_before: m.evalBefore,
        eval_after: m.evalAfter,
        eval_swing: m.evalSwing,
        best_move_san: m.bestMoveSan,
        ai_explanation: m.aiExplanation,
        position_fen: m.positionFen,
      }));

      const { error: mistakesError } = await supabase
        .from('game_mistakes')
        .insert(mistakesData);

      if (mistakesError) {
        // Don't leave a half-saved game behind
        await supabase.from('analyzed_games').delete().eq('id', game.id);
        throw mistakesError;
      }
    }

    return NextResponse.json({ game, gameId: game.id });
  } catch (err) {
    console.error('Game save error:', err);
    return NextResponse.json(
      { error: 'Failed to save game' },
      { status: 500 }
    );
  }
}
