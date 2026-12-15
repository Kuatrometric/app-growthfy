// Importaciones anteriores: qué, quién y cuándo, y «Deshacer» mientras lo importado no se haya usado.
import { useState } from 'react';
import * as I from '@growthfy/core/import.js';
import { IMPORT_MIGRATION, countsText } from '@growthfy/client/import/model.js';
import { Icon } from '../../../components/icon.tsx';
import { useFormat } from '../../../lib/format.ts';
import { missingFeature } from '../../../lib/errors.ts';
import { useImportHistory } from '../api/get-import.ts';
import { UndoDialog, type UndoTarget } from './undo-dialog.tsx';

export function ImportHistory({ hoursOn, onUndone }: { hoursOn: boolean; onUndone: (batch: string) => void }) {
  const { fmt } = useFormat();
  const history = useImportHistory(true);
  const [target, setTarget] = useState<UndoTarget | null>(null);
  if (history.isError) missingFeature(history.error, IMPORT_MIGRATION);
  const batches = history.data?.batches ?? [];
  const who = (id: string | null) => history.data?.members.find(m => m.id === id)?.name ?? '';

  return (
    <div className="imp-history">
      <h2 className="imp-h">Importaciones anteriores</h2>
      {!history.isPending && !batches.length && (
        <div className="empty-state compact bare" data-kind="never">
          <span className="ic"><Icon name="import" /></span>
          <strong>Todavía no importaste nada</strong>
          <span className="small">Lo que importes queda acá y lo podés deshacer mientras no se haya usado.</span>
        </div>
      )}
      {batches.length > 0 && (
        <ul className="imp-hist-list">
          {batches.map(b => (
            <li key={b.id} className={b.undone_at ? 'undone' : undefined}>
              <div className="grow">
                <div><strong>{(I.KIND_LABELS as Record<string, string>)[b.kind]}</strong> <span className="muted small">{b.file_name ? '· ' + b.file_name : ''}</span></div>
                <div className="small muted">{[fmt.fmtShort(fmt.dayIn(b.created_at)), who(b.created_by), countsText(b.counts) || 'sin filas'].filter(Boolean).join(' · ')}</div>
              </div>
              {b.undone_at && <span className="badge" data-variant="outline">Deshecha</span>}
              {!b.undone_at && <button type="button" className="btn" data-variant="ghost" data-size="sm" onClick={() => setTarget({ id: b.id, counts: b.counts })}>Deshacer</button>}
            </li>
          ))}
        </ul>
      )}
      <UndoDialog target={target} hoursOn={hoursOn} onClose={() => setTarget(null)} onUndone={onUndone} />
    </div>
  );
}
