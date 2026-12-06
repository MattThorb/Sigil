export const PATHS: Record<string, string> = {
  // area symbols (used in the tree's area hubs)
  'area-health': 'M12 19.5s-7-4.3-7-9.6A3.9 3.9 0 0 1 12 7.6a3.9 3.9 0 0 1 7 2.3c0 5.3-7 9.6-7 9.6z',
  'area-fitness': 'M7 7.5v9 M17 7.5v9 M4 10v4 M20 10v4 M7 12h10',
  'area-home': 'M4 11.5L12 4.5l8 7 M6.5 9.5V19.5h11V9.5 M10.5 19.5v-4.5h3v4.5',
  'area-career': 'M4 8.5h16v10.5H4z M9 8.5V5.5h6v3 M4 13.5h16',
  'area-finance': 'M15.5 7.6A3.4 3.4 0 0 0 9.5 9.8V18.5 M7 18.5h10 M7 13.5h6',
  'area-travel': 'M12 3.5c1 0 1.6 1 1.6 2.3v4.4l6.9 4v2l-6.9-2.1v3.7l2 1.6v1.6L12 20l-3.6 1v-1.6l2-1.6v-3.7l-6.9 2.1v-2l6.9-4V5.8c0-1.3.6-2.3 1.6-2.3z',
  'area-social': 'M9 10.5m-3 0a3 3 0 1 0 6 0a3 3 0 1 0 -6 0 M3.5 19.5a5.5 5.5 0 0 1 11 0 M15.5 7.8a2.7 2.7 0 1 1 0 5.4 M16.8 15.2a4.6 4.6 0 0 1 3.7 4.3',
  'area-entertainment': 'M4 7h16v3a2 2 0 0 0 0 4v3H4v-3a2 2 0 0 0 0-4z M14.5 7v2 M14.5 11v2 M14.5 15v2',
  'area-learning': 'M12 6.8C10 5.3 7 4.8 4 5.3v12.9c3-.5 6 0 8 1.5 2-1.5 5-2 8-1.5V5.3c-3-.5-6 0-8 1.5z M12 6.8v12.9',
  'area-tech': 'M7.5 7.5h9v9h-9z M10.5 10.5h3v3h-3z M10 4.5v3 M14 4.5v3 M10 16.5v3 M14 16.5v3 M4.5 10h3 M4.5 14h3 M16.5 10h3 M16.5 14h3',
  web: 'M12 12m-2.5 0a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0 -5 0 M12 9.5V4 M14.2 13.3l4.6 2.7 M9.8 13.3l-4.6 2.7 M12 4m-1.5 0a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0 -3 0 M19 16.5m-1.5 0a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0 -3 0 M5 16.5m-1.5 0a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0 -3 0',
  list: 'M9 6h11 M9 12h11 M9 18h11 M4.5 6h.01 M4.5 12h.01 M4.5 18h.01',
  plus: 'M12 5v14 M5 12h14',
  inbox: 'M4 13h4l1.5 3h5L16 13h4 M4 13l2.5-7h11L20 13v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1z',
  stats: 'M4 20h16 M7 16v-5 M12 16V7 M17 16v-8',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  x: 'M6 6l12 12 M18 6L6 18',
  clock: 'M12 12m-8 0a8 8 0 1 0 16 0a8 8 0 1 0 -16 0 M12 8v4l2.5 2.5',
  play: 'M8 5.5v13l10-6.5z',
  pause: 'M8 5.5v13 M16 5.5v13',
  trash: 'M5 7h14 M10 11v6 M14 11v6 M6.5 7l1 12h9l1-12 M9.5 7V4.5h5V7',
  pin: 'M12 21s-6-5.5-6-11a6 6 0 1 1 12 0c0 5.5-6 11-6 11z M12 10m-2 0a2 2 0 1 0 4 0a2 2 0 1 0 -4 0',
  search: 'M10.5 10.5m-6 0a6 6 0 1 0 12 0a6 6 0 1 0 -12 0 M15 15l5 5',
  edit: 'M4 20h4l10.5-10.5a2.1 2.1 0 0 0-4-4L4 16z M13.5 6.5l4 4',
  barcode:'M4 8V5h3 M20 8V5h-3 M4 16v3h3 M20 16v3h-3 M8 8.5v7 M10.5 8.5v7 M13 8.5v7 M16 8.5v7',
  link: 'M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1 M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1',
  undo: 'M9 14L4 9l5-5 M4 9h10a6 6 0 0 1 0 12h-3',
  fit: 'M4 9V4h5 M20 9V4h-5 M4 15v5h5 M20 15v5h-5',
  diamond: 'M12 3l8 9-8 9-8-9z',
  download: 'M12 4v11 M7.5 10.5L12 15l4.5-4.5 M5 20h14',
  food: 'M5 3v5a2 2 0 0 0 4 0V3 M7 3v5 M7 10v11 M16.5 21V3c2 1.5 3 4.5 3 8h-3',
  drop: 'M12 3.5s-6 6.5-6 11a6 6 0 0 0 12 0c0-4.5-6-11-6-11z',
  glass: 'M7 4h10l-1.2 15.2a1 1 0 0 1-1 .8H9.2a1 1 0 0 1-1-.8z M7.4 9h9.2',
  leaf: 'M5 19c0-8 5-13 14-14 0 9-5 14-13 14 M5 19l7-7',
  left: 'M15 5l-7 7 7 7',
  right: 'M9 5l7 7-7 7',
  minus: 'M5 12h14',
  info: 'M12 12m-8.5 0a8.5 8.5 0 1 0 17 0a8.5 8.5 0 1 0 -17 0 M12 11v5.5 M12 7.75v.01',
  down: 'M6 9l6 6 6-6',
  more: 'M5 12m-1 0a1 1 0 1 0 2 0a1 1 0 1 0 -2 0 M12 12m-1 0a1 1 0 1 0 2 0a1 1 0 1 0 -2 0 M19 12m-1 0a1 1 0 1 0 2 0a1 1 0 1 0 -2 0',
  gear: 'M12 12m-3 0a3 3 0 1 0 6 0a3 3 0 1 0 -6 0 M12 3v3 M12 18v3 M3 12h3 M18 12h3 M5.6 5.6l2.1 2.1 M16.3 16.3l2.1 2.1 M5.6 18.4l2.1-2.1 M16.3 7.7l2.1-2.1',
  sparkle: 'M12 4l1.8 4.6L18.5 10l-4.7 1.4L12 16l-1.8-4.6L5.5 10l4.7-1.4z',
  briefcase: 'M4 8.5h16v10.5H4z M9 8.5V5.5h6v3 M4 13.5h16',
};

/** The symbol key for an area, matched by name (custom areas without a symbol return null). */
export function areaIconKey(name: string): string | null {
  const key = 'area-' + name.trim().toLowerCase();
  return PATHS[key] ? key : null;
}

export function Icon({ name, size = 18 }: { name: string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={PATHS[name] ?? ''} />
    </svg>
  );
}
