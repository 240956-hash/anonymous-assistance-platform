import { useSyncExternalStore } from 'react';

import { newClientId, sendMessage } from './requests';
import { encryptedStorage } from './supabase';

// Messages that the server has not confirmed yet (AAP-72). Quick exit,
// leaving the app or closing it must not lose them, so they are also kept on
// the phone, encrypted like the session, and removed once the chat has them.
// Never logged.
export type OutgoingMessage = {
  // Made once per message: with the same ID the server keeps one message,
  // however many times it is sent.
  clientId: string;
  requestId: string;
  text: string;
  //   sending: on its way;
  //   sent:    the server has it, the chat has not shown it yet;
  //   failed:  no answer or a refusal, the user can retry.
  state: 'sending' | 'sent' | 'failed';
};

const STORE_KEY = 'outbox';

// Oldest first.
let messages: OutgoingMessage[] = [];
let loading: Promise<void> | null = null;
// The last write: every write waits for the one before it.
let saving: Promise<void> = Promise.resolve();
const listeners = new Set<() => void>();

export function onOutboxChange(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getOutbox(): OutgoingMessage[] {
  return messages;
}

export function useOutbox(): OutgoingMessage[] {
  return useSyncExternalStore(onOutboxChange, getOutbox);
}

function show(next: OutgoingMessage[]) {
  messages = next;
  listeners.forEach((listener) => listener());
}

// Shows the change at once. Resolves when it is kept on the phone.
async function change(next: OutgoingMessage[]): Promise<void> {
  show(next);
  // What was kept before is read first, or this write would erase it.
  await loadOutbox();
  saving = saving.then(save);
  await saving;
}

async function save(): Promise<void> {
  try {
    if (messages.length === 0) {
      await encryptedStorage.removeItem(STORE_KEY);
    } else {
      await encryptedStorage.setItem(STORE_KEY, JSON.stringify(messages));
    }
  } catch {
    // Then the messages stay in memory until the app is closed.
  }
}

// Reads the messages kept on the phone, once per start of the app.
export function loadOutbox(): Promise<void> {
  loading ??= read().then((kept) => {
    if (kept.length > 0) {
      show([...kept, ...messages]);
    }
  });
  return loading;
}

async function read(): Promise<OutgoingMessage[]> {
  try {
    const value: unknown = JSON.parse((await encryptedStorage.getItem(STORE_KEY)) ?? '[]');
    if (Array.isArray(value)) {
      // The app was closed while sending: the answer is unknown.
      return value
        .filter(isOutgoingMessage)
        .map((message) => (message.state === 'sending' ? { ...message, state: 'failed' } : message));
    }
  } catch {
    // An unreadable value is an empty outbox.
  }
  return [];
}

function isOutgoingMessage(value: unknown): value is OutgoingMessage {
  const message = value as Partial<Record<keyof OutgoingMessage, unknown>> | null;
  return (
    typeof message?.clientId === 'string' &&
    typeof message.requestId === 'string' &&
    typeof message.text === 'string' &&
    (message.state === 'sending' || message.state === 'sent' || message.state === 'failed')
  );
}

// Sends a new message. Never throws: the result is the state of the message.
export async function send(requestId: string, text: string): Promise<void> {
  const message: OutgoingMessage = { clientId: newClientId(), requestId, text, state: 'sending' };
  await change([...messages, message]);
  await deliver(message);
}

// Sends a failed message again, under the same client ID.
export async function retry(clientId: string): Promise<void> {
  const message = messages.find((m) => m.clientId === clientId);
  if (message?.state !== 'failed') {
    return;
  }
  await setState(clientId, 'sending');
  await deliver(message);
}

async function deliver({ requestId, text, clientId }: OutgoingMessage): Promise<void> {
  let state: OutgoingMessage['state'] = 'sent';
  try {
    await sendMessage(requestId, text, clientId);
  } catch {
    state = 'failed';
  }
  await setState(clientId, state);
}

// Does nothing for a message that was removed meanwhile.
async function setState(clientId: string, state: OutgoingMessage['state']): Promise<void> {
  if (messages.some((m) => m.clientId === clientId)) {
    await change(messages.map((m) => (m.clientId === clientId ? { ...m, state } : m)));
  }
}

async function keepOnly(wanted: (message: OutgoingMessage) => boolean): Promise<void> {
  await loadOutbox();
  if (!messages.every(wanted)) {
    await change(messages.filter(wanted));
  }
}

// The chat has these messages from the server now.
export function confirmDelivered(clientIds: string[]): Promise<void> {
  const delivered = new Set(clientIds);
  return keepOnly((message) => !delivered.has(message.clientId));
}

// The user gives up on a message.
export function discard(clientId: string): Promise<void> {
  return keepOnly((message) => message.clientId !== clientId);
}

// With the request they belong to.
export function discardRequest(requestId: string): Promise<void> {
  return keepOnly((message) => message.requestId !== requestId);
}

// Forgets the messages of requests that no longer exist.
export function keepRequests(requestIds: string[]): Promise<void> {
  const existing = new Set(requestIds);
  return keepOnly((message) => existing.has(message.requestId));
}

// With the account.
export async function clearOutbox(): Promise<void> {
  await loadOutbox();
  await change([]);
}
