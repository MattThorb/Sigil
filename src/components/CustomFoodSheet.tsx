import { useState } from 'react';
import type { CustomFood, Nutrients } from '../types';
import { saveFood, uid } from '../db';
import { barcodeFoodId } from '../food/barcode';
import { Icon } from './Icon';

interface Props {
  initialName: string;
  existing?: CustomFood;
  /** From a scan that Open Food Facts didn't know: saved with the food, so the next scan finds it. */
  barcode?: string;
  /** Shown at the top, e.g. why the form opened after a scan */
  intro?: string;
  onSaved: (f: CustomFood) => void;
  onClose: () => void;
}

/** The "per 100 g" column of a UK nutrition label, in label order. */
const LABEL_FIELDS: { key: string; label: string; unit: string }[] = [
  { key: 'kcal', label: 'Energy', unit: 'kcal' },
  { key: 'fat', label: 'Fat', unit: 'g' },
  { key: 'sat', label: 'of which saturates', unit: 'g' },
  { key: 'carb', label: 'Carbohydrate', unit: 'g' },
  { key: 'sugar', label: 'of which sugars', unit: 'g' },
  { key: 'fibre', label: 'Fibre', unit: 'g' },
  { key: 'prot', label: 'Protein', unit: 'g' },
  { key: 'salt', label: 'Salt', unit: 'g' },
];
const EXTRA_FIELDS: { key: string; label: string; unit: string }[] = [
  { key: 'calcium', label: 'Calcium', unit: 'mg' },
  { key: 'iron', label: 'Iron', unit: 'mg' },
  { key: 'iodine', label: 'Iodine', unit: 'µg' },
  { key: 'vitD', label: 'Vitamin D', unit: 'µg' },
  { key: 'b12', label: 'Vitamin B12', unit: 'µg' },
  { key: 'vitC', label: 'Vitamin C', unit: 'mg' },
  { key: 'potassium', label: 'Potassium', unit: 'mg' },
  { key: 'alcohol', label: 'Alcohol', unit: 'g' },
];

export default function CustomFoodSheet({ initialName, existing, barcode, intro, onSaved, onClose }: Props) {
  const [name, setName] = useState(existing?.name ?? initialName);
  const [liquid, setLiquid] = useState(existing?.liquid ?? false);
  const [serving, setServing] = useState(String(existing?.serving ?? ''));
  const [servingLabel, setServingLabel] = useState(existing?.servingLabel ?? 'serving');
  const [vals, setVals] = useState<Record<string, string>>(() =>
    Object.fromEntries(Object.entries(existing?.per100 ?? {}).map(([k, v]) => [k, String(v)])),
  );
  const [more, setMore] = useState(false);
  const per = liquid ? '100 ml' : '100 g';
  const ok = name.trim() && vals.kcal && parseFloat(serving) > 0;

  const save = async () => {
    if (!ok) return;
    const per100: Nutrients = {};
    for (const [k, v] of Object.entries(vals)) {
      const n = parseFloat(v);
      if (Number.isFinite(n)) per100[k] = n;
    }
    const code = barcode ?? existing?.barcode;
    const food: CustomFood = {
      id: existing?.id ?? (code ? barcodeFoodId(code) : `custom-${uid()}`),
      name: name.trim(),
      aliases: existing?.aliases ?? [],
      per100,
      serving: parseFloat(serving),
      servingLabel: servingLabel.trim() || 'serving',
      liquid,
      tags: existing?.tags ?? null,
      ...(code ? { barcode: code } : {}),
      ...(existing?.pack ? { pack: existing.pack } : {}),
      source: 'label',
      updatedAt: Date.now(),
      deleted: false,
      dirty: 1,
    };
    await saveFood(food);
    onSaved(food);
  };

  const field = (f: { key: string; label: string; unit: string }) => (
    <label key={f.key} className="label-row">
      <span>{f.label}</span>
      <input inputMode="decimal" value={vals[f.key] ?? ''} onChange={(e) => setVals((v) => ({ ...v, [f.key]: e.target.value }))} placeholder="–" />
      <em>{f.unit}</em>
    </label>
  );

  return (
    <div className="picker" role="dialog" aria-label="Add a food">
      <div className="picker-head">
        <div className="meal-title">Food from a label</div>
        <button className="close-btn" onClick={onClose} aria-label="Close"><Icon name="x" size={22} /></button>
      </div>
      <div className="picker-list form">
        {intro && <p className="hint scan-intro">{intro}</p>}
        <div className="field">
          <span className="field-label">Name</span>
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. M&S chicken and bacon sandwich" />
        </div>
        <div className="seg-buttons">
          <button className={!liquid ? 'on' : ''} onClick={() => setLiquid(false)}>Food (per 100 g)</button>
          <button className={liquid ? 'on' : ''} onClick={() => setLiquid(true)}>Drink (per 100 ml)</button>
        </div>
        <div className="two">
          <div className="field">
            <span className="field-label">One {servingLabel || 'serving'} is ({liquid ? 'ml' : 'g'})</span>
            <input inputMode="decimal" value={serving} onChange={(e) => setServing(e.target.value)} placeholder={liquid ? '330' : '185'} />
          </div>
          <div className="field">
            <span className="field-label">Called a</span>
            <input value={servingLabel} onChange={(e) => setServingLabel(e.target.value)} placeholder="pack, bar, can…" />
          </div>
        </div>
        <div className="label-table">
          <div className="label-head">Typical values per {per}</div>
          {LABEL_FIELDS.map(field)}
          {more ? EXTRA_FIELDS.map(field) : (
            <button className="btn ghost small" onClick={() => setMore(true)}>Vitamins and minerals (optional)</button>
          )}
        </div>
      </div>
      <button className="btn primary picker-create" disabled={!ok} onClick={save}>
        <Icon name="check" size={16} /> Save food
      </button>
    </div>
  );
}
