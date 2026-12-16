// Pantalla Equipo: personas (rol, puesto, capacidad, costo y tarifa por hora, excepciones de permisos), las IA del equipo, invitaciones
// y roles con su matriz de permisos. La misma pantalla que apps/app/features/team/; reglas y textos en packages/client/src/team/model.js.
// La base protege lo importante (RLS + triggers): solo equipo:manage cambia personas y roles, quien creó la agencia no se desactiva ni pierde
// el rol con «*», nadie se quita a sí mismo equipo:manage y siempre queda alguien activo que administre el equipo. Acá se avisa antes de guardar.
import { useEffect, useRef, useState, type RefObject } from 'react';
import { shortcutBlocked, useShortcuts } from '@growthfy/react';
import { UTIL_ICON, UTIL_TEXT, utilPace } from '@growthfy/core/agency.js';
import { filterAgents, filterMembers, ovText, roleName, teamKpis } from '@growthfy/client/team/model.js';
import '@growthfy/ui/team.css';
import { ModulePage } from '../../../components/module-page.tsx';
import { Icon } from '../../../components/icon.tsx';
import { Money } from '../../../components/money.tsx';
import { useFormat } from '../../../lib/format.ts';
import { toast } from '../../../lib/toast.ts';
import { useCurrentSession } from '../../../lib/session-context.ts';
import { useTeam } from '../api/get-team.ts';
import { explain } from '../api/team-actions.ts';
import type { Agent, Member, Role, TeamData, Util } from '../types.ts';
import { useTeamView, type TeamView } from './shared.ts';
import { Avatar } from './avatar.tsx';
import { RolesTab } from './roles-tab.tsx';
import { MatrixTab } from './matrix-tab.tsx';
import { InviteDialog } from './invite-dialog.tsx';
import { MemberDrawer } from './member-drawer.tsx';
import { RoleDrawer } from './role-drawer.tsx';
import { AgentDrawer } from './agent-drawer.tsx';

type Tab = 'people' | 'roles' | 'matrix';
type Show = 'active' | 'inactive' | 'all';
type Pace = 'pace-ok' | 'pace-warn' | 'pace-over';
/** Qué panel está abierto. */
type Open =
  | { kind: 'invite'; ai: boolean }
  | { kind: 'member'; id: string }
  | { kind: 'agent'; id: string }
  | { kind: 'role'; role: Role | null; copy: boolean }
  | null;

interface Props {
  /** Abrir la ficha de esta persona o IA (#/equipo?person=<id>: las alertas, también desde Alpine). */
  focusPerson?: string;
  /** Abrir «Invitar» al entrar (#/equipo?invite=1: los primeros pasos de Inicio). */
  invite?: boolean;
  /** Avisa que ya se abrió, para sacarlo de la dirección. */
  onFocused?: () => void;
}

export function TeamPage({ focusPerson = '', invite = false, onFocused }: Props) {
  const view = useTeamView();
  const session = useCurrentSession();
  const query = useTeam(session);
  const data = query.data;
  const [tab, setTab] = useState<Tab>('people');
  const [q, setQ] = useState('');
  const [show, setShow] = useState<Show>('active');
  const [open, setOpen] = useState<Open>(null);
  const search = useRef<HTMLInputElement>(null);
  const focused = useRef('');

  const openInvite = (ai = false) => {
    if (!data) return;
    if (!view.canManage) { if (view.canManageAI) setOpen({ kind: 'invite', ai: true }); return; }
    setOpen({ kind: 'invite', ai });
  };
  const openRole = (role: Role | null = null, copy = false) => { if (!role && !view.canManage) return; setOpen({ kind: 'role', role, copy }); };

  // Desde los primeros pasos de Inicio: abre «Invitar» una vez, cuando están los datos.
  const invited = useRef(false);
  useEffect(() => {
    if (!invite || !data || invited.current) return;
    invited.current = true;
    openInvite();
    onFocused?.();
  }, [invite, data]);

  // Desde una alerta: abre la ficha de esa persona (o IA) una vez, cuando están los datos.
  useEffect(() => {
    if (!focusPerson || !data || focused.current === focusPerson) return;
    focused.current = focusPerson;
    setTab('people');
    if (data.agents.some(a => a.id === focusPerson)) setOpen({ kind: 'agent', id: focusPerson });
    else if (data.members.some(m => m.id === focusPerson)) setOpen({ kind: 'member', id: focusPerson });
    else toast('error', 'No se encontró a esa persona', 'Puede que se haya dado de baja o que no tengas acceso.');
    onFocused?.();
  }, [focusPerson, data]);

  // «/» busca una persona; C invita (Personas) o crea un rol (Roles y Permisos). Los mismos atajos que en Alpine.
  useShortcuts(e => {
    if (open || shortcutBlocked(e)) return;
    if (e.key === '/') { e.preventDefault(); setTab('people'); requestAnimationFrame(() => search.current?.focus()); }
    else if (e.key.toLowerCase() === 'c' && view.canManage) { e.preventDefault(); if (tab === 'people') openInvite(); else openRole(); }
  }, view.canView);

  const loadError = query.error ? 'No se pudo cargar el equipo: ' + explain(query.error) : data?.agentsError ?? '';
  const close = () => setOpen(null);

  return (
    <ModulePage id="team">
      <div className="page-head">
        <div>
          <h1>Equipo</h1>
          <p className="muted small">{view.hoursOn ? 'Quiénes trabajan, cuántas horas tienen, cuánto cuestan y qué puede cada rol.' : 'Quiénes trabajan en la agencia y qué puede hacer cada rol.'}</p>
        </div>
        {view.canView && (view.canManage || view.canManageAI) && (
          <div className="page-actions">
            {tab === 'people' && !view.canManage && <button type="button" className="btn" data-size="sm" onClick={() => openInvite(true)}><Icon name="sparkles" />Sumar IA</button>}
            {tab === 'people' && view.canManage && <button type="button" className="btn" data-size="sm" onClick={() => openInvite()}><Icon name="send" />Invitar <kbd className="kbd hide-sm">C</kbd></button>}
            {tab !== 'people' && view.canManage && <button type="button" className="btn" data-size="sm" onClick={() => openRole()}><Icon name="plus" />Nuevo rol</button>}
          </div>
        )}
      </div>

      {!view.canView ? (
        <div className="empty-state" data-kind="denied"><span className="ic"><Icon name="lock" /></span><strong>No tenés acceso al equipo</strong>
          <span className="muted small">Pedile a quien administra la agencia el permiso «Ver el equipo».</span></div>
      ) : (
        <div className="stack-lg">
          {loadError && (
            <div className="alert" data-variant="destructive" role="alert"><Icon name="alert" />
              <section><p>{loadError}</p><button type="button" className="btn mt-sm" data-variant="outline" data-size="sm" onClick={() => void query.refetch()}>Reintentar</button></section></div>
          )}

          <TeamStats data={data} view={view} />

          <div className="cl-tabs page-tabs" role="tablist" aria-label="Secciones del equipo">
            <button type="button" role="tab" aria-selected={tab === 'people'} onClick={() => setTab('people')}>Personas</button>
            <button type="button" role="tab" aria-selected={tab === 'roles'} onClick={() => setTab('roles')}>Roles {!!data?.roles.length && <span className="tab-count">{data.roles.length}</span>}</button>
            <button type="button" role="tab" aria-selected={tab === 'matrix'} onClick={() => setTab('matrix')}>Permisos</button>
          </div>

          {tab === 'people' && (
            <PeopleTab data={data} loading={query.isPending} view={view} q={q} setQ={setQ} show={show} setShow={setShow} search={search}
              onMember={id => setOpen({ kind: 'member', id })} onAgent={id => setOpen({ kind: 'agent', id })} />
          )}
          {tab === 'roles' && data && <RolesTab data={data} view={view} onOpen={openRole} />}
          {tab === 'matrix' && data && <MatrixTab data={data} view={view} />}
        </div>
      )}

      {data && open?.kind === 'invite' && <InviteDialog data={data} view={view} ai={open.ai} onClose={close} onAgain={() => { setOpen(null); requestAnimationFrame(() => openInvite()); }} />}
      {data && open?.kind === 'member' && <MemberDrawer key={open.id} id={open.id} data={data} view={view} onClose={close} />}
      {data && open?.kind === 'agent' && <AgentDrawer key={open.id} id={open.id} data={data} view={view} onClose={close} />}
      {data && open?.kind === 'role' && (
        <RoleDrawer key={(open.role?.id ?? 'new') + (open.copy ? ':copy' : '')} role={open.role} copy={open.copy} data={data} view={view}
          onClose={close} onDuplicate={r => setOpen({ kind: 'role', role: r, copy: true })} />
      )}
    </ModulePage>
  );
}

/** Personas activas, capacidad semanal, utilización de 30 días e invitaciones pendientes. */
function TeamStats({ data, view }: { data: TeamData | undefined; view: TeamView }) {
  const { fmt } = useFormat();
  const k = teamKpis(data?.members ?? [], data?.pendingIds ?? [], data?.utilTotal ?? null) as { active: number; inactive: number; capacity: number; pending: number; util: TeamData['utilTotal'] };
  const n = 2 + (view.showCapacity ? 1 : 0) + (view.canSeeUtil ? 1 : 0), none = !data;
  return (
    <div className="stats tm-kpis" data-n={n}>
      <div className="stat static"><span className="stat-label"><Icon name="users" className="i sm" />Personas activas</span>
        <span className="stat-value">{none ? '—' : k.active}</span>
        <span className="stat-foot">{k.inactive ? fmt.plural(k.inactive, 'inactiva', 'inactivas') : 'Sin personas inactivas'}</span></div>
      {view.showCapacity && (
        <div className="stat static"><span className="stat-label"><Icon name="clock" className="i sm" /><span className="hide-sm">Capacidad semanal</span><span className="show-sm">Capacidad / sem</span></span>
          <span className="stat-value"><Money text={none ? '—' : fmt.hoursText(k.capacity, 0)} /></span>
          <span className="stat-foot" title="Personas activas que ya entraron; no cuenta las invitaciones pendientes">De quienes ya entraron</span></div>
      )}
      {view.canSeeUtil && (
        <div className="stat static"><span className="stat-label"><Icon name="chart" className="i sm" /><span className="hide-sm">Utilización 30&nbsp;días</span><span className="show-sm">Utilización 30&nbsp;d</span></span>
          <span className="stat-value"><Money text={k.util ? fmt.pctText(k.util.utilization_pct, 0) : '—'} /></span>
          <span className="stat-foot">{k.util ? 'Facturable: ' + fmt.pctText(k.util.billable_pct, 0) : ''}</span></div>
      )}
      <div className="stat static"><span className="stat-label"><Icon name="mail" className="i sm" /><span className="hide-sm">Invitaciones pendientes</span><span className="show-sm">Invitaciones</span></span>
        <span className="stat-value">{none ? '—' : k.pending}</span>
        <span className="stat-foot" title="Todavía no eligieron su contraseña">Sin contraseña todavía</span></div>
    </div>
  );
}

interface PeopleProps {
  data: TeamData | undefined; loading: boolean; view: TeamView;
  q: string; setQ: (q: string) => void; show: Show; setShow: (s: Show) => void; search: RefObject<HTMLInputElement | null>;
  onMember: (id: string) => void; onAgent: (id: string) => void;
}

function PeopleTab({ data, loading, view, q, setQ, show, setShow, search, onMember, onAgent }: PeopleProps) {
  const { fmt } = useFormat();
  const roles = data?.roles ?? [], members = data?.members ?? [];
  const filtered = filterMembers(members, { q, show, roles, meId: view.meId }) as Member[];
  const agents = filterAgents(data?.agents ?? [], { q, show }) as Agent[];
  const pending = (m: Member) => !!data?.pendingIds.includes(m.id);
  const utilOf = (m: Member): Util | null => data?.util[m.id] ?? null;
  const utilVisible = (m: Member) => view.hoursOn && m.active !== false && (view.canSeeUtil || m.id === view.meId) && !!utilOf(m);
  const rate = (cents: number | null | undefined, cur?: string | null) => (cents != null && Number(cents) % 100 === 0 ? fmt.fmtCentsShort(cents, cur) : fmt.fmtCents(cents, cur));
  const roleText = (id: string) => (roleName(roles, id) as string).replace(' / ', ' / ');

  return (
    <div className="stack">
      <div className="toolbar tm-people-bar">
        <label className="search-field"><span className="sr-only">Buscar persona</span><Icon name="search" />
          <input ref={search} className="input" type="search" placeholder="Nombre, email, puesto o rol…" value={q} onChange={e => setQ(e.target.value)}
            onKeyDown={e => { if (e.key === 'Escape') { setQ(''); e.currentTarget.blur(); } }} />{!q && <kbd className="kbd">/</kbd>}</label>
        <div className="segmented" role="group" aria-label="Mostrar">
          {([['active', 'Activas'], ['inactive', 'Inactivas'], ['all', 'Todas']] as const).map(([v, l]) => (
            <button key={v} type="button" aria-pressed={show === v} onClick={() => setShow(v)}>{l}</button>
          ))}
        </div>
        <span className="grow" />{members.length > 0 && <span className="muted xs hide-sm">{fmt.plural(filtered.length, 'persona', 'personas')}</span>}
      </div>

      {loading && !members.length && <div className="stack-sm" aria-busy="true" aria-label="Cargando el equipo">{[1, 2, 3, 4, 5].map(k => <div key={k} className="skeleton row" />)}</div>}

      {(filtered.length > 0 || agents.length > 0) && (
        <div className="list-wrap">
          <table className="tbl rows-stack tm-people" aria-label="Personas del equipo">
            <thead><tr><th>Persona</th><th>Rol</th>{view.showCapacity && <th className="num">Capacidad</th>}{view.canSeeUtil && <th className="tm-util-h">Utilización 30 días</th>}
              {view.canSeeCosts && <><th className="num">Costo / h</th><th className="num">Tarifa / h</th></>}<th className="actions"><span className="sr-only">Acciones</span></th></tr></thead>
            <tbody>
              {filtered.map(m => {
                const u = utilOf(m), pace = u ? utilPace(u.utilization_pct) as Pace : 'pace-ok', ov = ovText(m) as string, off = m.active === false;
                return (
                  <tr key={m.id} className={off ? 'tm-off' : undefined} tabIndex={0} onClick={() => onMember(m.id)} onKeyDown={e => { if (e.key === 'Enter') onMember(m.id); }}>
                    <td className="c-main"><div className="row tm-person"><Avatar id={m.id} name={m.name} />
                      <div className="minw-0"><div className="t-title row gap-sm"><span className="key">{m.name}</span>
                        {m.id === view.meId && <span className="badge xs" data-variant="outline">Vos</span>}
                        {pending(m) && !off && !view.canSeeUtil && <span className="badge xs warn" data-variant="outline" title="Todavía no aceptó la invitación"><Icon name="mail" className="i xs" />Invitación pendiente</span>}
                        {off && <span className="badge xs" data-variant="outline">Inactiva</span>}</div>
                        <div className="t-sub cut" title={(m.title || 'Sin puesto') + (m.is_owner ? ' · creó la agencia' : '') + ' · ' + m.email}>
                          <span>{m.title || 'Sin puesto'}</span>{m.is_owner && <span className="keep">&nbsp;·&nbsp;creó la agencia</span>}<span className="keep tm-sep">&nbsp;·&nbsp;</span><span className="tm-email">{m.email}</span></div></div></div></td>
                    <td className="ctx tm-role-c" data-label="Rol"><span className="tm-role-v"><span>{roleText(m.role_id)}</span>
                      {ov && <span className="badge tm-ov" data-variant="outline" title={'Excepciones a su rol: ' + ov + ' (se ven en su ficha)'}>{ov}</span>}</span></td>
                    {view.showCapacity && <td className="num" data-label="Capacidad"><span>{fmt.hoursText(m.weekly_capacity_minutes, 1) + ' / sem'}</span></td>}
                    {view.canSeeUtil && (
                      <td className="tm-util-c" data-label="Utilización 30 días">
                        {utilVisible(m) && u ? (
                          <div className={'tm-util ' + pace} title={fmt.hoursText(u.logged) + ' cargadas de ' + fmt.hoursText(u.capacity) + ' de capacidad · facturable ' + fmt.pctText(u.billable_pct, 0)}>
                            <div className="burn" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(Math.max(0, Math.min(100, u.utilization_pct)))} aria-label={'Utilización de ' + m.name}>
                              <span style={{ width: Math.min(100, u.utilization_pct) + '%' }} /></div>
                            <span className="money xs">{fmt.pctText(u.utilization_pct, 0)}</span>
                            <span className="state tm-state" data-tone={pace.slice(5)}><Icon name={(UTIL_ICON as Record<Pace, string>)[pace]} className="i xs" /><span>{(UTIL_TEXT as Record<Pace, string>)[pace]}</span></span></div>
                        ) : pending(m) && !off ? (
                          <span className="badge xs warn tm-pend" data-variant="outline" title="Todavía no aceptó la invitación: no hay horas para medir"><Icon name="mail" className="i xs" />Invitación pendiente</span>
                        ) : <span className="nil">—</span>}
                      </td>
                    )}
                    {view.canSeeCosts && <>
                      <td className="num" data-label="Costo / h"><span className={m.cost_rate_cents == null ? 'money nil' : 'money'}>{m.cost_rate_cents != null ? rate(m.cost_rate_cents, m.rate_currency) : '—'}</span></td>
                      <td className="num" data-label="Tarifa / h"><span className={!m.bill_rate_cents ? 'money nil' : 'money'}>{m.bill_rate_cents ? rate(m.bill_rate_cents, m.rate_currency) : '—'}</span></td>
                    </>}
                    <td className="actions"><div className="row-actions">
                      <button type="button" className="btn" data-variant="ghost" data-size="icon-xs" aria-label={(view.canManage ? 'Editar a ' : 'Ver a ') + m.name} title={view.canManage ? 'Editar' : 'Ver'}
                        onClick={e => { e.stopPropagation(); onMember(m.id); }}><Icon name={view.canManage ? 'pencil' : 'eye'} className="i sm" /></button></div></td>
                  </tr>
                );
              })}
              {/* integrantes de IA: entran por el MCP (su token) en vez de por email */}
              {agents.map(a => (
                <tr key={a.id} className={a.active === false ? 'tm-off' : undefined} tabIndex={0} onClick={() => onAgent(a.id)} onKeyDown={e => { if (e.key === 'Enter') onAgent(a.id); }}>
                  <td className="c-main"><div className="row tm-person"><span className="av lg av-ai" aria-hidden="true"><Icon name="sparkles" /></span>
                    <div className="minw-0"><div className="t-title row gap-sm"><span className="key">{a.name}</span>
                      <span className="badge xs ai-badge" data-variant="outline" data-ai="working">IA</span>
                      {a.active !== false && a.can_admin && !(a.tokens || []).length && <span className="badge xs warn" data-variant="outline" title="Todavía no tiene token: no puede entrar">Sin acceso</span>}
                      {a.active === false && <span className="badge xs" data-variant="outline">Inactiva</span>}</div>
                      <div className="t-sub cut">{'Entra por MCP · de ' + (a.owner?.name || '—')}</div></div></div></td>
                  <td className="ctx tm-role-c" data-label="Rol"><span className="tm-role-v">{a.role?.name || '—'}</span></td>
                  {view.showCapacity && <td className="num" data-label="Capacidad"><span className="nil">—</span></td>}
                  {view.canSeeUtil && <td className="tm-util-c" data-label="Utilización 30 días"><span className="nil">—</span></td>}
                  {view.canSeeCosts && <><td className="num" data-label="Costo / h"><span className="nil">—</span></td><td className="num" data-label="Tarifa / h"><span className="nil">—</span></td></>}
                  <td className="actions"><div className="row-actions">
                    <button type="button" className="btn" data-variant="ghost" data-size="icon-xs" aria-label={'Abrir a ' + a.name} title="Abrir" onClick={e => { e.stopPropagation(); onAgent(a.id); }}><Icon name="pencil" className="i sm" /></button></div></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {view.canSeeUtil && filtered.length > 0 && (
        <p className="muted small tm-ulegend" aria-label="Qué significa cada estado de utilización">
          <span><span className="state" data-tone="ok"><Icon name="check" className="i xs" />En rango</span> 60–100&nbsp;%</span>
          <span><span className="state" data-tone="warn"><Icon name="trending-down" className="i xs" />Baja</span> menos de 60&nbsp;%</span>
          <span><span className="state" data-tone="over"><Icon name="alert" className="i xs" />Sobrecarga</span> más de 100&nbsp;%</span>
          <span>de la capacidad</span></p>
      )}
      {data && !filtered.length && (
        <div className="empty-state" data-kind={q || show === 'inactive' ? 'filter' : 'never'}><span className="ic"><Icon name="users" /></span>
          <strong>{q ? 'No hay personas que coincidan' : show === 'inactive' ? 'No hay personas inactivas' : 'Todavía no hay nadie en el equipo'}</strong>
          {view.canManage && !q && show !== 'inactive' && <span className="muted small">Invitá a tu equipo con «Invitar»: les llega un email para entrar.</span>}</div>
      )}
      {view.hoursOn && !view.canSeeCosts && members.length > 0 && (
        <p className="muted xs row gap-sm"><Icon name="lock" className="i sm" /> Los costos y tarifas por hora los ven solo quienes administran el equipo o las finanzas.</p>
      )}
    </div>
  );
}
