import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db';
import type { CustomFood, DietProfile, SavedMeal } from '../types';
import { DEFAULT_PROFILE } from './nutrients';
import { buildIndex, type FoodIndex } from './foods';

/** Your diet profile (settings record 'dietProfile'), filled in with defaults for anything missing. */
export function useDietProfile(): DietProfile {
  return useLiveQuery(
    async () => {
      const s = await db.settings.get('dietProfile');
      const v = (s && !s.deleted ? s.value : {}) as Partial<DietProfile>;
      return { ...DEFAULT_PROFILE, ...v, prefs: { ...DEFAULT_PROFILE.prefs, ...(v.prefs ?? {}) } };
    },
    [],
    DEFAULT_PROFILE,
  );
}

export function useSavedMeals(): SavedMeal[] {
  return useLiveQuery(async () => {
    const s = await db.settings.get('savedMeals');
    return (s && !s.deleted ? (s.value as SavedMeal[]) : []) ?? [];
  }, [], []);
}

export function useCustomFoods(): CustomFood[] {
  return useLiveQuery(() => db.foods.filter((f) => !f.deleted).toArray(), [], []);
}

/** The searchable food index. null while the food data is loading (or if it failed). */
export function useFoodIndex(profile: DietProfile, enabled = true): { index: FoodIndex | null; error: string } {
  const custom = useCustomFoods();
  const [state, setState] = useState<{ index: FoodIndex | null; error: string }>({ index: null, error: '' });
  const key = `${custom.map((c) => `${c.id}:${c.updatedAt}`).join(',')}|${profile.milkFoodId}|${profile.bottleMl}|${profile.bottleName}`;

  useEffect(() => {
    if (!enabled) return;
    let live = true;
    buildIndex(custom, profile)
      .then((index) => live && setState({ index, error: '' }))
      .catch((e: Error) => live && setState((s) => ({ index: s.index, error: e.message })));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, enabled]);

  return state;
}
