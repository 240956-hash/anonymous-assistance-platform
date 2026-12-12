import { useEffect, useState } from 'react';

import { errorText } from '../lib/errors';
import { CATEGORY_LABELS, formatDate, preview, STATUS_LABELS, STATUSES } from '../lib/labels';
import { listRequests, type AssistanceRequest, type RequestStatus } from '../lib/requests';
import StatusBadge from './StatusBadge';

export type StatusFilter = RequestStatus | 'all';

type Props = {
  filter: StatusFilter;
  onFilterChange: (filter: StatusFilter) => void;
  onOpen: (requestId: string) => void;
};

type Loaded = {
  filter: StatusFilter;
  attempt: number;
  requests: AssistanceRequest[] | null;
  error: string | null;
};

export default function RequestList({ filter, onFilterChange, onOpen }: Props) {
  const [attempt, setAttempt] = useState(0);
  const [loaded, setLoaded] = useState<Loaded | null>(null);

  useEffect(() => {
    let active = true;
    listRequests(filter === 'all' ? null : filter).then(
      (requests) => {
        if (active) {
          setLoaded({ filter, attempt, requests, error: null });
        }
      },
      (error: unknown) => {
        if (active) {
          setLoaded({ filter, attempt, requests: null, error: errorText(error, 'Не удалось загрузить обращения.') });
        }
      },
    );
    return () => {
      active = false;
    };
  }, [filter, attempt]);

  const loading = !loaded || loaded.filter !== filter || loaded.attempt !== attempt;

  return (
    <section>
      <div className="list-header">
        <h1>Обращения</h1>
        <label className="field inline">
          <span>Статус</span>
          <select value={filter} onChange={(e) => onFilterChange(e.target.value as StatusFilter)}>
            <option value="all">Все</option>
            {STATUSES.map((status) => (
              <option key={status} value={status}>
                {STATUS_LABELS[status]}
              </option>
            ))}
          </select>
        </label>
        <button type="button" className="button" onClick={() => setAttempt((n) => n + 1)} disabled={loading}>
          Обновить
        </button>
      </div>

      {loading && <p className="muted">Загрузка…</p>}

      {!loading && loaded.error && (
        <p className="alert" role="alert">
          {loaded.error}
        </p>
      )}

      {!loading && loaded.requests && loaded.requests.length === 0 && (
        <p className="muted">
          {filter === 'all'
            ? 'Назначенных обращений пока нет.'
            : `Нет обращений со статусом «${STATUS_LABELS[filter]}».`}
        </p>
      )}

      {!loading && loaded.requests && loaded.requests.length > 0 && (
        <ul className="request-list">
          {loaded.requests.map((request) => (
            <li key={request.id}>
              <button type="button" className="request-item" onClick={() => onOpen(request.id)}>
                <span className="request-meta">
                  <span className="category">{CATEGORY_LABELS[request.category]}</span>
                  <StatusBadge status={request.status} />
                  <time dateTime={request.created_at}>{formatDate(request.created_at)}</time>
                </span>
                <span className="preview">{preview(request.text)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
