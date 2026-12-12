import { useCallback, useEffect, useRef, useState } from 'react';

import LoginScreen from './components/LoginScreen';
import RequestList, { type StatusFilter } from './components/RequestList';
import { currentUserId, loadSpecialist, onSessionEnded, signOut, type Specialist } from './lib/auth';
import { errorText } from './lib/errors';
import { ROLE_LABELS } from './lib/labels';

type AuthState =
  | { kind: 'loading' }
  | { kind: 'signedOut'; notice: string | null }
  | { kind: 'checkFailed'; message: string }
  | { kind: 'ready'; userId: string; specialist: Specialist };

const NO_ACCESS = 'Нет доступа. Этот кабинет открыт только для специалистов платформы.';

export default function App() {
  const [auth, setAuth] = useState<AuthState>({ kind: 'loading' });
  const [filter, setFilter] = useState<StatusFilter>('all');
  // Set while this tab signs out itself, so that the end of the session is
  // not reported as unexpected.
  const signingOut = useRef(false);

  const endSession = useCallback(async (notice: string | null) => {
    signingOut.current = true;
    try {
      await signOut();
    } finally {
      signingOut.current = false;
    }
    setAuth({ kind: 'signedOut', notice });
  }, []);

  // Only an active specialist gets past this point. Anyone else is signed
  // out at once.
  const verify = useCallback(
    async (userId: string) => {
      setAuth({ kind: 'loading' });
      try {
        const specialist = await loadSpecialist(userId);
        if (specialist) {
          setAuth({ kind: 'ready', userId, specialist });
        } else {
          await endSession(NO_ACCESS);
        }
      } catch (error) {
        setAuth({ kind: 'checkFailed', message: errorText(error, 'Не удалось проверить доступ.') });
      }
    },
    [endSession],
  );

  // The session this tab already has, for example after a reload.
  const resume = useCallback(
    async (userId: string | null) => {
      if (userId) {
        await verify(userId);
      } else {
        setAuth({ kind: 'signedOut', notice: null });
      }
    },
    [verify],
  );

  const retry = useCallback(async () => resume(await currentUserId()), [resume]);

  useEffect(() => {
    let active = true;
    void currentUserId().then((userId) => {
      if (active) {
        void resume(userId);
      }
    });
    const stop = onSessionEnded(() => {
      if (!signingOut.current) {
        setAuth({ kind: 'signedOut', notice: 'Сессия завершена. Войдите снова.' });
      }
    });
    return () => {
      active = false;
      stop();
    };
  }, [resume]);

  if (auth.kind === 'loading') {
    return <p className="center muted">Загрузка…</p>;
  }

  if (auth.kind === 'signedOut') {
    return <LoginScreen notice={auth.notice} onSignedIn={(userId) => void verify(userId)} />;
  }

  if (auth.kind === 'checkFailed') {
    return (
      <main className="login">
        <div className="card login-card">
          <p className="alert" role="alert">
            {auth.message}
          </p>
          <div className="actions">
            <button type="button" className="button primary" onClick={() => void retry()}>
              Повторить
            </button>
            <button type="button" className="button" onClick={() => void endSession(null)}>
              Выйти
            </button>
          </div>
        </div>
      </main>
    );
  }

  const { specialist } = auth;

  return (
    <div className="app">
      <header className="topbar">
        <div className="topbar-inner">
          <span className="brand">Кабинет специалиста</span>
          <span className="who">
            {specialist.displayName} · {ROLE_LABELS[specialist.role]}
          </span>
          <button type="button" className="button" onClick={() => void endSession(null)}>
            Выйти
          </button>
        </div>
      </header>
      <main className="page">
        <RequestList filter={filter} onFilterChange={setFilter} />
      </main>
    </div>
  );
}
