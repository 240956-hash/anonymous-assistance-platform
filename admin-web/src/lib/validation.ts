// Checks of the admin forms (AAP-76). The limits are the ones of the database
// (supabase/migrations: content_tables, safe_points_confidential_address,
// settings_prompts) and of POST /admin/specialists (ai-service/app/admin.py),
// so a form that passes here is not rejected by the server for its values.
// Texts are trimmed before they are checked and saved.

import type { SpecialistRole } from './auth';

export type FieldErrors<F> = Partial<Record<keyof F, string>>;

export type Checked<T, F> = { ok: true; value: T } | { ok: false; errors: FieldErrors<F> };

function result<T, F>(errors: FieldErrors<F>, value: () => T): Checked<T, F> {
  return Object.keys(errors).length > 0 ? { ok: false, errors } : { ok: true, value: value() };
}

function lengthError(text: string, min: number, max: number, what: string): string | undefined {
  if (text.length < min) {
    return min === 1 ? `Заполните поле «${what}».` : `«${what}»: не меньше ${min} символов.`;
  }
  if (text.length > max) {
    return `«${what}»: не больше ${max} символов, сейчас ${text.length}.`;
  }
  return undefined;
}

function setError<F>(errors: FieldErrors<F>, field: keyof F, message: string | undefined) {
  if (message) {
    errors[field] = message;
  }
}

// Specialists ---------------------------------------------------------------

export const SPECIALIST_ROLES: SpecialistRole[] = ['lawyer', 'psychologist'];
export const MAX_EMAIL = 254;
export const MAX_DISPLAY_NAME = 100;
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

export type SpecialistForm = { email: string; displayName: string; role: SpecialistRole | '' };
export type NewSpecialistInput = { email: string; displayName: string; role: SpecialistRole };

export function checkSpecialist(form: SpecialistForm): Checked<NewSpecialistInput, SpecialistForm> {
  const errors: FieldErrors<SpecialistForm> = {};
  const email = form.email.trim().toLowerCase();
  const displayName = form.displayName.split(/\s+/).filter(Boolean).join(' ');
  if (!email) {
    errors.email = 'Укажите email.';
  } else if (email.length > MAX_EMAIL || !EMAIL.test(email)) {
    errors.email = 'Проверьте email: он должен быть вида name@example.com.';
  }
  setError(errors, 'displayName', lengthError(displayName, 1, MAX_DISPLAY_NAME, 'Имя'));
  if (!SPECIALIST_ROLES.includes(form.role as SpecialistRole)) {
    errors.role = 'Выберите роль.';
  }
  return result(errors, () => ({ email, displayName, role: form.role as SpecialistRole }));
}

// Prompts -------------------------------------------------------------------

export const MAX_PROMPT = 20000;

// The text is saved as it is: the prompt is used character for character.
export function promptError(value: string): string | null {
  if (value.trim().length === 0) {
    return 'Промпт не может быть пустым.';
  }
  if (value.length > MAX_PROMPT) {
    return `Промпт длиннее ${MAX_PROMPT} символов: сейчас ${value.length}.`;
  }
  return null;
}

// Password ------------------------------------------------------------------

export const MIN_PASSWORD = 10;
// Supabase Auth stores bcrypt hashes, which use only the first 72 bytes.
export const MAX_PASSWORD_BYTES = 72;

export type PasswordForm = { current: string; next: string; repeat: string };

export function checkNewPassword(form: PasswordForm): FieldErrors<PasswordForm> {
  const errors: FieldErrors<PasswordForm> = {};
  if (!form.current) {
    errors.current = 'Введите текущий пароль.';
  }
  if (form.next.length < MIN_PASSWORD) {
    errors.next = `Новый пароль должен быть не короче ${MIN_PASSWORD} символов.`;
  } else if (new TextEncoder().encode(form.next).length > MAX_PASSWORD_BYTES) {
    errors.next = 'Пароль слишком длинный: не больше 72 латинских символов.';
  } else if (form.next.trim() !== form.next) {
    errors.next = 'Пароль не должен начинаться или заканчиваться пробелом.';
  } else if (form.next === form.current) {
    errors.next = 'Новый пароль должен отличаться от текущего.';
  }
  if (!errors.next && form.repeat !== form.next) {
    errors.repeat = 'Пароли не совпадают.';
  }
  return errors;
}

// Help points (safe_points) -------------------------------------------------

export type SafePointType = 'crisis_centre' | 'shelter' | 'support_centre';
export const SAFE_POINT_TYPES: SafePointType[] = ['crisis_centre', 'shelter', 'support_centre'];

export type SafePointForm = {
  type: SafePointType | '';
  name: string;
  // A confidential address: no address and no coordinates in the table, the
  // app shows the point with its phone only and never on the map.
  hiddenAddress: boolean;
  address: string;
  lat: string;
  lng: string;
  phone: string;
  hours: string;
  source: string;
  verifiedAt: string;
};

export type SafePointValues = {
  type: SafePointType;
  name: string;
  address: string | null;
  lat: number | null;
  lng: number | null;
  phone: string;
  hours: string;
  source: string;
  verified_at: string;
};

// A decimal number with a dot or a comma.
function parseCoordinate(text: string): number | null {
  const normalized = text.trim().replace(',', '.');
  return /^-?\d+(\.\d+)?$/.test(normalized) ? Number(normalized) : null;
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

function isDate(text: string): boolean {
  if (!ISO_DATE.test(text)) {
    return false;
  }
  const date = new Date(`${text}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(text);
}

// Today in the admin's time zone, as YYYY-MM-DD.
export function today(now = new Date()): string {
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${now.getFullYear()}-${month}-${day}`;
}

export function checkSafePoint(form: SafePointForm, now = new Date()): Checked<SafePointValues, SafePointForm> {
  const errors: FieldErrors<SafePointForm> = {};
  const text = {
    name: form.name.trim(),
    address: form.address.trim(),
    phone: form.phone.trim(),
    hours: form.hours.trim(),
    source: form.source.trim(),
  };
  if (!SAFE_POINT_TYPES.includes(form.type as SafePointType)) {
    errors.type = 'Выберите тип.';
  }
  setError(errors, 'name', lengthError(text.name, 1, 200, 'Название'));
  setError(errors, 'phone', lengthError(text.phone, 3, 50, 'Телефон'));
  setError(errors, 'hours', lengthError(text.hours, 1, 200, 'Часы работы'));
  setError(errors, 'source', lengthError(text.source, 1, 300, 'Источник'));
  if (!isDate(form.verifiedAt)) {
    errors.verifiedAt = 'Укажите дату проверки.';
  } else if (form.verifiedAt > today(now)) {
    errors.verifiedAt = 'Дата проверки не может быть в будущем.';
  }

  let lat: number | null = null;
  let lng: number | null = null;
  if (!form.hiddenAddress) {
    setError(errors, 'address', lengthError(text.address, 1, 300, 'Адрес'));
    const hasLat = form.lat.trim() !== '';
    const hasLng = form.lng.trim() !== '';
    if (hasLat !== hasLng) {
      errors[hasLat ? 'lng' : 'lat'] = 'Укажите обе координаты или ни одной.';
    }
    if (hasLat) {
      lat = parseCoordinate(form.lat);
      if (lat === null || lat < -90 || lat > 90) {
        errors.lat = 'Широта: число от -90 до 90, например 51.1282.';
      }
    }
    if (hasLng) {
      lng = parseCoordinate(form.lng);
      if (lng === null || lng < -180 || lng > 180) {
        errors.lng = 'Долгота: число от -180 до 180, например 71.4304.';
      }
    }
  }

  return result(errors, () => ({
    type: form.type as SafePointType,
    name: text.name,
    address: form.hiddenAddress ? null : text.address,
    lat: form.hiddenAddress ? null : lat,
    lng: form.hiddenAddress ? null : lng,
    phone: text.phone,
    hours: text.hours,
    source: text.source,
    verified_at: form.verifiedAt,
  }));
}

// Guides --------------------------------------------------------------------

export type GuideSituation = 'abuser_nearby' | 'locked_in' | 'child_nearby' | 'threatened' | 'leave_unnoticed';
export const GUIDE_SITUATIONS: GuideSituation[] = [
  'abuser_nearby',
  'locked_in',
  'child_nearby',
  'threatened',
  'leave_unnoticed',
];
export type ContentLanguage = 'ru' | 'kk' | 'en';
export const CONTENT_LANGUAGES: ContentLanguage[] = ['ru', 'kk', 'en'];
export const MIN_STEPS = 3;
export const MAX_STEPS = 7;

export type GuideForm = {
  situation: GuideSituation | '';
  language: ContentLanguage | '';
  steps: string[];
  source: string;
};

export type GuideValues = {
  situation: GuideSituation;
  language: ContentLanguage;
  steps: string[];
  source: string;
};

// errors.steps names the whole list; stepErrors names single steps by index.
export function checkGuide(form: GuideForm): Checked<GuideValues, GuideForm> & { stepErrors: (string | null)[] } {
  const errors: FieldErrors<GuideForm> = {};
  const steps = form.steps.map((step) => step.trim());
  const stepErrors = steps.map((step) => (step ? null : 'Шаг не может быть пустым.'));
  const source = form.source.trim();
  if (!GUIDE_SITUATIONS.includes(form.situation as GuideSituation)) {
    errors.situation = 'Выберите ситуацию.';
  }
  if (!CONTENT_LANGUAGES.includes(form.language as ContentLanguage)) {
    errors.language = 'Выберите язык.';
  }
  if (steps.length < MIN_STEPS || steps.length > MAX_STEPS) {
    errors.steps = `Инструкция должна содержать от ${MIN_STEPS} до ${MAX_STEPS} шагов.`;
  } else if (stepErrors.some(Boolean)) {
    errors.steps = 'Заполните все шаги или удалите лишние.';
  }
  setError(errors, 'source', lengthError(source, 1, 300, 'Источник'));
  const checked = result(errors, () => ({
    situation: form.situation as GuideSituation,
    language: form.language as ContentLanguage,
    steps,
    source,
  }));
  return { ...checked, stepErrors };
}

// Resources -----------------------------------------------------------------

export type ResourceType = 'podcast' | 'book' | 'article';
export const RESOURCE_TYPES: ResourceType[] = ['podcast', 'book', 'article'];

export type ResourceForm = {
  type: ResourceType | '';
  title: string;
  description: string;
  url: string;
  language: ContentLanguage | '';
};

export type ResourceValues = {
  type: ResourceType;
  title: string;
  description: string;
  url: string;
  language: ContentLanguage;
};

export const MAX_URL = 500;

export function urlError(url: string): string | null {
  if (!url) {
    return 'Укажите ссылку.';
  }
  if (!/^https?:\/\//.test(url)) {
    return 'Ссылка должна начинаться с https:// или http://.';
  }
  if (url.length > MAX_URL) {
    return `Ссылка длиннее ${MAX_URL} символов.`;
  }
  if (/\s/.test(url) || !URL.canParse(url) || !new URL(url).hostname.includes('.')) {
    return 'Проверьте ссылку: она должна быть полным адресом страницы.';
  }
  return null;
}

export function checkResource(form: ResourceForm): Checked<ResourceValues, ResourceForm> {
  const errors: FieldErrors<ResourceForm> = {};
  const title = form.title.trim();
  const description = form.description.trim();
  const url = form.url.trim();
  if (!RESOURCE_TYPES.includes(form.type as ResourceType)) {
    errors.type = 'Выберите тип.';
  }
  if (!CONTENT_LANGUAGES.includes(form.language as ContentLanguage)) {
    errors.language = 'Выберите язык.';
  }
  setError(errors, 'title', lengthError(title, 1, 200, 'Название'));
  setError(errors, 'description', lengthError(description, 1, 1000, 'Описание'));
  setError(errors, 'url', urlError(url) ?? undefined);
  return result(errors, () => ({
    type: form.type as ResourceType,
    title,
    description,
    url,
    language: form.language as ContentLanguage,
  }));
}
