/** Streaming client for POST /api/assistant/chat (server-sent events). */
import type { AssistantMessage } from '@/lib/storage/assistant';
import { ApiError } from './http';

type Wire = Pick<AssistantMessage, 'role' | 'content' | 'images' | 'docs'>;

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
  if (!res.ok || !res.body) throw await errorOf(res);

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

async function errorOf(res: Response): Promise<ApiError> {
  let code = 'http_error';
  try {
    code = String((await res.json())?.detail?.code ?? code);
  } catch {
    /* non-JSON body */
  }
  return new ApiError(res.status, code, code);
}

async function postRaw(token: string, path: string, body: Blob, type: string): Promise<{ text: string; truncated: boolean }> {
  const res = await fetch(`/api/assistant/${path}`, {
    method: 'POST',
    headers: { 'Content-Type': type, Authorization: `Bearer ${token}` },
    body,
    cache: 'no-store',
  });
  if (!res.ok) throw await errorOf(res);
  return res.json();
}

/** Server-side text extraction for PDF and Word files. */
export const extractDocument = (token: string, file: File) =>
  postRaw(token, `extract?name=${encodeURIComponent(file.name)}`, file, 'application/octet-stream');

/** Speech to text. */
export const transcribe = async (token: string, audio: Blob, mime: string) =>
  (await postRaw(token, 'transcribe', audio, mime)).text;
