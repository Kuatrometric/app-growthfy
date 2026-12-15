// Hoja para imprimir o guardar en PDF: se monta como hija de <body> y solo se ve al imprimir (packages/ui/src/proposals.css → gf-printing-web).
import { useState } from 'react';
import { createPortal } from 'react-dom';
import { LABELS } from '@growthfy/core/labels.js';
import { fmtCuit } from '@growthfy/core/agency.js';
import { serviceDetails } from '@growthfy/core/proposals.js';
import { moneyText, taxNote } from '@growthfy/client/proposals/model.js';
import { useFormat } from '../../../lib/format.ts';
import type { Item, Proposal, TotalRow } from '../types.ts';
import { Md } from './md.tsx';

export interface Agency { name: string; legal_name?: string | null; cuit?: string | null; tax_condition?: string | null; address?: string | null; document_footer?: string | null }
export interface Sheet {
  p: Proposal; items: Item[]; party: string; contact: string; agency: Agency; mark: { kind: string; url?: string; hue?: number; initials?: string };
  contacts: string[]; rows: TotalRow[]; pageCss: string;
}

const KIND = LABELS.proposalItemKind as Record<string, string>, TAX = LABELS.taxCondition as Record<string, string>;

export function PrintSheet({ sheet, today }: { sheet: Sheet; today: string }) {
  const { fmt } = useFormat();
  const [bad, setBad] = useState(false);
  const { p, agency: ag, mark } = sheet;
  const logo = mark.kind === 'logo' && !bad;
  return createPortal(
    <div className="pp-sheet" aria-hidden="true">
      <article className="pps">
        <style>{sheet.pageCss}</style>
        <header className="pps-head">
          <div className="pps-brand">
            <span className={'dmark' + (logo ? ' dmark-logo' : '')} style={{ ['--h' as string]: mark.hue }}>
              {logo ? <img src={mark.url} alt="" onError={() => setBad(true)} /> : <b>{mark.initials}</b>}</span>
            <div className="dag"><strong className="dag-name">{ag.name}</strong>
              <div className="pps-small">{[ag.legal_name !== ag.name ? ag.legal_name : '', ag.cuit ? 'CUIT ' + fmtCuit(ag.cuit) : ''].filter(Boolean).join(' · ')}</div>
              {ag.tax_condition && <div className="pps-small">{TAX[ag.tax_condition] ?? ag.tax_condition}</div>}
              <div className="pps-small">{ag.address}</div></div>
          </div>
          <div className="pps-doc">
            <div className="pps-type">Propuesta</div>
            <div>{'N.º ' + p.number}</div>
            <div>{fmt.fmtLong(p.sent_at ? fmt.dayIn(p.sent_at) : today)}</div>
            {p.valid_until && <div className="pps-valid">{'Válida hasta el ' + fmt.fmtLong(p.valid_until)}</div>}
          </div>
        </header>
        <section className="pps-to"><div className="pps-k">Para</div><strong>{sheet.party}</strong>{sheet.contact && <div>{sheet.contact}</div>}</section>
        <h1 className="pps-title">{p.title}</h1>
        {p.intro && <Md text={p.intro} className="pps-md" />}
        <table className="pps-items">
          <thead><tr><th>Servicio</th><th>Tipo</th><th className="num">Importe</th></tr></thead>
          <tbody>
            {sheet.items.map(it => (
              <tr key={it.id}><td><strong>{it.title}</strong>{it.description && <div className="pps-desc">{it.description}</div>}
                {Number(it.quantity) !== 1 && <div className="pps-small">{fmt.num(it.quantity, 2) + ' × ' + moneyText(it.unit_cents, p.currency, fmt)}</div>}
                {(serviceDetails(it) as string[]).length > 0 && <ul className="pps-det">{(serviceDetails(it) as string[]).map((t, k) => <li key={k}>{t}</li>)}</ul>}</td>
                <td>{KIND[it.kind] ?? it.kind}</td>
                <td className="num">{moneyText(it.amount_cents, p.currency, fmt) + (it.kind === 'retainer' ? '/mes' : '')}</td></tr>
            ))}
          </tbody>
        </table>
        <div className="pps-block">
          <dl className="pps-totals">{sheet.rows.map((r, k) => <div key={k} className={[r.strong ? 'total' : '', r.first ? 'first' : ''].join(' ').trim() || undefined}><dt>{r.l}</dt><dd>{r.v}</dd></div>)}</dl>
          {!Number(p.tax_pct) && <p className="pps-note">{taxNote(p.tax_pct)}</p>}
        </div>
        <div className="pps-end">
          {p.terms && <section className="pps-terms"><div className="pps-k">Condiciones</div><Md text={p.terms} /></section>}
          {(p.valid_until || sheet.contacts.length > 0) && (
            <section className="pps-contact">
              {p.valid_until && <div><div className="pps-k">Validez</div><div>{'Propuesta válida hasta el ' + fmt.fmtLong(p.valid_until) + '.'}</div></div>}
              {sheet.contacts.length > 0 && <div><div className="pps-k">Contacto</div>{sheet.contacts.map((c, k) => <div key={k}>{c}</div>)}</div>}
            </section>
          )}
          {p.accepted_at ? (
            <section className="pps-accept"><div className="pps-k">Aceptación</div>
              <div>{'Aceptada' + (p.accepted_by_name ? ' por ' + p.accepted_by_name : '') + (p.accepted_by_email ? ' (' + p.accepted_by_email + ')' : '') + ' el ' + fmt.fmtLong(fmt.dayIn(p.accepted_at)) + '.'}</div></section>
          ) : (
            <section className="pps-sign"><div className="pps-k">Conformidad</div>
              <p className="pps-small">Si estás de acuerdo con esta propuesta, firmala y devolvela, o aceptala online desde el link que te enviamos.</p>
              <div className="pps-sign-lines"><div><span>Firma</span></div><div><span>Aclaración</span></div><div><span>Fecha</span></div></div></section>
          )}
          <footer className="pps-foot">{ag.document_footer && <p className="pps-small">{ag.document_footer}</p>}</footer>
        </div>
      </article>
    </div>,
    document.body,
  );
}
