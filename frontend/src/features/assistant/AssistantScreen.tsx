/**
 * The locked screen (spec F2): "Polygon AI Bot", a working AI chat assistant with saved chats,
 * image/document attachments and speech to text. Tapping the title seven times quickly opens the
 * lock screen.
 */
import { useEffect, useRef, useState, type ChangeEvent, type FormEvent, type KeyboardEvent } from 'react';
import { Icon } from '@/components/Icon';
import { Sheet } from '@/components/ui';
import { useMultiTap } from '@/hooks/useMultiTap';
import { extractDocument, streamAssistant, transcribe } from '@/lib/api/assistant';
import { ApiError } from '@/lib/api/http';
import { VoiceRecorder } from '@/lib/media/voice';
import {
  deleteConversation,
  getDeviceToken,
  listConversations,
  saveConversation,
  titleFor,
  type AssistantDoc,
  type AssistantMessage,
  type Conversation,
} from '@/lib/storage/assistant';
import { useSession } from '@/state/session';

export const BOT_NAME = 'Polygon AI Bot';
const LOGO = '/icons/polygon-logo.png';

const NOT_CONNECTED = "Polygon AI isn't connected on this device yet.";
const ERRORS: Record<string, string> = {
  rate_limited: "You've reached the message limit for now. Please try again later.",
  assistant_busy: 'Polygon AI is busy right now. Please try again in a moment.',
  no_token: NOT_CONNECTED,
  unauthorized: NOT_CONNECTED,
  unreadable_file: "Couldn't read that file. Try a PDF, Word (.docx) or text file.",
  too_large: 'That file is too large (max 4 MB).',
};
const GENERIC_ERROR = 'Polygon AI is unavailable right now. Please try again later.';
const OFFLINE_ERROR = "Couldn't connect. Check your internet connection.";

const TEXT_EXT = /\.(txt|md|markdown|csv|tsv|json|xml|html?|log|ya?ml|py|js|ts|java|c|cpp|cs|go|rb|php|sql)$/i;
const SERVER_DOC_EXT = /\.(pdf|docx)$/i;
const MAX_FILE_BYTES = 4 * 1024 * 1024;
const MAX_DOC_CHARS = 60_000;

function errorText(err: unknown): string {
  if (err instanceof TypeError) return OFFLINE_ERROR; // fetch() could not reach the server
  return err instanceof ApiError ? (ERRORS[err.code] ?? GENERIC_ERROR) : GENERIC_ERROR;
}

async function requireToken(): Promise<string> {
  const device = await getDeviceToken();
  if (!device) throw new ApiError(401, 'no_token', 'no token');
  return device.token;
}

/** Downscale to at most 1024px and re-encode as JPEG, so history and requests stay small. */
async function imageToDataUrl(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 1024 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#fff'; // transparent PNGs would otherwise turn black
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas.toDataURL('image/jpeg', 0.85);
}

async function readDocument(file: File): Promise<AssistantDoc> {
  if (file.size > MAX_FILE_BYTES) throw new ApiError(413, 'too_large', 'too large');
  if (SERVER_DOC_EXT.test(file.name)) {
    const { text } = await extractDocument(await requireToken(), file);
    return { name: file.name, text };
  }
  if (file.type.startsWith('text/') || TEXT_EXT.test(file.name)) {
    return { name: file.name, text: (await file.text()).slice(0, MAX_DOC_CHARS) };
  }
  throw new ApiError(400, 'unreadable_file', 'unsupported');
}

const newChat = (): Conversation => ({ id: crypto.randomUUID(), title: 'New chat', updatedAt: Date.now(), messages: [] });

export function AssistantScreen() {
  const setPhase = useSession((s) => s.setPhase);
  const onTitleTap = useMultiTap(() => setPhase('lock'));
  const [chat, setChat] = useState<Conversation>(newChat);
  const [history, setHistory] = useState<Conversation[] | null>(null);
  const [draft, setDraft] = useState('');
  const [images, setImages] = useState<string[]>([]);
  const [docs, setDocs] = useState<AssistantDoc[]>([]);
  const [busy, setBusy] = useState(false);
  const [preparing, setPreparing] = useState(false);
  const [recording, setRecording] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [error, setError] = useState('');
  const abort = useRef<AbortController | null>(null);
  const recorder = useRef<VoiceRecorder | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const bottom = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // Reopen the most recent chat.
    void listConversations().then((all) => all[0] && setChat(all[0]));
    return () => {
      abort.current?.abort();
      recorder.current?.cancel();
    };
  }, []);

  useEffect(() => {
    bottom.current?.scrollIntoView({ block: 'end' });
  }, [chat.messages, busy]);

  const persist = (c: Conversation) => {
    if (c.messages.length) void saveConversation(c);
  };

  const send = async (e?: FormEvent) => {
    e?.preventDefault();
    const text = draft.trim();
    if ((!text && !images.length && !docs.length) || busy || preparing) return;
    setError('');
    const userMsg: AssistantMessage = {
      role: 'user',
      content: text,
      ts: Date.now(),
      ...(images.length ? { images } : {}),
      ...(docs.length ? { docs } : {}),
    };
    const messages = [...chat.messages, userMsg];
    const base: Conversation = { ...chat, messages, title: titleFor(messages), updatedAt: Date.now() };
    setChat(base);
    persist(base);
    setDraft('');
    setImages([]);
    setDocs([]);
    setBusy(true);

    const ctrl = new AbortController();
    abort.current = ctrl;
    let reply = '';
    const withReply = (): Conversation => ({
      ...base,
      updatedAt: Date.now(),
      messages: [...messages, { role: 'assistant', content: reply, ts: Date.now() }],
    });
    try {
      await streamAssistant(
        await requireToken(),
        messages.map(({ role, content, images: im, docs: d }) => ({ role, content, images: im, docs: d })),
        (t) => {
          reply += t;
          setChat(withReply());
        },
        ctrl.signal,
      );
    } catch (err) {
      if (!ctrl.signal.aborted) setError(errorText(err));
    } finally {
      setBusy(false);
      abort.current = null;
    }
    if (reply) {
      const done = withReply();
      setChat(done);
      persist(done);
    }
  };

  const onPickFiles = async (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (!files.length) return;
    setError('');
    setPreparing(true);
    try {
      for (const file of files) {
        if (file.type.startsWith('image/')) {
          if (images.length >= 4) continue;
          const url = await imageToDataUrl(file);
          setImages((list) => (list.length < 4 ? [...list, url] : list));
        } else {
          const doc = await readDocument(file);
          setDocs((list) => (list.length < 3 ? [...list, doc] : list));
        }
      }
    } catch (err) {
      setError(errorText(err));
    } finally {
      setPreparing(false);
    }
  };

  const toggleMic = async () => {
    setError('');
    if (recording) {
      setRecording(false);
      const rec = await recorder.current?.stop();
      recorder.current = null;
      if (!rec || rec.durationMs < 400) return;
      setTranscribing(true);
      try {
        const text = await transcribe(await requireToken(), rec.blob, rec.mime);
        if (text) setDraft((d) => (d.trim() ? `${d.trimEnd()} ${text}` : text));
      } catch (err) {
        setError(errorText(err));
      } finally {
        setTranscribing(false);
      }
      return;
    }
    try {
      const r = new VoiceRecorder();
      await r.start();
      recorder.current = r;
      setRecording(true);
    } catch {
      setError('Microphone access is needed for voice input.');
    }
  };

  const openHistory = async () => setHistory(await listConversations());

  const startNewChat = () => {
    abort.current?.abort();
    setChat(newChat());
    setError('');
    setBusy(false);
    setHistory(null);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    // Enter sends on desktop; phones keep Enter for new lines.
    if (e.key === 'Enter' && !e.shiftKey && window.matchMedia('(pointer: fine)').matches) {
      e.preventDefault();
      void send();
    }
  };

  const messages = chat.messages;
  const waiting = busy && messages[messages.length - 1]?.role === 'user';
  const canSend = (draft.trim() || images.length || docs.length) && !preparing;

  return (
    <div className="screen assistant">
      <header className="topbar">
        <button className="icon-btn" onClick={() => void openHistory()} aria-label="Chat history">
          <Icon name="clock" size={22} />
        </button>
        <h1 className="assistant-title" onClick={onTitleTap}>
          <img src={LOGO} alt="" width={28} height={28} />
          {BOT_NAME}
        </h1>
        <button className="icon-btn" onClick={startNewChat} aria-label="New chat" disabled={messages.length === 0}>
          <Icon name="plus" size={22} />
        </button>
      </header>
      <div className="scroll">
        <div className="content assistant-thread">
          {messages.length === 0 && (
            <div className="assistant-empty">
              <img src={LOGO} alt="" width={88} height={88} />
              <h2>How can I help you today?</h2>
              <p className="muted small">Ask anything, attach an image or document, or tap the mic to speak.</p>
            </div>
          )}
          {messages.map((m, i) =>
            m.role === 'user' ? (
              <div key={i} className="assistant-user">
                {m.images?.map((src, j) => <img key={j} className="assistant-img" src={src} alt="Attached image" />)}
                {m.docs?.map((d, j) => (
                  <span key={j} className="assistant-doc">
                    <Icon name="file" size={16} />
                    {d.name}
                  </span>
                ))}
                {m.content && <div>{m.content}</div>}
              </div>
            ) : (
              <div key={i} className="assistant-reply">
                {m.content}
              </div>
            ),
          )}
          {waiting && (
            <div className="assistant-reply assistant-typing" aria-label="Polygon AI is typing">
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
        {(images.length > 0 || docs.length > 0 || preparing) && (
          <div className="assistant-pending">
            {images.map((src, i) => (
              <span key={i} className="assistant-chip">
                <img src={src} alt="" />
                <button type="button" aria-label="Remove image" onClick={() => setImages((l) => l.filter((_, j) => j !== i))}>
                  <Icon name="close" size={14} />
                </button>
              </span>
            ))}
            {docs.map((d, i) => (
              <span key={i} className="assistant-chip doc">
                <Icon name="file" size={16} />
                <span className="ellipsis">{d.name}</span>
                <button type="button" aria-label={`Remove ${d.name}`} onClick={() => setDocs((l) => l.filter((_, j) => j !== i))}>
                  <Icon name="close" size={14} />
                </button>
              </span>
            ))}
            {preparing && <span className="small muted">Reading file…</span>}
          </div>
        )}
        <div className="assistant-input-row">
          <button type="button" className="icon-btn" aria-label="Attach image or document" onClick={() => fileInput.current?.click()} disabled={busy}>
            <Icon name="attach" size={22} />
          </button>
          <textarea
            className="input"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={onKeyDown}
            placeholder={recording ? 'Listening… tap stop when done' : transcribing ? 'Transcribing…' : 'Message Polygon AI'}
            aria-label="Message Polygon AI"
            rows={1}
            maxLength={8000}
            disabled={recording || transcribing}
          />
          <button
            type="button"
            className={`icon-btn${recording ? ' recording' : ''}`}
            aria-label={recording ? 'Stop recording' : 'Speak'}
            onClick={() => void toggleMic()}
            disabled={busy || transcribing}
          >
            <Icon name={recording ? 'stop' : 'mic'} size={22} />
          </button>
          {busy ? (
            <button className="btn" type="button" aria-label="Stop" onClick={() => abort.current?.abort()}>
              <Icon name="stop" size={20} />
            </button>
          ) : (
            <button className="btn" type="submit" aria-label="Send" disabled={!canSend || recording}>
              <Icon name="send" size={20} />
            </button>
          )}
        </div>
        <input
          ref={fileInput}
          type="file"
          hidden
          multiple
          accept="image/*,.pdf,.docx,.txt,.md,.csv,.json,text/*"
          onChange={(e) => void onPickFiles(e)}
        />
      </form>

      {history && (
        <Sheet title="Chats" onClose={() => setHistory(null)}>
          <button className="btn block" onClick={startNewChat}>
            New chat
          </button>
          {history.length === 0 ? (
            <p className="muted">No saved chats yet.</p>
          ) : (
            <div className="assistant-history">
              {history.map((c) => (
                <div key={c.id} className={`row assistant-history-item${c.id === chat.id ? ' active' : ''}`}>
                  <button
                    className="grow"
                    onClick={() => {
                      abort.current?.abort();
                      setChat(c);
                      setError('');
                      setHistory(null);
                    }}
                  >
                    <div className="ellipsis">{c.title}</div>
                    <div className="tiny muted">{new Date(c.updatedAt).toLocaleString()}</div>
                  </button>
                  <button
                    className="icon-btn"
                    aria-label={`Delete "${c.title}"`}
                    onClick={async () => {
                      await deleteConversation(c.id);
                      if (c.id === chat.id) setChat(newChat());
                      setHistory(await listConversations());
                    }}
                  >
                    <Icon name="trash" size={18} />
                  </button>
                </div>
              ))}
            </div>
          )}
        </Sheet>
      )}
    </div>
  );
}
