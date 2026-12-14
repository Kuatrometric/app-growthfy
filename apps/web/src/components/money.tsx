// Cifra de KPI con la moneda más chica (.money y .cur de packages/ui/src/patterns.css).
import { figParts } from '@growthfy/core/format.js';

export function Money({ text }: { text: string }) {
  const [cur, value, unit] = figParts(text);
  return <span className="money"><span className="cur">{cur}</span><span>{value}</span>{unit && <span className="unit">{unit}</span>}</span>;
}
