// Gastos, clientes, proyectos, cotizaciones y facturas en una sola lectura (packages/client/src/expenses: real o demo).
import { queryOptions, useQuery } from '@tanstack/react-query';
import { createQueryKeys } from '@growthfy/react';
import { api } from '@growthfy/client/expenses/index.js';
import { withClientArchive } from '@growthfy/core/agency.js';
import type { ExpensesData } from '../types.ts';

export const expenseKeys = createQueryKeys('expenses');

export async function getExpenses(): Promise<ExpensesData> {
  const d = (await api().load()) as ExpensesData;
  return { ...d, projects: withClientArchive(d.projects, d.clients) };   // un proyecto de un cliente archivado cuenta como archivado
}

export const expensesQueryOptions = () => queryOptions({ queryKey: expenseKeys.lists(), queryFn: getExpenses });

export const useExpenses = (enabled = true) => useQuery({ ...expensesQueryOptions(), enabled });
