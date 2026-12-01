/**
 * Locked-screen assistant (spec F2): saved conversations and the device token, deliberately
 * plaintext like the decoy it replaced. Nothing here touches the vault.
 */
import { getDb } from './db';

export interface AssistantDoc {
  name: string;
  text: string;
}

export interface AssistantMessage {
  role: 'user' | 'assistant';
  content: string;
  ts: number;
  /** data: URLs (JPEG, downscaled on the device). */
  images?: string[];
  docs?: AssistantDoc[];
}

export interface Conversation {
  id: string;
  title: string;
  updatedAt: number;
  messages: AssistantMessage[];
}

interface DeviceToken {
  token: string;
  expiresAt: number;
}

const CHATS_KEY = 'assistantChats';
const LEGACY_CHAT_KEY = 'assistantChat';
const TOKEN_KEY = 'assistantToken';

export async function listConversations(): Promise<Conversation[]> {
  const db = await getDb();
  let chats = (await db.get('meta', CHATS_KEY)) as Conversation[] | undefined;
  if (!Array.isArray(chats)) {
    chats = [];
    // One-time migration from the single-conversation format.
    const legacy = await db.get('meta', LEGACY_CHAT_KEY);
    if (Array.isArray(legacy) && legacy.length) {
      const msgs = legacy as AssistantMessage[];
      chats.push({ id: crypto.randomUUID(), title: titleFor(msgs), updatedAt: msgs[msgs.length - 1]!.ts, messages: msgs });
      await db.put('meta', chats, CHATS_KEY);
      await db.delete('meta', LEGACY_CHAT_KEY);
    }
  }
  return chats.sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function saveConversation(chat: Conversation): Promise<void> {
  const chats = (await listConversations()).filter((c) => c.id !== chat.id);
  await (await getDb()).put('meta', [chat, ...chats], CHATS_KEY);
}

export async function deleteConversation(id: string): Promise<void> {
  const chats = (await listConversations()).filter((c) => c.id !== id);
  await (await getDb()).put('meta', chats, CHATS_KEY);
}

export function titleFor(messages: AssistantMessage[]): string {
  const first = messages.find((m) => m.role === 'user');
  const text = first?.content.trim() || first?.docs?.[0]?.name || (first?.images?.length ? 'Image' : '');
  if (!text) return 'New chat';
  return text.length > 48 ? `${text.slice(0, 47)}…` : text;
}

export async function getDeviceToken(): Promise<DeviceToken | null> {
  const v = await (await getDb()).get('meta', TOKEN_KEY);
  return v && typeof v === 'object' && 'token' in v ? (v as DeviceToken) : null;
}

export async function setDeviceToken(token: DeviceToken): Promise<void> {
  await (await getDb()).put('meta', token, TOKEN_KEY);
}
