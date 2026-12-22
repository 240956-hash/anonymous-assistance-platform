import { useState, type FormEvent } from 'react';

import { listResources, saveResource, type Resource } from '../../lib/content';
import { errorText } from '../../lib/errors';
import { LANGUAGE_LABELS, RESOURCE_TYPE_LABELS } from '../../lib/labels';
import {
  checkResource,
  CONTENT_LANGUAGES,
  MAX_URL,
  RESOURCE_TYPES,
  type FieldErrors,
  type ResourceForm,
} from '../../lib/validation';
import { ErrorText, Field, LoadStatus } from './common';
import { ContentItem } from './ContentItem';
import { useLoad } from './useLoad';
import { useRowActions } from './useRowActions';

function toForm(row: Resource | null): ResourceForm {
  return {
    type: row?.type ?? '',
    title: row?.title ?? '',
    description: row?.description ?? '',
    url: row?.url ?? '',
    language: row?.language ?? 'ru',
  };
}

export default function ResourcesPanel() {
  const { state, reload, update } = useLoad(listResources, 'Не удалось загрузить материалы.');
  const actions = useRowActions<Resource>('resources', update);
  const [editing, setEditing] = useState<Resource | 'new' | null>(null);

  if (editing) {
    const row = editing === 'new' ? null : editing;
    return (
      <section className="admin-panel">
        <ResourceEditor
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
        <h1>Материалы</h1>
        <button type="button" className="button" onClick={reload} disabled={state.kind === 'loading'}>
          Обновить
        </button>
        <button type="button" className="button primary" onClick={() => setEditing('new')}>
          Добавить материал
        </button>
      </div>
      <p className="muted">Подкасты, книги и статьи со ссылкой на источник. Приложение показывает только опубликованные.</p>
      <LoadStatus state={state} onRetry={reload} />
      <ErrorText message={actions.error} />
      {state.kind === 'ready' && state.data.length === 0 && <p className="muted">Материалов пока нет.</p>}
      {state.kind === 'ready' && state.data.length > 0 && (
        <ul className="admin-list">
          {state.data.map((row) => (
            <ContentItem
              key={row.id}
              title={row.title}
              meta={`${RESOURCE_TYPE_LABELS[row.type]} · ${LANGUAGE_LABELS[row.language]}`}
              published={row.is_published}
              updatedAt={row.updated_at}
              busy={actions.busyId === row.id}
              disabled={actions.busyId !== null}
              onEdit={() => setEditing(row)}
              onPublish={(published) => actions.publish(row, published)}
              onDelete={() => actions.remove(row, row.title, row.is_published)}
            >
              <p className="item-text">{row.description}</p>
              {/* Shown as text, not as a link: the admin checks it before publishing. */}
              <p className="muted small url">{row.url}</p>
            </ContentItem>
          ))}
        </ul>
      )}
    </section>
  );
}

type EditorProps = {
  row: Resource | null;
  onCancel: () => void;
  onSaved: (row: Resource) => void;
};

function ResourceEditor({ row, onCancel, onSaved }: EditorProps) {
  const [form, setForm] = useState<ResourceForm>(() => toForm(row));
  const [errors, setErrors] = useState<FieldErrors<ResourceForm>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function set<K extends keyof ResourceForm>(field: K, value: ResourceForm[K]) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) {
      return;
    }
    const checked = checkResource(form);
    if (!checked.ok) {
      setErrors(checked.errors);
      return;
    }
    setErrors({});
    setError(null);
    setBusy(true);
    try {
      onSaved(await saveResource(row?.id ?? null, checked.value));
    } catch (err) {
      setError(errorText(err, 'Не удалось сохранить. Попробуйте ещё раз.'));
      setBusy(false);
    }
  }

  return (
    <form className="card admin-form" onSubmit={submit} noValidate>
      <h1>{row ? 'Изменить материал' : 'Новый материал'}</h1>
      {!row && <p className="muted small">Материал сохранится неопубликованным. Опубликуйте его после проверки.</p>}
      <ErrorText message={error} />
      <fieldset className="form-grid" disabled={busy}>
        <Field label="Тип" error={errors.type}>
          <select value={form.type} onChange={(e) => set('type', e.target.value as ResourceForm['type'])}>
            <option value="">Выберите…</option>
            {RESOURCE_TYPES.map((type) => (
              <option key={type} value={type}>
                {RESOURCE_TYPE_LABELS[type]}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Язык" error={errors.language}>
          <select value={form.language} onChange={(e) => set('language', e.target.value as ResourceForm['language'])}>
            {CONTENT_LANGUAGES.map((language) => (
              <option key={language} value={language}>
                {LANGUAGE_LABELS[language]}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Название" error={errors.title} hint="До 200 символов.">
          <input type="text" value={form.title} onChange={(e) => set('title', e.target.value)} />
        </Field>
        <Field label="Ссылка" error={errors.url} hint={`https://…, до ${MAX_URL} символов.`}>
          <input type="url" inputMode="url" value={form.url} onChange={(e) => set('url', e.target.value)} />
        </Field>
      </fieldset>
      <Field label="Описание" error={errors.description} hint={`${form.description.trim().length} из 1000 символов`}>
        <textarea
          className="textarea"
          rows={4}
          value={form.description}
          onChange={(e) => set('description', e.target.value)}
          disabled={busy}
        />
      </Field>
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
