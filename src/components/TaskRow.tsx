import { useState } from 'react';
import type { Area, SigilEvent, Task } from '../types';
import { CATEGORIES, TIERS } from '../types';
import { completeTask, checkIn, uncompleteTask } from '../db';
import { computeXp, formatCost, formatMinutes, needsAttention, progressOf, recentCompletions, recurringStatus } from '../xp';
import { Icon, areaIconKey } from './Icon';

interface Props {
  task: Task;
  areas: Area[];
  events: SigilEvent[];
  onOpen: (id: string) => void;
  showCategory?: boolean;
}

export default function TaskRow({ task, areas, events, onOpen, showCategory }: Props) {
  const [glow, setGlow] = useState(false);
  const done = task.status === 'done';
  const area = areas.find((a) => a.id === task.areaId);
  const progress = progressOf(task, events);
  const rec = task.recurrence ? recurringStatus(task, events) : null;
  const attention = needsAttention(task);
  const tier = task.keystone ? TIERS.find((t) => t.id === task.keystone) : null;
  const now = Date.now();
  const preview = done
    ? null
    : computeXp(task, { now, recentCount: recentCompletions(events, now), streak: rec ? (rec.prevStreak ?? 0) + 1 : 0 }).total;

  const onCheck = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (done) {
      uncompleteTask(task.id);
      return;
    }
    setGlow(true);
    setTimeout(() => {
      if (task.recurrence) checkIn(task.id);
      else completeTask(task.id);
      setTimeout(() => setGlow(false), 600);
    }, 550);
  };

  const areaIcon = area ? areaIconKey(area.name) : null;
  const meta = [
    area?.name,
    showCategory && task.category ? CATEGORIES.find((c) => c.id === task.category)?.short : null,
    task.tags.map((t) => '#' + t).join(' '),
    formatMinutes(task.estMinutes),
    formatCost(task.cost),
    task.dueDate ? `due ${new Date(task.dueDate + 'T12:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}` : null,
    task.location?.name,
  ].filter(Boolean);

  return (
    <div
      className={`row ${done ? 'done' : ''} ${glow ? 'glow' : ''} ${tier ? 'ks' : ''} ${attention && !done ? 'attn' : ''}`}
      style={tier ? { ['--tier' as string]: tier.color } : undefined}
      onClick={() => onOpen(task.id)}
    >
      <button className={`check ${rec ? 'recur' : ''}`} onClick={onCheck} aria-label={done ? 'Mark not done' : 'Complete'}>
        {done ? <Icon name="check" size={15} /> : rec ? <span>{rec.count}/{rec.target}</span> : tier ? <span className="ks-gem" /> : null}
      </button>
      <div className="row-main">
        <div className="row-title">
          {task.title || <em>Untitled</em>}
          {tier && <span className="tier-pill">{tier.label}</span>}
          {attention && !done && <span className="attn-pill">{attention}</span>}
        </div>
        {!!meta.length && (
          <div className="row-meta">
            {areaIcon && <Icon name={areaIcon} size={15} />}
            {meta.join(' · ')}
          </div>
        )}
        {rec && <div className="row-meta">{rec.streak > 0 ? `Streak ${rec.streak} ${task.recurrence!.period}${rec.streak > 1 ? 's' : ''}` : `${task.recurrence!.target} per ${task.recurrence!.period}`}</div>}
        {progress !== null && !done && (
          <div className="progress"><span style={{ width: `${progress * 100}%` }} /></div>
        )}
      </div>
      {preview !== null && <span className="xp-pill">+{preview}</span>}
    </div>
  );
}
