// Paso 4: el avance mientras se importa y el resumen al terminar (o qué pasó si falló), con «Deshacer esta importación».
import { useState } from 'react';
import { GO_LABEL } from '@growthfy/client/import/model.js';
import { useQueryClient } from '@tanstack/react-query';
import { Icon } from '../../../components/icon.tsx';
import { useFormat } from '../../../lib/format.ts';
import { importHistoryOptions } from '../api/get-import.ts';
import type { Progress, Summary } from '../types.ts';
import { UndoDialog, type UndoTarget } from './undo-dialog.tsx';

interface Props {
  hoursOn: boolean;
  summary: Summary | null;
  progress: Progress;
  goHref: string;
  onUndone: (batch: string) => void;
  onReview: () => void;
  onReset: () => void;
}

export function RunStep({ hoursOn, summary, progress, goHref, onUndone, onReview, onReset }: Props) {
  const { fmt } = useFormat();
  const queryClient = useQueryClient();
  const [target, setTarget] = useState<UndoTarget | null>(null);
  const pct = progress.total ? Math.round((progress.done / progress.total) * 100) : 0;
  const undoCurrent = () => {
    if (!summary?.ok) return;
    const b = queryClient.getQueryData(importHistoryOptions().queryKey)?.batches.find(x => x.id === summary.batch);
    setTarget({ id: summary.batch, counts: b?.counts ?? {} });
  };

  return (
    <div className="imp-card">
      {!summary && (
        <div className="imp-progress">
          <h2 className="imp-h">Importando…</h2>
          <div className="progress" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label="Avance de la importación"><span style={{ width: pct + '%' }} /></div>
          <p className="small muted">{progress.label}</p>
          <p className="small muted">No cierres esta pestaña hasta que termine.</p>
        </div>
      )}
      {summary?.ok && (
        <div className="imp-done">
          <h2 className="imp-h"><Icon name="check" /> <span>{summary.undone ? 'Importación deshecha' : 'Importación terminada'}</span></h2>
          <ul className="imp-sum">
            <li>{fmt.plural(summary.imported, 'fila importada', 'filas importadas')}</li>
            {summary.newClients > 0 && <li>{fmt.plural(summary.newClients, 'cliente nuevo', 'clientes nuevos')}</li>}
            {summary.newProjects > 0 && <li>{fmt.plural(summary.newProjects, 'proyecto nuevo (completá su precio)', 'proyectos nuevos (completá su precio)')}</li>}
            {summary.skipped > 0 && <li>{fmt.plural(summary.skipped, 'fila salteada (ya existía)', 'filas salteadas (ya existían)')}</li>}
            {summary.errors > 0 && <li>{fmt.plural(summary.errors, 'fila con error no se importó', 'filas con error no se importaron')}</li>}
          </ul>
          <div className="row wrap gap-sm">
            {!summary.undone && <a className="btn" data-size="sm" href={goHref}>{GO_LABEL[summary.kind] || 'Ver'}</a>}
            <button type="button" className="btn" data-variant="outline" data-size="sm" onClick={onReset}>Importar otro archivo</button>
            {!summary.undone && <button type="button" className="btn" data-variant="destructive" data-size="sm" onClick={undoCurrent}>Deshacer esta importación</button>}
          </div>
        </div>
      )}
      {summary && !summary.ok && (
        <div className="imp-done">
          <div className="alert" data-variant="destructive" role="alert"><Icon name="alert" />
            <section><p><strong>{summary.rolled ? 'No se importó nada.' : 'La importación quedó a medias.'}</strong> <span>{summary.error}</span></p>
              {!summary.rolled && <p>Deshacela desde «Importaciones anteriores» antes de volver a probar.</p>}</section></div>
          <div className="row wrap gap-sm">
            <button type="button" className="btn" data-size="sm" onClick={onReview}>Volver a la revisión</button>
            <button type="button" className="btn" data-variant="outline" data-size="sm" onClick={onReset}>Empezar de nuevo</button>
          </div>
        </div>
      )}
      <UndoDialog target={target} hoursOn={hoursOn} onClose={() => setTarget(null)} onUndone={onUndone} />
    </div>
  );
}
