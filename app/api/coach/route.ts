// ============================================================
// POST /api/coach
// Streaming AI coaching chat endpoint using Server-Sent Events
// ============================================================
import { NextRequest } from 'next/server';
import { createServerClient } from '@/lib/supabase/server';
import { streamCoachingResponse, isAiConfigured } from '@/lib/ai/coaching-pipeline';
import { enforceUserRateLimit } from '@/lib/rate-limit';
import { readJsonBodyWithLimit } from '@/lib/request-body';
import type { CoachRequest, CoachingMessage } from '@/types';

const MAX_BODY_BYTES = 32 * 1024;
const MAX_MESSAGE_CHARS = 1500;
const MAX_HISTORY_ITEMS = 20;
const MAX_HISTORY_CONTENT_CHARS = 4000;
const MAX_FEN_CHARS = 100;
const MAX_MOVE_CONTEXT_CHARS = 500;

function jsonError(error: string, status: number, extraHeaders?: Record<string, string>) {
  return new Response(JSON.stringify({ error }), {
    status,
    headers: { 'Content-Type': 'application/json', ...extraHeaders },
  });
}

export async function POST(req: NextRequest) {
  try {
    if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
      return jsonError('Please sign in to chat with the AI coach.', 401);
    }

    const supabase = await createServerClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return jsonError('Please sign in to chat with the AI coach.', 401);
    }

    const parsedBody = await readJsonBodyWithLimit(req, MAX_BODY_BYTES);
    if (!parsedBody.ok) {
      return jsonError(parsedBody.error, parsedBody.status);
    }

    const body = parsedBody.data as Partial<CoachRequest>;
    const rawMessage = body?.message;
    if (typeof rawMessage !== 'string' || !rawMessage.trim()) {
      return jsonError('Message required', 400);
    }
    const message = rawMessage.trim();
    if (message.length > MAX_MESSAGE_CHARS) {
      return jsonError(`Message exceeds the ${MAX_MESSAGE_CHARS} character limit.`, 400);
    }

    if (body.currentFen !== undefined && (typeof body.currentFen !== 'string' || body.currentFen.length > MAX_FEN_CHARS)) {
      return jsonError('Invalid currentFen.', 400);
    }
    if (
      body.currentMoveContext !== undefined &&
      (typeof body.currentMoveContext !== 'string' ||
        body.currentMoveContext.length > MAX_MOVE_CONTEXT_CHARS)
    ) {
      return jsonError('Invalid currentMoveContext.', 400);
    }

    let sanitizedHistory: CoachingMessage[] | undefined;
    if (body.sessionHistory !== undefined) {
      if (!Array.isArray(body.sessionHistory) || body.sessionHistory.length > MAX_HISTORY_ITEMS) {
        return jsonError(`History cannot exceed ${MAX_HISTORY_ITEMS} messages.`, 400);
      }
      for (const item of body.sessionHistory) {
        if (
          typeof item !== 'object' ||
          item === null ||
          (item.role !== 'user' && item.role !== 'assistant') ||
          typeof item.content !== 'string' ||
          item.content.length > MAX_HISTORY_CONTENT_CHARS
        ) {
          return jsonError('Invalid or oversized history message.', 400);
        }
      }
      sanitizedHistory = body.sessionHistory;
    }

    const rateLimit = await enforceUserRateLimit(supabase, user.id, '/api/coach');
    if (!rateLimit.allowed) {
      return jsonError(
        'Too many coaching requests. Please wait a moment before trying again.',
        429,
        { 'Retry-After': String(rateLimit.retryAfterSeconds) }
      );
    }

    const playerRating =
      typeof body.playerRating === 'number' &&
      Number.isFinite(body.playerRating) &&
      body.playerRating >= 100 &&
      body.playerRating <= 3500
        ? body.playerRating
        : undefined;
    const { currentFen, currentMoveContext, gameContext } = body;

    // If no AI key configured, return a helpful demo response
    if (!isAiConfigured) {
      const demoResponse = getDemoCoachResponse(message);
      const encoder = new TextEncoder();
      let interval: ReturnType<typeof setInterval>;
      const stream = new ReadableStream({
        start(controller) {
          // Stream demo response word by word for realistic feel
          const words = demoResponse.split(' ');
          let i = 0;
          interval = setInterval(() => {
            if (i < words.length) {
              const chunk = (i === 0 ? '' : ' ') + words[i];
              const data = JSON.stringify({
                choices: [{ delta: { content: chunk } }],
              });
              controller.enqueue(encoder.encode(`data: ${data}\n\n`));
              i++;
            } else {
              controller.enqueue(encoder.encode('data: [DONE]\n\n'));
              controller.close();
              clearInterval(interval);
            }
          }, 50);
        },
        cancel() {
          clearInterval(interval);
        },
      });

      return new Response(stream, {
        headers: {
          'Content-Type': 'text/event-stream',
          'Cache-Control': 'no-cache',
          Connection: 'keep-alive',
        },
      });
    }

    // Stream from OpenAI
    const openaiStream = await streamCoachingResponse(message, {
      playerRating,
      currentFen,
      currentMoveContext,
      sessionHistory: sanitizedHistory,
      gameContext,
    });

    const encoder = new TextEncoder();
    let cancelled = false;
    const stream = new ReadableStream({
      async start(controller) {
        try {
          for await (const chunk of openaiStream) {
            if (cancelled) return;
            controller.enqueue(encoder.encode(`data: ${JSON.stringify(chunk)}\n\n`));
          }
          controller.enqueue(encoder.encode('data: [DONE]\n\n'));
          controller.close();
        } catch (error) {
          if (!cancelled) controller.error(error);
        }
      },
      cancel() {
        cancelled = true;
        openaiStream.controller.abort();
      },
    });

    return new Response(stream, {
      headers: {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        Connection: 'keep-alive',
      },
    });
  } catch (error) {
    console.error('Coach API error:', error);
    const status = (error as { status?: number }).status;
    const reason =
      status === 401
        ? 'The AI provider rejected your API key.'
        : status === 404
        ? 'The AI model set in `.env.local` is not available on your account.'
        : status === 429
        ? 'You have hit the AI provider rate limit. Wait a moment and try again.'
        : 'The AI provider could not be reached. See the terminal running the app for details.';
    return new Response(JSON.stringify({ error: reason }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
}

/**
 * Demo responses for when OpenAI API key is not configured
 * Provides realistic coaching flavor even in demo mode
 */
function getDemoCoachResponse(message: string): string {
  const lowerMsg = message.toLowerCase();

  if (lowerMsg.includes('blunder') || lowerMsg.includes('bad move')) {
    return "Great question! A blunder typically occurs when you overlook a tactical threat — like a fork, pin, or skewer. The key is to always ask yourself 'What can my opponent do after my move?' before committing. Try to think one move ahead defensively, not just offensively!";
  }
  if (lowerMsg.includes('opening') || lowerMsg.includes('start')) {
    return "For beginners, I recommend starting with 1.e4 (as White) or the Sicilian Defense (1...c5 as Black). These openings are rich, well-studied, and teach core principles: control the center, develop your pieces, and get your king to safety via castling. Avoid moving the same piece twice in the opening!";
  }
  if (lowerMsg.includes('improve') || lowerMsg.includes('better')) {
    return "The fastest way to improve is through deliberate practice: analyze your own games (which you're doing right now!), solve 10-15 tactical puzzles daily, and study one endgame pattern per week. Tactics win games, but understanding basic endgames prevents you from losing won positions. You're on the right track!";
  }
  if (lowerMsg.includes('endgame')) {
    return "Endgames are where games are truly won or lost! Start with king and pawn endgames — learn the concept of opposition and key squares. Then study rook endgames, which are the most common. The golden rule: activate your king! In the endgame, the king is a powerful piece.";
  }
  return "I'm your Checkmate AI coach! I analyze your games and help you understand your mistakes in plain language. Ask me about specific moves, openings, tactical patterns, or how to improve your overall game. To unlock full AI coaching, add a Groq or OpenAI API key to the `.env.local` file.";
}
