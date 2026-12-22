import { useState, type FormEvent } from 'react';

import { errorText } from '../../lib/errors';
import { formatDate, ROLE_LABELS } from '../../lib/labels';
import {
  createSpecialist,
  listSpecialists,
  setSpecialistActive,
  type CreatedSpecialist,
  type SpecialistRow,
} from '../../lib/specialists';
import { checkSpecialist, MAX_DISPLAY_NAME, SPECIALIST_ROLES, type FieldErrors, type SpecialistForm } from '../../lib/validation';
import { ErrorText, Field, LoadStatus } from './common';
import { useLoad } from './useLoad';

const EMPTY: SpecialistForm = { email: '', displayName: '', role: '' };

export default function SpecialistsPanel() {
  const { state, reload, update } = useLoad(listSpecialists, 'Не удалось загрузить специалистов.');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [rowError, setRowError] = useState<string | null>(null);

  async function toggle(row: SpecialistRow) {
    if (busyId) {
      return;
    }
    if (
      row.is_active &&
      !window.confirm(
        `Выключить специалиста «${row.display_name}»? Он не сможет работать в кабинете, а его открытые обращения ` +
          'перейдут другому активному специалисту с той же ролью.',
      )
    ) {
      return;
    }
    setBusyId(row.id);
    setRowError(null);
    try {
      const saved = await setSpecialistActive(row.id, !row.is_active);
      update((rows) => rows.map((r) => (r.id === saved.id ? saved : r)));
    } catch (error) {
      setRowError(errorText(error, 'Не удалось изменить специалиста. Попробуйте ещё раз.'));
    } finally {
      setBusyId(null);
    }
  }

  return (
    <section className="admin-panel">
      <h1>Специалисты</h1>

      <CreateSpecialist onCreated={(row) => update((rows) => [row, ...rows.filter((r) => r.id !== row.id)])} />

      <div className="list-header">
        <h2>Все специалисты</h2>
        <button type="button" className="button" onClick={reload} disabled={state.kind === 'loading'}>
          Обновить
        </button>
      </div>
      <LoadStatus state={state} onRetry={reload} />
      <ErrorText message={rowError} />
      {state.kind === 'ready' && state.data.length === 0 && <p className="muted">Специалистов пока нет.</p>}
      {state.kind === 'ready' && state.data.length > 0 && (
        <ul className="admin-list">
          {state.data.map((row) => (
            <li key={row.id} className="card admin-item">
              <div className="admin-item-head">
                <strong>{row.display_name}</strong>
                <span className="muted">{ROLE_LABELS[row.role]}</span>
                {row.is_active ? (
                  <span className="badge badge-answered">Включён</span>
                ) : (
                  <span className="badge badge-closed">Выключен</span>
                )}
                <span className="muted small push">Создан {formatDate(row.created_at)}</span>
              </div>
              <div className="actions">
                <button
                  type="button"
                  className={row.is_active ? 'button danger' : 'button'}
                  onClick={() => void toggle(row)}
                  disabled={busyId !== null}
                >
                  {busyId === row.id ? 'Сохранение…' : row.is_active ? 'Выключить' : 'Включить'}
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function CreateSpecialist({ onCreated }: { onCreated: (row: SpecialistRow) => void }) {
  const [form, setForm] = useState<SpecialistForm>(EMPTY);
  const [errors, setErrors] = useState<FieldErrors<SpecialistForm>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // The temporary password lives only in this state: it is gone when the
  // admin hides it or leaves the screen.
  const [created, setCreated] = useState<CreatedSpecialist | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) {
      return;
    }
    const checked = checkSpecialist(form);
    if (!checked.ok) {
      setErrors(checked.errors);
      return;
    }
    setErrors({});
    setError(null);
    setBusy(true);
    try {
      const result = await createSpecialist(checked.value);
      setCreated(result);
      setForm(EMPTY);
      const { id, role, display_name, is_active, created_at } = result.specialist;
      onCreated({ id, role, display_name, is_active, created_at });
    } catch (err) {
      setError(errorText(err, 'Не удалось создать специалиста. Попробуйте ещё раз.'));
    } finally {
      setBusy(false);
    }
  }

  if (created) {
    return (
      <div className="card admin-form password-once" role="alert">
        <h2>Специалист создан</h2>
        <p>
          {created.specialist.display_name} · {ROLE_LABELS[created.specialist.role]} · {created.specialist.email}
        </p>
        <p>Временный пароль:</p>
        <p className="secret" translate="no">
          {created.temporaryPassword}
        </p>
        <ul className="warning">
          <li>Пароль показан один раз. После закрытия этого блока увидеть его снова нельзя.</li>
          <li>Передайте пароль специалисту лично. Не отправляйте его по почте, в мессенджерах и в задачах.</li>
          <li>Не сохраняйте пароль: ни в файлах, ни в заметках, ни в менеджере паролей.</li>
          <li>При первом входе специалист сменит его на свой.</li>
        </ul>
        <button type="button" className="button primary" onClick={() => setCreated(null)}>
          Пароль передан, скрыть
        </button>
      </div>
    );
  }

  return (
    <form className="card admin-form" onSubmit={submit} noValidate>
      <h2>Новый специалист</h2>
      <p className="muted small">
        Будет создан аккаунт с временным паролем. Новые обращения по его роли начнут назначаться ему сразу.
      </p>
      <ErrorText message={error} />
      <div className="form-grid">
        <Field label="Email для входа" error={errors.email}>
          <input
            type="email"
            autoComplete="off"
            value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })}
            disabled={busy}
          />
        </Field>
        <Field label="Имя в чате" error={errors.displayName} hint={`До ${MAX_DISPLAY_NAME} символов. Его видят пользователи.`}>
          <input
            type="text"
            autoComplete="off"
            value={form.displayName}
            onChange={(e) => setForm({ ...form, displayName: e.target.value })}
            disabled={busy}
          />
        </Field>
        <Field label="Роль" error={errors.role}>
          <select
            value={form.role}
            onChange={(e) => setForm({ ...form, role: e.target.value as SpecialistForm['role'] })}
            disabled={busy}
          >
            <option value="">Выберите…</option>
            {SPECIALIST_ROLES.map((role) => (
              <option key={role} value={role}>
                {ROLE_LABELS[role]}
              </option>
            ))}
          </select>
        </Field>
      </div>
      <button type="submit" className="button primary" disabled={busy}>
        {busy ? 'Создание… (может занять до минуты)' : 'Создать специалиста'}
      </button>
    </form>
  );
}
