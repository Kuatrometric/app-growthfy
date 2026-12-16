// Panel de alta y edición de KPIs de un cliente: mes, canal, inversión, resultados y ventas. Valida con kpiDraftErrors, muestra los derivados
// (CTR, CPC, CPL, CPA, ROAS) mientras se escribe, avisa si va a reemplazar un mes y canal ya cargado o una fila sincronizada, y pregunta antes de
// perder cambios.
import { useMemo, useState, type FormEvent } from 'react';
import { isSubmitShortcut, useShortcuts } from '@growthfy/react';
import { CURRENCIES } from '@growthfy/core/format.js';
import * as A from '@growthfy/core/agency.js';
import { KPI_CHANNELS, dupMsg, kpiDraftErrors, kpiOrigin, parseKpiDraft } from '@growthfy/client/reports/model.js';
import { ConfirmDialog } from '../../../components/confirm-dialog.tsx';
import { Dialog } from '../../../components/dialog.tsx';
import { Icon } from '../../../components/icon.tsx';
import { isMac } from '../../../lib/env.ts';
import { toast } from '../../../lib/toast.ts';
import { useSaveKpi } from '../api/save-kpi.ts';
import type { Kpi, KpiDraft, KpiRow } from '../types.ts';
import { lbl, type ReportsView } from './view.ts';

type Field = 'month' | 'channel' | 'currency' | 'spend' | 'revenue' | 'impressions' | 'clicks' | 'sessions' | 'leads' | 'conversions' | 'notes';
interface Props {
  view: ReportsView; initial: KpiDraft; rows: Kpi[]; onClose: () => void; onDelete: (k: KpiRow) => void;
  kMoney2: (c: number | null | undefined, cur?: string) => string; kRoas: (v: number | null | undefined) => string;
}

export function KpiDrawer({ view, initial, rows, onClose, onDelete, kMoney2, kRoas }: Props) {
  const { fmt, mLong, kpiClient } = view;
  const [draft, setDraft] = useState(initial);
  const [tried, setTried] = useState(false);
  const [formError, setFormError] = useState('');
  const [askDiscard, setAskDiscard] = useState(false);
  const save = useSaveKpi();
  const snap = useMemo(() => JSON.stringify(initial), [initial]);
  const dirty = JSON.stringify(draft) !== snap;
  const set = (patch: Partial<KpiDraft>) => setDraft(d => ({ ...d, ...patch }));

  const errs = (tried ? kpiDraftErrors(draft) : {}) as Partial<Record<Field, string>>;
  const errList = Object.values(errs);
  const existing = rows.find(k => k.period === draft.month + '-01' && k.channel === draft.channel && k.id !== draft.id) ?? null;
  const origin = kpiOrigin(draft.id ? rows.find(k => k.id === draft.id) : existing) as { label: string; synced_at: string | null } | null;
  const parsed = parseKpiDraft(draft) as { row?: Record<string, unknown> };
  const preview = parsed.row ? A.kpiDerived(parsed.row) as { ctr_pct: number | null; cpc_cents: number | null; cpl_cents: number | null; cpa_cents: number | null; roas: number | null } : null;

  const requestClose = () => { if (dirty && !save.isPending) setAskDiscard(true); else onClose(); };
  const submit = (e?: FormEvent) => {
    e?.preventDefault();
    if (save.isPending) return;
    setTried(true); setFormError('');
    if (draft.id && existing) { setFormError(dupMsg as string); return; }
    const p = parseKpiDraft(draft) as { row?: Record<string, unknown>; error?: string };
    if (p.error || !p.row) { requestAnimationFrame(() => document.querySelector<HTMLElement>('#rp-k-form [aria-invalid="true"]')?.focus()); return; }
    const replacing = !draft.id && !!existing, row = p.row;
    save.mutate({ ...row, id: draft.id || undefined }, {
      onSuccess: () => {
        onClose();
        toast('success', draft.id ? 'KPIs actualizados' : replacing ? 'KPIs reemplazados' : 'KPIs cargados',
          lbl('kpiChannel', row.channel as string) + ' · ' + mLong(row.period as string) + (replacing ? ': ya había datos de ese mes y canal, se actualizaron.' : ''));
      },
      onError: err => { const m = String((err as Error).message || err); setFormError(m); toast('error', 'No se pudieron guardar los KPIs', m); },
    });
  };
  useShortcuts(e => { if (isSubmitShortcut(e) && !askDiscard) { e.preventDefault(); submit(); } });

  const field = (k: Field) => ({ 'aria-invalid': !!errs[k], 'aria-describedby': `rp-k-${k}-err` });
  const err = (k: Field) => (errs[k] ? <p className="field-error" id={`rp-k-${k}-err`} role="alert">{errs[k]}</p> : null);
  const countField = (k: Field, id: string, label: string, hint?: string) => (
    <div className="field" data-invalid={!!errs[k] || undefined}><label className="label" htmlFor={id}>{label}</label>
      <input className="input tnum" id={id} inputMode="numeric" placeholder="0" value={String(draft[k as keyof KpiDraft] ?? '')} onChange={e => set({ [k]: e.target.value })} autoComplete="off" {...field(k)} />
      {err(k)}{hint && <span className="muted xs">{hint}</span>}</div>
  );
  const busy = save.isPending;

  return (
    <>
      <Dialog open onRequestClose={requestClose} className="drawer rp-drawer" side="right" labelledBy="rp-k-title">
        <article>
          <header>
            <div className="row xs muted">
              <Icon name="target" className="i sm" />
              <span id="rp-k-title">{draft.id ? 'Editar KPIs' : 'Cargar KPIs'}</span>
              <span className="grow" />
              <button type="button" className="btn" data-variant="ghost" data-size="icon-sm" aria-label="Cerrar" onClick={requestClose}><Icon name="x" /></button>
            </div>
            <h2 className="title-md">{kpiClient?.name || ''}</h2>
          </header>
          <section className="drawer-body"><form className="stack" id="rp-k-form" onSubmit={submit} noValidate>
            <div className="grid2">
              <div className="field" data-invalid={!!errs.month || undefined}><label className="label" htmlFor="rp-k-month">Mes</label>
                <input className="input" id="rp-k-month" type="month" max={view.maxMonth} value={draft.month} onChange={e => set({ month: e.target.value })} autoFocus={!draft.id} {...field('month')} />
                {err('month')}</div>
              <div className="field"><label className="label" htmlFor="rp-k-ch">Canal</label>
                <select className="select" id="rp-k-ch" value={draft.channel} onChange={e => set({ channel: e.target.value })}>
                  {(KPI_CHANNELS as string[]).map(c => <option key={c} value={c}>{lbl('kpiChannel', c)}</option>)}</select></div>
            </div>
            {!draft.id && existing && (
              <div className="alert" data-variant="warning" role="status"><Icon name="alert" />
                <section><p>Ya hay KPIs de {lbl('kpiChannel', draft.channel)} para ese mes: si guardás, se reemplazan.</p></section></div>
            )}
            {origin && (
              <div className="alert" data-variant="warning" role="status"><Icon name="refresh" />
                <section><p><strong>{'Estos datos vienen de ' + origin.label + '.'}</strong> Si guardás, pasan a ser una carga manual y la sincronización deja de actualizarlos.
                  Para volver a recibirlos, eliminá esta fila y sincronizá de nuevo desde Conexiones.</p>
                  {origin.synced_at && <p className="muted xs">{'Última sincronización: ' + fmt.when(origin.synced_at)}</p>}</section></div>
            )}
            <div className="grid2">
              <div className="field"><label className="label" htmlFor="rp-k-spend">Inversión <span className="muted">(opcional)</span></label>
                <input className="input tnum" id="rp-k-spend" inputMode="decimal" placeholder="0,00" value={draft.spend} onChange={e => set({ spend: e.target.value })} autoComplete="off" {...field('spend')} />
                {err('spend')}</div>
              <div className="field"><label className="label" htmlFor="rp-k-cur">Moneda</label>
                <select className="select" id="rp-k-cur" value={draft.currency} onChange={e => set({ currency: e.target.value })}>
                  {(CURRENCIES as string[]).map(c => <option key={c} value={c}>{c}</option>)}</select></div>
            </div>
            <div className="grid2">{countField('impressions', 'rp-k-imp', 'Impresiones')}{countField('clicks', 'rp-k-clk', 'Clics')}</div>
            <div className="grid2">{countField('leads', 'rp-k-leads', 'Leads')}{countField('conversions', 'rp-k-conv', 'Conversiones')}</div>
            <div className="grid2">
              {countField('sessions', 'rp-k-ses', 'Sesiones', 'Visitas al sitio web.')}
              <div className="field"><label className="label" htmlFor="rp-k-rev">Ventas atribuidas <span className="muted">(opcional)</span></label>
                <input className="input tnum" id="rp-k-rev" inputMode="decimal" placeholder="0,00" value={draft.revenue} onChange={e => set({ revenue: e.target.value })} autoComplete="off" {...field('revenue')} />
                {err('revenue')}<span className="muted xs">En la misma moneda que la inversión. Sirve para el ROAS.</span></div>
            </div>
            <div className="field"><label className="label" htmlFor="rp-k-notes">Nota <span className="muted">(opcional)</span></label>
              <textarea className="textarea" id="rp-k-notes" rows={2} maxLength={500} value={draft.notes} onChange={e => set({ notes: e.target.value })} placeholder="Campaña de temporada, cambio de presupuesto…" /></div>
            {preview && (
              <dl className="rp-preview" aria-label="Indicadores calculados">
                <div><dt>CTR</dt><dd>{preview.ctr_pct == null ? '—' : fmt.pctText(preview.ctr_pct, 2)}</dd></div>
                <div><dt>CPC</dt><dd>{kMoney2(preview.cpc_cents, draft.currency)}</dd></div>
                <div><dt>CPL</dt><dd>{kMoney2(preview.cpl_cents, draft.currency)}</dd></div>
                <div><dt>CPA</dt><dd>{kMoney2(preview.cpa_cents, draft.currency)}</dd></div>
                <div><dt>ROAS</dt><dd>{kRoas(preview.roas)}</dd></div>
              </dl>
            )}
          </form></section>
          <footer>
            {draft.id && <button type="button" className="btn" data-variant="ghost" data-size="sm" disabled={busy}
              onClick={() => { const k = rows.find(x => x.id === draft.id); if (k) onDelete(k as KpiRow); }}><Icon name="trash" />Eliminar</button>}
            <span className="grow" />
            {(errList.length > 0 || formError) && (
              <div className="form-summary" role="alert"><span>{errList.length ? errList[0] + (errList.length > 1 ? ` (y ${errList.length - 1} más para revisar)` : '') : formError}</span>
                {errList.length > 0 && <button type="button" onClick={() => document.querySelector<HTMLElement>('#rp-k-form [aria-invalid="true"]')?.focus()}>Ver</button>}</div>
            )}
            {!errList.length && !formError && draft.id && !dirty && <span className="form-summary muted">Sin cambios</span>}
            <button type="button" className="btn" data-variant="outline" data-size="sm" onClick={requestClose}>Cancelar</button>
            <button type="submit" form="rp-k-form" className="btn" data-size="sm" disabled={busy}>
              <span>{busy ? 'Guardando…' : draft.id ? 'Guardar' : existing ? 'Reemplazar' : 'Cargar KPIs'}</span><kbd className="kbd ml-xs hide-sm">{isMac ? '⌘↵' : 'Ctrl↵'}</kbd></button>
          </footer>
        </article>
      </Dialog>
      <ConfirmDialog id="rp-discard" open={askDiscard} title="¿Descartar los cambios?" confirm="Descartar cambios" cancel="Seguir editando" destructive onConfirm={() => { setAskDiscard(false); onClose(); }} onCancel={() => setAskDiscard(false)}>
        Hay cambios sin guardar. Si salís ahora, se pierden.
      </ConfirmDialog>
    </>
  );
}
