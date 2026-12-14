// Corta un error de render en una parte de la pantalla y ofrece reintentar. Con TanStack Query, el reintento también
// vuelve a pedir las consultas que fallaron (QueryErrorResetBoundary).
import { Component, createElement as h, type ComponentType, type ErrorInfo, type ReactNode } from 'react';
import { QueryErrorResetBoundary } from '@tanstack/react-query';

export interface FallbackProps {
  error: Error;
  reset: () => void;
}

export function DefaultErrorFallback({ reset }: FallbackProps) {
  return h('div', { role: 'alert' },
    h('p', null, 'No pudimos mostrar esta parte.'),
    h('button', { type: 'button', className: 'btn', 'data-variant': 'outline', onClick: reset }, 'Reintentar'));
}

interface BoundaryProps {
  fallback?: ComponentType<FallbackProps> | undefined;
  onError?: ((error: Error, info: ErrorInfo) => void) | undefined;
  onReset?: () => void;
  children?: ReactNode;
}

class Boundary extends Component<BoundaryProps, { error: Error | null }> {
  override state: { error: Error | null } = { error: null };
  static getDerivedStateFromError(error: Error) { return { error }; }
  override componentDidCatch(error: Error, info: ErrorInfo) { this.props.onError?.(error, info); }
  reset = () => { this.props.onReset?.(); this.setState({ error: null }); };
  override render() {
    if (!this.state.error) return this.props.children;
    return h(this.props.fallback || DefaultErrorFallback, { error: this.state.error, reset: this.reset });
  }
}

export interface ErrorBoundaryProps {
  fallback?: ComponentType<FallbackProps> | undefined;
  onError?: ((error: Error, info: ErrorInfo) => void) | undefined;
  children?: ReactNode;
}

export function ErrorBoundary({ fallback, onError, children }: ErrorBoundaryProps) {
  return h(QueryErrorResetBoundary, {
    children: ({ reset }: { reset: () => void }) => h(Boundary, { fallback, onError, onReset: reset }, children),
  });
}
