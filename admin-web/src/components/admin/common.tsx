import type { ReactNode } from 'react';

import type { Load } from './useLoad';

// Small pieces shared by the admin screens.

type FieldProps = {
  label: string;
  error?: string | null;
  hint?: string;
  children: ReactNode;
};

// A labelled form field with its error under it.
export function Field({ label, error, hint, children }: FieldProps) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
      {hint && !error && <small className="hint">{hint}</small>}
      {error && <small className="field-error">{error}</small>}
    </label>
  );
}

export function LoadStatus<T>({ state, onRetry }: { state: Load<T>; onRetry: () => void }) {
  if (state.kind === 'loading') {
    return <p className="muted">Загрузка…</p>;
  }
  if (state.kind === 'error') {
    return (
      <div>
        <p className="alert" role="alert">
          {state.message}
        </p>
        <button type="button" className="button" onClick={onRetry}>
          Повторить
        </button>
      </div>
    );
  }
  return null;
}

export function PublishBadge({ published }: { published: boolean }) {
  return published ? (
    <span className="badge badge-answered">Опубликовано</span>
  ) : (
    <span className="badge badge-closed">Не опубликовано</span>
  );
}

export function ErrorText({ message }: { message: string | null }) {
  return message ? (
    <p className="alert" role="alert">
      {message}
    </p>
  ) : null;
}
