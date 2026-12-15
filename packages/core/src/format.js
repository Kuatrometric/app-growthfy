// Cómo se muestran fechas, importes y números en toda la interfaz (Alpine y React), con el idioma, la moneda y la zona horaria de la agencia.
// Puro: sin DOM. packages/ui/src/core.js lo usa para sus helpers y apps/web para los suyos (lib/format.ts).
import { dayNum, fmtDuration } from './agency.js';

/** Monedas que se pueden elegir en un importe. */
export const CURRENCIES = ['ARS', 'USD', 'EUR', 'BRL', 'CLP', 'UYU', 'PEN', 'MXN'];
/** Símbolo de una moneda para etiquetas («$», «US$»); nunca el código pelado si hay símbolo. */
export const currencySymbol = c => ({ ARS: '$', USD: 'US$', EUR: '€' })[c] || c;

/** Día de hoy (AAAA-MM-DD) en una zona horaria; con una zona inválida, el de UTC. */
export const todayIn = tz => { try { return new Intl.DateTimeFormat('en-CA', { timeZone: tz }).format(new Date()); } catch { return new Date().toISOString().slice(0, 10); } };
/** Día calendario (AAAA-MM-DD) de un instante en una zona horaria: un registro de las 22:00 no cae en el día siguiente (UTC). */
export const dayIn = (ts, tz) => { if (!ts) return ''; try { return new Intl.DateTimeFormat('en-CA', { timeZone: tz }).format(new Date(ts)); } catch { return String(ts).slice(0, 10); } };

/**
 * Cifra de KPI en tres partes para achicar la moneda y la unidad (`.cur`, `.unit` en packages/ui/src/patterns.css):
 * `figParts('US$ 3.606/mes')` → ['US$ ', '3.606', '/mes']; `figParts('12,5 h')` → ['', '12,5', ' h']. Sin número, todo va en el medio.
 * El signo va con la cifra, a tamaño completo, aunque venga delante de la moneda: `figParts('−US$ 1.200')` → ['US$ ', '−1.200', ''].
 */
export function figParts(text) {
  const s = String(text ?? ''), m = s.match(/^([+\-−]?)(\D*?)([+\-−]?\d(?:[\d.,]*\d)?)(.*)$/s);
  return m ? [m[2], m[1] + m[3], m[4]] : ['', s, ''];
}

/**
 * Formateadores para un idioma, una moneda base y una zona horaria. Un valor inválido nunca rompe: vuelve a es-AR y ARS.
 * @param {{ locale?: string, currency?: string, timezone?: string }} [options]
 */
export function createFormat({ locale = 'es-AR', currency = 'ARS', timezone } = {}) {
  let shortFmt, shortYearFmt, longFmt, money, timeFmt, rtf;
  const make = (loc, cur) => {
    shortFmt = new Intl.DateTimeFormat(loc, { day: 'numeric', month: 'short', timeZone: 'UTC' });
    shortYearFmt = new Intl.DateTimeFormat(loc, { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
    longFmt = new Intl.DateTimeFormat(loc, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
    money = new Intl.NumberFormat(loc, { style: 'currency', currency: cur, maximumFractionDigits: 2 });
    rtf = new Intl.RelativeTimeFormat(loc, { numeric: 'auto' });
    try { timeFmt = new Intl.DateTimeFormat(loc, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: timezone || 'America/Argentina/Buenos_Aires' }); }
    catch { timeFmt = new Intl.DateTimeFormat(loc, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }); }
  };
  try { make(locale, currency); } catch { locale = 'es-AR'; currency = 'ARS'; make(locale, currency); }
  const numFmts = new Map();
  const num = (n, max = 1) => {
    if (n == null || n === '' || !Number.isFinite(Number(n))) return '';
    if (!numFmts.has(max)) numFmts.set(max, new Intl.NumberFormat(locale, { maximumFractionDigits: max }));
    return numFmts.get(max).format(Number(n));
  };
  const fmtMoney = n => money.format(Number(n) || 0);
  const fmtMoneyIn = (n, cur) => {
    if (!cur || cur === currency) return fmtMoney(n);
    try { return new Intl.NumberFormat(locale, { style: 'currency', currency: cur, maximumFractionDigits: 2 }).format(Number(n) || 0); } catch { return fmtMoney(n); }
  };
  const fmtCents = (cents, cur) => (cents == null ? '' : fmtMoneyIn((Number(cents) || 0) / 100, cur));
  const dayOf = ts => dayIn(ts, timezone);
  const time = ts => (ts ? timeFmt.format(new Date(ts)) : '');
  return {
    locale, currency, timezone,
    num,
    /** «30 oct» para fechas del año en curso y «30 oct 2024» para las demás (los datos abarcan varios años). */
    fmtShort(d, withYear = false) {
      if (!d) return '';
      const day = String(d).slice(0, 10), ms = dayNum(day) * 864e5, clean = x => x.replace(/\./g, '').replace(/\bsept\b/, 'sep');   // todos los meses en 3 letras (Intl da «sept»)
      if (!withYear && day.slice(0, 4) === todayIn(timezone).slice(0, 4)) return clean(shortFmt.format(ms));
      // «2 oct 2025»: en el orden del idioma, pero sin los «de» ni las comas que agrega Intl
      return clean(shortYearFmt.formatToParts(ms).map(x => (x.type === 'literal' ? ' ' : x.value)).join('').replace(/\s+/g, ' ').trim());
    },
    fmtLong: d => (d ? longFmt.format(dayNum(d) * 864e5) : ''),
    fmtMoney,
    /** Importe en una moneda; sin moneda, la base de la agencia. */
    fmtMoneyIn,
    /** Centavos → «US$ 1.234,56». En la base todo el dinero son centavos enteros (docs/DATA-MODEL.md). */
    fmtCents,
    /** Centavos sin decimales («US$ 1.235»): para KPIs y tablas resumen. */
    fmtCentsShort(cents, cur) {
      if (cents == null) return '';
      try { return new Intl.NumberFormat(locale, { style: 'currency', currency: cur || currency, maximumFractionDigits: 0 }).format(Math.round((Number(cents) || 0) / 100)); }
      catch { return fmtCents(cents, cur); }
    },
    figParts,
    /** `plural(1, 'abierta', 'abiertas')` → «1 abierta»; `plural(2, 'abierta', 'abiertas')` → «2 abiertas». */
    plural: (n, one, other) => num(n, 3) + ' ' + (Number(n) === 1 ? one : other),
    /** Día calendario (AAAA-MM-DD) de un instante en la zona horaria de la agencia. */
    dayIn: dayOf,
    /** Instante → «14:05» (24 h, zona horaria de la agencia). */
    time,
    /** Instante → «8 nov · 14:05». */
    when(ts) { return ts ? this.fmtShort(dayOf(ts)) + ' · ' + time(ts) : ''; },
    /** Instante → «hace 5 minutos», «ayer», «en 3 días». */
    relTime(ts) {
      if (!ts) return '';
      const s = (new Date(ts).getTime() - Date.now()) / 1000, a = Math.abs(s);
      const [v, u] = a < 60 ? [s, 'second'] : a < 3600 ? [s / 60, 'minute'] : a < 86400 ? [s / 3600, 'hour'] : a < 2592000 ? [s / 86400, 'day'] : [s / 2592000, 'month'];
      return rtf.format(Math.round(v), /** @type {Intl.RelativeTimeFormatUnit} */ (u));
    },
    /** Minutos → «12:30» (horas:minutos). */
    fmtHours: min => fmtDuration(min),
    /** Minutos → «12,5 h». */
    hoursText: (min, max = 1) => num((Number(min) || 0) / 60, max) + '\u00a0h',
    /** Porcentaje legible: `pctText(39.4)` → «39,4 %». */
    pctText(n, max = 1) { const v = num(n, max); return v === '' ? '' : v + '\u00a0%'; },
    /** Porcentaje entero de a sobre b (0 si b es 0). */
    pct: (a, b) => (b ? Math.round((a / b) * 100) : 0),
  };
}
