// Paso 1: qué se importa y de dónde (un CSV arrastrado o elegido, o celdas pegadas), con la plantilla para descargar.
import { useRef, useState } from 'react';
import * as I from '@growthfy/core/import.js';
import { KIND_NOUN, fileProblem } from '@growthfy/client/import/model.js';
import { downloadFile } from '@growthfy/ui/download.js';
import { Icon } from '../../../components/icon.tsx';
import type { ImportKind, KindCard as Card } from '../types.ts';
interface Props {
  kind: ImportKind | '';
  cards: Card[];
  error: string;
  onError: (text: string) => void;
  onKind: (k: ImportKind) => void;
  onLoad: (text: string, fileName: string, encoding: string) => void;
}

export function FileStep({ kind, cards, error, onError, onKind, onLoad }: Props) {
  const [paste, setPaste] = useState('');
  const [dragging, setDragging] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const onFile = async (file?: File | null) => {
    if (!file) return;
    onError('');
    const problem = fileProblem(file);
    if (problem) { onError(problem); return; }
    const { text, encoding } = I.decodeBytes(new Uint8Array(await file.arrayBuffer()));
    onLoad(text, file.name, encoding);
  };
  const usePaste = () => {
    if (!paste.trim()) { onError('Pegá las celdas copiadas (con la fila de encabezados).'); return; }
    onLoad(paste, 'Pegado', 'texto');
  };
  const pick = () => fileRef.current?.click();

  return (
    <div className="imp-card">
      <div className="imp-q">
        <h2 className="imp-h" id="imp-kind-title">¿Qué vas a importar?</h2>
        {!kind && <p className="small muted">Elegí uno para seguir; después subís el CSV o pegás las celdas.</p>}
      </div>
      <div className="imp-kinds" role="radiogroup" aria-labelledby="imp-kind-title">
        {cards.map(k => (
          <button type="button" key={k.id} className="imp-kind" role="radio" aria-checked={kind === k.id} disabled={!k.ok} onClick={() => onKind(k.id)}>
            <Icon name={k.icon} className="i imp-kind-ic" />
            <strong>{k.label}</strong>
            <span className="small muted">{k.ok ? k.hint : k.denied}</span>
            {!k.ok && <Icon name="lock" className="i sm imp-lock" />}
            {k.ok && <span className="imp-radio" aria-hidden="true"><Icon name="check" className="i xs" /></span>}
          </button>
        ))}
      </div>

      {kind && (
        <div className="imp-source">
          <div className={'imp-drop' + (dragging ? ' over' : '')} id="imp-file-zone" tabIndex={0} role="button" aria-label="Elegir un archivo CSV"
            onDragOver={e => { e.preventDefault(); setDragging(true); }} onDragLeave={() => setDragging(false)}
            onDrop={e => { e.preventDefault(); setDragging(false); void onFile(e.dataTransfer?.files?.[0]); }}
            onClick={pick} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(); } }}>
            <Icon name="import" />
            <strong>Arrastrá un CSV o hacé clic para elegirlo</strong>
            <span className="small muted">Separado por comas, punto y coma o tabulaciones. Excel: «Guardar como → CSV UTF-8».</span>
            <input type="file" ref={fileRef} className="sr-only" accept=".csv,.tsv,.txt,text/csv,text/plain" aria-label="Archivo CSV"
              onClick={e => e.stopPropagation()} onChange={e => { void onFile(e.target.files?.[0]); e.target.value = ''; }} />
          </div>
          <div className="field">
            <label htmlFor="imp-paste">O pegá las celdas copiadas de Google Sheets o Excel (con los encabezados)</label>
            <textarea id="imp-paste" className="textarea mono imp-paste" rows={5} value={paste} onChange={e => setPaste(e.target.value)} placeholder={'Fecha\tPersona\tProyecto\tHoras'} />
          </div>
          <div className="row wrap gap-sm">
            <button type="button" className="btn" data-size="sm" onClick={usePaste}>Usar lo pegado</button>
            <button type="button" className="btn" data-variant="outline" data-size="sm" onClick={() => downloadFile(`plantilla-${KIND_NOUN[kind]}.csv`, I.templateCsv(kind))}>
              <Icon name="download" />Descargar plantilla</button>
            {kind === 'time' && <span className="small muted">También entiende los exports de Harvest («Detailed time») y de ClickUp (tiempo registrado).</span>}
          </div>
        </div>
      )}
      {error && <div className="alert" data-variant="destructive" role="alert"><Icon name="alert" /><section><p>{error}</p></section></div>}
    </div>
  );
}
