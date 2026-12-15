// Paso 2: qué columna de la planilla va en cada dato, formato de fechas y números, y si se crean clientes o proyectos que faltan.
import * as I from '@growthfy/core/import.js';
import { DELIMITER_TEXT, dateHelp, sampleOf, timeAreMine, unmappedHeaders } from '@growthfy/client/import/model.js';
import { Icon } from '../../../components/icon.tsx';
import { useFormat } from '../../../lib/format.ts';
import type { DateOrder, ImportKind, Sheet } from '../types.ts';
import type { Options } from './import-page.tsx';

interface Field { key: string; label: string; required?: boolean }
interface Props {
  kind: ImportKind;
  sheet: Sheet;
  options: Options;
  error: string;
  loadingCtx: boolean;
  canCreateClients: boolean;
  canCreateProjects: boolean;
  onMap: (key: string, value: string) => void;
  onOptions: (patch: Partial<Options>) => void;
  onBack: () => void;
  onNext: () => void;
}

export function MapStep({ kind, sheet, options, error, loadingCtx, canCreateClients, canCreateProjects, onMap, onOptions, onBack, onNext }: Props) {
  const { fmt } = useFormat();
  const fields = ((I.FIELDS as Record<string, Field[]>)[kind] ?? []);
  const missing = I.missingRequired(kind, sheet.map) as string[];
  const unmapped = unmappedHeaders(sheet.headers, sheet.map) as string[];
  const help = dateHelp(sheet.dateInfo);
  const preset = sheet.preset ? (I.PRESETS as Record<string, { label: string }>)[sheet.preset]?.label : '';

  return (
    <div className="imp-card">
      <div className="imp-file-line">
        <h2 className="imp-h">Columnas</h2>
        <span className="small muted">{sheet.fileName + ' · ' + fmt.plural(sheet.rows.length, 'fila', 'filas') + ' · ' + (DELIMITER_TEXT[sheet.delimiter as keyof typeof DELIMITER_TEXT] || sheet.delimiter) + (sheet.encoding ? ' · ' + sheet.encoding : '')}</span>
        {preset && <span className="badge" data-variant="secondary">{'Export de ' + preset}</span>}
      </div>
      <p className="small muted">Elegí qué columna de tu planilla va en cada dato. Las que reconocimos ya están elegidas.</p>
      <div className="imp-map">
        {fields.map(f => (
          <div className="imp-map-row" key={f.key}>
            <label htmlFor={'imp-f-' + f.key}><span>{f.label}</span> {f.required && <span className="badge" data-variant="outline">obligatorio</span>}</label>
            <select className="select" id={'imp-f-' + f.key} value={sheet.map[f.key] ?? ''} onChange={e => onMap(f.key, e.target.value)}
              aria-invalid={f.required && sheet.map[f.key] == null ? true : undefined}>
              <option value="">— No importar —</option>
              {sheet.headers.map((h, i) => <option key={i} value={i}>{h}</option>)}
            </select>
            <span className="small muted imp-sample">{sampleOf(sheet.rows, sheet.map, f.key)}</span>
          </div>
        ))}
      </div>
      {unmapped.length > 0 && <p className="small muted">Columnas que no se importan: {unmapped.join(', ')}.</p>}

      <div className="imp-options">
        <div className="field">
          <label htmlFor="imp-dates">Formato de las fechas</label>
          <select id="imp-dates" className="select" value={options.dateOrder} onChange={e => onOptions({ dateOrder: e.target.value as DateOrder })}>
            <option value="dmy">día/mes/año (31/12/2026)</option>
            <option value="mdy">mes/día/año (12/31/2026)</option>
            <option value="ymd">año-mes-día (2026-12-31)</option>
          </select>
        </div>
        <div className="field">
          <label htmlFor="imp-nums">Números</label>
          <select id="imp-nums" className="select" value={options.numberStyle} onChange={e => onOptions({ numberStyle: e.target.value })}>
            <option value="">Detectar solo</option>
            <option value="es">1.234,56 (coma decimal)</option>
            <option value="en">1,234.56 (punto decimal)</option>
          </select>
        </div>
        {kind !== 'clients' && canCreateClients && (
          <label className="row gap-sm small"><input type="checkbox" className="input" checked={options.createClients} onChange={e => onOptions({ createClients: e.target.checked })} /> Crear los clientes que faltan</label>
        )}
        {kind === 'time' && canCreateProjects && (
          <label className="row gap-sm small"><input type="checkbox" className="input" checked={options.createProjects} onChange={e => onOptions({ createProjects: e.target.checked })} /> Crear los proyectos que faltan (puntuales, sin precio)</label>
        )}
      </div>
      {help && <div className="alert" data-variant="warning"><Icon name="alert" /><section><p>{help}</p></section></div>}
      {timeAreMine(kind, sheet.map) && <div className="alert"><Icon name="user" /><section><p>No hay columna de persona: todas las horas se cargan a tu nombre.</p></section></div>}
      {error && <div className="alert" data-variant="destructive" role="alert"><Icon name="alert" /><section><p>{error}</p></section></div>}
      <div className="imp-foot">
        <button type="button" className="btn" data-variant="outline" onClick={onBack}>Volver</button>
        {missing.length > 0 && <span className="form-summary muted">{'Falta elegir: ' + missing.join(', ')}</span>}
        {!missing.length && loadingCtx && <span className="form-summary muted">Leyendo tus datos actuales…</span>}
        <button type="button" className="btn" onClick={onNext}>Revisar filas</button>
      </div>
    </div>
  );
}
