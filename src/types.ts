export type Category = 'need_do' | 'want_do' | 'need_buy' | 'want_buy';
export type Tier = 'common' | 'rare' | 'epic' | 'legendary' | 'mythic';
export type Period = 'day' | 'week' | 'month';

export const CATEGORIES: { id: Category; label: string; short: string }[] = [
  { id: 'need_do', label: 'Need to do', short: 'Need do' },
  { id: 'want_do', label: 'Want to do', short: 'Want do' },
  { id: 'need_buy', label: 'Need to buy', short: 'Need buy' },
  { id: 'want_buy', label: 'Want to buy', short: 'Want buy' },
];

export const TIERS: { id: Tier; label: string; xp: number; color: string }[] = [
  { id: 'common', label: 'Common', xp: 25, color: '#c8c2b4' },
  { id: 'rare', label: 'Rare', xp: 50, color: '#f2d36b' },
  { id: 'epic', label: 'Epic', xp: 100, color: '#b39cf2' },
  { id: 'legendary', label: 'Legendary', xp: 175, color: '#f0973a' },
  { id: 'mythic', label: 'Mythic', xp: 300, color: '#f26a5a' },
];

export const IMPORTANCE = ['Low', 'Normal', 'High', 'Critical'] as const;

export interface Subtask { id: string; title: string; done: boolean; doneAt: number | null }
export interface Place { name: string; detail?: string; lat?: number; lon?: number }
export interface Recurrence { period: Period; target: number }

export interface Task {
  id: string;
  title: string;
  notes: string;
  /** null = still in the Inbox (holding area) */
  category: Category | null;
  areaId: string | null;
  tags: string[];
  cost: number | null;
  estMinutes: number | null;
  dueDate: string | null; // YYYY-MM-DD
  importance: 1 | 2 | 3 | 4;
  link: string;
  location: Place | null;
  keystone: Tier | null;
  recurrence: Recurrence | null;
  subtasks: Subtask[];
  status: 'open' | 'done';
  completedAt: number | null;
  completionNote: string;
  timeSpentMs: number;
  timerStartedAt: number | null;
  createdAt: number;
  updatedAt: number;
  deleted: boolean;
  dirty: 0 | 1;
}

export interface Area { id: string; name: string; order: number; updatedAt: number; deleted: boolean; dirty: 0 | 1 }

export interface Setting { id: string; value: unknown; updatedAt: number; deleted: boolean; dirty: 0 | 1 }

// ---------- food ----------

/** Nutrient amounts. Keys and units are defined in src/food/nutrients.ts. */
export type Nutrients = Partial<Record<string, number>>;

/** 'supplement' is the daily vitamin tick: not shown as a meal section. */
export type MealSlot = 'breakfast' | 'lunch' | 'dinner' | 'snack' | 'drinks' | 'supplement';

export interface MealItem {
  id: string;
  /** What was typed for this item, e.g. "2 slices gf toast" */
  text: string;
  /** Food in the database (CoFID code, catalogue id or custom food id). null = not matched yet. */
  foodId: string | null;
  /** Display name, kept so the meal still reads well if the food database changes */
  name: string;
  /** Amount in grams (or ml for drinks) */
  grams: number;
  /** Nutrients per 100 g/ml when they don't come from the database (e.g. a Claude review estimate) */
  per100?: Nutrients;
  /** A rough guess (catered lunches, unusual portions); Claude reviews these first */
  estimate?: boolean;
}

export interface MealReview { at: number; note: string; by: 'claude' }

export interface Meal {
  id: string;
  date: string; // YYYY-MM-DD
  slot: MealSlot;
  /** Original text as typed */
  text: string;
  /** The usual meal's name when it was logged from one ("Chicken & Rice"); shown instead of the text */
  name?: string;
  items: MealItem[];
  note: string;
  /** Catered work lunch (portions are a guess) */
  workLunch: boolean;
  /** Set when Claude has checked this meal */
  review: MealReview | null;
  createdAt: number;
  updatedAt: number;
  deleted: boolean;
  dirty: 0 | 1;
}

/** A food added by hand (e.g. from a packet label) or by a Claude review. Values are per 100 g/ml. */
export interface CustomFood {
  id: string;
  name: string;
  aliases: string[];
  per100: Nutrients;
  /** Typical serving in g/ml */
  serving: number;
  servingLabel: string;
  liquid: boolean;
  /** Bit flags from FOOD_TAGS in src/food/tags.ts; null = work them out from the name */
  tags: number | null;
  /** EAN/UPC barcode, when the food came from a scan */
  barcode?: string;
  /** Whole pack in g/ml, when known (so "half a pack" works) */
  pack?: number;
  /** Where the values came from */
  source?: 'label' | 'openfoodfacts';
  updatedAt: number;
  deleted: boolean;
  dirty: 0 | 1;
}

export interface DietPrefs {
  avoidSpicy: boolean;
  avoidSeafood: boolean;
  avoidGarlicOnion: boolean;
  /** Gluten meals a week that are fine (gluten-free preferred otherwise) */
  glutenPerWeek: number;
  avoidLactose: boolean;
  cheeseOk: boolean;
}

export interface DietProfile {
  age: number;
  heightCm: number;
  weightKg: number;
  sex: 'male' | 'female';
  /** 1.2 sedentary, 1.375 light, 1.55 moderate, 1.725 very active */
  activity: number;
  goal: 'maintain' | 'lose' | 'gain';
  /** g protein per kg body weight */
  proteinPerKg: number;
  prefs: DietPrefs;
  /** Usual water bottle size in ml (21 oz Hydro Flask = 621 ml) */
  bottleMl: number;
  bottleName: string;
  /** Which food "milk" means, and how much goes on cereal / in a coffee */
  milkFoodId: string;
  cerealMilkMl: number;
  drinkMilkMl: number;
  /** Days with catered lunches at work (0 = Monday) */
  workLunchDays: number[];
  /** Daily supplement to tick off (a food id, e.g. 'boots-az'), or '' for none */
  supplementId: string;
}

export interface SavedMeal { id: string; name: string; slot: MealSlot; text: string; items: MealItem[] }

export type EventType =
  | 'create' | 'edit' | 'delete' | 'complete' | 'uncomplete' | 'checkin' | 'uncheckin'
  | 'subtask_done' | 'subtask_undone' | 'timer_start' | 'timer_stop';

export interface SigilEvent {
  id: string;
  taskId: string | null;
  type: EventType;
  at: number;
  xp: number;
  data?: Record<string, unknown>;
  synced: 0 | 1;
}
