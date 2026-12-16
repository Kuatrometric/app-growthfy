// La campana de la barra superior: las alertas agrupadas por cliente, el número rojo solo con lo crítico sin leer, marcar leída, posponer,
// silenciar una categoría y «Mis alertas». El mismo marcado que #notif-pop en apps/app/index.html (clases de packages/ui/src/shell.css).
import { useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { CATEGORIES } from '@growthfy/core/alerts.js';
import { alertIcon, alertLabel, groupCats, groupIcon, sevLabel } from '@growthfy/client/alerts/model.js';
import { Dialog } from '../../../components/dialog.tsx';
import { Icon } from '../../../components/icon.tsx';
import {
  alertsKey, closeBell, markMany, markRead, muteFromGroup, openBell, snooze, toggleBellGroup, toggleMute, useAlerts, useBell, useMuted, useOpenAlert,
  type Alert, type AlertGroup,
} from '../../../lib/alerts.ts';
import { useFormat } from '../../../lib/format.ts';
import { useCurrentSession } from '../../../lib/session-context.ts';
import { toast } from '../../../lib/toast.ts';

export function Bell() {
  const session = useCurrentSession();
  const { fmt } = useFormat();
  const qc = useQueryClient();
  const key = alertsKey(session.tenant.id, session.me.id);
  const view = useAlerts(session.tenant.id, session.me.id);
  const muted = useMuted();
  const { open, expanded } = useBell();
  const openAlert = useOpenAlert();
  const [prefs, setPrefs] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const outside = (e: MouseEvent) => { if (!root.current?.contains(e.target as Node)) closeBell(); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { closeBell(); button.current?.focus(); } };
    // el clic que la abrió (por ejemplo, desde Inicio) no la cierra en el mismo evento
    const t = setTimeout(() => document.addEventListener('click', outside));
    document.addEventListener('keydown', esc);
    return () => { clearTimeout(t); document.removeEventListener('click', outside); document.removeEventListener('keydown', esc); };
  }, [open]);

  const crit = view.critical.length, count = view.unread.length;
  const label = crit ? crit + ' alertas críticas sin leer' + (count > crit ? ' y ' + (count - crit) + ' alertas más' : '') : count ? count + ' alertas sin leer, ninguna crítica' : 'Alertas';
  const isOpen = (g: AlertGroup) => g.items.length === 1 || !!expanded[g.key];
  const snoozeGroup = async (g: AlertGroup) => {
    for (const a of [...g.items]) await snooze(qc, key, a);
    toast('info', 'Pospusiste ' + fmt.plural(g.items.length, 'alerta', 'alertas') + ' de ' + g.label, 'Vuelven mañana si siguen pendientes.');
  };

  return (
    <>
      <div className="popover" id="notif-pop" ref={root}>
        <button ref={button} type="button" className={'btn icon-btn bell-btn' + (crit ? ' ringing' : '')} data-variant="ghost" data-size="icon-sm" aria-expanded={open} aria-controls="notif-panel"
          aria-label={label} onClick={() => (open ? closeBell() : openBell())}>
          <Icon name="bell" />
          {crit > 0 && <span className="bell-count crit">{crit > 99 ? '99+' : crit}</span>}
          {!crit && count > 0 && <span className="bell-dot" aria-hidden="true" />}
        </button>
        <div className="flush" id="notif-panel" data-popover aria-hidden={!open} data-align="end" inert={!open}>
          <div className="notif-head">
            <span>Alertas
              {crit > 0 && <span className="notif-n crit">{fmt.plural(crit, 'crítica', 'críticas')}</span>}
              {count > 0 && <span className="notif-n">{count + ' sin leer'}</span>}</span>
            <span className="notif-actions">
              {count > 0 && <button type="button" className="btn" data-variant="ghost" data-size="xs" onClick={() => void markMany(qc, key, view.unread)}>Marcar todo como leído</button>}
            </span>
          </div>
          <div className="notif-list">
            {view.error && <p className="muted small" role="alert">{'No se pudieron cargar las alertas: ' + view.error}</p>}
            {view.groups.map(g => (
              <section key={g.key} className={'notif-group' + (g.items.length > 1 ? ' multi' : '') + (isOpen(g) ? ' open' : '')} aria-label={g.label}>
                {g.items.length > 1 && (
                  <button type="button" className={'notif notif-ghead sev-' + g.severity + (g.unread ? '' : ' acked')} aria-expanded={isOpen(g)} onClick={() => toggleBellGroup(g.key)}>
                    <span className="ic"><Icon name={groupIcon(g)} className="i sm" /></span>
                    <span className="notif-gtext">
                      <span className="muted xs"><span className="sev-tag">{sevLabel(g.severity)}</span><span>{g.label}</span></span>
                      <strong>{isOpen(g) ? fmt.plural(g.items.length, 'alerta', 'alertas') : g.top.title}</strong>
                      <span className="muted xs">{(isOpen(g) ? '' : 'y ' + fmt.plural(g.items.length - 1, 'alerta más', 'alertas más')) + (g.unread ? (isOpen(g) ? '' : ' · ') + g.unread + ' sin leer' : '')}</span>
                    </span>
                    <Icon name="chevron-down" className="i sm notif-chev" />
                  </button>
                )}
                {isOpen(g) && g.items.map(n => (
                  <AlertRow key={n.id} n={n} nested={g.items.length > 1} groupLabel={g.label} onOpen={() => openAlert(n)}
                    onRead={() => void markRead(qc, key, n)} onSnooze={() => void snooze(qc, key, n)} />
                ))}
                {g.items.length > 1 && isOpen(g) && (
                  <div className="notif-gactions">
                    {g.unread > 0 && <button type="button" className="btn" data-variant="ghost" data-size="xs" onClick={() => void markMany(qc, key, g.items)}><Icon name="check" className="i sm" />Marcar leídas</button>}
                    <button type="button" className="btn" data-variant="ghost" data-size="xs" onClick={() => void snoozeGroup(g)}><Icon name="clock" className="i sm" />Posponer un día</button>
                    {groupCats(g, muted).map(c => (
                      <button key={c.key} type="button" className="btn" data-variant="ghost" data-size="xs" title={'No mostrar más avisos de ' + c.short + ' (las críticas se ven igual)'}
                        onClick={() => muteFromGroup(c.key)}>{'Silenciar ' + c.short}</button>
                    ))}
                  </div>
                )}
              </section>
            ))}
            {!view.loading && !view.items.length && (
              <div className="empty-state compact bare">
                <span className="ic"><Icon name="inbox" /></span>
                <strong>No tenés alertas pendientes</strong><span className="small">Te avisamos acá cuando un proyecto mensual se pase de horas, una factura venza o un contrato esté por terminar.</span>
              </div>
            )}
          </div>
          <div className="notif-foot">
            <span className="grow" />
            <button type="button" className="btn" data-variant="ghost" data-size="xs" onClick={() => setPrefs(true)}>Mis alertas</button>
          </div>
        </div>
      </div>

      <Dialog open={prefs} onRequestClose={() => setPrefs(false)} className="dialog" labelledBy="alert-prefs-head" describedBy="alert-prefs-desc">
        <div className="sm:max-w-md">
          <button type="button" aria-label="Cerrar" onClick={() => setPrefs(false)}><Icon name="x" /></button>
          <header><h2 id="alert-prefs-head">Mis alertas</h2>
            <p id="alert-prefs-desc">Elegí qué querés ver en la campana. Las críticas te llegan siempre.</p></header>
          <section className="stack-sm">
            {(CATEGORIES as { key: string; label: string }[]).map(c => (
              <label key={c.key} className="row small check"><input className="input" type="checkbox" role="switch" checked={!muted.includes(c.key)} onChange={() => toggleMute(c.key)} /><span>{c.label}</span></label>
            ))}
          </section>
          <footer><button type="button" className="btn" onClick={() => setPrefs(false)}>Listo</button></footer>
        </div>
      </Dialog>
    </>
  );
}

function AlertRow({ n, nested, groupLabel, onOpen, onRead, onSnooze }: { n: Alert; nested: boolean; groupLabel: string; onOpen: () => void; onRead: () => void; onSnooze: () => void }) {
  return (
    <div className={'notif sev-' + n.severity + (n.read_at ? ' acked' : '') + (nested ? ' nested' : '')} tabIndex={0} onClick={onOpen}
      onKeyDown={e => { if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); onOpen(); } }}>
      <span className="ic"><Icon name={alertIcon(n)} className="i sm" /></span>
      <div>
        <div className="muted xs"><span className="sev-tag">{sevLabel(n.severity)}</span><span>{nested ? alertLabel(n) : groupLabel + ' · ' + alertLabel(n)}</span></div>
        <div><strong>{n.title}</strong></div>
        <div className="muted xs">{n.detail}</div>
      </div>
      <span className="notif-btns">
        {!n.read_at && <button type="button" className="btn" data-variant="ghost" data-size="icon-xs" aria-label="Marcar leída" title="Marcar leída" onClick={e => { e.stopPropagation(); onRead(); }}>
          <Icon name="check" className="i sm" /></button>}
        <button type="button" className="btn" data-variant="ghost" data-size="icon-xs" aria-label="Posponer un día" title="Posponer un día" onClick={e => { e.stopPropagation(); onSnooze(); }}>
          <Icon name="clock" className="i sm" /></button>
      </span>
    </div>
  );
}
