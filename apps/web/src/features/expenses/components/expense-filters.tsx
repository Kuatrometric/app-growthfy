// Búsqueda y filtros (tipo, cliente, proyecto y quién lo paga). Los filtros son selects nativos: no dependen del JS de los popovers de Basecoat.
import { useState } from 'react';
import { LABELS } from '@growthfy/core/labels.js';
import { PASS } from '@growthfy/client/expenses/model.js';
import { Icon } from '../../../components/icon.tsx';
import type { ClientRef, ExpenseFilters, ProjectRef } from '../types.ts';

interface Props {
  filters: ExpenseFilters;
  onChange: (patch: Partial<ExpenseFilters>) => void;
  onClear: () => void;
  clients: ClientRef[];
  projects: ProjectRef[];
}

const KINDS = Object.entries(LABELS.expenseKind as Record<string, string>);

export function ExpenseFiltersBar({ filters, onChange, onClear, clients, projects }: Props) {
  const [open, setOpen] = useState(false);
  const count = [filters.kind, filters.client, filters.project, filters.pass].filter(Boolean).length;
  const active = !!(filters.q || count);
  const filterProjects = projects.filter(p => !filters.client || p.client_id === filters.client);
  const setClient = (client: string) => {
    const keep = !filters.project || projects.find(p => p.id === filters.project)?.client_id === client;
    onChange({ client, project: keep ? filters.project : '' });
  };

  return (
    <div className="toolbar">
      <label className="search-field"><span className="sr-only">Buscar gastos</span>
        <Icon name="search" />
        <input className="input" id="exp-search" type="search" placeholder="Descripción o proveedor" value={filters.q}
          onChange={e => onChange({ q: e.target.value })} onKeyDown={e => { if (e.key === 'Escape') { onChange({ q: '' }); e.currentTarget.blur(); } }} />
        {!filters.q && <kbd className="kbd">/</kbd>}
      </label>
      <button type="button" className={'chip-btn show-sm-flex' + (open ? ' on' : '')} aria-expanded={open} aria-controls="exp-filters" onClick={() => setOpen(o => !o)}>
        <Icon name="filter" className="i sm" />Filtros {count > 0 && <span className="n">{count}</span>}
      </button>
      <div className={'tx-filters' + (open ? ' open' : '')} id="exp-filters">
        <label className="select-wrap"><span className="sr-only">Tipo</span>
          <select className="select" value={filters.kind} onChange={e => onChange({ kind: e.target.value })}>
            <option value="">Todos los tipos</option>
            {KINDS.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
          </select></label>
        <label className="select-wrap"><span className="sr-only">Cliente</span>
          <select className="select" value={filters.client} onChange={e => setClient(e.target.value)}>
            <option value="">Todos los clientes</option>
            {clients.filter(c => !c.archived_at).map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select></label>
        <label className="select-wrap"><span className="sr-only">Proyecto</span>
          <select className="select" value={filters.project} onChange={e => onChange({ project: e.target.value })}>
            <option value="">Todos los proyectos</option>
            {filterProjects.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select></label>
        <div className="segmented" role="group" aria-label="Quién lo paga">
          {(PASS as { key: string; label: string }[]).map(o => (
            <button type="button" key={o.key} aria-pressed={filters.pass === o.key} onClick={() => onChange({ pass: o.key })}>{o.label}</button>
          ))}
        </div>
      </div>
      {active && <button type="button" className="btn" data-variant="ghost" data-size="sm" onClick={onClear}>Limpiar <Icon name="x" className="i sm" /></button>}
    </div>
  );
}
