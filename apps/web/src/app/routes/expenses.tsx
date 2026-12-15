// Gastos en React: la misma ruta que en la app de Alpine (#/gastos). La pantalla lee los datos con su consulta (useExpenses) solo si la persona puede verlos.
import { createRoute } from '@tanstack/react-router';
import { ExpensesPage } from '../../features/expenses/index.ts';
import { useCurrentSession } from '../../lib/session-context.ts';
import { screenHref } from '../../lib/screens.ts';
import { rootRoute } from './root.tsx';

function Expenses() {
  const session = useCurrentSession();
  return <ExpensesPage invoicesHref={screenHref('invoices', session.me?.id)} />;
}

export const expensesRoute = createRoute({ getParentRoute: () => rootRoute, path: '/gastos', component: Expenses });
