// «¿Deshacer esta importación?»: borra solo lo que creó el lote, y no deshace nada si algo ya se usó.
import { useState } from 'react';
import { IMPORT_MIGRATION, countsText, undoText } from '@growthfy/client/import/model.js';
import { Dialog } from '../../../components/dialog.tsx';
import { Icon } from '../../../components/icon.tsx';
import { toast } from '../../../lib/toast.ts';
import { errorText, missingFeature } from '../../../lib/errors.ts';
import { useUndoImport } from '../api/run-import.ts';

export interface UndoTarget { id: string; counts: Record<string, number> | null }

export function UndoDialog({ target, hoursOn, onClose, onUndone }: { target: UndoTarget | null; hoursOn: boolean; onClose: () => void; onUndone: (batch: string) => void }) {
  const undo = useUndoImport();
  const [error, setError] = useState('');
  const close = () => { setError(''); onClose(); };
  const confirm = () => {
    if (!target || undo.isPending) return;
    setError('');
    undo.mutate(target.id, {
      onSuccess: deleted => {
        const text = countsText(deleted);
        toast('success', 'Importación deshecha', text ? 'Se borró: ' + text + '.' : 'No quedaba nada para borrar.');
        onUndone(target.id); close();
      },
      onError: e => { const text = missingFeature(e, IMPORT_MIGRATION) || errorText(e); setError(text); toast('error', 'No se pudo deshacer', text); },
    });
  };
  return (
    <Dialog open={!!target} onRequestClose={close} className="alert-dialog" role="alertdialog" labelledBy="imp-undo-title" describedBy="imp-undo-desc">
      <div>
        <header><h2 id="imp-undo-title">¿Deshacer esta importación?</h2>
          <p id="imp-undo-desc">{undoText(target?.counts, hoursOn)}</p></header>
        {error && <div className="alert" data-variant="destructive" role="alert"><Icon name="alert" /><section><p>{error}</p></section></div>}
        <footer>
          <button type="button" className="btn" data-variant="outline" onClick={close}>Cancelar</button>
          <button type="button" className="btn" data-variant="destructive" disabled={undo.isPending} onClick={confirm}>{undo.isPending ? 'Deshaciendo…' : 'Deshacer importación'}</button>
        </footer>
      </div>
    </Dialog>
  );
}
