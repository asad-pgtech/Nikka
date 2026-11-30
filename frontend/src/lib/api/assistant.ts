/** Streaming client for POST /api/assistant/chat (server-sent events). */
import type { AssistantMessage } from '@/lib/storage/assistant';
import { ApiError } from './http';

type Wire = Pick<AssistantMessage, 'role' | 'content'>;

/** Calls onDelta for each text chunk; resolves when the reply is complete. */
export async function streamAssistant(
  token: string,
  messages: Wire[],
  onDelta: (text: string) => void,
  signal?: AbortSignal,
): Promise<void> {
  const res = await fetch('/api/assistant/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ messages }),
    signal,
    cache: 'no-store',
  });
  if (!res.ok || !res.body) {
    let code = 'http_error';
    try {
      code = String((await res.json())?.detail?.code ?? code);
    } catch {
      /* non-JSON body */
    }
    throw new ApiError(res.status, code, code);
  }

  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = '';
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += value;
    let end: number;
    while ((end = buffer.indexOf('\n\n')) >= 0) {
      const frame = buffer.slice(0, end);
      buffer = buffer.slice(end + 2);
      if (!frame.startsWith('data:')) continue;
      const event = JSON.parse(frame.slice(5)) as { t?: string; done?: boolean; error?: string };
      if (event.t) onDelta(event.t);
      if (event.error) throw new ApiError(502, event.error, event.error);
      if (event.done) return;
    }
  }
}
