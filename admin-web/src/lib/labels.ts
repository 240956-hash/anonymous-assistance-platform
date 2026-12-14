import type { SpecialistRole } from './auth';
import type { RequestCategory, RequestStatus } from './requests';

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
