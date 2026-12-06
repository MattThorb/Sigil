import { useEffect, useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from './db';
import { levelFromXp, totalXp } from './xp';
import { syncNow, useSyncStatus } from './sync';
import { applyUpdate, useUpdateReady } from './pwa';
import type { Meal, SavedMeal, Task } from './types';
import WebView from './components/WebView';
import ListView from './components/ListView';
import InboxView from './components/InboxView';
import StatsView from './components/StatsView';
import CaptureSheet from './components/CaptureSheet';
import TaskSheet from './components/TaskSheet';
import FoodView from './components/FoodView';
import ProgressView from './components/ProgressView';
import MoreView from './components/MoreView';
import MealSheet from './components/MealSheet';
import Toasts, { pushToast } from './components/Toasts';
import { Icon } from './components/Icon';
import { blankMeal } from './db';
import { useDietProfile, useFoodIndex, useSavedMeals } from './food/useFood';
import { todayStr } from './food/analysis';
import { slotForNow } from './food/presets';

export type View = 'today' | 'progress' | 'more' | 'web' | 'list' | 'inbox' | 'stats';
/** Task screens live under More for now (food comes first). */
const TASK_VIEWS: View[] = ['web', 'list', 'inbox', 'stats'];

export default function App() {
  const tasks = useLiveQuery(() => db.tasks.filter((t) => !t.deleted).toArray(), [], []);
  const areas = useLiveQuery(async () => (await db.areas.filter((a) => !a.deleted).toArray()).sort((a, b) => a.order - b.order), [], []);
  const events = useLiveQuery(() => db.events.toArray(), [], []);
  const name = useLiveQuery(async () => ((await db.settings.get('displayName'))?.value as string) ?? 'Matt', [], 'Matt');

  const [view, setView] = useState<View>('today');
  const [openId, setOpenId] = useState<string | null>(null);
  const [draft, setDraft] = useState<Task | null>(null);
  const [capturing, setCapturing] = useState(false);
  const sync = useSyncStatus();
  const updateReady = useUpdateReady();

  // Diet tracker. Food is the landing screen, so the food list loads straight away.
  const [foodDate, setFoodDate] = useState(todayStr());
  const [mealSheet, setMealSheet] = useState<{ meal: Meal; isNew: boolean; preset?: SavedMeal; startScan?: boolean } | null>(null);
  const profile = useDietProfile();
  const savedMeals = useSavedMeals();
  const food = useFoodIndex(profile, true);
  const taskView = TASK_VIEWS.includes(view);
  const newMeal = (startScan = false) =>
    setMealSheet({ meal: blankMeal({ date: foodDate, slot: foodDate === todayStr() ? slotForNow() : 'snack' }), isNew: true, startScan });
  const editSaved = (s: SavedMeal) =>
    setMealSheet({ meal: blankMeal({ id: s.id, slot: s.slot, date: foodDate, text: s.text, items: s.items }), isNew: false, preset: s });
  // Left open overnight: when the app comes back on a new day and was showing "today", move to the new today.
  const shownToday = useRef(todayStr());
  useEffect(() => {
    const onShow = () => {
      if (document.visibilityState !== 'visible') return;
      const now = todayStr();
      if (now === shownToday.current) return;
      setFoodDate((d) => (d === shownToday.current ? now : d));
      shownToday.current = now;
    };
    document.addEventListener('visibilitychange', onShow);
    window.addEventListener('focus', onShow);
    return () => {
      document.removeEventListener('visibilitychange', onShow);
      window.removeEventListener('focus', onShow);
    };
  }, []);

  const xp = useMemo(() => totalXp(events), [events]);
  const lvl = levelFromXp(xp);
  const inboxCount = tasks.filter((t) => !t.category && t.status !== 'done').length;
  const openCount = tasks.filter((t) => t.status !== 'done' && !t.keystone).length;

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
      <header className={`topbar ${taskView ? 'tasks' : ''}`}>
        {taskView ? (
          <>
            <button className="back-btn" aria-label="Back to More" onClick={() => setView('more')}><Icon name="left" size={20} /></button>
            <div className="level-chip" title={`${xp} XP total`}>
              <span className="lv">Lv {lvl.level}</span>
              <span className="xpbar"><span style={{ width: `${lvl.pct * 100}%` }} /></span>
              <span className="xpnum">{lvl.into}/{lvl.need}</span>
            </div>
            <button className={`inbox-btn ${view === 'inbox' ? 'active' : ''}`} aria-label={`Inbox${inboxCount ? `, ${inboxCount} items` : ''}`} onClick={() => setView('inbox')}>
              <Icon name="inbox" size={20} />
              {!!inboxCount && <i className="badge">{inboxCount}</i>}
            </button>
          </>
        ) : (
          <>
            <div className="brand">Sigil</div>
            <div className="topbar-space" />
          </>
        )}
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
        {view === 'web' && <WebView tasks={tasks} areas={areas} events={events} level={lvl} name={name} onOpen={openTask} paused={!!openId || !!draft || capturing || !!mealSheet} />}
        {view === 'list' && <ListView tasks={tasks} areas={areas} events={events} onOpen={openTask} />}
        {view === 'inbox' && <InboxView tasks={tasks} areas={areas} onOpen={openTask} />}
        {view === 'today' && (
          <FoodView
            date={foodDate}
            setDate={setFoodDate}
            index={food.index}
            indexError={food.error}
            profile={profile}
            savedMeals={savedMeals}
            onOpenMeal={(meal, isNew) => setMealSheet({ meal, isNew })}
            onEditSaved={editSaved}
          />
        )}
        {view === 'progress' && <ProgressView index={food.index} profile={profile} onPickDay={(d) => { setFoodDate(d); setView('today'); }} />}
        {view === 'more' && (
          <MoreView
            level={lvl}
            xp={xp}
            inboxCount={inboxCount}
            openCount={openCount}
            profile={profile}
            onGo={setView}
            onQuickTask={() => setCapturing(true)}
            onEditSaved={editSaved}
          />
        )}
        {view === 'stats' && <StatsView tasks={tasks} areas={areas} events={events} xp={xp} level={lvl} name={name} />}
      </main>

      <nav className="bottomnav">
        <NavBtn icon="food" label="Today" active={view === 'today'} onClick={() => setView('today')} />
        <NavBtn icon="stats" label="Progress" active={view === 'progress'} onClick={() => setView('progress')} />
        <button
          className="add-btn"
          aria-label={taskView ? 'Add task' : 'Log food'}
          onClick={() => (taskView ? setCapturing(true) : newMeal())}
        >
          <Icon name="plus" size={26} />
        </button>
        <NavBtn icon="barcode" label="Scan" active={false} onClick={() => newMeal(true)} />
        <NavBtn icon="more" label="More" active={view === 'more' || taskView} onClick={() => setView('more')} />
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
      {mealSheet && (
        <MealSheet
          key={mealSheet.meal.id}
          meal={mealSheet.meal}
          isNew={mealSheet.isNew}
          preset={mealSheet.preset}
          index={food.index}
          indexError={food.error}
          profile={profile}
          savedMeals={savedMeals}
          startScan={mealSheet.startScan}
          onClose={() => setMealSheet(null)}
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
