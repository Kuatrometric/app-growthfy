// El marco de una pantalla migrada de Alpine: el contenedor [data-module] y adentro la página (.page).
// data-module no puede ir en la página: shell.css lo vuelve display: contents (no participa del layout) y la página perdería su padding.
// Las reglas [data-module="<id>"] … de packages/ui y de la hoja de cada pantalla siguen andando igual que en Alpine.
import type { ReactNode } from 'react';

export function ModulePage({ id, className, children }: { id: string; className?: string; children: ReactNode }) {
  return <div data-module={id}><section className={className ? 'page ' + className : 'page'}>{children}</section></div>;
}
