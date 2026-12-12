import { dbError } from './errors';
import { supabase } from './supabase';

// Requests assigned to the signed-in specialist (AAP-43 schema). RLS returns
// only assigned rows. user_id is never selected: the specialist does not see
// who wrote, and the interface names the author only as «Пользователь».

export type RequestCategory = 'legal' | 'psych';
export type RequestStatus = 'new' | 'in_progress' | 'answered' | 'closed';

export type AssistanceRequest = {
  id: string;
  category: RequestCategory;
  text: string;
  status: RequestStatus;
  created_at: string;
  closed_at: string | null;
};

const REQUEST_FIELDS = 'id, category, text, status, created_at, closed_at';

// Newest first. A null status means every status.
export async function listRequests(status: RequestStatus | null): Promise<AssistanceRequest[]> {
  let query = supabase.from('requests').select(REQUEST_FIELDS);
  if (status) {
    query = query.eq('status', status);
  }
  const { data, error } = await query.order('created_at', { ascending: false });
  if (error) {
    throw dbError(error, 'Не удалось загрузить обращения.');
  }
  return (data ?? []) as AssistanceRequest[];
}
