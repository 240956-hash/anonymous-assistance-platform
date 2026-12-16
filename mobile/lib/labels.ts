import type { RequestCategory, RequestStatus } from './requests';

export const CATEGORY_LABELS: Record<RequestCategory, string> = {
  legal: 'Юридическая помощь',
  psych: 'Психологическая помощь',
};

export const STATUS_LABELS: Record<RequestStatus, string> = {
  new: 'Новое',
  in_progress: 'В работе',
  answered: 'Отвечено',
  closed: 'Закрыто',
};

const dateFormat = new Intl.DateTimeFormat('ru-RU', {
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
});

export function formatDate(iso: string): string {
  return dateFormat.format(new Date(iso));
}
