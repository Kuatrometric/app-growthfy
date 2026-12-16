// Piezas que repiten las pestañas de Reportes: la tarjeta de KPI, el encabezado ordenable, el botón CSV y el tooltip de los gráficos.
import type { ReactNode } from 'react';
import { esc, toCsv } from '@growthfy/core/text.js';
import { downloadFile } from '@growthfy/ui/download.js';
import { Icon } from '../../../components/icon.tsx';
import { toast } from '../../../lib/toast.ts';
import type { ReportsView } from './view.ts';

/** Cifra en tres partes (moneda, número, unidad), como figParts. */
export function Fig({ view, text }: { view: ReportsView; text: string }) {
  const [cur, value, unit] = view.fmt.figParts(text) as string[];
  return <><span className="cur">{cur}</span><span>{value}</span><span className="unit">{unit}</span></>;
}

export function RpKpi({ label, value, foot, className = '' }: { label: ReactNode; value: ReactNode; foot?: ReactNode; className?: string }) {
  return <div className={'rp-kpi ' + className}><span className="rp-kpi-label">{label}</span>{value}{foot}</div>;
}

export function Help({ name, text }: { name: string; text: string }) {
  return <span className="rp-help" tabIndex={0} role="button" aria-label={`Qué es ${name}: ${text}`} title={text}>?</span>;
}

export interface Sort { key: string; dir: number }
/** Encabezado de columna que ordena: un toque cambia el sentido; otra columna arranca de mayor a menor (el nombre, de la A a la Z). */
export function SortTh({ sort, k, onSort, children, num = true }: { sort: Sort; k: string; onSort: (s: Sort) => void; children: ReactNode; num?: boolean }) {
  const on = sort.key === k;
  return (
    <th scope="col" className={num ? 'num' : undefined} aria-sort={on ? (sort.dir > 0 ? 'ascending' : 'descending') : 'none'}>
      <button type="button" onClick={() => onSort(on ? { key: k, dir: -sort.dir } : { key: k, dir: k === 'name' ? 1 : -1 })}>
        {children} <span aria-hidden="true">{on ? (sort.dir > 0 ? '↑' : '↓') : ''}</span></button>
    </th>
  );
}

export function CsvButton({ onClick, disabled }: { onClick: () => void; disabled?: boolean }) {
  return <button type="button" className="btn" data-variant="outline" data-size="sm" onClick={onClick} disabled={disabled}><Icon name="download" />CSV</button>;
}

/** Descarga un CSV con el rango en el nombre (reporte_ingresos_2026-07_2026-12.csv). */
export function download(view: ReportsView, name: string, header: string[], rows: unknown[][]) {
  if (!rows.length) { toast('info', 'No hay datos para exportar', 'Cambiá el rango.'); return; }
  const r = view.range;
  downloadFile(`${name}_${r.from.slice(0, 7)}_${r.to.slice(0, 7)}.csv`, toCsv(header, rows));
  toast('success', 'CSV descargado', view.fmt.plural(rows.length, 'fila', 'filas'));
}

/** Una fila del tooltip: color, nombre y valor (HTML escapado: lo pinta charts.js). */
export const tipRow = (color: string, label: string, value: string) => `<div><i style="background:${color}"></i>${esc(label)} <b>${esc(value)}</b></div>`;
export { esc };

/** Aviso de error con «Reintentar». */
export function ErrorAlert({ title, text, onRetry }: { title: string; text: string; onRetry: () => void }) {
  return (
    <div className="alert" data-variant="destructive" role="alert"><Icon name="alert" />
      <section><p><strong>{title}</strong> <span>{text}</span></p>
        <button type="button" className="btn" data-variant="outline" data-size="xs" onClick={onRetry}>Reintentar</button></section></div>
  );
}
