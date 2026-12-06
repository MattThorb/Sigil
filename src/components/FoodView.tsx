import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import type { DietProfile, Meal, MealItem, MealSlot, SavedMeal } from '../types';
import { blankMeal, db, deleteMeal, saveMeal, uid } from '../db';
import type { FoodIndex } from '../food/foods';
import {
  addDays, adviceForDay, friendlyDate, itemNutrients, summarizeDay, summarizeWeek, sumItems, todayStr, weekStart,
  type Advice,
} from '../food/analysis';
import { NUTRIENT, dailyTargets, fmtNutrient, WEEKLY_UNITS } from '../food/nutrients';
import { dayWheel, spokesFor } from '../food/wheel';
import { SLOTS } from '../food/presets';
import DietSettings from './DietSettings';
import CustomFoodSheet from './CustomFoodSheet';
import { Icon } from './Icon';
import NutrientWheel, { GuideButton, WheelCaption } from './NutrientWheel';
import NutrientGuide from './NutrientGuide';
import { Bar, NutrientTable } from './NutrientBits';
import { describeAmount } from '../food/units';
import FoodWeek from './FoodWeek';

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

export default function FoodView({ date, setDate, index, indexError, profile, savedMeals, onOpenMeal, onEditSaved }: Props) {
  const [settings, setSettings] = useState(false);
  const [addingFood, setAddingFood] = useState(false);
  const [mode, setMode] = useState<'day' | 'week'>('day');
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

  return (
    <div className="page food">
      <div className="date-nav">
        {mode === 'day' ? (
          <>
            <button className="icon-btn" aria-label="Previous day" onClick={() => setDate(addDays(date, -1))}><Icon name="left" size={20} /></button>
            <button className="date-label" onClick={() => setDate(today)}>{friendlyDate(date)}</button>
            <button className="icon-btn" aria-label="Next day" onClick={() => setDate(addDays(date, 1))} disabled={date >= today}><Icon name="right" size={20} /></button>
          </>
        ) : (
          <>
            <button className="icon-btn" aria-label="Previous week" onClick={() => setDate(addDays(date, -7))}><Icon name="left" size={20} /></button>
            <button className="date-label" onClick={() => setDate(today)}>{weekLabel(start, end, today)}</button>
            <button className="icon-btn" aria-label="Next week" onClick={() => setDate(addDays(date, 7) > today ? today : addDays(date, 7))} disabled={end >= today}><Icon name="right" size={20} /></button>
          </>
        )}
      </div>
      <div className="seg-buttons food-mode" role="tablist">
        <button role="tab" aria-selected={mode === 'day'} className={mode === 'day' ? 'on' : ''} onClick={() => setMode('day')}>Day</button>
        <button role="tab" aria-selected={mode === 'week'} className={mode === 'week' ? 'on' : ''} onClick={() => setMode('week')}>Week</button>
      </div>

      {mode === 'week' ? (
        <>
        <ClaudeNote />
        <FoodWeek week={week} targets={targets} profile={profile} today={today} selected={sel} onSelect={setSel} onPickDay={(d) => { setDate(d); setMode('day'); }} />
        </>
      ) : (<>
      <div className="food-summary">
        <GuideButton onClick={() => setGuide(true)} />
        <NutrientWheel spokes={daySpokes} kcal={day.totals.kcal ?? 0} kcalTarget={targets.kcal} selected={sel} onSelect={setSel} />
        <WheelCaption spokes={daySpokes} selected={sel} onInfo={() => setGuide(true)} />
        <div className="macro-grid">
          {(['carb', 'fat', 'sugar', 'salt'] as const).map((k) => (
            <div key={k} className="macro">
              <span className="macro-label">{NUTRIENT[k].label}{NUTRIENT[k].kind === 'limit' ? <small> limit</small> : null}</span>
              <span className="macro-num">{fmtNutrient(k, day.totals[k] ?? 0).replace(/ g$/, '')}<small>/{fmtNutrient(k, targets[k])}</small></span>
              <Bar value={day.totals[k] ?? 0} target={targets[k]} kind={NUTRIENT[k].kind} />
            </div>
          ))}
        </div>
        <div className="stat-row">
          <span className={`stat ${day.fiveADay >= 5 ? 'hit' : ''}`}><Icon name="leaf" size={15} /> {day.fiveADay} of 5 a day</span>
          <span className={`stat ${day.fluidsMl >= day.fluidTargetMl ? 'hit' : ''}`}><Icon name="drop" size={15} /> {(day.fluidsMl / 1000).toFixed(1)} / {(day.fluidTargetMl / 1000).toFixed(1)} L</span>
          {day.alcoholUnits > 0 && <span className="stat alc"><Icon name="glass" size={15} /> {day.alcoholUnits.toFixed(1)} units</span>}
        </div>
        <div className="water-row">
          <button className="btn ghost small" onClick={() => addWater(profile.bottleMl, `1 ${profile.bottleName.toLowerCase()}`)}>
            <Icon name="drop" size={15} /> + {profile.bottleName}
          </button>
          <button className="btn ghost small" onClick={() => addWater(250, 'glass of water')}>
            <Icon name="drop" size={15} /> + Glass
          </button>
          {waterMeal && (
            <button className="icon-btn" aria-label="Undo last water" onClick={undoWater}><Icon name="undo" size={16} /></button>
          )}
        </div>
        {profile.supplementId && (
          <button className={`supp-row ${suppMeal ? 'on' : ''}`} onClick={toggleSupp} aria-pressed={!!suppMeal}>
            <span className="supp-box">{suppMeal && <Icon name="check" size={14} />}</span>
            <span className="supp-name">{suppFood?.name ?? 'Daily vitamin'}</span>
            <small>{suppMeal ? 'Taken' : 'Tap when taken'}</small>
          </button>
        )}
      </div>

      {indexError && <div className="attention-note">Food list unavailable ({indexError}). Totals will appear once it loads.</div>}

      {SLOTS.map((s) => {
        const list = todays.filter((m) => m.slot === s.id);
        const usual = savedMeals.filter((u) => u.slot === s.id);
        const kcal = list.reduce((sum, m) => sum + (sumItems(m.items, index).kcal ?? 0), 0);
        return (
          <section key={s.id} className="list-section meal-section">
            <h3 className="list-head">
              {s.label}
              {kcal > 0 && <em>{Math.round(kcal)} kcal</em>}
              <button className="icon-btn add-meal" aria-label={`Add ${s.label.toLowerCase()}`} onClick={() => newMeal(s.id)}><Icon name="plus" size={16} /></button>
            </h3>
            {list.length === 0 ? (
              <button className="meal-empty" onClick={() => newMeal(s.id)}>Add {s.label.toLowerCase()}</button>
            ) : (
              <div className="rows">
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

      <div className="week-line">
        <span>This week</span>
        <span>{week.loggedDays} day{week.loggedDays === 1 ? '' : 's'} logged</span>
        <span>{week.glutenMeals} of ~{profile.prefs.glutenPerWeek} gluten meals</span>
        <span>{Math.round(week.units * 10) / 10} of {WEEKLY_UNITS} units</span>
      </div>
      </>)}

      <div className="btn-row food-tools">
        <button className="btn ghost" onClick={() => setSettings(true)}><Icon name="gear" size={16} /> Diet settings</button>
        <button className="btn ghost" onClick={() => setAddingFood(true)}><Icon name="plus" size={16} /> Food from a label</button>
      </div>
      <p className="hint credit">Food data: McCance and Widdowson's CoFID 2021, Open Government Licence. Barcode data: Open Food Facts, Open Database Licence.</p>

      {guide && mode === 'day' && (
        <NutrientGuide
          subtitle={friendlyDate(date)}
          spokes={daySpokes}
          totals={day.totals}
          targets={targets}
          alcoholLine={`${Math.round(day.alcoholUnits * 10) / 10} units · ${Math.round(week.units * 10) / 10} of ${WEEKLY_UNITS} this week`}
          focus={sel}
          onClose={() => setGuide(false)}
        />
      )}
      {settings && <DietSettings profile={profile} onEditSaved={onEditSaved} onClose={() => setSettings(false)} />}
      {addingFood && <CustomFoodSheet initialName="" onSaved={() => setAddingFood(false)} onClose={() => setAddingFood(false)} />}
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
function ClaudeNote() {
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

/** "This week", "Last week" or "24 Nov – 30 Nov". */
function weekLabel(start: string, end: string, today: string): string {
  if (today >= start && today <= end) return 'This week';
  if (addDays(today, -7) >= start && addDays(today, -7) <= end) return 'Last week';
  const f = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  return `${f(start)} – ${f(end)}`;
}
