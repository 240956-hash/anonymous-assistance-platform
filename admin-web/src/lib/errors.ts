import { isAuthApiError, isAuthRetryableFetchError } from '@supabase/supabase-js';

// Errors shown to the specialist. Server messages are English and may quote
// details, so they are never shown or logged as they are: each known case gets
// a fixed Russian text, everything else a generic one.

export type AppErrorKind = 'network' | 'session' | 'forbidden' | 'transition' | 'closed' | 'other';

export class AppError extends Error {
  readonly kind: AppErrorKind;

  constructor(message: string, kind: AppErrorKind = 'other') {
    super(message);
    this.name = 'AppError';
    this.kind = kind;
  }
}

export const NETWORK_TEXT = 'Нет связи с сервером. Проверьте подключение к интернету и попробуйте ещё раз.';

// The text of an error caught in the interface: our own texts as they are,
// anything unexpected as the fallback.
export function errorText(error: unknown, fallback: string): string {
  return error instanceof AppError ? error.message : fallback;
}

export function signInError(error: unknown): AppError {
  if (isAuthRetryableFetchError(error)) {
    return new AppError(NETWORK_TEXT, 'network');
  }
  if (isAuthApiError(error)) {
    if (error.code === 'invalid_credentials') {
      return new AppError('Неверный email или пароль.');
    }
    if (error.code === 'over_request_rate_limit' || error.status === 429) {
      return new AppError('Слишком много попыток входа. Подождите несколько минут и попробуйте снова.');
    }
    if (error.code === 'user_banned') {
      return new AppError('Учётная запись заблокирована. Обратитесь к администратору.');
    }
    if (error.code === 'email_not_confirmed') {
      return new AppError('Email не подтверждён. Обратитесь к администратору.');
    }
  }
  return new AppError('Не удалось войти. Попробуйте ещё раз.');
}

type DbError = { code?: string; message?: string };

// PostgREST and Postgres errors. Codes: PGRST3xx are token problems, 42501 is
// a denied row (RLS), 22023 is raised by the triggers in
// supabase/migrations/*_requests_and_chat.sql.
export function dbError(error: DbError, fallback: string): AppError {
  const code = error.code ?? '';
  const message = error.message ?? '';
  if (!code && /fetch|network|load failed/i.test(message)) {
    return new AppError(NETWORK_TEXT, 'network');
  }
  if (code.startsWith('PGRST3')) {
    return new AppError('Сессия истекла. Выйдите и войдите снова.', 'session');
  }
  if (code === '42501') {
    return new AppError(
      'Нет прав на это действие. Возможно, обращение передано другому специалисту.',
      'forbidden',
    );
  }
  if (code === '22023') {
    if (message.startsWith('status transition')) {
      return new AppError('Такая смена статуса недоступна.', 'transition');
    }
    if (message.startsWith('request is closed')) {
      return new AppError('Обращение закрыто, отправить сообщение нельзя.', 'closed');
    }
    if (message.startsWith('text must be')) {
      return new AppError('Сообщение должно быть длиной от 1 до 5000 символов.');
    }
  }
  return new AppError(fallback);
}
