// Diálogo «Reportar un error» (menú de la persona). El mismo texto y las mismas reglas que el de apps/app/index.html.
import { useState } from 'react';
import { isSubmitShortcut } from '@growthfy/react';
import { Dialog } from '../../../components/dialog.tsx';
import { Icon } from '../../../components/icon.tsx';
import { REPORT_MAX, explainReport, reportProblem, submitReport } from '../api/report.ts';

interface ReportDialogProps { open: boolean; onClose: () => void; page: string; module: string; role: string }

export function ReportDialog({ open, onClose, page, module, role }: ReportDialogProps) {
  return open ? <ReportForm onClose={onClose} page={page} module={module} role={role} /> : null;
}

function ReportForm({ onClose, page, module, role }: Omit<ReportDialogProps, 'open'>) {
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const send = async () => {
    if (busy) return;
    const problem = reportProblem(text);
    if (problem) { setError(problem); return; }
    setBusy(true); setError('');
    try { await submitReport(text, { page, module, role }); setDone(true); }
    catch (e) { setError(explainReport(e)); }
    setBusy(false);
  };
  const close = () => { if (!busy) onClose(); };
  return (
    <Dialog open onRequestClose={close} className="dialog" labelledBy="report-title" describedBy="report-desc">
      {done ? (
        <div className="sm:max-w-md">
          <button type="button" aria-label="Cerrar" onClick={close}><Icon name="x" /></button>
          <header><h2 id="report-title">¡Gracias por avisar!</h2><p id="report-desc">Tu reporte llegó. Lo vamos a revisar lo antes posible.</p></header>
          <footer><button type="button" className="btn" autoFocus onClick={close}>Listo</button></footer>
        </div>
      ) : (
        <form className="sm:max-w-md" onSubmit={e => { e.preventDefault(); void send(); }}>
          <button type="button" aria-label="Cerrar" onClick={close}><Icon name="x" /></button>
          <header><h2 id="report-title">Reportar un error</h2>
            <p id="report-desc">Contanos qué estabas haciendo y qué pasó. Lo recibe directamente el equipo que desarrolla la app.</p></header>
          <section className="stack">
            <div className="field">
              <label className="label" htmlFor="report-text">¿Qué pasó?</label>
              <textarea className="textarea report-text" id="report-text" rows={6} maxLength={REPORT_MAX} autoFocus value={text}
                aria-invalid={error ? true : undefined} aria-describedby={error ? 'report-error' : undefined}
                placeholder="Por ejemplo: en Facturación toqué «Emitir» y apareció un error en rojo…"
                onChange={e => setText(e.target.value)} onKeyDown={e => { if (isSubmitShortcut(e)) { e.preventDefault(); void send(); } }} />
              <span className="muted xs">Va con tu nombre y se adjuntan solos la pantalla en la que estás, el navegador y los últimos errores técnicos.</span>
            </div>
            {error && <div className="alert" data-variant="destructive" role="alert" id="report-error"><Icon name="alert" /><section><p>{error}</p></section></div>}
          </section>
          <footer><button type="button" className="btn" data-variant="outline" onClick={close}>Cancelar</button>
            <button type="submit" className="btn" disabled={busy}>{busy ? 'Enviando…' : 'Enviar reporte'}</button></footer>
        </form>
      )}
    </Dialog>
  );
}
