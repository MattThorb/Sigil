import { useMemo, useState } from 'react';
import type { CustomFood, DietProfile } from '../types';
import { customToFood, searchFoods, type Food, type FoodIndex } from '../food/foods';
import { tagChips } from '../food/tags';
import type { FoodMemory } from '../food/memory';
import { productName, saveProduct, searchProducts, type BarcodeProduct } from '../food/barcode';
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
  // Open Food Facts search: only when asked (a tap), so typing doesn't fire requests.
  const [off, setOff] = useState<{ q: string; busy: boolean; products: BarcodeProduct[]; error?: string } | null>(null);
  const [saving, setSaving] = useState('');
  const runOff = async () => {
    const term = q.trim();
    setOff({ q: term, busy: true, products: [] });
    const r = await searchProducts(term);
    setOff('error' in r ? { q: term, busy: false, products: [], error: r.error } : { q: term, busy: false, products: r.products });
  };
  const pickProduct = async (p: BarcodeProduct) => {
    setSaving(p.code);
    try {
      onPick(customToFood(await saveProduct(p)));
    } finally {
      setSaving('');
    }
  };
  const offFresh = off && off.q === q.trim();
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
        {searching && (
          <div className="off-block">
            {!offFresh && (
              <button className="btn ghost off-btn" onClick={runOff}>
                <Icon name="search" size={15} /> Search Open Food Facts for “{q.trim()}”
              </button>
            )}
            {offFresh && <div className="picker-sec">Open Food Facts{off.busy ? '' : ` · ${off.products.length} found`}</div>}
            {offFresh && off.busy && <div className="hint off-msg">Searching…</div>}
            {offFresh && off.error && <div className="hint off-msg">{off.error}</div>}
            {offFresh && !off.busy && !off.error && off.products.length === 0 && <div className="hint off-msg">No products with nutrition found. Try the brand and product, e.g. “heinz beanz”.</div>}
            {offFresh && off.products.map((p) => (
              <button key={p.code} className="picker-item" onClick={() => void pickProduct(p)} disabled={!!saving}>
                <span className="pi-name">{productName(p)}</span>
                <small>
                  {Math.round(p.per100.kcal ?? 0)} kcal per 100 {p.liquid ? 'ml' : 'g'} · {p.servingLabel} {p.serving}{p.liquid ? 'ml' : 'g'}
                  {p.pack && p.pack !== p.serving ? ` · pack ${p.pack}${p.liquid ? 'ml' : 'g'}` : ''}
                  {saving === p.code ? ' · adding…' : ''}
                </small>
              </button>
            ))}
          </div>
        )}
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
    <button className="picker-item" onClick={() => onPick(f)} title={f.filled ? `Vitamins and minerals missing from the label are estimated from CoFID: ${f.filled.from}` : undefined}>
      <span className="pi-name">{f.name}</span>
      <small>
        {Math.round(f.per100.kcal ?? 0)} kcal per 100 {f.liquid ? 'ml' : 'g'} · {f.unit} {f.units[f.unit]}{f.liquid ? 'ml' : 'g'}
        {chips.length ? ` · ${chips.join(' · ')}` : ''}
        {f.source === 'custom' ? ' · yours' : ''}
        {f.filled ? ' · vitamins estimated' : ''}
      </small>
    </button>
  );
}
