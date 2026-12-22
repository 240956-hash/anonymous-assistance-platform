import { adminDbError, AppError } from './errors';
import { supabase } from './supabase';
import type { GuideValues, ResourceValues, SafePointValues } from './validation';

// Help points, guides and resources (AAP-42). Only the admin writes them;
// signed-in users and specialists read the published rows, and the app keeps
// them offline. New rows are saved unpublished: the admin checks them and
// publishes them with a separate button.

export type ContentTable = 'safe_points' | 'guides' | 'resources';

// safe_points calls its publication flag is_active.
const PUBLISHED_COLUMN: Record<ContentTable, 'is_active' | 'is_published'> = {
  safe_points: 'is_active',
  guides: 'is_published',
  resources: 'is_published',
};

export type SafePoint = SafePointValues & { id: string; is_active: boolean; updated_at: string };
export type Guide = GuideValues & { id: string; is_published: boolean; updated_at: string };
export type Resource = ResourceValues & { id: string; is_published: boolean; updated_at: string };

const FIELDS: Record<ContentTable, string> = {
  safe_points: 'id, type, name, address, lat, lng, phone, hours, source, verified_at, is_active, updated_at',
  guides: 'id, situation, language, steps, source, is_published, updated_at',
  resources: 'id, type, title, description, url, language, is_published, updated_at',
};

const DUPLICATE: Partial<Record<ContentTable, string>> = {
  guides: 'Инструкция для этой ситуации на этом языке уже есть. Измените её вместо новой.',
};

const GONE = 'Запись не найдена: возможно, её уже удалили. Обновите список.';

async function list<T>(table: ContentTable, order: string): Promise<T[]> {
  const { data, error } = await supabase.from(table).select(FIELDS[table]).order(order);
  if (error) {
    throw adminDbError(error, 'Не удалось загрузить список.');
  }
  return (data ?? []) as T[];
}

export const listSafePoints = () => list<SafePoint>('safe_points', 'name');
export const listGuides = () => list<Guide>('guides', 'situation');
export const listResources = () => list<Resource>('resources', 'title');

// Adds a row (id null) or changes one. Returns the saved row.
async function save<T>(table: ContentTable, id: string | null, values: object): Promise<T> {
  const row: Record<string, unknown> = id ? { ...values } : { ...values, [PUBLISHED_COLUMN[table]]: false };
  const query = id ? supabase.from(table).update(row).eq('id', id) : supabase.from(table).insert(row);
  const { data, error } = await query.select(FIELDS[table]).maybeSingle();
  if (error) {
    throw adminDbError(error, 'Не удалось сохранить. Попробуйте ещё раз.', DUPLICATE[table]);
  }
  if (!data) {
    throw new AppError(GONE);
  }
  return data as T;
}

export const saveSafePoint = (id: string | null, values: SafePointValues) =>
  save<SafePoint>('safe_points', id, values);
export const saveGuide = (id: string | null, values: GuideValues) => save<Guide>('guides', id, values);
export const saveResource = (id: string | null, values: ResourceValues) => save<Resource>('resources', id, values);

export async function setPublished<T>(table: ContentTable, id: string, published: boolean): Promise<T> {
  const { data, error } = await supabase
    .from(table)
    .update({ [PUBLISHED_COLUMN[table]]: published })
    .eq('id', id)
    .select(FIELDS[table])
    .maybeSingle();
  if (error) {
    throw adminDbError(error, 'Не удалось изменить публикацию. Попробуйте ещё раз.');
  }
  if (!data) {
    throw new AppError(GONE);
  }
  return data as T;
}

export async function deleteRow(table: ContentTable, id: string): Promise<void> {
  const { data, error } = await supabase.from(table).delete().eq('id', id).select('id');
  if (error) {
    throw adminDbError(error, 'Не удалось удалить. Попробуйте ещё раз.');
  }
  if (!data || data.length === 0) {
    throw new AppError(GONE);
  }
}
