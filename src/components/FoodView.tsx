import { useMemo, useRef, useState, type ReactNode } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import type { DietProfile, Meal, MealItem, MealSlot, SavedMeal } from '../types';
import { blankMeal, db, deleteMeal, saveMeal, uid } from '../db';
import type { FoodIndex } from '../food/foods';
import {
  addDays, adviceForDay, itemNutrients, summarizeDay, summarizeWeek, sumItems, todayStr, weekStart,
  type Advice, type DaySummary,
} from '../food/analysis';
import { dailyTargets, WEEKLY_UNITS } from '../food/nutrients';
import { dayWheel, hitCount, spokesFor } from '../food/wheel';
import { SLOTS } from '../food/presets';
import DietSettings from './DietSettings';
import { Icon } from './Icon';
import NutrientWheel, { GuideButton, WheelCaption } from './NutrientWheel';
import NutrientGuide from './NutrientGuide';
import { NutrientTable } from './NutrientBits';
import { describeAmount } from '../food/units';

interface Props {
  date: string;
  setDate: (d: string) => void;
  index: FoodIndex | null;
  indexError: string;
  profile: DietProfile;
  savedMeals: SavedMeal[];
  onOpenMeal: (meal: Meal, isNew: boolean) => void;
  /** Open a usual meal (preset) in the meal sheet to change it */
  onEditSaved: (s: SavedMeal) => void;
}

const isWaterOnly = (m: Meal) => m.slot === 'drinks' && m.items.length > 0 && m.items.every((i) => i.foodId === 'water');

/** Today: the food day, laid out for a phone. Calories left, macros, the nutrient wheel, water, then each meal. */
export default function FoodView({ date, setDate, index, indexError, profile, savedMeals, onOpenMeal, onEditSaved }: Props) {
  const [settings, setSettings] = useState(false);
  const [sel, setSel] = useState<string | null>(null);
  const [guide, setGuide] = useState(false);
  const start = weekStart(date);
  const end = addDays(start, 6);
  const meals = useLiveQuery(
    () => db.meals.where('date').between(start, end, true, true).filter((m) => !m.deleted).toArray(),
    [start, end],
    [] as Meal[],
  );

  const targets = useMemo(() => dailyTargets(profile), [profile]);
  const day = useMemo(() => summarizeDay(date, meals, index), [date, meals, index]);
  const daySpokes = useMemo(() => spokesFor(dayWheel(day), targets), [day, targets]);
  const today = todayStr();
  const week = useMemo(() => summarizeWeek(date, meals, index), [date, meals, index]);
  const hour = date === todayStr() ? new Date().getHours() + new Date().getMinutes() / 60 : date < todayStr() ? 24 : 7;
  const advice = useMemo(() => adviceForDay(day, week, profile, index, hour), [day, week, profile, index, hour]);
  const todays = meals.filter((m) => m.date === date).sort((a, b) => a.createdAt - b.createdAt);
  const waterMeal = todays.find(isWaterOnly);
  const hits = hitCount(daySpokes);

  const addWater = async (ml: number, text: string) => {
    const item: MealItem = { id: uid(), text, foodId: 'water', name: 'Water', grams: ml };
    if (waterMeal) {
      const items = [...waterMeal.items, item];
      await saveMeal({ ...waterMeal, items, text: items.map((i) => i.text).join(', ') });
    } else {
      await saveMeal(blankMeal({ date, slot: 'drinks', text, items: [item] }));
    }
  };
  const undoWater = async () => {
    if (!waterMeal) return;
    const items = waterMeal.items.slice(0, -1);
    if (!items.length) await deleteMeal(waterMeal.id);
    else await saveMeal({ ...waterMeal, items, text: items.map((i) => i.text).join(', ') });
  };

  // Daily vitamin tick: a 'supplement' meal record for the day (soft-deleted when unticked).
  const suppMeal = todays.find((m) => m.slot === 'supplement');
  const suppFood = profile.supplementId ? index?.byId.get(profile.supplementId) : undefined;
  const toggleSupp = async () => {
    if (suppMeal) return deleteMeal(suppMeal.id);
    const item: MealItem = { id: uid(), text: '1 tablet', foodId: profile.supplementId, name: suppFood?.name ?? 'Daily vitamin', grams: 1 };
    await saveMeal(blankMeal({ date, slot: 'supplement', text: '1 tablet', items: [item] }));
  };

  // One tap logs a usual meal as it was saved (fresh item ids, so it's its own meal).
  const logSaved = (s: SavedMeal, slot: MealSlot) =>
    saveMeal(blankMeal({ date, slot, text: s.text || s.name, name: s.name, items: s.items.map((it) => ({ ...it, id: uid() })) }));

  const newMeal = (slot: MealSlot) => onOpenMeal(blankMeal({ date, slot }), true);

  const kcal = day.totals.kcal ?? 0;
  const left = targets.kcal - kcal;
  const water = day.fluidTargetMl ? day.fluidsMl / day.fluidTargetMl : 0;

  return (
    <div className="page food today">
      <div className="today-head">
        <div className="th-date">
          <span className="th-day">{date === today ? 'Today' : date === addDays(today, -1) ? 'Yesterday' : longDay(date, 'weekday')}</span>
          <span className="th-sub">{longDay(date, 'full')}</span>
        </div>
        <button className="round-btn" aria-label="Nutrient guide" onClick={() => setGuide(true)}><Icon name="info" size={20} /></button>
        <button className="round-btn" aria-label="Diet settings" onClick={() => setSettings(true)}><Icon name="gear" size={20} /></button>
      </div>

      <DayStrip date={date} today={today} days={week.days} kcalTarget={targets.kcal} onPick={setDate} />

      {date !== today && (
        <div className="past-day-bar" role="status">
          <Icon name="clock" size={16} />
          <span>Food you add now goes on <b>{date === addDays(today, -1) ? 'yesterday' : longDay(date, 'full')}</b></span>
          <button className="pill-btn" onClick={() => setDate(today)}>Back to today</button>
        </div>
      )}

      <section className="hero-card">
        <div className="hero-text">
          <span className="hero-label">{left >= 0 ? 'Calories left' : 'Over target'}</span>
          <span className="hero-num">{Math.abs(Math.round(left)).toLocaleString('en-GB')}<small> kcal</small></span>
          <span className="hero-sub">
            {Math.round(kcal).toLocaleString('en-GB')} eaten · {targets.kcal.toLocaleString('en-GB')} target
          </span>
          {day.alcoholUnits > 0 && <span className="hero-pill"><Icon name="glass" size={13} /> {day.alcoholUnits.toFixed(1)} units</span>}
        </div>
        <Ring pct={targets.kcal ? kcal / targets.kcal : 0} size={112} stroke={11} cls={left < 0 ? 'over' : 'kcal'}>
          <Icon name="food" size={26} />
        </Ring>
      </section>

      <div className="macro-tiles">
        {([
          ['prot', 'Protein'],
          ['carb', 'Carbs'],
          ['fat', 'Fat'],
        ] as const).map(([k, label]) => {
          const v = day.totals[k] ?? 0;
          const t = targets[k] ?? 0;
          return (
            <div key={k} className={`macro-tile m-${k}`}>
              <span className="mt-label">{label}</span>
              <Ring pct={t ? v / t : 0} size={70} stroke={7} cls={`m-${k}`}>
                <span className="mt-num">{Math.round(v)}<small>g</small></span>
              </Ring>
              <span className="mt-of">of {t} g</span>
            </div>
          );
        })}
      </div>
      <div className="limit-row">
        {(['sugar', 'salt'] as const).map((k) => {
          const v = day.totals[k] ?? 0;
          const t = targets[k] ?? 0;
          const pct = t ? v / t : 0;
          return (
            <div key={k} className={`limit ${pct > 1 ? 'over' : pct > 0.85 ? 'near' : ''}`}>
              <span className="lm-label">{k === 'sugar' ? 'Sugars' : 'Salt'} <small>limit</small></span>
              <span className="lm-num">{k === 'salt' ? v.toFixed(1) : Math.round(v)}<small> / {t} g</small></span>
              <span className="lm-bar"><span style={{ width: `${Math.min(1, pct) * 100}%` }} /></span>
            </div>
          );
        })}
      </div>

      <section className="card nutrients-card">
        <div className="card-head">
          <span className="card-title">Nutrients</span>
          <span className="card-meta"><b>{hits}</b> of {daySpokes.length} hit</span>
          <GuideButton onClick={() => setGuide(true)} />
        </div>
        <NutrientWheel spokes={daySpokes} kcal={hits} kcalTarget={daySpokes.length} selected={sel} onSelect={setSel} centreSub={`of ${daySpokes.length} targets`} />
        <WheelCaption spokes={daySpokes} selected={sel} onInfo={() => setGuide(true)} />
      </section>

      <section className="card water-tile">
        <div className="wt-top">
          <Icon name="drop" size={20} />
          <span className="wt-num">{(day.fluidsMl / 1000).toFixed(1)}<small> / {(day.fluidTargetMl / 1000).toFixed(1)} L</small></span>
          {waterMeal && <button className="icon-btn" aria-label="Undo last water" onClick={undoWater}><Icon name="undo" size={16} /></button>}
        </div>
        <span className={`wt-bar ${water >= 1 ? 'hit' : ''}`}><span style={{ width: `${Math.min(1, water) * 100}%` }} /></span>
        <div className="wt-btns">
          <button className="pill-btn" onClick={() => addWater(profile.bottleMl, `1 ${profile.bottleName.toLowerCase()}`)}><Icon name="plus" size={14} /> {profile.bottleName}</button>
          <button className="pill-btn" onClick={() => addWater(250, 'glass of water')}><Icon name="plus" size={14} /> Glass</button>
        </div>
      </section>
      {profile.supplementId && (
        <button className={`supp-row card ${suppMeal ? 'on' : ''}`} onClick={toggleSupp} aria-pressed={!!suppMeal}>
          <span className="supp-box">{suppMeal && <Icon name="check" size={14} />}</span>
          <span className="supp-name">{suppFood?.name ?? 'Daily vitamin'}</span>
          <small>{suppMeal ? 'Taken' : 'Tap when taken'}</small>
        </button>
      )}

      {indexError && <div className="attention-note">Food list unavailable ({indexError}). Totals will appear once it loads.</div>}

      {SLOTS.map((s) => {
        const list = todays.filter((m) => m.slot === s.id);
        const usual = savedMeals.filter((u) => u.slot === s.id);
        const slotKcal = list.reduce((sum, m) => sum + (sumItems(m.items, index).kcal ?? 0), 0);
        return (
          <section key={s.id} className="card slot-card">
            <div className="slot-head">
              <span className="slot-name">{s.label}</span>
              {slotKcal > 0 && <span className="slot-kcal">{Math.round(slotKcal).toLocaleString('en-GB')} kcal</span>}
              <button className="slot-add" aria-label={`Add ${s.label.toLowerCase()}`} onClick={() => newMeal(s.id)}><Icon name="plus" size={18} /></button>
            </div>
            {list.length === 0 ? (
              <button className="slot-empty" onClick={() => newMeal(s.id)}>Nothing yet · tap to add</button>
            ) : (
              <div className="slot-meals">
                {list.map((m) => (isWaterOnly(m) ? <WaterRow key={m.id} meal={m} profile={profile} onOpen={() => onOpenMeal(m, false)} /> : <MealCard key={m.id} meal={m} index={index} title={mealTitle(m, savedMeals)} onOpen={() => onOpenMeal(m, false)} />))}
              </div>
            )}
            {usual.length > 0 && (
              <div className="usual-row">
                {usual.map((u) => (
                  <button key={u.id} className="chip usual-chip" onClick={() => logSaved(u, s.id)} title={u.text}>
                    <Icon name="plus" size={12} /> {u.name}
                  </button>
                ))}
              </div>
            )}
          </section>
        );
      })}

      {/* Your meals come first; tips and notes follow, so they don't push the log down the screen. */}
      <Tips advice={advice} />
      <ClaudeNote />

      <NutrientTable totals={day.totals} targets={targets} title="All nutrients" />
      <p className="hint today-foot">This week: {week.glutenMeals} of ~{profile.prefs.glutenPerWeek} gluten meals · {Math.round(week.units * 10) / 10} of {WEEKLY_UNITS} units</p>

      {guide && (
        <NutrientGuide
          subtitle={longDay(date, 'full')}
          spokes={daySpokes}
          totals={day.totals}
          targets={targets}
          alcoholLine={`${Math.round(day.alcoholUnits * 10) / 10} units · ${Math.round(week.units * 10) / 10} of ${WEEKLY_UNITS} this week`}
          focus={sel}
          onClose={() => setGuide(false)}
        />
      )}
      {settings && <DietSettings profile={profile} onEditSaved={onEditSaved} onClose={() => setSettings(false)} />}
    </div>
  );
}

/** "Sunday" or "Sunday 6 December". */
function longDay(d: string, style: 'weekday' | 'full'): string {
  const dt = new Date(`${d}T12:00:00`);
  return style === 'weekday'
    ? dt.toLocaleDateString('en-GB', { weekday: 'long' })
    : dt.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
}

/** A progress ring with something in the middle. */
export function Ring({ pct, size, stroke, cls, children }: { pct: number; size: number; stroke: number; cls: string; children?: ReactNode }) {
  const r = (size - stroke) / 2;
  const len = 2 * Math.PI * r;
  const p = Math.max(0, Math.min(1, pct));
  return (
    <span className={`ring ${cls} ${pct >= 1 ? 'full' : ''}`} style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
        <circle className="ring-bg" cx={size / 2} cy={size / 2} r={r} strokeWidth={stroke} />
        <circle
          className="ring-fg"
          cx={size / 2}
          cy={size / 2}
          r={r}
          strokeWidth={stroke}
          strokeDasharray={`${(len * p).toFixed(2)} ${len.toFixed(2)}`}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </svg>
      <span className="ring-in">{children}</span>
    </span>
  );
}

const LETTERS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

/** Mon–Sun of the shown week: tap a day; swipe or use the arrows for other weeks. A dot marks days with food logged (brighter the closer to your calories). */
function DayStrip({ date, today, days, kcalTarget, onPick }: { date: string; today: string; days: DaySummary[]; kcalTarget: number; onPick: (d: string) => void }) {
  const touch = useRef<{ x: number; y: number } | null>(null);
  const start = weekStart(date);
  const canNext = addDays(start, 7) <= today;
  const go = (weeks: number) => {
    if (weeks > 0 && !canNext) return;
    const d = addDays(date, 7 * weeks);
    onPick(d > today ? today : d);
  };
  return (
    <div
      className="day-strip"
      onTouchStart={(e) => (touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY })}
      onTouchEnd={(e) => {
        const t = touch.current;
        touch.current = null;
        if (!t) return;
        const dx = e.changedTouches[0].clientX - t.x;
        const dy = e.changedTouches[0].clientY - t.y;
        if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) go(dx < 0 ? 1 : -1);
      }}
    >
      <button className="ds-arrow" aria-label="Previous week" onClick={() => go(-1)}><Icon name="left" size={16} /></button>
      {days.map((d, i) => {
        const future = d.date > today;
        const pct = kcalTarget ? (d.totals.kcal ?? 0) / kcalTarget : 0;
        return (
          <button
            key={d.date}
            className={`ds-day ${d.date === date ? 'on' : ''} ${d.date === today ? 'today' : ''}`}
            disabled={future}
            onClick={() => onPick(d.date)}
            aria-label={new Date(`${d.date}T12:00:00`).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}
            aria-current={d.date === date ? 'date' : undefined}
          >
            <span className="ds-letter">{LETTERS[i]}</span>
            <span className="ds-num">{Number(d.date.slice(8))}</span>
            <span className={`ds-dot ${d.mealCount ? 'on' : ''}`} style={d.mealCount ? { opacity: 0.35 + 0.65 * Math.min(1, pct) } : undefined} />
          </button>
        );
      })}
      <button className="ds-arrow" aria-label="Next week" onClick={() => go(1)} disabled={!canNext}><Icon name="right" size={16} /></button>
    </div>
  );
}

/** Today's tips: the two most useful first (they're already in order of importance), the rest behind "Show all". */
function Tips({ advice }: { advice: Advice[] }) {
  const [all, setAll] = useState(false);
  if (advice.length === 0) return null;
  const shown = all ? advice : advice.slice(0, 2);
  const more = advice.length - 2;
  return (
    <div className="advice tips-card">
      <div className="tips-head">Tips for today</div>
      {shown.map((a) => (
        <div key={a.id} className={`advice-item a-${a.kind}`}>{a.text}</div>
      ))}
      {more > 0 && (
        <button className="tips-more" onClick={() => setAll((v) => !v)} aria-expanded={all}>
          {all ? 'Show fewer' : `Show ${more} more tip${more === 1 ? '' : 's'}`}
        </button>
      )}
    </div>
  );
}

/** The weekly note from the last /food-review run (setting 'claudeNote'), shown for 8 days. */
export function ClaudeNote() {
  const note = useLiveQuery(async () => {
    const s = await db.settings.get('claudeNote');
    return s && !s.deleted ? (s.value as { at: number; text: string }) : null;
  }, []);
  if (!note?.text || Date.now() - note.at > 8 * 86400000) return null;
  const when = new Date(note.at).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
  return (
    <div className="claude-note">
      <div className="cn-head"><Icon name="sparkle" size={14} /> Claude's notes <span>· {when}</span></div>
      {note.text.split(/\n+/).map((line, i) => <p key={i}>{line.replace(/^[-•]\s*/, '')}</p>)}
    </div>
  );
}

/** Capitalise the first letter: "chicken breast" → "Chicken breast". */
const cap = (t: string) => t.replace(/^\s*\p{Ll}/u, (c) => c.toUpperCase());

/**
 * The name a meal shows by: the usual meal it was logged from, or what was typed, with each food capitalised
 * ("choco pops, soya milk" → "Choco pops, Soya milk").
 */
function mealTitle(m: Meal, saved: SavedMeal[]): string {
  if (m.name) return m.name;
  const usual = saved.find((s) => s.slot === m.slot && s.text && s.text.trim() === m.text.trim());
  if (usual) return usual.name;
  const text = m.text.trim() || m.items.map((i) => i.name).join(', ');
  return text.split(/(,\s*|\s+(?:and|with|\+|&)\s+)/).map((part, i) => (i % 2 ? part : cap(part))).join('');
}

/** A logged meal: just its name and calories; tap to see what's in it, with Edit to change it. */
function MealCard({ meal, index, title, onOpen }: { meal: Meal; index: FoodIndex | null; title: string; onOpen: () => void }) {
  const [open, setOpen] = useState(false);
  const total = sumItems(meal.items, index);
  const unmatched = meal.items.filter((i) => !i.foodId && !i.per100).length;
  return (
    <div className={`row meal-card ${unmatched ? 'attn' : ''} ${open ? 'open' : ''}`}>
      <button className="mc-head" onClick={() => setOpen((v) => !v)} aria-expanded={open}>
        <span className="mc-title">
          <span className="mc-name">{title}</span>
          {meal.workLunch && <span className="attn-pill">Work lunch</span>}
          {unmatched > 0 && <span className="attn-pill">{unmatched} not recognised</span>}
          {meal.review && <span className="review-pill" title="Checked by Claude" aria-label="Checked by Claude"><Icon name="sparkle" size={11} /></span>}
        </span>
        <span className="xp-pill kcal-pill">{Math.round(total.kcal ?? 0)}</span>
        <Icon name="down" size={16} />
      </button>
      {open && (
        <div className="mc-body">
          <div className="meal-items">
            {meal.items.map((it) => {
              const food = index?.byId.get(it.foodId ?? '');
              const n = itemNutrients(it, index);
              const matched = it.foodId || it.per100;
              const amount = food ? describeAmount(food, it.grams) : '';
              return (
                <div key={it.id} className={`mi-row ${matched ? '' : 'unmatched'}`}>
                  <span className="mi-name">{cap(it.name)}</span>
                  <span className="mi-amt">{amount ? `${amount} · ` : ''}{it.grams}{food?.liquid ? 'ml' : 'g'}</span>
                  <span className="mi-kcal">{matched ? Math.round(n.kcal ?? 0) : 'not recognised'}</span>
                </div>
              );
            })}
          </div>
          {meal.note && <p className="mc-note">{meal.note}</p>}
          {meal.review?.note && <p className="mc-review"><Icon name="sparkle" size={12} /> {meal.review.note}</p>}
          <button className="btn ghost small mc-edit" onClick={onOpen}><Icon name="edit" size={14} /> Edit meal</button>
        </div>
      )}
    </div>
  );
}

function WaterRow({ meal, profile, onOpen }: { meal: Meal; profile: DietProfile; onOpen: () => void }) {
  const ml = meal.items.reduce((s, i) => s + i.grams, 0);
  const flasks = meal.items.filter((i) => i.grams === profile.bottleMl).length;
  return (
    <div className="row water-card" onClick={onOpen}>
      <Icon name="drop" size={18} />
      <div className="row-main">
        <div className="row-title">Water</div>
        <div className="row-meta">{flasks ? `${flasks} × ${profile.bottleName}` : `${meal.items.length} drink${meal.items.length > 1 ? 's' : ''}`}{flasks && flasks < meal.items.length ? ` + ${meal.items.length - flasks} more` : ''}</div>
      </div>
      <span className="water-ml">{(ml / 1000).toFixed(2)} L</span>
    </div>
  );
}
