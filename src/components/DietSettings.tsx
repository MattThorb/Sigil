import { useRef, useState } from 'react';
import type { DietPrefs, DietProfile, SavedMeal } from '../types';
import { setSetting } from '../db';
import { dailyTargets, fmtNutrient } from '../food/nutrients';
import { useSavedMeals } from '../food/useFood';
import { SLOTS } from '../food/presets';
import { Icon } from './Icon';

interface Props { profile: DietProfile; onEditSaved: (s: SavedMeal) => void; onClose: () => void }

const ACTIVITY = [
  { v: 1.2, label: 'Mostly sitting' },
  { v: 1.375, label: 'Light (walking, some workouts)' },
  { v: 1.55, label: 'Moderate (exercise 3–5 days)' },
  { v: 1.725, label: 'Very active' },
];
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'];

export default function DietSettings({ profile, onEditSaved, onClose }: Props) {
  const [p, setP] = useState<DietProfile>(profile);
  const swipeStart = useRef<number | null>(null);
  const set = <K extends keyof DietProfile>(k: K, v: DietProfile[K]) => setP((cur) => ({ ...cur, [k]: v }));
  const setPref = <K extends keyof DietPrefs>(k: K, v: DietPrefs[K]) => setP((cur) => ({ ...cur, prefs: { ...cur.prefs, [k]: v } }));
  const num = (v: string, fallback: number) => (Number.isFinite(parseFloat(v)) ? parseFloat(v) : fallback);
  const t = dailyTargets(p);
  const saved = useSavedMeals();
  const removeSaved = (id: string) => setSetting('savedMeals', saved.filter((s) => s.id !== id));

  const close = async () => {
    if (JSON.stringify(p) !== JSON.stringify(profile)) await setSetting('dietProfile', p);
    onClose();
  };

  return (
    <div className="sheet-backdrop" onClick={close}>
      <div className="sheet" onClick={(e) => e.stopPropagation()}>
        <div
          className="sheet-head"
          onTouchStart={(e) => (swipeStart.current = e.touches[0].clientY)}
          onTouchEnd={(e) => {
            const start = swipeStart.current;
            swipeStart.current = null;
            if (start !== null && e.changedTouches[0].clientY - start > 70) close();
          }}
        >
          <div className="sheet-handle" />
          <div className="sheet-top">
            <div className="meal-title">Diet settings</div>
            <button className="close-btn" onClick={close} aria-label="Close"><Icon name="x" size={22} /></button>
          </div>
        </div>

        <div className="form">
          <div className="target-summary">
            <span><b>{fmtNutrient('kcal', t.kcal)}</b> a day</span>
            <span><b>{t.prot} g</b> protein</span>
            <span><b>30 g</b> fibre</span>
          </div>
          <div className="two">
            <Num label="Age" value={p.age} onChange={(v) => set('age', num(v, p.age))} />
            <Num label="Weight (kg)" value={p.weightKg} onChange={(v) => set('weightKg', num(v, p.weightKg))} />
          </div>
          <div className="two">
            <Num label="Height (cm)" value={p.heightCm} onChange={(v) => set('heightCm', num(v, p.heightCm))} />
            <Num label="Protein (g per kg)" value={p.proteinPerKg} onChange={(v) => set('proteinPerKg', num(v, p.proteinPerKg))} />
          </div>
          <label className="field">
            <span className="field-label">Activity</span>
            <select value={p.activity} onChange={(e) => set('activity', parseFloat(e.target.value))}>
              {ACTIVITY.map((a) => <option key={a.v} value={a.v}>{a.label}</option>)}
            </select>
          </label>
          <label className="field">
            <span className="field-label">Goal</span>
            <select value={p.goal} onChange={(e) => set('goal', e.target.value as DietProfile['goal'])}>
              <option value="maintain">Maintain weight</option>
              <option value="lose">Lose weight slowly</option>
              <option value="gain">Gain weight slowly</option>
            </select>
          </label>

          <h3 className="section">Preferences</h3>
          <Toggle label="Avoid spicy food" on={p.prefs.avoidSpicy} set={(v) => setPref('avoidSpicy', v)} />
          <Toggle label="Avoid seafood" on={p.prefs.avoidSeafood} set={(v) => setPref('avoidSeafood', v)} />
          <Toggle label="Avoid garlic and onion heavy food" on={p.prefs.avoidGarlicOnion} set={(v) => setPref('avoidGarlicOnion', v)} />
          <Toggle label="Avoid lactose" on={p.prefs.avoidLactose} set={(v) => setPref('avoidLactose', v)} />
          <Toggle label="A little cheese is fine" on={p.prefs.cheeseOk} set={(v) => setPref('cheeseOk', v)} />
          <Num label="Meals with gluten that are fine each week" value={p.prefs.glutenPerWeek} onChange={(v) => setPref('glutenPerWeek', num(v, p.prefs.glutenPerWeek))} />

          <h3 className="section">Drinks and milk</h3>
          <div className="two">
            <label className="field">
              <span className="field-label">Water bottle</span>
              <input value={p.bottleName} onChange={(e) => set('bottleName', e.target.value)} />
            </label>
            <Num label="Bottle size (ml)" value={p.bottleMl} onChange={(v) => set('bottleMl', num(v, p.bottleMl))} />
          </div>
          <div className="two">
            <Num label="Milk on cereal (ml)" value={p.cerealMilkMl} onChange={(v) => set('cerealMilkMl', num(v, p.cerealMilkMl))} />
            <Num label="Milk in tea/coffee (ml)" value={p.drinkMilkMl} onChange={(v) => set('drinkMilkMl', num(v, p.drinkMilkMl))} />
          </div>

          <Toggle label="Daily multivitamin tick (Boots A-Z)" on={!!p.supplementId} set={(v) => set('supplementId', v ? 'boots-az' : '')} />

          <h3 className="section">Catered lunch days</h3>
          <div className="chips wrap">
            {DAYS.map((d, i) => (
              <button
                key={d}
                className={`chip ${p.workLunchDays.includes(i) ? 'on' : ''}`}
                onClick={() => set('workLunchDays', p.workLunchDays.includes(i) ? p.workLunchDays.filter((x) => x !== i) : [...p.workLunchDays, i].sort())}
              >
                {d}
              </button>
            ))}
          </div>
          <h3 className="section">Usual meals</h3>
          {saved.length === 0 ? (
            <p className="hint">None yet. When logging a meal, tap "Save as a usual meal" at the bottom and it will appear as a one-tap button on the Food tab.</p>
          ) : (
            <div className="usual-list">
              {saved.map((s) => (
                <div key={s.id} className="usual-item">
                  <button className="ui-main" onClick={() => onEditSaved(s)} aria-label={`Edit ${s.name}`}>
                    {s.name}
                    <small>{SLOTS.find((x) => x.id === s.slot)?.label} · {s.text}</small>
                  </button>
                  <button className="icon-btn" aria-label={`Edit ${s.name}`} onClick={() => onEditSaved(s)}><Icon name="edit" size={16} /></button>
                  <button className="icon-btn" aria-label={`Delete ${s.name}`} onClick={() => confirm(`Delete the usual meal "${s.name}"?`) && removeSaved(s.id)}><Icon name="trash" size={16} /></button>
                </div>
              ))}
            </div>
          )}

          <p className="hint">Targets are estimates from UK guidance (NHS and SACN), for motivation rather than medical advice.</p>
        </div>
      </div>
    </div>
  );
}

function Num({ label, value, onChange }: { label: string; value: number; onChange: (v: string) => void }) {
  const [draft, setDraft] = useState(String(value));
  return (
    <label className="field">
      <span className="field-label">{label}</span>
      <input inputMode="decimal" value={draft} onChange={(e) => {
        setDraft(e.target.value);
        onChange(e.target.value);
      }} />
    </label>
  );
}

function Toggle({ label, on, set }: { label: string; on: boolean; set: (v: boolean) => void }) {
  return (
    <label className="toggle-row">
      <span>{label}</span>
      <input type="checkbox" checked={on} onChange={(e) => set(e.target.checked)} />
    </label>
  );
}
