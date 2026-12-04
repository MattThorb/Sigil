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
