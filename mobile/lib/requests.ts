import type { RealtimeChannel } from '@supabase/supabase-js';
import * as Crypto from 'expo-crypto';

import { supabase } from './supabase';

// Requests and chat with a specialist (AAP-43).
// Server side: supabase/migrations/*_requests_and_chat.sql. The server sets
// status and assignment; the user can only create, write and close.
// Errors here are fixed strings: request and message texts are never logged.

export type RequestCategory = 'legal' | 'psych';
export type RequestStatus = 'new' | 'in_progress' | 'answered' | 'closed';

export type AssistanceRequest = {
  id: string;
  category: RequestCategory;
  text: string;
  status: RequestStatus;
  created_at: string;
  closed_at: string | null;
};

export type ChatMessage = {
  id: string;
  request_id: string;
  author_role: 'user' | 'specialist';
  text: string;
  created_at: string;
  // Made by the author's app: recognises a message that this phone sent.
  client_id: string;
};

// The longest text the server takes, for a request and for a message.
export const MAX_TEXT_LENGTH = 5000;

// The server answered with a refusal, so nothing was saved. After any other
// error it is unknown whether the server got the data: the answer may be lost.
export class RejectedError extends Error {}

const REQUEST_FIELDS = 'id, category, text, status, created_at, closed_at';
const MESSAGE_FIELDS = 'id, request_id, author_role, text, created_at, client_id';

// Raised by delete_request.
const NOT_FOUND = 'P0002';

async function currentUserId(): Promise<string> {
  const { data } = await supabase.auth.getSession();
  const id = data.session?.user.id;
  if (!id) {
    throw new Error('Not signed in');
  }
  return id;
}

// The app makes the ID, once per request, and reuses it on every retry: the
// server keeps one request per ID, so a lost answer or a second tap never
// creates a duplicate.
export async function createRequest(id: string, category: RequestCategory, text: string): Promise<void> {
  const userId = await currentUserId();
  const { error, status } = await supabase
    .from('requests')
    .upsert({ id, user_id: userId, category, text }, { onConflict: 'id', ignoreDuplicates: true });
  if (error) {
    const rejected = error.code !== '' && status >= 400 && status < 500;
    throw new (rejected ? RejectedError : Error)('Could not create the request');
  }
}

// Null when there is no such request, for example after it was deleted.
export async function getRequest(requestId: string): Promise<AssistanceRequest | null> {
  const { data, error } = await supabase
    .from('requests')
    .select(REQUEST_FIELDS)
    .eq('id', requestId)
    .maybeSingle();
  if (error) {
    throw new Error('Could not load the request');
  }
  return data as AssistanceRequest | null;
}

export async function listRequests(): Promise<AssistanceRequest[]> {
  const { data, error } = await supabase
    .from('requests')
    .select(REQUEST_FIELDS)
    .order('created_at', { ascending: false });
  if (error) {
    throw new Error('Could not load requests');
  }
  return (data ?? []) as AssistanceRequest[];
}

export async function closeRequest(requestId: string): Promise<void> {
  const { error } = await supabase.from('requests').update({ status: 'closed' }).eq('id', requestId);
  if (error) {
    throw new Error('Could not close the request');
  }
}

export async function listMessages(requestId: string): Promise<ChatMessage[]> {
  const { data, error } = await supabase
    .from('messages')
    .select(MESSAGE_FIELDS)
    .eq('request_id', requestId)
    .order('created_at', { ascending: true });
  if (error) {
    throw new Error('Could not load messages');
  }
  return (data ?? []) as ChatMessage[];
}

// Make the client ID once per message and reuse it on every retry: the
// server keeps one message per author and client ID.
export function newClientId(): string {
  return Crypto.randomUUID();
}

export async function sendMessage(requestId: string, text: string, clientId: string): Promise<void> {
  const userId = await currentUserId();
  const { error } = await supabase
    .from('messages')
    .upsert(
      { request_id: requestId, author_id: userId, author_role: 'user', text, client_id: clientId },
      { onConflict: 'author_id,client_id', ignoreDuplicates: true },
    );
  if (error) {
    throw new Error('Could not send the message');
  }
}

// New messages of one request, through Realtime. The server delivers only
// rows the user may read. Call the returned function to stop listening.
export function subscribeToMessages(requestId: string, onMessage: (m: ChatMessage) => void): () => void {
  const channel: RealtimeChannel = supabase
    .channel(`messages:${requestId}`)
    .on(
      'postgres_changes',
      { event: 'INSERT', schema: 'public', table: 'messages', filter: `request_id=eq.${requestId}` },
      (payload) => onMessage(payload.new as ChatMessage),
    )
    .subscribe();
  return () => {
    void supabase.removeChannel(channel);
  };
}

// Deletes one of the user's requests with all its messages (AAP-47). The
// server checks that the request is the caller's; there is no direct delete.
// A request that is already gone counts as deleted: the answer to the first
// attempt may have been lost.
export async function deleteRequest(requestId: string): Promise<void> {
  const { error } = await supabase.rpc('delete_request', { request_id: requestId });
  if (error && error.code !== NOT_FOUND) {
    throw new Error('Could not delete the request');
  }
}
