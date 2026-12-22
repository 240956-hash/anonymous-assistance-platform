import type { ReactNode } from 'react';

import { formatDate } from '../../lib/labels';
import { PublishBadge } from './common';

type ItemProps = {
  title: string;
  meta: string;
  published: boolean;
  updatedAt: string;
  busy: boolean;
  disabled: boolean;
  onEdit: () => void;
  onPublish: (published: boolean) => void;
  onDelete: () => void;
  children?: ReactNode;
};

export function ContentItem(props: ItemProps) {
  const { title, meta, published, updatedAt, busy, disabled, onEdit, onPublish, onDelete, children } = props;
  return (
    <li className="card admin-item">
      <div className="admin-item-head">
        <strong>{title}</strong>
        <span className="muted">{meta}</span>
        <PublishBadge published={published} />
        <span className="muted small push">Изменено {formatDate(updatedAt)}</span>
      </div>
      {children}
      <div className="actions">
        <button type="button" className="button" onClick={onEdit} disabled={disabled}>
          Изменить
        </button>
        <button type="button" className="button" onClick={() => onPublish(!published)} disabled={disabled}>
          {busy ? 'Сохранение…' : published ? 'Снять с публикации' : 'Опубликовать'}
        </button>
        <button type="button" className="button danger" onClick={onDelete} disabled={disabled}>
          Удалить
        </button>
      </div>
    </li>
  );
}
