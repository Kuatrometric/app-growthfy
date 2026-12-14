// Cabecera de pantalla con las clases de packages/ui (la misma que usan las pantallas de Alpine).
import type { ReactNode } from 'react';

interface PageHeaderProps {
  title: string;
  description?: string;
  children?: ReactNode;
}

export function PageHeader({ title, description, children }: PageHeaderProps) {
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
