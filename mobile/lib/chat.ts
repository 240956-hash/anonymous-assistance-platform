import { keepConnected } from './connection';
import { isUnlocked, onLockChange } from './lock';
import {
  type AssistanceRequest,
  type ChatMessage,
  closeRequest,
  getRequest,
  listMessages,
  subscribeToRequest,
} from './requests';

// One open request with its chat (AAP-72): the server's data, kept up to
// date through Realtime. In memory only, while its screen is open. Messages
// that are not sent yet are in lib/outbox.ts.
export type ChatState = {
  //   loading: the first load is running;
  //   failed:  it failed, the user can retry;
  //   missing: there is no such request any more;
  //   ready:   the request and its messages are shown.
  phase: 'loading' | 'failed' | 'missing' | 'ready';
  request: AssistanceRequest | null;
  // Oldest first.
  messages: ChatMessage[];
  // Whether new messages arrive now.
  live: boolean;
};

export type Chat = {
  // Never throws: the result is in the state.
  reload: () => Promise<void>;
  // For the user: no more messages in this request. Throws if the server did
  // not confirm it; the caller can try again.
  closeRequest: () => Promise<void>;
  // Stops listening; the request stays as it is.
  close: () => void;
};

export const LOADING: ChatState = { phase: 'loading', request: null, messages: [], live: false };

export function openChat(requestId: string, onChange: (state: ChatState) => void): Chat {
  let state = LOADING;
  let closed = false;
  // Grows with every newer word about the request, so an older answer that
  // comes late does not bring an old status back.
  let version = 0;

  function update(change: Partial<ChatState>) {
    if (!closed) {
      state = { ...state, ...change };
      onChange(state);
    }
  }

  async function load() {
    version += 1;
    const started = version;
    try {
      const [request, messages] = await Promise.all([getRequest(requestId), listMessages(requestId)]);
      if (!request) {
        update({ phase: 'missing', request: null, messages: [] });
        return;
      }
      update({
        phase: 'ready',
        request: state.request && started !== version ? state.request : request,
        messages: merge(state.messages, messages),
      });
    } catch (error) {
      if (state.phase === 'loading') {
        update({ phase: 'failed' });
      }
      throw error;
    }
  }

  const stop = keepConnected({
    open: (report) =>
      subscribeToRequest(requestId, {
        onMessage: (message) => update({ messages: merge(state.messages, [message]) }),
        onStatus: (change) => {
          version += 1;
          if (state.request) {
            update({ request: { ...state.request, ...change } });
          }
        },
        onChannel: report,
      }),
    load,
    onLive: (live) => update({ live }),
  });

  function close() {
    closed = true;
    stopLockListener();
    stop();
  }

  // After leaving the app the screen may stay until the app comes back, so
  // it cannot be relied on to close the chat.
  const stopLockListener = onLockChange(() => {
    if (!isUnlocked()) {
      close();
    }
  });

  const reload = () => load().catch(() => {});

  return {
    reload,
    closeRequest: async () => {
      await closeRequest(requestId);
      // Shown at once: Realtime may be down and the load may fail.
      if (state.request) {
        update({ request: { ...state.request, status: 'closed' } });
      }
      void reload();
    },
    close,
  };
}

// Adds the messages that are not in the list yet, in time order.
function merge(current: ChatMessage[], incoming: ChatMessage[]): ChatMessage[] {
  const known = new Set(current.map((message) => message.id));
  const added = incoming.filter((message) => !known.has(message.id));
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
