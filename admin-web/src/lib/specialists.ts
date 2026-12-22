import type { SpecialistRole } from './auth';
import { adminDbError, AppError, NETWORK_TEXT, SESSION_TEXT } from './errors';
import { supabase } from './supabase';
import type { NewSpecialistInput } from './validation';

// Specialists for the admin (AAP-76). The admin reads every row and changes
// is_active (docs/security/roles.md, rows 16 and 19). A new specialist is
// created only by POST /admin/specialists of the AI lawyer service, which
// holds the secret key; the web sends the admin's own session token.
// user_id is never selected: the web does not need the auth account.

export type SpecialistRow = {
  id: string;
  role: SpecialistRole;
  display_name: string;
  is_active: boolean;
  created_at: string;
};

const FIELDS = 'id, role, display_name, is_active, created_at';

export async function listSpecialists(): Promise<SpecialistRow[]> {
  const { data, error } = await supabase.from('specialists').select(FIELDS).order('created_at', { ascending: false });
  if (error) {
    throw adminDbError(error, 'Не удалось загрузить специалистов.');
  }
  return (data ?? []) as SpecialistRow[];
}

// Turning a specialist off hands their open requests to another active
// specialist of the same role (the assignment triggers of AAP-43).
export async function setSpecialistActive(id: string, isActive: boolean): Promise<SpecialistRow> {
  const { data, error } = await supabase
    .from('specialists')
    .update({ is_active: isActive })
    .eq('id', id)
    .select(FIELDS)
    .maybeSingle();
  if (error) {
    throw adminDbError(error, 'Не удалось изменить специалиста. Попробуйте ещё раз.');
  }
  if (!data) {
    throw new AppError('Специалист не найден: возможно, его удалили. Обновите список.');
  }
  return data as SpecialistRow;
}

// The address of the AI lawyer service, from VITE_AI_SERVICE_URL. Only HTTPS,
// or HTTP on this computer for local work: the request carries the session
// token.
export function aiServiceUrl(value = import.meta.env.VITE_AI_SERVICE_URL as string | undefined): string {
  const url = (value ?? '').trim().replace(/\/+$/, '');
  if (!url || !URL.canParse(url)) {
    throw new AppError('Адрес сервиса AI-юриста не настроен (VITE_AI_SERVICE_URL). Создать специалиста нельзя.');
  }
  const { protocol, hostname } = new URL(url);
  const local = hostname === 'localhost' || hostname === '127.0.0.1';
  if (protocol !== 'https:' && !(protocol === 'http:' && local)) {
    throw new AppError('Адрес сервиса AI-юриста должен начинаться с https://. Создать специалиста нельзя.');
  }
  return url;
}

export type CreatedSpecialist = {
  specialist: SpecialistRow & { email: string };
  // Shown to the admin once and never stored by the web.
  temporaryPassword: string;
};

// The free plan of Render stops the service when idle; the first request
// then waits for it to start, which takes up to a minute.
export const CREATE_TIMEOUT_MS = 90_000;

const UNKNOWN_RESULT =
  'Ответ от сервиса не получен. Специалист мог быть создан: обновите список, прежде чем пробовать снова.';

export async function createSpecialist(input: NewSpecialistInput): Promise<CreatedSpecialist> {
  const base = aiServiceUrl();
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) {
    throw new AppError(SESSION_TEXT, 'session');
  }

  let response: Response;
  try {
    response = await fetch(`${base}/admin/specialists`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: input.email, display_name: input.displayName, role: input.role }),
      cache: 'no-store',
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      signal: AbortSignal.timeout(CREATE_TIMEOUT_MS),
    });
  } catch (error) {
    // No answer at all: the request may not have left, or the answer was lost.
    throw new AppError(error instanceof DOMException && error.name === 'TimeoutError' ? UNKNOWN_RESULT : NETWORK_TEXT, 'network');
  }

  // Fixed texts for each status of ai-service (its README, "Creating
  // specialists"); the server's own message is never shown.
  switch (response.status) {
    case 201:
      return parseCreated(await response.json().catch(() => null));
    case 401:
      throw new AppError(SESSION_TEXT, 'session');
    case 403:
      throw new AppError('Создавать специалистов может только администратор.', 'forbidden');
    case 409:
      throw new AppError('Аккаунт с этим email уже есть. Укажите другой email.');
    case 422:
      throw new AppError('Сервис не принял данные: проверьте email, имя (до 100 символов) и роль.');
    default:
      throw new AppError(
        response.status >= 500 ? 'Сервис не смог создать специалиста. Попробуйте позже.' : UNKNOWN_RESULT,
      );
  }
}

function parseCreated(body: unknown): CreatedSpecialist {
  const value = body as { specialist?: Record<string, unknown>; temporary_password?: unknown } | null;
  const row = value?.specialist;
  if (!row || typeof row.id !== 'string' || typeof value?.temporary_password !== 'string') {
    throw new AppError(UNKNOWN_RESULT);
  }
  return {
    specialist: {
      id: row.id,
      email: String(row.email ?? ''),
      role: row.role as SpecialistRole,
      display_name: String(row.display_name ?? ''),
      is_active: row.is_active !== false,
      created_at: String(row.created_at ?? ''),
    },
    temporaryPassword: value.temporary_password,
  };
}
