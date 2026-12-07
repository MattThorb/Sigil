import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db';

/** One note from a /food-review run. */
export interface ClaudeNoteEntry { at: number; text: string }

/**
 * Claude's notes (setting 'claudeNotes'), written by scripts/food-tool.ts:
 * `days` holds one note per date (YYYY-MM-DD), `weeks` an end-of-week summary keyed by the week's Monday.
 */
export interface ClaudeNotes {
  days: Record<string, ClaudeNoteEntry>;
  weeks: Record<string, ClaudeNoteEntry>;
}

/** Local YYYY-MM-DD for a timestamp. */
function localDate(ms: number): string {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** All of Claude's notes. The older single note (setting 'claudeNote') counts as a note for the day it was written. */
export function useClaudeNotes(): ClaudeNotes {
  return (
    useLiveQuery(async () => {
      const [s, legacy] = await Promise.all([db.settings.get('claudeNotes'), db.settings.get('claudeNote')]);
      const v = (s && !s.deleted ? s.value : null) as Partial<ClaudeNotes> | null;
      const notes: ClaudeNotes = { days: { ...(v?.days ?? {}) }, weeks: { ...(v?.weeks ?? {}) } };
      const old = legacy && !legacy.deleted ? (legacy.value as ClaudeNoteEntry | null) : null;
      if (old?.text) {
        const d = localDate(old.at);
        if (!notes.days[d]) notes.days[d] = old;
      }
      return notes;
    }, []) ?? { days: {}, weeks: {} }
  );
}

/** A note's lines, without list markers. */
export const noteLines = (text: string) => text.split(/\n+/).map((l) => l.replace(/^[-•]\s*/, '').trim()).filter(Boolean);
