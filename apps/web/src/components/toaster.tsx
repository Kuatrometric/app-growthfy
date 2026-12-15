// Pinta los avisos de lib/toast.ts con el markup del toaster de Basecoat (.toaster > .toast > .toast-content) y los estilos de packages/ui.
// Cada aviso se cierra solo después de su duración; con el mouse encima se pausan todos, como en la app de Alpine.
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { closeToast, removeToast, toastStore, type Toast } from '../lib/toast.ts';
import { Icon } from './icon.tsx';

const ICON: Record<Toast['category'], string> = { success: 'circle-check', error: 'circle-x', info: 'info', warning: 'alert' };
const LEAVE_MS = 400;   // si no llega transitionend (sin animaciones), se saca igual

function ToastItem({ t, paused }: { t: Toast; paused: boolean }) {
  const left = useRef(t.duration);

  useEffect(() => {
    if (t.closing) { const id = setTimeout(() => removeToast(t.id), LEAVE_MS); return () => clearTimeout(id); }
    if (paused) return;
    const begin = Date.now();
    const id = setTimeout(() => closeToast(t.id), Math.max(0, left.current));
    return () => { clearTimeout(id); left.current -= Date.now() - begin; };
  }, [t.id, t.closing, paused]);

  return (
    <div className="toast" role={t.category === 'error' ? 'alert' : 'status'} aria-atomic="true" data-category={t.category} aria-hidden={t.closing || undefined}
      onTransitionEnd={() => { if (t.closing) removeToast(t.id); }}>
      <div className="toast-content">
        <Icon name={ICON[t.category]} />
        <section>
          <h2>{t.title}</h2>
          {t.description && <p>{t.description}</p>}
        </section>
      </div>
    </div>
  );
}

export function Toaster() {
  const toasts = useSyncExternalStore(toastStore.subscribe, toastStore.getSnapshot);
  const [paused, setPaused] = useState(false);
  return (
    <div className="toaster" data-align="end" onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}>
      {toasts.map(t => <ToastItem key={t.id} t={t} paused={paused} />)}
    </div>
  );
}
