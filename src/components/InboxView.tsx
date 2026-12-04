import type { Area, Task } from '../types';
import { CATEGORIES } from '../types';
import { deleteTask, patchTask, setCategory } from '../db';
import { formatCost, formatMinutes } from '../xp';
import { Icon } from './Icon';

interface Props { tasks: Task[]; areas: Area[]; onOpen: (id: string) => void }

/** The holding area: quick captures with no category yet. Sort them when you have time. */
export default function InboxView({ tasks, areas, onOpen }: Props) {
  const items = tasks.filter((t) => !t.category && t.status !== 'done').sort((a, b) => b.createdAt - a.createdAt);

  return (
    <div className="page">
      <h2 className="page-title">Inbox</h2>
      <p className="page-sub">Quick captures waiting to be sorted. Pick a category to file them into your web.</p>
      <div className="rows">
        {items.map((t) => (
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
              <select value={t.areaId ?? ''} onChange={(e) => patchTask(t.id, { areaId: e.target.value || null })} aria-label="Area">
                <option value="">Area…</option>
                {areas.map((a) => (
                  <option key={a.id} value={a.id}>{a.name}</option>
                ))}
              </select>
              <button className="icon-btn danger" aria-label="Delete" onClick={() => confirm('Delete this item?') && deleteTask(t.id)}>
                <Icon name="trash" size={16} />
              </button>
            </div>
            <div className="cat-buttons">
              {CATEGORIES.map((c) => (
                <button key={c.id} className={`chip cat-${c.id}`} onClick={() => setCategory(t.id, c.id)}>
                  {c.short}
                </button>
              ))}
            </div>
          </div>
        ))}
        {!items.length && <div className="empty">Inbox clear. Nice.</div>}
      </div>
    </div>
  );
}
