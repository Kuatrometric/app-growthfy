// Pestañas Horas (carga y cierre de semanas), Alertas (umbrales), Onboarding (plantilla de pasos) y Módulos (perfil, módulos activos y datos de ejemplo).
import { useEffect, useState } from 'react';
import { alertRulesFor, hoursOffNote } from '@growthfy/client/agency/model.js';
import { loadSampleData, sampleInfo } from '@growthfy/client/sample/index.js';
import { MODULE_INFO, SERVICES, TEAM_SIZES, modulesForProfile, normalizeProfile, recommendedModules } from '@growthfy/core/onboarding.js';
import { Icon } from '../../../components/icon.tsx';
import { demo } from '../../../lib/env.ts';
import { alpineHref } from '../../../lib/screens.ts';
import { useCurrentSession } from '../../../lib/session-context.ts';
import { errorText } from '../../../lib/errors.ts';
import { toast } from '../../../lib/toast.ts';
import type { Toggle } from '../types.ts';
import { isFactory, onbItems, type TabProps } from './form.ts';

export function HoursTab({ f, set, err, busy }: TabProps) {
  const e = err('timesheet_lock_days');
  return (
    <fieldset className="ag-card fieldset-reset" data-tab="hours" disabled={busy}>
      <header><h2>Carga de horas</h2><p className="muted small">Cómo se cargan y se cierran las horas de todo el equipo.</p></header>
      <label className="row small check ag-check-row"><input className="input" type="checkbox" checked={f.ts_ask} onChange={x => set({ ts_ask: x.target.checked })} />
        <span className="stack-2xs"><span>Preguntar «¿Cuánto te llevó?» al terminar una tarea</span>
          <span className="muted xs">Solo si la tarea no tiene horas de la persona asignada. Se responde con un clic o «Ahora no».</span></span></label>
      <label className="row small check ag-check-row"><input className="input" type="checkbox" checked={f.ts_approval} onChange={x => set({ ts_approval: x.target.checked })} />
        <span className="stack-2xs"><span>Las semanas enviadas necesitan aprobación</span>
          <span className="muted xs">Quien tiene «Editar y borrar horas de cualquier persona» las aprueba o rechaza con una nota en Horas → Equipo.</span></span></label>
      <div className="field" data-invalid={e ? true : undefined}><label className="label" htmlFor="ag-ts-lock">Cerrar las semanas automáticamente</label>
        <div className="row gap-sm"><input className="input ag-num" id="ag-ts-lock" inputMode="numeric" placeholder="—" value={f.ts_lock} onChange={x => set({ ts_lock: x.target.value })}
          aria-invalid={e ? true : undefined} aria-describedby="ag-ts-lock-h ag-ts-lock-e" /><span className="muted small">días después del domingo</span></div>
        {e && <p className="field-error" id="ag-ts-lock-e" role="alert">{e}</p>}
        <span className="muted xs" id="ag-ts-lock-h">Vacío: nunca se cierran solas. Con 2, la semana del lunes 2 al domingo 8 se puede cargar hasta el martes 10. Una semana cerrada solo la cambia quien edita las horas de cualquier persona.</span></div>
    </fieldset>
  );
}

export function AlertsTab({ f, set, err, busy, hoursOn }: TabProps & { hoursOn: boolean }) {
  const rules = alertRulesFor(hoursOn) as { key: string; label: string; unit: string; min: number; max: number; hint: string }[];
  return (
    <fieldset className="ag-card fieldset-reset" data-tab="alerts" disabled={busy}>
      <header><h2>Umbrales de las alertas</h2><p className="muted small">Cuándo avisa la campana. Cada persona ve solo las alertas de lo que le toca.</p></header>
      {rules.map(r => {
        const e = err('alert_' + r.key);
        return (
          <div key={r.key} className="ag-threshold" data-invalid={e ? true : undefined}>
            <label className="label" htmlFor={'ag-al-' + r.key}>{r.label}</label>
            <div className="row gap-sm"><input className="input ag-num" id={'ag-al-' + r.key} inputMode="numeric" value={f.alert[r.key] ?? ''} onChange={x => set({ alert: { ...f.alert, [r.key]: x.target.value } })}
              aria-invalid={e ? true : undefined} aria-describedby={'ag-al-h-' + r.key + ' ag-al-e-' + r.key} /><span className="muted small nowrap ag-unit">{r.unit}</span></div>
            {e && <p className="field-error" id={'ag-al-e-' + r.key} role="alert">{e}</p>}
            <span className="muted xs" id={'ag-al-h-' + r.key}>{r.hint + ' (' + r.min + ' a ' + r.max + ')'}</span>
          </div>
        );
      })}
    </fieldset>
  );
}

export function OnboardingTab({ f, set, err, busy }: TabProps) {
  const [step, setStep] = useState('');
  const e = err('onboarding');
  const onb = f.onb;
  const setOnb = (list: typeof onb) => set({ onb: list, onbCustom: true });
  const add = () => { const t = step.trim(); if (!t) return; setOnb([...onb, ...onbItems([t.slice(0, 120)])]); setStep(''); };
  const move = (i: number, d: number) => { const j = i + d; if (j < 0 || j >= onb.length) return; const a = [...onb]; [a[i], a[j]] = [a[j]!, a[i]!]; setOnb(a); };
  return (
    <fieldset className="ag-card fieldset-reset" data-tab="onboarding" disabled={busy}>
      <header className="row wrap"><div className="grow stack-2xs ag-head-text"><h2>Plantilla de onboarding</h2>
        <p className="muted small">Los pasos que se copian a cada cliente nuevo. Cambiarla no toca los clientes que ya existen.</p></div>
        <span className="badge" data-variant="outline">{isFactory(onb) ? 'De fábrica' : 'Propia'}</span></header>
      {e && <div data-invalid="true"><p className="field-error" role="alert">{e}</p></div>}
      <ol className="ag-onb">
        {onb.map((s, i) => (
          <li key={s.k}>
            <input className="input sm" maxLength={120} value={s.title} aria-label={'Paso ' + (i + 1)} onChange={x => setOnb(onb.map(o => (o.k === s.k ? { ...o, title: x.target.value } : o)))} />
            <button type="button" className="btn" data-variant="ghost" data-size="icon-xs" aria-label={'Subir el paso ' + (i + 1)} title="Subir" disabled={i === 0} onClick={() => move(i, -1)}><Icon name="chevron-down" className="i sm rot-180" /></button>
            <button type="button" className="btn" data-variant="ghost" data-size="icon-xs" aria-label={'Bajar el paso ' + (i + 1)} title="Bajar" disabled={i === onb.length - 1} onClick={() => move(i, 1)}><Icon name="chevron-down" className="i sm" /></button>
            <button type="button" className="btn" data-variant="ghost" data-size="icon-xs" aria-label={'Quitar el paso ' + (i + 1)} title="Quitar" onClick={() => setOnb(onb.filter(o => o.k !== s.k))}><Icon name="x" className="i sm" /></button>
          </li>
        ))}
      </ol>
      <div className="row"><input className="input sm grow" maxLength={120} value={step} onChange={x => setStep(x.target.value)} placeholder="Nuevo paso, por ejemplo «Acceso a TikTok Ads»" aria-label="Nuevo paso"
        onKeyDown={x => { if (x.key === 'Enter') { x.preventDefault(); add(); } }} />
        <button type="button" className="btn" data-variant="outline" data-size="sm" disabled={!step.trim()} onClick={add}><Icon name="plus" />Agregar</button></div>
      {!isFactory(onb) && <div className="row"><button type="button" className="btn" data-variant="ghost" data-size="sm" onClick={() => set({ onb: onbItems(null), onbCustom: false })}><Icon name="refresh" />Volver a la de fábrica</button></div>}
    </fieldset>
  );
}

export function ModulesTab({ f, set, busy, toggles, hoursOn }: TabProps & { toggles: Toggle[]; hoursOn: boolean }) {
  const session = useCurrentSession();
  const persona = demo ? (session.me as { id?: string } | null)?.id ?? '' : '';
  const [sample, setSample] = useState<{ count: number } | null>(null);
  const [sampleBusy, setSampleBusy] = useState(false);
  useEffect(() => { sampleInfo({ fresh: true }).then((x: { count: number } | null) => setSample(x), () => {}); }, []);
  const profile = normalizeProfile({ services: f.profile.services, team_size: f.profile.team }) as { services: string[]; team_size: string } | null;
  const recommended = recommendedModules(profile) as Record<string, string>;
  const on = modulesForProfile(profile) as string[] | null;
  const recommendedOff = on ? toggles.filter(t => !t.locked && !on.includes(t.id)).map(t => t.id) : null;
  const matches = !recommendedOff || JSON.stringify([...recommendedOff].sort()) === JSON.stringify([...f.off].sort());
  const note = hoursOffNote(toggles.map(t => t.id), f.off) as string;
  const toggleService = (id: string) => set({ profile: { ...f.profile, services: f.profile.services.includes(id) ? f.profile.services.filter(x => x !== id) : [...f.profile.services, id] } });
  const toggle = (t: Toggle) => { if (t.locked) return; set({ off: f.off.includes(t.id) ? f.off.filter(x => x !== t.id) : [...f.off, t.id] }); };
  const loadSample = async () => {
    if (sampleBusy) return;
    setSampleBusy(true);
    try {
      const n = await loadSampleData() as { clients: number; projects: number; tasks: number };
      setSample(await sampleInfo({ fresh: true }));
      toast('success', 'Cargamos los datos de ejemplo', `${n.clients} clientes, ${n.projects} proyectos, ${n.tasks} tareas y una factura en borrador. Los borrás desde Inicio.`);
    } catch (e) { toast('error', 'No se pudieron cargar los datos de ejemplo', errorText(e)); }
    setSampleBusy(false);
  };
  return (
    <fieldset className="ag-card fieldset-reset" data-tab="modules" disabled={busy}>
      <header><h2>Módulos activos</h2><p className="muted small">Los que apagues desaparecen del menú para todo el equipo; los datos no se borran. Inicio, Equipo y Configuración siempre están activos.</p></header>
      <div className="ag-profile">
        <fieldset className="su-profile">
          <legend className="label">Qué hace la agencia</legend>
          <div className="su-chips" role="group" aria-label="Servicios de la agencia">
            {(SERVICES as { id: string; label: string }[]).map(sv => (
              <button key={sv.id} type="button" className={'chip-btn' + (f.profile.services.includes(sv.id) ? ' on' : '')} aria-pressed={f.profile.services.includes(sv.id)} onClick={() => toggleService(sv.id)}>{sv.label}</button>
            ))}
          </div>
        </fieldset>
        <fieldset className="su-profile">
          <legend className="label">Cuántas personas son</legend>
          <div className="segmented su-team" role="group" aria-label="Cuántas personas son">
            {(TEAM_SIZES as { id: string; label: string }[]).map(tm => (
              <button key={tm.id} type="button" aria-pressed={f.profile.team === tm.id} onClick={() => set({ profile: { ...f.profile, team: f.profile.team === tm.id ? '' : tm.id } })}>{tm.label}</button>
            ))}
          </div>
        </fieldset>
        {!profile && <p className="muted xs">Con el perfil te marcamos qué módulos te conviene tener prendidos.</p>}
        {profile && !matches && (
          <div className="row ag-profile-rec"><span className="muted xs">Los módulos activos no son los recomendados para este perfil.</span>
            <button type="button" className="btn" data-variant="outline" data-size="sm" onClick={() => recommendedOff && set({ off: recommendedOff })}>Usar los recomendados</button></div>
        )}
      </div>
      <div className="ag-mods">
        {toggles.map(t => (
          <label key={t.id} className={'ag-mod' + (f.off.includes(t.id) ? ' off' : '') + (t.locked ? ' locked' : '')}>
            <Icon name={t.icon} />
            <span className="stack-2xs"><span className="small"><span>{t.label}</span>
              {recommended[t.id] && <> <span className="badge" data-variant="secondary" title={recommended[t.id]}>Recomendado</span></>}</span>
              <span className="muted xs">{(t.locked ? 'Siempre activo. ' : '') + ((MODULE_INFO as Record<string, string>)[t.id] || t.group)}</span>
              {recommended[t.id] && <span className="xs ag-mod-why">{recommended[t.id]}</span>}</span>
            <input className="input" type="checkbox" role="switch" checked={!f.off.includes(t.id)} disabled={t.locked} onChange={() => toggle(t)} aria-label={t.label} />
          </label>
        ))}
      </div>
      {note && (
        <div className="alert" data-variant="warning" role="status"><Icon name="alert" />
          <section><p><strong>Sin Horas, los proyectos se miden por fee y entregables.</strong> <span>{note}</span></p></section></div>
      )}
      <div className="ag-sample">
        <div className="stack-2xs"><strong className="small">Datos de ejemplo</strong>
          {sample?.count
            ? <span className="muted xs">Hay datos de ejemplo cargados: sus clientes se marcan «Ejemplo».</span>
            : <span className="muted xs">{'Cargá 3 clientes con proyectos, tareas' + (hoursOn ? ', horas' : '') + ' y una factura en borrador para ver cómo queda. Se borran con un clic.'}</span>}</div>
        {sample && !sample.count && <button type="button" className="btn" data-variant="outline" data-size="sm" disabled={sampleBusy} onClick={() => void loadSample()}>{sampleBusy ? 'Cargando…' : 'Cargar datos de ejemplo'}</button>}
        {!!sample?.count && <a className="btn" data-variant="outline" data-size="sm" href={alpineHref('inicio', persona)}>Borrarlos desde Inicio</a>}
      </div>
    </fieldset>
  );
}
