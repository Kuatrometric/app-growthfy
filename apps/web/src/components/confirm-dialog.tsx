// Confirmación de una acción (eliminar, descartar cambios): alert-dialog de Basecoat con dos botones.
import type { ReactNode } from 'react';
import { Dialog } from './dialog.tsx';

interface ConfirmDialogProps {
  id: string;
  open: boolean;
  title: string;
  children: ReactNode;
  confirm: string;
  cancel?: string;
  busy?: boolean;
  busyText?: string;
  destructive?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({ id, open, title, children, confirm, cancel = 'Cancelar', busy = false, busyText, destructive = false, onConfirm, onCancel }: ConfirmDialogProps) {
  return (
    <Dialog open={open} onRequestClose={onCancel} className="alert-dialog" role="alertdialog" labelledBy={id + '-title'} describedBy={id + '-desc'}>
      <div>
        <header>
          <h2 id={id + '-title'}>{title}</h2>
          <p id={id + '-desc'}>{children}</p>
        </header>
        <footer>
          <button type="button" className="btn" data-variant="outline" onClick={onCancel}>{cancel}</button>
          <button type="button" className="btn" data-variant={destructive ? 'destructive' : undefined} disabled={busy} onClick={onConfirm}>{busy && busyText ? busyText : confirm}</button>
        </footer>
      </div>
    </Dialog>
  );
}
