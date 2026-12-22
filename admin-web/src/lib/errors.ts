import { isAuthApiError, isAuthRetryableFetchError } from '@supabase/supabase-js';

// Errors shown to the specialist. Server messages are English and may quote
// details, so they are never shown or logged as they are: each known case gets
// a fixed Russian text, everything else a generic one.

export type AppErrorKind = 'network' | 'session' | 'forbidden' | 'transition' | 'closed' | 'conflict' | 'other';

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

export type DbError = { code?: string; message?: string };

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

export const SESSION_TEXT = 'Сессия истекла. Выйдите и войдите снова.';

// Errors of the admin screens (AAP-76). 42501 means the account is not an
// admin any more; 23505 and 23514 are a unique key and a check constraint of
// the content tables, which the forms check first.
export function adminDbError(error: DbError, fallback: string, duplicate?: string): AppError {
  const code = error.code ?? '';
  const message = error.message ?? '';
  if (!code && /fetch|network|load failed/i.test(message)) {
    return new AppError(NETWORK_TEXT, 'network');
  }
  if (code.startsWith('PGRST3')) {
    return new AppError(SESSION_TEXT, 'session');
  }
  if (code === '42501') {
    return new AppError('Нет прав на это действие: оно доступно только администратору.', 'forbidden');
  }
  if (code === '23505' && duplicate) {
    return new AppError(duplicate);
  }
  if (code === '23514' || code === '22P02' || code === '22007' || code === '22003') {
    return new AppError('Сервер не принял данные. Проверьте поля формы.');
  }
  return new AppError(fallback);
}

// Errors of a password change (supabase.auth.updateUser).
export function passwordError(error: unknown): AppError {
  if (isAuthRetryableFetchError(error)) {
    return new AppError(NETWORK_TEXT, 'network');
  }
  if (isAuthApiError(error)) {
    if (error.code === 'same_password') {
      return new AppError('Новый пароль совпадает с текущим. Придумайте другой.');
    }
    if (error.code === 'weak_password') {
      return new AppError('Пароль слишком простой. Сделайте его длиннее, добавьте буквы разного регистра и цифры.');
    }
    if (error.code === 'reauthentication_needed') {
      return new AppError('Для смены пароля выйдите и войдите снова, затем повторите.', 'session');
    }
    if (error.code === 'over_request_rate_limit' || error.status === 429) {
      return new AppError('Слишком много попыток. Подождите несколько минут и попробуйте снова.');
    }
    if (error.status === 401 || error.code === 'session_not_found' || error.code === 'bad_jwt') {
      return new AppError(SESSION_TEXT, 'session');
    }
  }
  return new AppError('Не удалось сменить пароль. Попробуйте ещё раз.');
}
