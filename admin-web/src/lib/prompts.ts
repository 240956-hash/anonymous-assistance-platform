import { adminDbError, AppError } from './errors';
import { supabase } from './supabase';

// The prompts of the AI lawyer in the settings table (AAP-48). The admin
// reads them and changes value only; a trigger raises version, sets
// updated_at and keeps the replaced text in settings_history. The AI lawyer
// service picks up a change within 5 minutes.

export type PromptKey = 'ai_lawyer_system_prompt' | 'ai_lawyer_rewrite_prompt';

export const PROMPTS: { key: PromptKey; title: string; about: string }[] = [
  {
    key: 'ai_lawyer_system_prompt',
    title: 'Промпт ответа',
    about: 'По нему AI-юрист отвечает на вопрос пользователя по найденным статьям закона.',
  },
  {
    key: 'ai_lawyer_rewrite_prompt',
    title: 'Промпт поиска',
    about: 'По нему AI-юрист переводит вопрос в юридические термины перед поиском статей.',
  },
];

export type Prompt = {
  key: PromptKey;
  value: string;
  version: number;
  updated_at: string;
};

export type PromptVersion = {
  version: number;
  value: string;
  changed_at: string;
};

const FIELDS = 'key, value, version, updated_at';

export async function listPrompts(): Promise<Prompt[]> {
  const { data, error } = await supabase
    .from('settings')
    .select(FIELDS)
    .in(
      'key',
      PROMPTS.map((p) => p.key),
    );
  if (error) {
    throw adminDbError(error, 'Не удалось загрузить промпты.');
  }
  return (data ?? []) as Prompt[];
}

// Saves only over the version the admin edited: if someone saved another
// version in the meantime, nothing is changed and the admin reloads.
export async function savePrompt(key: PromptKey, value: string, version: number): Promise<Prompt> {
  const { data, error } = await supabase
    .from('settings')
    .update({ value })
    .eq('key', key)
    .eq('version', version)
    .select(FIELDS)
    .maybeSingle();
  if (error) {
    throw adminDbError(error, 'Не удалось сохранить промпт. Попробуйте ещё раз.');
  }
  if (!data) {
    throw new AppError(
      'Промпт уже изменили в другой вкладке или это сделал другой администратор. Загрузите его заново.',
      'conflict',
    );
  }
  return data as Prompt;
}

// Every text the prompt had before, newest first. Read-only.
export async function listPromptHistory(key: PromptKey): Promise<PromptVersion[]> {
  const { data, error } = await supabase
    .from('settings_history')
    .select('version, value, changed_at')
    .eq('key', key)
    .order('version', { ascending: false });
  if (error) {
    throw adminDbError(error, 'Не удалось загрузить историю.');
  }
  return (data ?? []) as PromptVersion[];
}
