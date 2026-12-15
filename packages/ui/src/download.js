// Descargar un archivo generado en el navegador. Sin Alpine: lo usan la app de Alpine (vía core.js) y apps/web.
/** Descarga `content` como archivo `name` (CSV, CSR…). La URL se libera después: si se libera en el acto, algunos navegadores cortan la descarga. */
export function downloadFile(name, content, type = 'text/csv;charset=utf-8') {
  const url = URL.createObjectURL(content instanceof Blob ? content : new Blob([content], { type }));
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000);
}
