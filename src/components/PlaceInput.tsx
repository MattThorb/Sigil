import { useEffect, useRef, useState } from 'react';
import type { Place } from '../types';
import { Icon } from './Icon';

interface Suggestion { name: string; detail: string; lat: number; lon: number }

let coords: { lat: number; lon: number } | null = null;
let asked = false;
function askLocation() {
  if (asked || !navigator.geolocation) return;
  asked = true;
  navigator.geolocation.getCurrentPosition(
    (p) => (coords = { lat: p.coords.latitude, lon: p.coords.longitude }),
    () => {},
    { maximumAge: 10 * 60_000, timeout: 8000 },
  );
}

/** Place name with suggestions as you type (like Apple Calendar), ranked near where you are. */
export default function PlaceInput({ value, onChange }: { value: Place | null; onChange: (p: Place | null) => void }) {
  const [text, setText] = useState(value?.name ?? '');
  const [items, setItems] = useState<Suggestion[]>([]);
  const [open, setOpen] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>();

  useEffect(() => {
    if (!open || text.trim().length < 2 || text === value?.name) {
      setItems([]);
      return;
    }
    clearTimeout(timer.current);
    timer.current = setTimeout(async () => {
      try {
        const params = new URLSearchParams({ q: text.trim() });
        if (coords) {
          params.set('lat', String(coords.lat));
          params.set('lon', String(coords.lon));
        }
        const res = await fetch(`/api/places?${params}`, { credentials: 'include' });
        if (!res.ok) return;
        const body = (await res.json()) as { places: Suggestion[] };
        setItems(body.places ?? []);
      } catch {
        setItems([]);
      }
    }, 300);
    return () => clearTimeout(timer.current);
  }, [text, open, value?.name]);

  return (
    <div className="place">
      <div className="place-input">
        <Icon name="pin" size={16} />
        <input
          value={text}
          placeholder="Add a place"
          onFocus={() => {
            setOpen(true);
            askLocation();
          }}
          onBlur={() => {
            setTimeout(() => setOpen(false), 200);
            if (text.trim() !== (value?.name ?? '')) onChange(text.trim() ? { name: text.trim() } : null);
          }}
          onChange={(e) => setText(e.target.value)}
        />
        {text && (
          <button
            className="icon-btn"
            aria-label="Clear place"
            onClick={() => {
              setText('');
              onChange(null);
            }}
          >
            <Icon name="x" size={14} />
          </button>
        )}
      </div>
      {open && items.length > 0 && (
        <div className="place-list">
          {items.map((s, i) => (
            <button
              key={i}
              className="place-item"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                setText(s.name);
                setItems([]);
                setOpen(false);
                onChange({ name: s.name, detail: s.detail, lat: s.lat, lon: s.lon });
              }}
            >
              <span>{s.name}</span>
              {s.detail && <small>{s.detail}</small>}
            </button>
          ))}
        </div>
      )}
      {value?.detail && !open && <div className="place-detail">{value.detail}</div>}
    </div>
  );
}
