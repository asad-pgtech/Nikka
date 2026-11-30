/**
 * Locked-screen assistant (spec F2): conversation history and the device token, deliberately
 * plaintext like the decoy it replaced. Nothing here touches the vault.
 */
import { getDb } from './db';

export interface AssistantMessage {
  role: 'user' | 'assistant';
  content: string;
  ts: number;
}

interface DeviceToken {
  token: string;
  expiresAt: number;
}

const CHAT_KEY = 'assistantChat';
const TOKEN_KEY = 'assistantToken';

export async function loadChat(): Promise<AssistantMessage[]> {
  const v = await (await getDb()).get('meta', CHAT_KEY);
  return Array.isArray(v) ? (v as AssistantMessage[]) : [];
}

export async function saveChat(messages: AssistantMessage[]): Promise<void> {
  await (await getDb()).put('meta', messages, CHAT_KEY);
}

export async function clearChat(): Promise<void> {
  await (await getDb()).delete('meta', CHAT_KEY);
}

export async function getDeviceToken(): Promise<DeviceToken | null> {
  const v = await (await getDb()).get('meta', TOKEN_KEY);
  return v && typeof v === 'object' && 'token' in v ? (v as DeviceToken) : null;
}

export async function setDeviceToken(token: DeviceToken): Promise<void> {
  await (await getDb()).put('meta', token, TOKEN_KEY);
}
