// Panel de alta y edición de un gasto. Valida con las mismas reglas que la demo (expenseFieldErrors), pregunta antes de perder cambios
// y, si el gasto ya está en una factura o no hay permiso, muestra los datos como documento y no como formulario deshabilitado.
import { useMemo, useState, type FormEvent } from 'react';
import { isSubmitShortcut, useShortcuts } from '@growthfy/react';
import { LABELS } from '@growthfy/core/labels.js';
import { CURRENCIES, currencySymbol } from '@growthfy/core/format.js';
import { toCents } from '@growthfy/core/agency.js';
import { PASS_HELP, draftConverted, expenseFieldErrors, expenseRow, lockButton, lockText, proposedFx } from '@growthfy/client/expenses/model.js';
import { Dialog } from '../../../components/dialog.tsx';
import { ConfirmDialog } from '../../../components/confirm-dialog.tsx';
import { Icon } from '../../../components/icon.tsx';
import { useFormat } from '../../../lib/format.ts';
import { isMac } from '../../../lib/env.ts';
import { toast } from '../../../lib/toast.ts';
import { expenseErrorText, useDeleteExpense, useSaveExpense, type ExpenseRow } from '../api/save-expense.ts';
import type { ExpenseDraft, ExpensesData } from '../types.ts';

interface Props {
  initial: ExpenseDraft;
  data: ExpensesData;
  canManage: boolean;
  canSeeInvoices: boolean;
  invoicesHref: string;
  onClose: () => void;
  onSaved: (row: ExpenseRow) => void;
  onDeleted: () => void;
}

const KINDS = Object.entries(LABELS.expenseKind as Record<string, string>);
type Errors = Partial<Record<'kind' | 'description' | 'date' | 'amount' | 'currency' | 'fx' | 'project' | 'client', string>>;

export function ExpenseDrawer({ initial, data, canManage, canSeeInvoices, invoicesHref, onClose, onSaved, onDeleted }: Props) {
  const { fmt, currency: base } = useFormat();
  const [draft, setDraft] = useState(initial);
  const [tried, setTried] = useState(false);
  const [askDelete, setAskDelete] = useState(false);
  const [askDiscard, setAskDiscard] = useState(false);
  const save = useSaveExpense();
  const remove = useDeleteExpense();

  const snap = useMemo(() => JSON.stringify(initial), [initial]);
  const dirty = JSON.stringify(draft) !== snap;
  const locked = !!draft.invoice_id;
  const editable = canManage && !locked;
  const isFx = draft.currency !== base;
  const converted = draftConverted(draft, base) as number | null;
  const client = (id: string) => data.clients.find(c => c.id === id);
  const project = (id: string) => data.projects.find(p => p.id === id);
  const invoice = data.invoices.find(i => i.id === draft.invoice_id);
  const errs: Errors = tried && editable ? expenseFieldErrors(expenseRow(draft, base), { projects: data.projects, baseCurrency: base }) : {};
  const errList = Object.values(errs);
  const busy = save.isPending || remove.isPending;
  const error = save.error ? expenseErrorText(save.error, !!draft.id) : remove.error ? expenseErrorText(remove.error, true) : '';

  const set = (patch: Partial<ExpenseDraft>) => setDraft(d => ({ ...d, ...patch }));
  const withFx = (d: ExpenseDraft) => (d.fxTouched ? d : { ...d, fx: proposedFx(d, data.rates, base) as string });
  const setKind = (kind: string) => setDraft(d => ({
    ...d, kind,
    // La pauta suele pagarse por cuenta del cliente: se propone pass-through y re-facturable (se puede destildar).
    ...(!d.id && !d.kindTouched ? { pass_through: kind === 'ad_spend', rebillable: kind === 'ad_spend' } : {}),
  }));
  const setClient = (id: string) => setDraft(d => ({
    ...d, client_id: id,
    project_id: d.project_id && project(d.project_id)?.client_id !== id ? '' : d.project_id,
    ...(!id ? { pass_through: false, rebillable: false } : {}),
  }));
  const draftProjects = data.projects.filter(p => p.client_id === draft.client_id && (!p.archived_at || p.id === draft.project_id));

  const requestClose = () => { if (dirty && editable) setAskDiscard(true); else onClose(); };
  const submit = (e?: FormEvent) => {
    e?.preventDefault();
    if (!editable || busy) return;
    setTried(true);
    const row = expenseRow(draft, base) as ExpenseRow;
    if (Object.keys(expenseFieldErrors(row, { projects: data.projects, baseCurrency: base })).length) {
      requestAnimationFrame(() => document.querySelector<HTMLElement>('#exp-form [aria-invalid="true"]')?.focus());
      return;
    }
    save.mutate(row, {
      onSuccess: () => onSaved(row),
      onError: err => toast('error', 'No se pudo guardar el gasto', expenseErrorText(err, !!draft.id)),
    });
  };
  // Cmd/Ctrl+Enter guarda desde cualquier campo, salvo con una confirmación abierta encima.
  useShortcuts(e => { if (isSubmitShortcut(e) && !askDelete && !askDiscard) { e.preventDefault(); submit(); } }, editable);
  const confirmDelete = () => {
    if (!draft.id) return;
    remove.mutate(draft.id, {
      onSuccess: () => { setAskDelete(false); onDeleted(); },
      onError: err => { setAskDelete(false); toast('error', 'No se pudo eliminar el gasto', expenseErrorText(err, true)); },
    });
  };

  const field = (key: keyof Errors) => ({ 'aria-invalid': !!errs[key], 'aria-describedby': `exp-${key}-err` });
  const fieldError = (key: keyof Errors) => errs[key] ? <p className="field-error" id={`exp-${key}-err`} role="alert">{errs[key]}</p> : null;

  return (
    <>
      <Dialog open onRequestClose={requestClose} className="drawer exp-drawer" side="right" labelledBy="exp-drawer-title">
        <article>
          <header>
            <div className="row xs muted">
              <Icon name="wallet" className="i sm" />
              <span id="exp-drawer-title">{draft.id ? 'Gasto' : 'Cargar gasto'}</span>
              {draft.id && !editable && <span className="badge" data-variant="outline"><Icon name="lock" className="i sm" />Solo lectura</span>}
              <span className="grow" />
              <button type="button" className="btn" data-variant="ghost" data-size="icon-sm" aria-label="Cerrar" onClick={requestClose}><Icon name="x" /></button>
            </div>
          </header>
          <section className="drawer-body stack">
            {locked && (
              <div className="alert" role="note"><Icon name="receipt" />
                <section><p>{lockText(invoice, client(draft.client_id)?.name)}</p>
                  {canSeeInvoices && <a className="btn mt-sm" data-variant="outline" data-size="sm" href={invoicesHref}>{lockButton(invoice)}</a>}</section>
              </div>
            )}
            {!editable ? (
              <dl className="kv">
                <div><dt>Tipo</dt><dd>{(LABELS.expenseKind as Record<string, string>)[draft.kind] || draft.kind}</dd></div>
                <div><dt>Descripción</dt><dd>{draft.description}</dd></div>
                {draft.supplier && <div><dt>Proveedor</dt><dd>{draft.supplier}</dd></div>}
                <div><dt>Fecha</dt><dd>{draft.date ? fmt.fmtLong(draft.date) : '—'}</dd></div>
                <div><dt>Importe</dt><dd className="tnum">{fmt.fmtCents(toCents(draft.amount), draft.currency)}</dd></div>
                {isFx && <div><dt>Tipo de cambio</dt><dd className="tnum">{`${draft.fx} (${currencySymbol(base)} por ${currencySymbol(draft.currency)})` + (converted != null ? ' · ≈ ' + fmt.fmtCents(converted, base) : '')}</dd></div>}
                <div><dt>Cliente</dt><dd>{client(draft.client_id)?.name || 'Sin cliente (gasto de la agencia)'}</dd></div>
                {draft.project_id && <div><dt>Proyecto</dt><dd>{project(draft.project_id)?.name || '—'}</dd></div>}
                {draft.pass_through && <div><dt>Por cuenta del cliente</dt><dd>Sí. No cuenta como costo ni ingreso de la agencia.</dd></div>}
                {draft.rebillable && <div><dt>Re-facturable</dt><dd>Sí, al costo.</dd></div>}
              </dl>
            ) : (
              <form className="stack" id="exp-form" onSubmit={submit} noValidate>
                <div className="field"><span className="label" id="exp-kind-l">Tipo</span>
                  <div className="segmented seg-scroll" role="group" aria-labelledby="exp-kind-l">
                    {KINDS.map(([k, label]) => <button type="button" key={k} aria-pressed={draft.kind === k} onClick={() => setKind(k)}>{label}</button>)}
                  </div></div>
                <div className="field" data-invalid={!!errs.description || undefined}><label className="label" htmlFor="exp-desc">Descripción</label>
                  <input className="input" id="exp-desc" maxLength={200} autoFocus={!draft.id} value={draft.description} onChange={e => set({ description: e.target.value })}
                    placeholder="Pauta Meta de noviembre, licencia de Figma…" {...field('description')} />
                  {fieldError('description')}</div>
                <div className="grid2">
                  <div className="field"><label className="label" htmlFor="exp-sup">Proveedor <span className="muted">(opcional)</span></label>
                    <input className="input" id="exp-sup" maxLength={120} value={draft.supplier} onChange={e => set({ supplier: e.target.value })} placeholder="Meta, Google, nombre del freelancer…" /></div>
                  <div className="field" data-invalid={!!errs.date || undefined}><label className="label" htmlFor="exp-date">Fecha</label>
                    <input className="input" id="exp-date" type="date" value={draft.date} onChange={e => setDraft(d => withFx({ ...d, date: e.target.value }))} {...field('date')} />
                    {fieldError('date')}</div>
                </div>
                <div className="grid2">
                  <div className="field" data-invalid={!!errs.amount || undefined}><label className="label" htmlFor="exp-amount">Importe</label>
                    <input className="input tnum" id="exp-amount" inputMode="decimal" placeholder="0,00" value={draft.amount} onChange={e => set({ amount: e.target.value })} {...field('amount')} />
                    {fieldError('amount')}</div>
                  <div className="field"><label className="label" htmlFor="exp-cur">Moneda</label>
                    <select className="select" id="exp-cur" value={draft.currency} onChange={e => setDraft(d => withFx({ ...d, currency: e.target.value }))}>
                      {CURRENCIES.map(c => <option key={c} value={c}>{c}</option>)}
                    </select></div>
                </div>
                {isFx && (
                  <div className="field" data-invalid={!!errs.fx || undefined}><label className="label" htmlFor="exp-fx">{`Tipo de cambio (${currencySymbol(base)} por ${currencySymbol(draft.currency)})`}</label>
                    <input className="input tnum" id="exp-fx" inputMode="decimal" value={draft.fx} onChange={e => set({ fx: e.target.value, fxTouched: true })} {...field('fx')} />
                    {fieldError('fx')}
                    <span className="muted xs">{converted != null ? '≈ ' + fmt.fmtCents(converted, base) + '. Se propone la última cotización cargada a esa fecha.' : 'Falta el tipo de cambio de esa fecha: cargalo a mano.'}</span></div>
                )}
                <div className="grid2">
                  <div className="field" data-invalid={!!errs.client || undefined}><label className="label" htmlFor="exp-client">Cliente <span className="muted">(opcional)</span></label>
                    <select className="select" id="exp-client" value={draft.client_id} onChange={e => setClient(e.target.value)} {...field('client')}>
                      <option value="">Sin cliente (gasto de la agencia)</option>
                      {data.clients.filter(c => !c.archived_at).map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                    </select>
                    {fieldError('client')}</div>
                  <div className="field" data-invalid={!!errs.project || undefined}><label className="label" htmlFor="exp-proj">Proyecto <span className="muted">(opcional)</span></label>
                    <select className="select" id="exp-proj" value={draft.project_id} disabled={!draft.client_id} onChange={e => set({ project_id: e.target.value })} {...field('project')}>
                      <option value="">{draft.client_id ? 'Sin proyecto' : 'Elegí antes el cliente'}</option>
                      {draftProjects.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                    </select>
                    {fieldError('project')}</div>
                </div>
                <div className="stack-sm">
                  <label className="check-card"><input type="checkbox" className="input" checked={draft.pass_through} disabled={!draft.client_id} onChange={e => set({ pass_through: e.target.checked })} />
                    <strong className="small">Pagado por cuenta del cliente</strong>
                    <span className="xs muted">{PASS_HELP}</span></label>
                  <label className="check-card"><input type="checkbox" className="input" checked={draft.rebillable} disabled={!draft.client_id} onChange={e => set({ rebillable: e.target.checked })} />
                    <strong className="small">Se le re-factura al cliente</strong>
                    <span className="xs muted">Aparece en Facturación → «Por facturar» para sumarlo a una factura, al costo.</span></label>
                  {!draft.client_id && <span className="xs muted">Elegí un cliente para marcarlo como pagado por su cuenta o re-facturable.</span>}
                </div>
              </form>
            )}
          </section>
          <footer>
            {draft.id && editable && <button type="button" className="btn" data-variant="ghost" data-size="sm" disabled={busy} onClick={() => setAskDelete(true)}><Icon name="trash" />Eliminar</button>}
            <span className="grow" />
            {(errList.length > 0 || error) && (
              <div className="form-summary" role="alert">
                <span>{errList.length ? errList[0] + (errList.length > 1 ? ` (y ${errList.length - 1} más para revisar)` : '') : error}</span>
              </div>
            )}
            {!errList.length && !error && editable && draft.id && !dirty && <span className="form-summary muted">Sin cambios</span>}
            <button type="button" className="btn" data-variant="outline" data-size="sm" onClick={requestClose}>{editable ? 'Cancelar' : 'Cerrar'}</button>
            {editable && <button type="submit" form="exp-form" className="btn" data-size="sm" disabled={busy}>{save.isPending ? 'Guardando…' : draft.id ? 'Guardar' : 'Cargar gasto'}<kbd className="kbd ml-xs hide-sm">{isMac ? '⌘↵' : 'Ctrl↵'}</kbd></button>}
          </footer>
        </article>
      </Dialog>
      <ConfirmDialog id="exp-del" open={askDelete} title="¿Eliminar este gasto?" confirm="Eliminar gasto" busy={remove.isPending} busyText="Eliminando…" destructive
        onConfirm={confirmDelete} onCancel={() => setAskDelete(false)}>
        <strong>{draft.description}</strong> · <span className="tnum">{fmt.fmtCents(toCents(draft.amount), draft.currency)}</span>. No se puede deshacer.
      </ConfirmDialog>
      <ConfirmDialog id="exp-discard" open={askDiscard} title="¿Descartar los cambios?" confirm="Descartar cambios" cancel="Seguir editando" destructive
        onConfirm={() => { setAskDiscard(false); onClose(); }} onCancel={() => setAskDiscard(false)}>
        Hay cambios sin guardar. Si salís ahora, se pierden.
      </ConfirmDialog>
    </>
  );
}
