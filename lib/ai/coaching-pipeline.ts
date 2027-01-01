// ============================================================
// OpenAI Coaching Pipeline
// Converts Stockfish raw analysis into human-friendly coaching text
// ============================================================
import OpenAI from 'openai';
import type { AnalysisGameType, CoachingMessage, MistakeType, PlayerColor } from '@/types';
import { getCoachDifficultyByRating } from '@/lib/chess/coach-difficulty';

// Ignore the placeholder values copied from .env.local.example
const realKey = (key?: string) => (key && !key.includes('your-') ? key : undefined);
const openAIKey = realKey(process.env.OPENAI_API_KEY);
const groqKey = realKey(process.env.GROQ_API_KEY);
// A Groq key pasted into OPENAI_API_KEY by accident
const misplacedGroqKey = openAIKey?.startsWith('gsk_') ? openAIKey : undefined;

// An explicit CHATBOT_PROVIDER always wins; otherwise pick whichever key exists
const provider = process.env.CHATBOT_PROVIDER?.toLowerCase();
const useGroq =
  provider === 'groq' ||
  (provider !== 'openai' && Boolean(groqKey || misplacedGroqKey));

const apiKey = useGroq
  ? groqKey || misplacedGroqKey
  : misplacedGroqKey
  ? undefined
  : openAIKey;

const baseURL = useGroq ? 'https://api.groq.com/openai/v1' : undefined;
// Groq has shut these down, and older .env.local files still name them
const RETIRED_GROQ_MODELS = ['llama-3.3-70b-versatile', 'llama-3.1-8b-instant'];
const groqModel = process.env.GROQ_MODEL;
const MODEL = useGroq
  ? groqModel && !RETIRED_GROQ_MODELS.includes(groqModel)
    ? groqModel
    : 'openai/gpt-oss-120b'
  : (process.env.OPENAI_MODEL ?? 'gpt-4o-mini');

// gpt-oss models think before answering, and that thinking uses up max_tokens
const isReasoningModel = MODEL.includes('gpt-oss');
const reasoning = isReasoningModel ? { reasoning_effort: 'low' as const } : {};
const headroom = isReasoningModel ? 1000 : 0;

const openai = new OpenAI({
  apiKey: apiKey || 'dummy-key',
  baseURL: baseURL,
});

export const isAiConfigured = !!apiKey;

/**
 * Generate a coaching-level system prompt based on player rating
 * Adapts language complexity for beginners vs. advanced players
 */
function getCoachingSystemPrompt(playerRating?: number): string {
  const difficulty = getCoachDifficultyByRating(playerRating);

  return `You are Checkmate AI, a friendly and encouraging chess coach.
You are coaching a ${difficulty.label} chess player${playerRating ? ` (rated ~${playerRating})` : ''}.

Your coaching style:
- Use clear, conversational language appropriate for a ${difficulty.label} player
- ${playerRating && playerRating < 1000 ? 'Avoid technical jargon. Explain everything simply.' : 'Use some chess terminology but always explain it.'}
- Be encouraging and constructive — mistakes are learning opportunities
- Focus on WHY a move is bad, not just WHAT the best move is
- Reference concrete pieces and squares (e.g. "your bishop on c4")
- Keep explanations concise (2-4 sentences for mistakes)
- Use analogies and patterns to make concepts memorable

Formatting guidelines (CRITICAL):
- Structure your answer cleanly: use subheadings (e.g., "### Why this move is tricky") if addressing multiple points or concepts
- Use bullet points or numbered lists to break down multiple threats, steps, or suggestions
- Wrap all chess moves and notations (e.g., \`e4\`, \`Nf3\`, \`Bxe5\`, \`1. e4\`) in inline code backticks (\`move\`) so they stand out clearly
- Use bold text for key principles, tactical ideas (like **pin**, **fork**, **skewer**), or warnings
- Keep paragraphs short (maximum 2-3 sentences each) to make the text easily digestible`;
}

/**
 * Generate AI explanations for a batch of mistakes from one game
 * Batches to reduce API calls
 */
export async function generateMistakeExplanations(
  mistakes: Array<{
    moveNumber: number;
    moveSan: string;
    mistakeType: MistakeType;
    evalSwing: number;
    bestMoveSan?: string;
    positionFen: string;
  }>,
  playerRating?: number,
  gameType?: AnalysisGameType,
  playerColor: PlayerColor = 'w'
): Promise<string[]> {
  if (mistakes.length === 0) return [];

  const list = mistakes
    .map((m, i) => {
      const lost = Math.abs(m.evalSwing / 100).toFixed(1);
      const side = m.positionFen.split(' ')[1] === 'w' ? 'White' : 'Black';
      const label =
        m.mistakeType === 'miss'
          ? 'miss — failed to capitalize on opponent error'
          : m.mistakeType;
      return `${i + 1}. ${side} played ${m.moveSan} on move ${m.moveNumber} (${label}, lost ${lost} pawns vs best). Stockfish preferred ${m.bestMoveSan ?? 'another move'}. FEN before the move: ${m.positionFen}`;
    })
    .join('\n');

  const myColorName = playerColor === 'b' ? 'Black' : 'White';
  const botColorName = playerColor === 'b' ? 'White' : 'Black';
  const focusNote =
    gameType === 'coach'
      ? `The user played ${myColorName} against a computer coach bot (${botColorName}). Focus advice on the user (${myColorName}); for ${botColorName} mistakes, briefly note what the bot missed and how ${myColorName} could take advantage.`
      : gameType === 'friend'
      ? 'This was a friendly two-player game (White vs Black). Explicitly state whether White or Black made each mistake.'
      : '';

  const prompt = `Explain each of these chess moves in 1-3 encouraging sentences: why it has the stated classification (for a "miss", explain what winning/strong tactic or advantage was missed after the opponent's error) and what was missed. ${focusNote} Only claim tactics you can verify from the FEN.

${list}

Reply with JSON only: {"explanations": ["...", "..."]} with exactly ${mistakes.length} strings in the same order.`;

  try {
    const response = await openai.chat.completions.create({
      model: MODEL,
      messages: [
        { role: 'system', content: getCoachingSystemPrompt(playerRating) },
        { role: 'user', content: prompt },
      ],
      temperature: 0.5,
      max_tokens: Math.min(4000, 200 + mistakes.length * 120) + headroom,
      ...reasoning,
      response_format: { type: 'json_object' },
    });

    const parsed = JSON.parse(response.choices[0]?.message?.content ?? '{}');
    return Array.isArray(parsed.explanations)
      ? parsed.explanations.map((e: unknown) => (typeof e === 'string' ? e : ''))
      : [];
  } catch (error) {
    console.error('AI explanation error:', error);
    return []; // the client shows an engine-based fallback
  }
}

/**
 * Streaming coaching chat response
 * Returns an async stream of text chunks for real-time display
 */
export async function streamCoachingResponse(
  userMessage: string,
  context: {
    playerRating?: number;
    currentFen?: string;
    currentMoveContext?: string;
    sessionHistory?: CoachingMessage[];
    gameContext?: {
      blunderCount: number;
      mistakeCount?: number;
      missCount?: number;
      inaccuracyCount: number;
      averageAccuracy: number;
      gameType?: AnalysisGameType;
      playerColor?: PlayerColor;
    };
  }
) {
  const messages: OpenAI.Chat.ChatCompletionMessageParam[] = [
    { role: 'system', content: getCoachingSystemPrompt(context.playerRating) },
  ];

  // Add game context if available
  if (context.gameContext) {
    const myColorName = context.gameContext.playerColor === 'b' ? 'Black' : 'White';
    const modeNote =
      context.gameContext.gameType === 'coach'
        ? ` This was a Play vs Coach game where the user played ${myColorName} against a bot; focus coaching advice on ${myColorName}.`
        : context.gameContext.gameType === 'friend'
        ? ' This was a two-player game (White vs Black); clarify whether White or Black played each move.'
        : '';
    const extraCounts = [
      context.gameContext.mistakeCount !== undefined
        ? `${context.gameContext.mistakeCount} mistakes`
        : null,
      context.gameContext.missCount !== undefined && context.gameContext.missCount > 0
        ? `${context.gameContext.missCount} misses`
        : null,
    ]
      .filter(Boolean)
      .join(', ');
    messages.push({
      role: 'system',
      content: `Current game stats: ${context.gameContext.blunderCount} blunders, ${extraCounts ? `${extraCounts}, ` : ''}${context.gameContext.inaccuracyCount} inaccuracies, ${context.gameContext.averageAccuracy}% accuracy.${modeNote}`,
    });
  }

  if (context.currentFen) {
    messages.push({ role: 'system', content: `Board position (FEN): ${context.currentFen}` });
  }

  if (context.currentMoveContext) {
    messages.push({
      role: 'system',
      content: `Current position context: ${context.currentMoveContext}`,
    });
  }

  // Add conversation history (last 10 messages to stay within context limits)
  if (context.sessionHistory) {
    const recentHistory = context.sessionHistory.slice(-10);
    for (const msg of recentHistory) {
      // Never let the client inject system messages
      if ((msg.role !== 'user' && msg.role !== 'assistant') || !msg.content) continue;
      messages.push({
        role: msg.role,
        content: msg.content,
      });
    }
  }

  messages.push({ role: 'user', content: userMessage });

  return openai.chat.completions.create({
    model: MODEL,
    messages,
    temperature: 0.8,
    max_tokens: 600 + headroom,
    ...reasoning,
    stream: true,
  });
}
