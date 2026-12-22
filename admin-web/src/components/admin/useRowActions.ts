import { useState } from 'react';

import { deleteRow, setPublished, type ContentTable } from '../../lib/content';
import { errorText } from '../../lib/errors';

type Row = { id: string; updated_at: string };

// Publishing and deleting rows of a content table, one row at a time.
export function useRowActions<T extends Row>(table: ContentTable, update: (change: (rows: T[]) => T[]) => void) {
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function run(id: string, action: () => Promise<void>, fallback: string) {
    if (busyId) {
      return;
    }
    setBusyId(id);
    setError(null);
    try {
      await action();
    } catch (err) {
      setError(errorText(err, fallback));
    } finally {
      setBusyId(null);
    }
  }

  function publish(row: T, published: boolean) {
    void run(
      row.id,
      async () => {
        const saved = await setPublished<T>(table, row.id, published);
        update((rows) => rows.map((r) => (r.id === saved.id ? saved : r)));
      },
      'Не удалось изменить публикацию. Попробуйте ещё раз.',
    );
  }

  function remove(row: T, name: string, published: boolean) {
    const note = published ? ' Запись опубликована: она исчезнет из приложения при следующем обновлении.' : '';
    if (!window.confirm(`Удалить «${name}»? Восстановить запись будет нельзя.${note}`)) {
      return;
    }
    void run(
      row.id,
      async () => {
        await deleteRow(table, row.id);
        update((rows) => rows.filter((r) => r.id !== row.id));
      },
      'Не удалось удалить. Попробуйте ещё раз.',
    );
  }

  return { busyId, error, publish, remove };
}
