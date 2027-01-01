// Server-side JSON body reader enforcing a strict byte-size limit before parsing.
import type { NextRequest } from 'next/server';

export type BodyParseResult =
  | { ok: true; data: unknown }
  | { ok: false; status: 400 | 413; error: string };

export async function readJsonBodyWithLimit(
  req: NextRequest,
  maxBytes: number
): Promise<BodyParseResult> {
  const contentLengthHeader = req.headers.get('content-length');
  if (contentLengthHeader) {
    const declared = Number(contentLengthHeader);
    if (Number.isFinite(declared) && declared > maxBytes) {
      return {
        ok: false,
        status: 413,
        error: `Request body exceeds the ${Math.round(maxBytes / 1024)} KB limit.`,
      };
    }
  }

  let raw: string;
  try {
    raw = await req.text();
  } catch {
    return { ok: false, status: 400, error: 'Could not read request body.' };
  }

  if (Buffer.byteLength(raw, 'utf8') > maxBytes) {
    return {
      ok: false,
      status: 413,
      error: `Request body exceeds the ${Math.round(maxBytes / 1024)} KB limit.`,
    };
  }

  try {
    return { ok: true, data: JSON.parse(raw) };
  } catch {
    return { ok: false, status: 400, error: 'Invalid JSON request body.' };
  }
}
