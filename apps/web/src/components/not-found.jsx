import { Link } from '@tanstack/react-router';

export function NotFound() {
  return (
    <div className="empty-state">
      <strong>No encontramos esta página</strong>
      <Link to="/" className="btn" data-variant="outline" data-size="sm">Ir al inicio</Link>
    </div>
  );
}
