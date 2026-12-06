import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import type { DietProfile, Meal, MealItem, MealSlot, SavedMeal } from '../types';
import { blankMeal, db, deleteMeal, saveMeal, uid } from '../db';
import type { FoodIndex } from '../food/foods';
import {
  addDays, adviceForDay, friendlyDate, itemNutrients, summarizeDay, summarizeWeek, sumItems, todayStr, weekStart,
} from '../food/analysis';
import { NUTRIENTS, dailyTargets, fmtNutrient, WEEKLY_UNITS } from '../food/nutrients';
import { SLOTS } from '../food/presets';
import DietSettings from './DietSettings';
import CustomFoodSheet from './CustomFoodSheet';
import { Icon } from './Icon';

interface Props {
  date: string;
  setDate: (d: string) => void;
  index: FoodIndex | null;
  indexError: string;
  profile: DietProfile;
  savedMeals: SavedMeal[];
  onOpenMeal: (meal: Meal, isNew: boolean) => void;
}

const isWaterOnly = (m: Meal) => m.slot === 'drinks' && m.items.length > 0 && m.items.every((i) => i.foodId === 'water');

export default function FoodView({ date, setDate, index, indexError, profile, savedMeals, onOpenMeal }: Props) {
  const [settings, setSettings] = useState(false);
  const [addingFood, setAddingFood] = useState(false);
  const start = weekStart(date);
  const end = addDays(start, 6);
  const meals = useLiveQuery(
    () => db.meals.where('date').between(start, end, true, true).filter((m) => !m.deleted).toArray(),
    [start, end],
    [] as Meal[],
  );

  const targets = dailyTargets(profile);
  const day = useMemo(() => summarizeDay(date, meals, index), [date, meals, index]);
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
    saveMeal(blankMeal({ date, slot, text: s.text || s.name, items: s.items.map((it) => ({ ...it, id: uid() })) }));

  const newMeal = (slot: MealSlot) => onOpenMeal(blankMeal({ date, slot }), true);

  return (
    <div className="page food">
      <div className="date-nav">
        <button className="icon-btn" aria-label="Previous day" onClick={() => setDate(addDays(date, -1))}><Icon name="left" size={20} /></button>
        <button className="date-label" onClick={() => setDate(todayStr())}>{friendlyDate(date)}</button>
        <button className="icon-btn" aria-label="Next day" onClick={() => setDate(addDays(date, 1))} disabled={date >= todayStr()}><Icon name="right" size={20} /></button>
      </div>

      <div className="food-summary">
        <div className="energy">
          <div className="energy-num"><b>{Math.round(day.totals.kcal ?? 0).toLocaleString('en-GB')}</b> / {targets.kcal.toLocaleString('en-GB')} kcal</div>
          <Bar value={day.totals.kcal ?? 0} target={targets.kcal} kind="target" big />
        </div>
        <div className="macro-grid">
          {(['prot', 'carb', 'fat', 'fibre'] as const).map((k) => (
            <div key={k} className="macro">
              <span className="macro-label">{NUTRIENTS.find((n) => n.key === k)!.label}</span>
              <span className="macro-num">{Math.round(day.totals[k] ?? 0)}<small>/{targets[k]}g</small></span>
              <Bar value={day.totals[k] ?? 0} target={targets[k]} kind="target" />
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

      {advice.length > 0 && (
        <div className="advice">
          {advice.map((a) => (
            <div key={a.id} className={`advice-item a-${a.kind}`}>{a.text}</div>
          ))}
        </div>
      )}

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
                {list.map((m) => (isWaterOnly(m) ? <WaterRow key={m.id} meal={m} profile={profile} onOpen={() => onOpenMeal(m, false)} /> : <MealCard key={m.id} meal={m} index={index} onOpen={() => onOpenMeal(m, false)} />))}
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

      <details className="nutri-details">
        <summary>All nutrients</summary>
        {(['macro', 'mineral', 'vitamin'] as const).map((g) => (
          <div key={g} className="nutri-group">
            <div className="nutri-group-title">{g === 'macro' ? 'Macros' : g === 'mineral' ? 'Minerals' : 'Vitamins'}</div>
            {NUTRIENTS.filter((n) => n.group === g).map((n) => (
              <div key={n.key} className="nutri-row" title={n.hint}>
                <span className="nr-label">{n.label}{n.kind === 'limit' ? <small> limit</small> : null}</span>
                <span className="nr-num">{fmtNutrient(n.key, day.totals[n.key] ?? 0)} <small>/ {fmtNutrient(n.key, targets[n.key])}</small></span>
                <Bar value={day.totals[n.key] ?? 0} target={targets[n.key]} kind={n.kind} />
              </div>
            ))}
          </div>
        ))}
        <p className="hint">Values for some foods are missing a few micronutrients, so treat small numbers as a rough guide.</p>
      </details>

      <div className="week-line">
        <span>This week</span>
        <span>{week.loggedDays} day{week.loggedDays === 1 ? '' : 's'} logged</span>
        <span>{week.glutenMeals} of ~{profile.prefs.glutenPerWeek} gluten meals</span>
        <span>{Math.round(week.units * 10) / 10} of {WEEKLY_UNITS} units</span>
      </div>

      <div className="btn-row food-tools">
        <button className="btn ghost" onClick={() => setSettings(true)}><Icon name="gear" size={16} /> Diet settings</button>
        <button className="btn ghost" onClick={() => setAddingFood(true)}><Icon name="plus" size={16} /> Food from a label</button>
      </div>
      <p className="hint credit">Food data: McCance and Widdowson's CoFID 2021, Open Government Licence.</p>

      {settings && <DietSettings profile={profile} onClose={() => setSettings(false)} />}
      {addingFood && <CustomFoodSheet initialName="" onSaved={() => setAddingFood(false)} onClose={() => setAddingFood(false)} />}
    </div>
  );
}

function Bar({ value, target, kind, big }: { value: number; target: number; kind: 'target' | 'limit' | 'info'; big?: boolean }) {
  const pct = target > 0 ? value / target : 0;
  const cls = kind === 'limit' ? (pct > 1 ? 'over' : pct > 0.85 ? 'near' : 'ok') : pct >= 1 ? 'hit' : '';
  return (
    <span className={`nbar ${big ? 'big' : ''} ${kind} ${cls}`}>
      <span style={{ width: `${Math.min(1, pct) * 100}%` }} />
    </span>
  );
}

function MealCard({ meal, index, onOpen }: { meal: Meal; index: FoodIndex | null; onOpen: () => void }) {
  const total = sumItems(meal.items, index);
  const unmatched = meal.items.filter((i) => !i.foodId && !i.per100).length;
  return (
    <div className={`row meal-card ${unmatched ? 'attn' : ''}`} onClick={onOpen}>
      <div className="row-main">
        <div className="row-title">
          {meal.text || meal.items.map((i) => i.name).join(', ')}
          {meal.workLunch && <span className="attn-pill">Work lunch</span>}
          {meal.review && <span className="review-pill"><Icon name="sparkle" size={11} /> Reviewed</span>}
        </div>
        <div className="meal-items">
          {meal.items.map((it) => {
            const n = itemNutrients(it, index);
            const matched = it.foodId || it.per100;
            return (
              <span key={it.id} className={matched ? '' : 'unmatched'}>
                {it.name} · {it.grams}{index?.byId.get(it.foodId ?? '')?.liquid ? 'ml' : 'g'}{matched ? ` · ${Math.round(n.kcal ?? 0)}` : ' · not recognised'}
              </span>
            );
          })}
        </div>
      </div>
      <span className="xp-pill kcal-pill">{Math.round(total.kcal ?? 0)}</span>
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
