import { useState } from 'react';

import { AppError, errorText } from '../../lib/errors';
import { formatDate } from '../../lib/labels';
import { listPromptHistory, listPrompts, PROMPTS, savePrompt, type Prompt, type PromptVersion } from '../../lib/prompts';
import { MAX_PROMPT, promptError } from '../../lib/validation';
import { ErrorText, LoadStatus } from './common';
import { useLoad } from './useLoad';

export default function PromptsPanel() {
  const { state, reload, update } = useLoad(listPrompts, 'Не удалось загрузить промпты.');

  return (
    <section className="admin-panel">
      <h1>Промпты AI-юриста</h1>
      <p className="muted">
        AI-юрист начинает использовать сохранённый текст в течение 5 минут. Каждое сохранение создаёт новую версию,
        прежний текст остаётся в истории.
      </p>
      <LoadStatus state={state} onRetry={reload} />
      {state.kind === 'ready' &&
        PROMPTS.map(({ key, title, about }) => {
          const prompt = state.data.find((p) => p.key === key);
          return prompt ? (
            <PromptEditor
              key={`${key}-${prompt.version}`}
              title={title}
              about={about}
              prompt={prompt}
              onSaved={(saved) => update((rows) => rows.map((p) => (p.key === saved.key ? saved : p)))}
              onStale={reload}
            />
          ) : (
            <p key={key} className="alert" role="alert">
              Промпт «{title}» не найден в базе.
            </p>
          );
        })}
    </section>
  );
}

type EditorProps = {
  title: string;
  about: string;
  prompt: Prompt;
  onSaved: (prompt: Prompt) => void;
  onStale: () => void;
};

function PromptEditor({ title, about, prompt, onSaved, onStale }: EditorProps) {
  const [draft, setDraft] = useState(prompt.value);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [stale, setStale] = useState(false);

  const changed = draft !== prompt.value;
  const invalid = promptError(draft);

  async function save() {
    if (busy || !changed || invalid) {
      return;
    }
    if (
      !window.confirm(
        `Сохранить новую версию промпта «${title}»? Сейчас действует версия ${prompt.version}. ` +
          'AI-юрист начнёт отвечать с новым текстом в течение 5 минут.',
      )
    ) {
      return;
    }
    setBusy(true);
    setError(null);
    try {
      onSaved(await savePrompt(prompt.key, draft, prompt.version));
    } catch (err) {
      setError(errorText(err, 'Не удалось сохранить промпт. Попробуйте ещё раз.'));
      setStale(err instanceof AppError && err.kind === 'conflict');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="card admin-form prompt">
      <div className="admin-item-head">
        <h2>{title}</h2>
        <span className="muted small push">
          Версия {prompt.version} · изменён {formatDate(prompt.updated_at)}
        </span>
      </div>
      <p className="muted small">{about}</p>
      <ErrorText message={error} />
      {stale && (
        <button type="button" className="button" onClick={onStale}>
          Загрузить актуальную версию (ваши правки будут потеряны)
        </button>
      )}
      <label className="field">
        <span>Текст промпта</span>
        <textarea
          className="textarea"
          rows={12}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          disabled={busy}
          spellCheck
        />
        <small className={invalid && changed ? 'field-error' : 'hint'}>
          {invalid && changed ? invalid : `${draft.length} из ${MAX_PROMPT} символов`}
        </small>
      </label>
      <div className="actions">
        <button type="button" className="button primary" onClick={() => void save()} disabled={busy || !changed || !!invalid}>
          {busy ? 'Сохранение…' : 'Сохранить'}
        </button>
        <button type="button" className="button" onClick={() => setDraft(prompt.value)} disabled={busy || !changed}>
          Отменить правки
        </button>
      </div>
      <History promptKey={prompt.key} version={prompt.version} />
    </div>
  );
}

// The previous texts, loaded when the admin opens the history.
function History({ promptKey, version }: { promptKey: Prompt['key']; version: number }) {
  const [open, setOpen] = useState(false);
  const [versions, setVersions] = useState<PromptVersion[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function show() {
    setOpen(true);
    setError(null);
    try {
      setVersions(await listPromptHistory(promptKey));
    } catch (err) {
      setError(errorText(err, 'Не удалось загрузить историю.'));
    }
  }

  if (!open) {
    return (
      <button type="button" className="button link" onClick={() => void show()}>
        Показать историю изменений
      </button>
    );
  }

  return (
    <div className="history">
      <div className="admin-item-head">
        <h3>История изменений</h3>
        <button type="button" className="button link push" onClick={() => setOpen(false)}>
          Скрыть
        </button>
      </div>
      <ErrorText message={error} />
      {!error && !versions && <p className="muted">Загрузка…</p>}
      {versions && versions.length === 0 && (
        <p className="muted">Промпт ещё не меняли: действует исходный текст (версия {version}).</p>
      )}
      {versions && versions.length > 0 && (
        <ul className="history-list">
          {versions.map((item) => (
            <li key={item.version}>
              <details>
                <summary>
                  Версия {item.version} · заменена {formatDate(item.changed_at)}
                </summary>
                <pre className="history-text">{item.value}</pre>
              </details>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
