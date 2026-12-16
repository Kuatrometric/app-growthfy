// «Manual de marca y estrategia» para imprimir o guardar en PDF: se monta como hija de <body> y solo se ve al imprimir
// (packages/ui/src/strategy.css → gf-printing-web-strat). Sin las notas internas y sin las secciones vacías.
import { useState } from 'react';
import { createPortal } from 'react-dom';
import { LABELS } from '@growthfy/core/labels.js';
import { fmtCuit } from '@growthfy/core/agency.js';
import { STATUS_LABEL, docHtml } from '@growthfy/client/strategy/model.js';
import { useFormat } from '../../../lib/format.ts';
import type { Strategy } from '../types.ts';

export interface Agency { name: string; legal_name?: string | null; cuit?: string | null; tax_condition?: string | null; address?: string | null; document_footer?: string | null }
export interface Sheet {
  s: Record<string, unknown>; client: string; base: Strategy | null; agency: Agency; mark: { kind: string; url?: string; hue?: number; initials?: string };
  contacts: string[]; date: string; dirty: boolean; colors: { name: string; hex: string }[]; pageCss: string;
}

const TAX = LABELS.taxCondition as Record<string, string>;

export function PrintSheet({ sheet }: { sheet: Sheet }) {
  const { fmt } = useFormat();
  const [bad, setBad] = useState(false);
  const { agency: ag, mark, base } = sheet;
  const logo = mark.kind === 'logo' && !bad;
  return createPortal(
    <div className="st-sheet" aria-hidden="true">
      <article className="sts">
        <style>{sheet.pageCss}</style>
        <header className="sts-head">
          <div className="sts-brand">
            <span className={'dmark' + (logo ? ' dmark-logo' : '')} style={{ ['--h' as string]: mark.hue }}>
              {logo ? <img src={mark.url} alt="" onError={() => setBad(true)} /> : <b>{mark.initials}</b>}</span>
            <div className="dag"><strong className="dag-name">{ag.name}</strong>
              <div className="sts-small">{[ag.legal_name !== ag.name ? ag.legal_name : '', ag.cuit ? 'CUIT ' + fmtCuit(ag.cuit) : ''].filter(Boolean).join(' · ')}</div>
              {ag.tax_condition && <div className="sts-small">{TAX[ag.tax_condition] ?? ag.tax_condition}</div>}
              <div className="sts-small">{ag.address}</div></div>
          </div>
          <div className="sts-small sts-right">
            {base && <div className="sts-ver">{'Versión ' + base.version + (base.updated_at ? ' · ' + fmt.fmtLong(fmt.dayIn(base.updated_at)) : '') + (sheet.dirty ? ' (con cambios sin guardar)' : '')}</div>}
            <div>{'Impreso el ' + fmt.fmtLong(sheet.date)}</div></div>
        </header>
        <section className="sts-cover">
          <div className="sts-kicker">Manual de marca y estrategia</div>
          <h1>{sheet.client}</h1>
          <p className="sts-status">{base?.approved_at ? 'Aprobada el ' + fmt.fmtLong(fmt.dayIn(base.approved_at)) : STATUS_LABEL[base?.status || 'none']}</p>
          {sheet.colors.length > 0 && <div className="sts-strip">{sheet.colors.map(c => <span key={c.hex + c.name} style={{ background: c.hex }} />)}</div>}
        </section>
        {/* docHtml escapa cada texto y solo acepta hex válidos: no hay HTML de la persona. */}
        <div className="sts-body" dangerouslySetInnerHTML={{ __html: docHtml(sheet.s, { internal: false, skipEmpty: true, fmtNum: n => fmt.num(n, 1) }) }} />
        <footer className="sts-foot">
          {ag.document_footer && <p>{ag.document_footer}</p>}
          <p>{'Preparado por ' + ag.name + ' para ' + sheet.client + ' · ' + fmt.fmtLong(sheet.date)}</p>
          {sheet.contacts.length > 0 && <p>{sheet.contacts.join(' · ')}</p>}
        </footer>
      </article>
    </div>,
    document.body,
  );
}
