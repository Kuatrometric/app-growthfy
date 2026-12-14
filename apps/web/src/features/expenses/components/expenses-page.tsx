// Pantalla Gastos: freelancers, herramientas, pauta y otros gastos, por mes. Lo pagado por cuenta del cliente (pass_through)
// no cuenta como costo ni ingreso; lo re-facturable aparece en Facturación → «Por facturar». La misma pantalla que apps/app/features/expenses/.
import { useMemo, useState } from 'react';
import { usePermission } from '@growthfy/react';
import { LABELS } from '@growthfy/core/labels.js';
import { MANAGE, VIEW, expenseDraft, expenseTotals, filterExpenses, monthName, monthOptions, newExpenseDraft, shiftMonth } from '@growthfy/client/expenses/model.js';
import { PageHeader } from '../../../components/page-header.tsx';
import { Icon } from '../../../components/icon.tsx';
import { useFormat } from '../../../lib/format.ts';
import { useCurrentSession } from '../../../lib/session-context.ts';
import { useExpenses } from '../api/get-expenses.ts';
import type { ExpenseRow } from '../api/save-expense.ts';
import type { Expense, ExpenseDraft, ExpenseFilters } from '../types.ts';
import { ExpenseStats, type Totals } from './expense-stats.tsx';
import { ExpenseFiltersBar } from './expense-filters.tsx';
import { ExpenseTable } from './expense-table.tsx';
import { ExpenseDrawer } from './expense-drawer.tsx';

const NO_FILTERS = { q: '', kind: '', client: '', project: '', pass: '' };
const kindLabel = (k: string) => (LABELS.expenseKind as Record<string, string>)[k] ?? k;

export function ExpensesPage({ invoicesHref }: { invoicesHref: string }) {
  const session = useCurrentSession();
  const { fmt, currency, reportCurrency } = useFormat();
  const canView = usePermission(VIEW);
  const canManage = usePermission(MANAGE);
  const canSeeInvoices = usePermission('facturacion:view');
  const today = session.today as string;
  const [filters, setFilters] = useState<ExpenseFilters>({ month: today.slice(0, 7), ...NO_FILTERS });
  const [draft, setDraft] = useState<ExpenseDraft | null>(null);
  const [notice, setNotice] = useState('');
  const query = useExpenses(canView);
  const data = query.data;

  const patch = (p: Partial<ExpenseFilters>) => setFilters(f => ({ ...f, ...p }));
  const clearFilters = () => setFilters(f => ({ ...f, ...NO_FILTERS }));
  const month = filters.month;
  const filtersActive = !!(filters.q || filters.kind || filters.client || filters.project || filters.pass);

  const shown = useMemo<Expense[]>(() => {
    if (!data) return [];
    const where = (x: Expense) => [data.clients.find(c => c.id === x.client_id)?.name, data.projects.find(p => p.id === x.project_id)?.name, kindLabel(x.kind)].join(' ');
    return filterExpenses(data.expenses, filters, where);
  }, [data, filters]);
  const totals = expenseTotals(shown, reportCurrency, { rates: data?.rates ?? [], base: currency }) as Totals;
  const months = monthOptions(data?.expenses ?? [], today, month) as { key: string; label: string }[];
  const prevCount = month && data ? data.expenses.filter(x => String(x.date).slice(0, 7) === shiftMonth(month, -1)).length : 0;
  const loading = query.isPending && canView;

  const openCreate = () => { setNotice(''); setDraft(newExpenseDraft({ date: today, currency }) as ExpenseDraft); };
  const openExpense = (x: Expense) => { setNotice(''); setDraft(expenseDraft(x) as ExpenseDraft); };
  const onSaved = (row: ExpenseRow) => {
    setDraft(null);
    setNotice(`${row.id ? 'Gasto actualizado' : 'Gasto cargado'}: ${row.description} · ${fmt.fmtCents(row.amount_cents, row.currency)}`);
    if (month && row.date.slice(0, 7) !== month) patch({ month: row.date.slice(0, 7) });   // que se vea el gasto recién cargado
  };
  const onDeleted = () => { setNotice(`Gasto eliminado: ${draft?.description ?? ''}`); setDraft(null); };

  return (
    <section className="page billing" data-module="expenses">
      <PageHeader title="Gastos" description="Freelancers, herramientas y pauta; lo que se re-factura al cliente no es costo.">
        {canView && month !== today.slice(0, 7) && <button type="button" className="btn" data-variant="ghost" data-size="sm" onClick={() => patch({ month: today.slice(0, 7) })}>Este mes</button>}
        {canView && (
          <div className="row gap-xs">
            <button type="button" className="btn" data-variant="outline" data-size="icon-sm" aria-label="Mes anterior" onClick={() => patch({ month: shiftMonth(month || today.slice(0, 7), -1) })}><Icon name="chevron-right" className="i rot-180" /></button>
            <label className="select-wrap month-pick"><span className="sr-only">Mes</span>
              <select className="select" value={month} onChange={e => patch({ month: e.target.value })}>
                <option value="">Todos los meses</option>
                {months.map(m => <option key={m.key} value={m.key}>{m.label}</option>)}
              </select></label>
            <button type="button" className="btn" data-variant="outline" data-size="icon-sm" aria-label="Mes siguiente" onClick={() => patch({ month: shiftMonth(month || today.slice(0, 7), 1) })}><Icon name="chevron-right" /></button>
          </div>
        )}
        {canManage && <button type="button" className="btn" data-size="sm" onClick={openCreate}><Icon name="plus" />Cargar gasto</button>}
      </PageHeader>

      {!canView ? (
        <div className="empty-state">
          <span className="ic"><Icon name="lock" /></span>
          <strong>No tenés acceso a Gastos</strong>
          <span className="small">Pedile a quien administra la agencia el permiso «Ver gastos».</span>
        </div>
      ) : (
        <div className="stack-lg">
          {notice && <div className="alert" role="status"><Icon name="check" /><section><p>{notice}</p></section></div>}
          {query.isError ? (
            <div className="alert" data-variant="destructive" role="alert"><Icon name="alert" />
              <section><p>{'No se pudieron cargar los gastos: ' + (query.error instanceof Error ? query.error.message : String(query.error))}</p>
                <button type="button" className="btn mt-sm" data-variant="outline" data-size="sm" onClick={() => void query.refetch()}>Reintentar</button></section></div>
          ) : (
            <ExpenseStats totals={totals} count={shown.length} loading={loading} />
          )}
          <div className="stack">
            <ExpenseFiltersBar filters={filters} onChange={patch} onClear={clearFilters} clients={data?.clients ?? []} projects={data?.projects ?? []} />
            {loading && (
              <div className="list-wrap" aria-busy="true" aria-label="Cargando gastos">
                <div className="stack-sm skeleton-list">{[1, 2, 3, 4, 5, 6].map(k => <div key={k} className="skeleton row" />)}</div>
              </div>
            )}
            {data && shown.length > 0 && <ExpenseTable expenses={shown} clients={data.clients} projects={data.projects} invoices={data.invoices} onOpen={openExpense} />}
            {data && !shown.length && (
              <div className="empty-state">
                <span className="ic"><Icon name={filtersActive ? 'search' : 'wallet'} /></span>
                <strong>{filtersActive ? 'Nada coincide con los filtros' : month ? 'No hay gastos en ' + monthName(month).toLowerCase() : 'Todavía no hay gastos'}</strong>
                {!filtersActive && canManage && <span className="small">Cargá freelancers, herramientas o pauta para ver el costo real de cada cliente.</span>}
                {!filtersActive && (
                  <div className="row wrap ctr">
                    {prevCount > 0 && <button type="button" className="btn" data-variant="outline" data-size="sm" onClick={() => patch({ month: shiftMonth(month, -1) })}>{`Ver el mes anterior (${fmt.plural(prevCount, 'gasto', 'gastos')})`}</button>}
                    {canManage && <button type="button" className="btn" data-size="sm" onClick={openCreate}>Cargar gasto</button>}
                  </div>
                )}
                {filtersActive && <button type="button" className="btn" data-variant="outline" data-size="sm" onClick={clearFilters}>Limpiar filtros</button>}
              </div>
            )}
          </div>
        </div>
      )}

      {draft && data && (
        <ExpenseDrawer key={draft.id ?? 'new'} initial={draft} data={data} canManage={canManage} canSeeInvoices={canSeeInvoices} invoicesHref={invoicesHref}
          onClose={() => setDraft(null)} onSaved={onSaved} onDeleted={onDeleted} />
      )}
    </section>
  );
}
