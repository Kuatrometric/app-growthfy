// Un gráfico SVG de packages/ui/src/charts.js (el mismo que usa la app de Alpine): React solo le da el elemento y el spec.
// charts.js lo dibuja, lo redibuja al cambiar el ancho, anima la entrada cuando cambian los datos y pone su tooltip.
// `after` corre después de cada dibujo (por ejemplo, para rayar la columna del mes en curso).
import { useEffect, useRef } from 'react';
import * as viz from '@growthfy/ui/charts.js';

type Kind = 'columns' | 'hbars' | 'curve' | 'stack100' | 'heatmap' | 'lanes' | 'stackColumns';
type Drawn = HTMLDivElement & { _draw?: (el: HTMLElement, spec: unknown) => void; _spec?: unknown; _after?: (el: HTMLElement) => void; _wrapped?: boolean };

interface ChartProps { kind: Kind; spec: Record<string, unknown>; className?: string; after?: (el: HTMLElement) => void }

export function Chart({ kind, spec, className = 'viz-box', after }: ChartProps) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current as Drawn | null;
    if (!el) return;
    (viz[kind] as (el: HTMLElement, spec: unknown) => void)(el, spec);
    el._after = after;
    if (after && !el._wrapped && el._draw) {   // stackColumns se redibuja sola (sin _draw)
      el._wrapped = true;
      const draw = el._draw!;
      el._draw = (e, s) => { draw(e, s); el._after?.(e); };
    }
    after?.(el);
  }, [kind, spec, after]);
  return <div ref={ref} className={className} />;
}
