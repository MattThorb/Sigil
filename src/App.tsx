import { useEffect, useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from './db';
import { levelFromXp, totalXp } from './xp';
import { syncNow, useSyncStatus } from './sync';
import { applyUpdate, useUpdateReady } from './pwa';
import type { Task } from './types';
import WebView from './components/WebView';
import ListView from './components/ListView';
import InboxView from './components/InboxView';
import StatsView from './components/StatsView';
import CaptureSheet from './components/CaptureSheet';
import TaskSheet from './components/TaskSheet';
import Toasts, { pushToast } from './components/Toasts';
import { Icon } from './components/Icon';

export type View = 'web' | 'list' | 'inbox' | 'stats';

export default function App() {
  const tasks = useLiveQuery(() => db.tasks.filter((t) => !t.deleted).toArray(), [], []);
  const areas = useLiveQuery(async () => (await db.areas.filter((a) => !a.deleted).toArray()).sort((a, b) => a.order - b.order), [], []);
  const events = useLiveQuery(() => db.events.toArray(), [], []);
  const name = useLiveQuery(async () => ((await db.settings.get('displayName'))?.value as string) ?? 'Matt', [], 'Matt');

  const [view, setView] = useState<View>('web');
  const [openId, setOpenId] = useState<string | null>(null);
  const [draft, setDraft] = useState<Task | null>(null);
  const [capturing, setCapturing] = useState(false);
  const sync = useSyncStatus();
  const updateReady = useUpdateReady();

  const xp = useMemo(() => totalXp(events), [events]);
  const lvl = levelFromXp(xp);
  const inboxCount = tasks.filter((t) => !t.category && t.status !== 'done').length;

  // Level-up celebration (skip the first render / initial data load).
  const prevLevel = useRef<number | null>(null);
  useEffect(() => {
    if (!events.length) return;
    if (prevLevel.current !== null && lvl.level > prevLevel.current) {
      pushToast({ kind: 'level', text: `Level ${lvl.level}` });
    }
    prevLevel.current = lvl.level;
  }, [lvl.level, events.length]);

  const openTask = (id: string) => setOpenId(id);
  const openTaskObj = openId ? tasks.find((t) => t.id === openId) ?? null : null;

  const syncLabel: Record<string, string> = {
    idle: 'Synced',
    syncing: 'Syncing',
    offline: 'Offline (saved on this device)',
    signin: 'Sign in again',
    error: 'Sync error',
    setup: 'Login not set up',
  };

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">Sigil</div>
        <div className="level-chip" title={`${xp} XP total`}>
          <span className="lv">Lv {lvl.level}</span>
          <span className="xpbar"><span style={{ width: `${lvl.pct * 100}%` }} /></span>
          <span className="xpnum">{lvl.into}/{lvl.need}</span>
        </div>
        <button
          className={`sync-dot s-${sync.state}`}
          aria-label={syncLabel[sync.state]}
          title={sync.message || syncLabel[sync.state]}
          onClick={() => (sync.state === 'signin' ? location.reload() : syncNow())}
        />
      </header>

      {(sync.state === 'signin' || sync.state === 'setup') && (
        <div className="banner" onClick={() => sync.state === 'signin' && location.reload()}>
          {sync.message} Your changes are safe on this device.
        </div>
      )}

      {updateReady && (
        <div className="update-bar" role="status">
          <span>A new version of Sigil is ready.</span>
          <button className="update-btn" onClick={applyUpdate}>Update</button>
        </div>
      )}

      <main className="main">
        {view === 'web' && <WebView tasks={tasks} areas={areas} events={events} level={lvl} name={name} onOpen={openTask} paused={!!openId || !!draft || capturing} />}
        {view === 'list' && <ListView tasks={tasks} areas={areas} events={events} onOpen={openTask} />}
        {view === 'inbox' && <InboxView tasks={tasks} areas={areas} onOpen={openTask} />}
        {view === 'stats' && <StatsView tasks={tasks} areas={areas} events={events} xp={xp} level={lvl} name={name} />}
      </main>

      <nav className="bottomnav">
        <NavBtn icon="web" label="Web" active={view === 'web'} onClick={() => setView('web')} />
        <NavBtn icon="list" label="List" active={view === 'list'} onClick={() => setView('list')} />
        <button className="add-btn" aria-label="Add task" onClick={() => setCapturing(true)}>
          <Icon name="plus" size={26} />
        </button>
        <NavBtn icon="inbox" label="Inbox" badge={inboxCount} active={view === 'inbox'} onClick={() => setView('inbox')} />
        <NavBtn icon="stats" label="Stats" active={view === 'stats'} onClick={() => setView('stats')} />
      </nav>

      {capturing && (
        <CaptureSheet
          areas={areas}
          onClose={() => setCapturing(false)}
          onDetails={(t) => {
            setCapturing(false);
            setDraft(t);
          }}
        />
      )}
      {(openTaskObj || draft) && (
        <TaskSheet
          key={openTaskObj?.id ?? draft!.id}
          task={(openTaskObj ?? draft)!}
          isNew={!openTaskObj}
          areas={areas}
          events={events}
          onClose={() => {
            setOpenId(null);
            setDraft(null);
          }}
        />
      )}
      <Toasts />
    </div>
  );
}

function NavBtn(props: { icon: string; label: string; active: boolean; badge?: number; onClick: () => void }) {
  return (
    <button className={`nav-btn ${props.active ? 'active' : ''}`} onClick={props.onClick}>
      <Icon name={props.icon} size={20} />
      <span>{props.label}</span>
      {!!props.badge && <i className="badge">{props.badge}</i>}
    </button>
  );
}
