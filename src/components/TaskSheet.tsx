import { useEffect, useRef, useState } from 'react';
import type { Area, Category, Period, SigilEvent, Task, Tier } from '../types';
import { CATEGORIES, IMPORTANCE, TIERS } from '../types';
import {
  checkIn, completeTask, createTask, db, deleteTask, patchTask, saveTask, startTimer, stopTimer, toggleSubtask, uid,
  uncompleteTask, undoCheckIn,
} from '../db';
import { computeXp, formatMinutes, recentCompletions, recurringStatus } from '../xp';
import PlaceInput from './PlaceInput';
import { Icon } from './Icon';

interface Props { task: Task; isNew: boolean; areas: Area[]; events: SigilEvent[]; onClose: () => void }

// Fields edited through this form (subtasks/status/timer are saved straight away instead).
const FORM_FIELDS = ['title', 'notes', 'category', 'areaId', 'tags', 'cost', 'estMinutes', 'dueDate', 'importance', 'link', 'location', 'keystone', 'recurrence', 'completionNote'] as const;
type FormField = (typeof FORM_FIELDS)[number];

const EVENT_LABEL: Record<string, string> = {
  create: 'Created', edit: 'Edited', delete: 'Deleted', complete: 'Completed', uncomplete: 'Reopened',
  checkin: 'Checked in', uncheckin: 'Check-in undone', subtask_done: 'Subtask done', subtask_undone: 'Subtask undone',
  timer_start: 'Timer started', timer_stop: 'Timer stopped',
};

export default function TaskSheet({ task, isNew, areas, events, onClose }: Props) {
  const [draft, setDraft] = useState<Task>(task);
  const [tagText, setTagText] = useState(task.tags.join(' '));
  const [newSub, setNewSub] = useState('');
  const [tick, setTick] = useState(0);
  const swipeStart = useRef<number | null>(null);
  const set = <K extends keyof Task>(k: K, v: Task[K]) => setDraft((d) => ({ ...d, [k]: v }));

  // Live values from the database for an existing task (subtasks, status, timer).
  const live = isNew ? draft : task;
  const done = live.status === 'done';
  const rec = live.recurrence ? recurringStatus(live, events) : null;
  const history = events.filter((e) => e.taskId === task.id).sort((a, b) => b.at - a.at).slice(0, 30);

  useEffect(() => {
    if (!live.timerStartedAt) return;
    const i = setInterval(() => setTick((x) => x + 1), 1000);
    return () => clearInterval(i);
  }, [live.timerStartedAt]);

  const formValues = (): Pick<Task, FormField> => {
    const out = {} as Pick<Task, FormField>;
    for (const f of FORM_FIELDS) (out as Record<string, unknown>)[f] = draft[f];
    out.tags = tagText.split(/[\s,]+/).map((t) => t.replace(/^#/, '').toLowerCase()).filter(Boolean).filter((t, i, a) => a.indexOf(t) === i);
    out.title = draft.title.trim();
    return out;
  };

  const persist = async () => {
    const values = formValues();
    if (isNew) {
      if (values.title) await createTask({ ...draft, ...values });
      return;
    }
    const current = await db.tasks.get(task.id);
    if (current && !current.deleted) await saveTask({ ...current, ...values, title: values.title || current.title });
  };

  const close = async () => {
    await persist();
    onClose();
  };

  const act = async (fn: () => Promise<void>) => {
    await persist();
    await fn();
  };

  const now = Date.now();
  const preview = computeXp({ ...live, ...formValues() } as Task, {
    now,
    recentCount: recentCompletions(events, now),
    streak: rec ? (rec.prevStreak ?? 0) + 1 : 0,
  });

  const spentMs = live.timeSpentMs + (live.timerStartedAt ? now - live.timerStartedAt : 0);
  void tick;

  const addSubtask = async () => {
    const title = newSub.trim();
    if (!title) return;
    const s = { id: uid(), title, done: false, doneAt: null };
    if (isNew) set('subtasks', [...draft.subtasks, s]);
    else await patchTask(task.id, { subtasks: [...task.subtasks, s] });
    setNewSub('');
  };
  const removeSubtask = async (id: string) => {
    if (isNew) set('subtasks', draft.subtasks.filter((s) => s.id !== id));
    else await patchTask(task.id, { subtasks: task.subtasks.filter((s) => s.id !== id) });
  };
  const flipSubtask = async (id: string) => {
    if (isNew) set('subtasks', draft.subtasks.map((s) => (s.id === id ? { ...s, done: !s.done, doneAt: s.done ? null : Date.now() } : s)));
    else await act(() => toggleSubtask(task.id, id));
  };

  const tier = TIERS.find((t) => t.id === draft.keystone);

  return (
    <div className="sheet-backdrop" onClick={close}>
      <div className={`sheet task-sheet ${done ? 'is-done' : ''}`} onClick={(e) => e.stopPropagation()} style={tier ? { ['--tier' as string]: tier.color } : undefined}>
        {/* Sticky header: stays at the top while the form scrolls. Swipe it down to close. */}
        <div
          className="sheet-head"
          onTouchStart={(e) => {
            swipeStart.current = e.touches[0].clientY;
          }}
          onTouchEnd={(e) => {
            const start = swipeStart.current;
            swipeStart.current = null;
            if (start !== null && e.changedTouches[0].clientY - start > 70) close();
          }}
        >
          <div className="sheet-handle" />
          <div className="sheet-top">
            <textarea
              className="title-input"
              rows={1}
              value={draft.title}
              onChange={(e) => set('title', e.target.value)}
              placeholder="Task name"
              autoFocus={isNew && !draft.title}
            />
            <button className="close-btn" onClick={close} aria-label="Close">
              <Icon name="x" size={22} />
            </button>
          </div>
        </div>

        {/* Primary action */}
        {!isNew && (
          <div className="primary-actions">
            {rec ? (
              <>
                <button className="btn primary" onClick={() => act(() => checkIn(task.id))}>
                  <Icon name="check" size={16} /> Check in ({rec.count}/{rec.target})
                </button>
                {rec.count > 0 && (
                  <button className="btn ghost" onClick={() => undoCheckIn(task.id)}>
                    <Icon name="undo" size={16} /> Undo
                  </button>
                )}
              </>
            ) : done ? (
              <button className="btn ghost" onClick={() => uncompleteTask(task.id)}>
                <Icon name="undo" size={16} /> Mark not done
              </button>
            ) : (
              <button className="btn primary" onClick={() => act(() => completeTask(task.id, draft.completionNote))}>
                <Icon name="check" size={16} /> Complete +{preview.total} XP
              </button>
            )}
            {!done && (
              <button className="btn ghost" onClick={() => (live.timerStartedAt ? stopTimer(task.id) : startTimer(task.id))}>
                <Icon name={live.timerStartedAt ? 'pause' : 'play'} size={16} /> {live.timerStartedAt ? fmtDuration(spentMs) : 'Timer'}
              </button>
            )}
          </div>
        )}
        {rec && (
          <div className="progress big"><span style={{ width: `${Math.min(1, rec.count / rec.target) * 100}%` }} /></div>
        )}

        <div className="form">
          <Field label="Category">
            <select value={draft.category ?? ''} onChange={(e) => set('category', (e.target.value || null) as Category | null)}>
              <option value="">Inbox (unsorted)</option>
              {CATEGORIES.map((c) => (
                <option key={c.id} value={c.id}>{c.label}</option>
              ))}
            </select>
          </Field>
          <Field label="Area">
            <select value={draft.areaId ?? ''} onChange={(e) => set('areaId', e.target.value || null)}>
              <option value="">General</option>
              {areas.map((a) => (
                <option key={a.id} value={a.id}>{a.name}</option>
              ))}
            </select>
          </Field>
          <Field label="Tags">
            <input value={tagText} onChange={(e) => setTagText(e.target.value)} placeholder="e.g. tech home" />
          </Field>
          <div className="two">
            <Field label="Cost (£)">
              <input
                inputMode="decimal"
                value={draft.cost ?? ''}
                onChange={(e) => set('cost', e.target.value === '' ? null : Math.max(0, parseFloat(e.target.value) || 0))}
                placeholder="e.g. 25"
              />
            </Field>
            <Field label="Estimate (min)">
              <input
                inputMode="numeric"
                value={draft.estMinutes ?? ''}
                onChange={(e) => set('estMinutes', e.target.value === '' ? null : Math.max(0, parseInt(e.target.value) || 0))}
                placeholder="e.g. 30"
              />
            </Field>
          </div>
          <div className="two">
            <Field label="Due">
              <input type="date" value={draft.dueDate ?? ''} onChange={(e) => set('dueDate', e.target.value || null)} />
            </Field>
            <Field label="Repeats">
              <div className="recur">
                <input
                  inputMode="numeric"
                  value={draft.recurrence?.target ?? ''}
                  placeholder="–"
                  onChange={(e) => {
                    const n = parseInt(e.target.value);
                    set('recurrence', n > 0 ? { period: draft.recurrence?.period ?? 'week', target: Math.min(n, 99) } : null);
                  }}
                />
                <span>per</span>
                <select
                  value={draft.recurrence?.period ?? 'week'}
                  onChange={(e) => set('recurrence', { target: draft.recurrence?.target ?? 1, period: e.target.value as Period })}
                >
                  <option value="day">day</option>
                  <option value="week">week</option>
                  <option value="month">month</option>
                </select>
              </div>
            </Field>
          </div>
          <Field label="Importance">
            <div className="seg-buttons">
              {IMPORTANCE.map((label, i) => (
                <button key={label} className={draft.importance === i + 1 ? 'on' : ''} onClick={() => set('importance', (i + 1) as Task['importance'])}>
                  {label}
                </button>
              ))}
            </div>
          </Field>
          <Field label="Keystone (bucket list)">
            <div className="seg-buttons tiers">
              <button className={!draft.keystone ? 'on' : ''} onClick={() => set('keystone', null)}>None</button>
              {TIERS.map((t) => (
                <button
                  key={t.id}
                  className={draft.keystone === t.id ? 'on' : ''}
                  style={{ ['--tier' as string]: t.color }}
                  onClick={() => set('keystone', t.id as Tier)}
                >
                  {t.label}
                  <small>{t.xp}</small>
                </button>
              ))}
            </div>
          </Field>
          <Field label="Place">
            <PlaceInput value={draft.location} onChange={(p) => set('location', p)} />
          </Field>
          <Field label="Link">
            <div className="link-row">
              <input value={draft.link} onChange={(e) => set('link', e.target.value)} placeholder="https://" inputMode="url" />
              {/^https?:\/\//.test(draft.link) && (
                <a className="icon-btn" href={draft.link} target="_blank" rel="noreferrer" aria-label="Open link">
                  <Icon name="link" size={16} />
                </a>
              )}
            </div>
          </Field>
          <Field label="Notes">
            <textarea rows={3} value={draft.notes} onChange={(e) => set('notes', e.target.value)} />
          </Field>
          {draft.keystone && (
            <Field label="Memory (when you've done it)">
              <textarea rows={2} value={draft.completionNote} onChange={(e) => set('completionNote', e.target.value)} placeholder="Where, who with, what made it great" />
            </Field>
          )}

          {!rec && (
            <Field label={`Subtasks${live.subtasks.length ? ` (${live.subtasks.filter((s) => s.done).length}/${live.subtasks.length})` : ''}`}>
              <div className="subtasks">
                {live.subtasks.map((s) => (
                  <div key={s.id} className={`subtask ${s.done ? 'done' : ''}`}>
                    <button className="check small" onClick={() => flipSubtask(s.id)} aria-label="Toggle subtask">
                      {s.done && <Icon name="check" size={12} />}
                    </button>
                    <span>{s.title}</span>
                    <button className="icon-btn" onClick={() => removeSubtask(s.id)} aria-label="Remove subtask">
                      <Icon name="x" size={12} />
                    </button>
                  </div>
                ))}
                <form
                  className="subtask-add"
                  onSubmit={(e) => {
                    e.preventDefault();
                    addSubtask();
                  }}
                >
                  <input value={newSub} onChange={(e) => setNewSub(e.target.value)} placeholder="Add a step" />
                </form>
              </div>
            </Field>
          )}
        </div>

        <div className="xp-breakdown">
          {preview.parts.map((p) => (
            <span key={p.label}>{p.label} <b>{p.value}</b></span>
          ))}
          <span className="sum">= {preview.total} XP</span>
        </div>

        {!isNew && (
          <>
            <div className="time-stats">
              {live.estMinutes ? <span>Estimate {formatMinutes(live.estMinutes)}</span> : null}
              {spentMs > 0 ? <span>Spent {fmtDuration(spentMs)}</span> : null}
              <span>Created {new Date(task.createdAt > 1 ? task.createdAt : Date.now()).toLocaleDateString('en-GB')}</span>
            </div>
            <details className="history">
              <summary>History</summary>
              {history.map((e) => (
                <div key={e.id} className="hist-row">
                  <span>{EVENT_LABEL[e.type] ?? e.type}{e.type === 'edit' && Array.isArray(e.data?.fields) ? `: ${(e.data!.fields as string[]).join(', ')}` : ''}</span>
                  <span className="hist-time">{new Date(e.at).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}{e.xp ? ` · ${e.xp > 0 ? '+' : ''}${e.xp} XP` : ''}</span>
                </div>
              ))}
              {!history.length && <div className="hist-row">No history yet.</div>}
            </details>
            <button
              className="btn danger-ghost"
              onClick={async () => {
                if (confirm('Delete this task? It stays in your history.')) {
                  await deleteTask(task.id);
                  onClose();
                }
              }}
            >
              <Icon name="trash" size={16} /> Delete
            </button>
          </>
        )}
        {isNew && (
          <div className="sheet-actions">
            <button className="btn ghost" onClick={onClose}>Cancel</button>
            <button className="btn primary" disabled={!draft.title.trim()} onClick={close}>Save</button>
          </div>
        )}
      </div>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="field">
      <span className="field-label">{label}</span>
      {children}
    </div>
  );
}

function fmtDuration(ms: number): string {
  const s = Math.floor(ms / 1000);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return h ? `${h}h ${m}m` : `${m}:${String(sec).padStart(2, '0')}`;
}
