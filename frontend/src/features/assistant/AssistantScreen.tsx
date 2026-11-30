/**
 * The locked screen (spec F2): a working AI chat assistant. Tapping the title five times quickly
 * opens the lock screen. This is also exactly what a wrong password shows.
 */
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { Icon } from '@/components/Icon';
import { useMultiTap } from '@/hooks/useMultiTap';
import { streamAssistant } from '@/lib/api/assistant';
import { ApiError } from '@/lib/api/http';
import { clearChat, getDeviceToken, loadChat, saveChat, type AssistantMessage } from '@/lib/storage/assistant';
import { useSession } from '@/state/session';

const NOT_CONNECTED = "Claude isn't connected on this device yet.";
const ERRORS: Record<string, string> = {
  rate_limited: "You've reached the message limit for now. Please try again later.",
  assistant_busy: 'Claude is busy right now. Please try again in a moment.',
  no_token: NOT_CONNECTED,
  unauthorized: NOT_CONNECTED,
};
const GENERIC_ERROR = 'Claude is unavailable right now. Please try again later.';
const OFFLINE_ERROR = "Couldn't connect. Check your internet connection.";

export function AssistantScreen() {
  const setPhase = useSession((s) => s.setPhase);
  const onTitleTap = useMultiTap(() => setPhase('lock'));
  const [messages, setMessages] = useState<AssistantMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const abort = useRef<AbortController | null>(null);
  const bottom = useRef<HTMLDivElement>(null);

  useEffect(() => {
    void loadChat().then(setMessages);
    return () => abort.current?.abort();
  }, []);

  useEffect(() => {
    bottom.current?.scrollIntoView({ block: 'end' });
  }, [messages, busy]);

  const send = async (e?: FormEvent) => {
    e?.preventDefault();
    const text = draft.trim();
    if (!text || busy) return;
    setError('');
    setDraft('');
    const history: AssistantMessage[] = [...messages, { role: 'user', content: text, ts: Date.now() }];
    setMessages(history);
    void saveChat(history);
    setBusy(true);

    const ctrl = new AbortController();
    abort.current = ctrl;
    let reply = '';
    const show = () =>
      setMessages([...history, { role: 'assistant', content: reply, ts: Date.now() }]);
    try {
      const device = await getDeviceToken();
      if (!device) throw new ApiError(401, 'no_token', 'no token');
      await streamAssistant(
        device.token,
        history.map(({ role, content }) => ({ role, content })),
        (t) => {
          reply += t;
          show();
        },
        ctrl.signal,
      );
    } catch (err) {
      if (ctrl.signal.aborted) return;
      // fetch() rejects with a TypeError when the server can't be reached at all.
      if (err instanceof TypeError) setError(OFFLINE_ERROR);
      else setError(err instanceof ApiError ? (ERRORS[err.code] ?? GENERIC_ERROR) : GENERIC_ERROR);
    } finally {
      setBusy(false);
      abort.current = null;
    }
    if (reply) {
      const done: AssistantMessage[] = [...history, { role: 'assistant', content: reply, ts: Date.now() }];
      setMessages(done);
      void saveChat(done);
    }
  };

  const newChat = async () => {
    abort.current?.abort();
    await clearChat();
    setMessages([]);
    setError('');
    setBusy(false);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    // Enter sends on desktop; phones keep Enter for new lines.
    if (e.key === 'Enter' && !e.shiftKey && window.matchMedia('(pointer: fine)').matches) {
      e.preventDefault();
      void send();
    }
  };

  const waiting = busy && messages[messages.length - 1]?.role === 'user';

  return (
    <div className="screen assistant">
      <header className="topbar">
        <h1 onClick={onTitleTap}>Claude</h1>
        <button className="icon-btn" onClick={() => void newChat()} aria-label="New chat" disabled={messages.length === 0}>
          <Icon name="plus" size={22} />
        </button>
      </header>
      <div className="scroll">
        <div className="content assistant-thread">
          {messages.length === 0 && (
            <div className="assistant-empty">
              <span className="assistant-mark" aria-hidden="true">
                ✦
              </span>
              <h2>How can I help you today?</h2>
            </div>
          )}
          {messages.map((m, i) =>
            m.role === 'user' ? (
              <div key={i} className="assistant-user">
                {m.content}
              </div>
            ) : (
              <div key={i} className="assistant-reply">
                {m.content}
              </div>
            ),
          )}
          {waiting && (
            <div className="assistant-reply assistant-typing" aria-label="Claude is typing">
              <span />
              <span />
              <span />
            </div>
          )}
          {error && (
            <p className="error-text" role="alert">
              {error}
            </p>
          )}
          <div ref={bottom} />
        </div>
      </div>
      <form className="assistant-composer" onSubmit={(e) => void send(e)}>
        <textarea
          className="input"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={onKeyDown}
          placeholder="Message Claude"
          aria-label="Message Claude"
          rows={1}
          maxLength={8000}
        />
        {busy ? (
          <button className="btn" type="button" aria-label="Stop" onClick={() => abort.current?.abort()}>
            <Icon name="stop" size={20} />
          </button>
        ) : (
          <button className="btn" type="submit" aria-label="Send" disabled={!draft.trim()}>
            <Icon name="send" size={20} />
          </button>
        )}
      </form>
    </div>
  );
}
