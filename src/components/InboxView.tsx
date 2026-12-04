import { useMemo, useState } from 'react';
import type { Area, Category, Task } from '../types';
import { CATEGORIES } from '../types';
import { deleteTask, patchTask, setCategory } from '../db';
import { formatCost, formatMinutes } from '../xp';
import { buildHistory, suggest, type Suggestion } from '../suggest';
import { Icon, areaIconKey } from './Icon';

interface Props { tasks: Task[]; areas: Area[]; onOpen: (id: string) => void }

/**
 * The holding area: quick captures with no category yet.
 * Each item shows a suggested category and area (learnt from your filed tasks); tap Accept or pick your own.
 */
export default function InboxView({ tasks, areas, onOpen }: Props) {
  const items = tasks.filter((t) => !t.category && t.status !== 'done' && !t.deleted).sort((a, b) => b.createdAt - a.createdAt);
  const history = useMemo(() => buildHistory(tasks), [tasks]);
  // Items where you chose "No area": stop suggesting one for them.
  const [noArea, setNoArea] = useState<Set<string>>(() => new Set());
  const guesses = useMemo(
    () =>
      new Map(
        items.map((t) => {
          const g = suggest(t, history, areas);
          return [t.id, noArea.has(t.id) ? { ...g, areaId: null } : g];
        }),
      ),
    [items, history, areas, noArea],
  );

  const areaName = (id: string | null) => areas.find((a) => a.id === id)?.name ?? null;
  const catLabel = (c: Category | null) => CATEGORIES.find((x) => x.id === c)?.short ?? null;

  /** File with the category given, using the area shown (yours if set, otherwise the suggestion). */
  const file = (t: Task, category: Category, g: Suggestion | undefined) => setCategory(t.id, category, t.areaId ?? g?.areaId ?? null);

  const ready = items.filter((t) => guesses.get(t.id)?.category);
  const acceptAll = async () => {
    for (const t of ready) await file(t, guesses.get(t.id)!.category!, guesses.get(t.id));
  };

  return (
    <div className="page">
      <h2 className="page-title">Inbox</h2>
      <p className="page-sub">Quick captures waiting to be sorted. Check the suggestion and tap Accept, or pick a category yourself.</p>
      {ready.length > 1 && (
        <button className="btn ghost accept-all" onClick={acceptAll}>
          <Icon name="check" size={16} /> Accept all {ready.length} suggestions
        </button>
      )}
      <div className="rows">
        {items.map((t) => {
          const g = guesses.get(t.id);
          const shownArea = t.areaId ?? g?.areaId ?? null;
          const areaGuessed = !t.areaId && !!g?.areaId;
          const icon = shownArea ? areaIconKey(areaName(shownArea) ?? '') : null;
          const summary = [catLabel(g?.category ?? null), areaGuessed ? areaName(g!.areaId) : null].filter(Boolean).join(' · ');
          return (
            <div key={t.id} className="inbox-item">
              <div className="inbox-head" onClick={() => onOpen(t.id)}>
                <div className="row-title">{t.title || <em>Untitled</em>}</div>
                <div className="row-meta">
                  {[t.tags.map((x) => '#' + x).join(' '), formatMinutes(t.estMinutes), formatCost(t.cost), new Date(t.createdAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })]
                    .filter(Boolean)
                    .join(' · ')}
                </div>
              </div>
              <div className="inbox-actions">
                <button className="icon-btn danger" aria-label="Delete" onClick={() => confirm('Delete this item?') && deleteTask(t.id)}>
                  <Icon name="trash" size={16} />
                </button>
              </div>

              {summary && (
                <div className="suggest">
                  <span className="suggest-text">
                    <span className="suggest-label">Suggested</span>
                    {icon && areaGuessed && <Icon name={icon} size={15} />}
                    {summary}
                  </span>
                  {g?.category ? (
                    <button className="btn small primary" onClick={() => file(t, g.category!, g)}>Accept</button>
                  ) : (
                    <button className="btn small ghost" onClick={() => patchTask(t.id, { areaId: g!.areaId })}>Use area</button>
                  )}
                </div>
              )}

              <select
                className={`inbox-area ${areaGuessed ? 'guessed' : ''}`}
                value={shownArea ?? ''}
                onChange={(e) => {
                  const v = e.target.value || null;
                  if (!v) setNoArea((s) => new Set(s).add(t.id));
                  patchTask(t.id, { areaId: v });
                }}
                aria-label="Area"
              >
                <option value="">No area</option>
                {areas.filter((a) => !a.deleted).map((a) => (
                  <option key={a.id} value={a.id}>{a.name}</option>
                ))}
              </select>
              <div className="cat-buttons">
                {CATEGORIES.map((c) => (
                  <button key={c.id} className={`chip cat-${c.id} ${g?.category === c.id ? 'guessed' : ''}`} onClick={() => file(t, c.id, g)}>
                    {c.short}
                  </button>
                ))}
              </div>
            </div>
          );
        })}
        {!items.length && <div className="empty">Inbox clear. Nice.</div>}
      </div>
    </div>
  );
}
