import { useState, type FormEvent } from 'react';

import { signIn } from '../lib/auth';
import { errorText } from '../lib/errors';

type Props = {
  // A message from the previous step, for example "no access".
  notice: string | null;
  onSignedIn: (userId: string) => void;
};

export default function LoginScreen({ notice, onSignedIn }: Props) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) {
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const userId = await signIn(email, password);
      setPassword('');
      onSignedIn(userId);
    } catch (err) {
      setPassword('');
      setError(errorText(err, 'Не удалось войти. Попробуйте ещё раз.'));
    } finally {
      setBusy(false);
    }
  }

  const message = error ?? notice;

  return (
    <main className="login">
      <form className="card login-card" onSubmit={submit}>
        <h1>Кабинет специалиста</h1>
        <p className="muted">Вход для психологов, юристов и администраторов платформы.</p>

        {message && (
          <p className="alert" role="alert">
            {message}
          </p>
        )}

        <label className="field">
          <span>Email</span>
          <input
            type="email"
            autoComplete="username"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            disabled={busy}
          />
        </label>

        <label className="field">
          <span>Пароль</span>
          <input
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            disabled={busy}
          />
        </label>

        <button type="submit" className="button primary" disabled={busy}>
          {busy ? 'Вход…' : 'Войти'}
        </button>
      </form>
    </main>
  );
}
