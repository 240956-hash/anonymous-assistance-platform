import { useCallback, useEffect, useRef, useState } from 'react';

import LoginScreen from './components/LoginScreen';
import SignedIn, { type ReadyState } from './components/SignedIn';
import { usePath } from './components/usePath';
import { currentUserId, loadAccount, onSessionEnded, signOut } from './lib/auth';
import { errorText } from './lib/errors';

type AuthState =
  | { kind: 'loading' }
  | { kind: 'signedOut'; notice: string | null }
  | { kind: 'checkFailed'; message: string }
  | ReadyState;

const NO_ACCESS = 'Нет доступа. Этот кабинет открыт только для специалистов и администраторов платформы.';

export default function App() {
  const [auth, setAuth] = useState<AuthState>({ kind: 'loading' });
  const [path, navigate] = usePath();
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

  // Only an admin or an active specialist gets past this point. Anyone else
  // is signed out at once.
  const verify = useCallback(
    async (userId: string) => {
      setAuth({ kind: 'loading' });
      try {
        const account = await loadAccount(userId);
        if (account) {
          setAuth({ kind: 'ready', account, changingPassword: false });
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

  return (
    <SignedIn
      auth={auth}
      path={path}
      navigate={navigate}
      setAuth={setAuth}
      onSignOut={() => {
        // The next person to sign in in this tab starts from the request
        // list, not from the address the previous account left open. Only
        // after the sign-out: until then the admin screen would put its
        // own address back.
        void endSession(null).then(() => navigate('/', true));
      }}
    />
  );
}
