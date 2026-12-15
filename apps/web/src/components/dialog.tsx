// <dialog> nativo controlado por React: `open` lo abre como modal (showModal) y lo cierra. Esc y el clic en el fondo piden cerrar con onRequestClose,
// así quien lo usa decide (por ejemplo, preguntar antes de perder cambios). Las clases son las de Basecoat (drawer, alert-dialog).
import { useEffect, useRef, type ReactNode } from 'react';

interface DialogProps {
  open: boolean;
  onRequestClose: () => void;
  className: string;
  labelledBy: string;
  describedBy?: string;
  side?: 'right' | 'left';
  /** alertdialog para una confirmación: el lector de pantalla la anuncia como algo que pide respuesta. */
  role?: 'dialog' | 'alertdialog';
  children: ReactNode;
}

export function Dialog({ open, onRequestClose, className, labelledBy, describedBy, side, role, children }: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog ref={ref} className={className} role={role} data-side={side} aria-labelledby={labelledBy} aria-describedby={describedBy}
      onCancel={e => { e.preventDefault(); onRequestClose(); }}
      onClick={e => { if (e.target === e.currentTarget) onRequestClose(); }}>
      {open && children}
    </dialog>
  );
}
