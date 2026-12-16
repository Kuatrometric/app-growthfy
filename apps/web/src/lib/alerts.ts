// Alertas (la campana y el bloque de Inicio): la misma lista que la campana de Alpine (apps/app/js/alerts.js), con las mismas reglas
// (packages/client/src/alerts/model.js). Vive en lib/ porque la usan la campana del shell y la pantalla Inicio, y una feature no importa de otra.
// Se leen al entrar, cada minuto, al volver a la pestaña y después de cada escritura (emitChange invalida todo).
import { useMemo, useSyncExternalStore } from 'react';
import { useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { api } from '@growthfy/client/alerts/index.js';
import { CAT_SHORT, MUTE_KEY, alertTarget, fillRefs, visibleAlerts } from '@growthfy/client/alerts/model.js';
import { emptyIndex, groupAlerts } from '@growthfy/core/alert-groups.js';
import { errorText } from './errors.ts';
import { MIGRATED, alpineHref, screens } from './screens.ts';
import { useCurrentSession } from './session-context.ts';
import { toast } from './toast.ts';

export interface Alert {
  id: string; event_key: string; rule: string; severity: 'critical' | 'warning' | 'info'; title: string; detail?: string;
  entity_type?: string; entity_id?: string; read_at?: string | null; snoozed_until?: string | null;
}
export interface AlertGroup { key: string; label: string; kind: string; items: Alert[]; top: Alert; severity: Alert['severity']; unread: number; critical: number }
type RefIndex = ReturnType<typeof emptyIndex>;
interface AlertsData { all: Alert[]; idx: RefIndex }

// ---------------------------------------------------------------- lectura
// El índice de clientes se guarda entre lecturas (por agencia): solo se piden las referencias nuevas.
let refs: { tid: string; idx: RefIndex } = { tid: '', idx: emptyIndex() };

export const alertsKey = (tid: string, meId: string) => ['alerts', tid, meId] as const;

async function loadAlerts(tid: string): Promise<AlertsData> {
  if (refs.tid !== tid) refs = { tid, idx: emptyIndex() };
  const all = (await api().list()) as Alert[];
  try { await fillRefs(all, refs.idx, need => api().refs(need, tid) as Promise<Record<string, unknown[]>>); } catch { /* sin el índice se agrupa por entidad */ }
  return { all, idx: refs.idx };
}

/** Las alertas de la persona. `enabled` = false en las pruebas que no las necesitan. */
export const useAlertsQuery = (tid: string, meId: string) => useQuery({
  queryKey: alertsKey(tid, meId), queryFn: () => loadAlerts(tid), refetchInterval: 60_000, refetchOnWindowFocus: true,
});

// ---------------------------------------------------------------- categorías silenciadas (por navegador, la misma clave que Alpine)
const muteListeners = new Set<() => void>();
let mutedCache: { raw: string | null; list: string[] } = { raw: null, list: [] };
function readMuted(): string[] {
  let raw: string | null = null;
  try { raw = localStorage.getItem(MUTE_KEY); } catch { /* sin almacenamiento */ }
  if (raw !== mutedCache.raw) { let list: string[] = []; try { list = JSON.parse(raw || '[]') as string[]; } catch { list = []; } mutedCache = { raw, list }; }
  return mutedCache.list;
}
export const useMuted = () => useSyncExternalStore(l => { muteListeners.add(l); return () => { muteListeners.delete(l); }; }, readMuted);
export function toggleMute(key: string): void {
  const m = readMuted(), next = m.includes(key) ? m.filter(k => k !== key) : [...m, key];
  try { localStorage.setItem(MUTE_KEY, JSON.stringify(next)); } catch { /* vale hasta recargar */ }
  for (const l of muteListeners) l();
}
export function muteFromGroup(key: string): void {
  if (!readMuted().includes(key)) toggleMute(key);
  toast('info', 'Silenciaste las alertas de ' + ((CAT_SHORT as Record<string, string>)[key] || key), 'Las críticas te siguen llegando. Las volvés a activar en «Mis alertas».');
}

// ---------------------------------------------------------------- lo que se ve
export interface AlertsView { loading: boolean; error: string; all: Alert[]; items: Alert[]; unread: Alert[]; critical: Alert[]; groups: AlertGroup[] }

export function useAlerts(tid: string, meId: string): AlertsView {
  const q = useAlertsQuery(tid, meId);
  const muted = useMuted();
  return useMemo(() => {
    const all = q.data?.all ?? [];
    const items = visibleAlerts(all, muted) as Alert[];
    const unread = items.filter(a => !a.read_at);
    return { loading: q.isPending, error: q.error ? errorText(q.error) : '', all, items, unread, critical: unread.filter(a => a.severity === 'critical'),
      groups: q.data ? groupAlerts(items, q.data.idx) as AlertGroup[] : [] };
  }, [q.data, q.isPending, q.error, muted]);
}

// ---------------------------------------------------------------- leída / pospuesta (al toque en la caché; la base lo guarda atrás)
export async function setAlertState(qc: QueryClient, key: readonly unknown[], a: Alert, patch: Partial<Alert>): Promise<void> {
  const next = { ...a, ...patch };
  qc.setQueryData<AlertsData>(key, d => d && { ...d, all: d.all.map(x => (x.event_key === a.event_key ? next : x)) });
  try { await api().setState(next); }
  catch (e) { toast('error', 'No se pudo guardar el estado de la alerta', errorText(e)); }
}
const nowIso = () => new Date().toISOString();
export const markRead = (qc: QueryClient, key: readonly unknown[], a: Alert) => setAlertState(qc, key, a, { read_at: nowIso() });
export const snooze = (qc: QueryClient, key: readonly unknown[], a: Alert, hours = 24) =>
  setAlertState(qc, key, a, { snoozed_until: new Date(Date.now() + hours * 36e5).toISOString(), read_at: nowIso() });
export async function markMany(qc: QueryClient, key: readonly unknown[], list: Alert[]) { for (const a of list.filter(x => !x.read_at)) await markRead(qc, key, a); }

// ---------------------------------------------------------------- adónde lleva
/** La pantalla de la alerta: una ruta de esta app (con la entidad en su parámetro) o la app de Alpine (#/<path>?open=<id>, que la abre). */
export type AlertDest = { to: string; search: Record<string, string> } | { href: string } | null;
export function alertDest(a: Alert, persona = ''): AlertDest {
  const t = alertTarget(a) as { module: string; method: string | null; param?: string } | null;
  if (!t) return null;
  const route = MIGRATED[t.module];
  if (route) return { to: route, search: t.param && a.entity_id ? { [t.param]: a.entity_id } : {} };
  const path = screens.find(s => s.id === t.module)?.path ?? '';
  return { href: alpineHref(path + (t.method && a.entity_id ? '?open=' + encodeURIComponent(a.entity_id) : ''), persona) };
}

// ---------------------------------------------------------------- la campana abierta desde afuera (Inicio: «Ver las N alertas» o un grupo)
type BellState = { open: boolean; expanded: Record<string, boolean> };
let bell: BellState = { open: false, expanded: {} };
const bellListeners = new Set<() => void>();
const setBell = (next: BellState) => { bell = next; for (const l of bellListeners) l(); };
export const useBell = () => useSyncExternalStore(l => { bellListeners.add(l); return () => { bellListeners.delete(l); }; }, () => bell);
export const openBell = (groupKey?: string) => setBell({ open: true, expanded: groupKey ? { ...bell.expanded, [groupKey]: true } : bell.expanded });
export const closeBell = () => setBell({ ...bell, open: false });
export const toggleBellGroup = (key: string) => setBell({ ...bell, expanded: { ...bell.expanded, [key]: !bell.expanded[key] } });

/** Abre una alerta: la marca leída, cierra la campana y va a su pantalla (abre la entidad). */
export function useOpenAlert() {
  const session = useCurrentSession();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const key = alertsKey(session.tenant.id, session.me.id);
  return (a: Alert) => {
    void markRead(qc, key, a);
    closeBell();
    const d = alertDest(a, session.me.id);
    if (!d) return;
    if ('href' in d) location.href = d.href;
    else void navigate({ to: d.to as '/', search: d.search as never });
  };
}
