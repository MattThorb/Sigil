/**
 * Quick-add presets. Catered lunch plates are rough guesses on purpose: they're marked as estimates
 * so a Claude review can check them. Edit the text to match what was actually served.
 */
import type { DietPrefs, MealSlot } from '../types';

export interface PlatePreset { id: string; label: string; text: string; seafood?: boolean }

export const WORK_LUNCH_PLATES: PlatePreset[] = [
  { id: 'meat-rice', label: 'Meat, rice and veg', text: '150g chicken, 200g rice, 80g broccoli, 80g carrots, 1 tbsp olive oil' },
  { id: 'pasta', label: 'Pasta dish', text: '250g pasta, 150g bolognese, 80g side salad' },
  { id: 'curry', label: 'Curry and rice', text: '300g korma, 200g rice' },
  { id: 'roast', label: 'Roast', text: '130g roast chicken, 200g roast potatoes, 80g carrots, 80g peas, 70g gravy' },
  { id: 'salad', label: 'Salad bowl + protein', text: '120g chicken, 150g salad, 100g couscous, 50g houmous, 1 tbsp olive oil' },
  { id: 'grain', label: 'Veggie grain bowl', text: '150g quinoa, 100g chickpeas, 80g spinach, 100g sweet potato, 1 tbsp olive oil' },
  { id: 'sandwich', label: 'Sandwich or wrap', text: '1 sandwich, 1 bag crisps, 1 apple' },
  { id: 'burger', label: 'Burger and fries', text: '1 burger, 115g fries, 50g coleslaw' },
  { id: 'fish', label: 'Fish, potatoes and veg', text: '140g salmon, 175g new potatoes, 80g green beans', seafood: true },
];

export const SIZES = [
  { id: 'small', label: 'Small', mult: 0.75 },
  { id: 'regular', label: 'Regular', mult: 1 },
  { id: 'large', label: 'Large', mult: 1.3 },
] as const;

/** Scale the gram amounts in a plate's text ("150g chicken" -> "195g chicken"). */
export function scalePlate(text: string, mult: number): string {
  if (mult === 1) return text;
  return text.replace(/(\d+)g\b/g, (_, g) => `${Math.round((Number(g) * mult) / 5) * 5}g`);
}

export function platesFor(prefs: DietPrefs): PlatePreset[] {
  return WORK_LUNCH_PLATES.filter((p) => !(p.seafood && prefs.avoidSeafood));
}

export const DRINK_PRESETS: { label: string; text: string }[] = [
  { label: 'Pint of lager', text: 'pint of lager' },
  { label: 'Pint of Guinness', text: 'pint of guinness' },
  { label: 'Pint of cider', text: 'pint of cider' },
  { label: 'Glass of white', text: 'glass of white wine' },
  { label: 'Glass of red', text: 'glass of red wine' },
  { label: 'Prosecco', text: 'glass of prosecco' },
  { label: 'Vodka lemonade', text: 'vodka and lemonade' },
  { label: 'Gin and tonic', text: 'gin and tonic' },
  { label: 'Cocktail', text: 'cocktail' },
  { label: 'Shot', text: 'shot' },
];

export function slotForNow(d = new Date()): MealSlot {
  const h = d.getHours() + d.getMinutes() / 60;
  if (h >= 4.5 && h < 11) return 'breakfast';
  if (h >= 11.5 && h < 15) return 'lunch';
  if (h >= 17 && h < 22) return 'dinner';
  return 'snack';
}

export const SLOTS: { id: MealSlot; label: string }[] = [
  { id: 'breakfast', label: 'Breakfast' },
  { id: 'lunch', label: 'Lunch' },
  { id: 'dinner', label: 'Dinner' },
  { id: 'snack', label: 'Snacks' },
  { id: 'drinks', label: 'Drinks' },
];
