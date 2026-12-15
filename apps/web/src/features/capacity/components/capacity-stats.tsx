// Resumen de la semana: capacidad del equipo, planificado, libre y cuántas personas se pasan.
import { Icon } from '../../../components/icon.tsx';
import { useFormat } from '../../../lib/format.ts';
import type { Board } from '../types.ts';
import { hText } from './shared.ts';

export function CapacityStats({ kpi, people }: { kpi: Board['kpi']; people: number }) {
  const { fmt } = useFormat();
  return (
    <div className="stats cap-stats" role="group" aria-label={'Resumen de la semana del ' + fmt.fmtShort(kpi.week)}>
      <div className="stat"><span className="stat-label"><Icon name="users" className="i sm" /><span>Capacidad<span className="hide-sm"> del equipo</span></span></span>
        <span className="stat-value"><span>{hText(fmt, kpi.capacity)}</span><span className="unit">&nbsp;h</span></span><span className="stat-foot">{fmt.plural(people, 'persona', 'personas')}</span></div>
      <div className="stat"><span className="stat-label"><Icon name="calendar" className="i sm" />Planificado</span>
        <span className="stat-value"><span>{hText(fmt, kpi.planned)}</span><span className="unit">&nbsp;h</span></span><span className="stat-foot">{fmt.pctText(kpi.pct, 0) + ' de la capacidad'}</span></div>
      <div className="stat"><span className="stat-label"><Icon name="gauge" className="i sm" />Libre</span>
        <span className={kpi.free < 0 ? 'stat-value danger' : 'stat-value'}><span>{hText(fmt, kpi.free)}</span><span className="unit">&nbsp;h</span></span><span className="stat-foot">Para trabajo nuevo</span></div>
      <div className="stat"><span className="stat-label"><Icon name="alert" className="i sm" />Sobreasignadas</span>
        <span className={kpi.over ? 'stat-value danger' : 'stat-value'}>{kpi.over}</span><span className="stat-foot">{kpi.over ? 'Pasan su capacidad' : 'Nadie pasa su capacidad'}</span></div>
    </div>
  );
}
