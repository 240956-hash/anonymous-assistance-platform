import { currentUserId } from './auth';
import { AppError, dbError } from './errors';
import { supabase } from './supabase';

// Requests assigned to the signed-in specialist (AAP-43 schema). RLS returns
// only assigned rows. user_id is never selected: the specialist does not see
// who wrote, and the interface names the author only as «Пользователь».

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

const REQUEST_FIELDS = 'id, category, text, status, created_at, closed_at';

// Newest first. A null status means every status.
export async function listRequests(status: RequestStatus | null): Promise<AssistanceRequest[]> {
  let query = supabase.from('requests').select(REQUEST_FIELDS);
  if (status) {
    query = query.eq('status', status);
  }
  const { data, error } = await query.order('created_at', { ascending: false });
  if (error) {
    throw dbError(error, 'Не удалось загрузить обращения.');
  }
  return (data ?? []) as AssistanceRequest[];
}

export type ChatMessage = {
  id: string;
  request_id: string;
  author_role: 'user' | 'specialist';
  text: string;
  created_at: string;
};

const MESSAGE_FIELDS = 'id, request_id, author_role, text, created_at';

// Null when the request is not visible any more, for example after it was
// handed to another specialist or deleted by the user.
export async function getRequest(requestId: string): Promise<AssistanceRequest | null> {
  const { data, error } = await supabase.from('requests').select(REQUEST_FIELDS).eq('id', requestId).maybeSingle();
  if (error) {
    throw dbError(error, 'Не удалось загрузить обращение.');
  }
  return data as AssistanceRequest | null;
}

export async function listMessages(requestId: string): Promise<ChatMessage[]> {
  const { data, error } = await supabase
    .from('messages')
    .select(MESSAGE_FIELDS)
    .eq('request_id', requestId)
    .order('created_at', { ascending: true });
  if (error) {
    throw dbError(error, 'Не удалось загрузить переписку.');
  }
  return (data ?? []) as ChatMessage[];
}

// One client ID per message, reused on every retry of that message: the
// server keeps one message per author and client ID.
export function newClientId(): string {
  return crypto.randomUUID();
}

// INSERT ... ON CONFLICT (author_id, client_id) DO NOTHING, so a retry after
// a lost response does not add a second copy. author_id must be auth.uid().
export async function sendMessage(requestId: string, text: string, clientId: string): Promise<void> {
  const userId = await currentUserId();
  if (!userId) {
    throw new AppError('Сессия истекла. Выйдите и войдите снова.', 'session');
  }
  const { error } = await supabase
    .from('messages')
    .upsert(
      { request_id: requestId, author_id: userId, author_role: 'specialist', text, client_id: clientId },
      { onConflict: 'author_id,client_id', ignoreDuplicates: true },
    );
  if (error) {
    throw dbError(error, 'Не удалось отправить сообщение. Попробуйте ещё раз.');
  }
}

// Adds messages that are not in the list yet, in time order.
export function mergeMessages(current: ChatMessage[], incoming: ChatMessage[]): ChatMessage[] {
  const known = new Set(current.map((m) => m.id));
  const added = incoming.filter((m) => !known.has(m.id));
  if (added.length === 0) {
    return current;
  }
  return [...current, ...added].sort(
    (a, b) =>
      Date.parse(a.created_at) - Date.parse(b.created_at) ||
      a.created_at.localeCompare(b.created_at) ||
      a.id.localeCompare(b.id),
  );
}

// Realtime passes timestamptz on as the server sent it, which may be the
// Postgres text form ("2026-12-12 10:00:00.5+00"). Make it ISO 8601, as
// PostgREST returns it, so that every browser parses it.
function isoTimestamp(value: string): string {
  return value.replace(' ', 'T').replace(/([+-]\d\d)$/, '$1:00');
}

type RequestEvents = {
  onMessage: (message: ChatMessage) => void;
  onStatus: (change: StatusChange) => void;
  // True once subscribed, false when the connection is lost. After a
  // reconnect the caller reloads, to pick up what was missed.
  onLive: (live: boolean) => void;
};

let channelCount = 0;

// New messages and status changes of one request, through Realtime. The
// server delivers only rows this specialist may read. Only the fields the
// screen shows are passed on. Returns a function that stops listening.
export function subscribeToRequest(requestId: string, events: RequestEvents): () => void {
  // A fresh topic for every subscription: a channel that is still being
  // removed must not be reused (React mounts effects twice in development).
  channelCount += 1;
  const channel = supabase
    .channel(`specialist-request-${channelCount}`)
    .on(
      'postgres_changes',
      { event: 'INSERT', schema: 'public', table: 'messages', filter: `request_id=eq.${requestId}` },
      (payload) => {
        const row = payload.new as ChatMessage;
        events.onMessage({
          id: row.id,
          request_id: row.request_id,
          author_role: row.author_role,
          text: row.text,
          created_at: isoTimestamp(row.created_at),
        });
      },
    )
    .on(
      'postgres_changes',
      { event: 'UPDATE', schema: 'public', table: 'requests', filter: `id=eq.${requestId}` },
      (payload) => {
        const row = payload.new as AssistanceRequest;
        events.onStatus({ status: row.status, closed_at: row.closed_at });
      },
    )
    .subscribe((status) => {
      if (status === 'SUBSCRIBED') {
        events.onLive(true);
      } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
        events.onLive(false);
      }
    });
  return () => {
    void supabase.removeChannel(channel);
  };
}

export type StatusChange = Pick<AssistanceRequest, 'status' | 'closed_at'>;

// The specialist sets only these two statuses. The server sets «answered»
// after a reply and «in progress» again after a new user message, and
// rejects every other transition (a closed request stays closed).
export async function changeStatus(requestId: string, status: 'in_progress' | 'closed'): Promise<StatusChange> {
  const { data, error } = await supabase
    .from('requests')
    .update({ status })
    .eq('id', requestId)
    .select('status, closed_at')
    .maybeSingle();
  if (error) {
    throw dbError(error, 'Не удалось изменить статус. Попробуйте ещё раз.');
  }
  if (!data) {
    throw new AppError('Обращение недоступно: возможно, оно передано другому специалисту.', 'forbidden');
  }
  return data as StatusChange;
}
