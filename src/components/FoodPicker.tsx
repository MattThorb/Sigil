import { useMemo, useState } from 'react';
import type { CustomFood, DietProfile } from '../types';
import { customToFood, searchFoods, type Food, type FoodIndex } from '../food/foods';
import { tagChips } from '../food/tags';
import type { FoodMemory } from '../food/memory';
import CustomFoodSheet from './CustomFoodSheet';
import { Icon } from './Icon';

interface Props {
  index: FoodIndex;
  profile: DietProfile;
  initialQuery: string;
  alternatives: Food[];
  memory?: FoodMemory;
  onPick: (f: Food) => void;
  onClose: () => void;
}

/** Search the whole food list and pick one. Also where you add a food from a packet label. */
export default function FoodPicker({ index, profile, initialQuery, alternatives, memory, onPick, onClose }: Props) {
  const [q, setQ] = useState(initialQuery);
  const [creating, setCreating] = useState(false);
  const searching = q.trim().length >= 2;
  const results = useMemo(
    () => (searching ? searchFoods(index, q, { limit: 25, profile, prefix: true, boost: memory?.uses }).map((h) => h.food) : alternatives),
    [searching, q, index, profile, alternatives, memory],
  );
  // Before you type: the foods you have most, after any close matches for this item.
  const recent = useMemo(() => {
    if (searching || !memory) return [];
    const shown = new Set(alternatives.map((f) => f.id));
    return memory.recent.filter((id) => !shown.has(id)).map((id) => index.byId.get(id)).filter((f): f is Food => !!f).slice(0, 12);
  }, [searching, memory, alternatives, index]);

  if (creating) {
    return (
      <CustomFoodSheet
        initialName={q}
        onSaved={(c: CustomFood) => onPick(customToFood(c))}
        onClose={() => setCreating(false)}
      />
    );
  }

  return (
    <div className="picker" role="dialog" aria-label="Choose a food">
      <div className="picker-head">
        <div className="search">
          <Icon name="search" size={16} />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search foods" autoFocus />
        </div>
        <button className="close-btn" onClick={onClose} aria-label="Close"><Icon name="x" size={22} /></button>
      </div>
      <div className="picker-list">
        {results.length === 0 && recent.length === 0 && <div className="empty">{searching ? 'Nothing found.' : 'Type to search about 2,900 foods.'}</div>}
        {!searching && results.length > 0 && recent.length > 0 && <div className="picker-sec">Close matches</div>}
        {results.map((f) => <PickerItem key={f.id} food={f} onPick={onPick} />)}
        {recent.length > 0 && <div className="picker-sec">Your recent foods</div>}
        {recent.map((f) => <PickerItem key={f.id} food={f} onPick={onPick} />)}
      </div>
      <button className="btn ghost picker-create" onClick={() => setCreating(true)}>
        <Icon name="plus" size={16} /> Add a food from a packet label
      </button>
    </div>
  );
}

function PickerItem({ food: f, onPick }: { food: Food; onPick: (f: Food) => void }) {
  const chips = tagChips(f.tags);
  return (
    <button className="picker-item" onClick={() => onPick(f)}>
      <span className="pi-name">{f.name}</span>
      <small>
        {Math.round(f.per100.kcal ?? 0)} kcal per 100 {f.liquid ? 'ml' : 'g'} · {f.unit} {f.units[f.unit]}{f.liquid ? 'ml' : 'g'}
        {chips.length ? ` · ${chips.join(' · ')}` : ''}
        {f.source === 'custom' ? ' · yours' : ''}
      </small>
    </button>
  );
}
