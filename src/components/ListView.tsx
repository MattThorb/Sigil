import { useMemo, useState } from 'react';
import type { Area, Category, SigilEvent, Task } from '../types';import { CATEGORIES } from '../types';
import { needsAttention } from '../xp';
import TaskRow from './TaskRow';
import { Icon } from './Icon';
import ScrollRow from './ScrollRow';

interface Props { tasks: Task[]; areas: Area[]; events: SigilEvent[]; onOpen: (id: string) => void }
type Filter = 'all' | Category | 'keystones';

export default function ListView({ tasks, areas, events, onOpen }: Props) {
  const [filter, setFilter] = useState<Filter>('all');
  const [areaId, setAreaId] = useState('');
  const [q, setQ] = useState('');
  const [showDone, setShowDone] = useState(false);

  const areaName = useMemo(() => new Map(areas.map((a) => [a.id, a.name.toLowerCase()])), [areas]);

  const list = useMemo(() => {
    const query = q.trim().toLowerCase();
    return tasks
      .filter((t) => t.category) // Inbox items live in the Inbox tab
      .filter((t) => (showDone ? true : t.status !== 'done'))
      .filter((t) => (filter === 'all' ? true : filter === 'keystones' ? !!t.keystone : t.category === filter))
      .filter((t) => (areaId ? t.areaId === areaId : true))
      .filter((t) => {
        if (!query) return true;
        const hay = [t.title, t.notes, t.tags.map((x) => '#' + x).join(' '), t.areaId ? areaName.get(t.areaId) : '', t.location?.name ?? '']
          .join(' ')
          .toLowerCase();
        return query.split(/\s+/).every((w) => hay.includes(w));
      })
      .sort((a, b) => {
        if (a.status !== b.status) return a.status === 'done' ? 1 : -1;
        if (filter !== 'keystones' && !!a.keystone !== !!b.keystone) return a.keystone ? 1 : -1;
        if (a.status === 'done') return (b.completedAt ?? 0) - (a.completedAt ?? 0);
        const aa = needsAttention(a) ? 0 : 1;
        const ba = needsAttention(b) ? 0 : 1;
        if (aa !== ba) return aa - ba;
        if (a.dueDate !== b.dueDate) return (a.dueDate ?? '9999') < (b.dueDate ?? '9999') ? -1 : 1;
        return b.importance - a.importance || a.createdAt - b.createdAt;
      });
  }, [tasks, filter, areaId, q, showDone, areaName]);

  // Split the sorted list into sections. The sort already orders them this way.
  const sections = useMemo(() => {
    const groupOf = (t: Task) =>
      t.status === 'done' ? 'Done' : t.keystone ? 'Keystones' : needsAttention(t) ? 'Needs a look' : 'To do';
    const out: { title: string; items: Task[] }[] = [];
    for (const t of list) {
      const g = groupOf(t);
      const last = out[out.length - 1];
      if (last && last.title === g) last.items.push(t);
      else out.push({ title: g, items: [t] });
    }
    return out;
  }, [list]);

  const totalCost = list.filter((t) => t.status !== 'done' && t.cost).reduce((s, t) => s + (t.cost ?? 0), 0);

  return (
    <div className="page">
      <div className="search">
        <Icon name="search" size={16} />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search titles, #tags, areas, places" />
        {q && (
          <button className="icon-btn" onClick={() => setQ('')} aria-label="Clear search">
            <Icon name="x" size={14} />
          </button>
        )}
      </div>
      <ScrollRow className="chips">
        {([['all', 'All'], ...CATEGORIES.map((c) => [c.id, c.short]), ['keystones', 'Keystones']] as [Filter, string][]).map(([id, label]) => (
          <button key={id} className={`chip ${filter === id ? 'on' : ''}`} onClick={() => setFilter(id)}>
            {label}
          </button>
        ))}
      </ScrollRow>
      <div className="list-tools">
        <select value={areaId} onChange={(e) => setAreaId(e.target.value)}>
          <option value="">All areas</option>
          {areas.map((a) => (
            <option key={a.id} value={a.id}>{a.name}</option>
          ))}
        </select>
        <label className="toggle">
          <input type="checkbox" checked={showDone} onChange={(e) => setShowDone(e.target.checked)} /> Show done
        </label>
      </div>
      {totalCost > 0 && (filter === 'need_buy' || filter === 'want_buy') && (
        <div className="attention-note subtle">Total outstanding: £{totalCost.toFixed(2).replace(/\.00$/, '')}</div>
      )}
      {sections.map((s) => (
        <section key={s.title} className={`list-section ${s.title === 'Needs a look' ? 'attn' : ''}`}>
          {sections.length > 1 && (
            <h2 className="list-head">
              <span>{s.title}</span>
              <em>{s.items.length}</em>
            </h2>
          )}
          <div className="rows">
            {s.items.map((t) => (
              <TaskRow key={t.id} task={t} areas={areas} events={events} onOpen={onOpen} showCategory={filter === 'all' || filter === 'keystones'} />
            ))}
          </div>
        </section>
      ))}
      {!list.length && <div className="empty">{q ? 'No matches.' : 'Nothing here. Tap + to add a task.'}</div>}
    </div>
  );
}
