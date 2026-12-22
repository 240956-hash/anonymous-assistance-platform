import type { SpecialistRole } from './auth';
import type { RequestCategory, RequestStatus } from './requests';
import type { ContentLanguage, GuideSituation, ResourceType, SafePointType } from './validation';

export const ROLE_LABELS: Record<SpecialistRole, string> = {
  lawyer: 'Юрист',
  psychologist: 'Психолог',
};

export const STATUS_LABELS: Record<RequestStatus, string> = {
  new: 'Новое',
  in_progress: 'В работе',
  answered: 'Отвечено',
  closed: 'Закрыто',
};

export const STATUSES: RequestStatus[] = ['new', 'in_progress', 'answered', 'closed'];

export const CATEGORY_LABELS: Record<RequestCategory, string> = {
  legal: 'Юридическая помощь',
  psych: 'Психологическая помощь',
};

const dateFormat = new Intl.DateTimeFormat('ru-RU', { dateStyle: 'medium', timeStyle: 'short' });

export function formatDate(iso: string): string {
  return dateFormat.format(new Date(iso));
}

// The start of a text for the list: one line, at most `length` characters.
export function preview(text: string, length = 160): string {
  const line = text.replace(/\s+/g, ' ').trim();
  return line.length > length ? `${line.slice(0, length).trimEnd()}…` : line;
}

// Admin screens (AAP-76): the values of the content tables' enums.

export const SAFE_POINT_TYPE_LABELS: Record<SafePointType, string> = {
  crisis_centre: 'Кризисный центр',
  shelter: 'Убежище',
  support_centre: 'Центр поддержки',
};

export const SITUATION_LABELS: Record<GuideSituation, string> = {
  abuser_nearby: 'Агрессор рядом',
  locked_in: 'Меня заперли',
  child_nearby: 'Рядом ребёнок',
  threatened: 'Мне угрожают',
  leave_unnoticed: 'Нужно уйти незаметно',
};

export const RESOURCE_TYPE_LABELS: Record<ResourceType, string> = {
  podcast: 'Подкаст',
  book: 'Книга',
  article: 'Статья',
};

export const LANGUAGE_LABELS: Record<ContentLanguage, string> = {
  ru: 'Русский',
  kk: 'Казахский',
  en: 'Английский',
};

const dayFormat = new Intl.DateTimeFormat('ru-RU', { dateStyle: 'medium', timeZone: 'UTC' });

// A date without time (YYYY-MM-DD), as it is stored.
export function formatDay(day: string): string {
  return dayFormat.format(new Date(`${day}T00:00:00Z`));
}
