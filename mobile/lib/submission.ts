import { createRequest, newClientId, RejectedError, type RequestCategory } from './requests';

// One new request on its way to the server (AAP-72): however many times it is
// submitted, the server gets at most one. The text stays in memory only.
export type Submission = {
  // Resolves with the ID of the request, also when it was already saved.
  submit: (category: RequestCategory, text: string) => Promise<string>;
  // True after an attempt without an answer: the request may be saved
  // already, so a retry repeats it as it was and the text must not change.
  unanswered: () => boolean;
};

export function newSubmission(): Submission {
  const id = newClientId();
  let running: Promise<string> | null = null;
  let sent: { category: RequestCategory; text: string } | null = null;

  async function send(category: RequestCategory, text: string): Promise<string> {
    const first = sent === null;
    sent ??= { category, text };
    try {
      await createRequest(id, sent.category, sent.text);
      return id;
    } catch (error) {
      // Refused at once: nothing is saved, and the text can be corrected.
      if (first && error instanceof RejectedError) {
        sent = null;
      }
      throw error;
    } finally {
      running = null;
    }
  }

  return {
    submit: (category, text) => (running ??= send(category, text)),
    unanswered: () => sent !== null && running === null,
  };
}
