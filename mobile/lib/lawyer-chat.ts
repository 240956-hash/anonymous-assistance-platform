import { useSyncExternalStore } from 'react';

import { askLawyer, type LawyerAnswer, LawyerError, SLOW_AFTER_MS } from './ai-lawyer';
import { isUnlocked, onLockChange } from './lock';

// The chat with the AI lawyer (AAP-73). In memory only: never on the phone's
// storage and never logged. Quick exit and leaving the app clear it, and an
// answer that comes after that is dropped. Going back to home keeps it while
// the platform stays open.
export type LawyerTurn = {
  id: number;
  question: string;
  //   waiting:  the question is on its way;
  //   answered: the answer is in `answer`;
  //   failed:   the reason is in `error`.
  state: 'waiting' | 'answered' | 'failed';
  // Waiting longer than SLOW_AFTER_MS: the service is probably starting.
  slow: boolean;
  answer: LawyerAnswer | null;
  error: LawyerError | null;
};

// Oldest first.
let turns: LawyerTurn[] = [];
let nextId = 1;
// Stops the question on its way.
let current: AbortController | null = null;
let slowTimer: ReturnType<typeof setTimeout> | undefined;
const listeners = new Set<() => void>();

export function onLawyerChatChange(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getLawyerChat(): LawyerTurn[] {
  return turns;
}

export function useLawyerChat(): LawyerTurn[] {
  return useSyncExternalStore(onLawyerChatChange, getLawyerChat);
}

export function isWaiting(): boolean {
  return current !== null;
}

function show(next: LawyerTurn[]) {
  turns = next;
  listeners.forEach((listener) => listener());
}

function change(id: number, update: Partial<LawyerTurn>) {
  show(turns.map((turn) => (turn.id === id ? { ...turn, ...update } : turn)));
}

// Asks a new question. One at a time: does nothing while another one waits.
// Never throws: the result is in the turn.
export async function ask(question: string): Promise<void> {
  const text = question.trim();
  if (text === '' || current !== null || !isUnlocked()) {
    return;
  }
  const turn: LawyerTurn = {
    id: nextId++,
    question: text,
    state: 'waiting',
    slow: false,
    answer: null,
    error: null,
  };
  show([...turns, turn]);
  await send(turn.id, text);
}

// Sends a failed question again.
export async function retry(id: number): Promise<void> {
  const turn = turns.find((t) => t.id === id);
  if (turn?.state !== 'failed' || current !== null || !isUnlocked()) {
    return;
  }
  change(id, { state: 'waiting', slow: false, error: null });
  await send(id, turn.question);
}

async function send(id: number, question: string): Promise<void> {
  const controller = new AbortController();
  current = controller;
  slowTimer = setTimeout(() => change(id, { slow: true }), SLOW_AFTER_MS);
  let update: Partial<LawyerTurn>;
  try {
    update = { state: 'answered', answer: await askLawyer(question, controller.signal) };
  } catch (error) {
    update = {
      state: 'failed',
      error: error instanceof LawyerError ? error : new LawyerError('server'),
    };
  }
  // Cleared meanwhile: the turn is gone, and so is its timer.
  if (controller.signal.aborted) {
    return;
  }
  clearTimeout(slowTimer);
  current = null;
  change(id, { ...update, slow: false });
}

// Forgets every question and answer and stops the one on its way.
export function clearLawyerChat(): void {
  clearTimeout(slowTimer);
  current?.abort();
  current = null;
  if (turns.length > 0) {
    show([]);
  }
}

// Registered once, on first import: the chat is the platform's, so it goes
// when the platform locks.
onLockChange(() => {
  if (!isUnlocked()) {
    clearLawyerChat();
  }
});
