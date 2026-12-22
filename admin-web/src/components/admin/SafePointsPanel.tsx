import { useState, type FormEvent } from 'react';

import { listSafePoints, saveSafePoint, type SafePoint } from '../../lib/content';
import { errorText } from '../../lib/errors';
import { formatDay, SAFE_POINT_TYPE_LABELS } from '../../lib/labels';
import {
  checkSafePoint,
  SAFE_POINT_TYPES,
  today,
  type FieldErrors,
  type SafePointForm,
} from '../../lib/validation';
import { ErrorText, Field, LoadStatus } from './common';
import { ContentItem } from './ContentItem';
import { useLoad } from './useLoad';
import { useRowActions } from './useRowActions';

function toForm(row: SafePoint | null): SafePointForm {
  return {
    type: row?.type ?? '',
    name: row?.name ?? '',
    hiddenAddress: row ? row.address === null : false,
    address: row?.address ?? '',
    lat: row?.lat == null ? '' : String(row.lat),
    lng: row?.lng == null ? '' : String(row.lng),
    phone: row?.phone ?? '',
    hours: row?.hours ?? '',
    source: row?.source ?? '',
    verifiedAt: row?.verified_at ?? today(),
  };
}

export default function SafePointsPanel() {
  const { state, reload, update } = useLoad(listSafePoints, 'Не удалось загрузить пункты помощи.');
  const actions = useRowActions<SafePoint>('safe_points', update);
  const [editing, setEditing] = useState<SafePoint | 'new' | null>(null);

  if (editing) {
    const row = editing === 'new' ? null : editing;
    return (
      <section className="admin-panel">
        <SafePointEditor
          row={row}
          onCancel={() => setEditing(null)}
          onSaved={(saved) => {
            update((rows) => (row ? rows.map((r) => (r.id === saved.id ? saved : r)) : [saved, ...rows]));
            setEditing(null);
          }}
        />
      </section>
    );
  }

  return (
    <section className="admin-panel">
      <div className="list-header">
        <h1>Пункты помощи</h1>
        <button type="button" className="button" onClick={reload} disabled={state.kind === 'loading'}>
          Обновить
        </button>
        <button type="button" className="button primary" onClick={() => setEditing('new')}>
          Добавить пункт
        </button>
      </div>
      <p className="muted">
        Кризисные центры, убежища и центры поддержки. Приложение показывает только опубликованные пункты.
      </p>
      <LoadStatus state={state} onRetry={reload} />
      <ErrorText message={actions.error} />
      {state.kind === 'ready' && state.data.length === 0 && <p className="muted">Пунктов помощи пока нет.</p>}
      {state.kind === 'ready' && state.data.length > 0 && (
        <ul className="admin-list">
          {state.data.map((row) => (
            <ContentItem
              key={row.id}
              title={row.name}
              meta={SAFE_POINT_TYPE_LABELS[row.type]}
              published={row.is_active}
              updatedAt={row.updated_at}
              busy={actions.busyId === row.id}
              disabled={actions.busyId !== null}
              onEdit={() => setEditing(row)}
              onPublish={(published) => actions.publish(row, published)}
              onDelete={() => actions.remove(row, row.name, row.is_active)}
            >
              <p className="item-text">
                {row.address ?? 'Адрес конфиденциальный, на карте не показывается'} · {row.phone} · {row.hours}
              </p>
              <p className="muted small">
                Источник: {row.source} · проверено {formatDay(row.verified_at)}
              </p>
            </ContentItem>
          ))}
        </ul>
      )}
    </section>
  );
}

type EditorProps = {
  row: SafePoint | null;
  onCancel: () => void;
  onSaved: (row: SafePoint) => void;
};

function SafePointEditor({ row, onCancel, onSaved }: EditorProps) {
  const [form, setForm] = useState<SafePointForm>(() => toForm(row));
  const [errors, setErrors] = useState<FieldErrors<SafePointForm>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function set<K extends keyof SafePointForm>(field: K, value: SafePointForm[K]) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) {
      return;
    }
    const checked = checkSafePoint(form);
    if (!checked.ok) {
      setErrors(checked.errors);
      return;
    }
    setErrors({});
    setError(null);
    setBusy(true);
    try {
      onSaved(await saveSafePoint(row?.id ?? null, checked.value));
    } catch (err) {
      setError(errorText(err, 'Не удалось сохранить. Попробуйте ещё раз.'));
      setBusy(false);
    }
  }

  return (
    <form className="card admin-form" onSubmit={submit} noValidate>
      <h1>{row ? 'Изменить пункт помощи' : 'Новый пункт помощи'}</h1>
      {!row && <p className="muted small">Пункт сохранится неопубликованным. Опубликуйте его после проверки.</p>}
      <ErrorText message={error} />
      <fieldset className="form-grid" disabled={busy}>
        <Field label="Тип" error={errors.type}>
          <select value={form.type} onChange={(e) => set('type', e.target.value as SafePointForm['type'])}>
            <option value="">Выберите…</option>
            {SAFE_POINT_TYPES.map((type) => (
              <option key={type} value={type}>
                {SAFE_POINT_TYPE_LABELS[type]}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Название" error={errors.name} hint="До 200 символов.">
          <input type="text" value={form.name} onChange={(e) => set('name', e.target.value)} />
        </Field>
        <Field label="Телефон" error={errors.phone} hint="От 3 до 50 символов.">
          <input type="tel" value={form.phone} onChange={(e) => set('phone', e.target.value)} />
        </Field>
        <Field label="Часы работы" error={errors.hours} hint="Например: круглосуточно.">
          <input type="text" value={form.hours} onChange={(e) => set('hours', e.target.value)} />
        </Field>
      </fieldset>

      <label className="check">
        <input
          type="checkbox"
          checked={form.hiddenAddress}
          onChange={(e) => set('hiddenAddress', e.target.checked)}
          disabled={busy}
        />
        <span>
          Адрес конфиденциальный: не хранить адрес и координаты. Приложение покажет пункт только с телефоном и не
          покажет его на карте.
        </span>
      </label>

      {!form.hiddenAddress && (
        <fieldset className="form-grid" disabled={busy}>
          <Field label="Адрес" error={errors.address} hint="До 300 символов.">
            <input type="text" value={form.address} onChange={(e) => set('address', e.target.value)} />
          </Field>
          <Field label="Широта" error={errors.lat} hint="Необязательно. Например: 51.1282">
            <input type="text" inputMode="decimal" value={form.lat} onChange={(e) => set('lat', e.target.value)} />
          </Field>
          <Field label="Долгота" error={errors.lng} hint="Необязательно. Например: 71.4304">
            <input type="text" inputMode="decimal" value={form.lng} onChange={(e) => set('lng', e.target.value)} />
          </Field>
        </fieldset>
      )}

      <fieldset className="form-grid" disabled={busy}>
        <Field label="Источник данных" error={errors.source} hint="Откуда взяты данные, до 300 символов.">
          <input type="text" value={form.source} onChange={(e) => set('source', e.target.value)} />
        </Field>
        <Field label="Дата проверки" error={errors.verifiedAt}>
          <input
            type="date"
            max={today()}
            value={form.verifiedAt}
            onChange={(e) => set('verifiedAt', e.target.value)}
          />
        </Field>
      </fieldset>

      <div className="actions">
        <button type="submit" className="button primary" disabled={busy}>
          {busy ? 'Сохранение…' : 'Сохранить'}
        </button>
        <button type="button" className="button" onClick={onCancel} disabled={busy}>
          Отмена
        </button>
      </div>
    </form>
  );
}
