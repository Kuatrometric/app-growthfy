// Totales del filtro: convertido a la moneda de reporte, por moneda, costo de la agencia y por cuenta del cliente.
import { Icon } from '../../../components/icon.tsx';
import { Money } from '../../../components/money.tsx';
import { useFormat } from '../../../lib/format.ts';

export interface Totals { byCurrency: { currency: string; cents: number }[]; converted: number; agency: number; passThrough: number; missing: string[] }

export function ExpenseStats({ totals, count, loading }: { totals: Totals; count: number; loading: boolean }) {
  const { fmt, reportCurrency } = useFormat();
  const short = (cents: number, cur: string) => fmt.fmtCentsShort(cents, cur);
  // La moneda de reporte primero; las demás van debajo, un escalón más chicas (.money-pair).
  const lines = [...totals.byCurrency].sort((a, b) => Number(b.currency === reportCurrency) - Number(a.currency === reportCurrency));
  return (
    <div className="stats exp-stats">
      <div className="stat static">
        <span className="stat-label"><Icon name="wallet" className="i sm" />Total del filtro</span>
        <span className="stat-value money-stack">{loading ? <span className="skeleton line" /> : <Money text={short(totals.converted, reportCurrency)} />}</span>
        <span className={'stat-foot' + (totals.missing.length ? ' warning' : '')} title={totals.missing.length ? undefined : 'Convertido a ' + reportCurrency + ' con el tipo de cambio del día de cada gasto'}>
          {totals.missing.length ? 'Falta tipo de cambio de ' + totals.missing.join(', ') + ': no está sumado' : 'Al cambio del día'}
        </span>
      </div>
      <div className="stat static">
        <span className="stat-label"><Icon name="coins" className="i sm" />Por moneda</span>
        <span className="stat-value money-pair">
          {lines.map(g => <Money key={g.currency} text={short(g.cents, g.currency)} />)}
          {!lines.length && !loading && <span className="muted">—</span>}
        </span>
        <span className="stat-foot">{fmt.plural(count, 'gasto', 'gastos')}</span>
      </div>
      <div className="stat static">
        <span className="stat-label"><Icon name="home" className="i sm" />Costo de la agencia</span>
        <span className="stat-value money-stack"><Money text={short(totals.agency, reportCurrency)} /></span>
        <span className="stat-foot">Cuenta en el margen</span>
      </div>
      <div className="stat static">
        <span className="stat-label"><Icon name="building" className="i sm" />Por cuenta del cliente</span>
        <span className="stat-value money-stack"><Money text={short(totals.passThrough, reportCurrency)} /></span>
        <span className="stat-foot">No es costo ni ingreso</span>
      </div>
    </div>
  );
}
