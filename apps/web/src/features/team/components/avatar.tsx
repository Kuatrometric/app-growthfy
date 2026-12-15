// Avatar de una persona: sus iniciales con el tono de su id (packages/core/src/brand.js), como en la app de Alpine.
import type { CSSProperties } from 'react';
import { avatarHue, personInitials } from '@growthfy/core/brand.js';

export function Avatar({ id, name }: { id: string; name: string }) {
  return <span className="av lg" style={{ '--h': avatarHue(id) } as CSSProperties} aria-hidden="true">{personInitials(name)}</span>;
}
