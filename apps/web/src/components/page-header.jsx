// Cabecera de pantalla con las clases de packages/ui (la misma que usan las pantallas de Alpine).
export function PageHeader({ title, description, children }) {
  return (
    <div className="page-head">
      <div>
        <h1>{title}</h1>
        {description && <p className="muted small">{description}</p>}
      </div>
      {children && <div className="row wrap">{children}</div>}
    </div>
  );
}
