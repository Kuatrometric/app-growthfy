// Paso 3: cuántas filas están listas, con error, crean algo nuevo o se saltean, y el detalle de cada una.
import { toCsv } from '@growthfy/core/text.js';
import { DATE_ORDER_TEXT, createsText, reviewRows, rowBadge } from '@growthfy/client/import/model.js';
import { downloadFile } from '@growthfy/ui/download.js';
import { Icon } from '../../../components/icon.tsx';
import { useFormat } from '../../../lib/format.ts';
import type { ReviewFilter, ReviewResult, ReviewRow, Sheet } from '../types.ts';

interface Props {
  result: ReviewResult;
  sheet: Sheet;
  filter: ReviewFilter;
  busy: boolean;
  onFilter: (f: ReviewFilter) => void;
  onBack: () => void;
  onRun: () => void;
}

export function ReviewStep({ result, sheet, filter, busy, onFilter, onBack, onRun }: Props) {
  const { fmt } = useFormat();
  const num = (n: number) => fmt.num(n, 0);
  const { shown, total } = reviewRows(result, filter) as { shown: ReviewRow[]; total: number };
  const ok = result.counts.ok;
  const creates = createsText(result, fmt.plural);
  const downloadErrors = () => {
    const rows = result.rows.filter(r => r.status === 'error');
    downloadFile('filas-con-error.csv', toCsv(['Fila', 'Errores', ...sheet.headers], rows.map(r => [r.line, r.errors.join(' · '), ...(sheet.rows[r.line - 2] ?? [])])));
  };
  const stat = (id: ReviewFilter, icon: string, label: string, value: number, foot: string, neg = false) => (
    <button type="button" className="stat" aria-pressed={filter === id} onClick={() => onFilter(id)}>
      <span className="stat-label"><Icon name={icon} className="i sm" />{label}</span>
      <span className={'stat-value' + (neg ? ' neg' : '')}>{num(value)}</span><span className="stat-foot">{foot}</span>
    </button>
  );

  return (
    <div className="imp-card">
      <h2 className="imp-h">Revisión</h2>
      <div className="stats imp-stats">
        {stat('ok', 'check', 'Listas', result.counts.ok, 'se importan')}
        {stat('error', 'alert', 'Con error', result.counts.error, 'no se importan', result.counts.error > 0)}
        {stat('creates', 'plus', 'Crean cosas nuevas', result.counts.creates, creates || 'nada nuevo')}
        {stat('skip', 'minus', 'Salteadas', result.counts.skip, 'ya existen')}
      </div>
      <div className="row wrap gap-sm imp-review-bar">
        <button type="button" className="btn" data-variant="ghost" data-size="sm" aria-pressed={filter === 'all'} onClick={() => onFilter('all')}>{'Ver todas (' + num(result.rows.length) + ')'}</button>
        <span className="small muted">{'Fechas leídas como ' + (DATE_ORDER_TEXT[result.dateOrder] || '') + '.'}</span>
        {result.counts.error > 0 && <button type="button" className="btn" data-variant="outline" data-size="sm" onClick={downloadErrors}><Icon name="download" />Descargar filas con error</button>}
      </div>
      <div className="list-wrap">
        <table className="tbl imp-table">
          <thead><tr><th className="num">Fila</th><th>Estado</th><th>Qué se importa</th><th>Detalle</th></tr></thead>
          <tbody>
            {shown.map(r => {
              const [text, variant] = rowBadge(r);
              return (
                <tr key={r.line} className={'st-' + r.status}>
                  <td className="num tnum">{r.line}</td>
                  <td><span className="badge" data-variant={variant}>{text}</span></td>
                  <td className="imp-label">{r.label || '—'}</td>
                  <td className="imp-msgs">
                    {r.errors.map((e, i) => <div key={'e' + i} className="imp-err">{'Fila ' + r.line + ': ' + e}</div>)}
                    {r.warnings.map((w, i) => <div key={'w' + i} className="muted">{w}</div>)}
                    {r.creates.map((c, i) => <div key={'c' + i} className="muted">{'Crea el ' + c}</div>)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {!shown.length && (
          <div className="empty-state compact" data-kind="filter"><strong>No hay filas en este grupo</strong>
            <button type="button" className="btn" data-variant="outline" data-size="sm" onClick={() => onFilter('all')}>Ver todas</button></div>
        )}
      </div>
      {total > shown.length && <p className="small muted">{'Se muestran las primeras ' + shown.length + ' de ' + num(total) + '.'}</p>}
      <div className="imp-foot">
        <button type="button" className="btn" data-variant="outline" onClick={onBack}>Volver a columnas</button>
        {!ok && <span className="form-summary muted">No hay filas listas para importar: corregí la planilla o las columnas.</span>}
        {ok > 0 && result.counts.error > 0 && <span className="form-summary muted">Las filas con error no se importan.</span>}
        <button type="button" className="btn" disabled={!ok || busy} onClick={onRun}>{'Importar ' + fmt.plural(ok, 'fila', 'filas')}</button>
      </div>
    </div>
  );
}
