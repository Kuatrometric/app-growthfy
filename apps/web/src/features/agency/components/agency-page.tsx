// Pantalla Configuración: datos de la agencia, contacto y cobros, monedas y tipos de cambio, horas, umbrales de alertas, plantilla de onboarding,
// módulos activos y notificaciones. La misma pantalla que apps/app/features/agency/; reglas en packages/client/src/agency/model.js.
// Escribir exige agencia:manage (la base lo valida con RLS). Al guardar se vuelve a leer la sesión: idioma, monedas, zona horaria y módulos se aplican en el momento.
import { useEffect, useMemo, useRef, useState } from 'react';
import { isSubmitShortcut, useShortcuts } from '@growthfy/react';
import { ALWAYS_ON, CONTACT_KEYS, ISSUER_KEYS, MANAGE, agencyForm, changedSettings, settingsErrors, settingsRowOf, tabOf, timesheetColumns } from '@growthfy/client/agency/model.js';
import { moduleOn } from '@growthfy/client/session/model.js';
import { brandChecklist } from '@growthfy/core/brand.js';
import { ModulePage } from '../../../components/module-page.tsx';
import { Icon } from '../../../components/icon.tsx';
import { demo } from '../../../lib/env.ts';
import { screens } from '../../../lib/screens.ts';
import { toast } from '../../../lib/toast.ts';
import { useCurrentSession } from '../../../lib/session-context.ts';
import { useAgency } from '../api/get-agency.ts';
import { explain, saveAgency } from '../api/agency-actions.ts';
import type { AgencyData, Form, Tab, Toggle } from '../types.ts';
import { keyOf, onbItems, type ErrOf, type TabProps } from './form.ts';
import { AgencyTab, ContactTab } from './profile-tabs.tsx';
import { MoneyTab } from './money-tab.tsx';
import { AlertsTab, HoursTab, ModulesTab, OnboardingTab } from './settings-tabs.tsx';
import { NotifyTab } from './notify-tab.tsx';

const TABS: [Tab, string][] = [['agency', 'Datos'], ['contact', 'Contacto y cobros'], ['money', 'Monedas y cambio'], ['hours', 'Horas'], ['alerts', 'Alertas'],
  ['onboarding', 'Onboarding'], ['modules', 'Módulos'], ['notify', 'Notificaciones']];

/** Abrir una pestaña desde otra pantalla (#/agencia?tab=money). */
export function AgencyPage({ initialTab = '' }: { initialTab?: string }) {
  const session = useCurrentSession();
  const tid = (session.tenant as { id: string }).id, today = session.today as string;
  const canManage = session.has(MANAGE);
  const query = useAgency(tid);
  if (!canManage) {
    return (
      <ModulePage id="agency">
        <Head />
        <div className="empty-state" data-kind="denied"><span className="ic"><Icon name="lock" /></span><strong>No tenés acceso a la configuración</strong>
          <span className="muted small">La cambia quien tiene el permiso «Configurar la agencia».</span></div>
      </ModulePage>
    );
  }
  return (
    <ModulePage id="agency">
      <Head />
      {query.error && (
        <div className="alert" data-variant="destructive" role="alert"><Icon name="alert" /><section><p>{'No se pudo cargar la configuración: ' + explain(query.error)}</p>
          <button type="button" className="btn mt-sm" data-variant="outline" data-size="sm" onClick={() => void query.refetch()}>Reintentar</button></section></div>
      )}
      {query.isPending && <div className="ag-layout" aria-busy="true" aria-label="Cargando la configuración">{[1, 2, 3].map(k => <div key={k} className="skeleton panel" />)}</div>}
      {query.data && <Editor data={query.data} tid={tid} today={today} initialTab={initialTab} />}
    </ModulePage>
  );
}

function Head() {
  return (
    <div className="page-head"><div><h1>Configuración</h1><p className="muted small">Lo que vale para todo el equipo: datos, monedas, alertas, módulos y avisos.</p></div></div>
  );
}

function Editor({ data, tid, today, initialTab }: { data: AgencyData; tid: string; today: string; initialTab: string }) {
  const session = useCurrentSession();
  const toggles: Toggle[] = useMemo(() => screens.filter(s => !(s as { devOnly?: boolean }).devOnly && !(s as { soon?: boolean }).soon && !(s as { hidden?: boolean }).hidden && (demo || !s.demoOnly))
    .map(s => {
      const g = (s as { group?: string | ((a: { has: (p: string) => boolean }) => string) }).group;
      return { id: s.id, label: s.label, icon: s.icon, group: typeof g === 'function' ? g({ has: session.has }) : g ?? '', locked: (ALWAYS_ON as string[]).includes(s.id) };
    }), [session]);
  const [f, setF] = useState<Form>(() => agencyForm(data.tenant, data.settings, toggles, onbItems) as Form);
  const [orig, setOrig] = useState(() => keyOf(f));
  const [saved, setSaved] = useState(data.settings);
  const [tried, setTried] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [notifyDirty, setNotifyDirty] = useState(false);
  const hoursOn = moduleOn(session.settings, 'time') as boolean;
  const tsAvailable = timesheetColumns(saved) as boolean;
  const valid = (t: string): t is Tab => TABS.some(x => x[0] === t);
  const [tab, setTab] = useState<Tab>(valid(initialTab) ? initialTab : 'agency');
  const root = useRef<HTMLDivElement>(null);

  const set = (patch: Partial<Form>) => setF(x => ({ ...x, ...patch }));
  const dirty = orig !== '' && keyOf(f) !== orig;

  // Si cambió afuera (otra pestaña, la sesión) y acá no hay cambios, se vuelve a lo guardado.
  useEffect(() => {
    setSaved(data.settings);
    if (dirty) return;
    const next = agencyForm(data.tenant, data.settings, toggles, onbItems) as Form;
    setF(next); setOrig(keyOf(next));
  }, [data]);

  // Salir de la página con cambios sin guardar: el navegador pregunta.
  useEffect(() => {
    if (!dirty && !notifyDirty) return;
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty, notifyDirty]);

  const tenantRow = { name: f.name.trim(), logo_url: f.logo_url.trim() || null };
  const settingsRow = settingsRowOf(f, toggles, { tsAvailable }) as Record<string, unknown>;
  const errors = settingsErrors(tenantRow, settingsRow, { prevCuit: saved?.cuit || null, today }) as Record<string, string>;
  const problem = Object.values(errors)[0] || '';
  const problemTab = Object.keys(errors)[0] ? tabOf(Object.keys(errors)[0]) as Tab : '';
  const err: ErrOf = k => ((tried || ([...CONTACT_KEYS, ...ISSUER_KEYS, 'cuit', 'logo_url'] as string[]).includes(k) && dirty) ? errors[k] || '' : '');
  const n = Object.keys(errors).length;
  const savebarText = !n ? 'Hay cambios sin guardar' : tried ? (n === 1 ? 'Hay 1 cosa para revisar' : `Hay ${n} cosas para revisar`) + ': ' + problem : problem;

  const focusProblem = () => {
    if (problemTab) setTab(problemTab);
    requestAnimationFrame(() => root.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
  };
  const discard = () => { const [rest, onb] = JSON.parse(orig) as [Omit<Form, 'onb'>, string[]]; setF({ ...rest, onb: onbItems(onb) }); setError(''); setTried(false); };

  const save = async () => {
    if (busy || !dirty) return;
    if (problem) { setTried(true); focusProblem(); return; }
    setBusy(true); setError('');
    try {
      const out = await saveAgency(tid, tenantRow, changedSettings(settingsRow, saved));
      const next = agencyForm(out.tenant, out.settings, toggles, onbItems) as Form;
      setSaved(out.settings); setF(next); setOrig(keyOf(next)); setTried(false);
      if (tab === 'hours' && !moduleOn(out.settings, 'time')) setTab('modules');   // la pestaña Horas se va con el módulo
      toast('success', 'Configuración guardada', 'Ya se aplicó en toda la agencia.');
    } catch (e) { const t = explain(e); setError(t); toast('error', 'No se pudo guardar la configuración', t); }
    setBusy(false);
  };
  useShortcuts(e => { if (isSubmitShortcut(e) && dirty && !document.querySelector('dialog[open]')) { e.preventDefault(); void save(); } }, true);

  // ---- lista de pendientes para documentos profesionales (packages/core/src/brand.js)
  const [logoFailed, setLogoFailed] = useState('');
  const checklist = (brandChecklist({ ...settingsRow, ...tenantRow }) as { key: string; label: string; ok: boolean }[])
    .map(c => ({ ...c, ok: c.ok && !(c.key === 'logo' && logoFailed && logoFailed === f.logo_url.trim()), tab: (c.key === 'logo' ? 'agency' : 'contact') as Tab,
      field: ({ email: 'ag-email', whatsapp: 'ag-wa', payment: 'ag-pay', logo: 'ag-logo' } as Record<string, string>)[c.key] ?? '' }))
    .sort((a, b) => Number(a.ok) - Number(b.ok));   // lo que falta primero
  const jump = (c: { tab: Tab; field: string }) => {
    setTab(c.tab);
    requestAnimationFrame(() => { const el = document.getElementById(c.field); el?.scrollIntoView({ block: 'center', behavior: 'smooth' }); el?.focus({ preventScroll: true }); });
  };

  const tabs = TABS.filter(t => t[0] !== 'hours' || (tsAvailable && hoursOn));
  const props: TabProps = { f, set, err, busy };
  return (
    <div className="stack-lg ag-root" ref={root}>
      <div className="cl-tabs page-tabs" role="tablist" aria-label="Secciones de la configuración">
        {tabs.map(([id, label]) => (
          <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)}><span>{label}</span>
            {problemTab === id && <span role="img" aria-label="Tiene un error"><Icon name="alert" className="i xs tab-flag danger" /></span>}</button>
        ))}
      </div>

      <form className="ag-layout" onSubmit={e => { e.preventDefault(); void save(); }} autoComplete="off" noValidate>
        {(tab === 'agency' || tab === 'contact') && (
          <div className="ag-check" role="group" aria-label="Qué falta para que tus documentos se vean profesionales">
            <span className="small muted">{checklist.some(c => !c.ok) ? 'Para que tus documentos se vean profesionales:' : 'Tus documentos ya tienen lo básico:'}</span>
            {checklist.map(c => (
              <button key={c.key} type="button" className={'ag-check-item ' + (c.ok ? 'ok' : 'todo')} onClick={() => jump(c)} aria-label={(c.ok ? 'Listo: ' : 'Falta: ') + c.label + '. Ir al campo'}>
                <Icon name={c.ok ? 'check' : 'circle-dashed'} className="i sm" /><span>{c.label}</span></button>
            ))}
          </div>
        )}
        {tab === 'agency' && <AgencyTab {...props} today={today} logoFailed={logoFailed} setLogoFailed={setLogoFailed} />}
        {tab === 'contact' && <ContactTab {...props} live={{ ...settingsRow, ...tenantRow }} errors={errors} logoFailed={logoFailed} setLogoFailed={setLogoFailed} />}
        {tab === 'money' && <MoneyTab {...props} data={data} saved={saved} setSaved={setSaved} tid={tid} today={today} hoursOn={hoursOn} />}
        {tab === 'hours' && <HoursTab {...props} />}
        {tab === 'alerts' && <AlertsTab {...props} hoursOn={hoursOn} />}
        {tab === 'onboarding' && <OnboardingTab {...props} />}
        {tab === 'modules' && <ModulesTab {...props} toggles={toggles} hoursOn={hoursOn} />}
        {tab === 'notify' && <NotifyTab tid={tid} hoursOn={hoursOn} onDirty={setNotifyDirty} />}

        {dirty && (
          <div className="savebar is-visible">
            <span className={'small form-summary' + (!problem && !error ? ' muted' : '')} role={error || tried ? 'alert' : undefined}><span>{error || savebarText}</span>
              {tried && problem && !error && <button type="button" onClick={focusProblem}>Ver</button>}</span>
            <span className="grow" />
            <button type="button" className="btn" data-variant="outline" data-size="sm" onClick={discard} disabled={busy}>Descartar cambios</button>
            <button type="submit" className="btn" data-size="sm" disabled={busy}>{busy ? 'Guardando…' : 'Guardar'}</button>
          </div>
        )}
      </form>
    </div>
  );
}

