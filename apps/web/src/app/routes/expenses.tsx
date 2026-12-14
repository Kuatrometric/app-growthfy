// Gastos en React: la misma ruta que en la app de Alpine (#/gastos). La pantalla lee los datos con su consulta (useExpenses) solo si la persona puede verlos.
import { createRoute } from '@tanstack/react-router';
import { ExpensesPage } from '../../features/expenses/index.ts';
import { alpineHref } from '../layout/nav.ts';
import { rootRoute } from './root.tsx';

function Expenses() {
  return <ExpensesPage invoicesHref={alpineHref('facturacion')} />;
}

export const expensesRoute = createRoute({ getParentRoute: () => rootRoute, path: '/gastos', component: Expenses });
