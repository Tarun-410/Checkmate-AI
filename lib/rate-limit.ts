// Per-user distributed rate limiting backed by Supabase Postgres (consume_ai_rate_limit RPC),
// with an in-memory fallback only if the DB migration has not been applied yet.
import type { SupabaseClient } from '@supabase/supabase-js';

export interface RateLimitRule {
  windowSeconds: number;
  maxRequests: number;
}

export interface RateLimitResult {
  allowed: boolean;
  retryAfterSeconds: number;
}

export const AI_RATE_LIMITS: Record<'/api/coach' | '/api/analyze', RateLimitRule[]> = {
  '/api/coach': [
    { windowSeconds: 60, maxRequests: 15 },
    { windowSeconds: 3600, maxRequests: 60 },
  ],
  '/api/analyze': [
    { windowSeconds: 60, maxRequests: 5 },
    { windowSeconds: 3600, maxRequests: 20 },
  ],
};

// Local fallback store used strictly when the Supabase RPC function is not yet deployed.
const memoryStore = new Map<string, { windowStart: number; count: number }>();

function checkMemoryRateLimit(
  userId: string,
  route: string,
  rule: RateLimitRule
): RateLimitResult {
  const key = `${userId}:${route}:${rule.windowSeconds}`;
  const now = Date.now();
  const windowMs = rule.windowSeconds * 1000;
  const entry = memoryStore.get(key);

  if (!entry || entry.windowStart + windowMs <= now) {
    memoryStore.set(key, { windowStart: now, count: 1 });
    return { allowed: true, retryAfterSeconds: rule.windowSeconds };
  }

  const retryAfterSeconds = Math.max(1, Math.ceil((entry.windowStart + windowMs - now) / 1000));
  if (entry.count >= rule.maxRequests) {
    return { allowed: false, retryAfterSeconds };
  }

  entry.count += 1;
  return { allowed: true, retryAfterSeconds };
}

export async function enforceUserRateLimit(
  supabase: SupabaseClient,
  userId: string,
  route: '/api/coach' | '/api/analyze'
): Promise<RateLimitResult> {
  const rules = AI_RATE_LIMITS[route];

  for (const rule of rules) {
    const { data, error } = await supabase.rpc('consume_ai_rate_limit', {
      p_route: route,
      p_window_seconds: rule.windowSeconds,
      p_max_requests: rule.maxRequests,
    });

    if (error) {
      // Fallback gracefully when the SQL migration hasn't been applied yet
      const fallback = checkMemoryRateLimit(userId, route, rule);
      if (!fallback.allowed) return fallback;
      continue;
    }

    const row = Array.isArray(data) ? data[0] : data;
    if (row && row.allowed === false) {
      return {
        allowed: false,
        retryAfterSeconds: Math.max(1, Number(row.retry_after) || rule.windowSeconds),
      };
    }
  }

  return { allowed: true, retryAfterSeconds: 0 };
}
