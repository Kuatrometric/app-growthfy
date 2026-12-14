import { createRoute } from '@tanstack/react-router';
import { PageHeader } from '../../components/page-header.jsx';
import { rootRoute } from './root.jsx';

function Home() {
  return <PageHeader title="Growthfy en React" description="Base para construir pantallas nuevas con React, TanStack Query y TanStack Router." />;
}

export const homeRoute = createRoute({ getParentRoute: () => rootRoute, path: '/', component: Home });
