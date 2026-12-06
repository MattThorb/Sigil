import { useState } from 'react';
import type { DietProfile, SavedMeal } from '../types';
import type { levelFromXp } from '../xp';
import { syncNow, useSyncStatus } from '../sync';
import DietSettings from './DietSettings';
import CustomFoodSheet from './CustomFoodSheet';
import { Icon } from './Icon';

export type TaskView = 'web' | 'list' | 'inbox' | 'stats';

interface Props {
  level: ReturnType<typeof levelFromXp>;
  xp: number;
  inboxCount: number;
  openCount: number;
  profile: DietProfile;
  onGo: (v: TaskView) => void;
  onQuickTask: () => void;
  onEditSaved: (s: SavedMeal) => void;
}

const OPEN_KEY = 'sigil.more.tasksOpen';

/** Everything that isn't food: tasks (tucked into an expandable card for now), diet settings, and sync. */
export default function MoreView({ level, xp, inboxCount, openCount, profile, onGo, onQuickTask, onEditSaved }: Props) {
  const [tasksOpen, setTasksOpen] = useState(() => localStorage.getItem(OPEN_KEY) === '1');
  const [settings, setSettings] = useState(false);
  const [addingFood, setAddingFood] = useState(false);
  const sync = useSyncStatus();
  const toggleTasks = () =>
    setTasksOpen((v) => {
      localStorage.setItem(OPEN_KEY, v ? '0' : '1');
      return !v;
    });

  const syncText: Record<string, string> = {
    idle: 'Synced',
    syncing: 'Syncing…',
    offline: 'Offline: changes are saved on this phone',
    signin: 'Sign in again to sync',
    error: 'Sync error',
    setup: 'Login not set up',
  };

  return (
    <div className="page more">
      <h2 className="more-title">More</h2>

      <section className={`card more-card tasks-card ${tasksOpen ? 'open' : ''}`}>
        <button className="more-head" onClick={toggleTasks} aria-expanded={tasksOpen}>
          <span className="more-icon gold"><Icon name="diamond" size={18} /></span>
          <span className="more-head-text">
            <span className="more-name">Tasks</span>
            <span className="more-sub">{openCount} open{inboxCount ? ` · ${inboxCount} in the inbox` : ''}</span>
          </span>
          <span className="more-lv">Lv {level.level}</span>
          <Icon name="down" size={18} />
        </button>
        {tasksOpen && (
          <div className="more-body">
            <div className="more-xp" title={`${xp} XP total`}>
              <span className="xpbar"><span style={{ width: `${level.pct * 100}%` }} /></span>
              <span className="xpnum">{level.into}/{level.need} XP to level {level.level + 1}</span>
            </div>
            <div className="more-grid">
              <button className="more-tile" onClick={() => onGo('web')}><Icon name="web" size={22} /><span>Skill web</span></button>
              <button className="more-tile" onClick={() => onGo('list')}><Icon name="list" size={22} /><span>List</span></button>
              <button className="more-tile" onClick={() => onGo('inbox')}>
                <Icon name="inbox" size={22} /><span>Inbox</span>
                {!!inboxCount && <i className="badge">{inboxCount}</i>}
              </button>
              <button className="more-tile" onClick={() => onGo('stats')}><Icon name="stats" size={22} /><span>Task stats</span></button>
            </div>
            <button className="btn primary more-quick" onClick={onQuickTask}><Icon name="plus" size={16} /> Quick task</button>
          </div>
        )}
      </section>

      <section className="card more-card">
        <div className="more-label">Food</div>
        <button className="more-row" onClick={() => setSettings(true)}>
          <span className="more-icon"><Icon name="gear" size={18} /></span>
          <span className="more-head-text"><span className="more-name">Diet settings</span><span className="more-sub">Targets, preferences, usual meals</span></span>
          <Icon name="right" size={16} />
        </button>
        <button className="more-row" onClick={() => setAddingFood(true)}>
          <span className="more-icon"><Icon name="edit" size={18} /></span>
          <span className="more-head-text"><span className="more-name">Add a food from a label</span><span className="more-sub">For things the search and scanner don't know</span></span>
          <Icon name="right" size={16} />
        </button>
      </section>

      <section className="card more-card">
        <div className="more-label">App</div>
        <button className="more-row" onClick={() => (sync.state === 'signin' ? location.reload() : syncNow())}>
          <span className={`more-icon sync s-${sync.state}`}><Icon name="undo" size={18} /></span>
          <span className="more-head-text"><span className="more-name">{syncText[sync.state]}</span><span className="more-sub">{sync.message || 'Tap to sync now'}</span></span>
        </button>
      </section>

      <p className="hint credit">Food data: McCance and Widdowson's CoFID 2021, Open Government Licence. Barcode and product data: Open Food Facts, Open Database Licence.</p>

      {settings && <DietSettings profile={profile} onEditSaved={onEditSaved} onClose={() => setSettings(false)} />}
      {addingFood && <CustomFoodSheet initialName="" onSaved={() => setAddingFood(false)} onClose={() => setAddingFood(false)} />}
    </div>
  );
}
