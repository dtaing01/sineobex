/**
 * What a push may say (phase 6 design 9; PRD main 746): a fixed list of sentences, a title and a
 * body for a key and a count, worded in the singular at 1. None names a patient, an item or a bag,
 * or carries free text, since a lock screen shows a push to whoever holds the phone. A sentence
 * joins the list only by being added here and to packages/contract/test-vectors/push-messages.json,
 * which holds every answer. The phone sends no push and has no copy.
 */

/** The listed sentences. Phase 7 adds its route sentences here (PRD main 330). */
export const PUSH_MESSAGE_KEYS = ['stock_alert', 'note_incomplete', 'tasks_due'] as const;
export type PushMessageKey = (typeof PUSH_MESSAGE_KEYS)[number];

export interface PushMessage {
  title: string;
  body: string;
}

const SENTENCES: Record<PushMessageKey, (count: number) => PushMessage> = {
  stock_alert: (n) => ({
    title: 'Supplies to review',
    body: n === 1 ? '1 supply item needs a restock.' : `${n} supply items need a restock.`,
  }),
  // Phase 4 reserved the sentence at 1 (lifecycle 3.9); the plural is worded as the others are.
  note_incomplete: (n) => ({
    title: 'Notes',
    body: n === 1 ? 'A note is waiting to be finished.' : `${n} notes are waiting to be finished.`,
  }),
  tasks_due: (n) => ({ title: 'Tasks', body: n === 1 ? '1 task due today' : `${n} tasks due today` }),
};

/**
 * The sentence for `key` at `count`. A key off the list, or a count that is not a whole number of
 * at least 1, is refused with a RangeError naming which, never said: nothing to say is no push.
 */
export function pushMessage(key: PushMessageKey, count: number): PushMessage {
  if (!(PUSH_MESSAGE_KEYS as readonly string[]).includes(key)) throw new RangeError('key');
  if (!Number.isSafeInteger(count) || count < 1) throw new RangeError('count');
  return SENTENCES[key](count);
}
