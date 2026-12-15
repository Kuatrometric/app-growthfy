// Pestañas Datos (nombre, logo, sello y datos fiscales) y Contacto y cobros (con la vista previa de lo que ve el cliente).
import type { CSSProperties } from 'react';
import { CONTACT_KEYS, TAX } from '@growthfy/client/agency/model.js';
import { fmtCuit, validCuit } from '@growthfy/core/agency.js';
import { brandMark, contactLines } from '@growthfy/core/brand.js';
import { LABELS } from '@growthfy/core/labels.js';
import { Icon } from '../../../components/icon.tsx';
import { fieldIds, type TabProps } from './form.ts';

const TAX_LABEL = LABELS.taxCondition as Record<string, string>;
interface LogoProps { logoFailed: string; setLogoFailed: (url: string) => void }

/** El sello de la agencia: el logo si carga, si no las iniciales en su color. */
function Mark({ name, logo, logoFailed, setLogoFailed }: { name: string; logo: string } & LogoProps) {
  const m = brandMark({ name: name.trim() || 'Tu agencia', logo_url: logo.trim() }) as { kind: string; url?: string; initials: string; hue: number; name: string };
  const show = m.kind === 'logo' && logoFailed !== m.url;
  return (
    <span className="ag-mark" style={show ? undefined : { background: `hsl(${m.hue} 55% 42%)` } as CSSProperties}>
      {show ? <img src={m.url} alt="" onError={() => setLogoFailed(m.url ?? '')} /> : <b>{m.initials}</b>}</span>
  );
}

function FieldError({ id, text }: { id: string; text: string }) {
  return text ? <p className="field-error" id={'ag-' + id + '-err'} role="alert">{text}</p> : null;
}

export function AgencyTab({ f, set, err, busy, today, logoFailed, setLogoFailed }: TabProps & LogoProps & { today: string }) {
  const digits = f.cuit.replace(/\D/g, '');
  const cuitState = !digits ? '' : digits.length < 11 ? 'short' : validCuit(digits) ? 'ok' : 'bad';
  const logoBroken = !!f.logo_url.trim() && logoFailed === f.logo_url.trim();
  const name = f.name.trim() || 'Tu agencia';
  return (
    <div className="stack-lg" data-tab="agency">
      <fieldset className="ag-card fieldset-reset" disabled={busy}>
        <header><h2>Datos de la agencia</h2><p className="muted small">El nombre se ve en el menú y en los avisos. Los datos fiscales salen en las facturas.</p></header>
        <div className="field" data-invalid={err('name') ? true : undefined}><label className="label" htmlFor="ag-name">Nombre</label>
          <input className="input" maxLength={120} value={f.name} onChange={e => set({ name: e.target.value })} placeholder="Impulso Digital" {...fieldIds('name', err('name'))} />
          <FieldError id="name" text={err('name')} /></div>
        <div className="field" data-invalid={err('logo_url') ? true : undefined}><label className="label" htmlFor="ag-logo">Logo</label>
          <input className="input" type="url" value={f.logo_url} onChange={e => set({ logo_url: e.target.value })} placeholder="https://…/logo.png" {...fieldIds('logo', err('logo_url'), true)} />
          <FieldError id="logo" text={err('logo_url')} />
          {!err('logo_url') && <span className="muted xs" id="ag-logo-h">La dirección https de una imagen; cuadrada y de fondo claro queda mejor. Si no cargás un logo, usamos tus iniciales.</span>}
          {logoBroken && !err('logo_url') && <span className="xs warning" role="status">No pudimos cargar esa imagen: revisá la dirección. Mientras tanto se usan tus iniciales.</span>}</div>
      </fieldset>
      <section className="ag-card" aria-labelledby="ag-seal-t">
        <header><h2 id="ag-seal-t">Sello de la agencia</h2><p className="muted small">Es uno solo: aparece igual en las propuestas, las facturas y el portal de tus clientes.</p></header>
        <div className="ag-seal-row">
          {[['Propuesta', 'Nº 12 · Para Panadería López'], ['Factura', 'A 0001-00000042'], ['Portal del cliente', 'Hola, Ana']].map(([kind, line]) => (
            <div key={kind} className="ag-doc"><div className="ag-doc-head">
              <Mark name={f.name} logo={f.logo_url} logoFailed={logoFailed} setLogoFailed={setLogoFailed} />
              <span className="grow"><strong className="small">{name}</strong><span className="muted xs ag-doc-kind">{kind}</span></span></div>
              <span className="ag-doc-line w70" /><span className="ag-doc-line" /><span className="ag-doc-line w50" />
              <span className="muted xs tnum">{line}</span></div>
          ))}
        </div>
      </section>
      <fieldset className="ag-card fieldset-reset" disabled={busy}>
        <header><h2>Datos fiscales</h2><p className="muted small">Salen en el encabezado de tus facturas y recibos.</p></header>
        <div className="field"><label className="label" htmlFor="ag-legal">Razón social</label>
          <input className="input" id="ag-legal" maxLength={160} value={f.legal_name} onChange={e => set({ legal_name: e.target.value })} placeholder="Impulso Digital S.R.L." /></div>
        <div className="grid2">
          <div className="field" data-invalid={err('cuit') ? true : undefined}><label className="label" htmlFor="ag-cuit">CUIT</label>
            <input className="input tnum" inputMode="numeric" maxLength={13} value={f.cuit} onChange={e => set({ cuit: e.target.value })}
              onBlur={() => { if (validCuit(f.cuit)) set({ cuit: fmtCuit(f.cuit) as string }); }} placeholder="30-12345678-9" {...fieldIds('cuit', err('cuit'))} />
            <FieldError id="cuit" text={err('cuit') ? (cuitState === 'bad' ? 'El dígito verificador no coincide: revisá los números.' : err('cuit')) : ''} />
            {!err('cuit') && <span className={'muted xs' + (cuitState === 'bad' ? ' warning' : cuitState === 'ok' ? ' success' : '')}>
              {cuitState === 'ok' ? 'CUIT válido' : cuitState === 'bad' ? 'El dígito verificador no coincide: revisá los números.' : cuitState === 'short' ? 'Son 11 números.' : 'Opcional.'}</span>}</div>
          <div className="field"><label className="label" htmlFor="ag-tax">Condición frente al IVA</label>
            <select className="select" id="ag-tax" value={f.tax_condition} onChange={e => set({ tax_condition: e.target.value })}><option value="">Sin definir</option>
              {(TAX as string[]).map(t => <option key={t} value={t}>{TAX_LABEL[t] ?? t}</option>)}</select></div>
        </div>
        <div className="grid2">
          <div className="field"><label className="label" htmlFor="ag-addr">Domicilio</label>
            <input className="input" id="ag-addr" maxLength={200} value={f.address} onChange={e => set({ address: e.target.value })} placeholder="Av. Corrientes 1234, piso 5" /></div>
          <div className="field"><label className="label" htmlFor="ag-city">Ciudad</label>
            <input className="input" id="ag-city" maxLength={120} value={f.city} onChange={e => set({ city: e.target.value })} placeholder="CABA" /></div>
        </div>
        <div className="grid2">
          <div className="field" data-invalid={err('gross_income') ? true : undefined}><label className="label" htmlFor="ag-iibb">Ingresos Brutos</label>
            <input className="input" maxLength={40} value={f.gross_income} onChange={e => set({ gross_income: e.target.value })} placeholder="901-123456-7" {...fieldIds('iibb', err('gross_income'), true)} />
            <FieldError id="iibb" text={err('gross_income')} />
            {!err('gross_income') && <span className="muted xs" id="ag-iibb-h">El número, «Exento» o «Convenio Multilateral …». Opcional.</span>}</div>
          <div className="field" data-invalid={err('activity_start') ? true : undefined}><label className="label" htmlFor="ag-start">Inicio de actividades</label>
            <input className="input" type="date" min="1900-01-01" max={today} value={f.activity_start} onChange={e => set({ activity_start: e.target.value })} {...fieldIds('start', err('activity_start'), true)} />
            <FieldError id="start" text={err('activity_start')} />
            {!err('activity_start') && <span className="muted xs" id="ag-start-h">Sale en la hoja de las facturas con CAE. Opcional.</span>}</div>
        </div>
      </fieldset>
    </div>
  );
}

export function ContactTab({ f, set, err, busy, live, errors, logoFailed, setLogoFailed }: TabProps & LogoProps & { live: Record<string, any>; errors: Record<string, string> }) {
  // en la vista previa, lo que tiene error no se muestra
  const shown = { ...live, ...Object.fromEntries((CONTACT_KEYS as string[]).filter(k => errors[k]).map(k => [k, null])) };
  const lines = contactLines(shown) as string[];
  const input = (key: keyof typeof f & string, id: string, label: string, extra: Record<string, unknown>, hint?: string) => (
    <div className="field" data-invalid={err(key) ? true : undefined}><label className="label" htmlFor={'ag-' + id}>{label}</label>
      <input className="input" value={f[key] as string} onChange={e => set({ [key]: e.target.value } as Partial<typeof f>)} {...extra} {...fieldIds(id, err(key), !!hint)} />
      <FieldError id={id} text={err(key)} />
      {hint && !err(key) && <span className="muted xs" id={'ag-' + id + '-h'}>{hint}</span>}</div>
  );
  return (
    <div className="stack-lg" data-tab="contact">
      <fieldset className="ag-card fieldset-reset" disabled={busy}>
        <header><h2>Contacto</h2><p className="muted small">Sale al pie de las propuestas, facturas y recibos, y en el portal de tus clientes. Todo es opcional.</p></header>
        <div className="grid2">
          {input('contact_email', 'email', 'Email de contacto', { type: 'email', maxLength: 160, placeholder: 'hola@tuagencia.com' })}
          {input('contact_whatsapp', 'wa', 'WhatsApp', { inputMode: 'tel', maxLength: 30, placeholder: '+54 9 11 5555-0100' }, 'Con código de país: +54 9 11…')}
        </div>
        <div className="grid2">
          {input('contact_phone', 'phone', 'Teléfono', { inputMode: 'tel', maxLength: 30, placeholder: '+54 11 5555-0100' })}
          {input('website', 'web', 'Sitio web', { type: 'url', maxLength: 200, placeholder: 'https://tuagencia.com' })}
        </div>
      </fieldset>
      <fieldset className="ag-card fieldset-reset" disabled={busy}>
        <header><h2>Cómo te pagan</h2><p className="muted small">Tus clientes lo ven junto a cada factura, en el portal y en el PDF.</p></header>
        <div className="field" data-invalid={err('payment_instructions') ? true : undefined}><label className="label" htmlFor="ag-pay">Instrucciones de pago</label>
          <textarea className="textarea" rows={5} value={f.payment_instructions} onChange={e => set({ payment_instructions: e.target.value })}
            placeholder={'Transferencia a Impulso Digital S.R.L. (CUIT 30-71654987-5)\nBanco Río · CBU 0720000000000012345678 · Alias: IMPULSO.DIGITAL\nEnviá el comprobante a hola@tuagencia.com indicando el número de factura.'}
            {...fieldIds('pay', err('payment_instructions'), true)} />
          <FieldError id="pay" text={err('payment_instructions')} />
          <span className="muted xs" id="ag-pay-h">{'Titular, CBU o alias y a dónde mandar el comprobante. ' + f.payment_instructions.trim().length + ' de 1000.'}</span></div>
        {input('payment_link', 'plink', 'Link de cobro (opcional)', { type: 'url', maxLength: 300, placeholder: 'https://mpago.la/…' }, 'Mercado Pago u otro link de cobro.')}
        <div className="field" data-invalid={err('document_footer') ? true : undefined}><label className="label" htmlFor="ag-foot">Pie de los documentos</label>
          <input className="input" maxLength={260} value={f.document_footer} onChange={e => set({ document_footer: e.target.value })}
            placeholder="Impulso Digital S.R.L. · Av. Corrientes 1234, CABA · CUIT 30-71654987-5" {...fieldIds('foot', err('document_footer'), true)} />
          <FieldError id="foot" text={err('document_footer')} />
          <span className="muted xs" id="ag-foot-h">Una línea legal al pie de propuestas, facturas y recibos. {f.document_footer.trim().length + ' de 200.'}</span></div>
      </fieldset>
      <section className="ag-card" aria-labelledby="ag-prev-t">
        <header><h2 id="ag-prev-t">Así lo ve tu cliente</h2><p className="muted small">Se actualiza mientras escribís, con lo que está en pantalla (guardá para publicarlo).</p></header>
        <div className="ag-preview">
          <div className="ag-doc-head"><Mark name={f.name} logo={f.logo_url} logoFailed={logoFailed} setLogoFailed={setLogoFailed} /><strong>{f.name.trim() || 'Tu agencia'}</strong></div>
          {(shown.payment_instructions || shown.payment_link) ? (
            <div className="ag-prev-block"><span className="muted xs">Cómo pagar</span>
              {shown.payment_instructions && <p className="small">{shown.payment_instructions}</p>}
              {shown.payment_link && <span className="btn ag-fake-btn" data-size="sm"><Icon name="external" />Pagar online</span>}</div>
          ) : <p className="muted xs">Todavía no cargaste cómo cobrar: tus clientes no van a ver instrucciones de pago.</p>}
          {lines.length > 0 ? <ul className="ag-prev-contact">{lines.map(l => <li key={l} className="small">{l}</li>)}</ul> : <p className="muted xs">Sin datos de contacto: el pie va a salir vacío.</p>}
          {shown.document_footer && <p className="muted xs ag-prev-foot">{shown.document_footer}</p>}
        </div>
      </section>
    </div>
  );
}
