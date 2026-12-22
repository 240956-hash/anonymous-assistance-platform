import { useState, type FormEvent } from 'react';

import { listGuides, saveGuide, type Guide } from '../../lib/content';
import { errorText } from '../../lib/errors';
import { LANGUAGE_LABELS, SITUATION_LABELS } from '../../lib/labels';
import {
  checkGuide,
  CONTENT_LANGUAGES,
  GUIDE_SITUATIONS,
  MAX_STEPS,
  MIN_STEPS,
  type FieldErrors,
  type GuideForm,
} from '../../lib/validation';
import { ErrorText, Field, LoadStatus } from './common';
import { ContentItem } from './ContentItem';
import { useLoad } from './useLoad';
import { useRowActions } from './useRowActions';

function toForm(row: Guide | null): GuideForm {
  return {
    situation: row?.situation ?? '',
    language: row?.language ?? 'ru',
    steps: row ? [...row.steps] : Array.from({ length: MIN_STEPS }, () => ''),
    source: row?.source ?? '',
  };
}

function stepCount(n: number): string {
  return `${n} ${n >= 2 && n <= 4 ? 'шага' : 'шагов'}`;
}

export default function GuidesPanel() {
  const { state, reload, update } = useLoad(listGuides, 'Не удалось загрузить инструкции.');
  const actions = useRowActions<Guide>('guides', update);
  const [editing, setEditing] = useState<Guide | 'new' | null>(null);

  if (editing) {
    const row = editing === 'new' ? null : editing;
    return (
      <section className="admin-panel">
        <GuideEditor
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
        <h1>Инструкции</h1>
        <button type="button" className="button" onClick={reload} disabled={state.kind === 'loading'}>
          Обновить
        </button>
        <button type="button" className="button primary" onClick={() => setEditing('new')}>
          Добавить инструкцию
        </button>
      </div>
      <p className="muted">
        Пошаговые инструкции для пяти ситуаций, по одной на ситуацию и язык. Приложение показывает только
        опубликованные.
      </p>
      <LoadStatus state={state} onRetry={reload} />
      <ErrorText message={actions.error} />
      {state.kind === 'ready' && state.data.length === 0 && <p className="muted">Инструкций пока нет.</p>}
      {state.kind === 'ready' && state.data.length > 0 && (
        <ul className="admin-list">
          {state.data.map((row) => {
            const title = SITUATION_LABELS[row.situation];
            return (
              <ContentItem
                key={row.id}
                title={title}
                meta={`${LANGUAGE_LABELS[row.language]} · ${stepCount(row.steps.length)}`}
                published={row.is_published}
                updatedAt={row.updated_at}
                busy={actions.busyId === row.id}
                disabled={actions.busyId !== null}
                onEdit={() => setEditing(row)}
                onPublish={(published) => actions.publish(row, published)}
                onDelete={() => actions.remove(row, `${title} (${LANGUAGE_LABELS[row.language]})`, row.is_published)}
              >
                <ol className="steps">
                  {row.steps.map((step, index) => (
                    <li key={index}>{step}</li>
                  ))}
                </ol>
                <p className="muted small">Источник: {row.source}</p>
              </ContentItem>
            );
          })}
        </ul>
      )}
    </section>
  );
}

type EditorProps = {
  row: Guide | null;
  onCancel: () => void;
  onSaved: (row: Guide) => void;
};

function GuideEditor({ row, onCancel, onSaved }: EditorProps) {
  const [form, setForm] = useState<GuideForm>(() => toForm(row));
  const [errors, setErrors] = useState<FieldErrors<GuideForm>>({});
  const [stepErrors, setStepErrors] = useState<(string | null)[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function setStep(index: number, value: string) {
    setForm((current) => ({ ...current, steps: current.steps.map((s, i) => (i === index ? value : s)) }));
  }

  function removeStep(index: number) {
    setForm((current) => ({ ...current, steps: current.steps.filter((_, i) => i !== index) }));
    setStepErrors((current) => current.filter((_, i) => i !== index));
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) {
      return;
    }
    const checked = checkGuide(form);
    setStepErrors(checked.stepErrors);
    if (!checked.ok) {
      setErrors(checked.errors);
      return;
    }
    setErrors({});
    setError(null);
    setBusy(true);
    try {
      onSaved(await saveGuide(row?.id ?? null, checked.value));
    } catch (err) {
      setError(errorText(err, 'Не удалось сохранить. Попробуйте ещё раз.'));
      setBusy(false);
    }
  }

  return (
    <form className="card admin-form" onSubmit={submit} noValidate>
      <h1>{row ? 'Изменить инструкцию' : 'Новая инструкция'}</h1>
      {!row && <p className="muted small">Инструкция сохранится неопубликованной. Опубликуйте её после проверки.</p>}
      <ErrorText message={error} />
      <fieldset className="form-grid" disabled={busy}>
        <Field label="Ситуация" error={errors.situation}>
          <select
            value={form.situation}
            onChange={(e) => setForm({ ...form, situation: e.target.value as GuideForm['situation'] })}
          >
            <option value="">Выберите…</option>
            {GUIDE_SITUATIONS.map((situation) => (
              <option key={situation} value={situation}>
                {SITUATION_LABELS[situation]}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Язык" error={errors.language}>
          <select
            value={form.language}
            onChange={(e) => setForm({ ...form, language: e.target.value as GuideForm['language'] })}
          >
            {CONTENT_LANGUAGES.map((language) => (
              <option key={language} value={language}>
                {LANGUAGE_LABELS[language]}
              </option>
            ))}
          </select>
        </Field>
      </fieldset>

      <fieldset className="steps-editor" disabled={busy}>
        <legend>
          Шаги (от {MIN_STEPS} до {MAX_STEPS})
        </legend>
        {errors.steps && <p className="field-error">{errors.steps}</p>}
        <ol>
          {form.steps.map((step, index) => (
            <li key={index}>
              <div className="step-row">
                <textarea
                  className="textarea"
                  rows={2}
                  aria-label={`Шаг ${index + 1}`}
                  value={step}
                  onChange={(e) => setStep(index, e.target.value)}
                />
                <button
                  type="button"
                  className="button"
                  onClick={() => removeStep(index)}
                  disabled={form.steps.length <= MIN_STEPS}
                  aria-label={`Удалить шаг ${index + 1}`}
                >
                  Удалить
                </button>
              </div>
              {stepErrors[index] && <small className="field-error">{stepErrors[index]}</small>}
            </li>
          ))}
        </ol>
        <button
          type="button"
          className="button"
          onClick={() => setForm({ ...form, steps: [...form.steps, ''] })}
          disabled={form.steps.length >= MAX_STEPS}
        >
          Добавить шаг
        </button>
      </fieldset>

      <fieldset className="form-grid" disabled={busy}>
        <Field label="Источник" error={errors.source} hint="Обязательно: откуда взята инструкция, до 300 символов.">
          <input type="text" value={form.source} onChange={(e) => setForm({ ...form, source: e.target.value })} />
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
