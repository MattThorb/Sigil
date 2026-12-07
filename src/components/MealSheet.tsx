import { useEffect, useMemo, useRef, useState } from 'react';
import type { DietProfile, Meal, MealItem, MealSlot, SavedMeal } from '../types';
import { deleteMeal, saveFood, saveMeal, setSetting, uid } from '../db';
import { customToFood, type Food, type FoodIndex } from '../food/foods';
import { findLocalBarcode, lookupBarcode, productName, productToFood } from '../food/barcode';
import BarcodeScanner from './BarcodeScanner';
import CustomFoodSheet from './CustomFoodSheet';
import { applyAutocomplete, autocomplete, gramsFor, parseMeal, toMealItem, type ParsedItem } from '../food/parse';
import { addDays, itemNutrients, sumItems, dayOfWeek, todayStr } from '../food/analysis';
import { tagChips } from '../food/tags';
import { describeAmount, quickAmounts } from '../food/units';
import { DRINK_PRESETS, SIZES, SLOTS, platesFor, scalePlate } from '../food/presets';
import { useFoodMemory } from '../food/useFood';
import FoodPicker from './FoodPicker';
import ScrollRow from './ScrollRow';
import { Icon } from './Icon';

interface Props {
  meal: Meal;
  isNew: boolean;
  /** Editing a usual meal (preset) rather than a logged meal: Save updates the preset, nothing is logged. */
  preset?: SavedMeal;
  index: FoodIndex | null;
  indexError: string;
  profile: DietProfile;
  savedMeals: SavedMeal[];
  /** Open the barcode scanner straight away (the Scan tab). Closing it without scanning closes the sheet too. */
  startScan?: boolean;
  onClose: () => void;
}

type Row = ParsedItem;

/** "For today", "For yesterday" or "For Tuesday 1 December": which day the meal goes on. */
function dayLabel(d: string): string {
  const today = todayStr();
  if (d === today) return 'For today';
  if (d === addDays(today, -1)) return 'For yesterday';
  return 'For ' + new Date(`${d}T12:00:00`).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
}

/** Items are matched to edits by the text they came from (plus a count, for combos like "full english"). */
function keysFor(items: { text: string }[]): string[] {
  const seen: Record<string, number> = {};
  return items.map((it) => {
    const n = (seen[it.text] = (seen[it.text] ?? 0) + 1);
    return `${it.text.toLowerCase()}#${n}`;
  });
}

function asRows(items: MealItem[]): Row[] {
  return items.map((it) => ({ ...it, confidence: it.foodId || it.per100 ? 'exact' : 'none', alternatives: [] }));
}

export default function MealSheet({ meal, isNew, preset, index, indexError, profile, savedMeals, startScan, onClose }: Props) {
  const [slot, setSlot] = useState<MealSlot>(meal.slot);
  const [date, setDate] = useState(meal.date);
  const [text, setText] = useState(meal.text);
  const [rows, setRows] = useState<Row[]>(() => asRows(meal.items));
  const [note, setNote] = useState(meal.note);
  const [presetName, setPresetName] = useState(preset?.name ?? '');
  const [workLunch, setWorkLunch] = useState(meal.workLunch);
  const [picker, setPicker] = useState<number | null>(null);
  const [showLunch, setShowLunch] = useState(false);
  const [size, setSize] = useState<(typeof SIZES)[number]['id']>('regular');
  const [saveAs, setSaveAs] = useState<string | null>(null);
  const [scanning, setScanning] = useState(!!startScan);
  const [scanMsg, setScanMsg] = useState<{ text: string; busy?: boolean } | null>(null);
  const [labelScan, setLabelScan] = useState<{ barcode: string; name: string; intro: string } | null>(null);
  const overrides = useRef<Record<string, MealItem>>({});
  const appliedSaved = useRef<SavedMeal | null>(null);
  const parsedText = useRef(meal.text);
  const textRef = useRef<HTMLTextAreaElement>(null);
  const swipeStart = useRef<number | null>(null);
  const memory = useFoodMemory(index, profile);

  // Seed edits from the saved meal, so re-parsing keeps them (and Claude's corrections) where the text is unchanged.
  useEffect(() => {
    const k = keysFor(meal.items);
    meal.items.forEach((it, i) => (overrides.current[k[i]] = it));
  }, [meal]);

  // Re-read the text as you type (only once it differs from what's already been parsed).
  useEffect(() => {
    if (!index || text === parsedText.current) return;
    const t = setTimeout(() => {
      parsedText.current = text;
      const parsed = parseMeal(text, index, profile, memory);
      const k = keysFor(parsed);
      setRows(parsed.map((p, i) => (overrides.current[k[i]] ? { ...p, ...overrides.current[k[i]], id: p.id, confidence: 'exact', remembered: false } : p)));
    }, 180);
    return () => clearTimeout(t);
    // Re-read when the text changes, not when the memory updates (that would reshuffle rows under your finger).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text, index, profile]);

  const suggestions = useMemo(() => (index ? autocomplete(text, index, profile, 5, memory) : []), [text, index, profile, memory]);
  const totals = sumItems(rows, index);
  const isWorkDay = profile.workLunchDays.includes(dayOfWeek(date));
  const plates = platesFor(profile.prefs);
  const slotSaved = savedMeals.filter((s) => s.slot === slot);
  const otherSaved = savedMeals.filter((s) => s.slot !== slot);

  const updateRow = (i: number, patch: Partial<Row>) => {
    setRows((cur) => {
      const next = cur.map((r, j) => (j === i ? { ...r, ...patch, confidence: patch.foodId !== undefined || patch.per100 ? 'exact' : r.confidence, remembered: false } : r));
      const k = keysFor(next);
      overrides.current[k[i]] = toMealItem(next[i]);
      return next;
    });
  };

  const removeRow = (i: number) => {
    setRows((cur) => {
      const k = keysFor(cur);
      delete overrides.current[k[i]];
      return cur.filter((_, j) => j !== i);
    });
  };

  const pickFood = (i: number, food: Food) => {
    const row = rows[i];
    const grams = row.grams > 0 ? row.grams : gramsFor(food, 1);
    updateRow(i, { foodId: food.id, name: food.name, grams, per100: undefined });
    setPicker(null);
  };

  const appendText = (t: string) => {
    setText((cur) => (cur.trim() ? `${cur.trim().replace(/,$/, '')}, ${t}` : t));
    textRef.current?.focus();
  };

  /** Add a food as its own row (your usual amount of it, else one serving), and its name to the text so the meal reads right.
   * Returns the grams used and whether they came from an earlier meal. */
  const addFood = (food: Food): { grams: number; usual: boolean } => {
    // The amount you had last time you logged it with no amount typed (how scans and these rows are written).
    const usual = memory.amounts.get(`${food.id}||`);
    const grams = usual !== undefined ? Math.round(usual) : food.units[food.unit] ?? 100;
    // The full name ("Coca-Cola 330ml Can"): a bare product name like "330ml Can" would read as an amount.
    const words = food.name.replace(/[,;+\n]/g, ' ').replace(/\s+/g, ' ').trim();
    // Read the box itself: this runs after a lookup, when `text` from that render may be out of date.
    const cur = textRef.current?.value ?? text;
    const nextText = cur.trim() ? `${cur.trim().replace(/,$/, '')}, ${words}` : words;
    const row: Row = { id: uid(), text: words, foodId: food.id, name: food.name, grams, confidence: 'exact', alternatives: [], ...(usual !== undefined ? { remembered: true } : {}) };
    // The food list rebuilds a moment after a new food is saved, so don't re-read the text now: keep this row as is.
    parsedText.current = nextText;
    setText(nextText);
    setRows((cur) => {
      const next = [...cur, row];
      overrides.current[keysFor(next)[next.length - 1]] = toMealItem(row);
      return next;
    });
    return { grams, usual: usual !== undefined };
  };

  const onBarcode = async (code: string) => {
    setScanning(false);
    setScanMsg({ text: `Looking up ${code}…`, busy: true });
    const mine = await findLocalBarcode(code);
    if (mine) {
      const added = addFood(customToFood(mine));
      setScanMsg({ text: added.usual ? `Added ${mine.name}: ${added.grams} ${mine.liquid ? 'ml' : 'g'}, the same as last time.` : `Added ${mine.name}. Check the amount.` });
      return;
    }
    const r = await lookupBarcode(code);
    if ('error' in r) {
      setScanMsg(null);
      setLabelScan({ barcode: code, name: '', intro: `${r.error} You can add it from the packet label now, and Sigil will know this barcode next time.` });
      return;
    }
    if (r.found && r.product.hasNutrition) {
      const food = productToFood(r.product);
      await saveFood(food);
      addFood(customToFood(food));
      setScanMsg({ text: `Added ${food.name} (Open Food Facts). One ${food.servingLabel} is ${food.serving} ${food.liquid ? 'ml' : 'g'}: check the amount.` });
      return;
    }
    setScanMsg(null);
    setLabelScan({
      barcode: code,
      name: r.found ? productName(r.product) : '',
      intro: r.found
        ? 'Open Food Facts knows this product but not its nutrition. Copy the label once and Sigil will know it next time.'
        : 'This barcode isn’t in Open Food Facts yet. Copy the label once and Sigil will know it next time.',
    });
  };

  const applySaved = (s: SavedMeal) => {
    appliedSaved.current = s;
    const k = keysFor(s.items);
    s.items.forEach((it, i) => (overrides.current[k[i]] = { ...it, id: uid() }));
    parsedText.current = s.text;
    setText(s.text);
    setRows(asRows(s.items.map((it) => ({ ...it, id: uid() }))));
  };

  const choosePlate = (plateText: string) => {
    const mult = SIZES.find((s) => s.id === size)!.mult;
    setText(scalePlate(plateText, mult));
    setWorkLunch(true);
    setShowLunch(false);
  };

  const canSave = rows.length > 0 || text.trim().length > 0;

  const save = async () => {
    if (!canSave) return onClose();
    if (preset) {
      const entry: SavedMeal = {
        ...preset,
        name: presetName.trim() || preset.name,
        slot,
        text: text.trim(),
        // Presets hold amounts only: no catered-lunch flags, and catalogue foods without inline values (so label fixes carry through).
        items: rows.map((r) => {
          const { estimate: _e, ...item } = toMealItem(r);
          return item.foodId && index?.byId.has(item.foodId) ? { ...item, per100: undefined } : item;
        }),
      };
      await setSetting('savedMeals', savedMeals.map((s) => (s.id === preset.id ? entry : s)));
      return onClose();
    }
    const items: MealItem[] = rows.map((r) => ({ ...toMealItem(r), ...(workLunch ? { estimate: true } : {}) }));
    // Keep a usual meal's name while the text is still what it logged; typed changes make it an ordinary meal.
    const usual = appliedSaved.current;
    const name = saveAs?.trim() || (usual && text.trim() === usual.text.trim() ? usual.name : text.trim() === meal.text.trim() ? meal.name : undefined);
    const changedItems = JSON.stringify(items.map((i) => [i.foodId, i.grams, i.per100])) !== JSON.stringify(meal.items.map((i) => [i.foodId, i.grams, i.per100]));
    await saveMeal({
      ...meal,
      slot,
      date,
      text: text.trim(),
      name,
      items,
      note: note.trim(),
      workLunch,
      // An edited meal needs checking again; just moving it keeps the review.
      review: changedItems ? null : meal.review,
    });
    if (saveAs !== null && saveAs.trim()) {
      const entry: SavedMeal = { id: uid(), name: saveAs.trim(), slot, text: text.trim(), items: items.map((i) => ({ ...i, estimate: undefined })) };
      await setSetting('savedMeals', [...savedMeals.filter((s) => s.name.toLowerCase() !== entry.name.toLowerCase()), entry]);
    }
    onClose();
  };

  const close = () => {
    // Closing keeps what you typed, like the task sheet. Empty new meals are simply discarded.
    if (isNew && !canSave) return onClose();
    void save();
  };

  return (
    <div className="sheet-backdrop" onClick={close}>
      <div className="sheet meal-sheet" onClick={(e) => e.stopPropagation()}>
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
            <div className="meal-title">
              {preset ? 'Edit usual meal' : isNew ? 'Log food' : 'Edit meal'}
              {!preset && (
                <span className={`meal-day ${date !== todayStr() ? 'past' : ''}`}>
                  {dayLabel(date)}
                  {isNew && date !== todayStr() && (
                    <button className="meal-day-fix" onClick={() => setDate(todayStr())}>Change to today</button>
                  )}
                </span>
              )}
            </div>
            <button className="close-btn" onClick={close} aria-label="Close">
              <Icon name="x" size={22} />
            </button>
          </div>
          <div className="seg-buttons slot-buttons">
            {SLOTS.map((s) => (
              <button key={s.id} className={slot === s.id ? 'on' : ''} onClick={() => setSlot(s.id)}>{s.label}</button>
            ))}
          </div>
        </div>

        <div className="form">
          {preset && (
            <div className="field">
              <span className="field-label">Name (shown on the one-tap button)</span>
              <input value={presetName} onChange={(e) => setPresetName(e.target.value)} placeholder={preset.name} />
            </div>
          )}
          <div className="field">
            <textarea
              ref={textRef}
              className="meal-input"
              rows={2}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder={slot === 'drinks' ? 'e.g. 3 pints of lager, vodka and lemonade' : 'e.g. 2 eggs, 2 slices gf toast, coffee with soy milk'}
              autoFocus={isNew && !text}
            />
            {index && (
              <ScrollRow className="ac-chips">
                <button className="chip scan-chip" onClick={() => { setScanMsg(null); setScanning(true); }}>
                  <Icon name="barcode" size={15} /> Scan
                </button>
                {suggestions.map((f) => (
                  <button key={f.id} className="chip" onClick={() => {
                    setText(applyAutocomplete(text, f));
                    textRef.current?.focus();
                  }}>
                    {f.source === 'cofid' ? f.name : f.aliases[0] ?? f.name}
                  </button>
                ))}
              </ScrollRow>
            )}
            {scanMsg && <div className={`hint scan-msg ${scanMsg.busy ? 'busy' : ''}`} role="status">{scanMsg.text}</div>}
            {!index && <div className="hint">{indexError ? `Food list unavailable: ${indexError}` : 'Loading the food list…'}</div>}
          </div>

          {!preset && (slotSaved.length > 0 || otherSaved.length > 0) && !text && (
            <div className="field">
              <span className="field-label">Your usual meals</span>
              <div className="chips wrap">
                {[...slotSaved, ...otherSaved].map((s) => (
                  <button key={s.id} className="chip" onClick={() => applySaved(s)}>{s.name}</button>
                ))}
              </div>
            </div>
          )}

          {!preset && slot === 'lunch' && isWorkDay && (
            <div className="field">
              <button className={`chip ${workLunch ? 'on' : ''}`} onClick={() => setShowLunch((v) => !v)}>
                <Icon name="briefcase" size={15} /> Catered work lunch
              </button>
              {showLunch && (
                <div className="lunch-panel">
                  <div className="seg-buttons">
                    {SIZES.map((s) => (
                      <button key={s.id} className={size === s.id ? 'on' : ''} onClick={() => setSize(s.id)}>{s.label} plate</button>
                    ))}
                  </div>
                  <div className="chips wrap">
                    {plates.map((p) => (
                      <button key={p.id} className="chip" onClick={() => choosePlate(p.text)}>{p.label}</button>
                    ))}
                  </div>
                  <div className="hint">Pick the closest plate, then edit the text to match what was served. Portions are marked as a guess for Claude to check.</div>
                </div>
              )}
            </div>
          )}

          {slot === 'drinks' && (
            <div className="field">
              <div className="chips wrap">
                <button className="chip" onClick={() => appendText(`1 ${profile.bottleName.toLowerCase()}`)}><Icon name="drop" size={14} /> {profile.bottleName}</button>
                <button className="chip" onClick={() => appendText('glass of water')}><Icon name="drop" size={14} /> Glass of water</button>
                {DRINK_PRESETS.map((d) => (
                  <button key={d.label} className="chip" onClick={() => appendText(d.text)}>{d.label}</button>
                ))}
              </div>
            </div>
          )}

          {rows.length > 0 && (
            <div className="food-items">
              {rows.map((r, i) => (
                <ItemRow
                  key={r.id}
                  row={r}
                  index={index}
                  onPick={() => setPicker(i)}
                  onGrams={(g) => updateRow(i, { grams: g })}
                  onRemove={() => removeRow(i)}
                />
              ))}
              <div className="meal-totals">
                <b>{Math.round(totals.kcal ?? 0)} kcal</b>
                <span>P {Math.round(totals.prot ?? 0)}g</span>
                <span>C {Math.round(totals.carb ?? 0)}g</span>
                <span>F {Math.round(totals.fat ?? 0)}g</span>
                <span>Fibre {Math.round(totals.fibre ?? 0)}g</span>
              </div>
            </div>
          )}

          {slot === 'lunch' && workLunch && (
            <label className="toggle"><input type="checkbox" checked={workLunch} onChange={(e) => setWorkLunch(e.target.checked)} /> Catered work lunch (portions are a guess)</label>
          )}

          {!preset && <div className="two">
            <div className="field">
              <span className="field-label">Date</span>
              <input type="date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} />
            </div>
            <div className="field">
              <span className="field-label">Note</span>
              <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Optional" />
            </div>
          </div>}

          {!preset && meal.review && (
            <div className="review-note">
              <Icon name="sparkle" size={15} />
              <div><b>Claude's review</b><p>{meal.review.note}</p></div>
            </div>
          )}

          {preset ? (
            <p className="hint">Changes apply the next time you tap this usual meal. Meals you've already logged stay as they are.</p>
          ) : saveAs === null ? (
            rows.length > 0 && <button className="btn ghost small save-usual" onClick={() => setSaveAs('')}>Save as a usual meal</button>
          ) : (
            <div className="field">
              <span className="field-label">Name for this usual meal</span>
              <input value={saveAs} onChange={(e) => setSaveAs(e.target.value)} placeholder="e.g. Usual breakfast" autoFocus />
            </div>
          )}
        </div>

        <div className="sheet-actions">
          {!isNew && (
            <button className="btn ghost danger-text" onClick={async () => {
              if (preset) {
                if (confirm(`Delete the usual meal "${preset.name}"?`)) {
                  await setSetting('savedMeals', savedMeals.filter((s) => s.id !== preset.id));
                  onClose();
                }
              } else if (confirm('Delete this meal?')) {
                await deleteMeal(meal.id);
                onClose();
              }
            }}>
              <Icon name="trash" size={16} /> Delete
            </button>
          )}
          <button className="btn primary" disabled={!canSave} onClick={save}>
            <Icon name="check" size={16} /> Save
          </button>
        </div>

        {picker !== null && index && (
          <FoodPicker
            index={index}
            profile={profile}
            initialQuery={rows[picker]?.foodId ? '' : rows[picker]?.name ?? ''}
            alternatives={rows[picker]?.alternatives ?? []}
            memory={memory}
            onPick={(f) => pickFood(picker, f)}
            onClose={() => setPicker(null)}
          />
        )}

        {labelScan && (
          <CustomFoodSheet
            initialName={labelScan.name}
            barcode={labelScan.barcode}
            intro={labelScan.intro}
            onSaved={(c) => {
              setLabelScan(null);
              addFood(customToFood(c));
              setScanMsg({ text: `Added ${c.name}. Scanning it again will find it straight away.` });
            }}
            onClose={() => setLabelScan(null)}
          />
        )}
        {scanning && (
          <BarcodeScanner
            onDetected={(code) => void onBarcode(code)}
            onClose={() => {
              setScanning(false);
              // Opened from the Scan tab and nothing added yet: there's no meal to show, so go back.
              if (startScan && isNew && rows.length === 0 && !text.trim()) onClose();
            }}
          />
        )}
      </div>
    </div>
  );
}

function ItemRow({ row, index, onPick, onGrams, onRemove }: { row: Row; index: FoodIndex | null; onPick: () => void; onGrams: (g: number) => void; onRemove: () => void }) {
  const food = row.foodId && index ? index.byId.get(row.foodId) : undefined;
  const n = itemNutrients(row, index);
  const unitLabel = food?.liquid ? 'ml' : 'g';
  const stepUnit = food ? food.units[food.unit] : 0;
  const step = stepUnit && stepUnit > 1 && stepUnit <= 700 ? stepUnit : Math.max(5, Math.round(row.grams * 0.1 / 5) * 5 || 10);
  const matched = row.confidence !== 'none';
  const chips = food ? tagChips(food.tags) : [];
  const amount = food ? describeAmount(food, row.grams) : '';
  const quick = food && matched ? quickAmounts(food) : [];
  const [draft, setDraft] = useState(String(row.grams));
  useEffect(() => setDraft(String(row.grams)), [row.grams]);

  return (
    <div className={`food-item conf-${row.confidence} ${row.estimate ? 'is-estimate' : ''}`}>
      <button className="fi-name" onClick={onPick}>
        {matched ? (
          <>
            <span>{row.name}</span>
            {row.confidence === 'weak' && <em className="fi-check">check</em>}
            {row.remembered && <em className="fi-mem" title="Same as last time you typed this">as last time</em>}
          </>
        ) : (
          <span className="fi-unmatched">Not recognised: “{row.name}”. Tap to choose</span>
        )}
        {(amount || chips.length > 0) && (
          <small>
            {amount && <b className="fi-units">{amount}</b>}
            {amount && chips.length > 0 && ' · '}
            {chips.join(' · ')}
          </small>
        )}
      </button>
      <div className="fi-row">
        <div className="fi-amt">
          <button className="icon-btn" aria-label="Less" onClick={() => onGrams(Math.max(0, Math.round(row.grams - step)))}><Icon name="minus" size={14} /></button>
          <input
            inputMode="decimal"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={() => {
              const v = parseFloat(draft);
              if (Number.isFinite(v) && v >= 0) onGrams(Math.round(v));
              else setDraft(String(row.grams));
            }}
            aria-label={`Amount in ${unitLabel}`}
          />
          <span className="fi-unit">{unitLabel}</span>
          <button className="icon-btn" aria-label="More" onClick={() => onGrams(Math.round(row.grams + step))}><Icon name="plus" size={14} /></button>
        </div>
        <span className="fi-kcal">{matched ? `${Math.round(n.kcal ?? 0)} kcal` : ''}</span>
        <button className="icon-btn danger" aria-label="Remove" onClick={onRemove}><Icon name="x" size={14} /></button>
      </div>
      {quick.length > 0 && (
        <div className="fi-quick" role="group" aria-label="Quick amounts">
          {quick.map((q) => (
            <button key={q.label} className={`chip ${Math.abs(q.grams - row.grams) <= 1 ? 'on' : ''}`} aria-pressed={Math.abs(q.grams - row.grams) <= 1} onClick={() => onGrams(q.grams)}>
              {q.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
