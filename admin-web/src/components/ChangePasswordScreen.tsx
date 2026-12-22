import { useState, type FormEvent } from 'react';

import { changePassword } from '../lib/auth';
import { errorText } from '../lib/errors';
import { checkNewPassword, MIN_PASSWORD, type FieldErrors, type PasswordForm } from '../lib/validation';
import { Field } from './admin/common';

type Props = {
  // On the first sign-in the specialist must replace the temporary password
  // and cannot skip this screen, only sign out.
  firstSignIn: boolean;
  onDone: () => void;
  onCancel: () => void;
};

const EMPTY: PasswordForm = { current: '', next: '', repeat: '' };

export default function ChangePasswordScreen({ firstSignIn, onDone, onCancel }: Props) {
  const [form, setForm] = useState<PasswordForm>(EMPTY);
  const [errors, setErrors] = useState<FieldErrors<PasswordForm>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) {
      return;
    }
    const found = checkNewPassword(form);
    setErrors(found);
    if (Object.keys(found).length > 0) {
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await changePassword(form.current, form.next);
      setForm(EMPTY);
      onDone();
    } catch (err) {
      setForm({ ...form, current: '' });
      setError(errorText(err, 'Не удалось сменить пароль. Попробуйте ещё раз.'));
      setBusy(false);
    }
  }

  return (
    <main className="login">
      <form className="card login-card" onSubmit={submit} noValidate>
        <h1>{firstSignIn ? 'Смените временный пароль' : 'Смена пароля'}</h1>
        <p className="muted">
          {firstSignIn
            ? 'Вы вошли с временным паролем, который выдал администратор. Придумайте свой пароль, чтобы продолжить.'
            : 'Придумайте новый пароль. Другие ваши сеансы останутся открытыми.'}
        </p>
        {error && (
          <p className="alert" role="alert">
            {error}
          </p>
        )}
        <Field label={firstSignIn ? 'Временный пароль' : 'Текущий пароль'} error={errors.current}>
          <input
            type="password"
            autoComplete="current-password"
            value={form.current}
            onChange={(e) => setForm({ ...form, current: e.target.value })}
            disabled={busy}
          />
        </Field>
        <Field label="Новый пароль" error={errors.next} hint={`Не короче ${MIN_PASSWORD} символов.`}>
          <input
            type="password"
            autoComplete="new-password"
            value={form.next}
            onChange={(e) => setForm({ ...form, next: e.target.value })}
            disabled={busy}
          />
        </Field>
        <Field label="Новый пароль ещё раз" error={errors.repeat}>
          <input
            type="password"
            autoComplete="new-password"
            value={form.repeat}
            onChange={(e) => setForm({ ...form, repeat: e.target.value })}
            disabled={busy}
          />
        </Field>
        <div className="actions">
          <button type="submit" className="button primary" disabled={busy}>
            {busy ? 'Сохранение…' : 'Сменить пароль'}
          </button>
          <button type="button" className="button" onClick={onCancel} disabled={busy}>
            {firstSignIn ? 'Выйти' : 'Отмена'}
          </button>
        </div>
      </form>
    </main>
  );
}
