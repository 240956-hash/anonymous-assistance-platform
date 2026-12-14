import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from 'react';

import { AppError, errorText } from '../lib/errors';
import { CATEGORY_LABELS, formatDate, STATUS_LABELS } from '../lib/labels';
import {
  changeStatus,
  getRequest,
  listMessages,
  mergeMessages,
  newClientId,
  sendMessage,
  subscribeToRequest,
  type AssistanceRequest,
  type ChatMessage,
} from '../lib/requests';
import StatusBadge from './StatusBadge';

const MAX_LENGTH = 5000;

// Users are never named or identified here: only «Пользователь».
const AUTHOR_LABELS: Record<ChatMessage['author_role'], string> = {
  user: 'Пользователь',
  specialist: 'Специалист',
};

type Props = {
  requestId: string;
  onBack: () => void;
};

type Loaded =
  | { kind: 'loading' }
  | { kind: 'missing' }
  | { kind: 'error'; message: string }
  | { kind: 'ready'; request: AssistanceRequest };

export default function RequestView({ requestId, onBack }: Props) {
  const [loaded, setLoaded] = useState<Loaded>({ kind: 'loading' });
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [live, setLive] = useState(true);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  // The message not yet confirmed by the server: its text and client ID. A
  // retry of the same text reuses the ID; an edited text is a new message.
  const [pending, setPending] = useState<{ text: string; clientId: string } | null>(null);
  const [statusBusy, setStatusBusy] = useState(false);
  const [statusError, setStatusError] = useState<string | null>(null);
  // Guards against a second send before the first one re-renders the button.
  const inFlight = useRef(false);
  const mounted = useRef(false);
  const chat = useRef<HTMLDivElement>(null);

  // Loads the request and its messages. Messages already shown stay; a failed
  // reload keeps a request that is already on screen.
  const reload = useCallback(
    () =>
      Promise.all([getRequest(requestId), listMessages(requestId)]).then(
        ([request, loadedMessages]) => {
          if (mounted.current) {
            setLoaded(request ? { kind: 'ready', request } : { kind: 'missing' });
            setMessages((current) => mergeMessages(current, loadedMessages));
          }
        },
        (error: unknown) => {
          if (mounted.current) {
            const message = errorText(error, 'Не удалось загрузить обращение.');
            setLoaded((current) => (current.kind === 'ready' ? current : { kind: 'error', message }));
          }
        },
      ),
    [requestId],
  );

  useEffect(() => {
    mounted.current = true;
    const stop = subscribeToRequest(requestId, {
      onMessage: (message) => {
        if (mounted.current) {
          setMessages((current) => mergeMessages(current, [message]));
        }
      },
      onStatus: (change) => {
        if (mounted.current) {
          setLoaded((current) =>
            current.kind === 'ready' ? { kind: 'ready', request: { ...current.request, ...change } } : current,
          );
        }
      },
      onLive: (isLive) => {
        if (!mounted.current) {
          return;
        }
        setLive(isLive);
        // Catch up on what arrived before the subscription or while it was down.
        if (isLive) {
          void reload();
        }
      },
    });
    void reload();
    return () => {
      mounted.current = false;
      stop();
    };
  }, [requestId, reload]);

  // Keep the newest message in view, inside the chat box only.
  useEffect(() => {
    if (chat.current) {
      chat.current.scrollTop = chat.current.scrollHeight;
    }
  }, [messages.length]);

  const request = loaded.kind === 'ready' ? loaded.request : null;
  const closed = request?.status === 'closed';
  const text = draft.trim();
  const retry = sendError !== null && pending?.text === text;

  async function send() {
    if (!request || closed || inFlight.current || !text) {
      return;
    }
    inFlight.current = true;
    const message = pending?.text === text ? pending : { text, clientId: newClientId() };
    setPending(message);
    setSending(true);
    setSendError(null);
    try {
      await sendMessage(request.id, message.text, message.clientId);
      setPending(null);
      setDraft('');
      // Show the message and the new status even if Realtime is down.
      void reload();
    } catch (error) {
      setSendError(errorText(error, 'Не удалось отправить сообщение. Попробуйте ещё раз.'));
      if (error instanceof AppError && error.kind === 'closed') {
        void reload();
      }
    } finally {
      inFlight.current = false;
      setSending(false);
    }
  }

  async function setStatus(target: 'in_progress' | 'closed') {
    if (!request || statusBusy) {
      return;
    }
    if (
      target === 'closed' &&
      !window.confirm('Закрыть обращение? Закрытое обращение нельзя открыть снова, ответить в нём будет нельзя.')
    ) {
      return;
    }
    setStatusBusy(true);
    setStatusError(null);
    try {
      const change = await changeStatus(request.id, target);
      setLoaded((current) =>
        current.kind === 'ready' ? { kind: 'ready', request: { ...current.request, ...change } } : current,
      );
    } catch (error) {
      if (error instanceof AppError && error.kind === 'transition') {
        // The status changed elsewhere, for example the user closed the
        // request. Show the current one and say why the action failed.
        const fresh = await getRequest(request.id).catch(() => null);
        if (fresh) {
          setLoaded({ kind: 'ready', request: fresh });
        }
        if (fresh?.status !== target) {
          setStatusError(
            `Нельзя перевести обращение в статус «${STATUS_LABELS[target]}»: ` +
              (fresh ? `сейчас у него статус «${STATUS_LABELS[fresh.status]}».` : 'статус уже изменился.'),
          );
        }
      } else {
        setStatusError(errorText(error, 'Не удалось изменить статус. Попробуйте ещё раз.'));
      }
    } finally {
      setStatusBusy(false);
    }
  }

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
      event.preventDefault();
      void send();
    }
  }

  return (
    <section className="request-view">
      <button type="button" className="button back" onClick={onBack}>
        ← К списку
      </button>

      {loaded.kind === 'loading' && <p className="muted">Загрузка…</p>}

      {loaded.kind === 'missing' && (
        <p className="alert" role="alert">
          Обращение недоступно: возможно, оно передано другому специалисту или удалено пользователем.
        </p>
      )}

      {loaded.kind === 'error' && (
        <div>
          <p className="alert" role="alert">
            {loaded.message}
          </p>
          <button type="button" className="button" onClick={() => void reload()}>
            Повторить
          </button>
        </div>
      )}

      {request && (
        <>
          <div className="card request-head">
            <div className="request-meta">
              <h1 className="category">{CATEGORY_LABELS[request.category]}</h1>
              <StatusBadge status={request.status} />
              <time dateTime={request.created_at}>{formatDate(request.created_at)}</time>
            </div>
            <p className="request-text">{request.text}</p>
            {!closed && (
              <div className="actions status-actions">
                {request.status === 'new' && (
                  <button
                    type="button"
                    className="button primary"
                    onClick={() => void setStatus('in_progress')}
                    disabled={statusBusy}
                  >
                    Взять в работу
                  </button>
                )}
                <button
                  type="button"
                  className="button danger"
                  onClick={() => void setStatus('closed')}
                  disabled={statusBusy}
                >
                  Закрыть
                </button>
              </div>
            )}
            {statusError && (
              <p className="alert status-error" role="alert">
                {statusError}
              </p>
            )}
          </div>

          <h2>Переписка</h2>
          {!live && (
            <p className="muted small">Нет соединения для новых сообщений. Переподключение…</p>
          )}

          <div className="chat" ref={chat} aria-live="polite">
            {messages.length === 0 && <p className="muted">Сообщений пока нет.</p>}
            {messages.map((message) => (
              <div key={message.id} className={`message message-${message.author_role}`}>
                <div className="message-meta">
                  <span>{AUTHOR_LABELS[message.author_role]}</span>
                  <time dateTime={message.created_at}>{formatDate(message.created_at)}</time>
                </div>
                <p className="message-text">{message.text}</p>
              </div>
            ))}
          </div>

          {closed ? (
            <p className="muted">Обращение закрыто. Отвечать в нём нельзя.</p>
          ) : (
            <form
              className="reply"
              onSubmit={(event) => {
                event.preventDefault();
                void send();
              }}
            >
              <label className="field">
                <span>Ответ</span>
                <textarea
                  rows={4}
                  maxLength={MAX_LENGTH}
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={onKeyDown}
                  readOnly={sending}
                />
              </label>
              {sendError && (
                <p className="alert" role="alert">
                  {sendError}
                </p>
              )}
              <div className="reply-footer">
                <span className="muted small">
                  {draft.length} / {MAX_LENGTH} · Ctrl+Enter — отправить
                </span>
                <button type="submit" className="button primary" disabled={sending || !text}>
                  {sending ? 'Отправка…' : retry ? 'Отправить ещё раз' : 'Отправить'}
                </button>
              </div>
            </form>
          )}
        </>
      )}
    </section>
  );
}
