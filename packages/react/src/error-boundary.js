// Corta un error de render en una parte de la pantalla y ofrece reintentar. Con TanStack Query, el reintento también
// vuelve a pedir las consultas que fallaron (QueryErrorResetBoundary).
import { Component, createElement as h } from 'react';
import { QueryErrorResetBoundary } from '@tanstack/react-query';

export function DefaultErrorFallback({ reset }) {
  return h('div', { role: 'alert' },
    h('p', null, 'No pudimos mostrar esta parte.'),
    h('button', { type: 'button', className: 'btn-outline', onClick: reset }, 'Reintentar'));
}

class Boundary extends Component {
  state = { error: null };
  static getDerivedStateFromError(error) { return { error }; }
  componentDidCatch(error, info) { this.props.onError?.(error, info); }
  reset = () => { this.props.onReset?.(); this.setState({ error: null }); };
  render() {
    if (!this.state.error) return this.props.children;
    return h(this.props.fallback || DefaultErrorFallback, { error: this.state.error, reset: this.reset });
  }
}

export function ErrorBoundary({ fallback, onError, children }) {
  return h(QueryErrorResetBoundary, null, ({ reset }) => h(Boundary, { fallback, onError, onReset: reset }, children));
}
