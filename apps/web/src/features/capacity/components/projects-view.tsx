// Proyectos × semanas: horas planificadas por proyecto y, en los mensuales, el total del mes contra las horas incluidas (riesgo de sobreservicio).
import { akey } from '@growthfy/client/capacity/model.js';
import { LABELS } from '@growthfy/core/labels.js';
import { dayNum } from '@growthfy/core/agency.js';
import { Icon } from '../../../components/icon.tsx';
import { useFormat } from '../../../lib/format.ts';
import { hText, type CapacityContext } from './shared.ts';

const monthName = (per: string) => new Intl.DateTimeFormat('es-AR', { month: 'short', timeZone: 'UTC' }).format(dayNum(per) * 864e5).replace('.', '');
const kindLabel = (k: string) => (LABELS.projectKind as Record<string, string>)[k] ?? k;

export function ProjectsView({ ctx }: { ctx: CapacityContext }) {
  const { fmt } = useFormat();
  const { board, weeks, thisWeek, mW, canManage } = ctx;
  const list = board.projectRows;
  const peopleOn = (pid: string, w: string) => board.rows.filter(m => board.byKey[akey(m.id, pid, w)])
    .map(m => `${m.name}: ${fmt.hoursText(board.byKey[akey(m.id, pid, w)]?.minutes ?? 0)}`).join('\n');
  const weekText = (pid: string, w: string) => { const v = board.pw(pid, w); return v ? hText(fmt, v) + ' h' : '—'; };

  if (!list.length) {
    return (
      <div className="empty-state">
        <span className="ic"><Icon name="folder" /></span>
        <strong>No hay horas planificadas en estas semanas</strong>
        <span className="small">{canManage ? 'Abrí la vista Equipo, elegí una persona y agregá un proyecto, o usá «Planificar proyecto mensual».' : 'Cuando se planifique el trabajo del equipo lo vas a ver acá.'}</span>
      </div>
    );
  }
  return (
    <>
      <div className="list-wrap cap-wrap hide-sm">
        <table className="tbl static cap-grid cap-pgrid" style={{ '--wks': weeks.length } as React.CSSProperties}>
          <caption className="sr-only">Horas planificadas por proyecto y semana, y para los proyectos mensuales el total del mes contra las horas incluidas</caption>
          <thead><tr>
            <th scope="col" className="cap-who">Proyecto</th>
            {weeks.map(w => <th key={w} scope="col" className={'cap-wk num' + (w === thisWeek ? ' today' : '')}><span>{fmt.fmtShort(w)}</span><span className="xs muted">{weekSub(w, thisWeek) || ' '}</span></th>)}
            <th scope="col" className="cap-month">Mes: planificado / incluido</th>
          </tr></thead>
          <tbody>
            {list.map(p => {
              const checks = board.monthChecks(p);
              return (
                <tr key={p.id} className={board.isInternal(p) ? 'internal' : undefined}>
                  <th scope="row" className="cap-proj"><div className="t-title">{p.name}</div>
                    <div className="t-sub"><span>{board.clientLabel(p.id)}</span> · <span>{kindLabel(p.kind)}</span></div></th>
                  {weeks.map(w => (
                    <td key={w} className={'num tnum' + (w === thisWeek ? ' today' : '') + (board.pw(p.id, w) ? '' : ' muted')} title={peopleOn(p.id, w)}>{weekText(p.id, w)}</td>
                  ))}
                  <td className="cap-month">
                    {checks.map(x => (
                      <span key={x.period} className={x.over ? 'mchk over' : 'mchk'} title={x.over ? 'Riesgo de sobreservicio: hay más horas planificadas que las incluidas en el proyecto' : 'Dentro de las horas incluidas'}>
                        {x.over && <Icon name="alert" className="i sm" />}
                        <span>{monthName(x.period)}</span> <b className="tnum">{hText(fmt, x.planned)}</b><span className="tnum">{' / ' + hText(fmt, x.included) + ' h'}</span>
                        {x.over && <span className="sr-only">, más que lo incluido</span>}</span>
                    ))}
                    {!checks.length && <span className="xs muted">{board.isInternal(p) ? 'Interno' : p.kind === 'retainer' ? 'Sin horas incluidas' : 'Puntual'}</span>}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="show-sm list-wrap">
        {list.map(p => (
          <div key={p.id} className="m-row cap-mproj">
            <div className="grow minw-0"><div className="t-title">{p.name}</div><div className="t-sub">{board.clientLabel(p.id)}</div>
              {board.monthChecks(p).filter(x => x.period === mW.slice(0, 7) + '-01').map(x => (
                <span key={x.period} className={x.over ? 'mchk xs over' : 'mchk xs'}>{x.over && <Icon name="alert" className="i sm" />}<span>{'Mes: ' + hText(fmt, x.planned) + ' / ' + hText(fmt, x.included) + ' h'}</span></span>
              ))}</div>
            <b className={board.pw(p.id, mW) ? 'tnum' : 'tnum muted'}>{weekText(p.id, mW)}</b>
          </div>
        ))}
      </div>
      <p className="xs muted">El mes de cada semana es el de su lunes. Si un proyecto mensual tiene más horas planificadas que las incluidas, hay riesgo de sobreservicio.</p>
    </>
  );
}

export const weekSub = (w: string, thisWeek: string) => (w === thisWeek ? 'Esta semana' : w < thisWeek ? 'Pasada' : '');
