// La lista de gastos: una fila por gasto, que se abre con clic, Enter o espacio. Las marcas dicen si es por cuenta del cliente, re-facturable o ya re-facturado.
import type { KeyboardEvent } from 'react';
import { LABELS } from '@growthfy/core/labels.js';
import { currencySymbol } from '@growthfy/core/format.js';
import { invoiceText } from '@growthfy/client/expenses/model.js';
import { Icon } from '../../../components/icon.tsx';
import { useFormat } from '../../../lib/format.ts';
import type { ClientRef, Expense, InvoiceRef, ProjectRef } from '../types.ts';

interface Props {
  expenses: Expense[];
  clients: ClientRef[];
  projects: ProjectRef[];
  invoices: InvoiceRef[];
  onOpen: (x: Expense) => void;
}

const kindLabel = (k: string) => (LABELS.expenseKind as Record<string, string>)[k] ?? k;

export function ExpenseTable({ expenses, clients, projects, invoices, onOpen }: Props) {
  const { fmt, currency } = useFormat();
  const client = (id: string | null) => clients.find(c => c.id === id);
  const project = (id: string | null) => projects.find(p => p.id === id);
  const where = (x: Expense) => [client(x.client_id)?.name, project(x.project_id)?.name].filter(Boolean).join(' · ');
  const onKey = (e: KeyboardEvent, x: Expense) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onOpen(x); } };

  return (
    <div className="list-wrap">
      <table className="tbl exp-table">
        <thead><tr><th>Fecha</th><th>Descripción</th><th className="hide-md">Proveedor</th><th className="hide-sm">Tipo</th><th className="hide-sm">Cliente / proyecto</th><th className="num">Monto</th></tr></thead>
        <tbody>
          {expenses.map(x => {
            const fx = x.currency !== currency && x.fx_rate;
            return (
              <tr key={x.id} tabIndex={0} aria-label={'Abrir gasto ' + x.description} onClick={() => onOpen(x)} onKeyDown={e => onKey(e, x)}>
                <td className="c-date nowrap hide-sm">{fmt.fmtShort(x.date)}</td>
                <td className="c-desc">
                  <div className="t-title">{x.description}</div>
                  <div className="t-sub show-sm">{[x.supplier, kindLabel(x.kind)].filter(Boolean).join(' · ')}</div>
                  {(x.pass_through || x.rebillable || x.invoice_id) && (
                    <span className="flags">
                      {x.pass_through && <span className="badge xs" data-variant="outline" title="Pagado por cuenta del cliente: no es costo ni ingreso">Por cuenta del cliente</span>}
                      {x.rebillable && !x.invoice_id && <span className="badge xs warn" data-variant="outline" title="Pendiente de re-facturar"><Icon name="clock" className="i xs" />Re-facturable</span>}
                      {x.invoice_id && <span className="badge xs ok" data-variant="outline"><Icon name="receipt" className="i xs" />{invoiceText(invoices.find(i => i.id === x.invoice_id))}</span>}
                    </span>
                  )}
                </td>
                <td className="hide-md muted">{x.supplier || '—'}</td>
                <td className="hide-sm muted">{kindLabel(x.kind)}</td>
                <td className="c-meta">
                  <span className="show-sm-inline">{fmt.fmtShort(x.date) + (where(x) ? ' · ' + where(x) : '')}</span>
                  {x.client_id && <div className="hide-sm">{client(x.client_id)?.name ?? ''}</div>}
                  {x.project_id && <div className="t-sub hide-sm">{project(x.project_id)?.name ?? ''}</div>}
                  {!where(x) && <span className="muted hide-sm">Agencia</span>}
                </td>
                <td className="c-amount num key">
                  <span className="money" title={fx ? `Tipo de cambio: ${currencySymbol(currency)} ${fmt.num(x.fx_rate, 2)} por ${currencySymbol(x.currency)}` : undefined}>{fmt.fmtCents(x.amount_cents, x.currency)}</span>
                  {fx && <span className="touch-hint nowrap">{`Cambio ${currencySymbol(currency)} ${fmt.num(x.fx_rate, 2)}`}</span>}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
