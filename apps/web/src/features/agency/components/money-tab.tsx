// Pestaña Monedas y cambio: moneda base y de reporte, idioma, zona horaria, horas semanales y los tipos de cambio
// (las últimas por moneda, avisos de faltantes o viejas, cotizaciones automáticas y el historial con su diálogo para cargar o editar).
import { useState } from 'react';
import { LOCALES, SOURCES, STALE_FX_DAYS, TIMEZONES, fxFormErrors, fxJumpOf, latestRates, parseRate, rateInput } from '@growthfy/client/agency/model.js';
import { dayNum } from '@growthfy/core/agency.js';
import { CURRENCIES } from '@growthfy/core/format.js';
import { ConfirmDialog } from '../../../components/confirm-dialog.tsx';
import { Dialog } from '../../../components/dialog.tsx';
import { Icon } from '../../../components/icon.tsx';
import { useFormat } from '../../../lib/format.ts';
import { toast } from '../../../lib/toast.ts';
import { deleteFx, explain, saveFx, setFxAuto } from '../api/agency-actions.ts';
import type { AgencyData, FxDraft, FxRate, Settings } from '../types.ts';
import type { TabProps } from './form.ts';

interface Props extends TabProps {
  data: AgencyData; saved: Settings; setSaved: (s: Settings) => void; tid: string; today: string; hoursOn: boolean;
}

export function MoneyTab({ f, set, err, busy, data, saved, setSaved, tid, today, hoursOn }: Props) {
  const { fmt } = useFormat();
  const [fxCur, setFxCur] = useState('all');
  const [fxAll, setFxAll] = useState(false);
  const [ed, setEd] = useState<FxDraft | null>(null);
  const [del, setDel] = useState<FxRate | null>(null);
  const [working, setWorking] = useState(false);
  const fx = data.fx;
  const base = (saved?.currency as string) || 'ARS';
  const latest = latestRates(fx, today) as Record<string, FxRate>;
  const needed = [...new Set([...data.used, (saved?.report_currency as string) || 'USD'])].filter(c => c && c !== base).sort();
  const currencies = [...new Set([...needed, ...fx.map(r => r.currency)])].filter(c => c !== base).sort();
  const ageOf = (r: FxRate | undefined) => (r ? dayNum(today) - dayNum(r.on_date) : 0);
  const fmtRate = (n: number | string | undefined) => fmt.num(n, Number(n) < 10 ? 4 : 2) as string;
  const warnings = needed.flatMap(c => {
    const r = latest[c];
    if (!r) return [{ cur: c, kind: 'missing', text: `Falta el tipo de cambio de ${c}: los montos en ${c} no se pueden convertir y quedan fuera de MRR, márgenes y reportes.` }];
    if (ageOf(r) > STALE_FX_DAYS) return [{ cur: c, kind: 'stale', text: `La última cotización de ${c} es del ${fmt.fmtShort(r.on_date, true)} (hace ${ageOf(r)} días). Cargá la de hoy para que las conversiones sean actuales.` }];
    return [];
  });
  const allRows = fx.filter(r => fxCur === 'all' || r.currency === fxCur);
  const rows = fxAll ? allRows : allRows.slice(0, 12);
  const prevOf = (r: FxRate) => fx.find(x => x.currency === r.currency && x.on_date < r.on_date) ?? null;
  const delta = (r: FxRate) => { const p = prevOf(r); return p && Number(p.rate) ? ((Number(r.rate) - Number(p.rate)) / Number(p.rate)) * 100 : null; };
  const autoAvailable = !!saved && 'fx_auto_source' in saved && base === 'ARS';
  const auto = saved && 'fx_auto_source' in saved ? saved.fx_auto_source as string | null : null;
  const baseChanged = !!saved && f.currency !== ((saved.currency as string) || 'ARS');

  const openFx = (r: FxRate | null = null, cur: string | null = null) => {
    const c = cur || (fxCur !== 'all' ? fxCur : needed[0] || 'USD');
    setEd(r ? { id: r.id, currency: r.currency, on_date: r.on_date, rate: rateInput(r.rate), source: r.source || 'manual' }
      : { id: null, currency: c, on_date: today, rate: rateInput(latest[c]?.rate), source: latest[c]?.source || 'BNA' });
  };
  const changeAuto = async (source: string | null) => {
    if (working || source === auto) return;
    setWorking(true);
    try {
      const row = await setFxAuto(tid, source);
      setSaved({ ...saved, fx_auto_source: row.fx_auto_source ?? null });
      toast('success', source ? 'Cotizaciones automáticas activadas' : 'Cotizaciones automáticas apagadas', source ? `Se actualizan solas cada día hábil (${source}).` : 'Vas a cargarlas a mano.');
    } catch (e) { toast('error', 'No se pudo cambiar', explain(e)); }
    setWorking(false);
  };
  const confirmDelete = async () => {
    if (!del || working) return;
    setWorking(true);
    try { await deleteFx(tid, del.id); toast('success', 'Cotización eliminada', `${del.currency} del ${fmt.fmtShort(del.on_date, true)}`); }
    catch (e) { toast('error', 'No se pudo eliminar', explain(e)); }
    setDel(null); setWorking(false);
  };

  return (
    <div className="stack-lg" data-tab="money">
      <fieldset className="ag-card fieldset-reset" disabled={busy}>
        <header><h2>Monedas, idioma y zona horaria</h2></header>
        <div className="alert" role="note"><Icon name="coins" /><section>
          <p>La <strong>moneda base</strong> es la de tu contabilidad: los tipos de cambio se cargan contra ella y los gastos y cobros se convierten a ella. La <strong>moneda de reporte</strong> es en la que ves el MRR, los márgenes y la rentabilidad (por ejemplo, dólares para comparar meses con inflación).</p></section></div>
        <div className="grid2">
          <div className="field"><label className="label" htmlFor="ag-cur">Moneda base</label>
            <select className="select" id="ag-cur" value={f.currency} onChange={e => set({ currency: e.target.value })}>{CURRENCIES.map(c => <option key={c} value={c}>{c}</option>)}</select></div>
          <div className="field"><label className="label" htmlFor="ag-rcur">Moneda de reporte</label>
            <select className="select" id="ag-rcur" value={f.report_currency} onChange={e => set({ report_currency: e.target.value })}>{CURRENCIES.map(c => <option key={c} value={c}>{c}</option>)}</select></div>
        </div>
        {baseChanged && (
          <div className="alert" data-variant="destructive" role="alert"><Icon name="alert" />
            <section><p>Cambiar la moneda base <strong>no convierte</strong> nada de lo guardado: los tipos de cambio cargados siguen expresados en {base}. Hacelo solo al empezar o cargá las cotizaciones de nuevo.</p></section></div>
        )}
        <div className="grid2">
          <div className="field"><label className="label" htmlFor="ag-loc">Idioma y formato de números</label>
            <select className="select" id="ag-loc" value={f.locale} onChange={e => set({ locale: e.target.value })}>{(LOCALES as [string, string][]).map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></div>
          <div className="field"><label className="label" htmlFor="ag-tz">Zona horaria</label>
            <select className="select" id="ag-tz" value={f.timezone} onChange={e => set({ timezone: e.target.value })}>{(TIMEZONES as string[]).map(z => <option key={z} value={z}>{z.replace(/_/g, ' ')}</option>)}</select>
            <span className="muted xs">{hoursOn ? 'Define qué es «hoy» para las horas, los vencimientos y las alertas.' : 'Define qué es «hoy» para los vencimientos y las alertas.'}</span></div>
        </div>
        {hoursOn && (
          <div className="field" data-invalid={err('weekly_hours_default') ? true : undefined}><label className="label" htmlFor="ag-wh">Horas semanales por defecto</label>
            <div className="row"><input className="input ag-num" id="ag-wh" inputMode="numeric" value={f.weekly_hours_default} onChange={e => set({ weekly_hours_default: e.target.value })}
              aria-invalid={err('weekly_hours_default') ? true : undefined} aria-describedby="ag-wh-err" /><span className="muted small">h por semana para cada persona nueva del equipo</span></div>
            {err('weekly_hours_default') && <p className="field-error" id="ag-wh-err" role="alert">{err('weekly_hours_default')}</p>}</div>
        )}
      </fieldset>

      <section className="ag-card">
        <header className="row wrap"><div className="grow stack-2xs ag-head-text"><h2>Tipos de cambio</h2>
          <p className="muted small">{'Cuántos ' + base + ' vale 1 unidad de cada moneda. Para convertir un monto de una fecha se usa la última cotización hasta ese día.'}</p></div>
          <button type="button" className="btn" data-size="sm" onClick={() => openFx()}><Icon name="plus" />Cargar cotización de hoy</button></header>

        {autoAvailable && (
          <div className="row wrap"><span className="small">Actualizar solas cada día hábil</span>
            <div className="segmented" role="group" aria-label="Fuente de las cotizaciones automáticas">
              <button type="button" aria-pressed={auto === 'BNA'} disabled={working} onClick={() => void changeAuto('BNA')}>BNA</button>
              <button type="button" aria-pressed={auto === 'MEP'} disabled={working} onClick={() => void changeAuto('MEP')}>MEP</button>
              <button type="button" aria-pressed={!auto} disabled={working} onClick={() => void changeAuto(null)}>Manual</button></div>
            <span className="muted xs">Dólar BNA oficial o MEP (bolsa), euro y real del BNA. Las que cargues a mano no se pisan.</span></div>
        )}

        {warnings.map(w => (
          <div key={w.cur} className="alert" data-variant={w.kind === 'missing' ? 'destructive' : undefined} role="alert"><Icon name="alert" />
            <section><p>{w.text}</p><button type="button" className="btn mt-sm" data-variant="outline" data-size="xs" onClick={() => openFx(null, w.cur)}>{'Cargar ' + w.cur + ' de hoy'}</button></section></div>
        ))}

        {currencies.length > 0 && (
          <div className="ag-fx-latest">
            {currencies.map(c => {
              const l = latest[c];
              return (
                <button key={c} type="button" className={'ag-fx-card link-btn' + (l && ageOf(l) > STALE_FX_DAYS ? ' stale' : '') + (!l ? ' missing' : '')} onClick={() => setFxCur(fxCur === c ? 'all' : c)} aria-pressed={fxCur === c}>
                  <span className="muted xs">{'1 ' + c}</span>
                  <b>{l ? fmtRate(l.rate) + ' ' + base : 'Sin cotización'}</b>
                  <span className="muted xs">{l ? fmt.fmtShort(l.on_date, true) + ' · ' + l.source + (ageOf(l) > STALE_FX_DAYS ? ' · hace ' + ageOf(l) + ' días' : '') : needed.includes(c) ? 'La usan clientes o proyectos' : ''}</span>
                </button>
              );
            })}
          </div>
        )}

        {fx.length > 0 && (
          <div className="toolbar">
            <div className="segmented seg-scroll" role="group" aria-label="Moneda">
              <button type="button" aria-pressed={fxCur === 'all'} onClick={() => setFxCur('all')}>Todas</button>
              {currencies.map(c => <button key={c} type="button" aria-pressed={fxCur === c} onClick={() => setFxCur(c)}>{c}</button>)}
            </div>
            <span className="grow" /><span className="muted xs">{fmt.plural(allRows.length, 'cotización', 'cotizaciones')}</span>
          </div>
        )}
        {rows.length > 0 && (
          <div className="list-wrap">
            <table className="tbl rows-card ag-fx" aria-label="Tipos de cambio">
              <thead><tr><th>Fecha</th><th>Moneda</th><th className="num">1 unidad =</th><th className="num hide-sm">Variación</th><th className="hide-sm">Fuente</th><th className="actions"><span className="sr-only">Acciones</span></th></tr></thead>
              <tbody>
                {rows.map(r => {
                  const d = delta(r);
                  return (
                    <tr key={r.id} onClick={() => openFx(r)}>
                      <td className="c-date">{fmt.fmtShort(r.on_date, true)}</td>
                      <td className="c-concept"><strong>{r.currency}</strong> <span className="muted xs show-sm">{r.source}</span></td>
                      <td className="num c-amount"><span className="money">{fmtRate(r.rate) + ' ' + base}</span></td>
                      <td className="num hide-sm"><span className="xs money muted">{d == null ? '—' : (d > 0 ? '+' : '') + fmt.pctText(d, 1)}</span></td>
                      <td className="hide-sm"><span className="badge" data-variant="outline">{r.source}</span></td>
                      <td className="actions"><div className="row-actions">
                        <button type="button" className="btn" data-variant="ghost" data-size="icon-xs" aria-label="Editar cotización" title="Editar cotización" onClick={e => { e.stopPropagation(); openFx(r); }}><Icon name="pencil" className="i sm" /></button>
                        <button type="button" className="btn" data-variant="ghost" data-size="icon-xs" aria-label="Eliminar cotización" title="Eliminar cotización" onClick={e => { e.stopPropagation(); setDel(r); }}><Icon name="trash" className="i sm" /></button></div></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {allRows.length > 12 && <button type="button" className="btn self-start" data-variant="ghost" data-size="sm" onClick={() => setFxAll(!fxAll)}>{fxAll ? 'Ver solo las últimas' : 'Ver las ' + allRows.length + ' cotizaciones'}</button>}
        {!fx.length && (
          <div className="empty-state compact"><span className="ic"><Icon name="coins" /></span><strong>Todavía no cargaste tipos de cambio</strong>
            <span className="muted small">{'Sin cotizaciones solo se pueden mostrar montos en ' + base + '. Cargá la de hoy del BNA o el MEP.'}</span></div>
        )}
      </section>

      {ed && <FxDialog ed={ed} setEd={setEd} fx={fx} base={base} today={today} latest={latest} tid={tid} fmtRate={fmtRate} onDelete={r => { setEd(null); setDel(r); }} />}
      <ConfirmDialog id="ag-fxd" open={!!del} destructive busy={working} busyText="Eliminando…" confirm="Eliminar" onCancel={() => setDel(null)} onConfirm={() => void confirmDelete()}
        title={del ? '¿Eliminar la cotización de ' + del.currency + ' del ' + fmt.fmtShort(del.on_date, true) + '?' : ''}>
        Las conversiones de esa fecha van a usar la cotización anterior. Las facturas y cobros ya registrados guardan su propio tipo de cambio y no cambian.</ConfirmDialog>
    </div>
  );
}

function FxDialog({ ed: initial, setEd: close, fx, base, today, latest, tid, fmtRate, onDelete }: {
  ed: FxDraft; setEd: (e: FxDraft | null) => void; fx: FxRate[]; base: string; today: string; latest: Record<string, FxRate>; tid: string;
  fmtRate: (n: number | string | undefined) => string; onDelete: (r: FxRate) => void;
}) {
  const { fmt } = useFormat();
  const [ed, setEd] = useState(initial);
  const [orig] = useState(() => JSON.stringify(initial));
  const [tried, setTried] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [discard, setDiscard] = useState(false);
  const errors = fxFormErrors(ed, { fx, base, today }) as Record<string, string>;
  const problem = Object.values(errors)[0] || '';
  const n = Object.keys(errors).length;
  const hint = !n ? (JSON.stringify(ed) === orig && ed.id ? 'Sin cambios' : '') : tried ? (n === 1 ? 'Hay 1 cosa para revisar' : `Hay ${n} cosas para revisar`) : problem;
  const show = (k: string) => tried && !!errors[k];
  const jump = fxJumpOf(ed, latest) as number | null;
  const big = jump != null && Math.abs(jump) >= 50;
  const requestClose = () => { if (busy) return; if (JSON.stringify(ed) !== orig) setDiscard(true); else close(null); };
  const save = async () => {
    if (problem) { setTried(true); requestAnimationFrame(() => document.querySelector<HTMLElement>('dialog[open] [aria-invalid="true"]')?.focus()); return; }
    setBusy(true); setError('');
    try {
      const rate = parseRate(ed.rate) as number;
      await saveFx(tid, { ...ed, rate });
      toast('success', 'Tipo de cambio guardado', `1 ${ed.currency} = ${fmtRate(rate)} ${base} · ${fmt.fmtShort(ed.on_date, true)}`);
      close(null);
      return;
    } catch (e) { const t = explain(e); setError(t); toast('error', 'No se pudo guardar la cotización', t); }
    setBusy(false);
  };
  const l = latest[ed.currency];
  return (
    <>
      <Dialog open onRequestClose={requestClose} className="dialog" labelledBy="ag-fx-title" describedBy="ag-fx-desc">
        <form className="sm:max-w-md" onSubmit={e => { e.preventDefault(); void save(); }} noValidate>
          <button type="button" aria-label="Cerrar" onClick={requestClose}><Icon name="x" /></button>
          <header><h2 id="ag-fx-title">{ed.id ? 'Editar cotización' : 'Cargar cotización'}</h2><p id="ag-fx-desc">{'Cuántos ' + base + ' vale 1 unidad de la moneda ese día.'}</p></header>
          <section className="stack">
            <div className="grid2">
              <div className="field"><label className="label" htmlFor="ag-fx-cur">Moneda</label>
                <select className="select" id="ag-fx-cur" value={ed.currency} disabled={!!ed.id} onChange={e => {
                  const c = e.target.value, last = latest[c];
                  setEd({ ...ed, currency: c, rate: rateInput(last?.rate), source: last?.source ?? ed.source });
                }}>{CURRENCIES.filter(c => c !== base).map(c => <option key={c} value={c}>{c}</option>)}</select></div>
              <div className="field" data-invalid={show('on_date') || undefined}><label className="label" htmlFor="ag-fx-date">Fecha</label>
                <input className="input" id="ag-fx-date" type="date" max={today} value={ed.on_date} onChange={e => setEd({ ...ed, on_date: e.target.value })} aria-invalid={show('on_date') || undefined} aria-describedby="ag-fx-date-err" />
                {show('on_date') && <p className="field-error" id="ag-fx-date-err" role="alert">{errors.on_date}</p>}</div>
            </div>
            <div className="field" data-invalid={show('rate') || undefined}><label className="label" htmlFor="ag-fx-rate">{'1 ' + ed.currency + ' ='}</label>
              <div className="row"><input className="input tnum grow" id="ag-fx-rate" inputMode="decimal" autoFocus value={ed.rate} onChange={e => setEd({ ...ed, rate: e.target.value })} placeholder="1.250,50"
                aria-invalid={show('rate') || undefined} aria-describedby="ag-fx-rate-err" /><span className="muted">{base}</span></div>
              {show('rate') && <p className="field-error" id="ag-fx-rate-err" role="alert">{errors.rate}</p>}
              {l && l.id !== ed.id && <span className="muted xs">{'La última: ' + fmtRate(l.rate) + ' ' + base + ' (' + fmt.fmtShort(l.on_date, true) + ')'}</span>}
              {jump != null && <span className="xs warning">{'Es ' + fmt.pctText(Math.abs(jump), 0) + (jump > 0 ? ' más' : ' menos') + ' que la última: revisá que no falte o sobre un cero.'}</span>}</div>
            <div className="field"><span className="label">Fuente</span>
              <div className="segmented" role="group" aria-label="Fuente">
                {(SOURCES as string[]).map(s => <button key={s} type="button" aria-pressed={ed.source === s} onClick={() => setEd({ ...ed, source: s })}>{s === 'manual' ? 'Manual' : s}</button>)}</div>
              <span className="muted xs">BNA: Banco Nación (oficial). MEP: dólar bolsa. Manual: otra fuente.</span></div>
          </section>
          <footer>
            {ed.id && <button type="button" className="btn" data-variant="ghost" onClick={() => { const r = fx.find(x => x.id === ed.id); if (r) onDelete(r); }}><Icon name="trash" />Eliminar</button>}
            <span className="grow" />
            {(hint || error) && <span className={'form-summary' + (!tried && !error ? ' muted' : '')} role={tried || error ? 'alert' : undefined}><span>{error || hint}</span></span>}
            <button type="button" className="btn" data-variant="outline" onClick={requestClose}>Cancelar</button>
            <button type="submit" className="btn" data-variant={big ? 'destructive' : undefined} disabled={busy}>{busy ? 'Guardando…' : big ? 'Guardar igual' : 'Guardar'}</button></footer>
        </form>
      </Dialog>
      <ConfirmDialog id="ag-fx-discard" open={discard} title="¿Descartar la cotización?" confirm="Descartar" cancel="Seguir editando" destructive
        onConfirm={() => close(null)} onCancel={() => setDiscard(false)}>Lo que escribiste en este diálogo se pierde.</ConfirmDialog>
    </>
  );
}
