const PATHS: Record<string, string> = {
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
  link: 'M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1 M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1',
  undo: 'M9 14L4 9l5-5 M4 9h10a6 6 0 0 1 0 12h-3',
  fit: 'M4 9V4h5 M20 9V4h-5 M4 15v5h5 M20 15v5h-5',
  diamond: 'M12 3l8 9-8 9-8-9z',
  download: 'M12 4v11 M7.5 10.5L12 15l4.5-4.5 M5 20h14',
};

export function Icon({ name, size = 18 }: { name: string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={PATHS[name] ?? ''} />
    </svg>
  );
}
