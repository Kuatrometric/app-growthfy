// Inicio en React: saludo y mes, aviso de datos de ejemplo, mi semana, primeros pasos, finanzas, las tarjetas de «para hoy» y los proyectos mensuales.
// El mismo marcado que apps/app/features/home/home.html; la lógica, en useHomeView (view.ts) y packages/client/src/home/model.js.
import { useState } from 'react';
import { ConfirmDialog } from '../../../components/confirm-dialog.tsx';
import { Icon } from '../../../components/icon.tsx';
import { errorText } from '../../../lib/errors.ts';
import { toast } from '../../../lib/toast.ts';
import { hideGuide } from '../api/get-home.ts';
import { loadSample, removeSample } from '../api/sample.ts';
import { AlertsCard, CollectionsCard, DayActions, DayCard, Retainers, WeekBar, WeekFigures } from './cards.tsx';
import { Finance } from './finance.tsx';
import { useHomeView, type HomeView } from './view.ts';

type Step = NonNullable<HomeView['guide']>['steps'][number];

/** Adónde lleva cada paso de la guía (en React, su ruta; en Alpine, la acción con ?do=). */
function stepHref(view: HomeView, st: Step) {
  if (st.key === 'import') return view.link('import', { params: { kind: 'clients' } });
  if (st.key === 'team') return view.link('team', { params: { invite: '1' } });
  return view.link(st.module, { act: st.method });
}

function SetupGuide({ view, busy, onSample, onHide }: { view: HomeView; busy: boolean; onSample: () => void; onHide: () => void }) {
  const g = view.guide!;
  return (
    <section className="card setup-card" aria-labelledby="setup-title">
      <header>
        <div className="setup-head">
          <div><h2 id="setup-title">Primeros pasos</h2><p className="muted small">Cinco minutos para dejar la agencia andando. Podés hacerlos en cualquier orden.</p></div>
          <div className="setup-progress" role="img" aria-label={g.done + ' de ' + g.total + ' pasos hechos'}>
            <span className="setup-count"><b>{g.done}</b> de <span>{g.total}</span></span>
            <span className="setup-bar" aria-hidden="true"><i style={{ width: g.pct + '%' }} /></span>
          </div>
        </div>
      </header>
      <section>
        <ol className="setup-list">
          {g.steps.map(st => {
            const variant = st.key === g.next ? 'primary' : 'outline';
            const show = !st.done && (st.key === 'sample' || view.canOpen(st.module));
            return (
              <li key={st.key} className={'setup-step' + (st.done ? ' done' : '') + (st.key === g.next ? ' next' : '')}>
                <span className="setup-mark" aria-hidden="true"><Icon name={st.done ? 'check' : st.icon} /></span>
                <div className="setup-text">
                  <span><strong>{st.title}</strong><span className="sr-only">{st.done ? ' (hecho)' : ' (pendiente)'}</span>
                    {st.optional && <span className="badge" data-variant="outline">Opcional</span>}</span>
                  {!st.done && <span className="muted xs">{st.hint}</span>}
                  {st.done && st.key === 'sample' && <span className="muted xs">Cargados. Los borrás desde el aviso de arriba.</span>}
                </div>
                {show && (st.key === 'sample'
                  ? <button type="button" className="btn" data-variant={variant} data-size="sm" disabled={busy} onClick={onSample}>{busy ? 'Cargando…' : st.cta}</button>
                  : <a className="btn" data-variant={variant} data-size="sm" href={stepHref(view, st)}>{st.cta}</a>)}
              </li>
            );
          })}
        </ol>
      </section>
      <footer className="setup-foot"><button type="button" className="btn" data-variant="ghost" data-size="sm" onClick={onHide}>Ocultar esta guía</button></footer>
    </section>
  );
}

export function HomePage() {
  const [month, setMonth] = useState('');
  const view = useHomeView(month);
  const { session, hoursOn, canFin, canColl, dayTasks, topGroups, groups } = view;
  const canSample = session.has('agencia:manage');
  const [busy, setBusy] = useState(false);
  const [guideHidden, setGuideHidden] = useState(false);
  const [ask, setAsk] = useState<{ open: boolean; error: string; keep: boolean }>({ open: false, error: '', keep: false });

  async function onSample() {
    if (busy || !canSample) return;
    setBusy(true);
    try {
      const n = await loadSample();
      toast('success', 'Cargamos los datos de ejemplo', `${n.clients} clientes, ${n.projects} proyectos, ${n.tasks} tareas${hoursOn ? `, ${n.time_entries} registros de horas` : ''} y una factura en borrador.`);
    } catch (e) { toast('error', 'No se pudieron cargar los datos de ejemplo', errorText(e)); }
    setBusy(false);
  }
  async function onRemove() {
    if (busy) return;
    setBusy(true);
    try {
      const out = await removeSample(ask.keep);
      setAsk({ open: false, error: '', keep: false });
      toast('success', 'Borramos los datos de ejemplo', out.kept ? 'Lo que usaste quedó como parte de tus datos.' : 'Tu cuenta quedó como antes de cargarlos.');
    } catch (e) {
      // datos reales colgando o factura emitida: se explica y se ofrece borrar el resto quedándose con eso
      if ((e as { hint?: string })?.hint === 'keep_used') setAsk({ open: true, error: errorText(e), keep: true });
      else { setAsk({ open: true, error: errorText(e), keep: false }); toast('error', 'No se pudieron borrar los datos de ejemplo', errorText(e)); }
    }
    setBusy(false);
  }
  async function onHide() {
    setGuideHidden(true);
    const where = await hideGuide(session.tenant.id);
    toast('info', 'Ocultamos los primeros pasos', where === 'everywhere' ? 'No vuelven a aparecer, en ningún dispositivo.' : 'No vuelven a aparecer en este navegador.');
  }

  const dayTasksText = view.fmt.plural(dayTasks.length, 'tarea esta semana', 'tareas esta semana') + (groups.overdue.length ? ' · ' + view.fmt.plural(groups.overdue.length, 'vencida', 'vencidas') : '');
  const collLeft = dayTasks.slice(0, 8).length > topGroups.length + 2;

  return (
    <section className="page home">
      <div className="page-head">
        <div><h1>{view.greeting}</h1><p className="muted small">{view.headSub}</p></div>
        <div className="home-tools">
          {view.showMonth && (
            <label className="home-month field-icon">
              <span className="sr-only">Mes de las métricas</span>
              <Icon name="calendar" />
              <select className="select sm" value={view.month} onChange={e => setMonth(e.target.value)} aria-label="Mes de las métricas">
                {view.monthOptions.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            </label>
          )}
        </div>
      </div>

      {!!view.sample?.count && (
        <div className="alert home-sample" role="status">
          <Icon name="package" />
          <section><p><strong>Estás viendo datos de ejemplo.</strong> Los clientes marcados «Ejemplo» no son reales.
            {canSample && <> <button type="button" className="link-btn" onClick={() => setAsk({ open: true, error: '', keep: false })}>Borrarlos</button></>}</p></section>
        </div>
      )}

      {canFin && hoursOn && (
        <div className="home-week" role="region" aria-label="Mi semana">
          <div className="home-week-hours">
            <WeekFigures view={view} />
            <WeekBar view={view} />
            <span className="muted xs">{view.day.isPending ? 'Cargando…' : view.weekHint}</span>
          </div>
          {dayTasks.length > 0 && <button type="button" className="link-btn home-link small" onClick={() => document.getElementById('h-day')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}>{dayTasksText}</button>}
          <DayActions view={view} />
        </div>
      )}

      {view.showGuide && !guideHidden && <SetupGuide view={view} busy={busy} onSample={() => void onSample()} onHide={() => void onHide()} />}

      {canFin && <Finance view={view} />}

      <div className={'home-grid' + (canFin ? '' : ' no-fin') + (collLeft ? ' coll-left' : '')}>
        <DayCard view={view} />
        <AlertsCard view={view} />
        {canColl && <CollectionsCard view={view} />}
      </div>

      {view.canRet && <Retainers view={view} />}

      <ConfirmDialog id="home-sd" open={ask.open} title="¿Borrar los datos de ejemplo?" destructive busy={busy} busyText="Borrando…"
        confirm={ask.keep ? 'Borrar el resto y quedarme con eso' : 'Borrar datos de ejemplo'}
        onConfirm={() => void onRemove()} onCancel={() => setAsk({ open: false, error: '', keep: false })}>
        {ask.error || 'Se borran los clientes de ejemplo con sus proyectos, tareas' + (hoursOn ? ', horas' : '') + ' y la factura en borrador. Lo que cargaste vos no se toca.'}
      </ConfirmDialog>
    </section>
  );
}
