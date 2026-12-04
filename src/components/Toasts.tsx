import { useEffect, useState } from 'react';
import { onXp } from '../db';

interface Toast { id: number; kind: 'xp' | 'keystone' | 'level' | 'info'; text: string; sub?: string }
let push: (t: Omit<Toast, 'id'>) => void = () => {};
export function pushToast(t: Omit<Toast, 'id'>) {
  push(t);
}

let seq = 0;
export default function Toasts() {
  const [items, setItems] = useState<Toast[]>([]);

  useEffect(() => {
    push = (t) => {
      const id = ++seq;
      setItems((cur) => [...cur.slice(-3), { ...t, id }]);
      setTimeout(() => setItems((cur) => cur.filter((x) => x.id !== id)), t.kind === 'level' || t.kind === 'keystone' ? 3600 : 2200);
    };
    const off = onXp((xp, label, kind) =>
      push({ kind: kind === 'keystone' ? 'keystone' : 'xp', text: `+${xp} XP`, sub: label }),
    );
    return () => {
      off();
    };
  }, []);

  return (
    <div className="toasts" aria-live="polite">
      {items.map((t) => (
        <div key={t.id} className={`toast t-${t.kind}`}>
          {t.kind === 'level' && <div className="toast-kicker">Level up</div>}
          {t.kind === 'keystone' && <div className="toast-kicker">Keystone unlocked</div>}
          <div className="toast-text">{t.text}</div>
          {t.sub && <div className="toast-sub">{t.sub}</div>}
        </div>
      ))}
    </div>
  );
}
