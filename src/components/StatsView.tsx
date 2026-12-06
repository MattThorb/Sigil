import { useMemo, useState } from 'react';
import type { Area, DietProfile, SigilEvent, Task } from '../types';
import type { FoodIndex } from '../food/foods';
import { CATEGORIES, TIERS } from '../types';
import { saveArea, setSetting, uid } from '../db';
import { exportHistoryCsv, exportTasksCsv } from '../csv';
import { syncNow, useSyncStatus } from '../sync';
import { Icon } from './Icon';
import FoodStats from './FoodStats';

interface Props {
  foodIndex: FoodIndex | null;
  profile: DietProfile;
  tasks: Task[];
  areas: Area[];
  events: SigilEvent[];
  xp: number;
  level: { level: number; into: number; need: number; pct: number };
  name: string;
}

const WEEKS = 16;

function dayKey(ts: number) {
  const d = new Date(ts);
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
}

export default function StatsView({ tasks, areas, events, xp, level, name, foodIndex, profile }: Props) {
  const sync = useSyncStatus();
  const [newArea, setNewArea] = useState('');

  const stats = useMemo(() => {
    const completions = events.filter((e) => e.type === 'complete' || e.type === 'checkin');
    const perDay = new Map<string, number>();
    for (const e of completions) perDay.set(dayKey(e.at), (perDay.get(dayKey(e.at)) ?? 0) + 1);

    // Heatmap grid: columns = weeks (Mon-start), rows = Mon..Sun
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const dow = (today.getDay() + 6) % 7;
    const start = new Date(today);
    start.setDate(start.getDate() - dow - (WEEKS - 1) * 7);
    const cells: { key: string; count: number; future: boolean; date: Date }[] = [];
    for (let i = 0; i < WEEKS * 7; i++) {
      const d = new Date(start);
      d.setDate(start.getDate() + i);
      cells.push({ key: dayKey(d.getTime()), count: perDay.get(dayKey(d.getTime())) ?? 0, future: d > today, date: d });
    }

    const weekStart = new Date(today);
    weekStart.setDate(today.getDate() - dow);
    const thisWeek = completions.filter((e) => e.at >= weekStart.getTime()).length;
    const xpWeek = events.filter((e) => e.at >= weekStart.getTime()).reduce((s, e) => s + e.xp, 0);

    // Day streak: consecutive days (ending today or yesterday) with at least one completion
    let streak = 0;
    const d = new Date(today);
    if (!perDay.get(dayKey(d.getTime()))) d.setDate(d.getDate() - 1);
    while (perDay.get(dayKey(d.getTime()))) {
      streak += 1;
      d.setDate(d.getDate() - 1);
    }

    const done = tasks.filter((t) => t.status === 'done');
    const timed = done.filter((t) => t.estMinutes && t.timeSpentMs > 0);
    const est = timed.reduce((s, t) => s + (t.estMinutes ?? 0), 0);
    const spent = Math.round(timed.reduce((s, t) => s + t.timeSpentMs, 0) / 60000);

    const monthStart = new Date(today.getFullYear(), today.getMonth(), 1).getTime();
    const spend = (cat: string, since = 0) =>
      done.filter((t) => t.category === cat && (t.completedAt ?? 0) >= since).reduce((s, t) => s + (t.cost ?? 0), 0);

    const keystones = TIERS.map((tier) => {
      const all = tasks.filter((t) => t.keystone === tier.id);
      return { tier, done: all.filter((t) => t.status === 'done').length, total: all.length };
    });

    const byCat = CATEGORIES.map((c) => ({ ...c, open: tasks.filter((t) => t.category === c.id && t.status !== 'done').length, done: done.filter((t) => t.category === c.id).length }));

    return { cells, thisWeek, xpWeek, streak, est, spent, timedCount: timed.length, spend, monthStart, keystones, byCat, totalDone: done.length };
  }, [tasks, events]);

  const max = Math.max(1, ...stats.cells.map((c) => c.count));

  return (
    <div className="page stats">
      <div className="level-card">
        <div className="lvl-big">{level.level}</div>
        <div className="lvl-info">
          <div className="lvl-name">{name}</div>
          <div className="progress big"><span style={{ width: `${level.pct * 100}%` }} /></div>
          <div className="lvl-sub">{level.into} / {level.need} XP to level {level.level + 1} · {xp} XP total</div>
        </div>
      </div>

      <div className="metrics">
        <Metric label="This week" value={`${stats.thisWeek}`} sub="completions" />
        <Metric label="XP this week" value={`${stats.xpWeek}`} />
        <Metric label="Day streak" value={`${stats.streak}`} />
        <Metric label="All time" value={`${stats.totalDone}`} sub="tasks done" />
      </div>

      <h3 className="section">Last {WEEKS} weeks</h3>
      <div className="heatmap" style={{ gridTemplateColumns: `repeat(${WEEKS}, 1fr)` }}>
        {Array.from({ length: WEEKS }).map((_, w) => (
          <div key={w} className="hm-col">
            {stats.cells.slice(w * 7, w * 7 + 7).map((c) => (
              <span
                key={c.key}
                className={`hm-cell ${c.future ? 'future' : ''}`}
                style={{ opacity: c.future ? 0.15 : c.count ? 0.3 + 0.7 * (c.count / max) : 1 }}
                data-on={c.count > 0 ? '1' : '0'}
                title={`${c.date.toLocaleDateString('en-GB')}: ${c.count}`}
              />
            ))}
          </div>
        ))}
      </div>

      <h3 className="section">Categories</h3>
      <div className="cat-stats">
        {stats.byCat.map((c) => (
          <div key={c.id} className={`cat-stat cat-${c.id}`}>
            <span>{c.label}</span>
            <b>{c.open}</b> open · {c.done} done
          </div>
        ))}
      </div>

      <h3 className="section">Keystones</h3>
      <div className="ks-stats">
        {stats.keystones.map(({ tier, done, total }) => (
          <div key={tier.id} className="ks-stat" style={{ ['--tier' as string]: tier.color }}>
            <span className="ks-dot" />
            {tier.label} <small>{tier.xp} XP</small>
            <b>{done}/{total}</b>
          </div>
        ))}
      </div>

      <h3 className="section">Time and money</h3>
      <div className="metrics">
        <Metric label="Estimated vs actual" value={stats.timedCount ? `${stats.est}m / ${stats.spent}m` : '–'} sub={stats.timedCount ? `${stats.timedCount} timed tasks` : 'Use the timer on a task'} />
        <Metric label="Spent this month" value={`£${Math.round(stats.spend('need_buy', stats.monthStart) + stats.spend('want_buy', stats.monthStart))}`} />
        <Metric label="Need to buy (all time)" value={`£${Math.round(stats.spend('need_buy'))}`} />
        <Metric label="Want to buy (all time)" value={`£${Math.round(stats.spend('want_buy'))}`} />
      </div>

      <FoodStats index={foodIndex} profile={profile} />

      <h3 className="section">Areas</h3>
      <div className="areas-edit">
        {areas.map((a) => (
          <div key={a.id} className="area-row">
            <input defaultValue={a.name} onBlur={(e) => e.target.value.trim() && e.target.value.trim() !== a.name && saveArea({ ...a, name: e.target.value.trim() })} />
            <button className="icon-btn danger" aria-label={`Remove ${a.name}`} onClick={() => confirm(`Remove the ${a.name} area? Its tasks move to General.`) && saveArea({ ...a, deleted: true })}>
              <Icon name="trash" size={14} />
            </button>
          </div>
        ))}
        <form
          className="area-row"
          onSubmit={(e) => {
            e.preventDefault();
            if (!newArea.trim()) return;
            saveArea({ id: uid(), name: newArea.trim(), order: areas.length, updatedAt: Date.now(), deleted: false, dirty: 1 });
            setNewArea('');
          }}
        >
          <input value={newArea} onChange={(e) => setNewArea(e.target.value)} placeholder="New area" />
          <button className="icon-btn" aria-label="Add area"><Icon name="plus" size={16} /></button>
        </form>
      </div>

      <h3 className="section">Settings</h3>
      <div className="settings">
        <div className="field">
          <span className="field-label">Name in the centre</span>
          <input defaultValue={name} onBlur={(e) => e.target.value.trim() && setSetting('displayName', e.target.value.trim())} />
        </div>
        <div className="btn-row">
          <button className="btn ghost" onClick={exportTasksCsv}><Icon name="download" size={16} /> Tasks CSV</button>
          <button className="btn ghost" onClick={exportHistoryCsv}><Icon name="download" size={16} /> History CSV</button>
        </div>
        <div className="sync-info">
          <span>Sync: {sync.state}{sync.lastSync ? ` · last ${new Date(sync.lastSync).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}` : ''}</span>
          <button className="btn ghost small" onClick={() => syncNow()}>Sync now</button>
        </div>
        {sync.message && <div className="sync-msg">{sync.message}</div>}
      </div>
    </div>
  );
}

function Metric({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="metric">
      <div className="metric-label">{label}</div>
      <div className="metric-value">{value}</div>
      {sub && <div className="metric-sub">{sub}</div>}
    </div>
  );
}
