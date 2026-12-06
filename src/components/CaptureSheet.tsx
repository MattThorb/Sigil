import { useEffect, useRef, useState } from 'react';
import type { Area, Task } from '../types';
import { CATEGORIES } from '../types';
import { blankTask, createTask } from '../db';
import { parseCapture } from '../parse';
import { formatCost, formatMinutes } from '../xp';
import { friendlyDate } from '../food/analysis';
import { Icon } from './Icon';

interface Props { areas: Area[]; onClose: () => void; onDetails: (t: Task) => void }

export default function CaptureSheet({ areas, onClose, onDetails }: Props) {
  const [text, setText] = useState('');
  const [flash, setFlash] = useState('');
  const [help, setHelp] = useState(false);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const p = parseCapture(text, areas);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  // Grow the box to fit the text (up to about four lines, then it scrolls).
  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    // Measure with overflow hidden: a scrollbar appearing mid-measure narrows the box and adds a phantom line.
    el.style.overflowY = 'hidden';
    el.style.height = 'auto';
    const border = el.offsetHeight - el.clientHeight;
    const full = el.scrollHeight + border;
    el.style.height = `${Math.min(full, 150)}px`;
    el.style.overflowY = full > 150 ? 'auto' : 'hidden';
  }, [text]);

  const build = (): Task =>
    blankTask({
      title: p.title,
      cost: p.cost,
      estMinutes: p.estMinutes,
      tags: p.tags,
      areaId: p.areaId,
      category: p.category,
      importance: p.importance ?? 2,
      dueDate: p.dueDate,
    });

  const add = async () => {
    if (!p.title) return;
    const t = build();
    await createTask(t);
    setText('');
    setFlash(t.category ? `Added to ${CATEGORIES.find((c) => c.id === t.category)!.label}` : 'Added to Inbox');
    setTimeout(() => setFlash(''), 1400);
    inputRef.current?.focus();
  };

  const area = areas.find((a) => a.id === p.areaId);
  const chips = [
    p.category ? CATEGORIES.find((c) => c.id === p.category)!.label : 'Inbox',
    area?.name,
    ...p.tags.map((t) => '#' + t),
    formatMinutes(p.estMinutes),
    formatCost(p.cost),
    p.importance ? `Importance ${p.importance}` : null,
    p.dueDate ? `Due ${friendlyDate(p.dueDate)}` : null,
  ].filter(Boolean);

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet capture" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-handle" />
        <form
          onSubmit={(e) => {
            e.preventDefault();
            add();
          }}
        >
          {/* Grows with what you type, so a long capture stays readable. Enter still adds it. */}
          <textarea
            ref={inputRef}
            className="capture-input"
            rows={1}
            value={text}
            onChange={(e) => setText(e.target.value.replace(/\n/g, ' '))}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                add();
              }
            }}
            placeholder="What do you want to do or buy?"
            enterKeyHint="done"
            autoComplete="off"
          />
        </form>
        <div className="capture-chips">
          {text.trim() ? chips.map((c, i) => <span key={i} className="mini-chip">{c}</span>) : <span className="hint">Type anything. Skip the shortcuts and it lands in your Inbox.</span>}
        </div>
        {flash && <div className="flash">{flash}</div>}
        <div className="sheet-actions">
          <button className="btn ghost" onClick={() => setHelp((h) => !h)}>Shortcuts</button>
          <button className="btn ghost" disabled={!p.title} onClick={() => onDetails(build())}>Add details</button>
          <button className="btn primary" disabled={!p.title} onClick={add}>
            <Icon name="plus" size={16} /> Add
          </button>
        </div>
        {help && (
          <div className="help">
            <div><code>£12</code> cost</div>
            <div><code>30m</code> <code>1h30m</code> time</div>
            <div><code>#tag</code> tags</div>
            <div><code>@health</code> area</div>
            <div><code>!nd</code> <code>!wd</code> <code>!nb</code> <code>!wb</code> need do, want do, need buy, want buy</div>
            <div><code>*1</code>…<code>*4</code> importance</div>
            <div><code>^today</code> <code>^fri</code> <code>^2027-01-31</code> due date</div>
          </div>
        )}
      </div>
    </div>
  );
}
