// Pestaña Notificaciones: canales de la agencia (email, WhatsApp), recordatorios de horas y resumen semanal. Se guarda aparte del resto de la configuración.
// Reglas puras: packages/core/src/notify.js. La misma sección que notifyAgency de apps/app/features/notifications/notifications.js.
import { useEffect, useState } from 'react';
import { DAYS, MAX_SLOTS, settingsErrors, settingsWithDefaults } from '@growthfy/core/notify.js';
import '@growthfy/ui/notifications.css';
import { Icon } from '../../../components/icon.tsx';
import { toast } from '../../../lib/toast.ts';
import { useNotifySettings } from '../api/get-agency.ts';
import { explainNotify, saveNotify } from '../api/agency-actions.ts';
import type { NotifySettings } from '../types.ts';

const KEYS = ['email_enabled', 'whatsapp_enabled', 'reminders_enabled', 'reminder_slots', 'digest_enabled', 'digest_dow', 'digest_time'] as const;
const dayName = (d: number) => { const n = (DAYS as string[])[d] ?? ''; return n.charAt(0).toUpperCase() + n.slice(1); };
const copy = (row: Partial<NotifySettings> | null | undefined): NotifySettings => { const s = settingsWithDefaults(row) as NotifySettings; return { ...s, reminder_slots: s.reminder_slots.map(x => ({ ...x })) }; };
const normalized = (s: NotifySettings): NotifySettings => ({ ...s, digest_dow: Number(s.digest_dow), reminder_slots: s.reminder_slots.map(x => ({ dow: Number(x.dow), time: x.time })) });

export function NotifyTab({ tid, hoursOn, onDirty }: { tid: string; hoursOn: boolean; onDirty: (dirty: boolean) => void }) {
  const query = useNotifySettings(tid, true);
  return (
    <div className="ag-card nt-agency" data-tab="notify">
      <header><h2>Notificaciones por email y WhatsApp</h2>
        <p className="muted small">Qué sale afuera de la app y cuándo, en la hora de la agencia. Cada persona elige además qué le llega desde su menú → Notificaciones.</p></header>
      {query.error && (
        <div className="alert" data-variant="destructive" role="alert"><Icon name="alert" /><section><p>{explainNotify(query.error)}</p>
          <button type="button" className="btn mt-sm" data-variant="outline" data-size="sm" onClick={() => void query.refetch()}>Reintentar</button></section></div>
      )}
      {query.isPending && <div className="skeleton panel" />}
      {query.isSuccess && <NotifyForm key={JSON.stringify(query.data)} tid={tid} row={query.data} hoursOn={hoursOn} onDirty={onDirty} />}
    </div>
  );
}

function NotifyForm({ tid, row, hoursOn, onDirty }: { tid: string; row: Partial<NotifySettings> | null; hoursOn: boolean; onDirty: (dirty: boolean) => void }) {
  const [s, setS] = useState(() => copy(row));
  const [orig, setOrig] = useState(() => JSON.stringify(normalized(copy(row))));
  const [tried, setTried] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const errors = settingsErrors(normalized(s)) as Record<string, string>;
  const dirty = JSON.stringify(normalized(s)) !== orig;
  useEffect(() => { onDirty(dirty); }, [dirty]);
  useEffect(() => () => onDirty(false), []);
  const show = (k: string) => tried && !!errors[k];
  const n = Object.keys(errors).length;
  const hint = n ? (tried ? Object.values(errors)[0] : '') : dirty ? '' : 'Sin cambios';
  const channels = [s.email_enabled && 'email', s.whatsapp_enabled && 'WhatsApp'].filter(Boolean);
  const summary = channels.length ? 'Los avisos salen por ' + channels.join(' y ') + '.' : 'No sale ningún aviso fuera de la app: solo la campana.';
  const set = (patch: Partial<NotifySettings>) => setS(x => ({ ...x, ...patch }));
  const setSlot = (i: number, patch: Partial<{ dow: number | string; time: string }>) => set({ reminder_slots: s.reminder_slots.map((x, j) => (j === i ? { ...x, ...patch } : x)) });

  const save = async () => {
    if (busy) return;
    if (n) { setTried(true); return; }
    if (!dirty) return;
    setBusy(true); setError('');
    try {
      const norm = normalized(s);
      const out = await saveNotify(tid, Object.fromEntries(KEYS.map(k => [k, norm[k]])) as unknown as NotifySettings);
      const next = copy(out); setS(next); setOrig(JSON.stringify(normalized(next))); setTried(false);
      toast('success', 'Notificaciones de la agencia guardadas', summary);
    } catch (e) { const t = explainNotify(e); setError(t); toast('error', 'No se pudieron guardar las notificaciones', t); }
    setBusy(false);
  };
  const days = [1, 2, 3, 4, 5, 6, 7];
  return (
    <fieldset className="fieldset-reset stack-lg" disabled={busy} onKeyDown={e => { if (e.key === 'Enter' && (e.target as HTMLElement).tagName === 'INPUT') e.preventDefault(); }}>
      <div className="stack-sm">
        <h3 className="small"><strong>Canales</strong></h3>
        <label className="row small check"><input className="input" type="checkbox" role="switch" checked={s.email_enabled} onChange={e => set({ email_enabled: e.target.checked })} /><span>Email</span></label>
        <label className="row small check"><input className="input" type="checkbox" role="switch" checked={s.whatsapp_enabled} onChange={e => set({ whatsapp_enabled: e.target.checked })} /><span>WhatsApp</span></label>
        <span className="muted xs">WhatsApp necesita la cuenta de WhatsApp Business configurada en el servidor y que cada persona acepte recibir avisos en su número.</span>
        <span className={'xs ' + (channels.length ? 'muted' : 'warning')}>{summary}</span>
      </div>
      {hoursOn && (
        <div className="stack-sm" data-invalid={show('slots') || undefined}>
          <label className="row small check"><input className="input" type="checkbox" role="switch" checked={s.reminders_enabled} onChange={e => set({ reminders_enabled: e.target.checked })} /><span><strong>Recordatorio de horas</strong></span></label>
          <span className="muted xs">Solo le llega a quien le faltan horas de la semana. El lunes mira la semana anterior completa.</span>
          {s.reminders_enabled && s.reminder_slots.map((sl, i) => (
            <div key={i} className="row wrap nt-slot">
              <select className="select" value={Number(sl.dow)} onChange={e => setSlot(i, { dow: Number(e.target.value) })} aria-label={'Día del recordatorio ' + (i + 1)}>
                {days.map(d => <option key={d} value={d}>{dayName(d)}</option>)}</select>
              <input className="input nt-time" type="time" step={900} value={sl.time} onChange={e => setSlot(i, { time: e.target.value })} aria-label={'Hora del recordatorio ' + (i + 1)} aria-invalid={show('slots') || undefined} />
              <button type="button" className="btn" data-variant="ghost" data-size="icon-sm" onClick={() => set({ reminder_slots: s.reminder_slots.filter((_, j) => j !== i) })} aria-label={'Quitar el recordatorio ' + (i + 1)}><Icon name="x" /></button>
            </div>
          ))}
          {s.reminders_enabled && s.reminder_slots.length < MAX_SLOTS && (
            <button type="button" className="btn self-start" data-variant="outline" data-size="sm" onClick={() => set({ reminder_slots: [...s.reminder_slots, { dow: 3, time: '16:00' }] })}><Icon name="plus" />Agregar horario</button>
          )}
          {show('slots') && <p className="field-error" role="alert">{errors.slots}</p>}
        </div>
      )}
      <div className="stack-sm" data-invalid={show('digest') || undefined}>
        <label className="row small check"><input className="input" type="checkbox" role="switch" checked={s.digest_enabled} onChange={e => set({ digest_enabled: e.target.checked })} /><span><strong>Resumen semanal</strong></span></label>
        <span className="muted xs">Facturas vencidas, proyectos que se pasan o consumen rápido, meses sin facturar, contratos por vencer y clientes en riesgo. Con finanzas, de toda la agencia; si no, lo que cada persona tiene a cargo.</span>
        {s.digest_enabled && (
          <div className="row wrap nt-slot">
            <select className="select" value={Number(s.digest_dow)} onChange={e => set({ digest_dow: Number(e.target.value) })} aria-label="Día del resumen">{days.map(d => <option key={d} value={d}>{dayName(d)}</option>)}</select>
            <input className="input nt-time" type="time" step={900} value={s.digest_time} onChange={e => set({ digest_time: e.target.value })} aria-label="Hora del resumen" aria-invalid={show('digest') || undefined} />
          </div>
        )}
        {show('digest') && <p className="field-error" role="alert">{errors.digest}</p>}
      </div>
      <div className="row wrap nt-actions">
        {(hint || error) && <span className={'small form-summary' + (!tried && !error ? ' muted' : '')} role={error || tried ? 'alert' : undefined}>{error || hint}</span>}
        <span className="grow" />
        {dirty && <button type="button" className="btn" data-variant="outline" data-size="sm" onClick={() => { const x = JSON.parse(orig) as NotifySettings; setS(copy(x)); setTried(false); setError(''); }}>Descartar</button>}
        <button type="button" className="btn" data-size="sm" onClick={() => void save()} disabled={busy}>{busy ? 'Guardando…' : 'Guardar notificaciones'}</button>
      </div>
    </fieldset>
  );
}
