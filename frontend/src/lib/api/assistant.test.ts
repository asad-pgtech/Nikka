import { afterEach, describe, expect, it, vi } from 'vitest';
import { streamAssistant } from './assistant';
import { ApiError } from './http';

function sseResponse(chunks: string[], status = 200): Response {
  const body = new ReadableStream<Uint8Array>({
    start(c) {
      for (const ch of chunks) c.enqueue(new TextEncoder().encode(ch));
      c.close();
    },
  });
  return new Response(body, { status, headers: { 'Content-Type': 'text/event-stream' } });
}

afterEach(() => vi.unstubAllGlobals());

describe('streamAssistant', () => {
  it('joins deltas even when frames are split across chunks', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => sseResponse(['data: {"t":"Hel', 'lo"}\n\ndata: {"t":" there"}\n', '\ndata: {"done":true}\n\n'])));
    let out = '';
    await streamAssistant('tok', [{ role: 'user', content: 'hi' }], (t) => (out += t));
    expect(out).toBe('Hello there');
    const [, init] = (fetch as unknown as ReturnType<typeof vi.fn>).mock.calls[0]!;
    expect((init as RequestInit).headers).toMatchObject({ Authorization: 'Bearer tok' });
  });

  it('raises the server error code', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ detail: { code: 'rate_limited' } }), { status: 429 })));
    await expect(streamAssistant('tok', [{ role: 'user', content: 'hi' }], () => {})).rejects.toMatchObject({
      code: 'rate_limited',
    });
  });

  it('raises when the stream reports an error mid-reply', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => sseResponse(['data: {"t":"par"}\n\ndata: {"error":"assistant_failed"}\n\n'])));
    let out = '';
    await expect(streamAssistant('tok', [{ role: 'user', content: 'hi' }], (t) => (out += t))).rejects.toBeInstanceOf(ApiError);
    expect(out).toBe('par');
  });
});
