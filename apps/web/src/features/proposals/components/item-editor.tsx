// Los servicios del borrador: mensuales (fee, horas, qué pasa con las que no se usan, ajuste y permanencia) y puntuales.
import { useEffect, useRef } from 'react';
import { LABELS } from '@growthfy/core/labels.js';
import { ADJUSTS, ROLLOVERS, ROLLOVER_SHORT, amountOf, blankItem, fromFormItem, moneyText } from '@growthfy/client/proposals/model.js';
import { Icon } from '../../../components/icon.tsx';
import { useFormat } from '../../../lib/format.ts';
import type { Form, FormItem, ItemKind } from '../types.ts';

const ADJUST = LABELS.adjustIndex as Record<string, string>;

interface Props { form: Form; setForm: (f: (x: Form) => Form) => void; errs: Record<string, string>; hoursOn: boolean }

export function ItemEditor({ form, setForm, errs, hoursOn }: Props) {
  const { fmt } = useFormat();
  const focusKey = useRef<{ key: string; sel: string } | null>(null);
  useEffect(() => {
    const f = focusKey.current; if (!f) return;
    focusKey.current = null;
    document.querySelector<HTMLElement>(`[data-item="${f.key}"] ${f.sel}`)?.focus();
  });
  const sym = fmt.fmtCents(0, form.currency).replace(/[\d.,\s ]+/g, '');
  const setItem = (i: number, patch: Partial<FormItem>) => setForm(f => ({ ...f, items: f.items.map((it, j) => (j === i ? { ...it, ...patch } : it)) }));
  const add = (kind: ItemKind) => {
    const it = blankItem(kind) as FormItem;
    focusKey.current = { key: it.key, sel: 'input' };
    setForm(f => ({ ...f, items: [...f.items, it] }));
  };
  const remove = (i: number) => setForm(f => ({ ...f, items: f.items.filter((_, j) => j !== i) }));
  const move = (i: number, dir: -1 | 1) => {
    const j = i + dir; if (j < 0 || j >= form.items.length) return;
    focusKey.current = { key: form.items[i]!.key, sel: `[data-move="${dir}"]` };
    setForm(f => { const a = [...f.items]; [a[i], a[j]] = [a[j]!, a[i]!]; return { ...f, items: a }; });
  };
  const err = (id: string) => errs[id] || '';
  const field = (id: string) => ({ 'aria-invalid': !!err(id) || undefined, 'aria-describedby': 'e-' + id });
  const fe = (id: string) => (err(id) ? <p className="field-error" id={'e-' + id} role="alert">{err(id)}</p> : null);

  return (
    <div className="stack-sm">
      {form.items.map((it, i) => {
        const monthly = it.kind === 'retainer', n = i + 1, k = it.key;
        return (
          <div key={k} className="pp-item" data-item={k} data-kind={it.kind} role="group" aria-label={'Ítem ' + n}>
            <div className="pp-item-top">
              <div className="segmented pp-kind" role="group" aria-label={'Tipo del ítem ' + n}>
                <button type="button" aria-pressed={monthly} onClick={() => setItem(i, { kind: 'retainer' })}>Mensual</button>
                <button type="button" aria-pressed={!monthly} onClick={() => setItem(i, { kind: 'one_off' })}>Puntual</button></div>
              <span className="grow" />
              <button type="button" className="btn" data-variant="ghost" data-size="icon-xs" data-move="-1" disabled={i === 0} aria-label={'Subir el ítem ' + n} title="Subir" onClick={() => move(i, -1)}><Icon name="chevron-down" className="i sm rot-180" /></button>
              <button type="button" className="btn" data-variant="ghost" data-size="icon-xs" data-move="1" disabled={i === form.items.length - 1} aria-label={'Bajar el ítem ' + n} title="Bajar" onClick={() => move(i, 1)}><Icon name="chevron-down" className="i sm" /></button>
              <button type="button" className="btn" data-variant="ghost" data-size="icon-xs" aria-label={'Quitar el ítem ' + n} title="Quitar" onClick={() => remove(i)}><Icon name="trash" className="i sm" /></button>
            </div>
            <div className="field" data-invalid={!!err('pt-' + k) || undefined}>
              <input className="input" id={'pt-' + k} maxLength={200} value={it.title} aria-label={'Título del ítem ' + n} onChange={e => setItem(i, { title: e.target.value })}
                placeholder={monthly ? 'Servicio mensual (p. ej. Performance Google + Meta)' : 'Trabajo puntual (p. ej. Setup y auditoría)'} {...field('pt-' + k)} />
              {fe('pt-' + k)}</div>
            <textarea className="textarea" rows={2} maxLength={2000} value={it.description} placeholder="Qué incluye (opcional)" aria-label={'Descripción del ítem ' + n} onChange={e => setItem(i, { description: e.target.value })} />
            <div className="pp-item-grid">
              <div className="field" data-invalid={!!err('pq-' + k) || undefined}><label className="label xs" htmlFor={'pq-' + k}>Cantidad</label>
                <input className="input" id={'pq-' + k} inputMode="decimal" value={it.qty} onChange={e => setItem(i, { qty: e.target.value })} {...field('pq-' + k)} />{fe('pq-' + k)}</div>
              <div className="field" data-invalid={!!err('pu-' + k) || undefined}><label className="label xs" htmlFor={'pu-' + k}>{(monthly ? 'Precio por mes' : 'Precio') + ' (' + sym + ')'}</label>
                <input className="input" id={'pu-' + k} inputMode="decimal" placeholder="0" value={it.unit} onChange={e => setItem(i, { unit: e.target.value })} {...field('pu-' + k)} />{fe('pu-' + k)}</div>
              {hoursOn && (
                <div className="field" data-invalid={!!err('ph-' + k) || undefined}><label className="label xs" htmlFor={'ph-' + k}>{monthly ? 'Horas por mes' : 'Horas (presupuesto)'}</label>
                  <input className="input" id={'ph-' + k} inputMode="decimal" placeholder="Ej.: 40" value={it.hours} onChange={e => setItem(i, { hours: e.target.value })} {...field('ph-' + k)} />{fe('ph-' + k)}</div>
              )}
              <div className="field pp-amount"><span className="label xs">Importe</span><span className="money">{moneyText(amountOf(fromFormItem(it, i)), form.currency, fmt) + (monthly ? '/mes' : '')}</span></div>
            </div>
            {monthly && (
              <div className="pp-item-grid pp-retainer">
                {hoursOn && (
                  <div className="field"><label className="label xs" htmlFor={'pr-' + k}>Horas que no se usan</label>
                    <select className="select" id={'pr-' + k} value={it.rollover} onChange={e => setItem(i, { rollover: e.target.value })}>
                      {(ROLLOVERS as string[]).map(r => <option key={r} value={r}>{(ROLLOVER_SHORT as Record<string, string>)[r]}</option>)}</select></div>
                )}
                <div className="field"><label className="label xs" htmlFor={'pa-' + k}>Ajuste del fee</label>
                  <select className="select" id={'pa-' + k} value={it.adjust_index} onChange={e => setItem(i, { adjust_index: e.target.value })}>
                    {(ADJUSTS as string[]).map(a => <option key={a} value={a}>{ADJUST[a] ?? a}</option>)}</select></div>
                {it.adjust_index !== 'none' && (
                  <div className="field" data-invalid={!!err('pe-' + k) || undefined}><label className="label xs" htmlFor={'pe-' + k}>Ajustar cada (meses)</label>
                    <input className="input" id={'pe-' + k} type="number" min={1} max={24} step={1} placeholder="3" value={it.every} onChange={e => setItem(i, { every: e.target.value })} {...field('pe-' + k)} />{fe('pe-' + k)}</div>
                )}
                <div className="field" data-invalid={!!err('pd-' + k) || undefined}><label className="label xs" htmlFor={'pd-' + k}>Permanencia (meses)</label>
                  <input className="input" id={'pd-' + k} type="number" min={1} max={60} step={1} placeholder="Sin mínimo" value={it.duration} onChange={e => setItem(i, { duration: e.target.value })} {...field('pd-' + k)} />{fe('pd-' + k)}</div>
              </div>
            )}
          </div>
        );
      })}
      <div className="stack-sm" id="pp-items" data-invalid={!!err('pp-items') || undefined}>
        {!form.items.length && <div className="empty-state compact"><strong>Sin servicios</strong><span>Sumá un fee mensual o un trabajo puntual.</span></div>}
        {err('pp-items') && <p className="field-error" id="e-pp-items" role="alert">{err('pp-items')}</p>}
        <div className="row wrap">
          <button type="button" className="btn" data-variant="outline" data-size="sm" onClick={() => add('retainer')}><Icon name="repeat" className="i sm" />Agregar mensual</button>
          <button type="button" className="btn" data-variant="outline" data-size="sm" onClick={() => add('one_off')}><Icon name="briefcase" className="i sm" />Agregar puntual</button>
        </div>
      </div>
    </div>
  );
}
