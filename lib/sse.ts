/** Reads the coach's Server-Sent Events, buffering lines split across network chunks. */
export async function readCoachStream(
  response: Response,
  onText: (soFar: string) => void
): Promise<string> {
  if (!response.ok || !response.body) {
    const body = await response.json().catch(() => null);
    throw new Error(body?.error ?? 'The coaching request failed.');
  }
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let text = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() ?? '';
    for (const line of lines) {
      if (!line.startsWith('data: ') || line === 'data: [DONE]') continue;
      const delta = JSON.parse(line.slice(6)).choices?.[0]?.delta?.content ?? '';
      if (delta) onText((text += delta));
    }
  }
  if (!text) throw new Error('Empty coaching response');
  return text;
}
