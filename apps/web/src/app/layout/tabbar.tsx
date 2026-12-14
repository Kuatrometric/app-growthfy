// Accesos del teléfono (≤ 40rem), como en la app de Alpine: cuatro pantallas y «Más», que abre el menú entero.
import { Link } from '@tanstack/react-router';
import { tabItems } from '@growthfy/core/screens.js';
import { Icon } from '../../components/icon.tsx';
import type { NavGroup } from './nav.ts';

interface TabbarProps { groups: NavGroup[]; pathname: string; open: boolean; onMore: () => void }

export function Tabbar({ groups, pathname, open, onMore }: TabbarProps) {
  return (
    <nav className="app-tabbar" aria-label="Accesos rápidos">
      {tabItems(groups).map(item => {
        const inner = <><span className="tabbar-ic"><Icon name={item.icon} /></span><span className="tabbar-l">{item.label}</span></>;
        return item.inApp
          ? <Link key={item.id} to={item.to as '/'} aria-current={item.to === pathname ? 'page' : undefined}>{inner}</Link>
          : <a key={item.id} href={item.to}>{inner}</a>;
      })}
      <button type="button" aria-controls="sidebar" aria-expanded={open} onClick={onMore}>
        <span className="tabbar-ic"><Icon name="more" /></span><span className="tabbar-l">Más</span>
      </button>
    </nav>
  );
}
