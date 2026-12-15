// Importar datos: clientes, proyectos, horas y facturas desde planillas (CSV o pegado desde Google Sheets / Excel), con presets de Harvest y ClickUp.
// Pasos: archivo → columnas → revisión → importar → resumen (con «Deshacer»). La misma pantalla que apps/app/features/import/;
// la lógica vive en packages/core/src/import.js (parseo y validación) y packages/client/src/import/model.js (lo que comparten las dos).
import { useState } from 'react';
import '@growthfy/ui/import.css';
import { useQueryClient } from '@tanstack/react-query';
import * as I from '@growthfy/core/import.js';
import * as M from '@growthfy/client/import/model.js';
import { ModulePage } from '../../../components/module-page.tsx';
import { PageHeader } from '../../../components/page-header.tsx';
import { Icon } from '../../../components/icon.tsx';
import { useFormat } from '../../../lib/format.ts';
import { useCurrentSession } from '../../../lib/session-context.ts';
import { toast } from '../../../lib/toast.ts';
import { screenHref } from '../../../lib/screens.ts';
import { errorText } from '../../../lib/errors.ts';
import { importContextOptions, useImportContext } from '../api/get-import.ts';
import { useRunImport } from '../api/run-import.ts';
import type { DateInfo, DateOrder, ImportKind, KindCard, Progress, ReviewFilter, ReviewResult, Sheet, SheetRead, Summary } from '../types.ts';
import { FileStep } from './file-step.tsx';
import { MapStep } from './map-step.tsx';
import { ReviewStep } from './review-step.tsx';
import { RunStep } from './run-step.tsx';
import { ImportHistory } from './import-history.tsx';

type Step = 'file' | 'map' | 'review' | 'run';
export interface Options { dateOrder: DateOrder; numberStyle: string; createClients: boolean; createProjects: boolean }
const OPTIONS: Options = { dateOrder: 'dmy', numberStyle: '', createClients: true, createProjects: false };

export function ImportPage({ initialKind = '' }: { initialKind?: string }) {
  const session = useCurrentSession();
  const { fmt } = useFormat();
  const queryClient = useQueryClient();
  const has = (p: string) => session.has(p);
  const hoursOn = session.hoursOn !== false;
  const offered = M.importKinds(hoursOn) as ImportKind[];
  const can = (k: string) => M.canImport(k, has) as boolean;
  const anyKind = offered.some(can);
  const startKind = (offered as string[]).includes(initialKind) && can(initialKind) ? (initialKind as ImportKind) : '';

  const [step, setStep] = useState<Step>('file');
  const [kind, setKind] = useState<ImportKind | ''>(startKind);
  const [error, setError] = useState('');
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const [options, setOptions] = useState<Options>(OPTIONS);
  const [result, setResult] = useState<ReviewResult | null>(null);
  const [filter, setFilter] = useState<ReviewFilter>('all');
  const [progress, setProgress] = useState<Progress>({ done: 0, total: 0, label: '' });
  const [summary, setSummary] = useState<Summary | null>(null);
  const ctx = useImportContext(kind, step !== 'file');
  const run = useRunImport();

  const reset = () => { setStep('file'); setError(''); setSheet(null); setOptions(OPTIONS); setResult(null); setFilter('all'); setSummary(null); setProgress({ done: 0, total: 0, label: '' }); };
  const num = (n: number, max?: number) => fmt.num(n, max);

  const load = (text: string, fileName: string, encoding: string) => {
    const t = M.readSheet(kind, text, num) as SheetRead;
    if (t.error !== undefined) { setError(t.error); return; }
    setSheet({ fileName, encoding, headers: t.headers, rows: t.rows, delimiter: t.delimiter, preset: t.preset, map: t.map, dateInfo: t.dateInfo });
    setOptions(o => ({ ...o, dateOrder: t.dateInfo.order }));
    setError('');
    setStep('map');
    void queryClient.prefetchQuery(importContextOptions(kind as ImportKind)).catch(() => undefined);
  };

  const build = (s: Sheet, o: Options): ReviewResult | null => {
    if (!ctx.data || !kind) return null;
    return M.buildReview({ kind, headers: s.headers, rows: s.rows, map: s.map, ctx: ctx.data, session, ...o, preset: s.preset }) as ReviewResult;
  };
  const toReview = () => {
    if (!sheet) return;
    const missing = I.missingRequired(kind, sheet.map) as string[];
    if (missing.length) { setError('Falta elegir la columna de: ' + missing.join(', ') + '.'); return; }
    if (ctx.isError) { setError(errorText(ctx.error)); toast('error', 'No se pudieron leer los datos actuales', errorText(ctx.error)); return; }
    const r = build(sheet, options);
    if (!r) { setError('Todavía estamos leyendo tus datos actuales. Probá de nuevo en un segundo.'); return; }
    setError(''); setResult(r); setFilter(r.counts.error ? 'error' : 'all'); setStep('review');
  };
  const changeOptions = (patch: Partial<Options>) => {
    const next = { ...options, ...patch };
    setOptions(next);
    if (step === 'review' && sheet) { const r = build(sheet, next); if (r) setResult(r); }
  };

  const start = () => {
    if (!result || run.isPending || !kind || !sheet) return;
    setStep('run'); setSummary(null); setError('');
    run.mutate({ kind, result, fileName: sheet.fileName, today: session.today as string, num, onProgress: setProgress }, {
      onSuccess: s => {
        setSummary(s);
        if (s.ok) toast('success', 'Importación terminada', fmt.plural(s.imported, 'fila importada', 'filas importadas'));
        else toast('error', s.rolled ? 'No se importó nada' : 'La importación quedó a medias', s.error);
      },
    });
  };

  return (
    <ModulePage id="import" className="imp-page">
      <PageHeader title="Importar datos" description={M.headText(hoursOn)}>
        {step !== 'file' && !run.isPending && <button type="button" className="btn" data-variant="outline" data-size="sm" onClick={reset}>Empezar de nuevo</button>}
      </PageHeader>

      {!anyKind ? (
        <div className="empty-state" data-kind="denied">
          <span className="ic"><Icon name="lock" /></span>
          <strong>No tenés permiso para importar datos</strong>
          <span className="small">{M.deniedHint(offered)}</span>
        </div>
      ) : (
        <div className="imp-main">
          <ol className="imp-steps" aria-label="Pasos de la importación">
            {(M.STEPS as [Step, string][]).map(([id, label], i) => {
              const at = (M.STEPS as [Step, string][]).findIndex(s => s[0] === step);
              return (
                <li key={id} className={[step === id ? 'on' : '', at > i ? 'done' : ''].filter(Boolean).join(' ') || undefined} aria-current={step === id ? 'step' : undefined}>
                  <span className="imp-dot">{at > i ? <Icon name="check" className="i xs" /> : <span>{i + 1}</span>}</span><span>{label}</span>
                </li>
              );
            })}
          </ol>

          {step === 'file' && (
            <FileStep kind={kind} cards={M.kindCards(hoursOn, has) as KindCard[]} error={error} onError={setError}
              onKind={k => { if ((offered as string[]).includes(k) && can(k)) { setKind(k); setError(''); } }} onLoad={load} />
          )}
          {step === 'map' && sheet && kind && (
            <MapStep kind={kind} sheet={sheet} options={options} error={error} loadingCtx={ctx.isPending}
              canCreateClients={session.has('clientes:manage')} canCreateProjects={session.has('proyectos:manage')}
              onMap={(key, v) => setSheet(s => {
                if (!s) return s;
                const map = M.setColumn(s.map, key, v);
                const info = I.dateOrderFor(kind, s.rows, map, s.preset as never) as DateInfo;
                if (!info.ambiguous) setOptions(o => ({ ...o, dateOrder: info.order }));
                return { ...s, map, dateInfo: info };
              })}
              onOptions={changeOptions} onBack={() => { setStep('file'); setError(''); }} onNext={toReview} />
          )}
          {step === 'review' && result && sheet && (
            <ReviewStep result={result} sheet={sheet} filter={filter} busy={run.isPending}
              onFilter={setFilter} onBack={() => setStep('map')} onRun={start} />
          )}
          {step === 'run' && (
            <RunStep hoursOn={hoursOn} summary={summary} progress={progress}
              goHref={summary?.ok ? screenHref(M.GO_SCREEN[summary.kind], session.me?.id) : ''}
              onUndone={batch => setSummary(s => (s?.ok && s.batch === batch ? { ...s, undone: true } : s))}
              onReview={() => { setStep('review'); setSummary(null); }} onReset={reset} />
          )}

          <ImportHistory hoursOn={hoursOn}
            onUndone={batch => setSummary(s => (s?.ok && s.batch === batch ? { ...s, undone: true } : s))} />
        </div>
      )}
    </ModulePage>
  );
}
