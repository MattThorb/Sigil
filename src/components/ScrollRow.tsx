import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';

/** A sideways-scrolling row of chips that fades the edge where more are hidden, so it's clear it scrolls. */
export default function ScrollRow({ className, children }: { className: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [fade, setFade] = useState({ l: false, r: false });

  const measure = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    const l = el.scrollLeft > 4;
    const r = el.scrollLeft + el.clientWidth < el.scrollWidth - 4;
    setFade((f) => (f.l === l && f.r === r ? f : { l, r }));
  }, []);

  useEffect(() => {
    measure();
    const el = ref.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [measure]);
  // Chips change (suggestions while typing): re-check after they render.
  useEffect(() => {
    measure();
  });

  return (
    <div ref={ref} className={`${className} scroll-row ${fade.l ? 'fade-l' : ''} ${fade.r ? 'fade-r' : ''}`} onScroll={measure}>
      {children}
    </div>
  );
}
