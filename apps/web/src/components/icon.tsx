// Ícono del sprite de packages/ui (el mismo de las apps de Alpine). Vite publica el sprite como archivo y devuelve su URL.
import sprite from '../../../../packages/ui/src/icons.svg?url';

export function Icon({ name, className = 'i' }: { name: string; className?: string }) {
  return <svg className={className} aria-hidden="true"><use href={sprite + '#' + name} /></svg>;
}
