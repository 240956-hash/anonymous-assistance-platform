import { useState } from 'react';

import type { Specialist } from '../lib/auth';
import { ROLE_LABELS } from '../lib/labels';
import RequestList, { type StatusFilter } from './RequestList';
import RequestView from './RequestView';

type Props = {
  specialist: Specialist;
  onSignOut: () => void;
};

// The signed-in screens. The open request is kept in memory only, never in
// the address or the browser history.
export default function Workspace({ specialist, onSignOut }: Props) {
  const [filter, setFilter] = useState<StatusFilter>('all');
  const [openId, setOpenId] = useState<string | null>(null);

  return (
    <div className="app">
      <header className="topbar">
        <div className="topbar-inner">
          <span className="brand">Кабинет специалиста</span>
          <span className="who">
            {specialist.displayName} · {ROLE_LABELS[specialist.role]}
          </span>
          <button type="button" className="button" onClick={onSignOut}>
            Выйти
          </button>
        </div>
      </header>
      <main className="page">
        {openId ? (
          <RequestView key={openId} requestId={openId} onBack={() => setOpenId(null)} />
        ) : (
          <RequestList filter={filter} onFilterChange={setFilter} onOpen={setOpenId} />
        )}
      </main>
    </div>
  );
}
